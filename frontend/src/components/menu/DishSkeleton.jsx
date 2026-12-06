import React from 'react';

export const DishSkeleton = () => {
  return (
    <div className="card dish-card dish-skeleton">
      <div className="dish-skeleton__media skeleton-shimmer" />
      <div className="dish-card__content" style={{ gap: '10px' }}>
        <div className="dish-skeleton__line dish-skeleton__line--title skeleton-shimmer" />
        <div className="dish-skeleton__line dish-skeleton__line--subtitle skeleton-shimmer" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '8px' }}>
          <div className="dish-skeleton__line dish-skeleton__line--price skeleton-shimmer" />
          <div className="dish-skeleton__circle skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
};

export const DishSkeletonGrid = ({ count = 8 }) => {
  return (
    <div className="dish-skeleton-container">
      <div className="menu-grid">
        {Array.from({ length: count }).map((_, idx) => (
          <DishSkeleton key={idx} />
        ))}
      </div>
    </div>
  );
};
