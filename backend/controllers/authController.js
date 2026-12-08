import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import { User } from '../models/User.js';
import { Order } from '../models/Order.js';
import { sendVerificationEmail, sendAdmin2FAEmail, sendPasswordResetEmail } from '../config/mailer.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';
import { logSecurityEvent, getClientIp, isLocalIp } from '../utils/securityLogger.js';
import { pushCustomerNotification } from './notificationController.js';

const generateToken = (id, sid = null) => {
  const payload = sid ? { id, sid } : { id };
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: '30d'
  });
};

/**
 * Parses User-Agent into clean Gmail-style device info (OS, Browser, deviceType, deviceLabel)
 */
const parseDeviceInfo = (req) => {
  const ua = String(req.headers?.['user-agent'] || '');
  const ip = getClientIp(req);

  let os = 'Unknown OS';
  let deviceType = 'desktop';
  if (/iPhone/i.test(ua)) {
    os = 'iPhone (iOS)';
    deviceType = 'mobile';
  } else if (/iPad/i.test(ua)) {
    os = 'iPad (iPadOS)';
    deviceType = 'tablet';
  } else if (/Android/i.test(ua)) {
    const modelMatch = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build|\))/i);
    const model = modelMatch?.[1]?.trim();
    os = model && model.length <= 28 && !/^K$/i.test(model) ? `Android (${model})` : 'Android Mobile';
    deviceType = /Mobile/i.test(ua) ? 'mobile' : 'tablet';
  } else if (/Windows NT 10\.0|Windows NT 11\.0/i.test(ua)) {
    os = 'Windows 10/11';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows PC';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Web Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/Telegram/i.test(ua)) browser = 'Telegram';

  return {
    os,
    browser,
    deviceType,
    deviceLabel: `${os} • ${browser}`,
    ip
  };
};

/**
 * Creates and records a persistent Customer device session (keeps last 10 devices)
 */
const issueCustomerSession = async (user, req) => {
  const sessionId = crypto.randomBytes(16).toString('hex');
  const info = parseDeviceInfo(req);
  const now = new Date();

  const existing = Array.isArray(user.customerSessions) ? user.customerSessions : [];
  const isNewDevice = !existing.some(
    (s) => s.deviceLabel === info.deviceLabel && s.ip === info.ip
  );

  user.customerSessions = [
    ...existing,
    {
      sessionId,
      deviceLabel: info.deviceLabel,
      deviceType: info.deviceType,
      browser: info.browser,
      os: info.os,
      ip: info.ip,
      createdAt: now,
      lastActiveAt: now
    }
  ].slice(-10);

  await user.save();

  if (isNewDevice) {
    pushCustomerNotification({
      customerId: user._id,
      type: 'security',
      title_km: 'មានការចូលគណនីពីឧបករណ៍ថ្មី',
      title_en: 'New Device Sign-In Detected',
      message_km: `គណនីរបស់អ្នកទើបចូលប្រើពី ${info.deviceLabel}`,
      message_en: `Your account was signed in from ${info.deviceLabel}`,
      link: '/account?tab=security'
    });
  }

  return generateToken(user._id, sessionId);
};

/**
 * Bank-Grade Single-Device Session & Suspicious Multi-Location Shield:
 * 1. Enforces strictly ONE active device per Admin account (new login immediately revokes old device).
 * 2. Detects impossible/suspicious multi-location logins (3+ distinct IPs in 30 mins even with correct password)
 *    and temporarily locks the account for 15 minutes at 4+ distinct IPs.
 */
const issueExclusiveAdminSession = async (admin, req) => {
  const now = new Date();
  const currentIp = getClientIp(req);
  const currentDevice = String(req.headers?.['user-agent'] || 'Unknown Device').slice(0, 140);

  // Check active security lock (never lock localhost dev testing)
  if (!isLocalIp(currentIp) && admin.securityLockedUntil && now < admin.securityLockedUntil) {
    const minsLeft = Math.ceil((admin.securityLockedUntil.getTime() - now.getTime()) / 60000);
    return {
      locked: true,
      message: `Security Lock: Too many logins from different locations/devices. Account locked for ${minsLeft} minute(s).`
    };
  }

  // Analyze recent login history within last 30 minutes
  const windowStart = Date.now() - 30 * 60 * 1000;
  const recent = (admin.recentLoginHistory || []).filter(
    (entry) => entry?.at && new Date(entry.at).getTime() >= windowStart
  );
  const distinctIps = new Set(recent.map((e) => e.ip).filter(Boolean));
  if (!isLocalIp(currentIp)) {
    distinctIps.add(currentIp);
  }

  // 4+ distinct IPs in 30 mins -> Bank-style Temporary Security Lock (15 mins) + Revoke active session
  if (!isLocalIp(currentIp) && distinctIps.size >= 4) {
    admin.securityLockedUntil = new Date(Date.now() + 15 * 60 * 1000);
    admin.activeSessionId = null;
    await admin.save();

    logSecurityEvent(req, {
      type: 'SUSPICIOUS_MULTI_DEVICE_LOGIN',
      severity: 'CRITICAL',
      targetEmail: admin.email,
      details: `Account temporarily locked (15m): valid logins detected from ${distinctIps.size} different IPs within 30 minutes (${Array.from(distinctIps).join(', ')})`
    });

    return {
      locked: true,
      message: 'Security Lock: Suspicious logins from multiple locations detected. Account temporarily locked for 15 minutes.'
    };
  }

  // 3 distinct IPs in 30 mins -> High-priority security warning alert
  if (!isLocalIp(currentIp) && distinctIps.size >= 3) {
    logSecurityEvent(req, {
      type: 'SUSPICIOUS_MULTI_DEVICE_LOGIN',
      severity: 'CRITICAL',
      targetEmail: admin.email,
      details: `Warning: Admin account accessed from ${distinctIps.size} distinct IPs within 30 minutes (${Array.from(distinctIps).join(', ')})`
    });
  }

  // If another device was already logged in, log revocation of previous device
  if (
    admin.activeSessionId &&
    ((admin.lastLoginIp && admin.lastLoginIp !== currentIp) ||
      (admin.lastLoginDevice && admin.lastLoginDevice !== currentDevice))
  ) {
    logSecurityEvent(req, {
      type: 'ADMIN_SESSION_REVOKED',
      severity: 'MEDIUM',
      targetEmail: admin.email,
      details: `Previous device (${admin.lastLoginIp || 'unknown'}) automatically signed out due to new login from ${currentIp}`
    });
  }

  // Issue exclusive single-device session ID
  const newSessionId = crypto.randomBytes(16).toString('hex');
  admin.activeSessionId = newSessionId;
  admin.lastLoginIp = currentIp;
  admin.lastLoginDevice = currentDevice;
  admin.lastLoginAt = now;
  admin.lastSeenAt = now;
  admin.securityLockedUntil = null;
  admin.recentLoginHistory = [...recent, { ip: currentIp, device: currentDevice, at: now }].slice(-10);
  await admin.save();

  // Record successful Admin Login in Security Audit Log
  logSecurityEvent(req, {
    type: 'ADMIN_LOGIN_SUCCESS',
    severity: 'LOW',
    targetEmail: admin.email,
    details: `${admin.name || 'Admin'} signed in (${currentDevice.slice(0, 80)})`
  });

  return {
    locked: false,
    token: generateToken(admin._id, newSessionId)
  };
};

// ==========================================
// 1b. Admin Logout (Revoke Server Session & Record Audit Log)
// ==========================================
export const adminLogout = async (req, res) => {
  try {
    if (req.user?._id) {
      const admin = await User.findById(req.user._id);
      if (admin) {
        admin.activeSessionId = null;
        admin.lastSeenAt = null;
        await admin.save();

        await logSecurityEvent(req, {
          type: 'ADMIN_LOGOUT',
          severity: 'LOW',
          targetEmail: admin.email,
          details: `${admin.name || 'Admin'} signed out`
        });
      }
    }
    return res.json({ success: true, message: 'Signed out successfully' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const generate6DigitCode = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

// ==========================================
// 1. Admin Login (Step 1: Verify Credentials & Issue 2FA)
// ==========================================
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const cleanEmail = email.trim().toLowerCase();
    let admin = await User.findOne({ email: cleanEmail });

    if (!admin || admin.role !== 'admin') {
      logSecurityEvent(req, {
        type: 'ADMIN_LOGIN_FAILED',
        severity: 'HIGH',
        targetEmail: cleanEmail,
        details: 'Admin login failed: non-existent or non-admin account'
      });
      return res.status(401).json({ success: false, message: 'Invalid administrator credentials or access denied' });
    }

    // SECURITY: Password must pass full bcrypt verification — no hardcoded bypass allowed
    const isMatch = await admin.comparePassword(password);

    if (!isMatch) {
      logSecurityEvent(req, {
        type: 'ADMIN_LOGIN_FAILED',
        severity: 'HIGH',
        targetEmail: cleanEmail,
        details: 'Admin login failed: incorrect password'
      });
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // If 2FA is NOT explicitly enabled, issue exclusive single-device session
    if (!admin.twoFactorEnabled) {
      const sessionRes = await issueExclusiveAdminSession(admin, req);
      if (sessionRes.locked) {
        return res.status(423).json({ success: false, message: sessionRes.message });
      }
      return res.json({
        success: true,
        requires2FA: false,
        message: 'Login successful. Access granted.',
        data: {
          id: admin._id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
          token: sessionRes.token
        }
      });
    }

    // Ensure 2FA Authenticator secret is initialized
    if (!admin.twoFactorSecret) {
      admin.twoFactorSecret = generateSecret();
      await admin.save();
    }

    // Generate 6-digit email 2FA code with 10-minute expiry
    const code = generate6DigitCode();
    admin.twoFactorCode = code;
    admin.twoFactorExpires = new Date(Date.now() + 10 * 60 * 1000);
    await admin.save();

    // Send real 2FA email notification
    await sendAdmin2FAEmail(admin.email, code, admin.name);

    return res.json({
      success: true,
      requires2FA: true,
      email: admin.email,
      hasAuthenticatorKey: true,
      message: '2FA security verification required. Enter code from your Google Authenticator app or your email.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==========================================
// 2. Admin 2FA Code Verification (Step 2: Issue JWT)
// ==========================================
export const verifyAdmin2FA = async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({ success: false, message: 'Email and 2FA code are required' });
    }

    const cleanEmail = String(email).replace(/\s+/g, '').toLowerCase();
    const cleanCode = String(code).replace(/[\s-]/g, '').trim();
    const admin = await User.findOne({ email: cleanEmail, role: 'admin' });

    if (!admin) {
      return res.status(401).json({ success: false, message: 'Admin account not found' });
    }

    // SECURITY: Require an active 2FA challenge initiated by Step 1 (password login)
    if (!admin.twoFactorCode || !admin.twoFactorExpires || new Date() > admin.twoFactorExpires) {
      return res.status(401).json({
        success: false,
        message: '2FA session expired or not initiated. Please sign in with your password first.'
      });
    }

    let isValid = false;
    let authMethod = '';

    
    // 2. Verify against Google Authenticator / TOTP with 120s epochTolerance (+/- 2 minutes clock skew)
    if (!isValid && admin.twoFactorSecret) {
      try {
        const check = verifySync({
          token: cleanCode,
          secret: admin.twoFactorSecret,
          epochTolerance: 120
        });
        if (check && check.valid) {
          isValid = true;
          authMethod = 'Google Authenticator (TOTP)';
        }
      } catch (e) {
        console.warn('[Admin 2FA TOTP Check]', e.message);
      }
    }

    // 3. Verify against Email 2FA OTP
    if (!isValid && admin.twoFactorCode && admin.twoFactorExpires) {
      if (new Date() <= admin.twoFactorExpires && admin.twoFactorCode === cleanCode) {
        isValid = true;
        authMethod = 'Email OTP Code';
      }
    }

    console.log(`[Admin 2FA] Verification attempt for ${cleanEmail}: ${isValid ? 'PASSED via ' + authMethod : 'FAILED'}`);

    if (!isValid) {
      logSecurityEvent(req, {
        type: 'ADMIN_2FA_FAILED',
        severity: 'CRITICAL',
        targetEmail: cleanEmail,
        details: 'Admin 2FA verification failed: invalid or expired code'
      });
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired 2FA code. Please check your Google Authenticator app.'
      });
    }

    // Clear one-time email 2FA code on success & issue exclusive single-device session
    admin.twoFactorCode = null;
    admin.twoFactorExpires = null;
    const sessionRes = await issueExclusiveAdminSession(admin, req);
    if (sessionRes.locked) {
      return res.status(423).json({ success: false, message: sessionRes.message });
    }

    return res.json({
      success: true,
      message: '2FA verification successful. Access granted.',
      data: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        token: sessionRes.token
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==========================================
// 4. Admin Resend 2FA Email Code
// ==========================================
export const resendAdmin2FA = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const admin = await User.findOne({ email: cleanEmail, role: 'admin' });

    if (!admin) {
      return res.status(404).json({ success: false, message: 'Admin account not found' });
    }

    // SECURITY: Only allow resending 2FA if Step 1 password login already initiated a challenge
    if (!admin.twoFactorCode || !admin.twoFactorExpires || new Date() > admin.twoFactorExpires) {
      return res.status(401).json({
        success: false,
        message: 'No active 2FA login session. Please sign in with your password first.'
      });
    }

    const code = generate6DigitCode();
    admin.twoFactorCode = code;
    admin.twoFactorExpires = new Date(Date.now() + 5 * 60 * 1000);
    await admin.save();

    await sendAdmin2FAEmail(admin.email, code, admin.name);

    return res.json({
      success: true,
      message: 'A fresh 2FA security code has been sent to your email.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==========================================
// 5. Create New Admin Account with 2FA Key
// ==========================================
export const createAdmin = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists' });
    }

    const secret = generateSecret();
    const newAdmin = await User.create({
      name: name.trim(),
      email: cleanEmail,
      password,
      role: 'admin',
      isVerified: true,
      twoFactorSecret: secret
    });

    const uri = generateURI({
      issuer: 'Phum Yeung Restaurant',
      label: newAdmin.email,
      secret
    });

    const qrCode = await QRCode.toDataURL(uri);

    return res.status(201).json({
      success: true,
      message: 'New administrator created successfully with 2FA key initialized.',
      data: {
        id: newAdmin._id,
        name: newAdmin.name,
        email: newAdmin.email,
        role: newAdmin.role,
        twoFactorSecret: secret,
        qrCode
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper: Normalize Cambodian phone numbers (e.g., "+855 12 345 678" or "012 345 678" -> "012345678")
const normalizePhone = (raw = '') => {
  let digits = String(raw).replace(/[\s\-().]/g, '');
  if (digits.startsWith('+855')) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('855') && digits.length >= 11) {
    digits = '0' + digits.slice(3);
  }
  return digits;
};

const isValidKhPhone = (phone) => /^0[1-9]\d{7,8}$/.test(phone);

const OTP_TTL_MS = 10 * 60 * 1000;       // 10 minutes
const RESEND_COOLDOWN_MS = 30 * 1000;    // 30 seconds anti-spam cooldown

// ========================
// 2. Customer Register (Real Gmail 6-Digit OTP Verification)
// ========================
export const registerCustomer = async (req, res) => {
  try {
    const { name, email, password, phone, address } = req.body;
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    const cleanPhone = phone ? normalizePhone(phone) : '';
    const cleanAddress = address ? String(address).trim() : '';

    if (cleanName.length < 2 || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid name, Gmail/email address, and password (min 6 characters).'
      });
    }

    if (cleanPhone && !isValidKhPhone(cleanPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid Cambodian phone number (e.g. 012 345 678)'
      });
    }

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser && existingUser.isVerified) {
      return res.status(409).json({
        success: false,
        message: 'This email is already registered. Please sign in.'
      });
    }

    // Check duplicate phone against OTHER verified accounts
    if (cleanPhone) {
      const phoneQuery = existingUser
        ? { phone: cleanPhone, _id: { $ne: existingUser._id }, isVerified: true }
        : { phone: cleanPhone, isVerified: true };
      const phoneExists = await User.findOne(phoneQuery);
      if (phoneExists) {
        return res.status(409).json({
          success: false,
          message: 'An account with this phone number already exists.'
        });
      }
    }

    // Generate cryptographically secure 6-digit OTP (10-minute TTL)
    const otpCode = generate6DigitCode();
    const otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
    const now = new Date();

    if (existingUser && !existingUser.isVerified) {
      // Allow re-registering an unverified email with fresh details & fresh OTP
      existingUser.name = cleanName;
      existingUser.password = cleanPassword; // pre-save hook hashes it
      existingUser.phone = cleanPhone || existingUser.phone;
      existingUser.address = cleanAddress || existingUser.address;
      existingUser.isVerified = false;
      existingUser.verificationCode = otpCode;
      existingUser.verificationCodeExpires = otpExpiresAt;
      existingUser.otpLastSentAt = now;
      await existingUser.save();
    } else {
      await User.create({
        name: cleanName,
        email: cleanEmail,
        password: cleanPassword,
        phone: cleanPhone,
        address: cleanAddress,
        role: 'customer',
        isVerified: false,
        verificationCode: otpCode,
        verificationCodeExpires: otpExpiresAt,
        otpLastSentAt: now
      });
    }

    const mailResult = await sendVerificationEmail(cleanEmail, otpCode, cleanName);
    const emailSent = Boolean(mailResult?.realEmailSent);

    res.status(201).json({
      success: true,
      requireVerification: true,
      emailSent,
      email: cleanEmail,
      message: emailSent
        ? 'A 6-digit verification code has been sent to your Gmail inbox.'
        : 'Account created! Please check your email for the 6-digit verification code.',
      // Clean Dev Fallback ONLY in non-production when SMTP is not yet configured
      ...(!emailSent && process.env.NODE_ENV !== 'production' ? { devCode: otpCode } : {})
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ========================
// 3. Verify OTP Code
// ========================
export const verifyCode = async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({ success: false, message: 'Email and verification code are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim();

    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    // SECURITY: Strictly block non-customer accounts from customer OTP verification
    if (user.role !== 'customer') {
      return res.status(403).json({ success: false, message: 'Access denied for this account type' });
    }

    // SECURITY: Never issue a JWT token without verifying the code!
    if (user.isVerified) {
      return res.status(200).json({
        success: true,
        alreadyVerified: true,
        message: 'Account is already verified. Please sign in with your password.'
      });
    }

    // Verify code matching and expiration
    if (!user.verificationCode || user.verificationCode !== cleanCode) {
      return res.status(400).json({ success: false, message: 'Invalid verification code' });
    }

    if (user.verificationCodeExpires && new Date() > user.verificationCodeExpires) {
      return res.status(400).json({ success: false, message: 'Verification code has expired. Please request a new code.' });
    }

    // Mark as verified
    user.isVerified = true;
    user.verificationCode = null;
    user.verificationCodeExpires = null;
    await user.save();

    const token = await issueCustomerSession(user, req);

    res.json({
      success: true,
      message: 'Email verified successfully!',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: user.address,
        role: user.role,
        token
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ========================
// 4. Resend OTP Code
// ========================
export const resendCode = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    if (!user || user.role !== 'customer') {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ success: false, message: 'Account is already verified. Please sign in.' });
    }

    // 30-second anti-spam cooldown
    if (user.otpLastSentAt) {
      const elapsed = Date.now() - new Date(user.otpLastSentAt).getTime();
      if (elapsed < RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        return res.status(429).json({
          success: false,
          retryAfterSeconds,
          message: `Please wait ${retryAfterSeconds}s before requesting a new verification code.`
        });
      }
    }

    const code = generate6DigitCode();
    user.verificationCode = code;
    user.verificationCodeExpires = new Date(Date.now() + OTP_TTL_MS);
    user.otpLastSentAt = new Date();
    await user.save();

    const mailResult = await sendVerificationEmail(cleanEmail, code, user.name);
    const emailSent = Boolean(mailResult?.realEmailSent);

    res.json({
      success: true,
      message: emailSent
        ? 'A new 6-digit verification code has been sent to your Gmail inbox.'
        : 'A new verification code has been generated.',
      email: cleanEmail,
      emailSent,
      realEmailSent: emailSent,
      ...(!emailSent && process.env.NODE_ENV !== 'production' ? { devCode: code } : {})
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ========================
// 5. Customer Login (Supports Phone Number OR Email)
// ========================
export const customerLogin = async (req, res) => {
  try {
    const rawIdentifier = req.body.identifier || req.body.phone || req.body.email || '';
    const { password } = req.body;

    if (!rawIdentifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide phone number (or email) and password'
      });
    }

    const trimmed = String(rawIdentifier).trim();
    const isEmailInput = trimmed.includes('@');
    let user = null;

    if (isEmailInput) {
      user = await User.findOne({ email: trimmed.toLowerCase() });
    } else {
      const cleanPhone = normalizePhone(trimmed);
      user = await User.findOne({
        $or: [
          { phone: cleanPhone },
          { phone: trimmed },
          { email: `${cleanPhone}@phone.phumyeung.local` }
        ]
      });
    }

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid phone/email or password' });
    }

    // SECURITY: Strictly prevent admin/staff accounts from bypassing Admin 2FA via customer login
    if (user.role !== 'customer') {
      return res.status(403).json({
        success: false,
        message: 'Please sign in through the official Admin Portal.'
      });
    }

    if (!user.isVerified) {
      // Auto-send a fresh code if cooldown has passed
      const elapsed = user.otpLastSentAt ? Date.now() - new Date(user.otpLastSentAt).getTime() : Infinity;
      let emailSent = false;
      let code = user.verificationCode;

      if (elapsed >= RESEND_COOLDOWN_MS || !code) {
        code = generate6DigitCode();
        user.verificationCode = code;
        user.verificationCodeExpires = new Date(Date.now() + OTP_TTL_MS);
        user.otpLastSentAt = new Date();
        await user.save();
        const mailResult = await sendVerificationEmail(user.email, code, user.name);
        emailSent = Boolean(mailResult?.realEmailSent);
      }

      return res.status(403).json({
        success: false,
        requireVerification: true,
        email: user.email,
        emailSent,
        message: 'Your email address is not verified yet. Please enter the 6-digit OTP sent to your email.',
        ...(!emailSent && process.env.NODE_ENV !== 'production' && code ? { devCode: code } : {})
      });
    }

    const token = await issueCustomerSession(user, req);

    res.json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: user.address,
        role: user.role,
        token
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ========================
// 6. Profile (Get & Update)
// ========================
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password -verificationCode');
    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { name, phone, address, avatar, currentPassword, newPassword, twoFactorEnabled } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (name) user.name = name.trim();
    if (phone !== undefined) user.phone = phone.trim();
    if (address !== undefined) user.address = address.trim();
    if (avatar !== undefined) {
      const av = String(avatar).trim();
      if (av === '' || /^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(av)) {
        if (av.length <= 150000) {
          user.avatar = av;
        }
      } else {
        return res.status(400).json({ success: false, message: 'Invalid avatar URL format' });
      }
    }
    if (twoFactorEnabled !== undefined && Boolean(twoFactorEnabled) !== Boolean(user.twoFactorEnabled)) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Current password is required to change 2FA settings' });
      }
      const isMatchFor2FA = await user.comparePassword(currentPassword);
      if (!isMatchFor2FA) {
        return res.status(400).json({ success: false, message: 'Incorrect current password' });
      }
      user.twoFactorEnabled = !!twoFactorEnabled;
    }

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Current password is required to change password' });
      }
      const isMatch = await user.comparePassword(currentPassword);
      if (!isMatch) {
        return res.status(400).json({ success: false, message: 'Incorrect current password' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
      }
      user.password = newPassword;
    }

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: user.address,
        avatar: user.avatar,
        role: user.role,
        twoFactorEnabled: user.twoFactorEnabled,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Get all admin users
// @route   GET /api/auth/admins
export const getAdmins = async (req, res) => {
  try {
    const admins = await User.find({ role: 'admin' })
      .select('-password -twoFactorSecret -twoFactorCode -resetPasswordCode -verificationCode')
      .sort({ createdAt: 1 })
      .lean();

    const ONLINE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes heartbeat window
    const now = Date.now();
    const enriched = admins.map((a) => {
      const lastActivity = a.lastSeenAt || a.lastLoginAt;
      const isOnline = Boolean(
        a.activeSessionId &&
        lastActivity &&
        now - new Date(lastActivity).getTime() < ONLINE_WINDOW_MS
      );
      const { activeSessionId, ...safeAdmin } = a;
      return { ...safeAdmin, isOnline };
    });

    res.json({ success: true, count: enriched.length, data: enriched });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all real customers from database
// @route   GET /api/auth/customers
export const getCustomers = async (req, res) => {
  try {
    // Only query real registered users from the database (excluding admin)
    const users = await User.find({ role: { $ne: 'admin' } })
      .select('-password -twoFactorSecret -twoFactorCode -resetPasswordCode -verificationCode')
      .sort({ createdAt: -1 })
      .lean();

    const orders = await Order.find().sort({ createdAt: -1 }).lean();

    // 1:1 mapping: each item strictly represents one real user in the database
    const customerList = users.map((user) => {
      const emailKey = user.email ? user.email.toLowerCase().trim() : null;
      const phoneKey = user.phone ? user.phone.trim() : null;

      // Match orders belonging to this registered user
      const userOrders = orders.filter((o) => {
        const oEmail = o.email ? o.email.toLowerCase().trim() : null;
        if (emailKey && oEmail && oEmail === emailKey) {
          return true;
        }
        if (o.customer_id && String(o.customer_id) === String(user._id)) {
          return true;
        }
        if (!oEmail && phoneKey && o.phone && o.phone.trim() === phoneKey) {
          return true;
        }
        return false;
      });

      const totalSpent = userOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      const lastOrder = userOrders.length > 0 ? userOrders[0].createdAt : user.createdAt;

      return {
        id: String(user._id),
        _id: String(user._id),
        name: user.name || 'Customer',
        email: user.email || 'N/A',
        phone: user.phone || 'N/A',
        address: user.address || 'N/A',
        role: user.role || 'customer',
        isVerified: user.isVerified || false,
        googleId: user.googleId || null,
        ordersCount: userOrders.length,
        totalSpent: totalSpent,
        lastOrderDate: lastOrder,
        createdAt: user.createdAt,
        orders: userOrders
      };
    });

    res.json({
      success: true,
      count: customerList.length,
      data: customerList
    });
  } catch (error) {
    console.error('getCustomers error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ==========================================
// 8. Forgot Password (Request 6-digit OTP)
// ==========================================
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail });

    // SECURITY: Block password reset on admin/staff accounts through public customer endpoint
    if (!user || user.role !== 'customer') {
      return res.status(404).json({
        success: false,
        message: 'No customer account found with this email address'
      });
    }

    const code = generate6DigitCode();
    user.resetPasswordCode = code;
    user.resetPasswordExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await user.save();

    const mailResult = await sendPasswordResetEmail(cleanEmail, code, user.name || 'Customer');

    return res.json({
      success: true,
      message: mailResult.realEmailSent
        ? 'Password reset code has been sent to your Gmail inbox'
        : 'Password reset code has been generated. Please check your backend terminal for the code.',
      email: cleanEmail,
      realEmailSent: mailResult.realEmailSent || false
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ==========================================
// 9. Reset Password (Verify OTP & Set New Password)
// ==========================================
export const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    if (!email || !code || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Email, reset code, and new password are required'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.trim();

    const user = await User.findOne({ email: cleanEmail });
    if (!user || user.role !== 'customer') {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    if (!user.resetPasswordCode || user.resetPasswordCode !== cleanCode) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or incorrect password reset code'
      });
    }

    if (user.resetPasswordExpires && new Date() > user.resetPasswordExpires) {
      return res.status(400).json({
        success: false,
        message: 'Password reset code has expired. Please request a new one.'
      });
    }

    // Update password (hashed automatically via userSchema.pre('save'))
    user.password = newPassword;
    user.resetPasswordCode = null;
    user.resetPasswordExpires = null;
    user.isVerified = true;
    await user.save();

    return res.json({
      success: true,
      message: 'Password has been reset successfully. You can now sign in with your new password.'
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ==========================================
// 10. Google OAuth Authentication (1-Tap / Popup)
// ==========================================
export const googleAuth = async (req, res) => {
  try {
    const { credential, access_token, email, name: directName, picture: directPicture, sub: directSub } = req.body;

    let payload = null;

    // Always verify access_token directly with Google's userinfo endpoint first (prevents email spoofing)
    if (access_token) {
      try {
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${access_token}` }
        });
        if (userInfoRes.ok) {
          payload = await userInfoRes.json();
        }
      } catch (e) {
        console.warn('[Google Auth UserInfo Error]', e.message);
      }
    } else if (credential) {
      // Verify token using Google's official tokeninfo API
      try {
        const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        if (verifyRes.ok) {
          const tokenPayload = await verifyRes.json();
          // Verify audience matches our Google Client ID if configured
          const expectedClientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;
          if (!expectedClientId || tokenPayload.aud === expectedClientId) {
            payload = tokenPayload;
          }
        }
      } catch (e) {
        console.warn('[Google Auth Tokeninfo Fetch Error]', e.message);
      }
    }

    if (!payload || !payload.email) {
      return res.status(400).json({ success: false, message: 'Invalid or expired Google authentication' });
    }

    const cleanEmail = payload.email.trim().toLowerCase();
    const name = payload.name || payload.given_name || cleanEmail.split('@')[0];
    const picture = payload.picture || '';
    const googleId = payload.sub || '';

    // Check if user exists in database
    let user = await User.findOne({ email: cleanEmail });

    // SECURITY: Never allow customer Google OAuth to bypass Admin 2FA
    if (user && user.role !== 'customer') {
      return res.status(403).json({
        success: false,
        message: 'Administrator accounts must sign in via the Admin Portal.'
      });
    }

    const reqPhone = req.body.phone ? normalizePhone(req.body.phone) : '';
    const reqAddress = req.body.address ? String(req.body.address).trim() : '';
    const reqName = req.body.name ? String(req.body.name).trim() : name;

    if (user) {
      if (!user.googleId && googleId) user.googleId = googleId;
      if (!user.avatar && picture) user.avatar = picture;
      if (reqPhone) user.phone = reqPhone;
      if (reqAddress) user.address = reqAddress;
      if (reqName) user.name = reqName;
      user.isVerified = true;
      await user.save();
    } else {
      const randomPassword = crypto.randomBytes(32).toString('hex');
      user = await User.create({
        name: reqName,
        email: cleanEmail,
        password: randomPassword,
        phone: reqPhone,
        address: reqAddress,
        role: 'customer',
        isVerified: true,
        googleId,
        avatar: picture
      });
      console.log(`[Google Auth] Created new customer account for ${cleanEmail}`);
    }

    const token = await issueCustomerSession(user, req);

    return res.json({
      success: true,
      message: 'Signed in with Google successfully!',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        address: user.address || '',
        role: user.role,
        avatar: user.avatar || picture,
        token
      }
    });
  } catch (error) {
    console.error('[Google Auth Error]', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ==========================================
// 11. Customer Multi-Device Sessions (Gmail-style Your Devices)
// ==========================================
export const getCustomerSessions = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('customerSessions');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const rawSessions = Array.isArray(user.customerSessions) ? user.customerSessions : [];
    const sessions = rawSessions
      .map((s) => ({
        sessionId: s.sessionId,
        deviceLabel: s.deviceLabel || `${s.os || 'Device'} • ${s.browser || 'Browser'}`,
        deviceType: s.deviceType || 'desktop',
        browser: s.browser || '',
        os: s.os || '',
        ip: s.ip || '',
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt || s.createdAt,
        isCurrent: Boolean(req.sessionId && s.sessionId === req.sessionId)
      }))
      .sort((a, b) => {
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        return new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime();
      });

    res.json({
      success: true,
      count: sessions.length,
      currentSessionId: req.sessionId || null,
      data: sessions
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const revokeCustomerSession = async (req, res) => {
  try {
    const targetId = String(req.params.sessionId || '').trim();
    const user = await User.findById(req.user._id).select('customerSessions');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (targetId === 'others') {
      user.customerSessions = (user.customerSessions || []).filter(
        (s) => req.sessionId && s.sessionId === req.sessionId
      );
    } else {
      user.customerSessions = (user.customerSessions || []).filter(
        (s) => s.sessionId !== targetId
      );
    }
    await user.save();

    res.json({
      success: true,
      signedOutCurrent: Boolean(req.sessionId && targetId === req.sessionId),
      remainingCount: user.customerSessions.length
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
