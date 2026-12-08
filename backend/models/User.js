import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    role: { type: String, enum: ['admin', 'customer', 'staff'], default: 'customer' },
    isVerified: { type: Boolean, default: false },
    googleId: { type: String, default: null },
    avatar: { type: String, default: '' },
    verificationCode: { type: String, default: null },
    verificationCodeExpires: { type: Date, default: null },
    otpLastSentAt: { type: Date, default: null },
    resetPasswordCode: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorCode: { type: String, default: null },
    twoFactorExpires: { type: Date, default: null },
    twoFactorSecret: { type: String, default: null },
    // Bank-Grade Single-Device Session & Suspicious Multi-Location Shield
    activeSessionId: { type: String, default: null },
    lastLoginIp: { type: String, default: '' },
    lastLoginDevice: { type: String, default: '' },
    lastLoginAt: { type: Date, default: null },
    lastSeenAt: { type: Date, default: null },
    recentLoginHistory: [
      {
        ip: String,
        device: String,
        at: Date
      }
    ],
    securityLockedUntil: { type: Date, default: null },
    // Customer Multi-Device Sessions (Gmail-style Your Devices)
    customerSessions: [
      {
        sessionId: { type: String, required: true },
        deviceLabel: { type: String, default: 'Web Browser' },
        deviceType: { type: String, enum: ['desktop', 'mobile', 'tablet'], default: 'desktop' },
        browser: { type: String, default: '' },
        os: { type: String, default: '' },
        ip: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
        lastActiveAt: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

// Hash password before saving (bcrypt cost factor 12 for security)
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password
userSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

export const User = mongoose.model('User', userSchema);
