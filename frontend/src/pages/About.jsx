import React from 'react';
import { Link } from 'react-router-dom';
import {
  Utensils,
  Award,
  Clock,
  Heart,
  MapPin,
  Flame,
  Package,
  ChefHat,
  Phone,
  Mail
} from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { Button } from '../components/common/Button';
import { KhmerHeritageBook } from '../components/common/KhmerHeritageBook';

export const About = () => {
  const { t, language } = useLanguage();
  const isKm = language === 'km';

  return (
    <div className="about-page" style={{ paddingTop: 'var(--space-md)', paddingBottom: 'var(--space-3xl)' }}>
      <div className="container" style={{ maxWidth: '1040px' }}>
        {/* Interactive 3D Khmer Culinary Heritage Book (10 Iconic Dishes & Stories) */}
        <KhmerHeritageBook />

        {/* 4. Kitchen Hub Location & Delivery Hours */}
        <div style={{ marginTop: 'var(--space-3xl)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-2xl)', alignItems: 'center', backgroundColor: '#ffffff', padding: 'var(--space-xl)', borderRadius: '20px', border: '1px solid rgba(139, 21, 56, 0.08)', boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)' }}>
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-primary-dark)', marginBottom: '12px' }}>
              {t('about.location_title')}
            </h2>
            <div style={{ fontSize: '0.95rem', color: 'var(--color-text-main)', lineHeight: 1.6, marginBottom: 'var(--space-md)', display: 'flex', gap: '8px' }}>
              <MapPin size={20} color="var(--color-primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{t('about.address_text')}</span>
            </div>

            <div style={{ margin: 'var(--space-md) 0', padding: '12px 14px', backgroundColor: 'var(--color-bg-subtle)', borderRadius: '12px' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--color-primary-dark)', fontSize: '0.98rem', fontWeight: 700 }}>
                <Clock size={18} color="var(--color-primary)" />
                <span>{t('about.hours_title')}</span>
              </h3>
              <p style={{ marginBottom: '4px', fontSize: '0.88rem', color: 'var(--color-text-main)' }}>{t('about.hours_weekdays')}</p>
              <p style={{ fontSize: '0.88rem', color: 'var(--color-text-main)' }}>{t('about.hours_weekends')}</p>
              <p style={{ marginTop: '6px', color: 'var(--color-secondary-dark)', fontWeight: 700, fontSize: '0.85rem' }}>
                Express delivery within 20 - 35 mins
              </p>
            </div>

            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.88rem', color: 'var(--color-text-muted)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Phone size={15} color="var(--color-primary)" />
                <span>023 999 888 / 012 345 678</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Mail size={15} color="var(--color-primary)" />
                <span>delivery@phumyeung.com</span>
              </div>
            </div>
          </div>

          <div style={{ borderRadius: '16px', overflow: 'hidden', boxShadow: '0 2px 10px rgba(0, 0, 0, 0.08)', border: '1px solid var(--color-border)', height: '280px' }}>
            <iframe
              title="Phum Yeung Restaurant Location"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3908.868779698544!2d104.9213192758652!3d11.539747944219468!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3109513dc76a6be3%3A0x9c2ee448512b9714!2sBoeung%20Keng%20Kang%20I%2C%20Phnom%20Penh!5e0!3m2!1sen!2skh!4v1710000000000!5m2!1sen!2skh"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen=""
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
