import express from 'express';
import {
  generateBakongKHQR,
  verifyTransactionByMD5
} from '../controllers/paymentController.js';

const router = express.Router();

router.post('/bakong/generate', generateBakongKHQR);
router.post('/bakong/check-md5', verifyTransactionByMD5);

export default router;
