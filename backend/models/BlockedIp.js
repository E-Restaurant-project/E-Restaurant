import mongoose from 'mongoose';

const blockedIpSchema = new mongoose.Schema(
  {
    ip: { type: String, required: true, unique: true, trim: true },
    reason: { type: String, default: 'Suspicious activity detected' },
    blockedBy: { type: String, default: 'auto' }, // 'auto' or admin name
    isAuto: { type: Boolean, default: false },
    expiresAt: { type: Date, default: null } // null = permanent manual block
  },
  { timestamps: true }
);

// Automatically remove expired temporary auto-blocks
blockedIpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const BlockedIp = mongoose.model('BlockedIp', blockedIpSchema);
