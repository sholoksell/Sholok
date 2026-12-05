import HomeHeader from "@/components/portal/HomeHeader";
import HomeHero from "@/components/portal/HomeHero";
import DateBar from "@/components/portal/DateBar";
import NewsStand from "@/components/portal/NewsStand";
import DiscoverySection from "@/components/portal/DiscoverySection";
import ShoppingSection from "@/components/portal/ShoppingSection";
import RealEstateSection from "@/components/portal/RealEstateSection";
import CafeSection from "@/components/portal/CafeSection";
import SmartStoreCarousel from "@/components/portal/SmartStoreCarousel";
import Footer from "@/components/portal/Footer";
import WeatherWidget from "@/components/portal/WeatherWidget";
import { useLanguage } from "@/contexts/LanguageContext";
import { TrendingUp, Hash, ArrowUpRight, Package, LockKeyhole } from "lucide-react";
import { Link } from "react-router-dom";

const BRAND = "#5D0096";
const BRAND_RED = "#ef4444";

const TRENDING_TOPICS = [
  { en: "Bangladesh Economy", bn: "বাংলাদেশ অর্থনীতি", path: "/news?q=economy" },
  { en: "Health Tips",        bn: "স্বাস্থ্য টিপস",    path: "/news?q=health" },
  { en: "Technology",         bn: "প্রযুক্তি",          path: "/news?q=technology" },
  { en: "Sports",             bn: "খেলাধুলা",          path: "/news?q=sports" },
  { en: "Politics",           bn: "রাজনীতি",           path: "/news?q=politics" },
  { en: "Entertainment",      bn: "বিনোদন",            path: "/news?q=entertainment" },
];

// ── Sidebar: Sign-in widget ───────────────────────────────────────────────────
function SignInWidget({ isBn }: { isBn: boolean }) {
  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden" style={{ borderTop: `3px solid ${BRAND}` }}>
      <div className="p-5">
        <p className="text-xs font-semibold text-muted-foreground mb-0.5">
          {isBn ? "শলোকে স্বাগতম" : "Welcome to Sholok"}
        </p>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          {isBn ? "একটু বেশি আপনার। একটু বেশি সম্ভাবনা।" : "A little more you. A lot more possibilities."}
        </p>
        <Link
          to="/login"
          className="flex items-center justify-center gap-2 w-full py-2.5 text-sm font-bold rounded-lg transition-colors text-white"
          style={{ backgroundColor: BRAND }}
        >
          <LockKeyhole className="w-3.5 h-3.5" />
          {isBn ? "লগ ইন" : "Sign In"}
        </Link>
        <div className="mt-3 grid grid-cols-3 gap-1 text-center">
          {[
            { en: "Find ID", bn: "আইডি খুঁজুন" },
            { en: "Forgot PW", bn: "পাসওয়ার্ড" },
            { en: "Sign Up", bn: "নিবন্ধন" },
          ].map((item) => (
            <button key={item.en} className="text-[10px] text-muted-foreground hover:text-foreground py-1 leading-tight">
              {isBn ? item.bn : item.en}
            </button>
          ))}
        </div>
        <p className="text-[9px] text-muted-foreground text-center mt-2">
          {isBn ? "সেভ করা আইটেম ও নোট সিঙ্ক করতে সাইন ইন করুন" : "Sign in to sync your saved items and notes"}
        </p>
      </div>
    </div>
  );
}

// ── Sidebar: Promo banner ─────────────────────────────────────────────────────
function PromoWidget({ isBn }: { isBn: boolean }) {
  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden relative" style={{ minHeight: 160 }}>
      <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, #f0e8ff 0%, #fce7f3 100%)" }} />
      <div className="relative p-5 flex flex-col justify-between" style={{ minHeight: 160 }}>
        <div>
          <span className="text-[9px] font-bold tracking-widest text-muted-foreground uppercase">
            {isBn ? "প্রতিদিনের এডিট" : "THE EVERYDAY EDIT"}
          </span>
          <h3 className="text-base font-bold mt-2 leading-tight whitespace-pre-line" style={{ color: BRAND }}>
            {isBn ? "ছোট জিনিস।\nভালো জীবন।" : "Little things.\nBetter living."}
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {isBn ? "আপনার জন্য যত্ন সহকারে বাছাই।" : "Thoughtfully picked. Just for you."}
          </p>
        </div>
        <a
          href="https://shopping.sholok.com"
          className="inline-flex items-center gap-1 text-[11px] font-bold mt-3"
          style={{ color: BRAND }}
        >
          {isBn ? "কালেকশন দেখুন" : "Explore the collection"}
          <ArrowUpRight className="w-3 h-3" />
        </a>
        <span className="absolute right-2 bottom-2 text-[8px] text-muted-foreground">
          {isBn ? "স্পনসর" : "Sponsored"}
        </span>
      </div>
    </div>
  );
}

// ── Sidebar: Featured Product ─────────────────────────────────────────────────
function FeaturedProductWidget({ isBn }: { isBn: boolean }) {
  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <h3 className="text-sm font-bold">{isBn ? "আজকের সেরা পণ্য" : "Today's good find"}</h3>
        <span className="text-[9px] font-bold" style={{ color: BRAND_RED }}>30% OFF</span>
      </div>
      <div className="p-4 flex gap-3 items-start">
        <div className="w-[90px] h-[90px] rounded-md overflow-hidden bg-secondary flex-shrink-0 flex items-center justify-center">
          <Package className="w-10 h-10 text-muted-foreground" />
        </div>
        <div className="min-w-0">
          <span className="text-[9px] text-muted-foreground uppercase tracking-wide block">SOUND, REIMAGINED</span>
          <h4 className="text-xs font-semibold leading-tight mt-0.5">
            {isBn ? "স্টুডিও ওয়্যারলেস হেডফোন" : "Studio Wireless Headphones"}
          </h4>
          <p className="text-sm font-bold mt-1" style={{ color: BRAND_RED }}>
            ৳3,490{" "}
            <span className="text-[10px] text-muted-foreground font-normal line-through">৳4,990</span>
          </p>
          <a
            href="https://shopping.sholok.com"
            className="text-[10px] mt-1.5 inline-flex items-center gap-0.5 font-medium"
            style={{ color: BRAND }}
          >
            {isBn ? "এখনই কিনুন" : "Shop now"} <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}

// ── Sidebar: Finance / Market widget ─────────────────────────────────────────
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
            d="M0 42 L40 33 L80 24 L120 30 L159 20 L194 12 L223 12 L257 9 L300 2"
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
        <Link to="/finance" className="text-[10px] mt-2 block font-medium" style={{ color: BRAND }}>
          {isBn ? "মার্কেট বিশ্লেষণ দেখুন" : "Explore market insights"}{" "}
          <ArrowUpRight className="inline w-3 h-3" />
        </Link>
      </div>
    </div>
  );
}

// ── Sidebar: Trending Topics ──────────────────────────────────────────────────
function TrendingWidget({ isBn }: { isBn: boolean }) {
  return (
    <div className="bg-card rounded-lg border border-border p-4">
      <div className="flex items-center gap-2 mb-3">
        <TrendingUp className="w-4 h-4" style={{ color: BRAND }} />
        <h3 className="text-sm font-bold">{isBn ? "ট্রেন্ডিং বিষয়" : "Trending Topics"}</h3>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {TRENDING_TOPICS.map((topic, i) => (
          <Link
            key={i}
            to={topic.path}
            className="flex items-center gap-1 px-2.5 py-1 bg-secondary rounded-full text-[10px] font-medium text-muted-foreground hover:text-white transition-colors"
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.backgroundColor = BRAND;
              (e.currentTarget as HTMLElement).style.color = "#fff";
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.backgroundColor = "";
              (e.currentTarget as HTMLElement).style.color = "";
            }}
          >
            <Hash className="w-2.5 h-2.5 flex-shrink-0" />
            {isBn ? topic.bn : topic.en}
          </Link>
        ))}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
const Index = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";

  return (
    <div className="min-h-screen bg-background flex flex-col overflow-x-hidden sholok-homepage">
      {/* ── PRESERVED: header + hero search + date bar ── */}
      <HomeHeader />

      <main className="flex-1 w-full">
        <HomeHero />
        <DateBar />

        {/* ── ZIP-style two-column layout below search ── */}
        <div className="hp-container">
          <div className="hp-columns">

            {/* ── Main content column (2.2fr) ── */}
            <div className="hp-content">
              <NewsStand />
              <ShoppingSection />
              <DiscoverySection />
              <CafeSection />
              <RealEstateSection />
              <SmartStoreCarousel />
            </div>

            {/* ── Sidebar (1fr) ── */}
            <aside className="hp-sidebar" aria-label={isBn ? "আপনার প্রতিদিনের উইজেট" : "Your everyday widgets"}>
              <SignInWidget isBn={isBn} />
              <PromoWidget isBn={isBn} />
              <FeaturedProductWidget isBn={isBn} />
              <WeatherWidget />
              <FinanceWidget isBn={isBn} />
              <TrendingWidget isBn={isBn} />
            </aside>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Index;
