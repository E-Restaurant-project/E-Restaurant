import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingBag, Menu as MenuIcon, X, Truck, AlertCircle, User, Utensils, Info, Globe, Bell, Package, ShieldAlert, Award, Tag, CheckCheck } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import { useCart } from '../../hooks/useCart';
import { useRestaurant } from '../../hooks/useRestaurant';
import { useAuth } from '../../hooks/useAuth';
import { apiService } from '../../services/api';
import { LanguageSwitcher } from './LanguageSwitcher';

export const Navbar = () => {
  const { t, language } = useLanguage();
  const { itemCount, isCartBouncing } = useCart();
  const { storeSettings } = useRestaurant();
  const { isCustomerLoggedIn, customerUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Customer Notification Bell State
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifWrapperRef = useRef(null);

  const isKm = language === 'km';

  const fetchNotifications = async () => {
    if (!isCustomerLoggedIn) return;
    try {
      const res = await apiService.getNotifications();
      if (res?.success && Array.isArray(res.data)) {
        setNotifications(res.data);
        setUnreadCount(Number(res.unreadCount) || 0);
      }
    } catch (_) {}
  };

  useEffect(() => {
    if (!isCustomerLoggedIn) {
      setNotifications([]);
      setUnreadCount(0);
      setNotifOpen(false);
      return;
    }
    fetchNotifications();
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 30000);
    return () => clearInterval(poll);
  }, [isCustomerLoggedIn, location.pathname]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifWrapperRef.current && !notifWrapperRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleNotificationClick = async (notif) => {
    if (!notif.isRead && notif.id !== 'live-promo-announcement') {
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      apiService.markNotificationRead(notif.id).catch(() => {});
    }
    setNotifOpen(false);
    closeMobile();
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    apiService.markAllNotificationsRead().catch(() => {});
  };

  const formatNotifTime = (iso) => {
    if (!iso) return '';
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 2) return isKm ? 'ឥឡូវនេះ' : 'Just now';
    if (mins < 60) return isKm ? `${mins} នាទីមុន` : `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return isKm ? `${hours} ម៉ោងមុន` : `${hours}h ago`;
    return new Date(iso).toLocaleDateString(isKm ? 'km-KH' : 'en-US', { month: 'short', day: 'numeric' });
  };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const closeMobile = () => setMobileOpen(false);

  const announcementText = isKm
    ? (storeSettings?.announcement?.text_km || storeSettings?.announcement?.text_en)
    : (storeSettings?.announcement?.text_en || storeSettings?.announcement?.text_km);
  const isBannerActive = storeSettings?.announcement?.active !== false && Boolean(storeSettings?.announcement?.active);

  return (
    <>
      {/* Top Announcement Banner (Strictly Hidden on Print) */}
      {isBannerActive && announcementText && (
        <div
          className="no-print announcement-bar"
          style={{
            backgroundColor: 'var(--color-primary, #881337)',
            color: '#fff',
            fontSize: '0.86rem',
            fontWeight: 600,
            padding: '7px 16px',
            textAlign: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            letterSpacing: '0.02em',
            boxShadow: '0 1px 4px rgba(0,0,0,0.1)'
          }}
        >
          <style>{`
            @media print {
              .announcement-bar,
              .no-print {
                display: none !important;
                visibility: hidden !important;
                height: 0 !important;
                min-height: 0 !important;
                max-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
                background: transparent !important;
                overflow: hidden !important;
              }
            }
          `}</style>
          <span>{announcementText}</span>
        </div>
      )}

      {/* Closed Notice if Store is Temporarily Closed */}
      {storeSettings?.isOpen === false && (
        <div
          className="no-print"
          style={{
            backgroundColor: '#d32f2f',
            color: '#fff',
            fontSize: '0.85rem',
            padding: '4px 16px',
            textAlign: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <AlertCircle size={14} />
          <span>{t('checkout.store_closed_warning')}</span>
        </div>
      )}

      <header className={`navbar ${isScrolled ? 'navbar--scrolled' : ''}`}>
        <div className="container navbar__container">
          {/* Brand */}
          <Link to="/" className="navbar__brand" onClick={closeMobile}>
            <img
              src="/phum_yeung_logo.jpg"
              alt="Phum Yeung"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid var(--color-primary)',
                flexShrink: 0
              }}
            />
            <div className="navbar__brand-text">
              <span className="navbar__brand-name-km">ភោជនីយដ្ឋាន ភូមិយើង</span>
              <span className="navbar__brand-name-en">Phum Yeung Restaurant</span>
            </div>
          </Link>

          {/* Desktop Navigation: Food List (Home) / Track Order / About Us / Contact */}
          <nav className="navbar__nav">
            <NavLink
              to="/"
              className={({ isActive }) =>
                `navbar__link ${isActive || location.pathname === '/menu' ? 'navbar__link--active' : ''}`
              }
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <Utensils size={15} />
                <span>{t('nav.menu')}</span>
              </span>
            </NavLink>
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `navbar__link ${isActive ? 'navbar__link--active' : ''}`
              }
            >
              {t('nav.about')}
            </NavLink>
          </nav>

          {/* Actions */}
          <div className="navbar__actions">
            <div className="navbar__lang-desktop">
              <LanguageSwitcher light={isScrolled} />
            </div>

            {isCustomerLoggedIn && (
              <div ref={notifWrapperRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="navbar__cart-btn"
                  aria-label={isKm ? 'ការជូនដំណឹង' : 'Notifications'}
                  title={isKm ? 'ការជូនដំណឹង' : 'Notifications'}
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) fetchNotifications();
                  }}
                  style={{ position: 'relative' }}
                >
                  <Bell size={20} />
                  {unreadCount > 0 && (
                    <span className="navbar__cart-badge">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 10px)',
                      right: '-44px',
                      width: 'min(360px, calc(100vw - 24px))',
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      border: '1px solid var(--color-border, #e2e8f0)',
                      boxShadow: '0 18px 40px -12px rgba(15, 23, 42, 0.2)',
                      zIndex: 1200,
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: '#fafafa'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Bell size={16} color="var(--color-primary, #881337)" />
                        <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>
                          {isKm ? 'ការជូនដំណឹង' : 'Notifications'}
                        </strong>
                        {unreadCount > 0 && (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              backgroundColor: 'var(--color-primary, #881337)',
                              color: '#ffffff',
                              padding: '1px 7px',
                              borderRadius: '999px'
                            }}
                          >
                            {unreadCount}
                          </span>
                        )}
                      </div>

                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'none',
                            border: 'none',
                            color: 'var(--color-primary, #881337)',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          <CheckCheck size={13} />
                          <span>{isKm ? 'អានទាំងអស់' : 'Mark all read'}</span>
                        </button>
                      )}
                    </div>

                    <div style={{ maxHeight: '360px', overflowY: 'auto' }}>
                      {notifications.length === 0 ? (
                        <div style={{ padding: '28px 16px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                          <Bell size={26} style={{ opacity: 0.25, margin: '0 auto 8px', display: 'block' }} />
                          <span>{isKm ? 'មិនទាន់មានការជូនដំណឹងថ្មីទេ' : 'No notifications yet'}</span>
                        </div>
                      ) : (
                        notifications.map((n, idx) => {
                          const iconMeta =
                            n.type === 'security'
                              ? { Icon: ShieldAlert, bg: '#fef3c7', color: '#d97706' }
                              : n.type === 'vip'
                                ? { Icon: Award, bg: '#fef3c7', color: '#b45309' }
                                : n.type === 'promo'
                                  ? { Icon: Tag, bg: '#dcfce7', color: '#15803d' }
                                  : { Icon: Package, bg: 'var(--color-primary-subtle, #fdf2f4)', color: 'var(--color-primary, #881337)' };
                          const TypeIcon = iconMeta.Icon;

                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleNotificationClick(n)}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '12px',
                                padding: '12px 16px',
                                border: 'none',
                                borderTop: idx > 0 ? '1px solid #f1f5f9' : 'none',
                                backgroundColor: n.isRead ? '#ffffff' : 'rgba(136, 19, 55, 0.035)',
                                cursor: 'pointer',
                                fontFamily: 'inherit',
                                transition: 'background-color 0.15s ease'
                              }}
                            >
                              <div
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '10px',
                                  backgroundColor: iconMeta.bg,
                                  color: iconMeta.color,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                  marginTop: '2px'
                                }}
                              >
                                <TypeIcon size={17} />
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                  <span style={{ fontSize: '0.84rem', fontWeight: n.isRead ? 600 : 700, color: '#0f172a', lineHeight: 1.35 }}>
                                    {isKm ? n.title_km : n.title_en}
                                  </span>
                                  {!n.isRead && (
                                    <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#dc2626', flexShrink: 0 }} />
                                  )}
                                </div>
                                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px', lineHeight: 1.4 }}>
                                  {isKm ? n.message_km : n.message_en}
                                </div>
                                <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '4px', fontWeight: 500 }}>
                                  {formatNotifTime(n.createdAt)}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isCustomerLoggedIn ? (
              <Link
                to="/account"
                className="navbar__cart-btn"
                title={customerUser?.name || t('nav.account')}
                onClick={closeMobile}
                style={{ position: 'relative' }}
              >
                <User size={20} />
                <span style={{
                  position: 'absolute',
                  top: '6px',
                  right: '6px',
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: '#22c55e',
                  border: '1px solid #fff'
                }} />
              </Link>
            ) : (
              <Link
                to="/auth"
                className="navbar__cart-btn"
                title={t('nav.login')}
                onClick={closeMobile}
              >
                <User size={20} />
              </Link>
            )}

            <Link
              to="/cart"
              className={`navbar__cart-btn ${isCartBouncing ? 'navbar__cart-btn--bouncing' : ''}`}
              aria-label="Shopping Cart"
              onClick={closeMobile}
            >
              <ShoppingBag size={20} className="navbar__cart-icon" />
              {itemCount > 0 && (
                <span className="navbar__cart-badge">{itemCount}</span>
              )}
            </Link>

            <button
              type="button"
              className="navbar__mobile-toggle"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X size={24} /> : <MenuIcon size={24} />}
            </button>
          </div>
        </div>

        {/* Mobile Backdrop */}
        {mobileOpen && (
          <div
            className="mobile-nav-backdrop"
            onClick={closeMobile}
          />
        )}

        {/* Mobile Drawer (Slides from Right) */}
        <aside
          className={`mobile-nav ${mobileOpen ? 'mobile-nav--open' : ''}`}
          aria-label="Mobile Navigation"
        >
          {/* Drawer Header */}
          <div className="mobile-nav__header">
            <div className="mobile-nav__brand">
              <img
                src="/phum_yeung_logo.jpg"
                alt="Phum Yeung"
                className="mobile-nav__logo"
              />
              <div className="mobile-nav__brand-text">
                <span className="mobile-nav__brand-title">ភោជនីយដ្ឋាន ភូមិយើង</span>
                <span className="mobile-nav__brand-subtitle">Phum Yeung Restaurant</span>
              </div>
            </div>
            <button
              type="button"
              className="mobile-nav__close-btn"
              onClick={closeMobile}
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          </div>

          {/* Links */}
          <div className="mobile-nav__links">
            <NavLink
              to="/"
              className={({ isActive }) =>
                `mobile-nav__link ${isActive || location.pathname === '/menu' ? 'mobile-nav__link--active' : ''}`
              }
              onClick={closeMobile}
            >
              <Utensils size={18} />
              <span>{t('nav.menu')}</span>
            </NavLink>
            <NavLink
              to="/track-order"
              className={({ isActive }) =>
                `mobile-nav__link ${isActive ? 'mobile-nav__link--active' : ''}`
              }
              onClick={closeMobile}
            >
              <Truck size={18} />
              <span>{t('nav.track_order')}</span>
            </NavLink>
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `mobile-nav__link ${isActive ? 'mobile-nav__link--active' : ''}`
              }
              onClick={closeMobile}
            >
              <Info size={18} />
              <span>{t('nav.about')}</span>
            </NavLink>
            <NavLink
              to={isCustomerLoggedIn ? '/account' : '/auth'}
              className={({ isActive }) =>
                `mobile-nav__link ${isActive ? 'mobile-nav__link--active' : ''}`
              }
              onClick={closeMobile}
            >
              <User size={18} />
              <span>{isCustomerLoggedIn ? (customerUser?.name || t('nav.account')) : t('nav.login')}</span>
            </NavLink>
          </div>

          {/* Drawer Language Switcher at Bottom */}
          <div className="mobile-nav__footer">
            <div className="mobile-nav__lang-box">
              <div className="mobile-nav__lang-title">
                <Globe size={16} />
                <span>{isKm ? 'ជ្រើសរើសភាសា (Language)' : 'Language (ភាសា)'}</span>
              </div>
              <LanguageSwitcher className="mobile-nav__lang-switcher" />
            </div>
          </div>
        </aside>
      </header>
    </>
  );
};
