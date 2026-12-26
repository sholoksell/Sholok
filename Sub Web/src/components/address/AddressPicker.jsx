import React, { useState } from 'react';
import { Star, Pencil, Check, PlusCircle, AlertCircle } from 'lucide-react';
import AddressModal from './AddressModal';
import { addressLine } from '@/lib/addressUtils';

const C = { primary: '#6d28d9', primaryBg: '#f3e8ff', border: '#e5e7eb', muted: '#6b7280' };

/** "Choose a delivery address" — radio list of the customer's saved addresses. */
export default function AddressPicker({ addresses, selectedId, onConfirm, onClose, onAdd, onEdit }) {
  const [pick, setPick] = useState(selectedId);
  const picked = addresses.find((a) => a._id === pick);
  return (
    <AddressModal title="Choose a delivery address" onClose={onClose}>
      <div className="space-y-3" role="radiogroup" aria-label="Saved addresses">
        {addresses.map((a) => {
          const on = pick === a._id;
          return (
            <div key={a._id} className="rounded-xl border-2 p-3 transition-colors"
              style={{ borderColor: on ? C.primary : C.border, background: on ? C.primaryBg : 'white' }}>
              <div className="flex items-start gap-3">
                <input type="radio" name="addr" checked={on} onChange={() => setPick(a._id)} disabled={!a.complete}
                  className="mt-1 w-4 h-4 accent-purple-700" aria-label={`${a.name}, ${a.label}`} />
                <button type="button" className="flex-1 text-left min-w-0" onClick={() => a.complete && setPick(a._id)} disabled={!a.complete}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-sm text-gray-900">{a.name || 'Unnamed'}</span>
                    {a.isDefault && <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700"><Star className="w-3 h-3" fill="currentColor" />Default</span>}
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border text-gray-600">{a.label}</span>
                  </div>
                  <p className="text-sm text-gray-800 mt-1">{a.phone}</p>
                  <p className="text-sm text-gray-600 break-words">{addressLine(a)}</p>
                  {a.landmark && <p className="text-xs text-gray-500">Landmark: {a.landmark}</p>}
                  {a.deliveryInstructions && <p className="text-xs text-gray-500">Delivery note: {a.deliveryInstructions}</p>}
                </button>
                <button type="button" onClick={() => onEdit(a)} className="p-1.5 rounded-lg hover:bg-white text-gray-500" aria-label={`Edit ${a.label} address`}><Pencil className="w-4 h-4" /></button>
              </div>
              {!a.complete && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1.5">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> This older address is missing division, district or area. Edit it to use it for delivery.
                </p>
              )}
            </div>
          );
        })}
      </div>
      <button type="button" onClick={onAdd} className="mt-3 w-full flex items-center justify-center gap-2 border-2 border-dashed rounded-xl py-2.5 text-sm font-semibold hover:bg-purple-50" style={{ borderColor: '#ddd6fe', color: C.primary }}>
        <PlusCircle className="w-4 h-4" /> Add a new address
      </button>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-medium hover:bg-gray-50" style={{ borderColor: C.border }}>Cancel</button>
        <button type="button" disabled={!picked || !picked.complete} onClick={() => onConfirm(picked)}
          className="px-5 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-1.5 disabled:opacity-50" style={{ background: C.primary }}>
          Confirm selection <Check className="w-4 h-4" />
        </button>
      </div>
    </AddressModal>
  );
}
