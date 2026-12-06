/**
 * Discount utility functions for Phum Yeung Restaurant
 * Single-source-of-truth: Product-level (per-dish) discounts only.
 */

export const getDiscountBreakdown = (dish) => {
  if (!dish) return { dishDisc: 0, catDisc: 0, total: 0 };

  let dishDisc = 0;
  if (dish.discount_percent !== undefined && dish.discount_percent !== null) {
    const d = Number(dish.discount_percent);
    if (!isNaN(d) && d > 0) dishDisc = d;
  }

  const total = Math.min(90, Math.max(0, Math.round(dishDisc)));
  return { dishDisc: total, catDisc: 0, total };
};

export const getEffectiveDiscount = (dish) => {
  return getDiscountBreakdown(dish).total;
};

export const getDiscountedPrice = (dish) => {
  if (!dish) return 0;
  const originalUsd = Number(dish.price) || 0;
  const discountPct = getEffectiveDiscount(dish);

  if (discountPct <= 0) return originalUsd;

  const discountedUsd = originalUsd * (1 - discountPct / 100);
  return Math.max(0.0244, parseFloat(discountedUsd.toFixed(4)));
};

export const getDiscountedPriceKHR = (dish, _ignored = {}, khrRate = 4100) => {
  if (!dish) return 0;
  const originalKhr = dish.price_khr !== undefined && dish.price_khr !== null
    ? Number(dish.price_khr)
    : Math.round((Number(dish.price) || 0) * khrRate);

  const discountPct = getEffectiveDiscount(dish);
  if (discountPct <= 0) return Math.max(100, originalKhr);

  const discountedKhr = Math.round(originalKhr * (1 - discountPct / 100));
  return Math.max(100, discountedKhr);
};
