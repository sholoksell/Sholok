import React from 'react';
import { Home, Building2 } from 'lucide-react';
import { Button } from './Button';
import { OTHER_AREA } from './model';
import { useLocations } from '@/lib/useLocations';

// Address form — markup, ids, labels and behaviour of the reference AddressEditor.
// `compact` is the inline first-time form on the checkout page (no landmark / notes / label).
export default function AddressEditor({ value, onChange, errors, prefix, compact = false }) {
  const lists = useLocations(value.division, value.district);
  function update(key, next) {
    onChange({ ...value, [key]: next, ...(key === 'division' ? { district: '', area: '', otherArea: '' } : key === 'district' ? { area: '', otherArea: '' } : {}) }, key);
  }
  function textField(key, label, placeholder, optional = false, textarea = false) {
    const id = `${prefix}-${key}`;
    return (
      <label className={`field ${optional ? 'full' : ''}`} htmlFor={id}>
        <span>{label} {optional ? <em>(Optional)</em> : <b>*</b>}</span>
        {textarea
          ? <textarea id={id} value={value[key]} rows={2} placeholder={placeholder} maxLength={300} aria-invalid={!!errors[key]} onChange={(e) => update(key, e.target.value)} />
          : <input id={id} value={value[key]} placeholder={placeholder} required={!optional}
              maxLength={key === 'fullName' ? 100 : key === 'phone' ? 20 : key === 'street' ? 250 : key === 'landmark' ? 150 : 100}
              inputMode={key === 'phone' ? 'tel' : undefined}
              autoComplete={key === 'fullName' ? 'name' : key === 'phone' ? 'tel' : key === 'street' ? 'street-address' : undefined}
              aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${id}-error` : undefined} onChange={(e) => update(key, e.target.value)} />}
        {' '}
        {key === 'phone' && !compact && !errors[key] && <small>Use a Bangladesh mobile number, such as 01712345678.</small>}
        {errors[key] && <small className="field-error" id={`${id}-error`} role="alert">{errors[key]}</small>}
      </label>
    );
  }
  function dropdown(key, label, values, placeholder, disabled = false) {
    const id = `${prefix}-${key}`;
    const loading = values === null;
    return (
      <label className="field" htmlFor={id}>
        <span>{label} <b>*</b></span>
        <select id={id} value={value[key]} required disabled={disabled || loading} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${id}-error` : undefined} onChange={(e) => update(key, e.target.value)}>
          <option value="">{loading && !disabled ? 'Loading…' : placeholder}</option>
          {(values || []).map((option) => <option key={option}>{option}</option>)}
        </select>
        {errors[key] && <small className="field-error" id={`${id}-error`} role="alert">{errors[key]}</small>}
      </label>
    );
  }
  const areaValues = lists.areas === null ? null : [...lists.areas, OTHER_AREA];
  return (
    <div className="address-editor">
      <div className="form-grid">
        {textField('fullName', 'Full name', 'Enter your full name')}{textField('phone', 'Mobile number', '01XXXXXXXXX')}
        {dropdown('division', 'Division', lists.divisions, 'Select division')}
        {dropdown('district', 'District', lists.districts, value.division ? 'Select district' : 'Select division first', !value.division)}
        {dropdown('area', 'Area / Thana / Upazila', value.district ? areaValues : [], value.district ? 'Select area / upazila' : 'Select district first', !value.district)}
        {value.area === OTHER_AREA && textField('otherArea', 'Locality', 'Enter your area or locality')}
        {textField('street', 'Full delivery address', 'House, road, block or apartment')}
        {!compact && <>{textField('landmark', 'Landmark', 'e.g. Near City Hospital', true)}{textField('notes', 'Delivery instructions', 'Any note for the delivery rider?', true, true)}</>}
      </div>
      {!compact && (
        <div className="address-bottom"><div>
          <span className="mini-label">Address label</span>
          <div className="address-labels">
            {['Home', 'Office'].map((label) => (
              <Button type="button" variant="control" key={label} className={`label-choice ${value.label === label ? 'selected' : ''}`} aria-pressed={value.label === label} onClick={() => update('label', label)}>
                {label === 'Home' ? <Home /> : <Building2 />}{label}
              </Button>
            ))}
          </div>
        </div></div>
      )}
    </div>
  );
}
