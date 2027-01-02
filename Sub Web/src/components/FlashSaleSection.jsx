import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Zap, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import ProductCard from '@/components/ProductCard';

/** Time left until a real end timestamp, so a refresh never restarts the clock. */
function useCountdown(endMs, onEnd) {
  const [left, setLeft] = useState(() => Math.max(0, endMs - Date.now()));
  useEffect(() => {
    let done = false;
    const tick = () => {
      const ms = Math.max(0, endMs - Date.now());
      setLeft(ms);
      if (ms === 0 && endMs && !done) { done = true; onEnd?.(); }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [endMs]); // eslint-disable-line react-hooks/exhaustive-deps
  return left;
}

function CountdownBlock({ ms }) {
  if (ms === 0) return (
    <span className="rounded-lg bg-white/20 px-3 py-2 text-sm font-bold text-white">Sale Ended</span>
  );
  const s = Math.floor(ms / 1000);
  const parts = [
    [Math.floor(s / 86400), 'Days'],
    [Math.floor((s % 86400) / 3600), 'Hrs'],
    [Math.floor((s % 3600) / 60), 'Min'],
    [s % 60, 'Sec'],
  ];
  return (
    <div className="flex items-center gap-1.5" role="timer" aria-label="Time left in flash sale">
      <span className="mr-1 hidden text-xs font-semibold uppercase tracking-wider text-white/90 sm:inline">Ends in</span>
      {parts.map(([v, l]) => (
        <span key={l} className="flex min-w-[48px] flex-col items-center rounded-xl bg-white px-2 py-1.5 text-sale shadow sm:min-w-[52px]">
          <span className="font-display text-lg font-extrabold tabular-nums leading-none sm:text-xl">{String(v).padStart(2, '0')}</span>
          <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide opacity-90">{l}</span>
        </span>
      ))}
    </div>
  );
}

export default function FlashSaleSection({ products = [], title = '', endsAt, onEnd }) {
  const left = useCountdown(endsAt ? new Date(endsAt).getTime() : 0, onEnd);

  const scrollRef = useRef(null);
  const scroll = (dir) => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: dir * Math.max(240, scrollRef.current.clientWidth * 0.8), behavior: 'smooth' });
    }
  };

  if (!products || products.length === 0 || !endsAt) return null;
  const items = products.slice(0, 12);

  const maxOff = Math.max(0, ...items.map((p) => {
    const price = p.price || p.salePrice || p.regularPrice;
    const cmp = p.comparePrice || p.regularPrice;
    return cmp && price && cmp > price ? Math.round(((cmp - price) / cmp) * 100) : 0;
  }));

  return (
    <section id="flash-sale" aria-labelledby="flash-title" className="scroll-mt-24 overflow-hidden rounded-3xl bg-primary-soft shadow-[0_30px_60px_-30px_rgba(93,0,150,0.45)]">
      {/* Header band */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 text-white sm:px-6 sm:py-5" style={{ background: 'linear-gradient(115deg, #3D0069 0%, #5D0096 50%, #D31710 100%)' }}>
        <div>
          <h2 id="flash-title" className="flex items-center gap-2.5 text-2xl font-extrabold md:text-3xl">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15"><Zap className="h-5 w-5 fill-current" aria-hidden="true" /></span>
            Flash Sale
          </h2>
          <p className="mt-1 text-sm text-white/85">
            {title && <strong className="mr-1.5">{title}</strong>}
            {maxOff > 0 ? `Up to ${maxOff}% off — limited-time deals.` : 'Limited-time deals.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <CountdownBlock ms={left} />
          <Link
            to="/flash-sale"
            className="flex h-10 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-bold text-primary shadow transition-colors duration-200 hover:bg-sale hover:text-white focus-visible:bg-sale focus-visible:text-white"
          >
            View All <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Product row */}
      <div className="relative p-3 sm:p-4 md:p-6">
        {items.length > 2 && (
          <>
            <button
              type="button"
              onClick={() => scroll(-1)}
              className="absolute left-1 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-white shadow-md transition-colors hover:border-sale hover:bg-sale hover:text-white md:flex"
              aria-label="Scroll left"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => scroll(1)}
              className="absolute right-1 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-white shadow-md transition-colors hover:border-sale hover:bg-sale hover:text-white md:flex"
              aria-label="Scroll right"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
        <div ref={scrollRef} className="scrollbar-hide flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1 md:gap-4">
          {items.map((product, i) => (
            <div key={product._id || product.id || i} className="min-w-0 shrink-0 basis-[calc(50%-6px)] snap-start sm:basis-[calc(33.333%-8px)] lg:basis-[calc(25%-12px)] xl:basis-[calc(16.666%-14px)]">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
