import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Utensils, ArrowUp, X, Search, Truck } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useRestaurant } from '../hooks/useRestaurant';
import { DishCard } from '../components/menu/DishCard';
import { DishSkeletonGrid } from '../components/menu/DishSkeleton';
import { MenuFilter, resolveCategoryLabel } from '../components/menu/MenuFilter';
import { Pagination } from '../components/common/Pagination';
import { Button } from '../components/common/Button';

export const Menu = () => {
  const { t, language } = useLanguage();
  const { dishes, allCategories, isLoadingDishes, storeSettings } = useRestaurant();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const isKm = language === 'km';

  const [searchQuery, setSearchQuery] = useState('');
  const [trackOrderId, setTrackOrderId] = useState('');
  const [activeCategory, setActiveCategory] = useState(searchParams.get('category') || 'all');
  const [spiceFilter, setSpiceFilter] = useState('all');
  const [sortBy, setSortBy] = useState('featured');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const filterBarRef = useRef(null);
  const lastScrollY = useRef(0);
  const ticking = useRef(false);

  // Exactly 8 dishes per page for fast load & clean compact layout
  const ITEMS_PER_PAGE = 8;

  // Reset to first page whenever search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory, spiceFilter, sortBy]);

  // Ultra-smooth auto-hide sticky filter controls using requestAnimationFrame (Zero React re-renders on scroll)
  useEffect(() => {
    lastScrollY.current = window.scrollY;

    const handleScroll = () => {
      if (!ticking.current) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;
          const el = filterBarRef.current;

          if (el) {
            // Near the top of the page: always show
            if (currentScrollY <= 80) {
              el.classList.remove('menu-sticky-controls--hidden');
            } else {
              const diff = currentScrollY - lastScrollY.current;
              // Substantial scroll down (>= 30px) -> hide cleanly
              if (diff >= 30) {
                el.classList.add('menu-sticky-controls--hidden');
              }
              // Substantial scroll up (<= -15px) -> reveal smoothly
              else if (diff <= -15) {
                el.classList.remove('menu-sticky-controls--hidden');
              }
            }
          }

          lastScrollY.current = currentScrollY;
          setShowScrollTop(currentScrollY > 400);
          ticking.current = false;
        });

        ticking.current = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Synchronize category state if URL parameters change
  useEffect(() => {
    const cat = searchParams.get('category');
    if (cat) {
      setActiveCategory(cat);
    }
  }, [searchParams]);

  // Filter and sort dishes
  const filteredDishes = useMemo(() => {
    return dishes
      .filter((dish) => {
        // Category filter (robust case-insensitive and trimmed comparison)
        if (activeCategory !== 'all') {
          const dishCat = String(dish.category || '').trim().toLowerCase();
          const targetCat = String(activeCategory).trim().toLowerCase();
          if (dishCat !== targetCat) {
            return false;
          }
        }

        // Spice filter
        if (spiceFilter !== 'all' && dish.spice_level !== spiceFilter) {
          return false;
        }

        // Search filter (searches in both Khmer and English names and descriptions)
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchKm = dish.name_km.toLowerCase().includes(q) || (dish.desc_km && dish.desc_km.toLowerCase().includes(q));
          const matchEn = dish.name_en.toLowerCase().includes(q) || (dish.desc_en && dish.desc_en.toLowerCase().includes(q));
          if (!matchKm && !matchEn) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_low') return a.price - b.price;
        if (sortBy === 'price_high') return b.price - a.price;
        // Default: featured first, then by rating
        if (a.featured && !b.featured) return -1;
        if (!a.featured && b.featured) return 1;
        return (b.rating || 0) - (a.rating || 0);
      });
  }, [dishes, activeCategory, spiceFilter, searchQuery, sortBy]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredDishes.length / ITEMS_PER_PAGE));
  const paginatedDishes = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredDishes.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredDishes, currentPage, ITEMS_PER_PAGE]);

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    setCurrentPage(newPage);
    const targetEl = document.querySelector('.menu-sticky-controls') || document.querySelector('.menu-grid');
    if (targetEl) {
      const rect = targetEl.getBoundingClientRect();
      // Only scroll up if the menu section has scrolled above the viewport
      if (rect.top < -20) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handleCategoryChange = (catId) => {
    setActiveCategory(catId);
    if (catId === 'all') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', catId);
    }
    setSearchParams(searchParams);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
    setSpiceFilter('all');
    setSortBy('featured');
    setSearchParams({});
  };

  const activeCategoryObj = allCategories?.find((c) => c.id === activeCategory);

  return (
    <div className="menu-page" style={{ paddingTop: 'var(--space-xs)' }}>
      {/* Mobile Only Filter Bar (Horizontal scrolling pills on small screens) */}
      <div className="menu-mobile-filter">
        <div className="container">
          <MenuFilter
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeCategory={activeCategory}
            onCategoryChange={handleCategoryChange}
            spiceFilter={spiceFilter}
            onSpiceChange={setSpiceFilter}
            sortBy={sortBy}
            onSortChange={setSortBy}
          />
        </div>
      </div>

      {/* Two-Column Layout: Left Category Column + Right Main Dishes */}
      <div className="menu-layout" style={{ marginTop: 'var(--space-xs)' }}>
        {/* Left Sidebar: Categories Column (Desktop) */}
        <aside className="menu-sidebar">
          <div className="menu-sidebar__card">
            <div className="menu-sidebar__header">
              <Utensils size={17} className="menu-sidebar__header-icon" />
              <span>{isKm ? 'ប្រភេទមុខម្ហូប' : 'Categories'}</span>
            </div>

            <div className="menu-sidebar__list">
              <button
                type="button"
                className={`menu-sidebar__item ${activeCategory === 'all' ? 'menu-sidebar__item--active' : ''}`}
                onClick={() => handleCategoryChange('all')}
              >
                <span className="menu-sidebar__item-label">
                  {isKm ? 'មុខម្ហូបទាំងអស់' : 'All Dishes'}
                </span>
                <span className="menu-sidebar__badge">{dishes.length}</span>
              </button>

              {allCategories
                ?.filter((cat) => cat && cat.id !== 'all' && cat.slug !== 'all' && resolveCategoryLabel(cat, isKm))
                .map((cat, idx) => {
                  const rawId = cat.id || cat.slug || cat.category_id || String(cat._id || `cat-${idx}`);
                  const catId = rawId.replace(/_/g, '-');
                  const isActive = activeCategory === catId || activeCategory === rawId;
                  const label = resolveCategoryLabel(cat, isKm);
                  const catKey = String(catId).trim().toLowerCase();
                  const catDisc = Number(
                    storeSettings?.categoryDiscounts?.[catKey] ||
                    storeSettings?.categoryDiscounts?.[cat.id] ||
                    0
                  );

                  return (
                    <button
                      key={`cat-sidebar-${catId}-${idx}`}
                      type="button"
                      className={`menu-sidebar__item ${isActive ? 'menu-sidebar__item--active' : ''}`}
                      onClick={() => handleCategoryChange(catId)}
                    >
                      <span className="menu-sidebar__item-label">{label}</span>
                      {catDisc > 0 && (
                        <span className="menu-sidebar__discount">-{catDisc}%</span>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Quick Track Order Widget (Below Categories) */}
          <div className="menu-sidebar__card menu-track-widget" style={{ marginTop: '14px', padding: '14px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', color: 'var(--color-primary-dark)', fontWeight: 700, fontSize: '0.92rem' }}>
              <Truck size={17} color="var(--color-primary)" />
              <span>{isKm ? 'តាមដានការកុម្ម៉ង់' : 'Track Order'}</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (trackOrderId.trim()) {
                  navigate(`/track-order?id=${encodeURIComponent(trackOrderId.trim())}`);
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
            >
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="form-input"
                  style={{
                    height: '38px',
                    fontSize: '0.84rem',
                    paddingLeft: '32px',
                    backgroundColor: '#fff',
                    borderRadius: '8px',
                    borderColor: 'var(--color-border)'
                  }}
                  placeholder={isKm ? 'លេខកូដ (ឧ. PY-ORD-...)' : 'Order ID (PY-ORD-...)'}
                  value={trackOrderId}
                  onChange={(e) => setTrackOrderId(e.target.value)}
                />
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              </div>
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                style={{
                  width: '100%',
                  height: '36px',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  borderRadius: '8px',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Truck size={14} />
                <span>{isKm ? 'ស្វែងរកស្ថានភាព' : 'Track Order'}</span>
              </button>
            </form>
          </div>
        </aside>

        {/* Right Main Content Area */}
        <main className="menu-main">
          {/* Desktop Search Input */}
          <div className="menu-main__search-bar">
            <div className="menu-filter__search-box" style={{ maxWidth: '100%', height: '46px' }}>
              <Search size={18} className="menu-filter__search-icon" />
              <input
                type="text"
                className="form-input menu-filter__search-input"
                style={{ height: '46px', fontSize: '0.92rem' }}
                placeholder={t('menu.search_placeholder') || (isKm ? 'ស្វែងរកមុខម្ហូបតាមឈ្មោះ...' : 'Search dishes by name...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="menu-filter__search-clear"
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Active Filter Chips, Dish Count & Top Pagination */}
          <div className="menu-counter-bar">
            <div className="menu-counter-bar__left">
              <span style={{ fontSize: '0.88rem', color: 'var(--color-text-muted)' }}>
                <strong>{t('menu.dish_count')}</strong> {isLoadingDishes ? '...' : filteredDishes.length}
              </span>

              {activeCategory !== 'all' && (
                <span className="filter-chip">
                  {isKm ? activeCategoryObj?.label_km || activeCategory : activeCategoryObj?.label_en || activeCategory}
                  <button type="button" onClick={() => handleCategoryChange('all')} aria-label="Remove category">
                    <X size={12} />
                  </button>
                </span>
              )}

              {searchQuery && (
                <span className="filter-chip">
                  "{searchQuery}"
                  <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                    <X size={12} />
                  </button>
                </span>
              )}
            </div>
          </div>

          {/* Dishes Grid */}
          {isLoadingDishes ? (
            <DishSkeletonGrid count={ITEMS_PER_PAGE} />
          ) : filteredDishes.length > 0 ? (
            <>
              <div className="menu-grid menu-grid--animated" key={`menu-page-${currentPage}`}>
                {paginatedDishes.map((dish) => (
                  <DishCard key={dish.id} dish={dish} />
                ))}
              </div>

              {/* Bottom Pagination Controls */}
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-state__icon">
                <Utensils size={36} />
              </div>
              <h3>{t('menu.no_items')}</h3>
              <p>{t('common.empty')}</p>
              <Button variant="primary" onClick={handleResetFilters} style={{ marginTop: 'var(--space-md)' }}>
                {t('menu.reset_filter')}
              </Button>
            </div>
          )}
        </main>
      </div>

      {/* Floating Back to Top Button */}
      {showScrollTop && (
        <button
          type="button"
          className="back-to-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          title={isKm ? 'ត្រឡប់ទៅខាងលើ' : 'Back to top'}
          aria-label="Back to top"
        >
          <ArrowUp size={20} />
        </button>
      )}
    </div>
  );
};
