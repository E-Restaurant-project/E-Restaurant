import express from 'express';
import {
  getSecurityLogs,
  getBlockedIps,
  blockIp,
  unblockIp,
  clearSecurityLogs,
  getAdminActivity
} from '../controllers/securityController.js';
import { protectAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// Strictly Admin-only security monitoring endpoints
router.get('/logs', protectAdmin, getSecurityLogs);
router.delete('/logs', protectAdmin, clearSecurityLogs);
router.get('/admin-activity', protectAdmin, getAdminActivity);
router.get('/blocked-ips', protectAdmin, getBlockedIps);
router.post('/block-ip', protectAdmin, blockIp);
router.delete('/block-ip/:ip', protectAdmin, unblockIp);

export default router;
