import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    customerId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ['order', 'security', 'promo', 'vip'],
      default: 'order'
    },
    title_km: { type: String, required: true },
    title_en: { type: String, required: true },
    message_km: { type: String, required: true },
    message_en: { type: String, required: true },
    link: { type: String, default: '/account' },
    isRead: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// Auto-clean notifications older than 30 days
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2592000 });

export const Notification = mongoose.model('Notification', notificationSchema);
