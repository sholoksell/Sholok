import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  MapPin, ShoppingBag, Truck, CreditCard, Minus, Plus, ArrowRight, ShieldCheck, CircleHelp, Check, X, Banknote,
  BookUser, Pencil, Trash2, Star, PlusCircle, PackageCheck, Salad, Clock, Package,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCartStore } from '@/store/cartStore';
import { discountLabel } from '@/hooks/useCartPricing';
import { orderService } from '@/services/orderService';
import { addressService } from '@/services/addressService';
import { checkoutService } from '@/services/checkoutService';
import { getImageUrl } from '@/lib/utils';
import { Button } from './Button';
import AddressEditor from './AddressEditor';
import {
  OTHER_AREA, blankAddress, clampQuantity, money, paymentNames, enabledPayments, paymentInstruction, validateAddress,
  normalizeAddress, fromApi, toApi, addressLines, estimateText,
  legacyDraft,
} from './model';
import './checkout.css';

// Product list rows use the reference markup; the rows themselves are the customer's real cart.
function Section({ icon, title, subtitle, children, extra }) {
  return (
    <section className="panel">
      <div className="section-heading"><span className="section-icon">{icon}</span><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{extra}</div>
      {children}
    </section>
  );
}

function Modal({ open, onClose, onCloseButton, title, children, className = '', container }) {
  return (
    <Dialog.Root open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <Dialog.Portal container={container}>
        <Dialog.Overlay className="modal-backdrop" />
        <Dialog.Content className={`success-modal ${className}`} aria-describedby={undefined}>
          <Dialog.Title className="modal-title">{title}</Dialog.Title>
          {children}
          <Dialog.Close asChild><Button variant="control" size="icon" className="modal-close" aria-label="Close" onClick={onCloseButton}><X /></Button></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AddressCard({ address, selected = false, radioName, onSelect, actions, testId }) {
  return (
    <article className={`saved-address-card ${selected ? 'is-selected' : ''}`} data-testid={testId}>
      {onSelect && (
        <label className="address-radio">
          <input type="radio" name={radioName} checked={selected} onChange={onSelect} aria-label={`Select address for ${address.fullName}`} />
        </label>
      )}
      <div className="saved-address-copy">
        <div className="saved-address-title">
          <strong>{address.fullName || 'Saved location'}</strong>
          {address.isDefault && <span className="default-badge" data-testid="default-badge"><Star size={12} fill="currentColor" />Default</span>}
          <span className="address-label-badge">{address.label}</span>
          {address.complete === false && <span className="address-label-badge">Needs update</span>}
        </div>
        <p>{address.phone}</p>
        <p>{addressLines(address)}</p>
        {address.complete === false && <small>Select this address to add its division, district, area and street.</small>}
        {address.landmark && <small>Landmark: {address.landmark}</small>}
        {address.notes && <small>Delivery note: {address.notes}</small>}
      </div>
      {actions && <div className="saved-address-actions">{actions}</div>}
    </article>
  );
}

// Server validation errors use the API field names; the form uses the reference names.
const serverErrors = (errors = {}) => {
  const out = {};
  Object.entries(errors).forEach(([k, v]) => { out[k === 'name' ? 'fullName' : k === 'deliveryInstructions' ? 'notes' : k] = v; });
  return out;
};

export default function Checkout({ customer }) {
  const navigate = useNavigate();
  const { cart: cartState, updateCartItem, removeFromCart } = useCartStore();
  const allItems = cartState?.items || [];

  // ── cart selection (real cart; selection is per visit like the reference) ──
  const [selectedIds, setSelectedIds] = useState(() => new Set(allItems.map((i) => i._id)));
  useEffect(() => {
    setSelectedIds((prev) => { const s = new Set(prev); allItems.forEach((i) => { if (!s.has(i._id)) s.add(i._id); }); return s; });
  }, [cartState]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── address book (backend) ──
  const [addressBook, setAddressBook] = useState([]);
  const [addrStatus, setAddrStatus] = useState('loading'); // loading | ready | error
  const startAddress = { ...blankAddress, fullName: customer?.name || '', phone: customer?.phone || '' };
  const [address, setAddress] = useState(startAddress);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [oneTime, setOneTime] = useState(false); // an address used for this order only ("Use address")
  const [selectionCandidate, setSelectionCandidate] = useState(null);
  const [saveAddress, setSaveAddress] = useState(true);
  const [errors, setErrors] = useState({});
  const [orderError, setOrderError] = useState('');

  // ── payment / coupon / ui ──
  const [payment, setPayment] = useState('cod');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [couponError, setCouponError] = useState(false);
  const couponPending = useRef(false);
  const [confirmed, setConfirmed] = useState(null);
  const [info, setInfo] = useState(null);
  const [processing, setProcessing] = useState(false);
  const processingRef = useRef(false);
  const [selectionOpen, setSelectionOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [draft, setDraft] = useState(blankAddress);
  const [editId, setEditId] = useState(null);
  const [draftErrors, setDraftErrors] = useState({});
  const [draftSave, setDraftSave] = useState(true);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftFormError, setDraftFormError] = useState('');
  const [portalEl, setPortalEl] = useState(null);
  const allRef = useRef(null);

  // grocery (perishable) delivery slot — existing SHOLOK behaviour, kept
  const [grocerySlots, setGrocerySlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [selectedDeliveryDate, setSelectedDeliveryDate] = useState('today');

  const ready = addrStatus !== 'loading';
  const selectedItems = allItems.filter((i) => selectedIds.has(i._id));
  const hasGrocery = selectedItems.some((item) => item.product_type === 'perishable');
  const defaultAddress = addressBook.find((item) => item.isDefault);

  const pickAddress = (list, preferId) => {
    const usable = list.filter((a) => a.complete);
    return usable.find((a) => a.id === String(preferId)) || usable.find((a) => a.isDefault) || usable[0] || null;
  };
  const applyList = (list, preferId) => {
    const mapped = (list || []).map(fromApi);
    setAddressBook(mapped);
    const chosen = pickAddress(mapped, preferId);
    if (chosen) { setSelectedAddressId(chosen.id); setAddress(normalizeAddress(chosen)); setOneTime(false); }
    else { setSelectedAddressId(null); if (!mapped.length) setAddress(startAddress); }
    return mapped;
  };
  // remembered choice only (the address data itself always comes from the API)
  const prefKey = `sholok_checkout_selected_address_${customer?._id || customer?.id || ''}`;
  const readPref = () => { try { return localStorage.getItem(prefKey); } catch { return null; } };
  useEffect(() => { try { if (selectedAddressId) localStorage.setItem(prefKey, selectedAddressId); } catch { /* storage unavailable */ } }, [selectedAddressId]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadAddresses = async () => {
    try { applyList(await addressService.getAll(), selectedAddressId ?? readPref()); setAddrStatus('ready'); } catch { setAddrStatus('error'); }
  };
  useEffect(() => { loadAddresses(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── authoritative quote (prices, stock, Admin Shipping delivery charge, coupon, bundles) ──
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quoteNonce, setQuoteNonce] = useState(0);
  const quoteSeq = useRef(0);
  const itemsKey = selectedItems.map((i) => `${i.productId || i._id}:${i.quantity}`).join(',');
  const previewKey = !selectedAddressId && address.division && address.district ? [address.division, address.district, address.area].join('|') : '';

  useEffect(() => {
    if (!ready || !selectedItems.length) { setQuote(null); setQuoteLoading(false); return undefined; }
    const seq = ++quoteSeq.current;
    setQuoteLoading(true); setQuoteError('');
    const timer = setTimeout(async () => {
      try {
        const q = await checkoutService.quote({
          items: selectedItems.map((i) => ({ productId: i.productId || i._id, quantity: i.quantity })),
          addressId: selectedAddressId,
          previewAddress: previewKey ? { division: address.division, district: address.district, area: address.area } : null,
          couponCode: appliedCoupon,
        });
        if (seq !== quoteSeq.current) return;
        setQuote(q);
        if (appliedCoupon) {
          if (q.couponError) { setCouponError(true); setCouponMessage(q.couponError.message); setAppliedCoupon(''); }
          else if (q.coupon) { setCouponError(false); setCouponMessage(`Code applied — ${money(q.couponDiscount)} discount.`); }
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
  }, [ready, itemsKey, selectedAddressId, previewKey, appliedCoupon, quoteNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hasGrocery) return;
    fetch('/api/grocery-settings/slots').then((r) => r.json()).then((d) => setGrocerySlots((d || []).filter((s) => s.isActive))).catch(() => {});
  }, [hasGrocery]);

  // ── derived values (reference: totals() / delivery()) ──
  const verified = {};
  (quote?.items || []).forEach((i) => { verified[i.productId] = i; });
  const cart = allItems.map((item) => ({
    id: item._id, productId: item.productId || item._id, name: item.name, image: getImageUrl(item.image), color: item.color, size: item.size || item.variant,
    price: verified[item.productId || item._id]?.unitPrice ?? item.price, quantity: item.quantity, selected: selectedIds.has(item._id),
  }));
  const selected = cart.filter((p) => p.selected);
  const count = selected.reduce((sum, p) => sum + p.quantity, 0);
  const localSubtotal = selected.reduce((sum, p) => sum + p.price * p.quantity, 0);
  const delivery = quote?.delivery || null;
  const shipping = {
    available: !!delivery?.available,
    fee: delivery?.available ? delivery.charge : 0,
    estimate: delivery?.available ? estimateText(delivery.estimatedDays)
      : quoteLoading ? 'Calculating your delivery charge…'
        : delivery?.message && address.district ? delivery.message : 'Select a valid district to see the delivery estimate.',
  };
  // every saving in one figure: flash/product discounts already inside the item prices, plus coupon and bundle
  const totalSavings = (quote?.itemDiscount || 0) + (quote?.discount || 0);
  const calc = {
    subtotal: quote ? quote.subtotal : localSubtotal, count, shipping: shipping.fee,
    discount: quote ? quote.discount : 0, total: quote ? quote.total : localSubtotal,
  };
  const coupon = quote?.coupon?.code || null;
  const blockingProblems = (quote?.problems || []).filter((p) => !['ADDRESS_REQUIRED', 'COUPON_INVALID'].includes(p.code));
  const shownError = orderError || (selected.length ? blockingProblems[0]?.message : '') || '';
  const hasAddressBook = addressBook.length > 0;
  const hasSelection = !!selectedAddressId || oneTime;
  const currentCard = selectedAddressId ? addressBook.find((a) => a.id === selectedAddressId) : { ...address, id: 'checkout-address', isDefault: false, complete: true };

  useEffect(() => { if (allRef.current) allRef.current.indeterminate = selected.length > 0 && selected.length < cart.length; }, [selected.length, cart.length]);

  // ── address handlers (reference behaviour, backed by the API) ──
  function updateCheckoutAddress(value, key) {
    setAddress(value);
    const cleared = key === 'division' ? ['division', 'district', 'area', 'otherArea'] : key === 'district' ? ['district', 'area', 'otherArea'] : [key];
    setErrors((current) => { const next = { ...current }; for (const field of cleared) next[field] = undefined; return next; });
    setOrderError('');
  }
  function updateDraft(value, key) {
    setDraft(value);
    const cleared = key === 'division' ? ['division', 'district', 'area', 'otherArea'] : key === 'district' ? ['district', 'area', 'otherArea'] : [key];
    setDraftErrors((current) => { const next = { ...current }; for (const field of cleared) next[field] = undefined; return next; });
    setDraftFormError('');
  }
  function updateProduct(item, change) {
    if (change.selected !== undefined) setSelectedIds((prev) => { const s = new Set(prev); change.selected ? s.add(item.id) : s.delete(item.id); return s; });
    if (change.quantity !== undefined) updateCartItem(item.id, change.quantity);
    setOrderError('');
  }
  function removeProduct(item) { removeFromCart(item.id); setSelectedIds((prev) => { const s = new Set(prev); s.delete(item.id); return s; }); }
  function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) { setCouponError(true); setCouponMessage('Enter a promo code first.'); return; }
    if (!selected.length) { setCouponError(true); setCouponMessage('Select at least one product before applying a code.'); return; }
    couponPending.current = true; setCouponError(false); setCouponMessage('Checking code…'); setCouponInput(code); setAppliedCoupon(code);
  }
  function startAddAddress() { setDraft({ ...blankAddress, fullName: customer?.name || '', phone: customer?.phone || '' }); setDraftErrors({}); setDraftFormError(''); setDraftSave(true); setAddOpen(true); }
  function startEditAddress(item) { setBookOpen(false); setDraft(item.complete ? normalizeAddress(item) : legacyDraft(item, customer)); setDraftErrors({}); setDraftFormError(''); setEditId(item.id); setEditOpen(true); }

  async function saveDraft(editing) {
    if (draftBusy) return;
    const found = validateAddress(draft); setDraftErrors(found); setDraftFormError('');
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`address-${first}`)?.focus(); return; }
    if (!editing && !draftSave) { // use for this order only
      setSelectedAddressId(null); setOneTime(true); setSaveAddress(false); setAddress(normalizeAddress(draft)); setErrors({}); setOrderError(''); setAddOpen(false); return;
    }
    setDraftBusy(true);
    try {
      if (editing) {
        const current = addressBook.find((a) => a.id === editId);
        const list = await addressService.update(editId, toApi(draft, { isDefault: !!current?.isDefault }));
        applyList(list, selectedAddressId === editId || !selectedAddressId ? editId : selectedAddressId);
        setEditOpen(false); setEditId(null);
      } else {
        const { list, createdId } = await addressService.createAndSelect(toApi(draft, { isDefault: addressBook.length === 0 }));
        applyList(list, createdId);
        setErrors({}); setOrderError(''); setAddOpen(false);
      }
    } catch (err) {
      const data = err.response?.data;
      if (data?.errors) { const mapped = serverErrors(data.errors); setDraftErrors(mapped); document.getElementById(`address-${Object.keys(mapped)[0]}`)?.focus(); }
      setDraftFormError(data?.message || 'We could not save this address. Please try again.');
    } finally { setDraftBusy(false); }
  }
  async function setDefault(id) {
    try { const list = await addressService.setDefault(id); setAddressBook(list.map(fromApi)); } catch { toast.error('Could not change your default address.'); }
  }
  async function deleteAddress(id) {
    try {
      const list = await addressService.delete(id);
      const left = applyList(list, selectedAddressId === id ? null : selectedAddressId);
      setErrors({}); setDeleteId(null); setBookOpen(left.length > 0);
    } catch { toast.error('Could not delete this address. Please try again.'); setDeleteId(null); setBookOpen(true); }
  }
  function chooseAddress(id = selectionCandidate) {
    if (!id) return;
    const chosen = addressBook.find((item) => item.id === id);
    if (!chosen) return;
    if (!chosen.complete) { setSelectionOpen(false); startEditAddress(chosen); return; }
    setSelectedAddressId(chosen.id); setOneTime(false); setAddress(normalizeAddress(chosen)); setSelectionOpen(false); setErrors({}); setOrderError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (processingRef.current) return;
    if (!selectedAddressId) {
      const found = validateAddress(address); setErrors(found);
      const first = Object.keys(found)[0];
      if (first) { const el = document.getElementById(`checkout-${first}`); el?.focus(); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    }
    if (!shipping.available) { setOrderError('Delivery is not available for this address. Choose another covered area to continue.'); return; }
    if (!selected.length) { setOrderError('Select at least one product to continue.'); document.getElementById('order-items')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (selected.some((p) => p.quantity < 1 || p.quantity > 20 || !Number.isInteger(p.quantity)) || !(payment in paymentNames)) { setOrderError('Please check your quantities and payment method.'); return; }
    if (!quote?.ok) { setOrderError(blockingProblems[0]?.message || 'Please wait — calculating your total…'); return; }
    processingRef.current = true; setProcessing(true);
    try {
      const addressId = selectedAddressId;
      const shippingAddress = addressId ? undefined : toApi(address);
      const orderData = {
        items: selected.map((p) => ({ productId: p.productId, quantity: p.quantity })), // the server prices everything from the database
        addressId: addressId || undefined, shippingAddress,
        paymentMethod: payment === 'cod' ? 'cod' : 'online',
        couponCode: appliedCoupon || undefined,
        expectedTotal: quote.total,
      };
      if (hasGrocery) {
        const tod = new Date(); const tom = new Date(tod); tom.setDate(tod.getDate() + 1);
        orderData.grocery_delivery_date = selectedDeliveryDate === 'today' ? tod.toISOString().slice(0, 10) : tom.toISOString().slice(0, 10);
        orderData.grocery_delivery_slot_id = selectedSlotId ? Number(selectedSlotId) : null;
      }
      const res = await orderService.create(orderData);
      // a returning customer's one-time address that they ticked "save" for (the order is already placed, so never fail it)
      if (!addressId && hasAddressBook && saveAddress) await addressService.create(toApi(address)).catch(() => toast.error('Order placed, but we could not save the address to your Address Book.'));
      const snap = res.shippingAddress || {};
      setConfirmed({
        id: res.orderNumber, date: res.createdAt || new Date().toISOString(),
        address: { fullName: snap.name || address.fullName, phone: snap.phone || address.phone, street: snap.street || address.street, division: snap.division || address.division, district: snap.city || address.district, area: snap.area || address.area, otherArea: '' },
        products: selected.map((p) => ({ ...p })), payment,
        subtotal: Number(res.subtotal), shipping: Number(res.deliveryCharge ?? res.shipping), discount: Number(res.discount || 0), total: Number(res.total),
        estimate: estimateText(delivery?.estimatedDays),
        itemDiscount: quote.itemDiscount || 0,
        appliedDiscounts: (quote.items || []).flatMap((i) => i.discounts || []),
      });
      selected.forEach((p) => removeProduct(p));
      setAppliedCoupon(''); setCouponInput(''); setCouponMessage('');
      loadAddresses();
    } catch (error) {
      const d = error.response?.data;
      if (d?.quote) setQuote(d.quote);
     
      setOrderError(d?.code === 'QUOTE_CHANGED' ? 'Prices or the delivery charge changed. Please review the updated total and confirm again.' : (d?.message || error.message || 'We could not place your order. Please try again.'));
    } finally { processingRef.current = false; setProcessing(false); }
  }

  if (!allItems.length && !confirmed) {
    return (
      <div className="zc"><div className="page-shell">
        <div className="panel empty-cart" style={{ margin: '40px auto', maxWidth: 480 }}>
          <Package size={34} /><strong>Your cart is empty</strong><p>Add something you love, then come back to check out.</p>
          <Link to="/" className="checkout-button" style={{ display: 'inline-flex', width: 'auto', textDecoration: 'none', marginTop: 8 }}>Continue Shopping <ArrowRight /></Link>
        </div>
      </div></div>
    );
  }

  const today = new Date(); const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  const fmtDate = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const showPrice = !!address.district && shipping.available;
  const disabledConfirm = !ready || processing || quoteLoading || !shipping.available || (blockingProblems.length > 0 && selected.length > 0);

  return (
    <div className="zc" data-testid="checkout-root">
      <div ref={setPortalEl} />
      <main className="page-shell">
        <div className="page-heading">
          <div><h1>Checkout</h1><p className="subtitle">Review your order and enter your delivery details.</p></div>
          {hasAddressBook && <Button type="button" variant="control" className="account-address-link" onClick={() => setBookOpen(true)}><BookUser size={18} />My Address Book</Button>}
        </div>
        <form noValidate onSubmit={submit}>
          <div className="checkout-layout">
            <div className="main-column">
              <div data-testid="delivery-address-card">
                <Section icon={<MapPin />} title="Delivery Address" subtitle="Choose where your order should be delivered." extra={<span className="required-note">* Required fields</span>}>
                  {addrStatus === 'loading' && (
                    <div className="saved-address-card" aria-busy="true"><div className="saved-address-copy">
                      <div style={{ height: 16, width: 150, borderRadius: 6, background: 'var(--secondary)' }} />
                      <div style={{ height: 12, width: 110, borderRadius: 6, background: 'var(--muted)', marginTop: 10 }} />
                      <div style={{ height: 12, width: '70%', borderRadius: 6, background: 'var(--muted)', marginTop: 8 }} />
                    </div></div>
                  )}
                  {addrStatus === 'error' && (
                    <p className="notice" role="alert">We couldn’t load your saved addresses. <Button type="button" variant="control" className="text-action" onClick={() => { setAddrStatus('loading'); loadAddresses(); }}>Try again</Button></p>
                  )}
                  {addrStatus === 'ready' && hasAddressBook && (
                    <div className="checkout-address-choice">
                      {hasSelection && currentCard
                        ? <AddressCard testId="selected-address" address={{ ...currentCard, isDefault: !!defaultAddress && selectedAddressId === defaultAddress.id }} />
                        : <p className="notice" role="alert">Select a delivery address to continue. Older addresses need a division, district, area and street first.{' '}<Button type="button" variant="control" className="text-action" data-testid="complete-address" onClick={() => startEditAddress(addressBook.find((a) => a.isDefault) || addressBook[0])}>Complete address</Button></p>}
                      {oneTime && (
                        <div className="address-bottom"><label className="save-address"><input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />Save this address to your Address Book</label></div>
                      )}
                      <div className="address-card-controls">
                        {addressBook.length > 1 && <Button type="button" variant="control" className="text-action" data-testid="change-address" onClick={() => { setSelectionCandidate(selectedAddressId ?? defaultAddress?.id ?? addressBook[0]?.id ?? null); setSelectionOpen(true); }}>Change address</Button>}
                        <Button type="button" variant="control" className="text-action" data-testid="add-new-address" onClick={startAddAddress}><PlusCircle size={16} />Add new address</Button>
                        <Button type="button" variant="control" className="text-action" onClick={() => setBookOpen(true)}><BookUser size={16} />Manage address book</Button>
                      </div>
                    </div>
                  )}
                  {addrStatus === 'ready' && !hasAddressBook && (
                    <>
                      <AddressEditor value={address} onChange={updateCheckoutAddress} errors={errors} prefix="checkout" compact />
                    </>
                  )}
                </Section>
              </div>

              {hasGrocery && (
                <Section icon={<Salad />} title="Grocery Delivery Schedule" subtitle="Choose a delivery day and time slot for your fresh items.">
                  <div className="address-labels" style={{ marginBottom: 14 }}>
                    {['today', 'tomorrow'].map((day) => (
                      <Button type="button" variant="control" key={day} className={`label-choice ${selectedDeliveryDate === day ? 'selected' : ''}`} aria-pressed={selectedDeliveryDate === day} onClick={() => setSelectedDeliveryDate(day)}>
                        {day === 'today' ? `Today (${fmtDate(today)})` : `Tomorrow (${fmtDate(tomorrow)})`}
                      </Button>
                    ))}
                  </div>
                  <span className="mini-label"><Clock size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Select time slot</span>
                  <div className="address-labels" style={{ flexWrap: 'wrap' }}>
                    {grocerySlots.length ? grocerySlots.map((slot) => (
                      <Button type="button" variant="control" key={slot._id} className={`label-choice ${selectedSlotId === String(slot._id) ? 'selected' : ''}`} aria-pressed={selectedSlotId === String(slot._id)} onClick={() => setSelectedSlotId(String(slot._id))}>{slot.label}</Button>
                    )) : <span className="notice">Loading slots…</span>}
                  </div>
                </Section>
              )}

              <div id="order-items">
                <Section icon={<ShoppingBag />} title={<>Order Items <span className="count-pill">{count} items</span></>} subtitle="Check the products and quantities in your order.">
                  <div className="items-selection-toolbar">
                    <label className="select-all-label"><input ref={allRef} type="checkbox" checked={cart.length > 0 && selected.length === cart.length} disabled={!cart.length} onChange={(e) => setSelectedIds(e.target.checked ? new Set(allItems.map((i) => i._id)) : new Set())} />Select all items</label>
                    <span>{selected.length} of {cart.length} products selected</span>
                  </div>
                  <div className="items-list">
                    {cart.map((product) => (
                      <article className={`item-row ${product.selected ? '' : 'item-row-unselected'}`} key={product.id}>
                        <label className="item-select"><input type="checkbox" checked={product.selected} aria-label={`Select ${product.name}`} onChange={(e) => updateProduct(product, { selected: e.target.checked })} /></label>
                        <img className="product-image" src={product.image} alt={product.name} width={768} height={1024} loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                        <div className="item-details">
                          <h3>{product.name}</h3>
                          {(product.color || product.size) && <p>{product.color && <>Color: {product.color}</>}{product.color && product.size && <> <span>·</span> </>}{product.size && <>Size: {product.size}</>}</p>}
                          {(verified[product.productId]?.discounts || []).map((d) => <p key={d.id} style={{ color: '#15803d' }}>{discountLabel(d)}: −{money(d.amount)}</p>)}
                        </div>
                        <div className="item-controls">
                          <span className="unit-price">
                            {verified[product.productId]?.discountAmount > 0 && <s style={{ marginRight: 6, opacity: 0.55, fontWeight: 400 }}>{money(verified[product.productId].originalPrice)}</s>}
                            {money(product.price)} <small>/ item</small>
                          </span>
                          <div className="qty-control">
                            <Button type="button" variant="control" size="icon" disabled={product.quantity <= 1} aria-label={`Decrease quantity of ${product.name}`} onClick={() => updateProduct(product, { quantity: clampQuantity(product.quantity - 1) })}><Minus /></Button>
                            <span className="qty-value">{product.quantity}</span>
                            <Button type="button" variant="control" size="icon" disabled={product.quantity >= 20} aria-label={`Increase quantity of ${product.name}`} onClick={() => updateProduct(product, { quantity: clampQuantity(product.quantity + 1) })}><Plus /></Button>
                          </div>
                          <Button type="button" variant="control" className="remove-item" onClick={() => removeProduct(product)} aria-label={`Remove ${product.name}`}>Remove</Button>
                        </div>
                      </article>
                    ))}
                  </div>
                  {cart.length > 0 && !selected.length && <p className="notice">Select at least one product to continue.</p>}
                  <div className="items-footer">{selected.length} selected products in this order</div>
                  {shownError && <p className="form-error" role="alert">{shownError}</p>}
                </Section>
              </div>

              <div data-testid="shipping-card">
                <Section icon={<Truck />} title="Shipping Method">
                  <div className={`shipping-summary ${!shipping.available ? 'shipping-unavailable' : ''}`} aria-live="polite">
                    <span className="shipping-copy"><strong>Standard Delivery</strong><small>{shipping.estimate}</small></span>
                    <strong className="shipping-price" data-testid="shipping-fee">{quoteLoading && selected.length ? '…' : showPrice ? money(shipping.fee) : '—'}</strong>
                  </div>
                  {shipping.available && delivery?.groupName && <small style={{ display: 'block', marginTop: 10, fontSize: 13, color: 'var(--faint)' }}>Delivery Rate Group: {delivery.groupName}{delivery.weightKg ? ` · ${delivery.weightKg} kg` : ''}</small>}
                  {!shipping.available && address.district && !quoteLoading && delivery && <p className="delivery-error" role="alert">Delivery is not available for this address. Choose another address before confirming.</p>}
                </Section>
              </div>

              <Section icon={<CreditCard />} title="Payment Method" subtitle="Select how you would like to pay.">
                <div className="payment-options">
                  {enabledPayments.map((id) => [id, paymentNames[id]]).map(([id, name]) => (
                    <label key={id} className={`payment-option payment-${id} ${payment === id ? 'selected' : ''}`}>
                      <input type="radio" name="payment" value={id} checked={payment === id} onChange={() => { setPayment(id); }} />
                      <span className={`payment-emoji ${id}`}>{id === 'cod' ? <Banknote /> : id === 'online' ? <CreditCard /> : id === 'bkash' ? 'b' : 'N'}</span>
                      <span className="payment-copy"><strong>{name}</strong><small>{id === 'cod' ? 'Pay when your order arrives' : id === 'online' ? 'Debit or credit card' : 'Mobile financial service'}</small></span>
                      <span className="radio-mark" />
                    </label>
                  ))}
                </div>
                <div className="payment-hint" aria-live="polite">{paymentInstruction(payment)}</div>
              </Section>
            </div>

            <aside className="sidebar">
              <section className="panel">
                <div className="summary-head"><h2>Promo code</h2></div>
                <div className="coupon-block">
                  <div className="coupon-entry">
                    <input aria-label="Promo code" placeholder="Enter code" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); } }} />
                    <Button type="button" variant="control" onClick={applyCoupon}>Apply</Button>
                  </div>
                  <p className={couponError ? 'error' : coupon ? 'success' : ''} aria-live="polite">{couponMessage || (coupon ? 'Your promo code is applied.' : 'Have a discount code? Apply it here.')}</p>
                  {coupon && <Button type="button" variant="control" className="remove-coupon" onClick={() => { setAppliedCoupon(''); setCouponInput(''); setCouponMessage(''); }}>Remove code <X /></Button>}
                </div>
              </section>
              {(quote?.bundles || []).length > 0 && (
                <section className="panel">
                  <div className="summary-head"><h2>Bundle offers</h2></div>
                  <div className="coupon-block">{quote.bundles.map((offer, i) => <p key={offer.id ?? i} className="success">🎁 {offer.name}{offer.discount > 0 ? ` — you save ${money(offer.discount)}` : ''}</p>)}</div>
                </section>
              )}
              <section className="panel" data-testid="order-summary">
                <div className="summary-head"><div><h2>Order Summary</h2><p>{calc.count} items from your cart</p></div><span className="summary-icon"><ShoppingBag /></span></div>
                <div className="summary-lines" aria-live="polite">
                  {quote?.itemDiscount > 0 && <>
                    <div><span>Original price</span><strong data-testid="sum-original">{money(quote.originalSubtotal)}</strong></div>
                    <div><span>Product discounts</span><strong className="discount" data-testid="sum-item-discount">− {money(quote.itemDiscount)}</strong></div>
                  </>}
                  <div><span>Items Total <small>({calc.count} items)</small></span><strong data-testid="sum-subtotal">{money(calc.subtotal)}</strong></div>
                  <div><span>Delivery Charge</span><strong data-testid="sum-delivery">{quoteLoading && selected.length ? '…' : shipping.available && address.district ? money(calc.shipping) : '—'}</strong></div>
                  <div><span>Discount</span><strong className="discount">− {money(calc.discount)}</strong></div>
                  {quote?.itemDiscount > 0 && quote?.discount > 0 && <div><span>Total discount</span><strong className="discount">{money(totalSavings)}</strong></div>}
                  <div className="total-line"><span>Total</span><strong data-testid="sum-total">{money(calc.total)}</strong></div>
                </div>
                <Button variant="checkout" type="submit" disabled={disabledConfirm} className="place-order" data-testid="confirm-order">
                  <span>{processing ? 'Placing order…' : 'Confirm Order'}</span><strong>{money(calc.total)}</strong><ArrowRight />
                </Button>
                {quoteError && <p className="notice" role="alert">{quoteError} <Button type="button" variant="control" className="text-action" onClick={() => setQuoteNonce((n) => n + 1)}>Retry</Button></p>}
                {!shipping.available && !quoteError && <p className="summary-delivery-warning">{hasAddressBook && !hasSelection ? 'Select a delivery address to confirm the delivery fee.' : 'Select an address in a covered delivery zone to continue.'}</p>}
                <div className="trust-row"><ShieldCheck size={15} />Secure checkout</div>
                <p className="terms">By placing your order, you agree to our <Button variant="control" type="button" onClick={() => setInfo('terms')}>Terms of Service</Button> and <Button variant="control" type="button" onClick={() => setInfo('privacy')}>Privacy Policy</Button>.</p>
                <div className="summary-assurance">
                  <section className="help-card"><span className="help-icon"><CircleHelp /></span><div><strong>Need help with your order?</strong><p>Our customer support team is here to help.</p><Button type="button" variant="control" onClick={() => setInfo('support')}>Contact customer support</Button></div></section>
                  <div className="secure-footer"><ShieldCheck /><div><strong>Your information is protected</strong><small>Your details are sent securely to your account.</small></div></div>
                </div>
              </section>
            </aside>
          </div>
        </form>
      </main>

      <Modal container={portalEl} open={selectionOpen} onClose={() => setSelectionOpen(false)} title="Choose a delivery address" className="address-modal">
        <div className="address-modal-list">{addressBook.map((item) => <AddressCard key={item.id} address={item} radioName="checkout-address-selection" selected={selectionCandidate === item.id} onSelect={() => chooseAddress(item.id)} />)}</div>
        <div className="modal-actions"><Button type="button" variant="control" onClick={() => setSelectionOpen(false)}>Cancel</Button><Button type="button" variant="checkout" disabled={!selectionCandidate} onClick={() => chooseAddress()}>Confirm selection <Check /></Button></div>
      </Modal>
      <Modal container={portalEl} open={addOpen} onClose={() => setAddOpen(false)} title="Add a delivery address" className="address-modal">
        <AddressEditor value={draft} onChange={updateDraft} errors={draftErrors} prefix="address" />
        <div className="address-editor-footer"><label className="save-address"><input type="checkbox" checked={draftSave} onChange={(e) => setDraftSave(e.target.checked)} />Save this address to your Address Book</label></div>
        {draftFormError && <p className="form-error" role="alert">{draftFormError}</p>}
        <div className="modal-actions"><Button type="button" variant="control" onClick={() => setAddOpen(false)}>Cancel</Button><Button type="button" variant="checkout" disabled={draftBusy} onClick={() => saveDraft(false)}>{draftBusy ? 'Saving…' : draftSave ? 'Save address' : 'Use address'} <Check /></Button></div>
      </Modal>
      <Modal container={portalEl} open={editOpen} onClose={() => { setEditOpen(false); setEditId(null); }} title="Edit delivery address" className="address-modal">
        <AddressEditor value={draft} onChange={updateDraft} errors={draftErrors} prefix="address" />
        {draftFormError && <p className="form-error" role="alert">{draftFormError}</p>}
        <div className="modal-actions"><Button type="button" variant="control" onClick={() => { setEditOpen(false); setEditId(null); }}>Cancel</Button><Button type="button" variant="checkout" disabled={draftBusy} onClick={() => saveDraft(true)}>{draftBusy ? 'Saving…' : 'Save changes'} <Check /></Button></div>
      </Modal>
      <Modal container={portalEl} open={bookOpen} onClose={() => setBookOpen(false)} title={`My Address Book (${addressBook.length})`} className="address-modal">
        <div className="address-book-toolbar"><p>Saved addresses are kept in your SHOLOK account. Your default address is marked below.</p><Button type="button" variant="control" className="address-add-button" onClick={() => { setBookOpen(false); startAddAddress(); }}><PlusCircle />Add new address</Button></div>
        {addressBook.length ? (
          <div className="address-modal-list" data-testid="address-book">{addressBook.map((item) => (
            <AddressCard key={item.id} address={item} selected={selectedAddressId === item.id} actions={<>
              <Button type="button" variant="control" className="text-action" onClick={() => setDefault(item.id)} disabled={item.isDefault || !item.complete}><Star size={15} />{item.isDefault ? 'Default' : 'Set default'}</Button>
              <Button type="button" variant="control" className="text-action" onClick={() => startEditAddress(item)}><Pencil size={15} />Edit</Button>
              <Button type="button" variant="control" className="text-action destructive-action" onClick={() => { setBookOpen(false); setDeleteId(item.id); }}><Trash2 size={15} />Delete</Button>
            </>} />
          ))}</div>
        ) : (
          <div className="address-empty-state"><BookUser /><strong>No saved addresses yet</strong><p>Add an address to make future checkouts easier.</p><Button type="button" variant="checkout" onClick={() => { setBookOpen(false); startAddAddress(); }}>Add new address <PlusCircle /></Button></div>
        )}
      </Modal>
      <Modal container={portalEl} open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete this address?">
        <div className="delete-confirm-copy">
          <p>This removes the address from your Address Book. A previously confirmed order keeps its own delivery-address copy.</p>
          <div className="modal-actions"><Button type="button" variant="control" onClick={() => { setDeleteId(null); setBookOpen(true); }}>Cancel</Button><Button type="button" variant="checkout" className="delete-confirm-button" data-testid="confirm-delete-address" onClick={() => deleteId && deleteAddress(deleteId)}><Trash2 />Delete address</Button></div>
        </div>
      </Modal>
      <Modal container={portalEl} open={!!confirmed} onClose={() => { setConfirmed(null); }} onCloseButton={() => navigate('/account?tab=orders')} title="Order Confirmed!">
        {confirmed && <>
          <div className="success-check"><PackageCheck /></div>
          <h2>Thank you for your order.</h2>
          <div className="modal-copy confirmation-message"><p>Your order has been received successfully.</p></div>
          <div className="demo-order-number">ORDER NUMBER<strong>{confirmed.id}</strong><span>Order date · {new Date(confirmed.date).toLocaleDateString('en-BD', { year: 'numeric', month: 'long', day: 'numeric' })}</span></div>
          <div className="order-confirm-details">
            <h3>Customer & delivery</h3>
            <p><strong>{confirmed.address.fullName} · {confirmed.address.phone}</strong><br />{addressLines(confirmed.address)}</p>
            <div><span>Payment method</span><strong>{paymentNames[confirmed.payment]}</strong></div>
            <div><span>Estimated delivery</span><strong>{confirmed.estimate.replace('Estimated delivery: ', '')}</strong></div>
            <h3>Order items</h3>
            {confirmed.products.map((product) => <div className="confirmation-product" key={product.id}><span>{product.name}<small>Qty {product.quantity} · {money(product.price)} each</small></span><strong>{money(product.price * product.quantity)}</strong></div>)}
            <h3>Order summary</h3>
            {confirmed.itemDiscount > 0 && !confirmed.appliedDiscounts.length && <div><span>Product discounts</span><strong>− {money(confirmed.itemDiscount)}</strong></div>}
            {confirmed.appliedDiscounts.map((d, i) => <div key={`${d.id}-${i}`}><span>{discountLabel(d)} <small>(included in item prices)</small></span><strong>− {money(d.amount)}</strong></div>)}
            <div><span>Subtotal</span><strong>{money(confirmed.subtotal)}</strong></div>
            <div><span>Delivery charge</span><strong>{money(confirmed.shipping)}</strong></div>
            <div><span>Discount</span><strong>− {money(confirmed.discount)}</strong></div>
            <div className="confirmation-total"><span>Total amount</span><strong>{money(confirmed.total)}</strong></div>
          </div>
          <Button variant="checkout" onClick={() => { setConfirmed(null); }}>Continue Shopping <ArrowRight /></Button>
        </>}
      </Modal>
      <Modal container={portalEl} open={!!info} onClose={() => setInfo(null)} title={info === 'terms' ? 'Terms of Service' : info === 'privacy' ? 'Privacy Policy' : 'Order support'}>
        {info === 'terms'
          ? <p className="modal-copy">When you place an order you agree to pay the total shown at checkout, including the delivery charge calculated for your delivery area. Product prices, stock and delivery charges are confirmed by SHOLOK at the moment the order is placed.</p>
          : info === 'privacy'
            ? <p className="modal-copy">Your addresses, orders and preferences are stored in your SHOLOK account so you can reuse them at your next checkout. No payment credentials are collected on this page.</p>
            : <div className="modal-copy"><p>Keep your order number from the confirmation for reference. You can follow your orders under My Account → My Orders.</p><p>For checkout assistance, verify your delivery address, select at least one item and enter a valid Bangladesh mobile number.</p></div>}
      </Modal>
    </div>
  );
}
