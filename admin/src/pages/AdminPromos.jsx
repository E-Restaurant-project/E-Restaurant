import React, { useState, useMemo } from 'react';
import {
  Tag,
  Percent,
  UtensilsCrossed,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Search,
  Save,
  Sparkles,
  Flame,
  Check,
  RefreshCw,
  Edit2,
  Megaphone,
  X
} from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useRestaurant } from '../hooks/useRestaurant';
import { useToast } from '../hooks/useToast';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { CustomSelect } from '../components/common/CustomSelect';
import { DeleteConfirmModal } from '../components/admin/DeleteConfirmModal';
import { getImageUrl } from '../config/api';
import { getEffectiveDiscount, getDiscountedPrice, getDiscountedPriceKHR } from '../utils/discount';

export const AdminPromos = () => {
  const { t, language, formatCurrency } = useLanguage();
  const {
    promoCodes,
    addPromoCode,
    updatePromoCode,
    deletePromoCode,
    storeSettings,
    updateStoreSettings,
    updateDishDiscount,
    dishes,
    allCategories,
    categories: restaurantCategories
  } = useRestaurant();
  const { showToast } = useToast();
  const isKm = language === 'km';

  // Active Management Tab: 'product' | 'vouchers'
  const [activeTab, setActiveTab] = useState('product');

  // Categories list
  const categoryList = (restaurantCategories || []).filter((c) => c.id !== 'all');

  // Product Discounts state
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductCategory, setSelectedProductCategory] = useState('all');

  // Promo Code Modal & Form State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [promoToEdit, setPromoToEdit] = useState(null);
  const [promoToDelete, setPromoToDelete] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newDiscount, setNewDiscount] = useState('15');
  const [newDesc, setNewDesc] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [showOnBanner, setShowOnBanner] = useState(false);
  const [editBannerKm, setEditBannerKm] = useState('');
  const [editBannerEn, setEditBannerEn] = useState('');
  const [error, setError] = useState('');

  // Custom Banner Modal State
  const [isBannerModalOpen, setIsBannerModalOpen] = useState(false);
  const [customBannerKm, setCustomBannerKm] = useState('');
  const [customBannerEn, setCustomBannerEn] = useState('');

  const handleOpenEditBanner = () => {
    setCustomBannerKm(storeSettings?.announcement?.text_km || '');
    setCustomBannerEn(storeSettings?.announcement?.text_en || '');
    setIsBannerModalOpen(true);
  };

  const handleSaveCustomBanner = async (e) => {
    e.preventDefault();
    try {
      await updateStoreSettings({
        ...storeSettings,
        announcement: {
          ...storeSettings?.announcement,
          active: true,
          text_km: customBannerKm.trim(),
          text_en: customBannerEn.trim()
        }
      });
      showToast(isKm ? 'បានរក្សាទុកសារ Banner ជោគជ័យ' : 'Banner text saved', 'success');
      setIsBannerModalOpen(false);
    } catch (_) {
      showToast(isKm ? 'បរាជ័យ' : 'Failed', 'error');
    }
  };

  // 1. Product (Dish) Discount Instant Handler
  const handleSaveDishDiscount = async (dishId, discountPct) => {
    try {
      const num = Math.min(90, Math.max(0, Math.round(Number(discountPct) || 0)));
      await updateDishDiscount(dishId, num);
      showToast(
        isKm
          ? num > 0
            ? `បានកំណត់បញ្ចុះតម្លៃ ${num}% សម្រាប់មុខម្ហូបជោគជ័យ!`
            : `បានលុបការបញ្ចុះតម្លៃលើមុខម្ហូបនេះ!`
          : num > 0
            ? `Set ${num}% discount for dish successfully!`
            : `Removed discount for this dish!`,
        'success'
      );
    } catch (err) {
      showToast(isKm ? 'មិនអាចរក្សាទុកបានទេ' : 'Could not save discount', 'error');
    }
  };

  // 3. Promo Voucher Code Submit
  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!newCode.trim()) {
      setError(t('checkout.validation_required'));
      return;
    }
    const discountVal = Number(newDiscount);
    if (isNaN(discountVal) || discountVal <= 0 || discountVal > 100) {
      setError('Please enter a valid discount between 1% and 100%');
      return;
    }

    await addPromoCode({
      code: newCode,
      discount: discountVal,
      description: newDesc,
      active: isActive
    });

    showToast(isKm ? 'បានបង្កើតកូដបញ្ចុះតម្លៃថ្មីជោគជ័យ!' : 'New promo code created successfully!', 'success');
    setIsAddModalOpen(false);
    setNewCode('');
    setNewDesc('');
    setIsActive(true);
    setError('');
  };

  // Open Edit Promo Modal
  const handleOpenEdit = (promo) => {
    const code = promo.code || '';
    const disc = promo.discount || 15;
    const featured = isPromoFeaturedOnBanner(promo);
    setPromoToEdit(promo);
    setNewCode(code);
    setNewDiscount(String(disc));
    setNewDesc(promo.description || '');
    setIsActive(promo.active !== false);
    setShowOnBanner(featured);
    setEditBannerKm(
      featured && storeSettings?.announcement?.text_km
        ? storeSettings.announcement.text_km
        : `ប្រើប្រាស់កូដ ${code} ដើម្បីទទួលបានការបញ្ចុះតម្លៃ ${disc}% គ្រប់មុខទំនិញទាំងអស់`
    );
    setEditBannerEn(
      featured && storeSettings?.announcement?.text_en
        ? storeSettings.announcement.text_en
        : `Use coupon ${code} to get a ${disc}% discount on all items.`
    );
    setError('');
    setIsEditModalOpen(true);
  };

  // Submit Edit Promo
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!newCode.trim()) {
      setError(t('checkout.validation_required'));
      return;
    }
    const discountVal = Number(newDiscount);
    if (isNaN(discountVal) || discountVal <= 0 || discountVal > 100) {
      setError('Please enter a valid discount between 1% and 100%');
      return;
    }

    const cleanCode = newCode.trim().toUpperCase();
    const targetId = promoToEdit?.id || promoToEdit?._id || promoToEdit?.code;
    // Automatically keep promo active when featured on the customer banner
    const finalActive = showOnBanner ? true : isActive;
    await updatePromoCode(targetId, {
      code: cleanCode,
      discount: discountVal,
      description: newDesc.trim(),
      active: finalActive
    });

    // Sync customer top announcement banner directly from Edit Promo modal
    if (showOnBanner) {
      await updateStoreSettings({
        ...storeSettings,
        announcement: {
          active: true,
          featuredCode: cleanCode,
          text_km: editBannerKm.trim() || `ប្រើប្រាស់កូដ ${cleanCode} ដើម្បីទទួលបានការបញ្ចុះតម្លៃ ${discountVal}% គ្រប់មុខទំនិញទាំងអស់`,
          text_en: editBannerEn.trim() || `Use coupon ${cleanCode} to get a ${discountVal}% discount on all items.`
        }
      });
    } else if (promoToEdit && isPromoFeaturedOnBanner(promoToEdit)) {
      await updateStoreSettings({
        ...storeSettings,
        announcement: {
          ...storeSettings?.announcement,
          active: false,
          featuredCode: ''
        }
      });
    }

    showToast(
      isKm
        ? `បានកែសម្រួលកូដ ${cleanCode} (${discountVal}%) ជោគជ័យ!`
        : `Promo code ${cleanCode} updated to ${discountVal}% successfully!`,
      'success'
    );
    setIsEditModalOpen(false);
    setPromoToEdit(null);
  };

  // Check if promo is currently the active featured banner on customer side
  const isPromoFeaturedOnBanner = (promo) => {
    if (!storeSettings?.announcement?.active) return false;
    if (storeSettings?.announcement?.featuredCode) {
      return String(storeSettings.announcement.featuredCode).toUpperCase() === String(promo.code).toUpperCase();
    }
    const km = String(storeSettings?.announcement?.text_km || '').toUpperCase();
    const en = String(storeSettings?.announcement?.text_en || '').toUpperCase();
    const code = String(promo.code || '').toUpperCase();
    return km.includes(code) || en.includes(code);
  };

  // 1-Click Feature on Top Announcement Banner
  const handleFeatureOnBanner = async (promo) => {
    try {
      // Ensure the promo code itself is active in the database before featuring it on the banner
      if (promo.active === false) {
        const targetId = promo.id || promo._id || promo.code;
        await updatePromoCode(targetId, { active: true });
      }
      const bannerKm = `ប្រើប្រាស់កូដ ${promo.code} ដើម្បីទទួលបានការបញ្ចុះតម្លៃ ${promo.discount}% គ្រប់មុខទំនិញទាំងអស់`;
      const bannerEn = `Use coupon ${promo.code} to get a ${promo.discount}% discount on all items.`;
      await updateStoreSettings({
        ...storeSettings,
        announcement: {
          active: true,
          featuredCode: promo.code,
          text_km: bannerKm,
          text_en: bannerEn
        }
      });
      showToast(
        isKm
          ? `បានដាក់ផ្សាយកូដ ${promo.code} (-${promo.discount}%) លើរបារប្រកាសរបស់អតិថិជនជោគជ័យ!`
          : `Featured ${promo.code} (-${promo.discount}%) on Customer Announcement Banner!`,
        'success'
      );
    } catch (_) {
      showToast(isKm ? 'មិនអាចដាក់ផ្សាយបានទេ' : 'Failed to update banner', 'error');
    }
  };

  // Turn off or remove promo from banner
  const handleRemoveFromBanner = async () => {
    try {
      await updateStoreSettings({
        ...storeSettings,
        announcement: {
          ...storeSettings?.announcement,
          active: false,
          featuredCode: ''
        }
      });
      showToast(
        isKm ? 'បានដកកូដចេញពីរបារប្រកាស Banner អតិថិជនរួចរាល់' : 'Announcement banner deactivated',
        'info'
      );
    } catch (_) {
      showToast(isKm ? 'បរាជ័យក្នុងការបិទ Banner' : 'Failed to turn off banner', 'error');
    }
  };

  const handleToggleBannerActive = async () => {
    try {
      const nextActive = !storeSettings?.announcement?.active;
      await updateStoreSettings({
        ...storeSettings,
        announcement: {
          ...storeSettings?.announcement,
          active: nextActive
        }
      });
      showToast(
        nextActive
          ? (isKm ? 'បានបើកបង្ហាញ Banner លើគេហទំព័រអតិថិជន' : 'Customer banner is now LIVE')
          : (isKm ? 'បានបិទការបង្ហាញ Banner លើគេហទំព័រអតិថិជន' : 'Customer banner is now OFF'),
        nextActive ? 'success' : 'info'
      );
    } catch (_) {
      showToast(isKm ? 'បរាជ័យ' : 'Failed to toggle banner', 'error');
    }
  };

  const handleToggleActive = async (promo) => {
    const targetId = promo.id || promo._id || promo.code;
    const nextActive = promo.active === false;
    await updatePromoCode(targetId, { active: nextActive });
    showToast(
      isKm
        ? `បានប្តូរស្ថានភាពកូដ ${promo.code} ទៅជា ${nextActive ? 'បើកដំណើរការ (Active)' : 'បិទ (Inactive)'}`
        : `Promo code ${promo.code} set to ${nextActive ? 'Active' : 'Inactive'}`,
      nextActive ? 'success' : 'info'
    );
  };

  const handleDelete = (promo) => {
    setPromoToDelete(promo);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = () => {
    if (promoToDelete) {
      deletePromoCode(promoToDelete.id);
      showToast(isKm ? 'បានលុបកូដជោគជ័យ' : 'Promo code deleted', 'info');
      setIsDeleteModalOpen(false);
      setPromoToDelete(null);
    }
  };

  // Filtered dishes for Product Discount tab
  const filteredDishes = useMemo(() => {
    return dishes.filter((dish) => {
      if (selectedProductCategory !== 'all') {
        const dCat = String(dish.category || '').toLowerCase().trim();
        const tCat = String(selectedProductCategory).toLowerCase().trim();
        if (dCat !== tCat) return false;
      }
      if (productSearch.trim()) {
        const q = productSearch.toLowerCase().trim();
        const matchKm = (dish.name_km || '').toLowerCase().includes(q);
        const matchEn = (dish.name_en || '').toLowerCase().includes(q);
        if (!matchKm && !matchEn) return false;
      }
      return true;
    });
  }, [dishes, selectedProductCategory, productSearch]);

  const activeDishDealsCount = dishes.filter((d) => Number(d.discount_percent) > 0).length;

  return (
    <div>
      {/* Top Header */}
      <div className="admin-topbar">
        <div>
          <h1 className="admin-topbar__title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Percent size={24} color="var(--color-primary)" />
            <span>{isKm ? 'ការគ្រប់គ្រងការបញ្ចុះតម្លៃ & ប្រូម៉ូសិន' : 'Discounts & Promotions Hub'}</span>
          </h1>
        </div>

        {activeTab === 'vouchers' && (
          <Button variant="primary" size="sm" onClick={() => setIsAddModalOpen(true)} icon={<Plus size={16} />}>
            {t('admin.add_promo')}
          </Button>
        )}
      </div>

      <div className="admin-content">
        {/* Modern Segmented Pill Switch (2-Option Toggle) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: 'var(--space-lg)'
          }}
        >
          <div
            role="tablist"
            aria-label={isKm ? 'ប្តូរផ្នែកប្រូម៉ូសិន' : 'Switch promotion mode'}
            style={{
              position: 'relative',
              display: 'inline-grid',
              gridTemplateColumns: '1fr 1fr',
              padding: '5px',
              backgroundColor: '#f1ece4',
              borderRadius: '14px',
              border: '1px solid rgba(139, 21, 56, 0.12)',
              boxShadow: 'inset 0 2px 5px rgba(0, 0, 0, 0.05)',
              minWidth: 'min(100%, 440px)'
            }}
          >
            {/* Sliding Active Pill Indicator */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '5px',
                bottom: '5px',
                left: '5px',
                width: 'calc(50% - 5px)',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #8b1538 0%, #b91c1c 100%)',
                boxShadow: '0 4px 12px rgba(139, 21, 56, 0.28)',
                transform: activeTab === 'vouchers' ? 'translateX(100%)' : 'translateX(0%)',
                transition: 'transform 0.28s cubic-bezier(0.34, 1.25, 0.64, 1)',
                pointerEvents: 'none',
                zIndex: 0
              }}
            />

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'product'}
              onClick={() => setActiveTab('product')}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 18px',
                border: 'none',
                backgroundColor: 'transparent',
                color: activeTab === 'product' ? '#ffffff' : '#64748b',
                fontWeight: 700,
                fontSize: '0.9rem',
                borderRadius: '10px',
                cursor: 'pointer',
                transition: 'color 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <UtensilsCrossed size={16} />
              <span>{isKm ? 'បញ្ចុះតម្លៃមុខម្ហូប' : 'Product Deals'}</span>
              {activeDishDealsCount > 0 && (
                <span
                  style={{
                    backgroundColor: activeTab === 'product' ? 'rgba(255, 255, 255, 0.22)' : '#fee2e2',
                    color: activeTab === 'product' ? '#ffffff' : '#dc2626',
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    fontWeight: 800,
                    transition: 'all 0.2s ease'
                  }}
                >
                  {activeDishDealsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'vouchers'}
              onClick={() => setActiveTab('vouchers')}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 18px',
                border: 'none',
                backgroundColor: 'transparent',
                color: activeTab === 'vouchers' ? '#ffffff' : '#64748b',
                fontWeight: 700,
                fontSize: '0.9rem',
                borderRadius: '10px',
                cursor: 'pointer',
                transition: 'color 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <Percent size={16} />
              <span>{isKm ? 'កូដប្រូម៉ូសិន' : 'Voucher Codes'}</span>
              <span
                style={{
                  backgroundColor: activeTab === 'vouchers' ? 'rgba(255, 255, 255, 0.22)' : '#e0f2fe',
                  color: activeTab === 'vouchers' ? '#ffffff' : '#0284c7',
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  fontWeight: 800,
                  transition: 'all 0.2s ease'
                }}
              >
                {promoCodes.length}
              </span>
            </button>
          </div>
        </div>

        {/* TAB 1: PRODUCT (DISH) DISCOUNTS */}
        {activeTab === 'product' && (
          <div className="admin-card">
            <div className="admin-card__header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', color: 'var(--color-primary-dark)', margin: 0 }}>
                  {isKm ? 'បញ្ចុះតម្លៃតាមមុខម្ហូបនីមួយៗ (Product-Level Discounts)' : 'Product-Specific Discounts'}
                </h3>
              </div>

              {/* Filters */}
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ minWidth: '220px', position: 'relative' }}>
                  <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    className="form-input"
                    placeholder={isKm ? 'ស្វែងរកមុខម្ហូប...' : 'Search dish...'}
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    style={{ paddingLeft: '36px', height: '40px', fontSize: '0.85rem' }}
                  />
                </div>

                <div style={{ minWidth: '200px' }}>
                  <CustomSelect
                    options={[{ id: 'all', label: isKm ? 'គ្រប់ប្រភេទទាំងអស់' : 'All Categories' }, ...categoryList.map((c) => ({
                      id: c.id,
                      label: isKm ? c.label_km : c.label_en
                    }))]}
                    value={selectedProductCategory}
                    onChange={(val) => setSelectedProductCategory(val)}
                  />
                </div>
              </div>
            </div>

            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Photo</th>
                    <th>{isKm ? 'ឈ្មោះមុខម្ហូប' : 'Dish Name'}</th>
                    <th>{isKm ? 'តម្លៃដើម' : 'Original Price'}</th>
                    <th>{isKm ? 'បញ្ចុះតម្លៃ (% OFF) - ចុចអនុវត្តភ្លាម' : 'Set Discount (% OFF) - Instant Click'}</th>
                    <th>{isKm ? 'តម្លៃក្រោយបញ្ចុះរួច' : 'Discounted Price'}</th>
                    <th>{isKm ? 'សកម្មភាព' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDishes.map((dish) => {
                    const originalKhr = dish.price_khr || Math.max(100, Math.round(Number(dish.price || 0) * 4100));
                    const currentDishDisc = Number(dish.discount_percent || 0);
                    const effectiveDisc = getEffectiveDiscount(dish);

                    const finalPriceKhr = Math.round(originalKhr * (1 - effectiveDisc / 100));
                    const finalPriceUsd = (Number(dish.price || 0) * (1 - effectiveDisc / 100)).toFixed(2);

                    return (
                      <tr key={dish.id}>
                        <td style={{ width: '60px' }}>
                          <img
                            src={getImageUrl(dish.image)}
                            alt={dish.name_en}
                            className="admin-table__img"
                            style={{ width: '46px', height: '46px', borderRadius: '10px' }}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=200&q=80';
                            }}
                          />
                        </td>
                        <td>
                          <div>
                            <strong style={{ fontSize: '0.92rem', color: '#1e293b' }}>
                              {dish.name_km}
                            </strong>
                            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                              {dish.name_en}
                            </div>
                            <span className="badge badge--info" style={{ fontSize: '0.7rem', marginTop: '2px' }}>
                              {categoryList.find((c) => c.id === dish.category)?.[isKm ? 'label_km' : 'label_en'] || dish.category}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#334155' }}>
                            {originalKhr.toLocaleString()} ៛
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                            ≈ ${(dish.price || 0).toFixed(2)}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
                            {[0, 10, 15, 20, 30, 50].map((pct) => {
                              const isSelected = currentDishDisc === pct;
                              return (
                                <button
                                  type="button"
                                  key={pct}
                                  onClick={() => handleSaveDishDiscount(dish.id, pct)}
                                  title={pct === 0 ? 'Clear dish discount' : `Apply ${pct}% off`}
                                  style={{
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    border: '1.5px solid',
                                    borderColor: isSelected ? '#dc2626' : '#cbd5e1',
                                    backgroundColor: isSelected ? '#dc2626' : '#ffffff',
                                    color: isSelected ? '#ffffff' : '#334155',
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                    boxShadow: isSelected ? '0 2px 6px rgba(220, 38, 38, 0.3)' : 'none'
                                  }}
                                >
                                  {pct === 0 ? '0%' : `-${pct}%`}
                                </button>
                              );
                            })}
                          </div>
                          {currentDishDisc > 0 && (
                            <span style={{ fontSize: '0.72rem', color: '#dc2626', display: 'block', marginTop: '4px', fontWeight: 600 }}>
                              {isKm ? `បញ្ចុះតាមមុខម្ហូប: -${currentDishDisc}%` : `Dish Deal: -${currentDishDisc}%`}
                            </span>
                          )}
                        </td>
                        <td>
                          {effectiveDisc > 0 ? (
                            <div>
                              <div style={{ fontWeight: 800, color: '#dc2626', fontSize: '0.95rem' }}>
                                {finalPriceKhr.toLocaleString()} ៛
                                <span style={{ marginLeft: '4px', fontSize: '0.7rem', backgroundColor: '#fee2e2', padding: '1px 5px', borderRadius: '4px' }}>
                                  -{effectiveDisc}%
                                </span>
                              </div>
                              <div style={{ fontSize: '0.75rem', textDecoration: 'line-through', color: '#94a3b8' }}>
                                {originalKhr.toLocaleString()} ៛ (≈ ${finalPriceUsd})
                              </div>
                            </div>
                          ) : (
                            <span style={{ color: '#64748b', fontSize: '0.85rem' }}>
                              {originalKhr.toLocaleString()} ៛
                            </span>
                          )}
                        </td>
                        <td>
                          {currentDishDisc > 0 ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleSaveDishDiscount(dish.id, 0)}
                              style={{ color: '#dc2626', fontSize: '0.78rem' }}
                            >
                              {isKm ? 'លុប' : 'Clear'}
                            </Button>
                          ) : (
                            <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: PROMO VOUCHER CODES */}
        {activeTab === 'vouchers' && (
          <div className="admin-card">
            <div className="admin-card__header" style={{ paddingBottom: '14px' }}>
              <h3 style={{ fontSize: '1.08rem', color: 'var(--color-primary-dark)', margin: 0 }}>
                {isKm ? 'កូដប្រូម៉ូសិន' : 'Promo Codes'}
              </h3>
              <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                {promoCodes.length} {isKm ? 'កូដ' : 'Codes'}
              </span>
            </div>

            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t('admin.promo_code')}</th>
                    <th>{t('admin.promo_discount')}</th>
                    <th>Description</th>
                    <th>{isKm ? 'ស្ថានភាព' : 'Status'}</th>
                    <th>{t('admin.action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {promoCodes.map((p) => {
                    const isFeatured = isPromoFeaturedOnBanner(p);
                    return (
                      <tr key={p.id} style={{ backgroundColor: isFeatured ? '#fffbeb' : undefined }}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Tag size={16} color="var(--color-primary)" />
                              <strong style={{ fontSize: '1.05rem', color: 'var(--color-primary-dark)', letterSpacing: '0.05em' }}>
                                {p.code}
                              </strong>
                            </div>
                            {isFeatured && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  backgroundColor: '#fef3c7',
                                  color: '#92400e',
                                  border: '1px solid #fde68a',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '12px'
                                }}
                              >
                                <Megaphone size={11} />
                                {isKm ? 'កំពុងផ្សាយលើ Banner' : 'Live on Banner'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--color-accent)' }}>
                          {p.discount}% OFF
                        </td>
                        <td>{p.description || 'Special Promotion'}</td>
                        <td>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(p)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 10px',
                              borderRadius: '9999px',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: p.active !== false ? '1px solid #86efac' : '1px solid #fca5a5',
                              backgroundColor: p.active !== false ? '#dcfce7' : '#fee2e2',
                              color: p.active !== false ? '#166534' : '#b91c1c'
                            }}
                            title={isKm ? 'ចុចដើម្បីបើក ឬបិទកូដនេះ' : 'Click to toggle active status'}
                          >
                            {p.active !== false ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                            <span>{p.active !== false ? (isKm ? 'បើកប្រើ' : 'Active') : (isKm ? 'បានបិទ' : 'Inactive')}</span>
                          </button>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn--outline btn--sm"
                              onClick={() => handleOpenEdit(p)}
                              style={{ fontSize: '0.75rem', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              title={isKm ? 'កែប្រែ % ឬកូដ' : 'Edit discount % or code'}
                            >
                              <Edit2 size={13} />
                              <span>{isKm ? 'កែប្រែ' : 'Edit'}</span>
                            </button>

                            {isFeatured ? (
                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={handleRemoveFromBanner}
                                style={{
                                  fontSize: '0.75rem',
                                  padding: '4px 8px',
                                  backgroundColor: '#fee2e2',
                                  color: '#b91c1c',
                                  border: '1px solid #fca5a5',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer'
                                }}
                                title={isKm ? 'ដកចេញពីរបារប្រកាសលើកំពូលគេហទំព័រ' : 'Remove from top announcement banner'}
                              >
                                <X size={13} />
                                <span>{isKm ? 'ដកពី Banner' : 'Remove Banner'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn--outline btn--sm"
                                onClick={() => handleFeatureOnBanner(p)}
                                style={{
                                  fontSize: '0.75rem',
                                  padding: '4px 8px',
                                  color: 'var(--color-primary)',
                                  borderColor: 'var(--color-primary)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer'
                                }}
                                title={isKm ? 'ដាក់បង្ហាញលើរបារប្រកាសលើកំពូលគេហទំព័រ' : 'Display this promo on announcement banner'}
                              >
                                <Megaphone size={13} />
                                <span>{isKm ? 'ដាក់លើ Banner' : 'To Banner'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => handleDelete(p)}
                              style={{ color: 'var(--color-danger)' }}
                              title="Delete code"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add Promo Code Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title={t('admin.add_promo')}
        maxWidth="480px"
      >
        <form onSubmit={handleAddSubmit}>
          {error && (
            <div style={{ backgroundColor: '#ffebee', color: 'var(--color-danger)', padding: '8px 12px', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-md)', fontSize: '0.85rem' }}>
              {error}
            </div>
          )}

          <div className="form-group">
            <label className="form-label form-label--required">{t('admin.promo_code')}</label>
            <input
              type="text"
              className="form-input"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder="e.g. PHUM25"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label form-label--required">{t('admin.promo_discount')}</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type="number"
                min="1"
                max="100"
                className="form-input"
                value={newDiscount}
                onChange={(e) => setNewDiscount(e.target.value)}
                placeholder="15"
                required
              />
              <span style={{ position: 'absolute', right: '12px', color: 'var(--color-text-muted)' }}>%</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <input
              type="text"
              className="form-input"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="e.g. 15% OFF Weekend Special"
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 12px',
              borderRadius: '10px',
              border: isActive ? '1px solid #86efac' : '1px solid #e2e8f0',
              backgroundColor: isActive ? '#f0fdf4' : '#f8fafc',
              marginTop: '8px'
            }}
          >
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1e293b' }}>
              {isKm ? 'បើកឱ្យអតិថិជនប្រើប្រាស់ (Active)' : 'Active (Usable by customers)'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((prev) => !prev)}
              style={{
                position: 'relative',
                width: '42px',
                height: '24px',
                borderRadius: '9999px',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                backgroundColor: isActive ? '#16a34a' : '#cbd5e1',
                transition: 'background-color 0.2s ease'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '3px',
                  left: '3px',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  backgroundColor: '#ffffff',
                  transform: isActive ? 'translateX(18px)' : 'translateX(0)',
                  transition: 'transform 0.2s ease'
                }}
              />
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)', marginTop: 'var(--space-lg)' }}>
            <Button variant="ghost" onClick={() => setIsAddModalOpen(false)}>
              {t('admin.cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {t('admin.save')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Promo Code Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setPromoToEdit(null);
        }}
        title={isKm ? `កែសម្រួលកូដប្រូម៉ូសិន (${promoToEdit?.code || ''})` : `Edit Promo Code (${promoToEdit?.code || ''})`}
        maxWidth="480px"
      >
        <form onSubmit={handleEditSubmit}>
          {error && (
            <div style={{ backgroundColor: '#ffebee', color: 'var(--color-danger)', padding: '8px 12px', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-md)', fontSize: '0.85rem' }}>
              {error}
            </div>
          )}

          <div className="form-group">
            <label className="form-label form-label--required">{t('admin.promo_code')}</label>
            <input
              type="text"
              className="form-input"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder="e.g. VIP40"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label form-label--required">{t('admin.promo_discount')}</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type="number"
                min="1"
                max="100"
                className="form-input"
                value={newDiscount}
                onChange={(e) => setNewDiscount(e.target.value)}
                placeholder="40"
                required
              />
              <span style={{ position: 'absolute', right: '12px', color: 'var(--color-text-muted)', fontWeight: 700 }}>%</span>
            </div>
            <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
              {isKm ? 'អ្នកអាចប្តូរពី 30% ទៅ 40% ឬភាគរយណាមួយដែលចង់បាន' : 'You can change from 30% to 40% or any percentage'}
            </span>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <input
              type="text"
              className="form-input"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="e.g. 40% OFF Special VIP Deal"
            />
          </div>

          {/* Active Status Toggle */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderRadius: '12px',
              border: isActive ? '1px solid #86efac' : '1px solid #fca5a5',
              backgroundColor: isActive ? '#f0fdf4' : '#fef2f2',
              marginTop: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isActive ? <CheckCircle2 size={16} color="#16a34a" /> : <XCircle size={16} color="#dc2626" />}
              <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#1e293b' }}>
                {isKm ? 'បើកឱ្យអតិថិជនប្រើប្រាស់ (Active)' : 'Active (Usable by customers)'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((prev) => !prev)}
              style={{
                position: 'relative',
                width: '42px',
                height: '24px',
                borderRadius: '9999px',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                backgroundColor: isActive ? '#16a34a' : '#cbd5e1',
                transition: 'background-color 0.2s ease',
                flexShrink: 0
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '3px',
                  left: '3px',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.2)',
                  transform: isActive ? 'translateX(18px)' : 'translateX(0)',
                  transition: 'transform 0.2s cubic-bezier(0.34, 1.35, 0.64, 1)'
                }}
              />
            </button>
          </div>

          {/* Customer Top Announcement Banner Toggle & Editable Text */}
          <div
            style={{
              marginTop: '14px',
              padding: '12px 14px',
              borderRadius: '12px',
              border: showOnBanner ? '1px solid #fecaca' : '1px solid #e2e8f0',
              backgroundColor: showOnBanner ? '#fff5f5' : '#f8fafc',
              transition: 'all 0.2s ease'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Megaphone size={16} color={showOnBanner ? '#8b1538' : '#64748b'} />
                <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#1e293b' }}>
                  {isKm ? 'បង្ហាញលើរបារប្រកាសអតិថិជន' : 'Show on Customer Banner'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showOnBanner}
                onClick={() =>
                  setShowOnBanner((prev) => {
                    const next = !prev;
                    if (next) setIsActive(true);
                    return next;
                  })
                }
                style={{
                  position: 'relative',
                  width: '42px',
                  height: '24px',
                  borderRadius: '9999px',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  backgroundColor: showOnBanner ? '#8b1538' : '#cbd5e1',
                  transition: 'background-color 0.2s ease',
                  flexShrink: 0
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: '3px',
                    left: '3px',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    backgroundColor: '#ffffff',
                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.2)',
                    transform: showOnBanner ? 'translateX(18px)' : 'translateX(0)',
                    transition: 'transform 0.2s cubic-bezier(0.34, 1.35, 0.64, 1)'
                  }}
                />
              </button>
            </div>

            {showOnBanner && (
              <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input
                  type="text"
                  className="form-input"
                  value={editBannerKm}
                  onChange={(e) => setEditBannerKm(e.target.value)}
                  placeholder={isKm ? 'អត្ថបទប្រកាស (ខ្មែរ)...' : 'Banner text (Khmer)...'}
                  style={{ fontSize: '0.82rem', padding: '8px 10px' }}
                />
                <input
                  type="text"
                  className="form-input"
                  value={editBannerEn}
                  onChange={(e) => setEditBannerEn(e.target.value)}
                  placeholder={isKm ? 'អត្ថបទប្រកាស (English)...' : 'Banner text (English)...'}
                  style={{ fontSize: '0.82rem', padding: '8px 10px' }}
                />
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)', marginTop: 'var(--space-lg)' }}>
            <Button
              variant="ghost"
              onClick={() => {
                setIsEditModalOpen(false);
                setPromoToEdit(null);
              }}
            >
              {t('admin.cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {isKm ? 'រក្សាទុកការកែប្រែ' : 'Update Code'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Banner Text Modal */}
      <Modal
        isOpen={isBannerModalOpen}
        onClose={() => setIsBannerModalOpen(false)}
        title={isKm ? 'កែសម្រួលអត្ថបទរបារប្រកាសលើគេហទំព័រ (Banner Text)' : 'Edit Live Announcement Banner Text'}
        maxWidth="520px"
      >
        <form onSubmit={handleSaveCustomBanner}>
          <div className="form-group">
            <label className="form-label form-label--required">{isKm ? 'អត្ថបទប្រកាសជាភាសាខ្មែរ' : 'Announcement (Khmer)'}</label>
            <textarea
              className="form-input"
              rows={3}
              value={customBannerKm}
              onChange={(e) => setCustomBannerKm(e.target.value)}
              placeholder="សារប្រកាសជាភាសាខ្មែរ..."
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">{isKm ? 'អត្ថបទប្រកាសជាភាសាអង់គ្លេស' : 'Announcement (English)'}</label>
            <textarea
              className="form-input"
              rows={3}
              value={customBannerEn}
              onChange={(e) => setCustomBannerEn(e.target.value)}
              placeholder="Announcement in English..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <Button variant="ghost" onClick={() => setIsBannerModalOpen(false)}>
              {t('admin.cancel')}
            </Button>
            <Button variant="primary" type="submit">
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Promo Confirm Modal */}
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title={isKm ? 'តើអ្នកប្រាកដជាចង់លុបកូដប្រូម៉ូសិននេះ?' : 'Delete Promo Code'}
        description={isKm ? 'សកម្មភាពនេះនឹងលុបកូដចេញពីប្រព័ន្ធជាអចិន្ត្រៃយ៍។' : 'This action cannot be undone.'}
        itemTitle={promoToDelete ? promoToDelete.code : ''}
        itemSubtitle={promoToDelete ? (promoToDelete.description || `Discount: ${promoToDelete.discount}%`) : ''}
        itemBadge={promoToDelete ? `-${promoToDelete.discount}% OFF` : ''}
      />
    </div>
  );
};
