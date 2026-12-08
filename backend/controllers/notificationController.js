import { Notification } from '../models/Notification.js';
import { Setting } from '../models/Setting.js';
import { Promo } from '../models/Promo.js';
import { PromoCode } from '../models/PromoCode.js';

/**
 * Safe fire-and-forget helper to create a customer notification without ever interrupting core flows
 */
export const pushCustomerNotification = async ({
  customerId,
  type = 'order',
  title_km,
  title_en,
  message_km,
  message_en,
  link = '/account'
}) => {
  try {
    if (!customerId) return null;
    return await Notification.create({
      customerId: String(customerId),
      type,
      title_km,
      title_en,
      message_km,
      message_en,
      link
    });
  } catch (err) {
    console.warn('[Notification] Push skipped:', err.message);
    return null;
  }
};

// @desc    Get logged-in customer's notifications (+ live promo if active in Admin)
// @route   GET /api/notifications
export const getMyNotifications = async (req, res) => {
  try {
    const customerId = String(req.user._id);
    const [docs, setting, activePromos, activePromoCodes] = await Promise.all([
      Notification.find({ customerId }).sort({ createdAt: -1 }).limit(25),
      Setting.findOne(),
      Promo.countDocuments({ active: true }),
      PromoCode.countDocuments({ is_active: { $ne: false } })
    ]);

    const items = docs.map((d) => ({
      id: String(d._id),
      type: d.type,
      title_km: d.title_km,
      title_en: d.title_en,
      message_km: d.message_km,
      message_en: d.message_en,
      link: d.link || '/account',
      isRead: Boolean(d.isRead),
      createdAt: d.createdAt
    }));

    // Include live Promo alert ONLY when Admin has banner active AND at least 1 active promo code
    const hasPromo = setting?.announcement?.active !== false && activePromos + activePromoCodes > 0;
    if (hasPromo && (setting?.announcement?.text_km || setting?.announcement?.text_en)) {
      items.push({
        id: 'live-promo-announcement',
        type: 'promo',
        title_km: 'ប្រូម៉ូសិនពិសេសកំពុងដំណើរការ!',
        title_en: 'Active Promotion Available!',
        message_km: setting.announcement.text_km || setting.announcement.text_en,
        message_en: setting.announcement.text_en || setting.announcement.text_km,
        link: '/menu',
        isRead: true, // Informational live banner alert (doesn't spam unread badge)
        createdAt: setting.updatedAt || new Date().toISOString()
      });
    }

    const unreadCount = items.filter((n) => !n.isRead).length;

    res.json({
      success: true,
      unreadCount,
      data: items
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Mark a single notification as read (IDOR-safe: scoped to req.user._id)
// @route   PUT /api/notifications/:id/read
export const markNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (id === 'live-promo-announcement') {
      return res.json({ success: true });
    }
    await Notification.findOneAndUpdate(
      { _id: id, customerId: String(req.user._id) },
      { $set: { isRead: true } }
    );
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Mark all notifications as read for current customer
// @route   PUT /api/notifications/read-all
export const markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { customerId: String(req.user._id), isRead: false },
      { $set: { isRead: true } }
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
