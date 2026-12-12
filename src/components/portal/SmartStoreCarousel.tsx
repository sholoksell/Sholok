import { useState, useEffect, useRef, useCallback } from "react";
import { ChevronLeft, ChevronRight, ShoppingBag } from "lucide-react";

const SHOPPING_API = "https://sholok.com/api/products/public";
const IMAGE_BASE = "https://shopping.sholok.com";
const SHOP_HOME = "https://shopping.sholok.com";
const AUTO_PLAY_MS = 4500;

interface SlideProduct {
  slug: string;
  name: string;
  price: string;
  imageUrl: string;
  category: string;
}

function buildImageUrl(thumbnail: string): string {
  if (!thumbnail) return "";
  if (thumbnail.startsWith("http://") || thumbnail.startsWith("https://")) return thumbnail;
  return `${IMAGE_BASE}${thumbnail.startsWith("/") ? "" : "/"}${thumbnail}`;
}

const SLIDE_GRADIENTS = [
  "from-purple-900/80 via-purple-800/50 to-transparent",
  "from-teal-900/80 via-teal-800/50 to-transparent",
  "from-rose-900/80 via-rose-800/50 to-transparent",
  "from-indigo-900/80 via-indigo-800/50 to-transparent",
  "from-emerald-900/80 via-emerald-800/50 to-transparent",
];

const SmartStoreCarousel = () => {
  const [slides, setSlides] = useState<SlideProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${SHOPPING_API}?limit=20`, { signal: ctrl.signal })
      .then(r => r.json())
      .then(data => {
        const all: SlideProduct[] = [];
        const products = Array.isArray(data) ? data : (data.products ?? []);
        // prefer featured products with thumbnails
        const featured = products.filter((p: Record<string, unknown>) => p.featured && p.thumbnail);
        const pool = featured.length >= 3 ? featured : products.filter((p: Record<string, unknown>) => p.thumbnail);
        pool.slice(0, 5).forEach((p: Record<string, unknown>) => {
          const imgUrl = buildImageUrl(p.thumbnail as string);
          if (imgUrl) {
            all.push({
              slug: p.slug as string,
              name: p.name as string,
              price: ((p.salePrice || p.price || p.regularPrice) as string) ?? "",
              imageUrl: imgUrl,
              category: (p.categoryId as { name?: string } | null)?.name ?? "",
            });
          }
        });
        setSlides(all);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, []);

  const go = useCallback((dir: "left" | "right") => {
    setCurrent(c =>
      dir === "right" ? (c + 1) % slides.length : (c - 1 + slides.length) % slides.length
    );
  }, [slides.length]);

  const goTo = useCallback((idx: number) => setCurrent(idx), []);

  useEffect(() => {
    if (isPaused || slides.length < 2) return;
    timerRef.current = setTimeout(() => go("right"), AUTO_PLAY_MS);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [current, isPaused, go, slides.length]);

  const handleTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(dx) > 40) go(dx < 0 ? "right" : "left");
    touchStartX.current = null;
  };

  return (
    <div className="w-full py-4">
      {/* Section header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-6 h-6 text-foreground" />
          <h2 className="text-xl font-bold text-foreground">Smart Store</h2>
          <span className="px-2 py-0.5 bg-teal-500 text-white text-xs font-bold rounded-full">
            Bangladesh
          </span>
        </div>
        <a
          href={SHOP_HOME}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors"
        >
          Visit Store <ChevronRight className="w-4 h-4" />
        </a>
      </div>

      {loading && (
        <div
          className="w-full rounded-2xl bg-secondary animate-pulse"
          style={{ minHeight: "200px" }}
        />
      )}

      {!loading && slides.length === 0 && (
        <div
          className="w-full rounded-2xl bg-gradient-to-r from-teal-800 to-purple-800 flex items-center justify-center"
          style={{ minHeight: "200px" }}
        >
          <div className="text-white text-center px-6">
            <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-70" />
            <p className="font-bold text-lg">Shop the latest from Bangladesh</p>
            <a
              href={SHOP_HOME}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block mt-3 px-5 py-2 bg-white text-gray-900 rounded-full font-bold text-sm hover:scale-105 transition-transform"
            >
              Visit Store
            </a>
          </div>
        </div>
      )}

      {!loading && slides.length > 0 && (
        <div
          className="relative overflow-hidden rounded-2xl select-none cursor-pointer min-h-[200px] sm:min-h-[240px] lg:min-h-[290px]"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {slides.map((s, i) => {
            const gradient = SLIDE_GRADIENTS[i % SLIDE_GRADIENTS.length];
            return (
              <a
                key={s.slug + i}
                href={`${SHOP_HOME}/product/${s.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute inset-0 transition-opacity duration-500"
                style={{ opacity: i === current ? 1 : 0, zIndex: i === current ? 2 : 1 }}
                tabIndex={i === current ? 0 : -1}
              >
                {/* Background product image */}
                <img
                  src={s.imageUrl}
                  alt={s.name}
                  className="absolute inset-0 w-full h-full object-cover"
                  onError={e => {
                    const img = e.currentTarget;
                    img.style.display = "none";
                  }}
                />

                {/* Gradient overlay */}
                <div className={`absolute inset-0 bg-gradient-to-r ${gradient}`} />

                {/* Text content */}
                <div className="relative h-full flex flex-col justify-center px-6 sm:px-10 py-6 sm:py-8 max-w-lg">
                  {s.category && (
                    <span className="inline-block mb-2 text-[10px] sm:text-xs font-bold uppercase tracking-widest text-white/80 bg-white/15 backdrop-blur-sm px-2.5 py-1 rounded-full w-fit">
                      {s.category}
                    </span>
                  )}
                  <h3
                    className="text-xl sm:text-2xl lg:text-3xl font-black text-white leading-tight mb-2 sm:mb-3 line-clamp-2"
                    style={{ textShadow: "0 2px 12px rgba(0,0,0,0.4)" }}
                  >
                    {s.name}
                  </h3>
                  {s.price && (
                    <p className="text-white/90 font-bold text-lg mb-4">
                      ৳{parseFloat(s.price).toLocaleString()}
                    </p>
                  )}
                  <span className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 bg-white text-gray-900 rounded-full font-bold text-sm w-fit transition-all duration-200 hover:scale-105 hover:shadow-lg">
                    Shop Now <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </a>
            );
          })}

          {/* Progress bar */}
          {!isPaused && slides.length > 1 && (
            <div className="absolute bottom-0 left-0 right-0 z-20 h-0.5 bg-white/10">
              <div
                key={`progress-${current}`}
                className="h-full bg-white/50 origin-left"
                style={{ animation: `ssProgress ${AUTO_PLAY_MS}ms linear forwards` }}
              />
            </div>
          )}

          {/* Prev / Next arrows */}
          {slides.length > 1 && (
            <>
              <button
                onClick={e => { e.preventDefault(); e.stopPropagation(); go("left"); }}
                className="absolute left-2 top-1/2 -translate-y-1/2 z-30 bg-black/25 hover:bg-black/50 text-white rounded-full p-1.5 sm:p-2 transition-all hover:scale-110 backdrop-blur-sm"
                aria-label="Previous"
              >
                <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
              <button
                onClick={e => { e.preventDefault(); e.stopPropagation(); go("right"); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 z-30 bg-black/25 hover:bg-black/50 text-white rounded-full p-1.5 sm:p-2 transition-all hover:scale-110 backdrop-blur-sm"
                aria-label="Next"
              >
                <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </>
          )}

          {/* Dot navigation */}
          {slides.length > 1 && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5">
              {slides.map((s, i) => (
                <button
                  key={s.slug + i}
                  onClick={e => { e.preventDefault(); e.stopPropagation(); goTo(i); }}
                  aria-label={`Slide ${i + 1}`}
                  className="transition-all duration-300 rounded-full"
                  style={{
                    width: i === current ? "20px" : "7px",
                    height: "7px",
                    background: i === current ? "#fff" : "rgba(255,255,255,0.45)",
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes ssProgress {
          from { width: 0%; }
          to   { width: 100%; }
        }
      `}</style>
    </div>
  );
};

export default SmartStoreCarousel;
