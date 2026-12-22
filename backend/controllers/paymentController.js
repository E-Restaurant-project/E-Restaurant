import { BakongKHQR, IndividualInfo, khqrData } from 'bakong-khqr';
import QRCode from 'qrcode';
import { Setting } from '../models/Setting.js';

// Server-side in-memory stores to track generated KHQR amounts & verified Bakong MD5s
// Prevents amount tampering (paying $0.01 for a $50 order) and double-querying NBC API
const generatedKhqrMap = new Map(); // md5 -> { amount, currency, createdAt }
const verifiedMd5Map = new Map();   // md5 -> { verifiedAt, hash, amount, currency }

// Periodic cleanup of expired entries (30 minutes TTL)
setInterval(() => {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of generatedKhqrMap.entries()) {
    if (v.createdAt < cutoff) generatedKhqrMap.delete(k);
  }
  for (const [k, v] of verifiedMd5Map.entries()) {
    if (v.verifiedAt < cutoff) verifiedMd5Map.delete(k);
  }
}, 5 * 60 * 1000).unref();

export const getGeneratedKhqrMeta = (md5) => {
  if (!md5) return null;
  return generatedKhqrMap.get(String(md5).trim().toLowerCase()) || null;
};

/**
 * Returns count of customers actively in checkout (generated a KHQR within last 10 mins and not yet paid)
 */
export const getActiveCheckoutCount = () => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  let active = 0;
  for (const [md5, meta] of generatedKhqrMap.entries()) {
    if (meta.createdAt >= cutoff && !verifiedMd5Map.has(md5)) {
      active++;
    }
  }
  return active;
};

/**
 * Authoritative server-side Bakong MD5 verification.
 * Checks recent verified cache first, then queries LuyRiel Bakong Gateway (lorndavid.online/api/v1/check/:md5)
 * with optional fallback to official NBC Bakong API if BAKONG_TOKEN is configured.
 */
export const verifyBakongMd5ServerSide = async (md5) => {
  const cleanMd5 = String(md5 || '').trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(cleanMd5)) {
    return { isPaid: false, isRateLimited: false, responseCode: 1, responseMessage: 'Invalid MD5 format', data: null };
  }

  // Return cached verified result if recently confirmed
  const cached = verifiedMd5Map.get(cleanMd5);
  if (cached && Date.now() - cached.verifiedAt < 30 * 60 * 1000) {
    return {
      isPaid: true,
      isRateLimited: false,
      responseCode: 0,
      responseMessage: 'Success',
      data: cached
    };
  }

  const luyrielBase = (process.env.LUYRIEL_API_URL || 'https://www.lorndavid.online/api/v1').replace(/\/+$/, '');
  const useDirectNbc = process.env.BAKONG_PROVIDER === 'nbc';

  const checkLuyriel = async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      const response = await fetch(`${luyrielBase}/check/${cleanMd5}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const contentType = response.headers.get('content-type') || '';
      const rawText = await response.text();
      if (!contentType.includes('application/json')) {
        console.warn(`[LuyRiel Non-JSON ${response.status}]:`, rawText.slice(0, 140));
        return {
          httpStatus: response.status,
          cloudflareBlocked: true,
          data: { responseCode: 1, responseMessage: `Gateway returned non-JSON (${response.status})` }
        };
      }
      const json = JSON.parse(rawText);
      return { httpStatus: response.status, data: json };
    } catch (err) {
      console.warn('[LuyRiel Check Error]', err.message);
      return { httpStatus: 500, data: { responseCode: 1, responseMessage: err.message } };
    }
  };

  const checkNbcDirect = async () => {
    const token = process.env.BAKONG_TOKEN;
    const apiUrl = process.env.BAKONG_API_URL || 'https://api-bakong.nbc.gov.kh/v1';
    if (!token) return null;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      const response = await fetch(`${apiUrl}/check_transaction_by_md5`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ md5: cleanMd5 }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      const json = await response.json().catch(() => ({}));
      return { httpStatus: response.status, data: json };
    } catch (err) {
      console.warn('[NBC Direct Check Error]', err.message);
      return null;
    }
  };

  let data = {};
  let httpStatus = 200;

  if (!useDirectNbc) {
    const luyrielRes = await checkLuyriel();
    httpStatus = luyrielRes.httpStatus;
    data = luyrielRes.data || {};

    // Check LuyRiel paid status first (responseCode === 0)
    const luyrielPaid =
      data.responseCode === 0 ||
      data.status?.code === 0 ||
      data.isPaid === true ||
      data.data?.status === 'SUCCESS' ||
      data.data?.status === 'PAID';

    // Seamless backup: if LuyRiel failed or hasn't confirmed yet and BAKONG_TOKEN exists, double-check NBC directly
    if (!luyrielPaid && process.env.BAKONG_TOKEN) {
      const nbcRes = await checkNbcDirect();
      if (nbcRes?.data && (nbcRes.data.responseCode === 0 || nbcRes.data.status?.code === 0 || nbcRes.data.data?.hash)) {
        httpStatus = nbcRes.httpStatus;
        data = nbcRes.data;
      }
    }
  } else {
    const nbcRes = await checkNbcDirect();
    if (!nbcRes) {
      return {
        isPaid: false,
        isRateLimited: false,
        responseCode: 1,
        responseMessage: 'BAKONG_TOKEN is not configured on server',
        data: null
      };
    }
    httpStatus = nbcRes.httpStatus;
    data = nbcRes.data || {};
  }

  // SECURITY: Never treat top-level data.hash as paid because LuyRiel echoes `hash: md5` even when unpaid (responseCode === 1)!
  const isPaid =
    data.responseCode === 0 ||
    data.status?.code === 0 ||
    data.isPaid === true ||
    data.data?.status === 'SUCCESS' ||
    data.data?.status === 'PAID';

  const msg = typeof data.responseMessage === 'string' ? data.responseMessage.toLowerCase() : '';
  const errCode = data.errorCode ?? data.error?.errorCode;
  const isRateLimited = Boolean(
    httpStatus === 429 ||
    errCode === 17 ||
    errCode === 19 ||
    msg.includes('limit of 100 exceeded') ||
    msg.includes('daily request limit') ||
    msg.includes('limit exceeded')
  );

  if (isPaid) {
    verifiedMd5Map.set(cleanMd5, {
      verifiedAt: Date.now(),
      hash: data.data?.hash || cleanMd5,
      amount: data.data?.amount ?? null,
      currency: data.data?.currency ?? null
    });
  }

  return {
    isPaid,
    isRateLimited,
    responseCode: data.responseCode ?? data.status?.code,
    responseMessage: data.responseMessage ?? data.status?.message,
    errorCode: errCode,
    data: data.data || null
  };
};

export const generateBakongKHQR = async (req, res) => {
  try {
    // Layer 1: Block NEW KHQR payment generation when the restaurant is closed
    const settings = await Setting.findOne().lean();
    if (settings && settings.isOpen === false) {
      return res.status(503).json({
        success: false,
        storeClosed: true,
        message: 'Phum Yeung Restaurant is currently closed and not accepting new payments.'
      });
    }

    const {
      amount,
      currency = 'KHR',
      billNumber = `PY-${Date.now().toString().slice(-6)}`,
      storeLabel = 'Phum Yeung Restaurant'
    } = req.body;

    if (!amount || isNaN(amount) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid amount is required' });
    }

    const bakongAccountID = process.env.BAKONG_ACCOUNT_ID || 'himlihour@bkrt';
    const merchantName = process.env.BAKONG_MERCHANT_NAME || 'PhumYeung Restaurant';
    const merchantCity = process.env.BAKONG_MERCHANT_CITY || 'Phnom Penh';

    const isUSD = String(currency).toUpperCase() === 'USD';
    const currencyCode = isUSD ? khqrData.currency.usd : khqrData.currency.khr;

    // Amount should be integer for KHR, or 2 decimals for USD
    const formattedAmount = isUSD
      ? parseFloat(Number(amount).toFixed(2))
      : Math.round(Number(amount));

    const optionalData = {
      currency: currencyCode,
      amount: formattedAmount,
      expirationTimestamp: Date.now() + 15 * 60 * 1000, // 15 mins expiry
      billNumber: String(billNumber).slice(0, 25),
      storeLabel: String(storeLabel).slice(0, 25),
      terminalLabel: 'Cashier 01'
    };

    const individualInfo = new IndividualInfo(
      bakongAccountID,
      merchantName,
      merchantCity,
      optionalData
    );

    const khqr = new BakongKHQR();
    const result = khqr.generateIndividual(individualInfo);

    if (!result || result.status?.code !== 0 || !result.data?.qr) {
      return res.status(400).json({
        success: false,
        message: result?.status?.message || 'Failed to generate Bakong KHQR'
      });
    }

    const qrString = result.data.qr;
    const md5Hash = String(result.data.md5).toLowerCase();

    // Record generated KHQR metadata on server to verify amount on order submission
    generatedKhqrMap.set(md5Hash, {
      amount: formattedAmount,
      currency: isUSD ? 'USD' : 'KHR',
      createdAt: Date.now()
    });

    // Generate crisp high-res black & white QR code data url for the official KHQR card
    const qrImage = await QRCode.toDataURL(qrString, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    });

    res.json({
      success: true,
      data: {
        qr: qrString,
        md5: md5Hash,
        qrImage,
        amount: formattedAmount,
        currency: isUSD ? 'USD' : 'KHR',
        bakongAccountID,
        merchantName,
        billNumber
      }
    });
  } catch (error) {
    console.error('[Bakong KHQR Generate Error]', error);
    res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
  }
};

export const verifyTransactionByMD5 = async (req, res) => {
  try {
    const { md5 } = req.body;

    if (!md5) {
      return res.status(400).json({ success: false, message: 'MD5 hash is required' });
    }

    const result = await verifyBakongMd5ServerSide(md5);

    return res.json({
      success: result.isPaid,
      responseCode: result.responseCode,
      responseMessage: result.responseMessage,
      errorCode: result.errorCode,
      isPaid: result.isPaid,
      isRateLimited: result.isRateLimited,
      data: result.data
    });
  } catch (error) {
    console.error('[Bakong Verify Error]', error);
    res.status(500).json({ success: false, error: error.message });
  }
};
