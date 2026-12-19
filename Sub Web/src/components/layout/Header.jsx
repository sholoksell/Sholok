import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ShoppingBag, User, Menu, X, MapPin, LogOut, Settings, Phone, Heart, Store, ChevronDown, Zap } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useUIStore } from '@/store/uiStore';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import SmartSearch from '@/components/SmartSearch';
import DeliveryLocationModal from '@/components/DeliveryLocationModal';
import { useDeliveryLocation } from '@/hooks/useDeliveryLocation';
import MegaMenu from './MegaMenu';
import { motion, AnimatePresence } from 'framer-motion';
import CheckoutAuthModal from '@/components/CheckoutAuthModal';
import MobileCategoryMenu from './MobileCategoryMenu';

const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { customer, isAuthenticated, logout } = useAuth();
  const cartItemCount = useCartStore((state) => state.getCartItemCount());
  const { isMobileMenuOpen, toggleMobileMenu, openCartSidebar } = useUIStore();
  const { t, language, toggleLanguage } = useLanguage();
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const { location: deliveryLocation } = useDeliveryLocation();
  const [accountDropdown, setAccountDropdown] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const dropdownRef = useRef(null);
  const wishlistCount = useWishlistStore((s) => s.count);
  const cartTotal = useCartStore((s) => (s.cart?.items || []).reduce((sum, it) => sum + (parseFloat(it.price) || 0) * (it.quantity || 1), 0));
  const { load: loadWishlist, reset: resetWishlist } = useWishlistStore();

  useEffect(() => {
    if (isAuthenticated) {
      loadWishlist();
    } else {
      resetWishlist();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setAccountDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSignOut = () => {
    logout();
    setAccountDropdown(false);
    navigate('/');
  };

  const handleLogoClick = (e) => {
    e.preventDefault();
    navigate('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <motion.header
      className="sticky top-0 z-50 shadow-lg"
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ type: "spring", stiffness: 150, damping: 20 }}
    >
      {/* Location Modal */}
      <DeliveryLocationModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />

      {/* Top Bar — Red Orange */}
      <div className="bg-sale text-white">
        <div className="container mx-auto px-4 h-9 flex items-center text-xs">
          {/* Welcome text — centered */}
          <p className="flex-1 text-center font-semibold text-white">Welcome to Sholok Shopping!</p>
          <div className="flex items-center gap-4 flex-shrink-0">
            {/* Language Toggle */}
            <div
              onClick={toggleLanguage}
              className="hidden md:flex items-center text-white text-xs font-medium cursor-pointer hover:text-gray-200 border-r border-white/30 pr-3 select-none"
            >
              {language === 'en' ? 'বাংলা' : 'English'}
            </div>
            {/* Sell on Sholok */}
            <Link to="/vendor/apply" className="hidden md:flex items-center gap-1 text-yellow-300 hover:text-yellow-200 text-xs font-semibold border-r border-white/30 pr-3">
              🏪 Sell on Sholok
            </Link>
            {/* Phone */}
            <a href="tel:+8801716509407" className="flex items-center gap-1.5 font-medium hover:underline">
              <Phone className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">+8801716509407</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Header — White */}
      <div className="bg-white border-b border-border">
        <div className="container mx-auto px-4 py-3 md:py-4">
          <div className="flex items-center gap-3 md:gap-4 lg:gap-5">
            {/* Mobile Menu Button */}
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden h-11 w-11 rounded-full text-gray-700 hover:bg-sale-soft hover:text-sale"
              onClick={toggleMobileMenu}
              aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={isMobileMenuOpen}
            >
              <AnimatePresence mode="wait">
                {isMobileMenuOpen ? (
                  <motion.div key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.15 }}>
                    <X className="h-6 w-6" />
                  </motion.div>
                ) : (
                  <motion.div key="menu" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.15 }}>
                    <Menu className="h-6 w-6" />
                  </motion.div>
                )}
              </AnimatePresence>
            </Button>

            {/* Logo */}
            <div onClick={handleLogoClick} className="flex-shrink-0 cursor-pointer leading-none">
              <span className="font-logo text-2xl md:text-[28px] text-primary">
                SHOLOK
              </span>
            </div>

            {/* Location Selector */}
            <motion.div
              whileHover={{ scale: 1.02, y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setIsLocationModalOpen(true)}
              className="hidden lg:flex items-center gap-2 border border-border hover:border-sale hover:bg-sale-soft text-gray-700 px-3 py-2 rounded-full text-sm cursor-pointer transition-all duration-200 max-w-[240px]"
              title={deliveryLocation?.label || ''}
            >
              <MapPin className="h-4 w-4 flex-shrink-0 text-primary" />
              <span className="flex flex-col leading-tight text-left">
                <span className="text-[11px] text-muted-foreground">Deliver to</span>
                <span className="text-sm font-semibold truncate max-w-[160px]">
                  {deliveryLocation?.label || t('deliveryLocation')}
                </span>
              </span>
            </motion.div>

            {/* Search Bar */}
            <div className="flex-1 min-w-0 hidden md:block">
              <SmartSearch />
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2 flex-shrink-0">
              {/* Auth modal for sign-in */}
              {showAuthModal && (
                <CheckoutAuthModal
                  onClose={() => setShowAuthModal(false)}
                  onAuthComplete={() => setShowAuthModal(false)}
                />
              )}

              {isAuthenticated ? (
                <div className="relative hidden md:block" ref={dropdownRef}>
                  <motion.button
                    whileHover={{ scale: 1.05, y: -1 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setAccountDropdown(v => !v)}
                    className="flex items-center gap-2 text-gray-700 hover:bg-sale-soft hover:text-sale px-2 xl:px-3 py-1.5 rounded-full transition-all duration-200"
                  >
                    <User className="h-5 w-5" />
                    <span className="hidden xl:flex flex-col text-left leading-tight">
                      <span className="text-[11px] text-muted-foreground truncate max-w-[80px]">{customer?.name?.split(' ')[0] || customer?.name || 'Hi'}</span>
                      <span className="text-sm font-semibold">{t('account')}</span>
                    </span>
                  </motion.button>

                  <AnimatePresence>
                    {accountDropdown && (
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden z-50"
                      >
                        <div className="px-4 py-3 border-b border-gray-100">
                          <p className="text-xs text-gray-500">Signed in as</p>
                          <p className="text-sm font-semibold text-gray-800 truncate">{customer?.name || 'Customer'}</p>
                        </div>
                        <Link
                          to="/account"
                          onClick={() => setAccountDropdown(false)}
                          className="flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-primary-soft hover:text-primary transition-colors"
                        >
                          <Settings className="h-4 w-4 text-gray-400" />
                          My Account
                        </Link>
                        <button
                          onClick={handleSignOut}
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-sale hover:bg-sale-soft transition-colors border-t border-gray-100"
                        >
                          <LogOut className="h-4 w-4" />
                          Sign Out
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <motion.button
                  whileHover={{ scale: 1.05, y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowAuthModal(true)}
                  className="hidden md:flex items-center gap-2 text-gray-700 hover:bg-sale-soft hover:text-sale border border-border px-3 py-1.5 rounded-full transition-all duration-200 text-sm"
                >
                  <User className="h-5 w-5" />
                  <span className="flex flex-col text-left leading-tight">
                    <span className="text-[11px] text-muted-foreground">Login</span>
                    <span className="text-sm font-semibold">My Account</span>
                  </span>
                </motion.button>
              )}

              {/* Wishlist Button */}
              <Link
                to="/wishlist"
                className="relative hidden md:flex items-center gap-2 text-gray-700 hover:bg-sale-soft hover:text-sale p-1.5 xl:px-3 rounded-full transition-all duration-200"
                aria-label="Wishlist"
              >
                <span className="relative">
                  <Heart className="h-6 w-6" />
                  {wishlistCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 grid min-w-[18px] place-items-center rounded-full bg-sale px-1 text-[10px] font-bold leading-[18px] text-white">
                      {wishlistCount}
                    </span>
                  )}
                </span>
                <span className="hidden xl:flex flex-col text-left leading-tight">
                  <span className="text-[11px] text-muted-foreground">My</span>
                  <span className="text-sm font-semibold">Wishlist</span>
                </span>
              </Link>

              {/* Cart Button */}
              <motion.button
                whileHover={{ scale: 1.05, y: -1 }}
                whileTap={{ scale: 0.95 }}
                onClick={openCartSidebar}
                className="relative flex items-center gap-2 text-gray-700 hover:bg-sale-soft hover:text-sale p-1.5 xl:px-3 rounded-full transition-all duration-200"
                aria-label={`Cart, ${cartItemCount} items`}
              >
                <span className="relative">
                  <ShoppingBag className="h-6 w-6" />
                  {cartItemCount > 0 && (
                    <span className="absolute -right-2 -top-1.5 grid min-w-[18px] place-items-center rounded-full bg-sale px-1 text-[10px] font-bold leading-[18px] text-white">
                      {cartItemCount}
                    </span>
                  )}
                </span>
                <span className="hidden xl:flex flex-col text-left leading-tight">
                  <span className="text-[11px] text-muted-foreground">Your Cart</span>
                  <span className="text-sm font-semibold">৳{cartTotal.toFixed(2)}</span>
                </span>
              </motion.button>
            </div>
          </div>
        </div>
      </div>

      {/* MegaMenu — SHOP BY CATEGORY nav bar, desktop only — DO NOT MODIFY */}
      <div className="hidden md:block">
        <MegaMenu />
      </div>

      {/* Mobile Search Bar */}
      <div className="bg-white md:hidden px-3 pb-3 pt-1">
        <SmartSearch />
      </div>

      {/* Mobile / tablet menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            className="lg:hidden border-t bg-white absolute w-full left-0 shadow-2xl top-full overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
          >
            <div className="container mx-auto max-h-[calc(100dvh-10.5rem)] overflow-y-auto overscroll-contain px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {/* Delivery location */}
              <button
                type="button"
                onClick={() => { setIsLocationModalOpen(true); toggleMobileMenu(); }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-border px-3 text-left text-sm active:border-sale active:bg-sale-soft"
              >
                <MapPin className="h-5 w-5 flex-shrink-0 text-primary" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="text-[11px] text-muted-foreground">Deliver to</span>
                  <span className="truncate font-semibold">{deliveryLocation?.label || t('deliveryLocation')}</span>
                </span>
                <ChevronDown className="ml-auto h-4 w-4 flex-shrink-0 -rotate-90 text-gray-400" />
              </button>

              {/* Shop by category — tap to expand */}
              <p className="px-1 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Shop by Category</p>
              <MobileCategoryMenu onNavigate={toggleMobileMenu} />

              {/* Main navigation */}
              <p className="px-1 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Explore</p>
              <nav aria-label="Mobile" className="grid grid-cols-2 gap-2">
                {[
                  ["/flash-sales", "⚡ Flash Sale"], ["/discover", "Discover"], ["/offers", "Offers & Deals"],
                  ["/bundles", "Bundle Deals"], ["/summer-fest", "Festivals"], ["/brands", "Shop by Brand"],
                ].map(([to, label]) => (
                  <Link key={to} to={to} onClick={toggleMobileMenu} className="flex min-h-[44px] items-center justify-center rounded-full border border-border px-3 text-center text-sm font-semibold text-gray-800 transition-colors active:border-sale active:bg-sale active:text-white">
                    {label}
                  </Link>
                ))}
              </nav>

              <Link to="/vendor/apply" onClick={toggleMobileMenu} className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white transition-colors active:bg-sale">
                <Store className="h-4 w-4" /> Become a Seller
              </Link>

              <div className="mt-3 space-y-0.5 border-t pt-2 text-sm">
                <Link to="/wishlist" onClick={toggleMobileMenu} className="flex min-h-[44px] items-center gap-3 rounded-xl px-2 font-medium active:bg-sale-soft">
                  <Heart className="h-4 w-4 text-primary" /> Wishlist
                  {wishlistCount > 0 && <span className="ml-auto text-xs font-bold text-sale">{wishlistCount}</span>}
                </Link>
                <Link to="/help" onClick={toggleMobileMenu} className="flex min-h-[44px] items-center rounded-xl px-2 font-medium active:bg-sale-soft">
                  {t('helpLine')}
                </Link>
                <button type="button" onClick={() => { toggleLanguage(); toggleMobileMenu(); }} className="flex min-h-[44px] w-full items-center rounded-xl px-2 text-left font-medium active:bg-sale-soft">
                  {language === 'en' ? 'বাংলা তে দেখুন' : 'View in English'}
                </button>
                {isAuthenticated ? (
                  <>
                    <p className="px-2 pt-2 text-xs text-muted-foreground">Signed in as <span className="font-semibold text-gray-800">{customer?.name || 'Customer'}</span></p>
                    <Link to="/account" onClick={toggleMobileMenu} className="flex min-h-[44px] items-center gap-3 rounded-xl px-2 font-medium active:bg-sale-soft">
                      <User className="h-4 w-4 text-primary" /> My Account
                    </Link>
                    <button type="button" onClick={() => { handleSignOut(); toggleMobileMenu(); }} className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2 text-left font-medium text-sale active:bg-sale-soft">
                      <LogOut className="h-4 w-4" /> Sign Out
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => { setShowAuthModal(true); toggleMobileMenu(); }} className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2 text-left font-bold text-primary active:bg-sale-soft">
                    <User className="h-4 w-4" /> Sign in / Sign up
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
};

export default Header;
