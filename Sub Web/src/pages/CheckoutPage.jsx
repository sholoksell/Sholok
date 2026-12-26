import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useCartStore } from '@/store/cartStore';
import { useAuth } from '@/contexts/AuthContext';
import { orderService } from '@/services/orderService';
import { getImageUrl, formatPrice } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Loader2, Clock, Salad, Briefcase, Home, Truck, CheckCircle2,
  Tag, ChevronDown, Pencil, MapPin, ChevronRight, AlertCircle,
  Package, Plus, Minus, Trash2, ShoppingBag, CreditCard, Smartphone,
  Calendar, Shield, HelpCircle, Lock, ArrowRight, Star, PlusCircle, BookUser,
} from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { addressService } from '@/services/addressService';
import { checkoutService } from '@/services/checkoutService';
import { addressLine } from '@/lib/addressUtils';
import AddressForm from '@/components/address/AddressForm';
import AddressModal from '@/components/address/AddressModal';
import AddressPicker from '@/components/address/AddressPicker';

const API_BASE = '/api';


// ── Shared styles ──────────────────────────────────────────────────────────
const C = {
  primary:   '#6d28d9',
  primaryHov:'#5b21b6',
  primaryBg: '#f5f3ff',
  primaryBrd:'#ddd6fe',
  border:    '#e5e7eb',
  inputBrd:  '#d1d5db',
  label:     '#374151',
  muted:     '#6b7280',
  orange:    '#f97316',
  dark:      '#111827',
};

const cardCls = 'bg-white rounded-xl border p-5';
const cardBrd = { border: `1px solid ${C.border}` };

const inputCls = `w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6d28d9] focus:border-transparent transition-colors bg-white`;

const SelectField = ({ label, value, onChange, options, placeholder, error, disabled, hint }) => (
  <div>
    <label style={{ color: C.label }} className="block text-sm font-medium mb-1.5">{label}</label>
    <div className="relative">
      <select value={value} onChange={e => onChange(e.target.value)} disabled={disabled}
        className={`${inputCls} appearance-none pr-8 ${error ? 'border-red-400' : ''} ${!value ? 'text-gray-400' : ''} ${disabled ? 'bg-gray-50 opacity-60 cursor-not-allowed' : ''}`}
        style={{ borderColor: error ? '#f87171' : C.inputBrd }}>
        <option value="">{placeholder}</option>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
      <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: C.muted }} />
    </div>
    {hint && <p className="text-xs mt-1" style={{ color: C.muted }}>{hint}</p>}
    {error && <p className="text-xs mt-1 text-red-500">{error}</p>}
  </div>
);

const TextField = ({ label, placeholder, error, hint, ...props }) => (
  <div>
    <label style={{ color: C.label }} className="block text-sm font-medium mb-1.5">{label}</label>
    <input {...props} placeholder={placeholder}
      className={`${inputCls} ${error ? 'border-red-400' : ''}`}
      style={{ borderColor: error ? '#f87171' : C.inputBrd }} />
    {hint && <p className="text-xs mt-1" style={{ color: C.muted }}>{hint}</p>}
    {error && <p className="text-xs mt-1 text-red-500">{error}</p>}
  </div>
);

// Checkbox component matching reference style
const PurpleCheckbox = ({ checked, onChange, indeterminate }) => {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate; }, [indeterminate]);
  return (
    <div className="relative w-4 h-4 flex-shrink-0">
      <input type="checkbox" ref={ref} checked={checked} onChange={onChange} className="sr-only" />
      <div onClick={onChange}
        className="w-4 h-4 rounded cursor-pointer flex items-center justify-center border transition-colors"
        style={{ background: (checked || indeterminate) ? C.primary : 'white', borderColor: (checked || indeterminate) ? C.primary : C.inputBrd }}>
        {checked && !indeterminate && (
          <svg className="w-2.5 h-2.5 text-white" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
          </svg>
        )}
        {indeterminate && <div className="w-2 h-0.5 bg-white rounded" />}
      </div>
    </div>
  );
};

// ── Main Component ──────────────────────────────────────────────────────────
const CheckoutPage = () => {
  const { cart, updateCartItem, removeFromCart } = useCartStore();
  const { isAuthenticated, customer } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const placeOrderLock = useRef(false);

  const [loading, setLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [grocerySlots, setGrocerySlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [selectedDeliveryDate, setSelectedDeliveryDate] = useState('today');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const couponPending = useRef(false);

  const allItems = cart?.items || [];
  const [selectedItemIds, setSelectedItemIds] = useState(() => new Set(allItems.map(i => i._id)));

  useEffect(() => {
    setSelectedItemIds(prev => {
      const s = new Set(prev);
      allItems.forEach(i => { if (!s.has(i._id)) s.add(i._id); });
      return s;
    });
  }, [cart]);

  const toggleItem = (id) => setSelectedItemIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleAll = () => setSelectedItemIds(selectedItemIds.size === allItems.length ? new Set() : new Set(allItems.map(i => i._id)));

  const handleQtyChange = (item, delta) => {
    const nq = (item.quantity || 1) + delta;
    if (nq < 1) { removeFromCart(item._id); setSelectedItemIds(prev => { const s = new Set(prev); s.delete(item._id); return s; }); }
    else updateCartItem(item._id, nq);
  };
  const handleRemoveItem = (item) => { removeFromCart(item._id); setSelectedItemIds(prev => { const s = new Set(prev); s.delete(item._id); return s; }); };

  const selectedItems = allItems.filter(i => selectedItemIds.has(i._id));
  const hasGrocery = selectedItems.some(item => item.product_type === 'perishable');
  const cartSubtotal = selectedItems.reduce((s, i) => s + i.price * i.quantity, 0);

  // ── Address book (same backend data as Account → Address Book) ──────────────
  const [addresses, setAddresses] = useState([]);
  const [addrStatus, setAddrStatus] = useState('loading'); // loading | ready | error
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [modal, setModal] = useState(null);                // null | { type: 'picker' } | { type: 'form', address? }

  const pickDefault = (list, preferId) => {
    const usable = list.filter(a => a.complete);
    return (usable.find(a => a._id === preferId) || usable.find(a => a.isDefault) || usable[0] || {})._id || null;
  };

  const loadAddresses = async (preferId) => {
    try {
      const list = await addressService.getAll();
      setAddresses(list || []);
      setSelectedAddressId(prev => pickDefault(list || [], preferId ?? prev));
      setAddrStatus('ready');
    } catch {
      setAddrStatus('error');
    }
  };
  useEffect(() => { if (isAuthenticated) loadAddresses(); }, [isAuthenticated]);

  const selectedAddress = addresses.find(a => a._id === selectedAddressId) || null;
  const addrSig = selectedAddress ? [selectedAddress.division, selectedAddress.district, selectedAddress.area, selectedAddress.otherArea].join('|') : '';

  const handleCreateAddress = async (payload) => {
    const { list, createdId } = await addressService.createAndSelect(payload);
    setAddresses(list);
    setSelectedAddressId(createdId || pickDefault(list, selectedAddressId));
    setModal(null);
    toast.success('Address saved to your Address Book');
  };
  const handleEditAddress = (addr) => async (payload) => {
    const list = await addressService.update(addr._id, payload);
    setAddresses(list);
    setSelectedAddressId(pickDefault(list, addr._id));
    setModal(null);
    toast.success('Address updated');
  };

  // ── Authoritative quote from the server (prices, stock, Admin-Shipping delivery charge, discounts) ──
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quoteNonce, setQuoteNonce] = useState(0);
  const quoteSeq = useRef(0);
  const itemsKey = selectedItems.map(i => `${i.productId || i._id}:${i.quantity}`).join(',');

  useEffect(() => {
    if (!isAuthenticated || !selectedItems.length) { setQuote(null); setQuoteLoading(false); return undefined; }
    const seq = ++quoteSeq.current;
    setQuoteLoading(true); setQuoteError('');
    const timer = setTimeout(async () => {
      try {
        const q = await checkoutService.quote({
          items: selectedItems.map(i => ({ productId: i.productId || i._id, quantity: i.quantity })),
          addressId: selectedAddressId, couponCode: appliedCouponCode,
        });
        if (seq !== quoteSeq.current) return;
        setQuote(q);
        if (appliedCouponCode) {
          if (q.couponError) { toast.error(q.couponError.message); setAppliedCouponCode(''); setCouponCode(''); }
          else if (q.coupon && couponPending.current) toast.success(`Coupon applied! You save ৳${Number(q.coupon.discount).toFixed(0)}`);
        }
        couponPending.current = false;
      } catch (err) {
        if (seq !== quoteSeq.current) return;
        setQuote(null);
        setQuoteError(err.response?.data?.message || 'Could not calculate your delivery charge. Please check your connection and try again.');
      } finally {
        if (seq === quoteSeq.current) setQuoteLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [isAuthenticated, itemsKey, selectedAddressId, addrSig, appliedCouponCode, quoteNonce]);

  useEffect(() => {
    if (!hasGrocery) return;
    fetch(`${API_BASE}/grocery-settings/slots`).then(r => r.json()).then(d => setGrocerySlots((d || []).filter(s => s.isActive))).catch(() => {});
  }, [hasGrocery]);

  const verified = {};
  (quote?.items || []).forEach(i => { verified[i.productId] = i; });
  const delivery = quote?.delivery || null;
  const deliveryCharge = delivery?.available ? delivery.charge : null;
  const subtotal = quote ? quote.subtotal : cartSubtotal;
  const couponDiscount = quote?.couponDiscount || 0;
  const bundleSavings = quote?.bundleSavings || 0;
  const total = quote ? quote.total : subtotal;
  const blockingProblems = (quote?.problems || []).filter(p => !['ADDRESS_REQUIRED', 'COUPON_INVALID'].includes(p.code));
  const canPlaceOrder = !!quote && quote.ok && !quoteLoading && !loading && selectedItems.length > 0 && !!selectedAddressId;

  const deliveryDays = delivery?.estimatedDays || 3;
  const deliveryByDate = new Date(Date.now() + deliveryDays * 86400000);
  const deliveryRangeEnd = new Date(Date.now() + (deliveryDays + 2) * 86400000);
  const fmtDate = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  const applyCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    couponPending.current = true;
    setAppliedCouponCode(code);
  };
  const removeCoupon = () => { setAppliedCouponCode(''); setCouponCode(''); };

  const handlePlaceOrder = async () => {
    if (placeOrderLock.current) return;
    if (!selectedAddressId) { toast.error('Please select a delivery address'); return; }
    if (!selectedItems.length) { toast.error('Please select at least one item'); return; }
    if (!canPlaceOrder) { toast.error(blockingProblems[0]?.message || 'Please wait — calculating your total…'); return; }
    placeOrderLock.current = true;
    try {
      setLoading(true);
      const orderData = {
        // only ids + quantities: the server prices everything from the database
        items: selectedItems.map(item => ({ productId: item.productId || item._id, quantity: item.quantity })),
        addressId: selectedAddressId,
        paymentMethod: paymentMethod === 'cod' ? 'cod' : 'online',
        couponCode: appliedCouponCode || undefined,
        expectedTotal: quote.total,
      };
      if (hasGrocery) {
        const tod = new Date(); const tom = new Date(tod); tom.setDate(tod.getDate() + 1);
        orderData.grocery_delivery_date = selectedDeliveryDate === 'today' ? tod.toISOString().slice(0, 10) : tom.toISOString().slice(0, 10);
        orderData.grocery_delivery_slot_id = selectedSlotId ? Number(selectedSlotId) : null;
      }
      await orderService.create(orderData);
      toast.success(t('orderPlacedSuccess') || 'Order placed successfully!');
      selectedItems.forEach(i => removeFromCart(i._id));   // keep items the customer did not order
      navigate('/account');
    } catch (error) {
      const d = error.response?.data;
      if (d?.quote) setQuote(d.quote);                       // show the corrected totals
      toast.error(d?.message || t('failedToPlaceOrder') || 'Failed to place order');
    } finally { setLoading(false); placeOrderLock.current = false; }
  };

  // ── Auth guard ────────────────────────────────────────────────────────────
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

  if (!allItems.length) {
    return (
      <div style={{ background: C.primaryBg }} className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-4">
        <Package className="w-16 h-16" style={{ color: C.primaryBrd }} />
        <h2 className="text-2xl font-bold" style={{ color: C.dark }}>{t('yourCartIsEmpty') || 'Your cart is empty'}</h2>
        <Link to="/">
          <button className="text-white font-semibold px-6 py-2.5 rounded-lg transition-colors" style={{ background: C.primary }}>{t('continueShopping') || 'Continue Shopping'}</button>
        </Link>
      </div>
    );
  }

  const today = new Date();
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  const allSelected = selectedItemIds.size === allItems.length && allItems.length > 0;
  const someSelected = selectedItemIds.size > 0 && selectedItemIds.size < allItems.length;

  const paymentMethods = [
    { key: 'cod',   label: 'Cash on Delivery', sub: 'Pay when you receive',   icon: <ShoppingBag className="w-5 h-5" /> },
    { key: 'bkash', label: 'bKash',             sub: 'Mobile banking',         icon: <Smartphone className="w-5 h-5" /> },
    { key: 'nagad', label: 'Nagad',              sub: 'Mobile banking',         icon: <Smartphone className="w-5 h-5" /> },
    { key: 'card',  label: 'Card / Online',      sub: 'Debit or Credit Card',   icon: <CreditCard className="w-5 h-5" /> },
  ];

  const fmtTaka = (n) => `৳${Number(n || 0).toLocaleString('en-IN')}`;

  return (
    <div style={{ background: C.primaryBg }} className="min-h-screen">

      {modal?.type === 'picker' && (
        <AddressPicker addresses={addresses} selectedId={selectedAddressId}
          onClose={() => setModal(null)}
          onConfirm={(a) => { setSelectedAddressId(a._id); setModal(null); }}
          onAdd={() => setModal({ type: 'form' })}
          onEdit={(a) => setModal({ type: 'form', address: a })} />
      )}
      {modal?.type === 'form' && (
        <AddressModal title={modal.address ? 'Edit delivery address' : 'Add a delivery address'} onClose={() => setModal(null)} closeOnBackdrop={false}>
          <AddressForm
            initial={modal.address || { name: customer?.name || '', phone: customer?.phone || '' }}
            submitLabel="Save address"
            note={modal.address ? undefined : 'This address will be saved to your Address Book so you can use it again.'}
            onCancel={() => setModal(null)}
            onSubmit={modal.address ? handleEditAddress(modal.address) : handleCreateAddress} />
        </AddressModal>
      )}

      <div className="max-w-[1040px] mx-auto px-4 py-6">

        {/* Page heading */}
        <h1 className="text-2xl font-bold mb-1" style={{ color: C.dark }}>Checkout</h1>
        <p className="text-sm mb-5" style={{ color: C.muted }}>Review your order and enter your delivery details.</p>

        <div className="flex flex-col lg:flex-row gap-5 items-start">

          {/* ── LEFT COLUMN ─────────────────────────────────────────────── */}
          <div className="flex-1 min-w-0 space-y-4">

            {/* 1. Delivery Address (saved address book) */}
            <div className={cardCls} style={cardBrd} data-testid="delivery-address-card">
              <div className="flex items-start justify-between mb-1">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded flex items-center justify-center" style={{ background: C.primaryBg }}>
                    <MapPin className="w-3.5 h-3.5" style={{ color: C.primary }} />
                  </div>
                  <span className="text-base font-bold" style={{ color: C.dark }}>Delivery Address</span>
                  <span className="text-red-500">•</span>
                </div>
                <span className="text-xs" style={{ color: C.muted }}>* Required</span>
              </div>
              <p className="text-xs mb-3" style={{ color: C.muted }}>Choose where your order should be delivered.</p>

              {addrStatus === 'loading' && (
                <div className="rounded-xl border p-4 animate-pulse space-y-2" style={{ borderColor: C.border }}>
                  <div className="h-4 w-40 bg-gray-200 rounded" /><div className="h-3 w-28 bg-gray-100 rounded" /><div className="h-3 w-64 bg-gray-100 rounded" />
                </div>
              )}

              {addrStatus === 'error' && (
                <div className="rounded-xl border p-4 text-sm flex items-center justify-between gap-3" style={{ borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}>
                  <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" /> We couldn’t load your saved addresses.</span>
                  <button type="button" onClick={() => { setAddrStatus('loading'); loadAddresses(); }} className="font-semibold underline">Try again</button>
                </div>
              )}

              {addrStatus === 'ready' && addresses.length === 0 && (
                <div className="rounded-xl border-2 border-dashed p-6 text-center" style={{ borderColor: C.primaryBrd, background: C.primaryBg }}>
                  <MapPin className="w-8 h-8 mx-auto mb-2" style={{ color: C.primary }} />
                  <p className="text-sm font-semibold" style={{ color: C.dark }}>You have no saved delivery address yet</p>
                  <p className="text-xs mb-3" style={{ color: C.muted }}>Add one now — it is saved to your Address Book for next time.</p>
                  <button type="button" onClick={() => setModal({ type: 'form' })} data-testid="add-first-address"
                    className="inline-flex items-center gap-2 text-white text-sm font-semibold px-4 py-2 rounded-lg" style={{ background: C.primary }}>
                    <Plus className="w-4 h-4" /> Add a new address
                  </button>
                </div>
              )}

              {addrStatus === 'ready' && addresses.length > 0 && (
                <>
                  {selectedAddress ? (
                    <div className="rounded-xl border p-4" style={{ borderColor: C.primaryBrd, background: 'linear-gradient(135deg,#faf5ff,#fff)' }} data-testid="selected-address">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm" style={{ color: C.dark }}>{selectedAddress.name}</span>
                        {selectedAddress.isDefault && <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700"><Star className="w-3 h-3" fill="currentColor" />Default</span>}
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border text-gray-600">{selectedAddress.label}</span>
                      </div>
                      <p className="text-sm mt-1" style={{ color: C.dark }}>{selectedAddress.phone}</p>
                      <p className="text-sm text-gray-600 break-words">{addressLine(selectedAddress)}</p>
                      {selectedAddress.landmark && <p className="text-xs text-gray-500">Landmark: {selectedAddress.landmark}</p>}
                      {selectedAddress.deliveryInstructions && <p className="text-xs text-gray-500">Delivery note: {selectedAddress.deliveryInstructions}</p>}
                    </div>
                  ) : (
                    <div className="rounded-xl border p-4 text-sm flex items-center gap-2" style={{ borderColor: '#fde68a', background: '#fffbeb', color: '#92400e' }}>
                      <AlertCircle className="w-4 h-4 flex-shrink-0" /> Select a delivery address to continue. Older addresses without a division, district and area must be edited first.
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
                    <button type="button" onClick={() => setModal({ type: 'picker' })} data-testid="change-address"
                      className="border rounded-lg py-2 text-sm font-semibold hover:bg-purple-50 transition-colors" style={{ borderColor: C.primaryBrd, color: C.primary }}>Change address</button>
                    <button type="button" onClick={() => setModal({ type: 'form' })} data-testid="add-new-address"
                      className="border rounded-lg py-2 text-sm font-semibold hover:bg-purple-50 transition-colors flex items-center justify-center gap-1.5" style={{ borderColor: C.primaryBrd, color: C.primary }}><PlusCircle className="w-4 h-4" />Add new address</button>
                    <Link to="/account?tab=addresses"
                      className="border rounded-lg py-2 text-sm font-semibold hover:bg-purple-50 transition-colors flex items-center justify-center gap-1.5" style={{ borderColor: C.primaryBrd, color: C.primary }}><BookUser className="w-4 h-4" />Manage address book</Link>
                  </div>
                </>
              )}
            </div>

            {/* Grocery schedule */}
            {hasGrocery && (
              <div className={cardCls} style={cardBrd}>
                <div className="flex items-center gap-2 mb-4">
                  <Salad className="w-4 h-4 text-green-600" />
                  <span className="text-base font-bold" style={{ color: C.dark }}>{t('groceryDeliverySchedule') || 'Grocery Delivery Schedule'}</span>
                </div>
                <p className="text-sm font-medium mb-2" style={{ color: C.label }}>Delivery Date</p>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  {['today', 'tomorrow'].map(day => (
                    <button key={day} type="button" onClick={() => setSelectedDeliveryDate(day)}
                      className="border rounded-lg p-3 text-sm font-medium transition-colors"
                      style={{ borderColor: selectedDeliveryDate === day ? C.primary : C.border, color: selectedDeliveryDate === day ? C.primary : C.muted, background: selectedDeliveryDate === day ? C.primaryBg : 'white' }}>
                      {day === 'today' ? `Today (${fmtDate(today)})` : `Tomorrow (${fmtDate(tomorrow)})`}
                    </button>
                  ))}
                </div>
                <p className="text-sm font-medium mb-2 flex items-center gap-1" style={{ color: C.label }}>
                  <Clock className="w-3.5 h-3.5" /> Select Time Slot
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {grocerySlots.length > 0 ? grocerySlots.map(slot => (
                    <button key={slot._id} type="button" onClick={() => setSelectedSlotId(String(slot._id))}
                      className="border rounded-lg p-2.5 text-xs font-medium text-left transition-colors"
                      style={{ borderColor: selectedSlotId === String(slot._id) ? C.primary : C.border, color: selectedSlotId === String(slot._id) ? C.primary : C.muted, background: selectedSlotId === String(slot._id) ? C.primaryBg : 'white' }}>
                      {slot.label}
                    </button>
                  )) : <p className="text-sm col-span-2" style={{ color: C.muted }}>Loading slots…</p>}
                </div>
              </div>
            )}

            {/* 2. Order Items */}
            <div className={cardCls} style={cardBrd}>
              {/* Header */}
              <div className="flex items-center gap-2 mb-1">
                <div className="w-6 h-6 rounded flex items-center justify-center" style={{ background: C.primaryBg }}>
                  <Package className="w-3.5 h-3.5" style={{ color: C.primary }} />
                </div>
                <span className="text-base font-bold" style={{ color: C.dark }}>Order Items</span>
                <span className="text-sm font-medium" style={{ color: C.primary }}>{allItems.length} items</span>
              </div>
              <p className="text-xs mb-3" style={{ color: C.muted }}>Check the products and quantities in your order.</p>

              <div style={{ borderTop: `1px solid ${C.border}` }} className="pt-3 mb-3">
                {/* Select All row */}
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <PurpleCheckbox checked={allSelected} onChange={toggleAll} indeterminate={someSelected} />
                    <span className="text-sm font-medium" style={{ color: C.label }}>Select all items</span>
                  </label>
                  <span className="text-xs font-medium" style={{ color: C.primary }}>
                    {selectedItemIds.size} of {allItems.length} products selected
                  </span>
                </div>
              </div>

              {/* Product list */}
              <div style={{ borderTop: `1px solid ${C.border}` }}>
                {allItems.map((item, idx) => {
                  const isSel = selectedItemIds.has(item._id);
                  return (
                    <div key={item._id || idx}
                      style={{ borderBottom: `1px solid ${C.border}` }}
                      className={`py-3 flex items-start gap-3 transition-opacity ${!isSel ? 'opacity-50' : ''}`}>
                      {/* Checkbox */}
                      <div className="pt-0.5 flex-shrink-0">
                        <PurpleCheckbox checked={isSel} onChange={() => toggleItem(item._id)} />
                      </div>
                      {/* Image */}
                      <div className="w-14 h-14 flex-shrink-0 rounded-lg overflow-hidden border" style={{ borderColor: C.border }}>
                        <img src={getImageUrl(item.image)} alt={item.name} className="w-full h-full object-cover"
                          onError={e => { e.currentTarget.style.display = 'none'; }} />
                      </div>
                      {/* Name + attrs */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold leading-snug line-clamp-2" style={{ color: C.dark }}>{item.name}</p>
                        {(item.color || item.size || item.variant) && (
                          <p className="text-xs mt-0.5" style={{ color: C.muted }}>
                            {item.color && <span>Color: {item.color}</span>}
                            {item.color && item.size && <span> · </span>}
                            {item.size && <span>Size: {item.size}</span>}
                            {item.variant && !item.color && !item.size && <span>{item.variant}</span>}
                          </p>
                        )}
                      </div>
                      {/* Price + controls */}
                      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                        <span className="text-sm font-semibold" style={{ color: C.primary }}>
                          {fmtTaka(verified[item.productId || item._id]?.unitPrice ?? item.price)} /item
                        </span>
                        {/* Qty controls */}
                        <div className="flex items-center rounded border overflow-hidden" style={{ borderColor: C.border }}>
                          <button onClick={() => handleQtyChange(item, -1)}
                            className="w-7 h-7 flex items-center justify-center transition-colors hover:bg-gray-50 text-gray-500">
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-7 text-center text-sm font-medium" style={{ color: C.dark }}>{item.quantity}</span>
                          <button onClick={() => handleQtyChange(item, +1)}
                            className="w-7 h-7 flex items-center justify-center transition-colors hover:bg-gray-50 text-gray-500">
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button onClick={() => handleRemoveItem(item)}
                          className="text-xs font-medium hover:underline transition-colors" style={{ color: C.orange }}>
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer */}
              <p className="text-xs mt-3" style={{ color: C.muted }}>
                <span className="font-semibold" style={{ color: C.dark }}>{selectedItemIds.size} selected product{selectedItemIds.size !== 1 ? 's' : ''}</span> in this order
              </p>
            </div>

            {/* 3. Shipping Method — fee comes from the server (Admin Shipping) */}
            <div className={cardCls} style={cardBrd} data-testid="shipping-card">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-6 h-6 rounded flex items-center justify-center" style={{ background: C.primaryBg }}>
                  <Truck className="w-3.5 h-3.5" style={{ color: C.primary }} />
                </div>
                <span className="text-base font-bold" style={{ color: C.dark }}>Shipping Method</span>
              </div>

              <div className="flex items-start justify-between p-3 rounded-lg border" style={{ borderColor: C.primaryBrd, background: C.primaryBg }}>
                <div className="flex items-start gap-2">
                  <div className="w-4 h-4 rounded-full border-2 flex items-center justify-center mt-0.5 flex-shrink-0" style={{ borderColor: C.primary }}>
                    <div className="w-2 h-2 rounded-full" style={{ background: C.primary }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: C.dark }}>Standard Delivery</p>
                    {deliveryCharge !== null ? (
                      <p className="text-xs mt-0.5" style={{ color: C.primary }}>Estimated delivery: {fmtDate(deliveryByDate)} – {fmtDate(deliveryRangeEnd)}</p>
                    ) : quoteLoading ? (
                      <p className="text-xs mt-0.5" style={{ color: C.primary }}>Calculating your delivery charge…</p>
                    ) : delivery && !delivery.available ? (
                      <p className="text-xs mt-0.5 text-red-600">{delivery.message}</p>
                    ) : (
                      <p className="text-xs mt-0.5" style={{ color: C.primary }}>Select a delivery address to see the delivery charge.</p>
                    )}
                  </div>
                </div>
                <span className="text-sm font-bold flex-shrink-0 ml-3" style={{ color: C.dark }} data-testid="shipping-fee">
                  {quoteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : deliveryCharge !== null ? (deliveryCharge === 0 ? 'FREE' : fmtTaka(deliveryCharge)) : '—'}
                </span>
              </div>
              {deliveryCharge !== null && delivery?.groupName && (
                <p className="text-xs mt-2" style={{ color: C.muted }}>Rate group: <span style={{ color: C.primary }}>{delivery.groupName}</span>
                  {delivery.source === 'district_rate' ? ' · district rate' : ''}{delivery.weightKg ? ` · ${delivery.weightKg} kg` : ''}</p>
              )}
            </div>

            {/* 4. Payment Method */}
            <div className={cardCls} style={cardBrd}>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-6 h-6 rounded flex items-center justify-center" style={{ background: C.primaryBg }}>
                  <CreditCard className="w-3.5 h-3.5" style={{ color: C.primary }} />
                </div>
                <span className="text-base font-bold" style={{ color: C.dark }}>Payment Method</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {paymentMethods.map(pm => (
                  <button key={pm.key} type="button" onClick={() => setPaymentMethod(pm.key)}
                    className="flex items-center gap-3 p-3 rounded-lg border text-left transition-colors"
                    style={{ borderColor: paymentMethod === pm.key ? C.primary : C.border, background: paymentMethod === pm.key ? C.primaryBg : 'white' }}>
                    <div className="w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center"
                      style={{ borderColor: paymentMethod === pm.key ? C.primary : C.inputBrd }}>
                      {paymentMethod === pm.key && <div className="w-2 h-2 rounded-full" style={{ background: C.primary }} />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: paymentMethod === pm.key ? C.primary : C.dark }}>{pm.label}</p>
                      <p className="text-xs truncate" style={{ color: C.muted }}>{pm.sub}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* ── RIGHT COLUMN ─────────────────────────────────────────────── */}
          <div className="w-full lg:w-[300px] flex-shrink-0 space-y-3 lg:sticky lg:top-4">

            {/* 1. Promo Code (validated by the server) */}
            <div className={cardCls} style={cardBrd}>
              <p className="text-sm font-bold mb-3" style={{ color: C.dark }}>Promo code</p>
              {quote?.coupon ? (
                <div className="flex items-center justify-between rounded-lg px-3 py-2 text-sm border"
                  style={{ background: '#f0fdf4', borderColor: '#bbf7d0' }}>
                  <div>
                    <span className="font-semibold flex items-center gap-1" style={{ color: '#15803d' }}>
                      <Tag className="w-3.5 h-3.5" />{quote.coupon.code}
                    </span>
                    <span className="text-xs block" style={{ color: '#16a34a' }}>−{formatPrice(couponDiscount)} saved</span>
                  </div>
                  <button onClick={removeCoupon} className="text-xs font-semibold" style={{ color: C.orange }}>Remove</button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2 mb-2">
                    <input type="text" value={couponCode} onChange={e => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="Enter code" aria-label="Promo code"
                      className="flex-1 min-w-0 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#6d28d9] focus:border-transparent"
                      style={{ borderColor: C.inputBrd }}
                      onKeyDown={e => e.key === 'Enter' && applyCoupon()} />
                    <button onClick={applyCoupon} disabled={quoteLoading || !couponCode.trim()}
                      className="text-white text-sm font-semibold px-3 py-2 rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap"
                      style={{ background: C.primary }}>
                      {appliedCouponCode && quoteLoading ? '…' : 'Apply'}
                    </button>
                  </div>
                  <p className="text-xs" style={{ color: C.muted }}>Have a discount code? Apply it here.</p>
                </>
              )}
            </div>

            {/* Bundle offers (calculated by the server) */}
            {(quote?.bundles || []).length > 0 && (
              <div className={cardCls} style={{ ...cardBrd, borderColor: C.primaryBrd }}>
                {quote.bundles.map((offer, i) => (
                  <div key={offer.id ?? i} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs mb-1" style={{ background: C.primaryBg }}>
                    <span>🎁</span>
                    <div>
                      <p className="font-semibold" style={{ color: C.primary }}>Bundle: {offer.name}</p>
                      {offer.discount > 0 && <p style={{ color: C.primary }}>Save {formatPrice(offer.discount)}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 2. Order Summary */}
            <div className={cardCls} style={cardBrd} data-testid="order-summary">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-bold" style={{ color: C.dark }}>Order Summary</span>
                <Calendar className="w-4 h-4" style={{ color: C.primary }} />
              </div>
              <p className="text-xs mb-4" style={{ color: C.muted }}>{selectedItems.length} items from your cart</p>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span style={{ color: C.muted }}>Items Total ({selectedItems.length} items)</span>
                  <span className="font-medium" style={{ color: C.dark }} data-testid="sum-subtotal">{fmtTaka(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: C.muted }}>Delivery Charge</span>
                  <span className="font-medium" style={{ color: C.dark }} data-testid="sum-delivery">
                    {quoteLoading ? '…' : deliveryCharge === null
                      ? <span className="text-xs" style={{ color: '#d97706' }}>{selectedAddressId ? 'Unavailable' : 'Select address'}</span>
                      : deliveryCharge === 0 ? <span style={{ color: '#16a34a' }}>FREE</span> : fmtTaka(deliveryCharge)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: C.muted }}>Discount</span>
                  <span style={{ color: couponDiscount + bundleSavings > 0 ? '#16a34a' : C.dark }}>
                    {couponDiscount + bundleSavings > 0 ? `−${fmtTaka(couponDiscount + bundleSavings)}` : `− ${fmtTaka(0)}`}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-center mt-3 pt-3" style={{ borderTop: `1px solid ${C.border}` }}>
                <span className="text-sm font-bold" style={{ color: C.dark }}>Total</span>
                <span className="text-lg font-bold" style={{ color: C.primary }} data-testid="sum-total">{fmtTaka(total)}</span>
              </div>

              {quoteError && (
                <div className="mt-3 text-xs rounded-lg px-3 py-2 flex items-start gap-2" style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c' }} role="alert">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{quoteError} <button type="button" className="underline font-semibold" onClick={() => setQuoteNonce(n => n + 1)}>Retry</button></span>
                </div>
              )}
              {blockingProblems.map((p, i) => (
                <div key={i} className="mt-3 flex items-start gap-2 text-xs rounded-lg px-3 py-2" style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c' }} role="alert">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />{p.message}
                </div>
              ))}
              {addrStatus === 'ready' && !selectedAddressId && (
                <div className="mt-3 flex items-center gap-2 text-xs rounded-lg px-3 py-2" style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e' }}>
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  Select a delivery address to confirm the delivery fee
                </div>
              )}
              {!selectedItems.length && (
                <div className="mt-3 flex items-center gap-2 text-xs rounded-lg px-3 py-2"
                  style={{ background: '#fffbeb', border: `1px solid #fde68a`, color: '#92400e' }}>
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  Select at least one item
                </div>
              )}

              <button type="button" onClick={handlePlaceOrder} data-testid="confirm-order"
                disabled={!canPlaceOrder}
                className="w-full mt-3 flex items-center justify-center gap-2 font-semibold py-3 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm"
                style={{ background: !canPlaceOrder ? C.muted : C.primary }}>
                {loading
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Placing…</>
                  : <><span>Confirm Order {fmtTaka(total)}</span><ArrowRight className="w-4 h-4" /></>
                }
              </button>

              {/* Secure + terms */}
              <div className="mt-3 text-center space-y-1">
                <div className="flex items-center justify-center gap-1">
                  <Shield className="w-3.5 h-3.5" style={{ color: C.muted }} />
                  <span className="text-xs" style={{ color: C.muted }}>Secure checkout</span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: C.muted }}>
                  By placing your order, you agree to our{' '}
                  <span className="underline cursor-pointer" style={{ color: C.primary }}>Terms of Service</span>
                  {' '}and{' '}
                  <span className="underline cursor-pointer" style={{ color: C.primary }}>Privacy Policy</span>
                </p>
              </div>

              <div style={{ borderTop: `1px solid ${C.border}` }} className="mt-3 pt-3 space-y-2">
                <div className="flex items-start gap-2">
                  <HelpCircle className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: C.primary }} />
                  <div>
                    <p className="text-xs font-semibold" style={{ color: C.dark }}>Need help with your order?</p>
                    <p className="text-xs" style={{ color: C.muted }}>Our customer support team is here to help.</p>
                    <p className="text-xs font-medium" style={{ color: C.primary }}>Contact customer support</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: C.primary }} />
                  <div>
                    <p className="text-xs font-semibold" style={{ color: C.dark }}>Your information is protected</p>
                    <p className="text-xs" style={{ color: C.muted }}>Your details stay in this browser.</p>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutPage;
