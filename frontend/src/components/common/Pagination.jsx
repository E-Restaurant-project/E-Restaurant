import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

export const Pagination = ({
  currentPage,
  totalPages,
  onPageChange,
  compact = false
}) => {
  const { language } = useLanguage();
  const isKm = language === 'km';

  if (totalPages <= 1) return null;

  // Generate concise page numbers with smart ellipsis (shows 2-3 numbers around current page)
  const getPageNumbers = () => {
    if (totalPages <= 4) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [];
    const delta = 1;

    for (let i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        (i >= currentPage - delta && i <= currentPage + delta)
      ) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== '...') {
        pages.push('...');
      }
    }
    return pages;
  };

  const pages = getPageNumbers();

  return (
    <div className={`pagination-container ${compact ? 'pagination-container--compact' : ''}`}>
      <nav className={`pagination-nav ${compact ? 'pagination-nav--compact' : ''}`} aria-label="Pagination">
        <button
          type="button"
          className="pagination-btn pagination-btn--prev"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          aria-label={isKm ? 'ទំព័រមុន' : 'Previous page'}
        >
          <ChevronLeft size={compact ? 14 : 16} />
          {!compact && <span>{isKm ? 'មុន' : 'Prev'}</span>}
        </button>

        <div className="pagination-numbers">
          {pages.map((p, idx) => {
            if (p === '...') {
              return (
                <span key={`dots-${idx}`} className="pagination-dots">
                  •••
                </span>
              );
            }
            const isActive = p === currentPage;
            return (
              <button
                key={p}
                type="button"
                className={`pagination-num ${isActive ? 'pagination-num--active' : ''} ${compact ? 'pagination-num--compact' : ''}`}
                onClick={() => onPageChange(p)}
                aria-current={isActive ? 'page' : undefined}
              >
                {p}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="pagination-btn pagination-btn--next"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          aria-label={isKm ? 'ទំព័របន្ទាប់' : 'Next page'}
        >
          {!compact && <span>{isKm ? 'បន្ទាប់' : 'Next'}</span>}
          <ChevronRight size={compact ? 14 : 16} />
        </button>
      </nav>
    </div>
  );
};
