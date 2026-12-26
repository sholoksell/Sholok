import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Home, Briefcase, Loader2, Check } from 'lucide-react';
import { getDivisions, getDistricts, getAreas, OTHER_AREA } from '@/lib/locations';
import { validateAddress, toFormValues, toPayload } from '@/lib/addressUtils';

const C = { primary: '#6d28d9', primaryBg: '#f5f3ff', border: '#e5e7eb', inputBrd: '#d1d5db', label: '#374151', muted: '#6b7280' };
const inputCls = 'w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6d28d9] focus:border-transparent transition-colors bg-white';

const Field = ({ id, label, required, optional, error, hint, children }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-medium mb-1.5" style={{ color: C.label }}>
      {label}{required && <span className="text-red-500"> *</span>}{optional && <span className="font-normal text-gray-400"> (Optional)</span>}
    </label>
    {children}
    {hint && !error && <p className="text-xs mt-1" style={{ color: C.muted }}>{hint}</p>}
    {error && <p className="text-xs mt-1 text-red-500" role="alert">{error}</p>}
  </div>
);

const Select = ({ id, value, onChange, options, placeholder, disabled, error }) => (
  <div className="relative">
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
      className={`${inputCls} appearance-none pr-8 ${!value ? 'text-gray-400' : ''} ${disabled ? 'bg-gray-50 opacity-60 cursor-not-allowed' : ''}`}
      style={{ borderColor: error ? '#f87171' : C.inputBrd }}>
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
    <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: C.muted }} />
  </div>
);

/**
 * Address form used by Checkout ("Add / Edit address") and Account ("Address Book").
 * `onSubmit(payload)` must return a promise; a rejected promise whose `response.data.errors` holds
 * field errors (server validation) is shown inline and the typed values are kept.
 */
export default function AddressForm({ initial, onSubmit, onCancel, submitLabel = 'Save address', note, showDefaultToggle = true }) {
  const [v, setV] = useState(() => toFormValues(initial));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [divisions, setDivisions] = useState(null);
  const [districts, setDistricts] = useState([]);
  const [areas, setAreas] = useState([]);
  const [loadingGeo, setLoadingGeo] = useState({ d: false, a: false });
  const firstRef = useRef(null);
  const submitting = useRef(false);

  useEffect(() => { firstRef.current?.focus(); }, []);
  useEffect(() => { let on = true; getDivisions().then((d) => { if (on) setDivisions(d || []); }); return () => { on = false; }; }, []);
  useEffect(() => {
    let on = true;
    if (!v.division) { setDistricts([]); return undefined; }
    setLoadingGeo((s) => ({ ...s, d: true }));
    getDistricts(v.division).then((d) => { if (on) { setDistricts(d || []); setLoadingGeo((s) => ({ ...s, d: false })); } });
    return () => { on = false; };
  }, [v.division]);
  useEffect(() => {
    let on = true;
    if (!v.district) { setAreas([]); return undefined; }
    setLoadingGeo((s) => ({ ...s, a: true }));
    getAreas(v.district).then((a) => { if (on) { setAreas(a || []); setLoadingGeo((s) => ({ ...s, a: false })); } });
    return () => { on = false; };
  }, [v.district]);

  const set = (patch) => { setV((p) => ({ ...p, ...patch })); setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); return n; }); };

  const submit = async (e) => {
    e.preventDefault();
    if (submitting.current) return;            // prevent duplicate submissions
    const errs = validateAddress(v);
    setErrors(errs); setFormError('');
    if (Object.keys(errs).length) { document.getElementById('addr-' + Object.keys(errs)[0])?.focus(); return; }
    submitting.current = true; setSaving(true);
    try {
      await onSubmit(toPayload(v));
    } catch (err) {
      const data = err?.response?.data;
      if (data?.errors) setErrors(data.errors);
      setFormError(data?.message || err?.message || 'Could not save the address. Please try again.');
    } finally {
      submitting.current = false; setSaving(false);
    }
  };

  const areaOptions = [...areas, OTHER_AREA];

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field id="addr-name" label="Full name" required error={errors.name}>
          <input id="addr-name" ref={firstRef} className={inputCls} style={{ borderColor: errors.name ? '#f87171' : C.inputBrd }} value={v.name} maxLength={100}
            onChange={(e) => set({ name: e.target.value })} placeholder="Enter your full name" autoComplete="name" />
        </Field>
        <Field id="addr-phone" label="Mobile number" required error={errors.phone} hint="Use a Bangladesh mobile number, such as 01712345678.">
          <input id="addr-phone" type="tel" inputMode="tel" className={inputCls} style={{ borderColor: errors.phone ? '#f87171' : C.inputBrd }} value={v.phone}
            onChange={(e) => set({ phone: e.target.value })} placeholder="01XXXXXXXXX" autoComplete="tel" />
        </Field>
        <Field id="addr-division" label="Division" required error={errors.division}>
          <Select id="addr-division" value={v.division} error={errors.division} options={divisions || []} disabled={divisions === null}
            placeholder={divisions === null ? 'Loading…' : 'Select division'} onChange={(d) => set({ division: d, district: '', area: '', otherArea: '' })} />
        </Field>
        <Field id="addr-district" label="District" required error={errors.district}>
          <Select id="addr-district" value={v.district} error={errors.district} options={districts} disabled={!v.division || loadingGeo.d}
            placeholder={!v.division ? 'Select division first' : loadingGeo.d ? 'Loading…' : 'Select district'} onChange={(d) => set({ district: d, area: '', otherArea: '' })} />
        </Field>
        <Field id="addr-area" label="Area / Thana / Upazila" required error={errors.area}>
          <Select id="addr-area" value={v.area} error={errors.area} options={areaOptions} disabled={!v.district || loadingGeo.a}
            placeholder={!v.district ? 'Select district first' : loadingGeo.a ? 'Loading…' : 'Select area'} onChange={(a) => set({ area: a, otherArea: a === OTHER_AREA ? v.otherArea : '' })} />
        </Field>
        <Field id="addr-street" label="House / road / block / apartment" required error={errors.street}>
          <input id="addr-street" className={inputCls} style={{ borderColor: errors.street ? '#f87171' : C.inputBrd }} value={v.street} maxLength={250}
            onChange={(e) => set({ street: e.target.value })} placeholder="House, road, block or apartment" autoComplete="address-line1" />
        </Field>
        {v.area === OTHER_AREA && (
          <div className="sm:col-span-2">
            <Field id="addr-otherArea" label="Your locality" required error={errors.otherArea} hint="Your area is not listed — tell us where to deliver.">
              <input id="addr-otherArea" className={inputCls} style={{ borderColor: errors.otherArea ? '#f87171' : C.inputBrd }} value={v.otherArea} maxLength={150}
                onChange={(e) => set({ otherArea: e.target.value })} placeholder="Village / locality name" />
            </Field>
          </div>
        )}
        <div className="sm:col-span-2">
          <Field id="addr-landmark" label="Landmark" optional error={errors.landmark}>
            <input id="addr-landmark" className={inputCls} style={{ borderColor: C.inputBrd }} value={v.landmark} maxLength={150}
              onChange={(e) => set({ landmark: e.target.value })} placeholder="e.g. Near City Hospital" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field id="addr-deliveryInstructions" label="Delivery instructions" optional error={errors.deliveryInstructions}>
            <textarea id="addr-deliveryInstructions" rows={3} className={`${inputCls} resize-none`} style={{ borderColor: C.inputBrd }} value={v.deliveryInstructions} maxLength={300}
              onChange={(e) => set({ deliveryInstructions: e.target.value })} placeholder="Any note for the delivery rider?" />
          </Field>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium mb-2" style={{ color: C.label }}>Address label</p>
        <div className="flex gap-2" role="radiogroup" aria-label="Address label">
          {[{ k: 'Home', I: Home }, { k: 'Office', I: Briefcase }].map(({ k, I }) => (
            <button key={k} type="button" role="radio" aria-checked={v.label === k} onClick={() => set({ label: k })}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-full border text-sm font-medium transition-colors"
              style={{ borderColor: v.label === k ? C.primary : C.inputBrd, color: v.label === k ? C.primary : C.muted, background: v.label === k ? C.primaryBg : 'white' }}>
              <I className="w-3.5 h-3.5" /> {k}
            </button>
          ))}
        </div>
      </div>

      {showDefaultToggle && (
        <label className="flex items-center gap-2 cursor-pointer select-none rounded-lg px-3 py-2.5" style={{ background: C.primaryBg }}>
          <input type="checkbox" checked={v.isDefault} onChange={(e) => set({ isDefault: e.target.checked })} className="w-4 h-4 rounded accent-purple-700" />
          <span className="text-sm" style={{ color: C.label }}>Set as my default address</span>
        </label>
      )}
      {note && <p className="text-xs" style={{ color: C.muted }}>{note}</p>}
      {formError && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">{formError}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} disabled={saving} className="px-4 py-2 rounded-lg border text-sm font-medium hover:bg-gray-50 disabled:opacity-50" style={{ borderColor: C.border, color: C.label }}>Cancel</button>
        <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-1.5 disabled:opacity-60" style={{ background: C.primary }}>
          {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</> : <>{submitLabel} <Check className="w-4 h-4" /></>}
        </button>
      </div>
    </form>
  );
}
