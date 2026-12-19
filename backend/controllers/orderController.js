import mongoose from 'mongoose';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { OrderItem } from '../models/OrderItem.js';
import { Dish } from '../models/Dish.js';
import { Setting } from '../models/Setting.js';
import { PromoCode } from '../models/PromoCode.js';
import { Promo } from '../models/Promo.js';
import { verifyBakongMd5ServerSide, getGeneratedKhqrMeta } from './paymentController.js';
import { pushCustomerNotification } from './notificationController.js';
import { Notification } from '../models/Notification.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

const escapeRegex = (str = '') => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const maskPhone = (phone = '') => {
  const s = String(phone).trim();
  if (s.length <= 4) return '****';
  return `${s.slice(0, 3)}****${s.slice(-2)}`;
};

// @desc    Get all orders
// @route   GET /api/orders
export const getOrders = async (req, res) => {
  try {
    const { status, search } = req.query;
    const query = {};

    if (status && status !== 'all') {
      query.status = status;
    }
    if (search) {
      const safeSearch = escapeRegex(String(search).slice(0, 100));
      query.$or = [
        { orderId: { $regex: safeSearch, $options: 'i' } },
        { customerName: { $regex: safeSearch, $options: 'i' } },
        { phone: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const orders = await Order.find(query).sort({ createdAt: -1 });
    res.json({ success: true, count: orders.length, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get orders for current authenticated customer
// @route   GET /api/orders/my-orders
export const getMyOrders = async (req, res) => {
  try {
    const user = req.user;
    if (!user || !user.email) {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }

    const cleanEmail = user.email.toLowerCase().trim();
    const escapedEmail = cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Strictly match orders belonging ONLY to this user's account (email or customer_id).
    // Note: Never match by phone number alone to prevent cross-account order leakage.
    const query = {
      $or: [
        { email: cleanEmail },
        { email: { $regex: new RegExp(`^${escapedEmail}$`, 'i') } }
      ]
    };

    if (user._id) {
      query.$or.push({ customer_id: String(user._id) });
    }

    const orders = await Order.find(query).sort({ createdAt: -1 });
    res.json({ success: true, count: orders.length, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single order by orderId
// @route   GET /api/orders/:orderId
export const getOrderById = async (req, res) => {
  try {
    const rawId = (req.params.orderId || '').trim();
    const cleanId = rawId.toUpperCase();
    const query = {
      $or: [
        { orderId: cleanId },
        { order_id: cleanId },
        { orderId: rawId },
        { order_id: rawId },
        ...(mongoose.Types.ObjectId.isValid(rawId) ? [{ _id: rawId }] : [])
      ]
    };
    const order = await Order.findOne(query);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const isAdmin = req.user && ['admin', 'superadmin', 'staff'].includes(req.user.role);
    const isOwner = req.user && (
      (order.customer_id && String(order.customer_id) === String(req.user._id)) ||
      (order.email && req.user.email && order.email.toLowerCase() === req.user.email.toLowerCase())
    );

    if (isAdmin) {
      return res.json({ success: true, data: order });
    }

    // SECURITY: Strip internal admin audit data (adminEmail, adminName, adminId) from public/customer responses
    const safeOrder = order.toObject();
    delete safeOrder.activityLogs;
    delete safeOrder.adminSale;
    delete safeOrder.lastUpdatedBy;

    // Mask customer PII for unauthenticated order tracking lookups
    if (!isOwner) {
      safeOrder.phone = maskPhone(safeOrder.phone);
      delete safeOrder.email;
      if (safeOrder.address) {
        safeOrder.address = safeOrder.address.split(',')[0] + ' (Protected)';
      }
    }

    res.json({ success: true, data: safeOrder });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new order (Server-Side Price Validation & Strict KHQR Enforced)
// @route   POST /api/orders
export const createOrder = async (req, res) => {
  try {
    const {
      customerName,
      phone,
      orderType = 'delivery',
      address = '',
      pickupTime = '',
      notes = '',
      items = [],
      paymentMethod,
      promoCode,
      khqrMd5,
      md5
    } = req.body;

    // 1. Strict Security Guard: Strictly reject any non-KHQR payment (blocks curl with cash/cod or console bypass)
    if (!paymentMethod || String(paymentMethod).trim().toLowerCase() !== 'khqr') {
      return res.status(400).json({
        success: false,
        message: 'Security Violation: Phum Yeung Restaurant strictly accepts only Bakong KHQR scan payments. Cash or COD is not allowed.'
      });
    }

    // 1b. Strict Server-Side Bakong KHQR MD5 Verification & Replay Protection
    const rawMd5 = String(khqrMd5 || md5 || '').trim().toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(rawMd5)) {
      return res.status(400).json({
        success: false,
        message: 'Payment verification required: valid Bakong KHQR MD5 transaction reference is missing.'
      });
    }

    // Prevent Replay Attack: ensure this Bakong MD5 has never been used for a previous order
    const existingPayment = await Payment.findOne({ khqr_ref: rawMd5 });
    if (existingPayment) {
      logSecurityEvent(req, {
        type: 'PAYMENT_FRAUD_ATTEMPT',
        severity: 'CRITICAL',
        details: `KHQR Replay Attack blocked: MD5 ${rawMd5} was already used`
      });
      return res.status(409).json({
        success: false,
        message: 'Security Violation: This Bakong KHQR payment reference has already been used for another order.'
      });
    }

    const bakongCheck = await verifyBakongMd5ServerSide(rawMd5);
    if (!bakongCheck.isPaid) {
      logSecurityEvent(req, {
        type: 'PAYMENT_FRAUD_ATTEMPT',
        severity: 'HIGH',
        details: `Unpaid order submission blocked: MD5 ${rawMd5} not verified by Bakong NBC`
      });
      return res.status(402).json({
        success: false,
        message: 'Payment not verified with Bakong NBC. Please complete the KHQR transfer first.'
      });
    }

    // 2. Validate Customer Details
    const cleanCustomerName = typeof customerName === 'string' ? customerName.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanOrderType = orderType === 'pickup' ? 'pickup' : 'delivery';
    const cleanAddress = typeof address === 'string' ? address.trim() : '';

    if (!cleanCustomerName || cleanCustomerName.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid customer name (minimum 2 characters).'
      });
    }

    if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid phone number (minimum 8 digits).'
      });
    }

    if (cleanOrderType === 'delivery' && (!cleanAddress || cleanAddress.length < 3)) {
      return res.status(400).json({
        success: false,
        message: 'Delivery address is required for delivery orders.'
      });
    }

    // 3. Validate Cart Items: Never trust prices or totals from the client request body
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Your cart is empty. Please select at least one dish.'
      });
    }

    if (items.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Too many items in a single order (maximum 50 line items).'
      });
    }

    // Layer 1 Graceful Payment Honour:
    // New QR generation is blocked when store is closed, so if a customer already completed
    // a real Bakong KHQR transfer just before Admin closed the shop, ALWAYS honour & persist their paid order!
    const settings = await Setting.findOne();

    // 4. Server-Side Price Verification: Fetch each dish directly from MongoDB
    let serverSubtotal = 0;
    const verifiedItems = [];

    for (const item of items) {
      const rawDishId = item.dishId || item.id || item._id;
      if (!rawDishId) {
        return res.status(400).json({
          success: false,
          message: 'Invalid item data in cart.'
        });
      }

      const dishQuery = mongoose.Types.ObjectId.isValid(rawDishId)
        ? { $or: [{ _id: rawDishId }, { dishId: rawDishId }] }
        : { dishId: rawDishId };

      const dish = await Dish.findOne(dishQuery);
      if (!dish) {
        return res.status(400).json({
          success: false,
          message: `Dish "${item.name_km || item.name_en || rawDishId}" was not found in our menu.`
        });
      }

      if (dish.inStock === false) {
        return res.status(400).json({
          success: false,
          message: `Dish "${dish.name_km || dish.name_en}" is currently sold out.`
        });
      }

      const quantity = Math.max(1, Math.min(99, parseInt(item.quantity, 10) || 1));
      const basePrice = Number(dish.price) || 0;

      // Single-source-of-truth: apply product-level (per-dish) discount only
      const dishDisc = Number(dish.discount_percent) > 0 ? Number(dish.discount_percent) : 0;
      const effectiveDisc = Math.min(90, Math.max(0, Math.round(dishDisc)));
      const truePrice = effectiveDisc > 0
        ? Math.max(0.0244, parseFloat((basePrice * (1 - effectiveDisc / 100)).toFixed(4)))
        : basePrice;

      serverSubtotal += truePrice * quantity;

      verifiedItems.push({
        dishId: dish._id.toString(),
        name_km: dish.name_km,
        name_en: dish.name_en || dish.name_km,
        image: dish.image,
        price: truePrice,
        quantity,
        notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 200) : ''
      });
    }

    // Round subtotal to 2 decimals
    serverSubtotal = Math.round(serverSubtotal * 100) / 100;

    // 5. Server-Side Delivery Fee & Exchange Rate from Setting Collection
    const toFiniteNum = (val, fallback) => {
      const n = Number(val ?? fallback);
      return Number.isFinite(n) ? n : fallback;
    };
    const standardDeliveryFee = toFiniteNum(settings?.standardDeliveryFee, 1.50);
    const freeDeliveryThreshold = toFiniteNum(settings?.freeDeliveryThreshold, 25.00);
    const khrRate = Number(settings?.khrRate) > 0 ? Number(settings.khrRate) : 4100;

    let serverDeliveryFee = 0;
    if (cleanOrderType === 'delivery') {
      serverDeliveryFee = serverSubtotal >= freeDeliveryThreshold ? 0 : standardDeliveryFee;
    }

    // 6. Server-Side Promo Code Validation (Unbypassable: requires global banner active + active DB promo)
    let serverDiscount = 0;
    let appliedPromoCode = null;
    let appliedDiscountPercent = 0;
    const promosEnabled = settings?.announcement?.active !== false;

    if (promoCode && typeof promoCode === 'string' && promoCode.trim()) {
      if (!promosEnabled) {
        return res.status(400).json({
          success: false,
          message: 'Promotions are currently closed. Please remove the promo code and try again.'
        });
      }

      const cleanCode = promoCode.trim().toUpperCase();
      // Authoritative check against Admin-managed Promo collection first
      const adminPromo = await Promo.findOne({ code: cleanCode });
      if (adminPromo) {
        if (adminPromo.active === false) {
          return res.status(400).json({
            success: false,
            message: 'This promo code is invalid or no longer active. Please remove it and try again.'
          });
        }
        appliedPromoCode = adminPromo.code;
        appliedDiscountPercent = Number(adminPromo.discount) || 0;
        serverDiscount = Math.round(((serverSubtotal * appliedDiscountPercent) / 100) * 100) / 100;
      } else {
        const promo = await PromoCode.findOne({ code: cleanCode, is_active: { $ne: false } });
        if (!promo) {
          return res.status(400).json({
            success: false,
            message: 'This promo code is invalid or no longer active. Please remove it and try again.'
          });
        }
        if (serverSubtotal < (promo.min_spend || 0)) {
          return res.status(400).json({
            success: false,
            message: `Minimum spend of $${Number(promo.min_spend).toFixed(2)} is required for promo code ${promo.code}.`
          });
        }
        appliedPromoCode = promo.code;
        if (promo.discount_type === 'percentage') {
          appliedDiscountPercent = Number(promo.discount_value) || 0;
          serverDiscount = Math.round(((serverSubtotal * appliedDiscountPercent) / 100) * 100) / 100;
        } else {
          serverDiscount = Math.min(serverSubtotal, Number(promo.discount_value) || 0);
        }
      }
    }

    // 7. Calculate Authoritative Final Total
    const serverTotal = Math.max(0, Math.round((serverSubtotal + serverDeliveryFee - serverDiscount) * 100) / 100);
    const serverTotalKhr = Math.round(serverTotal * khrRate);

    // 7b. Verify paid KHQR amount matches authoritative server total (prevents $0.01 QR paying for $50 order)
    const qrMeta = getGeneratedKhqrMeta(rawMd5);
    if (qrMeta) {
      const expectedAmount = qrMeta.currency === 'USD' ? serverTotal : serverTotalKhr;
      const tolerance = qrMeta.currency === 'USD' ? 0.05 : 200;
      if (Number(qrMeta.amount) + tolerance < expectedAmount) {
        return res.status(400).json({
          success: false,
          message: 'Security Violation: Paid KHQR amount does not match the verified order total.'
        });
      }
    }

    // 8. Generate Authoritative Order ID and ATOMICALLY claim Payment MD5 first (prevents TOCTOU race condition)
    const orderId = `PY-ORD-${Math.floor(100000 + Math.random() * 900000)}`;
    try {
      await Payment.create({
        payment_id: `PAY-${orderId}`,
        order_id: orderId,
        payment_method: 'khqr',
        khqr_ref: rawMd5,
        amount: serverTotal,
        currency: 'USD',
        status: 'paid'
      });
    } catch (payErr) {
      if (payErr?.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'Security Violation: This Bakong KHQR payment reference has already been used for another order.'
        });
      }
      throw payErr;
    }

    // 9. Persist Order (rollback claimed payment if order creation fails)
    let newOrder;
    try {
      newOrder = await Order.create({
        orderId,
        order_id: orderId,
        customer_id: req.user?._id ? String(req.user._id) : undefined,
        email: req.user?.email || (typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''),
        customerName: cleanCustomerName,
        phone: cleanPhone,
        orderType: cleanOrderType,
        address: cleanAddress,
        pickupTime: cleanOrderType === 'pickup' ? (pickupTime || '').slice(0, 50) : '',
        notes: typeof notes === 'string' ? notes.slice(0, 300) : '',
        paymentMethod: 'khqr',
        isPaid: true,
        items: verifiedItems,
        subtotal: serverSubtotal,
        deliveryFee: serverDeliveryFee,
        discount: serverDiscount,
        total: serverTotal,
        total_khr: serverTotalKhr,
        promoCode: appliedPromoCode,
        discountPercent: appliedDiscountPercent,
        status: 'pending'
      });
    } catch (orderErr) {
      await Payment.deleteOne({ khqr_ref: rawMd5 }).catch(() => {});
      throw orderErr;
    }

    // 10. Automatically create Authoritative OrderItem records in orderitems collection
    try {
      const orderItemDocs = verifiedItems.map((it, idx) => ({
        order_item_id: `ITEM-${newOrder.orderId}-${idx + 1}`,
        order_id: newOrder.orderId,
        product_id: it.dishId,
        quantity: it.quantity,
        price: it.price,
        notes: it.notes || ''
      }));
      await OrderItem.insertMany(orderItemDocs);
    } catch (itemErr) {
      console.warn('[OrderController] Warning: Could not create OrderItem records:', itemErr.message);
    }

    // 10b. Notify logged-in customer of Order Created + VIP $5+ milestone
    if (newOrder.customer_id) {
      pushCustomerNotification({
        customerId: newOrder.customer_id,
        type: 'order',
        title_km: `ការកុម្ម៉ង់ #${newOrder.orderId} ត្រូវបានទទួល!`,
        title_en: `Order #${newOrder.orderId} Received!`,
        message_km: `យើងបានទទួលការកុម្ម៉ង់តម្លៃ $${Number(newOrder.total).toFixed(2)} របស់អ្នកហើយ កំពុងរៀបចំជូន។`,
        message_en: `We received your $${Number(newOrder.total).toFixed(2)} order and are preparing it now.`,
        link: `/track/${newOrder.orderId}`
      });

      // Check VIP $5+ unlock milestone asynchronously
      (async () => {
        try {
          const validOrders = await Order.find({
            customer_id: newOrder.customer_id,
            status: { $ne: 'cancelled' }
          }).select('total');
          const spent = validOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
          if (spent >= 5) {
            const alreadyNotified = await Notification.exists({
              customerId: String(newOrder.customer_id),
              type: 'vip'
            });
            if (!alreadyNotified) {
              await pushCustomerNotification({
                customerId: newOrder.customer_id,
                type: 'vip',
                title_km: 'អបអរសាទរ! អ្នកបានក្លាយជាសមាជិក VIP ភូមិយើង',
                title_en: 'Congratulations! You Unlocked VIP Member Status',
                message_km: 'សូមអរគុណសម្រាប់ការគាំទ្រគ្រប់ $5+! អ្នកទទួលបានស្លាកសមាជិក VIP ភូមិយើងហើយ។',
                message_en: 'Thank you for reaching $5+ in orders! Your VIP Member badge is now active.',
                link: '/account'
              });
            }
          }
        } catch (_) {}
      })();
    }

    return res.status(201).json({ success: true, data: newOrder });
  } catch (error) {
    console.error('[OrderController] createOrder Error:', error);
    return res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update order status & record admin audit log
// @route   PATCH /api/orders/:orderId/status
export const updateOrderStatus = async (req, res) => {
  try {
    const rawId = (req.params.orderId || '').trim();
    const cleanId = rawId.toUpperCase();
    const { status, adminName } = req.body;
    const ALLOWED_STATUSES = ['pending', 'confirmed', 'preparing', 'delivering', 'completed', 'cancelled'];
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid order status value' });
    }

    const actingAdminName = adminName || req.user?.name || req.user?.username || req.user?.email || 'Admin';
    const actingAdminEmail = req.user?.email || '';
    const actingAdminId = req.user?._id?.toString() || '';

    const query = {
      $or: [
        { orderId: cleanId },
        { order_id: cleanId },
        { orderId: rawId },
        ...(mongoose.Types.ObjectId.isValid(rawId) ? [{ _id: rawId }] : [])
      ]
    };

    const existingOrder = await Order.findOne(query);
    if (!existingOrder) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const previousStatus = existingOrder.status;

    // Create Activity Log Entry
    const logEntry = {
      adminId: actingAdminId,
      adminName: actingAdminName,
      adminEmail: actingAdminEmail,
      action: 'STATUS_UPDATE',
      description: `ប្តូរស្ថានភាពពី "${previousStatus}" ទៅជា "${status}" ដោយ ${actingAdminName}`,
      timestamp: new Date()
    };

    existingOrder.status = status;
    existingOrder.lastUpdatedBy = actingAdminName;
    if (!existingOrder.adminSale) {
      existingOrder.adminSale = actingAdminName;
    }
    if (!Array.isArray(existingOrder.activityLogs)) {
      existingOrder.activityLogs = [];
    }
    existingOrder.activityLogs.unshift(logEntry);

    const savedOrder = await existingOrder.save();

    // Synchronize Payment status if order completed or cancelled
    try {
      if (status === 'completed') {
        await Payment.findOneAndUpdate({ order_id: cleanId }, { status: 'paid' });
      } else if (status === 'cancelled') {
        await Payment.findOneAndUpdate({ order_id: cleanId }, { status: 'failed' });
      }
    } catch (_) {}

    // Notify customer in real time when order status changes
    if (savedOrder.customer_id && status !== previousStatus) {
      const statusMessages = {
        confirmed: {
          title_km: `ការកុម្ម៉ង់ #${savedOrder.orderId} ត្រូវបានបញ្ជាក់`,
          title_en: `Order #${savedOrder.orderId} Confirmed`,
          message_km: 'ហាងបានបញ្ជាក់ទទួលការកុម្ម៉ង់របស់អ្នកហើយ។',
          message_en: 'Your order has been confirmed by our kitchen.'
        },
        preparing: {
          title_km: `កំពុងចម្អិនការកុម្ម៉ង់ #${savedOrder.orderId}`,
          title_en: `Preparing Order #${savedOrder.orderId}`,
          message_km: 'ចុងភៅភូមិយើងកំពុងចម្អិនម្ហូបថ្មីៗជូនអ្នក!',
          message_en: 'Our chefs are freshly preparing your meal now!'
        },
        delivering: {
          title_km: `កំពុងដឹកជញ្ជូនការកុម្ម៉ង់ #${savedOrder.orderId}`,
          title_en: `Order #${savedOrder.orderId} Is On The Way`,
          message_km: 'អ្នកដឹកជញ្ជូនកំពុងធ្វើដំណើរទៅរកទីតាំងរបស់អ្នក។',
          message_en: 'Our courier is on the way to your delivery address.'
        },
        completed: {
          title_km: `បានប្រគល់ការកុម្ម៉ង់ #${savedOrder.orderId} ជោគជ័យ!`,
          title_en: `Order #${savedOrder.orderId} Delivered!`,
          message_km: 'សូមអរគុណសម្រាប់ការកុម្ម៉ង់ពីភោជនីយដ្ឋាន ភូមិយើង!',
          message_en: 'Enjoy your meal! Thank you for ordering from Phum Yeung.'
        },
        cancelled: {
          title_km: `ការកុម្ម៉ង់ #${savedOrder.orderId} ត្រូវបានបោះបង់`,
          title_en: `Order #${savedOrder.orderId} Cancelled`,
          message_km: 'ការកុម្ម៉ង់នេះត្រូវបានបោះបង់។ សូមទាក់ទងមកហាងបើមានចម្ងល់។',
          message_en: 'This order has been cancelled. Contact support if needed.'
        }
      };
      const copy = statusMessages[status];
      if (copy) {
        pushCustomerNotification({
          customerId: savedOrder.customer_id,
          type: 'order',
          ...copy,
          link: `/track/${savedOrder.orderId}`
        });
      }
    }

    res.json({ success: true, data: savedOrder });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
