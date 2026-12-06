import mongoose from 'mongoose';

const securityLogSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: [
        'ADMIN_LOGIN_FAILED',
        'ADMIN_2FA_FAILED',
        'UNAUTHORIZED_ADMIN_ACCESS',
        'PAYMENT_FRAUD_ATTEMPT',
        'NOSQL_INJECTION_BLOCKED',
        'RATE_LIMIT_EXCEEDED',
        'IP_AUTO_BLOCKED',
        'IP_MANUAL_BLOCKED',
        'SUSPICIOUS_MULTI_DEVICE_LOGIN',
        'ADMIN_SESSION_REVOKED',
        'ADMIN_LOGIN_SUCCESS',
        'ADMIN_LOGOUT'
      ]
    },
    severity: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM'
    },
    ip: { type: String, required: true, index: true },
    userAgent: { type: String, default: '' },
    method: { type: String, default: '' },
    path: { type: String, default: '' },
    targetEmail: { type: String, default: '' },
    details: { type: String, default: '' }
  },
  { timestamps: true }
);

// Auto-expire logs after 30 days to keep database fast and lightweight
securityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const SecurityLog = mongoose.model('SecurityLog', securityLogSchema);
