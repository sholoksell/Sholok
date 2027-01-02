import React, { useState } from 'react';
import { SlidersHorizontal, ChevronDown } from 'lucide-react';
import { EMPTY_FILTERS, activeFilterCount } from '@/lib/categoryFilters';

export default function CategoryFilters({ facets, filters, onChange, language }) {
  const [open, setOpen] = useState(false);
  const bn = language === 'bn';
  const active = activeFilterCount(filters);
  const set = (patch) => onChange({ ...filters, ...patch });
  const toggle = (label, value) => {
    const current = filters.selected[label] || [];
    set({ selected: { ...filters.selected, [label]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] } });
  };
  const field = 'w-full min-w-0 px-2 py-1.5 border border-border rounded-md bg-background text-sm';

  return (
    <div className="mb-4 rounded-xl border border-border bg-card" data-testid="category-filters">
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-[36px] items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {bn ? 'ফিল্টার' : 'Filters'}{active > 0 && <span className="rounded-full bg-primary px-1.5 text-xs font-bold text-white">{active}</span>}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {active > 0 && (
          <button type="button" onClick={() => onChange(EMPTY_FILTERS)} className="text-sm font-semibold text-sale hover:underline">
            {bn ? 'সব ফিল্টার মুছুন' : 'Clear all filters'}
          </button>
        )}
      </div>
      {open && (
        <div className="grid gap-4 border-t border-border p-3 sm:grid-cols-2 xl:grid-cols-3">
          <fieldset>
            <legend className="mb-1 text-xs font-bold uppercase text-muted-foreground">{bn ? 'মূল্য (৳)' : 'Price range (৳)'}</legend>
            <div className="flex items-center gap-1">
              <input type="number" min="0" aria-label="Minimum price" placeholder={`Min ${Math.floor(facets.minPrice)}`} value={filters.minPrice} onChange={(e) => set({ minPrice: e.target.value })} className={field} />
              <span className="text-muted-foreground">–</span>
              <input type="number" min="0" aria-label="Maximum price" placeholder={`Max ${Math.ceil(facets.maxPrice)}`} value={filters.maxPrice} onChange={(e) => set({ maxPrice: e.target.value })} className={field} />
            </div>
          </fieldset>
          {facets.facets.map(({ label, options }) => (
            <fieldset key={label}>
              <legend className="mb-1 text-xs font-bold uppercase text-muted-foreground">{label}</legend>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {options.map(({ value, count }) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={(filters.selected[label] || []).includes(value)} onChange={() => toggle(label, value)} />
                    <span className="min-w-0 flex-1 truncate">{value}</span>
                    <span className="text-xs text-muted-foreground">{count}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {facets.discounts.length > 0 && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase text-muted-foreground">{bn ? 'ছাড়' : 'Discount'}</span>
              <select value={filters.discount} onChange={(e) => set({ discount: e.target.value })} className={field}>
                <option value="">{bn ? 'যেকোনো' : 'Any'}</option>
                {facets.discounts.map((d) => <option key={d} value={d}>{d}% or more</option>)}
              </select>
            </label>
          )}
          {facets.ratings.length > 0 && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase text-muted-foreground">{bn ? 'রেটিং' : 'Rating'}</span>
              <select value={filters.rating} onChange={(e) => set({ rating: e.target.value })} className={field}>
                <option value="">{bn ? 'যেকোনো' : 'Any'}</option>
                {facets.ratings.map((r) => <option key={r} value={r}>{r}★ & up</option>)}
              </select>
            </label>
          )}
          {facets.availability && (
            <label className="flex items-center gap-2 self-end text-sm">
              <input type="checkbox" checked={filters.inStock} onChange={(e) => set({ inStock: e.target.checked })} />
              {bn ? 'শুধু স্টকে আছে' : 'In stock only'}
            </label>
          )}
        </div>
      )}
    </div>
  );
}
