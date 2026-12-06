import React, { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';

const MONTHS_KM = [
  'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
  'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'
];
const MONTHS_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];
const DAYS_KM = ['អា', 'ច', 'អ', 'ព', 'ព្រ', 'សុ', 'ស'];
const DAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const pad2 = (n) => String(n).padStart(2, '0');
const toIsoDate = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;

export const CustomDatePicker = ({
  mode = 'single', // 'single' | 'range'
  value = '',      // YYYY-MM-DD (single mode)
  onChange,        // (iso) => void (single mode)
  startDate = '',  // YYYY-MM-DD (range mode)
  endDate = '',    // YYYY-MM-DD (range mode)
  onRangeChange,   // ({ start, end }) => void (range mode)
  placeholder = '',
  active = false,
  align = 'right'
}) => {
  const { language } = useLanguage();
  const isKm = language === 'km';
  const containerRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [hoverIso, setHoverIso] = useState('');
  const [draftStart, setDraftStart] = useState(startDate || '');
  const [draftEnd, setDraftEnd] = useState(endDate || '');

  const initIso = mode === 'range' ? (startDate || endDate) : value;
  const parsed = initIso ? new Date(`${initIso}T00:00:00`) : new Date();
  const validDate = !isNaN(parsed.getTime()) ? parsed : new Date();

  const [viewYear, setViewYear] = useState(validDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(validDate.getMonth());

  useEffect(() => {
    if (!open && mode === 'range') {
      setDraftStart(startDate || '');
      setDraftEnd(endDate || '');
    }
  }, [open, mode, startDate, endDate]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setHoverIso('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const today = new Date();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day) => {
    const iso = toIsoDate(viewYear, viewMonth, day);

    if (mode === 'single') {
      if (onChange) onChange(iso);
      setOpen(false);
      return;
    }

    // Range selection: 1st click sets start (waits for 2nd click), 2nd click sets end & applies range
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(iso);
      setDraftEnd('');
    } else {
      const s = iso < draftStart ? iso : draftStart;
      const e = iso < draftStart ? draftStart : iso;
      setDraftStart(s);
      setDraftEnd(e);
      if (onRangeChange) onRangeChange({ start: s, end: e });
      setOpen(false);
      setHoverIso('');
    }
  };

  const handleToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    if (mode === 'range') {
      setDraftStart(todayIso);
      setDraftEnd(todayIso);
      if (onRangeChange) onRangeChange({ start: todayIso, end: todayIso });
    } else if (onChange) {
      onChange(todayIso);
    }
    setOpen(false);
  };

  const handleClear = (e) => {
    if (e) e.stopPropagation();
    if (mode === 'range') {
      setDraftStart('');
      setDraftEnd('');
      if (onRangeChange) onRangeChange({ start: '', end: '' });
    } else if (onChange) {
      onChange('');
    }
    setOpen(false);
    setHoverIso('');
  };

  const formatShort = (iso) => {
    if (!iso) return '';
    const d = new Date(`${iso}T00:00:00`);
    if (isNaN(d.getTime())) return iso;
    const day = pad2(d.getDate());
    const mon = isKm ? MONTHS_KM[d.getMonth()] : MONTHS_EN[d.getMonth()];
    return `${day} ${mon}`;
  };

  const formatDisplay = () => {
    if (mode === 'range') {
      if (!startDate && !endDate) return placeholder || (isKm ? 'កំណត់ថ្ងៃ' : 'Date Range');
      if (startDate && (!endDate || startDate === endDate)) {
        return `${formatShort(startDate)} ${startDate.slice(0, 4)}`;
      }
      return `${formatShort(startDate)} → ${formatShort(endDate)}`;
    }
    if (!value) return placeholder || (isKm ? 'កំណត់ថ្ងៃ' : 'Pick Date');
    const d = new Date(`${value}T00:00:00`);
    if (isNaN(d.getTime())) return value;
    return `${formatShort(value)} ${d.getFullYear()}`;
  };

  const hasSelection = mode === 'range' ? Boolean(startDate || endDate) : Boolean(value);
  const isHighlighted = active || hasSelection;

  // Compute live visual range bounds (supports hover preview before 2nd click)
  let rangeStart = '';
  let rangeEnd = '';
  if (mode === 'range' && draftStart) {
    const previewEnd = draftEnd || hoverIso || draftStart;
    rangeStart = previewEnd < draftStart ? previewEnd : draftStart;
    rangeEnd = previewEnd < draftStart ? draftStart : previewEnd;
  }

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      {/* Compact Branded Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 11px',
          borderRadius: '7px',
          fontSize: '0.8rem',
          fontWeight: 700,
          border: isHighlighted ? '1px solid #8b1538' : '1px solid #cbd5e1',
          backgroundColor: isHighlighted ? '#8b1538' : '#ffffff',
          color: isHighlighted ? '#ffffff' : '#334155',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          whiteSpace: 'nowrap',
          boxShadow: isHighlighted ? '0 2px 6px rgba(139, 21, 56, 0.25)' : 'none'
        }}
      >
        <Calendar size={14} />
        <span>{formatDisplay()}</span>
        {hasSelection && (
          <span
            onClick={handleClear}
            title={isKm ? 'លុបថ្ងៃ' : 'Clear date'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '16px',
              height: '16px',
              borderRadius: '50%',
              backgroundColor: 'rgba(255, 255, 255, 0.22)',
              marginLeft: '2px'
            }}
          >
            <X size={11} />
          </span>
        )}
      </button>

      {/* Custom Compact Calendar Popover */}
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            [align === 'left' ? 'left' : 'right']: 0,
            width: '272px',
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1px solid rgba(139, 21, 56, 0.16)',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.18)',
            padding: '12px',
            zIndex: 1200,
            userSelect: 'none'
          }}
        >
          {/* Range Mode Compact Status Strip (ចាប់ពី -> ដល់) */}
          {mode === 'range' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                padding: '6px 9px',
                marginBottom: '10px',
                borderRadius: '8px',
                backgroundColor: '#fdf2f4',
                border: '1px solid rgba(139, 21, 56, 0.12)',
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#8b1538'
              }}
            >
              <span>
                {isKm ? 'ចាប់ពី: ' : 'From: '}
                {draftStart ? formatShort(draftStart) : (isKm ? 'ជ្រើសថ្ងៃ' : 'Pick')}
              </span>
              <span style={{ opacity: 0.5 }}>→</span>
              <span>
                {isKm ? 'ដល់: ' : 'To: '}
                {draftEnd ? formatShort(draftEnd) : (draftStart ? (isKm ? 'ជ្រើសថ្ងៃបញ្ចប់' : 'Pick end') : '-')}
              </span>
            </div>
          )}

          {/* Month / Year Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <button
              type="button"
              onClick={prevMonth}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                color: '#334155',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <ChevronLeft size={15} />
            </button>

            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#8b1538' }}>
              {isKm ? MONTHS_KM[viewMonth] : MONTHS_EN[viewMonth]} {viewYear}
            </div>

            <button
              type="button"
              onClick={nextMonth}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                color: '#334155',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Weekday Labels */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', marginBottom: '4px' }}>
            {(isKm ? DAYS_KM : DAYS_EN).map((d, i) => (
              <div
                key={i}
                style={{
                  textAlign: 'center',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: i === 0 ? '#dc2626' : '#94a3b8',
                  padding: '3px 0'
                }}
              >
                {d}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div
            style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}
            onMouseLeave={() => setHoverIso('')}
          >
            {Array.from({ length: firstDayOfMonth }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = toIsoDate(viewYear, viewMonth, day);
              const isToday = todayIso === iso;

              const isEdge =
                mode === 'range'
                  ? iso === rangeStart || iso === rangeEnd
                  : value === iso;
              const isInRange =
                mode === 'range' &&
                rangeStart &&
                rangeEnd &&
                iso > rangeStart &&
                iso < rangeEnd;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  onMouseEnter={() => {
                    if (mode === 'range' && draftStart && !draftEnd) {
                      setHoverIso(iso);
                    }
                  }}
                  style={{
                    height: '30px',
                    borderRadius: isInRange ? '4px' : '8px',
                    border: isToday && !isEdge ? '1.5px solid #8b1538' : 'none',
                    backgroundColor: isEdge
                      ? '#8b1538'
                      : isInRange
                        ? '#fce7f3'
                        : 'transparent',
                    color: isEdge
                      ? '#ffffff'
                      : isInRange || isToday
                        ? '#8b1538'
                        : '#1e293b',
                    fontSize: '0.8rem',
                    fontWeight: isEdge || isToday || isInRange ? 800 : 500,
                    cursor: 'pointer',
                    transition: 'all 0.1s ease'
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '10px',
              paddingTop: '8px',
              borderTop: '1px solid #f1f5f9'
            }}
          >
            <button
              type="button"
              onClick={handleToday}
              style={{
                border: 'none',
                background: '#fdf2f4',
                color: '#8b1538',
                fontSize: '0.76rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              {isKm ? 'ថ្ងៃនេះ' : 'Today'}
            </button>
            {hasSelection && (
              <button
                type="button"
                onClick={handleClear}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#64748b',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  padding: '4px 8px',
                  cursor: 'pointer'
                }}
              >
                {isKm ? 'លុប' : 'Clear'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
