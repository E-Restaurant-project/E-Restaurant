import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  CheckCircle2,
  Clock,
  ChefHat,
  Truck,
  PackageCheck,
  AlertCircle,
  MapPin,
  Phone,
  ArrowRight,
  ArrowLeft
} from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useRestaurant } from '../hooks/useRestaurant';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { apiService } from '../services/api';

export const TrackOrder = () => {
  const { t, language, formatCurrency, formatDualCurrency } = useLanguage();
  const { getOrderById, orders } = useRestaurant();
  const [searchParams, setSearchParams] = useSearchParams();
  const isKm = language === 'km';

  const [inputOrderId, setInputOrderId] = useState(searchParams.get('id') || '');
  const [searchedOrder, setSearchedOrder] = useState(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchOrder = async (orderId, silent = false) => {
    if (!orderId) return;
    const cleanId = orderId.trim();
    const localFound = getOrderById(cleanId);
    if (localFound && !silent) {
      setSearchedOrder(localFound);
      setSearched(true);
    }
    if (!silent && !localFound) setLoading(true);

    try {
      const res = await apiService.getOrder(cleanId);
      if (res?.success && res.data) {
        setSearchedOrder(res.data);
        setSearched(true);
      } else if (!localFound && !silent) {
        setSearchedOrder(null);
        setSearched(true);
      }
    } catch (_) {
      if (!localFound && !silent) {
        setSearchedOrder(null);
        setSearched(true);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    const idFromQuery = searchParams.get('id');
    if (idFromQuery) {
      setInputOrderId(idFromQuery);
      fetchOrder(idFromQuery);
      // Auto-refresh every 8 seconds so customer sees status advance live
      const interval = setInterval(() => {
        fetchOrder(idFromQuery, true);
      }, 8000);
      return () => clearInterval(interval);
    }
  }, [searchParams]);

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    if (!inputOrderId.trim()) return;

    setSearchParams({ id: inputOrderId.trim() });
    fetchOrder(inputOrderId.trim());
  };

  const stages = [
    { key: 'pending', title: t('track.step_pending'), desc: t('track.step_pending_desc'), icon: Clock },
    { key: 'preparing', title: t('track.step_preparing'), desc: t('track.step_preparing_desc'), icon: ChefHat },
    { key: 'delivering', title: t('track.step_delivering'), desc: t('track.step_delivering_desc'), icon: Truck },
    { key: 'completed', title: t('track.step_completed'), desc: t('track.step_completed_desc'), icon: PackageCheck }
  ];

  const getStageIndex = (status) => {
    switch (status) {
      case 'pending': return 0;
      case 'preparing': return 1;
      case 'delivering': return 2;
      case 'completed': return 3;
      default: return 0;
    }
  };

  const currentStageIdx = searchedOrder ? getStageIndex(searchedOrder.status) : 0;
  const isCancelled = searchedOrder?.status === 'cancelled';

  return (
    <div className="track-order-page" style={{ paddingTop: 'var(--space-xl)', paddingBottom: 'var(--space-3xl)' }}>
      <div className="container" style={{ maxWidth: '820px' }}>
        {/* Navigation & Action Top Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
          <Link
            to="/menu"
            className="btn btn--ghost btn--sm"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '8px',
              color: 'var(--color-primary-dark)',
              fontWeight: 600,
              textDecoration: 'none'
            }}
          >
            <ArrowLeft size={16} />
            <span>{isKm ? 'ត្រឡប់ទៅបញ្ជីមុខម្ហូប' : 'Back to Menu'}</span>
          </Link>

          {searchedOrder && (
            <button
              type="button"
              onClick={() => {
                setSearchedOrder(null);
                setSearched(false);
                setInputOrderId('');
                setSearchParams({});
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--color-primary)',
                cursor: 'pointer',
                fontSize: '0.85rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontWeight: 600
              }}
            >
              <Search size={14} />
              <span>{isKm ? 'ស្វែងរកលេខកូដផ្សេងទៀត' : 'Track another order'}</span>
            </button>
          )}
        </div>

        {/* Search Box & Header (Only shown when no order is actively displayed) */}
        {!searchedOrder && (
          <>
            <div style={{ textAlign: 'center', marginBottom: 'var(--space-lg)' }}>
              <h1 style={{ color: 'var(--color-primary-dark)', fontSize: '1.8rem', fontWeight: 800, marginBottom: '6px' }}>
                {t('track.title')}
              </h1>
              <p style={{ color: 'var(--color-text-muted)', fontSize: '0.92rem', margin: 0 }}>
                {t('track.subtitle')}
              </p>
            </div>

            <div style={{ maxWidth: '580px', margin: '0 auto var(--space-xl)' }}>
              <form
                onSubmit={handleSearch}
                className="card"
                style={{
                  padding: '6px 8px 6px 14px',
                  borderRadius: '14px',
                  border: '1px solid rgba(139, 21, 56, 0.12)',
                  boxShadow: '0 4px 18px rgba(0, 0, 0, 0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <div style={{ position: 'relative', flexGrow: 1, display: 'flex', alignItems: 'center' }}>
                  <Search size={18} style={{ position: 'absolute', left: '4px', color: '#94a3b8' }} />
                  <input
                    type="text"
                    className="form-input"
                    placeholder={t('track.placeholder')}
                    value={inputOrderId}
                    onChange={(e) => setInputOrderId(e.target.value)}
                    style={{
                      paddingLeft: '32px',
                      height: '42px',
                      border: 'none',
                      background: 'transparent',
                      fontSize: '0.92rem',
                      width: '100%'
                    }}
                  />
                </div>
                <Button
                  variant="primary"
                  type="submit"
                  icon={<Search size={16} />}
                  style={{ height: '42px', padding: '0 18px', borderRadius: '10px', fontSize: '0.88rem' }}
                >
                  {t('track.track_btn')}
                </Button>
              </form>
            </div>
          </>
        )}

        {/* Order Details & Timeline */}
        {searched && (
          <div style={{ maxWidth: '780px', margin: '0 auto' }}>
            {searchedOrder ? (
              <div className="card" style={{ padding: 'var(--space-2xl)' }}>
                {/* Header info */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-md)', borderBottom: '1px solid var(--color-border)', paddingBottom: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
                  <div>
                    <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>{t('checkout.order_id')}</span>
                    <h2 style={{ color: 'var(--color-primary-dark)' }}>{searchedOrder.id}</h2>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                      {new Date(searchedOrder.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ marginBottom: '6px' }}>
                      {isCancelled ? (
                        <Badge variant="danger">{t('admin.status_cancelled')}</Badge>
                      ) : (
                        <Badge variant={searchedOrder.status === 'completed' ? 'success' : 'gold'}>
                          {t(`admin.status_${searchedOrder.status}`)}
                        </Badge>
                      )}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                      {t('track.est_time')}
                    </div>
                  </div>
                </div>

                {/* Graphical Timeline with Connected Line & 9router Animation */}
                {!isCancelled ? (
                  <div className="order-stepper">
                    {/* Connecting Line Track */}
                    <div className="order-stepper__track">
                      {/* Completed/Solid Progress Line */}
                      <div
                        className="order-stepper__progress"
                        style={{ width: `${(Math.min(currentStageIdx, 3) / 3) * 100}%` }}
                      />

                      {/* Router Stream Beam & Packet on Active Segment (only when in progress) */}
                      {currentStageIdx < 3 && (
                        <>
                          <div
                            className="order-stepper__beam"
                            style={{
                              left: `${(currentStageIdx / 3) * 100}%`,
                              width: `${(1 / 3) * 100}%`
                            }}
                          />
                          <div
                            className="order-stepper__packet"
                            style={{
                              '--packet-start': `${(currentStageIdx / 3) * 100}%`,
                              '--packet-end': `${((currentStageIdx + 1) / 3) * 100}%`
                            }}
                          />
                        </>
                      )}
                    </div>

                    {/* Nodes Grid */}
                    <div className="order-stepper__grid">
                      {stages.map((st, idx) => {
                        const Icon = st.icon;
                        const isDone = idx <= currentStageIdx;
                        const isCurrent = idx === currentStageIdx;
                        return (
                          <div key={st.key} className="order-stepper__step">
                            <div
                              className={`order-stepper__node ${
                                isCurrent
                                  ? 'order-stepper__node--current'
                                  : isDone
                                  ? 'order-stepper__node--done'
                                  : ''
                              }`}
                            >
                              <Icon size={22} />
                            </div>
                            <div
                              className={`order-stepper__label ${
                                isDone ? 'order-stepper__label--done' : 'order-stepper__label--pending'
                              }`}
                            >
                              {st.title}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: 'var(--space-lg)', backgroundColor: '#ffebee', borderRadius: 'var(--radius-lg)', color: 'var(--color-danger)', textAlign: 'center', margin: 'var(--space-xl) 0' }}>
                    <AlertCircle size={32} style={{ margin: '0 auto 8px' }} />
                    <h3 style={{ color: 'var(--color-danger)' }}>{t('track.step_cancelled')}</h3>
                    <p style={{ fontSize: '0.9rem', marginBottom: 0 }}>This order has been cancelled. Please contact our support team if you have questions.</p>
                  </div>
                )}

                {/* Delivery details & Receipt */}
                <div style={{ backgroundColor: 'var(--color-bg-subtle)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-lg)', border: '1px solid var(--color-border)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
                    <div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Customer:</div>
                      <div style={{ fontWeight: 600 }}>{searchedOrder.customerName}</div>
                      <div style={{ fontSize: '0.85rem' }}>{searchedOrder.phone}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Delivery Destination:</div>
                      <div style={{ fontWeight: 600 }}>{searchedOrder.address || 'Central Kitchen Hub (Self-Pickup)'}</div>
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-md)' }}>
                    <h4 style={{ marginBottom: '8px' }}>{t('cart.item')} ({searchedOrder.items?.length}):</h4>
                    {searchedOrder.items?.map((it, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: '4px' }}>
                        <span>{it.quantity}x {isKm ? it.name_km : it.name_en}</span>
                        <span>{formatCurrency(it.price * it.quantity)}</span>
                      </div>
                    ))}

                    <div style={{ borderTop: '1px solid var(--color-border)', marginTop: '8px', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                      <span>{t('cart.grand_total')}:</span>
                      <span style={{ color: 'var(--color-primary)' }}>{formatCurrency(searchedOrder.total)}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-state__icon" style={{ backgroundColor: '#ffebee', color: 'var(--color-danger)' }}>
                  <AlertCircle size={38} />
                </div>
                <h3>{t('track.not_found')}</h3>
                <p>Please double-check your Order Reference ID or check your confirmation message.</p>
                <Link to="/menu" style={{ marginTop: 'var(--space-md)', display: 'inline-block' }}>
                  <Button variant="primary">{t('cart.browse_menu')}</Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
