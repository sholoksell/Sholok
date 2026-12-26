import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import Checkout from '@/features/checkout/Checkout';

// Thin page wrapper: sign-in guard + the checkout feature (features/checkout).
const C = { primary: '#6d28d9', primaryBg: '#f5f3ff', primaryBrd: '#ddd6fe', border: '#e5e7eb', muted: '#6b7280', dark: '#111827' };

const CheckoutPage = () => {
  const { isAuthenticated, customer } = useAuth();
  const { t } = useLanguage();
  if (!isAuthenticated || !customer) {
    return (
      <div style={{ background: C.primaryBg }} className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-4">
        <div className="text-center">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: C.primaryBrd }}>
            <ShoppingBag className="w-8 h-8" style={{ color: C.primary }} />
          </div>
          <h2 className="text-2xl font-bold mb-2" style={{ color: C.dark }}>{t('pleaseLoginToCheckout') || 'Login to Checkout'}</h2>
          <p className="mb-6" style={{ color: C.muted }}>{t('needSignedIn') || 'You need to be signed in to place an order'}</p>
          <div className="flex justify-center gap-3">
            <Link to="/login?redirect=/checkout">
              <button className="text-white font-semibold px-6 py-2.5 rounded-lg transition-colors" style={{ background: C.primary }}>{t('login') || 'Login'}</button>
            </Link>
            <Link to="/register">
              <button className="font-semibold px-6 py-2.5 rounded-lg border transition-colors" style={{ borderColor: C.border, color: C.dark }}>{t('register') || 'Register'}</button>
            </Link>
          </div>
        </div>
      </div>
    );
  }
  return <Checkout customer={customer} />;
};

export default CheckoutPage;
