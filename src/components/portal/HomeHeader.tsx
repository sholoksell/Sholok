import { useState, useEffect, useRef } from "react";
import {
  Menu, X, Search, User,
  Mail, Coffee, ShoppingCart as CartIcon, Newspaper, LineChart, MapPin,
  BookOpen, Music, FileText, Languages, Wallet, Store,
  TrendingUp, Cloud, Trophy, Tv, BookMarked, Building2,
  Briefcase, ShieldCheck,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAppSelector } from "@/store/hooks";

const BRAND = "#5D0096";
const NAV_PURPLE = "#4a0078";

const EXTERNAL_PATHS = new Set([
  "/shopping/", "/job-portal/", "/home/admin/", "/webtoon/",
  "/mail/", "/series/", "/sports/", "/music/",
  "https://shopping.sholok.com",
]);

const ALL_SERVICES = [
  { icon: Mail,        labelBn: "মেইল",           labelEn: "Mail",         status: "live",  color: "bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400",             path: "/mail/" },
  { icon: CartIcon,    labelBn: "শপিং",            labelEn: "Shopping",     status: "live",  color: "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400",             path: "https://shopping.sholok.com" },
  { icon: Store,       labelBn: "স্মার্ট স্টোর",   labelEn: "Smart Store",  status: "live",  color: "bg-teal-100 text-teal-600 dark:bg-teal-900/40 dark:text-teal-400",             path: "/smartstore" },
  { icon: Newspaper,   labelBn: "নিউজ",            labelEn: "News",         status: "live",  color: "bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-400",         path: "/news" },
  { icon: FileText,    labelBn: "ব্লগ",             labelEn: "Blog",         status: "live",  color: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400",  path: "/blog" },
  { icon: BookOpen,    labelBn: "ওয়েবটুন",          labelEn: "Webtoon",      status: "beta",  color: "bg-orange-100 text-orange-600 dark:bg-orange-900/40 dark:text-orange-400",     path: "/webtoon/" },
  { icon: BookMarked,  labelBn: "সিরিজ",            labelEn: "Series",       status: "beta",  color: "bg-pink-100 text-pink-600 dark:bg-pink-900/40 dark:text-pink-400",             path: "/series/" },
  { icon: Tv,          labelBn: "টিভি",             labelEn: "TV / Videos",  status: "soon",  color: "bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-400",     path: "/tv" },
  { icon: Wallet,      labelBn: "পে",               labelEn: "Pay",          status: "live",  color: "bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400",         path: "/pay" },
  { icon: TrendingUp,  labelBn: "ফাইন্যান্স",        labelEn: "Finance",      status: "live",  color: "bg-yellow-100 text-yellow-600 dark:bg-yellow-900/40 dark:text-yellow-400",     path: "/finance" },
  { icon: MapPin,      labelBn: "ম্যাপস",            labelEn: "Map",          status: "live",  color: "bg-cyan-100 text-cyan-600 dark:bg-cyan-900/40 dark:text-cyan-400",             path: "/maps" },
  { icon: Building2,   labelBn: "রিয়েল এস্টেট",     labelEn: "Real Estate",  status: "live",  color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400", path: "/realestate" },
  { icon: Music,       labelBn: "মিউজিক",            labelEn: "Music",        status: "beta",  color: "bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-400",     path: "/music/" },
  { icon: Trophy,      labelBn: "স্পোর্টস",          labelEn: "Sports",       status: "soon",  color: "bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400",                 path: "/sports/" },
  { icon: Coffee,      labelBn: "ক্যাফে",            labelEn: "Cafe",         status: "live",  color: "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400",         path: "/cafe" },
  { icon: Languages,   labelBn: "ট্রান্সলেট",         labelEn: "Translator",   status: "live",  color: "bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-400",     path: "/translate" },
  { icon: BookOpen,    labelBn: "অভিধান",            labelEn: "Dictionary",   status: "live",  color: "bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-900/40 dark:text-fuchsia-400", path: "/dictionary" },
  { icon: LineChart,   labelBn: "জ্ঞান ইন",          labelEn: "Knowledge",    status: "live",  color: "bg-lime-100 text-lime-600 dark:bg-lime-900/40 dark:text-lime-400",             path: "/qna" },
  { icon: Cloud,       labelBn: "আবহাওয়া",           labelEn: "Weather",      status: "live",  color: "bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-400",                 path: "/weather" },
  { icon: Briefcase,   labelBn: "জব পোর্টাল",        labelEn: "Job Portal",   status: "live",  color: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",             path: "/job-portal/" },
  { icon: ShieldCheck, labelBn: "অ্যাডমিন",           labelEn: "Admin Panel",  status: "live",  color: "bg-gray-200 text-gray-700 dark:bg-gray-800/50 dark:text-gray-300",             path: "/home/admin/" },
];

const HomeHeader = () => {
  const { language, setLanguage } = useLanguage();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [menuSearch, setMenuSearch] = useState("");
  const isBn = language === "BN";
  const location = useLocation();
  const langRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => { setServicesOpen(false); setMenuSearch(""); }, [location.pathname]);

  useEffect(() => {
    if (!servicesOpen) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setServicesOpen(false); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [servicesOpen]);

  useEffect(() => {
    if (!servicesOpen) setMenuSearch("");
  }, [servicesOpen]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const filtered = ALL_SERVICES.filter(s => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return true;
    return s.labelBn.includes(q) || s.labelEn.toLowerCase().includes(q);
  });

  const renderSvc = (svc: typeof ALL_SERVICES[0], i: number) => {
    const cls = "relative flex flex-col items-center gap-1.5 p-2.5 rounded-xl hover:bg-secondary/60 transition-colors text-center group cursor-pointer h-full";
    const inner = (
      <>
        {svc.status !== "live" && (
          <span className={`absolute top-1 right-1 text-[8px] font-bold px-1.5 py-0.5 rounded-full leading-tight ${
            svc.status === "beta" ? "bg-blue-100 text-blue-700" : "bg-orange-100 text-orange-700"
          }`}>
            {svc.status === "beta" ? "Beta" : isBn ? "শীঘ্রই" : "Soon"}
          </span>
        )}
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${svc.color} group-hover:scale-105 transition-transform`}>
          <svc.icon style={{ width: 18, height: 18 }} />
        </div>
        <span className="text-[11px] font-medium text-muted-foreground group-hover:text-foreground leading-tight text-center">
          {isBn ? svc.labelBn : svc.labelEn}
        </span>
      </>
    );
    return EXTERNAL_PATHS.has(svc.path) ? (
      <a key={i} href={svc.path} className={cls} onClick={() => setServicesOpen(false)}>{inner}</a>
    ) : (
      <Link key={i} to={svc.path} className={cls} onClick={() => setServicesOpen(false)}>{inner}</Link>
    );
  };

  const headerHeight = 56;

  return (
    <>
      {/* ── White header bar ── */}
      <header
        ref={headerRef}
        className="sticky top-0 z-50 bg-background border-b border-border shadow-sm"
        style={{ height: headerHeight }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-full flex items-center gap-2">

          {/* Hamburger / close */}
          <button
            onClick={() => setServicesOpen(v => !v)}
            className="p-2 rounded-lg hover:bg-secondary/60 transition-colors flex-shrink-0"
            aria-label={servicesOpen ? "Close menu" : "Open services"}
          >
            {servicesOpen
              ? <X className="w-5 h-5 text-foreground" />
              : <Menu className="w-5 h-5 text-foreground" />
            }
          </button>

          {/* SHOLOK — centered */}
          <Link to="/home" className="flex-1 flex justify-center select-none group">
            <span
              className="font-black text-3xl sm:text-4xl tracking-tight leading-none group-hover:opacity-90 transition-opacity"
              style={{ color: BRAND, fontFamily: "'Noto Sans', sans-serif" }}
            >
              SHOLOK
            </span>
          </Link>

          {/* Right nav */}
          <nav className="flex items-center gap-0.5 flex-shrink-0">
            <Link
              to="/about"
              className="hidden lg:block text-sm text-muted-foreground hover:text-foreground px-2 py-1.5 rounded hover:bg-secondary/60 transition-colors whitespace-nowrap"
            >
              {isBn ? "শলোক সম্পর্কে" : "About Sholok"}
            </Link>
            <button
              onClick={() => setServicesOpen(v => !v)}
              className="hidden sm:block text-sm text-muted-foreground hover:text-foreground px-2 py-1.5 rounded hover:bg-secondary/60 transition-colors"
            >
              {isBn ? "সার্ভিস" : "Services"}
            </button>
            <Link
              to="/help"
              className="hidden md:block text-sm text-muted-foreground hover:text-foreground px-2 py-1.5 rounded hover:bg-secondary/60 transition-colors"
            >
              {isBn ? "সাহায্য" : "Help"}
            </Link>

            {/* Language selector */}
            <div ref={langRef} className="relative ml-1">
              <button
                onClick={() => setLangOpen(v => !v)}
                className="flex items-center gap-1 px-2 py-1.5 rounded hover:bg-secondary/60 transition-colors text-sm"
                aria-label="Language"
              >
                <span
                  className="font-semibold text-xs"
                  style={{ color: isBn ? BRAND : "hsl(var(--muted-foreground))" }}
                >মাংলা</span>
                <span className="text-muted-foreground/50 text-xs">/</span>
                <span
                  className="font-semibold text-xs"
                  style={{ color: !isBn ? BRAND : "hsl(var(--muted-foreground))" }}
                >English</span>
              </button>
              {langOpen && (
                <div className="absolute right-0 top-full mt-1 bg-card rounded-lg shadow-xl border border-border z-50 overflow-hidden min-w-[100px]">
                  <button
                    onClick={() => { setLanguage("BN"); setLangOpen(false); }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-secondary/50 ${language === "BN" ? "font-bold" : "text-muted-foreground"}`}
                    style={{ color: language === "BN" ? BRAND : undefined }}
                  >বাংলা</button>
                  <button
                    onClick={() => { setLanguage("EN"); setLangOpen(false); }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-secondary/50 ${language === "EN" ? "font-bold" : "text-muted-foreground"}`}
                    style={{ color: language === "EN" ? BRAND : undefined }}
                  >English</button>
                </div>
              )}
            </div>

            {/* User icon */}
            <Link
              to={isAuthenticated ? "/profile" : "/login"}
              className="p-2 rounded-lg hover:bg-secondary/60 transition-colors ml-0.5"
              aria-label={isAuthenticated ? "Profile" : "Sign in"}
            >
              <User className="w-5 h-5 text-foreground" />
            </Link>
          </nav>
        </div>
      </header>

      {/* ── Services mega menu panel ── */}
      {servicesOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30 dark:bg-black/50"
            style={{ top: headerHeight }}
            onClick={() => setServicesOpen(false)}
          />
          <div
            className="fixed left-0 z-50 bg-card shadow-2xl flex flex-col"
            style={{
              top: headerHeight,
              width: "min(700px, 96vw)",
              maxHeight: `calc(100vh - ${headerHeight + 8}px)`,
              borderRight: "1px solid hsl(var(--border))",
              borderBottom: "1px solid hsl(var(--border))",
            }}
          >
            {/* Panel header */}
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-border flex-shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-sm font-bold whitespace-nowrap" style={{ color: NAV_PURPLE }}>
                  {isBn ? "সব সার্ভিস" : "All Services"}
                </span>
                <div className="relative flex-shrink-0">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={e => setMenuSearch(e.target.value)}
                    placeholder={isBn ? "সার্ভিস খুঁজুন..." : "Search services..."}
                    className="text-xs border border-border rounded-lg pl-7 py-1.5 bg-background text-foreground w-44 focus:outline-none focus:ring-1 focus:ring-primary/40 placeholder:text-muted-foreground/60"
                    style={{ paddingRight: menuSearch ? "1.5rem" : "0.75rem" }}
                  />
                  {menuSearch && (
                    <button onClick={() => setMenuSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <button onClick={() => setServicesOpen(false)} className="p-1.5 rounded-lg hover:bg-secondary/60 transition-colors flex-shrink-0">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            {/* Services grid */}
            <div className="overflow-y-auto flex-1 p-4">
              {filtered.length === 0 ? (
                <div className="text-center py-10 text-sm text-muted-foreground">
                  {isBn ? "কোনো সার্ভিস পাওয়া যায়নি" : "No services found"}
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                  {filtered.map((svc, i) => renderSvc(svc, i))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default HomeHeader;
