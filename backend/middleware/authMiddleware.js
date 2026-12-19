import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

export const getJwtSecret = () => {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL SECURITY ERROR: JWT_SECRET environment variable is not set in production.');
  }
  return 'phum_yeung_dev_only_secret_do_not_use_in_prod';
};

export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
      }
      // Enforce single-device exclusive session for Admin/Staff accounts
      if (['admin', 'superadmin', 'staff'].includes(user.role)) {
        if (!user.activeSessionId || !decoded.sid || decoded.sid !== user.activeSessionId) {
          return res.status(401).json({
            success: false,
            sessionRevoked: true,
            message: 'Session signed out: Your Admin account was logged in on another device.'
          });
        }
      } else if (decoded.sid) {
        // Customer Multi-Device Session check: reject if this device was remotely signed out
        const activeSess = (user.customerSessions || []).find((s) => s.sessionId === decoded.sid);
        if (!activeSess) {
          return res.status(401).json({
            success: false,
            sessionRevoked: true,
            message: 'This device session has been signed out.'
          });
        }
        const now = Date.now();
        if (!activeSess.lastActiveAt || now - new Date(activeSess.lastActiveAt).getTime() > 60 * 1000) {
          User.updateOne(
            { _id: user._id, 'customerSessions.sessionId': decoded.sid },
            { $set: { 'customerSessions.$.lastActiveAt': new Date(now) } }
          ).catch(() => {});
        }
      }
      req.user = user;
      req.sessionId = decoded.sid || null;
      return next();
    } catch (error) {
      const isExpired = error?.name === 'TokenExpiredError';
      return res.status(401).json({
        success: false,
        tokenExpired: isExpired,
        tokenInvalid: true,
        message: isExpired ? 'Session expired. Please sign in again.' : 'Not authorized, token failed'
      });
    }
  }

  return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
};

/**
 * Strict Admin Gatekeeper:
 * Rejects requests from non-admins or customers immediately with 403 Forbidden.
 */
export const protectAdmin = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }
      if (user.role !== 'admin' && user.role !== 'superadmin' && user.role !== 'staff') {
        logSecurityEvent(req, {
          type: 'UNAUTHORIZED_ADMIN_ACCESS',
          severity: 'HIGH',
          targetEmail: user.email || '',
          details: `Non-admin (${user.role}) attempted to access admin endpoint ${req.method} ${req.originalUrl}`
        });
        return res.status(403).json({ success: false, message: 'Access denied: Admin privileges required' });
      }
      // Enforce strictly ONE active device per Admin account
      if (!user.activeSessionId || !decoded.sid || decoded.sid !== user.activeSessionId) {
        return res.status(401).json({
          success: false,
          sessionRevoked: true,
          message: 'Session signed out: Your Admin account was logged in on another device.'
        });
      }
      // Update real-time Online heartbeat (throttled to once per 60s)
      const now = Date.now();
      if (!user.lastSeenAt || now - new Date(user.lastSeenAt).getTime() > 60 * 1000) {
        User.updateOne({ _id: user._id }, { $set: { lastSeenAt: new Date(now) } }).catch(() => {});
      }
      req.user = user;
      return next();
    } catch (error) {
      const isExpired = error?.name === 'TokenExpiredError';
      return res.status(401).json({
        success: false,
        tokenExpired: isExpired,
        tokenInvalid: true,
        message: isExpired ? 'Session expired. Please sign in again.' : 'Not authorized, token failed'
      });
    }
  }

  return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
};

/**
 * Optional user resolver: extracts req.user if a valid token is provided,
 * otherwise lets the request proceed smoothly without blocking.
 */
export const resolveUser = async (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      const token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, getJwtSecret());
      req.user = await User.findById(decoded.id).select('-password');
    } catch (_) {
      // Proceed without user
    }
  }
  next();
};
