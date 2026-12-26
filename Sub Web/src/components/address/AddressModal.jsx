import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/** Accessible modal: Esc / backdrop click closes, page scroll is locked while open. */
export default function AddressModal({ title, onClose, children, width = 'max-w-xl', closeOnBackdrop = true }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/50"
      onMouseDown={(e) => { if (closeOnBackdrop && e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={`bg-white w-full ${width} max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl relative`}>
        <div className="sticky top-0 bg-white z-10 px-5 pt-4 pb-3 flex items-center justify-center border-b border-gray-100">
          <h2 className="text-lg font-bold text-center" style={{ color: '#5b21b6' }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 p-1.5 rounded-full hover:bg-gray-100 text-gray-500"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
