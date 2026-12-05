import { useState, useEffect, useRef } from "react";
import { Menu, X, User } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAppSelector } from "@/store/hooks";
import { ServiceMenu } from "./ServiceMenu";

const BRAND = "#5D0096";

const HomeHeader = () => {
  const { language, setLanguage } = useLanguage();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const isBn = language === "BN";
  const location = useLocation();
  const langRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => { setServicesOpen(false); }, [location.pathname]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const headerHeight = 56;

  return (
    <>
      {/* ── White header bar ── */}
      <header
        ref={headerRef}
        className="sticky top-0 z-50 bg-background border-b border-border shadow-sm"
        style={{ height: headerHeight }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-full flex items-center justify-between gap-2">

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

      <ServiceMenu open={servicesOpen} onOpenChange={setServicesOpen} />
    </>
  );
};

export default HomeHeader;
