import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { API_CONFIG } from '../config/api';
import { apiService } from '../services/api';
import { useRestaurant } from './RestaurantContext';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);

const getCartStorageKey = (customerUser) => {
  const identifier =
    customerUser?.id ||
    customerUser?._id ||
    customerUser?.email?.toLowerCase()?.trim();
  return identifier
    ? `${API_CONFIG.STORAGE_KEYS.CART}_${identifier}`
    : `${API_CONFIG.STORAGE_KEYS.CART}_guest`;
};

const readCartItems = (storageKey) => {
  try {
    const saved = localStorage.getItem(storageKey);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const CartProvider = ({ children }) => {
  const { storeSettings } = useRestaurant();
  const { customerUser } = useAuth();

  const cartKey = useMemo(() => getCartStorageKey(customerUser), [customerUser]);

  const [cartState, setCartState] = useState(() => ({
    key: cartKey,
    items: readCartItems(cartKey)
  }));

  const [promoCode, setPromoCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [isCartBouncing, setIsCartBouncing] = useState(false);

  const items = useMemo(
    () => (cartState.key === cartKey ? cartState.items : readCartItems(cartKey)),
    [cartState, cartKey]
  );

  const triggerCartBounce = () => {
    setIsCartBouncing(true);
    setTimeout(() => {
      setIsCartBouncing(false);
    }, 600);
  };

  // Clear legacy shared unscoped cart key so items from previous sessions cannot leak across accounts
  useEffect(() => {
    try {
      localStorage.removeItem(API_CONFIG.STORAGE_KEYS.CART);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Switch active cart & reset applied promo whenever the logged-in customer changes
  useEffect(() => {
    setCartState((prev) => {
      if (prev.key === cartKey) return prev;
      return {
        key: cartKey,
        items: readCartItems(cartKey)
      };
    });
    setPromoCode('');
    setDiscountPercent(0);
  }, [cartKey]);

  useEffect(() => {
    try {
      localStorage.setItem(cartState.key, JSON.stringify(cartState.items));
    } catch {
      // Ignore storage quota errors
    }
  }, [cartState]);

  const updateItems = (updater) => {
    setCartState((prev) => {
      const baseItems = prev.key === cartKey ? prev.items : readCartItems(cartKey);
      const nextItems = typeof updater === 'function' ? updater(baseItems) : updater;
      return {
        key: cartKey,
        items: nextItems
      };
    });
  };

  const addToCart = (dish, quantity = 1, notes = '') => {
    triggerCartBounce();

    updateItems((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.dishId === dish.id && item.notes === notes
      );

      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + quantity
        };
        return updated;
      }

      const newItem = {
        cartItemId: `${dish.id}-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        dishId: dish.id,
        category: dish.category,
        name_km: dish.name_km,
        name_en: dish.name_en,
        price: Number(dish.price),
        image: dish.image,
        quantity,
        notes: notes || ''
      };
      return [...prev, newItem];
    });
  };

  const removeFromCart = (cartItemId) => {
    updateItems((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  const updateQuantity = (cartItemId, delta) => {
    updateItems((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const clearCart = () => {
    updateItems([]);
    setPromoCode('');
    setDiscountPercent(0);
  };

  const removePromo = () => {
    setPromoCode('');
    setDiscountPercent(0);
  };

  // Auto-clear applied promo immediately if Admin closes promo banner or disables all promos
  useEffect(() => {
    if (storeSettings?.announcement?.active === false || storeSettings?.promoAvailable === false) {
      setPromoCode('');
      setDiscountPercent(0);
    }
  }, [storeSettings?.announcement?.active, storeSettings?.promoAvailable]);

  const applyPromo = async (code) => {
    if (storeSettings?.announcement?.active === false || storeSettings?.promoAvailable === false) {
      return { success: false, error: 'Promotions are currently closed' };
    }
    if (!code || !code.trim()) {
      return { success: false, error: 'Please enter a promo code' };
    }
    const clean = code.trim().toUpperCase();
    try {
      // Strictly validate against server DB (never trust hardcoded client-side promo lists)
      const serverRes = await apiService.validatePromo(clean);
      if (serverRes?.success && Number(serverRes?.discount) > 0) {
        const minSpend = Number(serverRes.minSpend || 0);
        const currentSub = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
        if (minSpend > 0 && currentSub < minSpend) {
          return { success: false, error: `Minimum order of $${minSpend.toFixed(2)} required` };
        }
        setPromoCode(serverRes.code || clean);
        setDiscountPercent(Number(serverRes.discount));
        return { success: true, discount: Number(serverRes.discount), code: serverRes.code || clean };
      }
      return { success: false, error: serverRes?.error || 'Invalid or inactive promo code' };
    } catch (_) {
      return { success: false, error: 'Unable to validate promo code right now' };
    }
  };

  // Calculations based on dynamic store settings
  const feeBase = storeSettings?.standardDeliveryFee ?? 1.50;
  const freeThreshold = storeSettings?.freeDeliveryThreshold ?? 25.00;

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = (subtotal * discountPercent) / 100;
  const deliveryFee = items.length === 0 ? 0 : (subtotal >= freeThreshold ? 0 : feeBase);
  const total = Math.max(0, subtotal - discount + deliveryFee);

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        isCartBouncing,
        triggerCartBounce,
        subtotal,
        discount,
        discountPercent,
        deliveryFee,
        total,
        promoCode,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        applyPromo,
        removePromo
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
