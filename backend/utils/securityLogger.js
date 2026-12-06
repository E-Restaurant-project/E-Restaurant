import { SecurityLog } from '../models/SecurityLog.js';
import { BlockedIp } from '../models/BlockedIp.js';

// In-memory cache of blocked IPs for zero-latency blocking without hammering MongoDB on every request
// Map<ip, { expiresAt: number | null, reason: string }>
const blockedIpCache = new Map();
let cacheInitialized = false;

const LOCALHOST_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost']);

// Track recent high-severity strikes per IP for smart temporary auto-blocking
// Map<ip, number[]> (timestamps in ms)
const strikeTracker = new Map();

export const getClientIp = (req) => {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(raw).replace(/^::ffff:/, '');
};

export const isLocalIp = (ip) => {
  if (!ip) return true;
  const clean = String(ip).replace(/^::ffff:/, '').trim();
  return LOCALHOST_IPS.has(clean) || clean.startsWith('192.168.') || clean.startsWith('10.');
};

export const syncBlockedIpCache = async () => {
  try {
    const now = new Date();
    const activeBlocks = await BlockedIp.find({
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
    }).lean();

    blockedIpCache.clear();
    for (const entry of activeBlocks) {
      blockedIpCache.set(entry.ip, {
        expiresAt: entry.expiresAt ? new Date(entry.expiresAt).getTime() : null,
        reason: entry.reason || 'Blocked by security shield'
      });
    }
    cacheInitialized = true;
  } catch (err) {
    console.warn('[SecurityLogger] Cache sync warning:', err.message);
  }
};

export const addIpToCache = (ip, expiresAt, reason) => {
  blockedIpCache.set(ip, {
    expiresAt: expiresAt ? new Date(expiresAt).getTime() : null,
    reason: reason || 'Blocked'
  });
};

export const removeIpFromCache = (ip) => {
  blockedIpCache.delete(ip);
  strikeTracker.delete(ip);
};

/**
 * Middleware: Reject requests from blocked IPs immediately.
 * Never blocks localhost or admin security unblock routes from localhost.
 */
export const ipBlockGuard = async (req, res, next) => {
  if (!cacheInitialized) {
    await syncBlockedIpCache();
  }

  const ip = getClientIp(req);
  if (isLocalIp(ip)) return next();

  const entry = blockedIpCache.get(ip);
  if (entry) {
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      blockedIpCache.delete(ip);
      return next();
    }
    return res.status(403).json({
      success: false,
      blocked: true,
      message: 'Access denied: Your IP address has been temporarily blocked due to suspicious activity.'
    });
  }

  next();
};

/**
 * Record a security/intrusion event and apply Smart Temporary Auto-Block (30 mins)
 * ONLY when an IP triggers >= 10 HIGH/CRITICAL strikes within 15 minutes (Anti-false-positive).
 */
export const logSecurityEvent = async (req, { type, severity = 'MEDIUM', targetEmail = '', details = '' }) => {
  try {
    const ip = getClientIp(req);
    const userAgent = String(req.headers?.['user-agent'] || '').slice(0, 240);
    const method = req.method || '';
    const path = String(req.originalUrl || req.path || '').slice(0, 200);

    await SecurityLog.create({
      type,
      severity,
      ip,
      userAgent,
      method,
      path,
      targetEmail: String(targetEmail || '').slice(0, 120),
      details: String(details || '').slice(0, 400)
    });

    // Smart Temporary Auto-Block (30 mins) for repeated HIGH/CRITICAL attacks (never auto-block localhost)
    if (!isLocalIp(ip) && (severity === 'HIGH' || severity === 'CRITICAL')) {
      const now = Date.now();
      const windowMs = 15 * 60 * 1000; // 15 minutes
      const strikes = (strikeTracker.get(ip) || []).filter((ts) => now - ts < windowMs);
      strikes.push(now);
      strikeTracker.set(ip, strikes);

      // Threshold: 10 high/critical strikes in 15 mins -> 30-minute temporary auto-block
      if (strikes.length >= 10 && !blockedIpCache.has(ip)) {
        const expiresAt = new Date(now + 30 * 60 * 1000);
        const reason = `Auto-blocked (30m): ${strikes.length} high-severity alerts (${type})`;

        await BlockedIp.findOneAndUpdate(
          { ip },
          { ip, reason, blockedBy: 'Auto-Shield', isAuto: true, expiresAt },
          { upsert: true, new: true }
        );
        addIpToCache(ip, expiresAt, reason);

        await SecurityLog.create({
          type: 'IP_AUTO_BLOCKED',
          severity: 'CRITICAL',
          ip,
          userAgent,
          method,
          path,
          targetEmail: String(targetEmail || '').slice(0, 120),
          details: reason
        });
      }
    }
  } catch (err) {
    console.warn('[SecurityLogger] Log error:', err.message);
  }
};
