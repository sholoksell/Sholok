import { useState, useEffect } from "react";
import {
  ChevronLeft, ChevronRight, Heart, ShoppingBag, ArrowUpRight,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

// ── Types ────────────────────────────────────────────────────────────────────

interface Product {
  _id: number;
  name: string;
  nameBn?: string | null;
  slug: string;
  price: string;
  regularPrice: string;
  salePrice?: string | null;
  thumbnail: string;
  images?: string[];
  featured: boolean;
  isNew: boolean;
  onSale: boolean;
  categoryId?: { _id: string; name: string; slug?: string } | null;
  categorySlug?: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const SHOPPING_API = "https://sholok.com/api/products/public";
const IMAGE_BASE = "https://shopping.sholok.com";
const SHOP_HOME = "https://shopping.sholok.com";
const PAGE_SIZE = 4;

const TABS = [
  "Category Picks",
  "Trending Now",
  "Shopping",
  "Benefits",
  "Shopping Live",
] as const;
type Tab = (typeof TABS)[number];

const FIXED_CATEGORIES = ["All", "Women's Clothing", "Men's Clothing", "Beauty & Makeup", "Fashion & Lifestyle"] as const;
const CATEGORY_BN: Record<string, string> = {
  "All": "সব",
  "Women's Clothing": "মহিলা পোশাক",
  "Men's Clothing": "পুরুষ পোশাক",
  "Beauty & Makeup": "বিউটি ও মেকআপ",
  "Fashion & Lifestyle": "ফ্যাশন ও লাইফস্টাইল",
};

const SORT_OPTIONS: { value: string; en: string; bn: string }[] = [
  { value: "recommended", en: "Recommended",        bn: "সুপারিশকৃত" },
  { value: "price_asc",   en: "Price: Low to High", bn: "দাম: কম থেকে বেশি" },
  { value: "price_desc",  en: "Price: High to Low", bn: "দাম: বেশি থেকে কম" },
  { value: "newest",      en: "Newest",              bn: "নতুন" },
];

const TAB_BN: Record<Tab, string> = {
  "Category Picks": "ক্যাটাগরি পিকস",
  "Trending Now":   "ট্রেন্ডিং",
  "Shopping":       "শপিং",
  "Benefits":       "বেনিফিটস",
  "Shopping Live":  "শপিং লাইভ",
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function imageUrl(thumbnail: string): string {
  if (!thumbnail) return "";
  if (thumbnail.startsWith("http://") || thumbnail.startsWith("https://")) return thumbnail;
  return `${IMAGE_BASE}${thumbnail.startsWith("/") ? "" : "/"}${thumbnail}`;
}

function getPrice(p: Product): number {
  return parseFloat(p.salePrice || p.price || p.regularPrice || "0");
}

function getOriginalPrice(p: Product): number | null {
  const sale = parseFloat(p.salePrice || "");
  const reg  = parseFloat(p.regularPrice || "");
  if (sale && reg && reg > sale) return reg;
  return null;
}

function getDiscount(p: Product): number | null {
  const sale = parseFloat(p.salePrice || "");
  const reg  = parseFloat(p.regularPrice || "");
  if (!sale || !reg || reg <= sale) return null;
  return Math.round(((reg - sale) / reg) * 100);
}

// ── Skeleton ─────────────────────────────────────────────────────────────────

function ProductSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-square bg-secondary rounded-lg mb-2.5" />
      <div className="h-3 bg-secondary rounded mb-1.5 w-4/5" />
      <div className="h-3 bg-secondary rounded w-2/5" />
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

const ShoppingSection = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";

  // Product data
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // UI state
  const [activeTab, setActiveTab] = useState<Tab>("Category Picks");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sort, setSort] = useState("recommended");
  const [page, setPage] = useState(0); // 0-indexed

  // Wishlist (localStorage)
  const [wishlist, setWishlist] = useState<Set<number>>(() => {
    try {
      const raw = localStorage.getItem("sholok-wishlist");
      return new Set<number>(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set<number>();
    }
  });

  const toggleWishlist = (id: number) => {
    setWishlist((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem("sholok-wishlist", JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };

  // ── Fetch ────────────────────────────────────────────────────────────────

  useEffect(() => {
    setLoading(true);
    setError(false);
    const ctrl = new AbortController();
    fetch(`${SHOPPING_API}?limit=100`, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error("API error");
        return r.json();
      })
      .then((data) => {
        const list: Product[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.products)
          ? data.products
          : [];
        setAllProducts(list);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(true);
      })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, []);

  // ── Filter + sort ────────────────────────────────────────────────────────

  const getFiltered = (): Product[] => {
    if (activeTab === "Shopping Live" || activeTab === "Benefits") return [];

    let list = [...allProducts];

    if (activeTab === "Category Picks") {
      list = list.filter((p) => p.featured);
    } else if (activeTab === "Trending Now") {
      // Most recently added = default API order (by _id desc)
      list = list.slice(0, 20);
    }

    if (activeCategory !== "All") {
      const cat = activeCategory.toLowerCase();
      list = list.filter((p) => {
        const name = (p.categoryId?.name || "").toLowerCase();
        if (cat === "women's clothing") return name.includes("women");
        if (cat === "men's clothing") return name.includes("men") && !name.includes("women");
        if (cat === "beauty & makeup") return name.includes("beauty") || name.includes("makeup");
        if (cat === "fashion & lifestyle") return name.includes("fashion") || name.includes("lifestyle");
        return name === cat;
      });
    }

    if (sort === "price_asc") list.sort((a, b) => getPrice(a) - getPrice(b));
    else if (sort === "price_desc") list.sort((a, b) => getPrice(b) - getPrice(a));
    // newest → keep API order (default _id desc)

    return list;
  };

  const filtered = getFiltered();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const shown = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const goTab = (tab: Tab) => { setActiveTab(tab); setPage(0); };
  const goCat = (cat: string) => { setActiveCategory(cat); setPage(0); };
  const goSort = (s: string) => { setSort(s); setPage(0); };

  // ── Special tab states ───────────────────────────────────────────────────

  const isSpecialTab = activeTab === "Benefits" || activeTab === "Shopping Live";
  const benefitsMsg = isBn
    ? "এই মুহূর্তে কোনো বিশেষ অফার নেই। শীঘ্রই আসছে!"
    : "No special benefits available right now. Check back soon!";
  const liveMsg = isBn
    ? "শপিং লাইভ শীঘ্রই আসছে। পরবর্তী শোকেস এখানে ঘোষণা করা হবে।"
    : "Shopping Live is coming soon. Next showcase will be announced here.";

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="w-full py-6 border-b border-border">
      {/* ── Tab row ──────────────────────────────────────────────────────── */}
      <div className="flex border-b border-border overflow-x-auto scrollbar-none -mx-0">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => goTab(tab)}
            className={[
              "px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px",
              activeTab === tab
                ? "text-red-500 border-red-500"
                : "text-foreground/70 border-transparent hover:text-foreground",
            ].join(" ")}
          >
            {isBn ? TAB_BN[tab] : tab}
          </button>
        ))}
      </div>

      {/* ── Filter + sort row ────────────────────────────────────────────── */}
      {!isSpecialTab && (
        <div className="flex items-center gap-2 py-3 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            {FIXED_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => goCat(cat)}
                className={[
                  "px-3 py-1 text-xs font-medium rounded border whitespace-nowrap transition-colors shrink-0",
                  activeCategory === cat
                    ? "bg-secondary border-border text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/40",
                ].join(" ")}
              >
                {isBn ? (CATEGORY_BN[cat] || cat) : cat}
              </button>
            ))}
          </div>
          <select
            value={sort}
            onChange={(e) => goSort(e.target.value)}
            className="shrink-0 text-xs border border-border rounded px-2 py-1.5 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary/30"
            aria-label={isBn ? "পণ্য সাজান" : "Sort products"}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {isBn ? o.bn : o.en}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* ── Special tab content ───────────────────────────────────────────── */}
      {activeTab === "Benefits" && (
        <div className="text-center py-14">
          <p className="text-sm text-muted-foreground">{benefitsMsg}</p>
          <a
            href={SHOP_HOME}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 mt-3 text-xs font-medium text-primary hover:underline"
          >
            {isBn ? "শপিং ভিজিট করুন" : "Browse all deals"}
            <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      )}

      {activeTab === "Shopping Live" && (
        <div className="text-center py-14">
          <p className="text-sm font-medium text-foreground mb-1">
            {isBn ? "শপিং লাইভ শীঘ্রই আসছে" : "Shopping Live — Coming Soon"}
          </p>
          <p className="text-xs text-muted-foreground">{liveMsg}</p>
        </div>
      )}

      {/* ── Product grid ──────────────────────────────────────────────────── */}
      {!isSpecialTab && (
        <>
          {/* Loading skeletons */}
          {loading && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 mt-1">
              {Array.from({ length: PAGE_SIZE }).map((_, i) => (
                <ProductSkeleton key={i} />
              ))}
            </div>
          )}

          {/* Error state */}
          {!loading && error && (
            <div className="text-center py-14">
              <p className="text-sm text-muted-foreground mb-2">
                {isBn ? "পণ্য লোড করা যাচ্ছে না।" : "Could not load products."}
              </p>
              <a
                href={SHOP_HOME}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline"
              >
                {isBn ? "শপিং ভিজিট করুন" : "Visit Shopping"}
              </a>
            </div>
          )}

          {/* Empty state */}
          {!loading && !error && shown.length === 0 && (
            <div className="text-center py-14">
              <p className="text-sm text-muted-foreground">
                {isBn ? "এই ক্যাটাগরিতে কোনো পণ্য নেই।" : "No products in this category."}
              </p>
            </div>
          )}

          {/* Product cards */}
          {!loading && !error && shown.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 mt-1">
              {shown.map((product) => {
                const discount = getDiscount(product);
                const price = getPrice(product);
                const originalPrice = getOriginalPrice(product);
                const imgSrc = imageUrl(product.thumbnail);
                const href = `${SHOP_HOME}/product/${product.slug}`;
                const isWishlisted = wishlist.has(product._id);
                const displayName =
                  isBn && product.nameBn ? product.nameBn : product.name;

                return (
                  <div key={product._id} className="group">
                    {/* Image container */}
                    <div className="relative w-full aspect-[3/4] rounded-lg overflow-hidden bg-secondary/50 mb-2.5">
                      {/* Discount badge */}
                      {discount !== null && (
                        <span className="absolute top-2 left-2 z-10 bg-red-500 text-white text-[10px] font-bold leading-none px-1.5 py-0.5 rounded">
                          {discount}% OFF
                        </span>
                      )}

                      {/* Heart / wishlist */}
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleWishlist(product._id);
                        }}
                        className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center shadow-sm hover:bg-white transition-colors"
                        aria-label={
                          isWishlisted
                            ? (isBn ? "উইশলিস্ট থেকে সরান" : "Remove from wishlist")
                            : (isBn ? "উইশলিস্টে যোগ করুন" : "Add to wishlist")
                        }
                      >
                        <Heart
                          className={`w-3.5 h-3.5 transition-colors ${
                            isWishlisted
                              ? "fill-red-500 text-red-500"
                              : "text-muted-foreground"
                          }`}
                        />
                      </button>

                      {/* Image */}
                      <a href={href} target="_blank" rel="noopener noreferrer" tabIndex={-1}>
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={displayName}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              const img = e.currentTarget;
                              img.style.display = "none";
                              const fb = img.nextElementSibling as HTMLElement | null;
                              if (fb) fb.removeAttribute("hidden");
                            }}
                          />
                        ) : null}
                        <div
                          className="absolute inset-0 flex items-center justify-center"
                          hidden={!!imgSrc}
                        >
                          <ShoppingBag className="w-12 h-12 text-muted-foreground/30" />
                        </div>
                      </a>
                    </div>

                    {/* Product info */}
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block hover:no-underline"
                    >
                      <h3 className="text-xs font-medium text-foreground line-clamp-2 leading-snug mb-1 min-h-[32px] group-hover:text-primary transition-colors">
                        {displayName}
                      </h3>
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-red-500">
                          ৳{price.toLocaleString()}
                        </span>
                        {originalPrice && (
                          <span className="text-xs text-muted-foreground line-through">
                            ৳{originalPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </a>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Pagination footer ─────────────────────────────────────────── */}
          {!loading && !error && filtered.length > 0 && (
            <div className="flex items-center justify-between mt-5 pt-4 border-t border-border">
              <span className="text-xs font-semibold text-primary">
                {isBn ? "আপনার পছন্দের পণ্য খুঁজুন" : "Discover your next favorite"}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={safePage === 0}
                  className="w-6 h-6 rounded flex items-center justify-center hover:bg-secondary disabled:opacity-30 transition-colors"
                  aria-label={isBn ? "আগের পাতা" : "Previous page"}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <span className="text-xs text-muted-foreground tabular-nums">
                  {safePage + 1} / {totalPages}
                </span>

                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={safePage >= totalPages - 1}
                  className="w-6 h-6 rounded flex items-center justify-center hover:bg-secondary disabled:opacity-30 transition-colors"
                  aria-label={isBn ? "পরের পাতা" : "Next page"}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <a
                  href={SHOP_HOME}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-2 text-xs text-primary hover:underline"
                >
                  {isBn ? "আরও দেখুন" : "View more"}
                </a>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ShoppingSection;
