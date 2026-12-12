import React, { useState, useEffect, useRef } from "react";
import { ShoppingBag, AlertCircle, Loader2, LayoutGrid, ArrowRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const SHOPPING_BASE = "https://shopping.sholok.com";

interface Product {
  id: number;
  name: string;
  nameBn: string;
  slug: string;
  thumbnail: string;
  regular_price: number;
  sale_price: number | null;
  stock: number;
  category_name: string;
  category_name_bn: string;
  category_slug: string;
}

interface Category {
  id: number;
  name: string;
  nameBn: string;
  slug: string;
}

// ── Keyword highlight helpers ─────────────────────────────────────────────────

function buildHighlightRanges(text: string, query: string): [number, number][] {
  if (!query.trim() || !text) return [];
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  const lowerText = text.toLowerCase();
  const ranges: [number, number][] = [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    let pos = 0;
    while (pos < lowerText.length) {
      const idx = lowerText.indexOf(lower, pos);
      if (idx === -1) break;
      ranges.push([idx, idx + lower.length]);
      pos = idx + 1;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    if (!merged.length || r[0] >= merged[merged.length - 1][1]) {
      merged.push([r[0], r[1]]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]);
    }
  }
  return merged;
}

interface HighlightProps { text: string; query: string; }

const HighlightText = ({ text, query }: HighlightProps) => {
  const ranges = buildHighlightRanges(text, query);
  if (!ranges.length) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (cursor < start) parts.push(<span key={`t${cursor}`}>{text.slice(cursor, start)}</span>);
    parts.push(
      <span key={`h${start}`} style={{ background: "#dc2626", color: "#fff", borderRadius: "3px", padding: "0 2px", margin: "0 1px" }}>
        {text.slice(start, end)}
      </span>
    );
    cursor = end;
  }
  if (cursor < text.length) parts.push(<span key={`t${cursor}`}>{text.slice(cursor)}</span>);
  return <>{parts}</>;
};

// ─────────────────────────────────────────────────────────────────────────────

function getThumbUrl(thumbnail: string): string {
  if (!thumbnail) return "";
  if (thumbnail.startsWith("http")) return thumbnail;
  if (thumbnail.startsWith("/uploads")) return `${SHOPPING_BASE}${thumbnail}`;
  return `${SHOPPING_BASE}/uploads/${thumbnail.replace(/^\//, "")}`;
}

const SkeletonCard = () => (
  <div className="rounded-xl border border-border bg-card overflow-hidden animate-pulse">
    <div className="aspect-square bg-secondary" />
    <div className="p-3 space-y-2">
      <div className="h-3 bg-secondary rounded w-2/3" />
      <div className="h-4 bg-secondary rounded w-full" />
      <div className="h-4 bg-secondary rounded w-4/5" />
      <div className="h-5 bg-secondary rounded w-1/3 mt-1" />
    </div>
  </div>
);

interface HomepageSearchProps { query: string; }

const HomepageSearch = ({ query }: HomepageSearchProps) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [debouncedQ, setDebouncedQ] = useState(query);
  const { language } = useLanguage();
  const isBn = language === "BN";
  const abortRef = useRef<AbortController | null>(null);

  // 300ms debounce
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!debouncedQ.trim()) return;
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();
    setLoading(true);
    setError(false);

    fetch(`/api/search?q=${encodeURIComponent(debouncedQ.trim())}&limit=24&page=1`, {
      signal: abortRef.current.signal,
    })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((data: { products?: Product[]; total?: number; categories?: Category[] }) => {
        setProducts(data.products ?? []);
        setCategories(data.categories ?? []);
        setTotal(data.total ?? 0);
        setLoading(false);
      })
      .catch(e => {
        if (e.name !== "AbortError") { setError(true); setLoading(false); }
      });
  }, [debouncedQ]);

  const BRAND = "#5D0096";

  return (
    <section className="py-4 pb-10">

      {/* ── Header bar ── */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5" style={{ color: BRAND }} />
          <span className="font-bold text-base" style={{ color: BRAND }}>
            {isBn ? "পণ্য সার্চ ফলাফল" : "Product Search"}
          </span>
          {!loading && total > 0 && (
            <span className="text-sm text-muted-foreground">
              — {isBn ? `${total.toLocaleString()} টি পণ্য` : `${total.toLocaleString()} product${total !== 1 ? "s" : ""}`}
            </span>
          )}
        </div>
        <a
          href={`/search?q=${encodeURIComponent(query.trim())}&type=products`}
          className="flex items-center gap-1 text-xs font-medium hover:underline"
          style={{ color: BRAND }}
        >
          {isBn ? "সব ফলাফল দেখুন" : "See all results"} <ArrowRight className="w-3 h-3" />
        </a>
      </div>

      {/* ── Category chips ── */}
      {!loading && categories.length > 0 && (
        <div className="flex gap-2 flex-wrap mb-5">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <LayoutGrid className="w-3.5 h-3.5" />
            {isBn ? "বিভাগ:" : "Categories:"}
          </span>
          {categories.slice(0, 7).map(c => (
            <a
              key={c.id}
              href={`https://shopping.sholok.com/category/${c.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1 rounded-full text-xs font-medium bg-secondary hover:bg-primary hover:text-primary-foreground transition-colors border border-border/60"
            >
              {isBn ? (c.nameBn || c.name) : c.name}
            </a>
          ))}
        </div>
      )}

      {/* ── Loading skeletons ── */}
      {loading && (
        <div>
          <div className="flex items-center gap-2 mb-5 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-primary flex-shrink-0" />
            <span>{isBn ? `"${query}" খোঁজা হচ্ছে…` : `Searching for "${query}"…`}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        </div>
      )}

      {/* ── Error ── */}
      {!loading && error && (
        <div className="text-center py-16">
          <AlertCircle className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-muted-foreground text-sm">
            {isBn ? "সার্চ করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।" : "Search failed. Please try again."}
          </p>
        </div>
      )}

      {/* ── No results ── */}
      {!loading && !error && products.length === 0 && debouncedQ.trim() && (
        <div className="text-center py-16">
          <ShoppingBag className="w-12 h-12 mx-auto mb-4 opacity-20" />
          <h3 className="text-base font-semibold mb-1">
            {isBn ? `"${query}" এর কোনো পণ্য পাওয়া যায়নি` : `No products found for "${query}"`}
          </h3>
          <p className="text-sm text-muted-foreground">
            {isBn ? "ভিন্ন কীওয়ার্ড দিয়ে চেষ্টা করুন" : "Try different keywords"}
          </p>
        </div>
      )}

      {/* ── Product grid ── */}
      {!loading && !error && products.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {products.map(p => {
            const name = isBn ? (p.nameBn || p.name) : p.name;
            const catName = isBn ? (p.category_name_bn || p.category_name) : p.category_name;
            const img = getThumbUrl(p.thumbnail);
            const price = p.sale_price ?? p.regular_price;
            const originalPrice = p.sale_price ? p.regular_price : null;
            const disc = originalPrice ? Math.round((1 - price / originalPrice) * 100) : 0;
            return (
              <a
                key={p.id}
                href={`${SHOPPING_BASE}/product/${p.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-xl border border-border bg-card overflow-hidden hover:border-primary/40 hover:shadow-lg transition-all duration-200 flex flex-col"
              >
                {/* Square image */}
                <div className="relative bg-secondary overflow-hidden aspect-square">
                  {img
                    ? <img src={img} alt={name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" />
                    : <div className="w-full h-full flex items-center justify-center"><ShoppingBag className="w-8 h-8 opacity-20" /></div>}
                  {disc > 0 && (
                    <span className="absolute top-2 left-2 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                      -{disc}%
                    </span>
                  )}
                  {p.stock === 0 && (
                    <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
                      <span className="text-xs font-semibold text-muted-foreground bg-background/80 px-2 py-1 rounded">
                        {isBn ? "স্টক নেই" : "Out of Stock"}
                      </span>
                    </div>
                  )}
                </div>
                {/* Info */}
                <div className="p-3 flex flex-col flex-1">
                  {catName && <p className="text-[10px] text-muted-foreground mb-0.5 truncate"><HighlightText text={catName} query={debouncedQ} /></p>}
                  <p className="text-sm font-medium line-clamp-2 leading-snug mb-auto"><HighlightText text={name} query={debouncedQ} /></p>
                  <div className="flex items-center gap-2 flex-wrap mt-2">
                    <span className="text-primary font-bold text-sm">৳{price.toLocaleString()}</span>
                    {originalPrice && (
                      <span className="line-through text-muted-foreground text-xs">৳{originalPrice.toLocaleString()}</span>
                    )}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}

      {/* ── View all results link ── */}
      {!loading && !error && products.length > 0 && (
        <div className="mt-8 text-center">
          <a
            href={`/search?q=${encodeURIComponent(query.trim())}&type=products`}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: BRAND }}
          >
            {isBn ? `সব ${total.toLocaleString()} টি পণ্য দেখুন` : `View all ${total.toLocaleString()} products`}
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      )}
    </section>
  );
};

export default HomepageSearch;
