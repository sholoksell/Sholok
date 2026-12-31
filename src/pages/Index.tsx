import { BrandLogo } from "@/components/BrandLogo";
import { useState, useEffect, useRef } from "react";
import HomeHeader from "@/components/portal/HomeHeader";
import HomeHero from "@/components/portal/HomeHero";
import DateBar from "@/components/portal/DateBar";
import NewsStand from "@/components/portal/NewsStand";
import DiscoverySection from "@/components/portal/DiscoverySection";
import ShoppingSection from "@/components/portal/ShoppingSection";
import RealEstateSection from "@/components/portal/RealEstateSection";
import CafeSection from "@/components/portal/CafeSection";
import SmartStoreCarousel from "@/components/portal/SmartStoreCarousel";
import HomepageSearch from "@/components/portal/HomepageSearch";
import Footer from "@/components/portal/Footer";
import SholokSuggestion from "@/components/assistant/SholokSuggestion";
import WeatherWidget from "@/components/portal/WeatherWidget";
import CalendarWidget from "@/components/portal/CalendarWidget";
import { useLanguage } from "@/contexts/LanguageContext";
import { ArrowUpRight, LockKeyhole, PanelRightOpen, X } from "lucide-react";
import { Link } from "react-router-dom";

const BRAND = "#5D0096";
const BRAND_RED = "#ef4444";

// ── Sidebar: Sign-in widget (ZIP-style) ───────────────────────────────────────
function SignInWidget({ isBn }: { isBn: boolean }) {
  return (
    <div
      className="bg-card rounded-lg border border-border overflow-hidden"
      style={{ borderTop: `3px solid ${BRAND}` }}
    >
      <div className="px-4 py-4 sm:px-5 sm:py-5 text-center">
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          {isBn
            ? "একটু বেশি আপনার। একটু বেশি সম্ভাবনা।"
            : "A little more you. A lot more possibilities."}
        </p>
        <Link
          to="/login"
          className="flex items-center justify-center gap-2 w-full py-3 text-sm font-bold rounded-lg text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: BRAND }}
        >
          <LockKeyhole className="w-3.5 h-3.5" />
          <span className="rounded bg-white"><BrandLogo className="block h-6" /></span>
          <span>{isBn ? "সাইন ইন" : "Sign in"}</span>
        </Link>
        <div className="mt-3 flex items-center justify-center gap-4">
          <Link to="/register" className="text-[10px] text-muted-foreground hover:text-foreground transition-colors">
            {isBn ? "পাসওয়ার্ড ভুলেছেন" : "Forgot Password"}
          </Link>
          <Link to="/register" className="text-[10px] text-muted-foreground hover:text-foreground transition-colors">
            {isBn ? "অ্যাকাউন্ট তৈরি" : "Create Account"}
          </Link>
        </div>
        <p className="text-[9px] text-muted-foreground mt-3">
          {isBn
            ? "সেভ করা আইটেম ও নোট সিঙ্ক করতে সাইন ইন করুন"
            : "Sign in to sync your saved items and notes"}
        </p>
      </div>
    </div>
  );
}

// ── Sidebar: Promo banner (ZIP-style) ─────────────────────────────────────────
function PromoWidget({ isBn }: { isBn: boolean }) {
  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden relative" style={{ minHeight: 206 }}>
      {/* Background image */}
      <img
        src="https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?w=600&h=400&fit=crop&q=80"
        alt=""
        aria-hidden
        loading="lazy"
        fetchPriority="low"
        className="absolute inset-0 w-full h-full object-cover"
      />
      {/* Overlay */}
      <div className="absolute inset-0" style={{ background: "linear-gradient(to right, rgba(255,255,255,0.92) 55%, rgba(255,255,255,0.1) 100%)" }} />
      <div className="relative p-5 flex flex-col justify-between" style={{ minHeight: 206 }}>
        <div>
          <span className="text-[9px] font-bold tracking-widest text-muted-foreground uppercase">
            {isBn ? "প্রতিদিনের এডিট" : "THE EVERYDAY EDIT"}
          </span>
          <h3 className="text-base font-bold mt-2 leading-tight" style={{ color: BRAND }}>
            {isBn ? "ছোট জিনিস।" : "Little things."}<br />
            {isBn ? "ভালো জীবন।" : "Better living."}
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {isBn ? "আপনার জন্য যত্ন সহকারে বাছাই।" : "Thoughtfully picked. Just for you."}
          </p>
        </div>
        <a
          href="https://shopping.sholok.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-bold mt-3"
          style={{ color: BRAND }}
        >
          {isBn ? "কালেকশন দেখুন" : "Explore the collection"}
          <ArrowUpRight className="w-3 h-3" />
        </a>
        <span className="absolute right-2 bottom-2 text-[8px] bg-card/80 px-1 rounded text-muted-foreground">
          {isBn ? "স্পনসর" : "Sponsored"}
        </span>
      </div>
    </div>
  );
}

// ── Sidebar: Today's Good Find (ZIP-style) ────────────────────────────────────
function FeaturedProductWidget({ isBn }: { isBn: boolean }) {
  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <h3 className="text-sm font-bold">{isBn ? "আজকের সেরা পণ্য" : "Today's good find"}</h3>
        <span className="text-[9px] font-bold" style={{ color: BRAND_RED }}>30% OFF</span>
      </div>
      <div className="flex gap-3 items-center px-4 py-4">
        <img
          src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200&h=200&fit=crop&q=80"
          loading="lazy"
          alt={isBn ? "স্টুডিও ওয়্যারলেস হেডফোন" : "Studio Wireless Headphones"}
          className="w-20 h-20 sm:w-[105px] sm:h-[105px] object-cover rounded-md flex-shrink-0"
          onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
        />
        <div className="min-w-0">
          <span className="text-[9px] text-muted-foreground uppercase tracking-wide block">SOUND, REIMAGINED</span>
          <h4 className="text-xs font-semibold leading-snug mt-1">
            {isBn ? "স্টুডিও ওয়্যারলেস\nহেডফোন" : "Studio Wireless\nHeadphones"}
          </h4>
          <p className="text-base font-bold mt-1.5" style={{ color: BRAND_RED }}>
            ৳3,490{" "}
            <span className="text-[10px] text-muted-foreground font-normal line-through">৳4,990</span>
          </p>
          <a
            href="https://shopping.sholok.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] mt-1.5 inline-flex items-center gap-0.5 font-medium hover:underline"
            style={{ color: BRAND }}
          >
            {isBn ? "এখনই কিনুন" : "Shop now"} <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}

// ── Sidebar: Market at a Glance (ZIP-style) ───────────────────────────────────
function FinanceWidget({ isBn }: { isBn: boolean }) {
  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <h3 className="text-sm font-bold">{isBn ? "মার্কেট এক নজরে" : "Market at a glance"}</h3>
        <span className="text-[9px] text-muted-foreground">Updated 15:00 BST</span>
      </div>
      <div className="p-4">
        <p className="text-[9px] text-muted-foreground mb-1 uppercase tracking-wide">
          SHOLOK COMPOSITE INDEX
        </p>
        <div className="flex items-baseline gap-2">
          <strong className="text-xl font-bold">5,248.62</strong>
          <span className="text-[11px] text-green-600">↗ 42.18 (+0.81%)</span>
        </div>
        <svg className="w-full h-10 text-green-500 my-2" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden>
          <path
            d="M0 42 L15 38 L28 41 L40 33 L55 38 L68 26 L78 34 L95 28 L106 35 L120 28 L132 32 L145 20 L159 26 L171 16 L185 20 L194 12 L209 17 L223 10 L233 15 L245 7 L257 12 L272 5 L289 8 L300 2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
        {[
          ["NovaTech", "৳142.50", "+1.24%"],
          ["Green Energy", "৳86.20", "+0.68%"],
        ].map(([name, value, change]) => (
          <div key={name} className="flex justify-between py-2 text-[11px] border-t border-border">
            <span>{name}</span>
            <span>{value}</span>
            <span className="text-green-600">{change}</span>
          </div>
        ))}
        <Link to="/finance" className="text-[10px] mt-2 block font-medium hover:underline" style={{ color: BRAND }}>
          {isBn ? "মার্কেট বিশ্লেষণ দেখুন" : "Explore market insights"}{" "}
          <ArrowUpRight className="inline w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
const Index = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [liveQuery, setLiveQuery] = useState("");
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const isSearchMode = liveQuery.trim().length > 0;

  // Escape key closes drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && drawerOpen) {
        setDrawerOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  // Body scroll lock + focus management
  useEffect(() => {
    if (drawerOpen) {
      const y = window.scrollY;
      document.body.style.cssText = `position:fixed;top:-${y}px;left:0;right:0;overflow:hidden;`;
      setTimeout(() => closeRef.current?.focus(), 50);
    } else {
      const top = document.body.style.top;
      document.body.style.cssText = "";
      if (top) window.scrollTo(0, -parseFloat(top));
    }
    return () => { document.body.style.cssText = ""; };
  }, [drawerOpen]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    setTimeout(() => toggleRef.current?.focus(), 50);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-x-hidden sholok-homepage">
      <HomeHeader />

      <main className="flex-1 w-full">
        <HomeHero onQueryChange={setLiveQuery} />
        <DateBar />

        {/* ── Mobile sidebar backdrop ── */}
        <div
          className={`sholok-sidebar-backdrop${drawerOpen ? " open" : ""}`}
          onClick={closeDrawer}
          aria-hidden="true"
        />

        {/* ── Floating toggle button (tablet/mobile only, hidden on desktop) ── */}
        <button
          ref={toggleRef}
          className="sholok-sidebar-toggle"
          onClick={() => setDrawerOpen(o => !o)}
          aria-label={drawerOpen
            ? (isBn ? "সাইডবার বন্ধ করুন" : "Close sidebar")
            : (isBn ? "উইজেট প্যানেল খুলুন" : "Open widget panel")}
          aria-expanded={drawerOpen}
          aria-controls="sholok-sidebar-drawer"
        >
          <span className="toggle-icon-open"><PanelRightOpen size={19} /></span>
          <span className="toggle-icon-close"><X size={19} /></span>
          <span className="toggle-label">{drawerOpen ? (isBn ? "বন্ধ" : "Close") : (isBn ? "উইজেট" : "Widgets")}</span>
        </button>

        <div className="hp-container">
          <div className="hp-columns">

            {/* ── Main content column ── */}
            <div className="hp-content">
              {isSearchMode ? (
                <HomepageSearch query={liveQuery} />
              ) : (
                <>
                  <NewsStand />
                  <ShoppingSection />
                  <DiscoverySection />
                  {/* <CafeSection /> */}
                  <RealEstateSection />
                  <SmartStoreCarousel />
                </>
              )}
            </div>

            {/* ── Sidebar container: desktop = grid column, mobile = fixed drawer ── */}
            <div
              id="sholok-sidebar-drawer"
              className={`sholok-sidebar-container${drawerOpen ? " open" : ""}`}
              role="dialog"
              aria-modal={drawerOpen ? true : undefined}
              aria-label={isBn ? "আপনার প্রতিদিনের উইজেট" : "Your everyday widgets"}
            >
              {/* Drawer header — sticky close button, only visible on mobile */}
              <div className="sholok-drawer-header">
                <div className="sholok-drawer-brand">
                  <div className="sholok-drawer-brand-dot" />
                  <span className="sholok-drawer-title">
                    {isBn ? "আপনার উইজেট" : "Your Widgets"}
                  </span>
                </div>
                <button
                  ref={closeRef}
                  className="sholok-drawer-close"
                  onClick={closeDrawer}
                  aria-label={isBn ? "সাইডবার বন্ধ করুন" : "Close sidebar"}
                >
                  <X size={18} />
                </button>
              </div>

              <aside className="hp-sidebar" aria-label={isBn ? "আপনার প্রতিদিনের উইজেট" : "Your everyday widgets"}>
                <SignInWidget isBn={isBn} />
                <PromoWidget isBn={isBn} />
                <FeaturedProductWidget isBn={isBn} />
                <WeatherWidget />
                <FinanceWidget isBn={isBn} />
                <CalendarWidget />
              </aside>
            </div>

          </div>
        </div>
      </main>

      <Footer />
      <SholokSuggestion />
    </div>
  );
};

export default Index;
