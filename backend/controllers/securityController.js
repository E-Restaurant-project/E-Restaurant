import { SecurityLog } from '../models/SecurityLog.js';
import { BlockedIp } from '../models/BlockedIp.js';
import { User } from '../models/User.js';
import { addIpToCache, removeIpFromCache, isLocalIp, getClientIp } from '../utils/securityLogger.js';

// @desc    Get security intrusion logs & summary stats (Admin only)
// @route   GET /api/security/logs
export const getSecurityLogs = async (req, res) => {
  try {
    const { severity, type, search, limit = 100 } = req.query;
    const query = {};

    if (severity && severity !== 'all') {
      query.severity = String(severity).toUpperCase();
    }
    if (type && type !== 'all') {
      query.type = String(type).toUpperCase();
    }
    if (search) {
      const safe = String(search).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { ip: { $regex: safe, $options: 'i' } },
        { targetEmail: { $regex: safe, $options: 'i' } },
        { path: { $regex: safe, $options: 'i' } },
        { details: { $regex: safe, $options: 'i' } }
      ];
    }

    const maxLimit = Math.min(300, Math.max(10, parseInt(limit, 10) || 100));
    const logs = await SecurityLog.find(query).sort({ createdAt: -1 }).limit(maxLimit).lean();

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [total24h, critical24h, failedAdmin24h, blockedCount] = await Promise.all([
      SecurityLog.countDocuments({ createdAt: { $gte: since24h } }),
      SecurityLog.countDocuments({ createdAt: { $gte: since24h }, severity: 'CRITICAL' }),
      SecurityLog.countDocuments({
        createdAt: { $gte: since24h },
        type: { $in: ['ADMIN_LOGIN_FAILED', 'ADMIN_2FA_FAILED'] }
      }),
      BlockedIp.countDocuments({
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
      })
    ]);

    res.json({
      success: true,
      stats: {
        total24h,
        critical24h,
        failedAdmin24h,
        blockedCount
      },
      data: logs
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all active blocked IPs (Admin only)
// @route   GET /api/security/blocked-ips
export const getBlockedIps = async (req, res) => {
  try {
    const now = new Date();
    const list = await BlockedIp.find({
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, count: list.length, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Manually block an IP address (Admin only)
// @route   POST /api/security/block-ip
export const blockIp = async (req, res) => {
  try {
    const { ip, reason = 'Manually blocked by Admin', durationMinutes = null } = req.body;
    const cleanIp = String(ip || '').trim().replace(/^::ffff:/, '');

    if (!cleanIp || cleanIp.length < 7 || cleanIp.length > 45) {
      return res.status(400).json({ success: false, message: 'Please provide a valid IP address' });
    }

    // Anti-self-lockout guard: prevent blocking localhost or current admin IP
    const myIp = getClientIp(req);
    if (isLocalIp(cleanIp) || cleanIp === myIp) {
      return res.status(400).json({
        success: false,
        message: 'Anti-Lockout Protection: Cannot block localhost or your own current Admin IP address.'
      });
    }

    const mins = durationMinutes ? Number(durationMinutes) : null;
    const expiresAt = mins && mins > 0 ? new Date(Date.now() + mins * 60 * 1000) : null;
    const adminName = req.user?.name || req.user?.email || 'Admin';

    const record = await BlockedIp.findOneAndUpdate(
      { ip: cleanIp },
      {
        ip: cleanIp,
        reason: String(reason).slice(0, 200),
        blockedBy: adminName,
        isAuto: false,
        expiresAt
      },
      { upsert: true, new: true }
    );

    addIpToCache(cleanIp, expiresAt, record.reason);

    await SecurityLog.create({
      type: 'IP_MANUAL_BLOCKED',
      severity: 'HIGH',
      ip: cleanIp,
      method: 'ADMIN',
      path: '/api/security/block-ip',
      details: `Blocked by ${adminName}: ${record.reason}${mins ? ` (${mins}m)` : ' (Permanent)'}`
    });

    res.status(201).json({ success: true, data: record });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Unblock an IP address (Admin only)
// @route   DELETE /api/security/block-ip/:ip
export const unblockIp = async (req, res) => {
  try {
    const cleanIp = decodeURIComponent(req.params.ip || '').trim();
    await BlockedIp.deleteOne({ ip: cleanIp });
    removeIpFromCache(cleanIp);
    res.json({ success: true, message: `IP ${cleanIp} has been unblocked.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Clear old security logs (Admin only)
// @route   DELETE /api/security/logs
export const clearSecurityLogs = async (req, res) => {
  try {
    await SecurityLog.deleteMany({});
    res.json({ success: true, message: 'All security logs cleared.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get per-Admin Login/Logout counts, active status, and recent session history
// @route   GET /api/security/admin-activity
export const getAdminActivity = async (req, res) => {
  try {
    const admins = await User.find({ role: { $in: ['admin', 'superadmin', 'staff'] } })
      .select('name email role activeSessionId lastLoginIp lastLoginDevice lastLoginAt lastSeenAt securityLockedUntil')
      .sort({ createdAt: 1 })
      .lean();

    const sessionLogs = await SecurityLog.find({
      type: { $in: ['ADMIN_LOGIN_SUCCESS', 'ADMIN_LOGOUT', 'ADMIN_SESSION_REVOKED'] }
    })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    // Aggregate login & logout counts per admin email (last 30 days stored in SecurityLog)
    const countsAgg = await SecurityLog.aggregate([
      { $match: { type: { $in: ['ADMIN_LOGIN_SUCCESS', 'ADMIN_LOGOUT'] } } },
      {
        $group: {
          _id: { email: { $toLower: '$targetEmail' }, type: '$type' },
          count: { $sum: 1 }
        }
      }
    ]);

    const countMap = {};
    for (const row of countsAgg) {
      const email = row._id.email || '';
      if (!countMap[email]) countMap[email] = { logins: 0, logouts: 0 };
      if (row._id.type === 'ADMIN_LOGIN_SUCCESS') countMap[email].logins = row.count;
      if (row._id.type === 'ADMIN_LOGOUT') countMap[email].logouts = row.count;
    }

    const ONLINE_WINDOW_MS = 5 * 60 * 1000;
    const nowMs = Date.now();
    const summary = admins.map((a) => {
      const emailKey = (a.email || '').toLowerCase();
      const lastActivity = a.lastSeenAt || a.lastLoginAt;
      const isOnline = Boolean(
        a.activeSessionId &&
        lastActivity &&
        nowMs - new Date(lastActivity).getTime() < ONLINE_WINDOW_MS
      );
      return {
        id: String(a._id),
        name: a.name || 'Admin',
        email: a.email,
        role: a.role,
        isOnline,
        isLocked: Boolean(a.securityLockedUntil && new Date() < new Date(a.securityLockedUntil)),
        lastLoginIp: a.lastLoginIp || '-',
        lastLoginDevice: a.lastLoginDevice || '-',
        lastLoginAt: a.lastLoginAt || null,
        loginCount: countMap[emailKey]?.logins || 0,
        logoutCount: countMap[emailKey]?.logouts || 0
      };
    });

    res.json({
      success: true,
      data: {
        summary,
        history: sessionLogs
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
