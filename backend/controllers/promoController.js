import mongoose from 'mongoose';
import { Promo } from '../models/Promo.js';
import { PromoCode } from '../models/PromoCode.js';
import { Setting } from '../models/Setting.js';

// @desc    Get all promos (Admin)
// @route   GET /api/promos
export const getPromos = async (req, res) => {
  try {
    const promos = await Promo.find().sort({ createdAt: -1 });
    const normalized = promos.map((p) => p.toObject());
    res.json({ success: true, count: normalized.length, data: normalized });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Validate a promo code (Strictly enforces global banner toggle & active status)
// @route   GET /api/promos/validate/:code
export const validatePromo = async (req, res) => {
  try {
    const setting = await Setting.findOne();
    if (setting?.announcement?.active === false) {
      return res.status(403).json({
        success: false,
        message: 'Promotions are currently closed'
      });
    }

    const cleanCode = String(req.params.code || '').trim().toUpperCase();
    if (!cleanCode) {
      return res.status(400).json({ success: false, message: 'Promo code is required' });
    }

    // Authoritative check against Admin-managed Promo collection first
    const promo = await Promo.findOne({ code: cleanCode });
    if (promo) {
      if (promo.active === false) {
        return res.status(400).json({ success: false, message: 'This promo code is currently inactive or expired' });
      }
      return res.json({
        success: true,
        discount: Number(promo.discount) || 0,
        discountType: 'percentage',
        minSpend: 0,
        code: promo.code
      });
    }

    // Fallback to legacy PromoCode collection if not present in Promo
    const promoDoc = await PromoCode.findOne({ code: cleanCode });
    if (promoDoc) {
      if (promoDoc.is_active === false) {
        return res.status(400).json({ success: false, message: 'This promo code is currently inactive or expired' });
      }
      return res.json({
        success: true,
        discount: Number(promoDoc.discount_value) || 0,
        discountType: promoDoc.discount_type || 'percentage',
        minSpend: Number(promoDoc.min_spend) || 0,
        code: promoDoc.code
      });
    }

    return res.status(404).json({ success: false, message: 'Invalid promo code' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a promo code
// @route   POST /api/promos
export const createPromo = async (req, res) => {
  try {
    const { code, discount, description, active } = req.body;
    const promo = await Promo.create({
      code: code.trim().toUpperCase(),
      discount: Number(discount),
      description,
      active: active !== false
    });
    res.status(201).json({ success: true, data: promo });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update a promo code
// @route   PUT /api/promos/:id
export const updatePromo = async (req, res) => {
  try {
    const rawId = req.params.id;
    const updateData = { ...req.body };
    if (updateData.code) {
      updateData.code = String(updateData.code).trim().toUpperCase();
    }
    if (updateData.discount !== undefined) {
      updateData.discount = Number(updateData.discount);
    }

    const query = mongoose.Types.ObjectId.isValid(rawId)
      ? { $or: [{ _id: rawId }, { code: String(rawId).toUpperCase() }] }
      : { code: String(rawId).toUpperCase() };

    const promo = await Promo.findOneAndUpdate(query, updateData, {
      new: true,
      runValidators: true
    });
    if (!promo) {
      return res.status(404).json({ success: false, message: 'Promo code not found' });
    }
    res.json({ success: true, data: promo });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete a promo code
// @route   DELETE /api/promos/:id
export const deletePromo = async (req, res) => {
  try {
    const rawId = req.params.id;
    const query = mongoose.Types.ObjectId.isValid(rawId)
      ? { $or: [{ _id: rawId }, { code: String(rawId).toUpperCase() }] }
      : { code: String(rawId).toUpperCase() };

    const promo = await Promo.findOneAndDelete(query);
    if (!promo) {
      return res.status(404).json({ success: false, message: 'Promo code not found' });
    }
    res.json({ success: true, message: 'Promo code removed' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
