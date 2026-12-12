import { useState, useEffect } from "react";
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
  const isBn = language === "BN";
  const location = useLocation();

  useEffect(() => { setServicesOpen(false); }, [location.pathname]);

  const toggleLanguage = () => setLanguage(isBn ? "EN" : "BN");

  const headerHeight = 56;

  return (
    <>
      {/* ── White header bar ── */}
      <header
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

          {/* Logo / Brand — centered */}
          <Link
            to="/home"
            className="flex items-center gap-2 mx-auto"
            aria-label="Sholok Home"
          >
            <img src="/favicon.svg" alt="Sholok" className="w-7 h-7 flex-shrink-0" />
            <span className="hidden sm:block font-black text-base tracking-tight text-foreground">SHOLOK</span>
          </Link>

          {/* Right nav */}
          <nav className="flex items-center gap-0.5 flex-shrink-0">
            <Link
              to="/about"
              className="hidden lg:block text-sm text-muted-foreground hover:text-foreground px-2 py-1.5 rounded hover:bg-secondary/60 transition-colors whitespace-nowrap"
            >
              {isBn ? "শোলক সম্পর্কে" : "About Sholok"}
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

            {/* Language toggle — one click switches BN ↔ EN */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1 px-2 py-1.5 rounded hover:bg-secondary/60 transition-colors ml-1"
              aria-label={isBn ? "Switch to English" : "বাংলায় পরিবর্তন করুন"}
              title={isBn ? "Switch to English" : "বাংলায় পরিবর্তন করুন"}
            >
              <span
                className="font-semibold text-xs"
                style={{ color: isBn ? BRAND : "hsl(var(--muted-foreground))" }}
              >বাংলা</span>
              <span className="text-muted-foreground/50 text-xs">/</span>
              <span
                className="font-semibold text-xs"
                style={{ color: !isBn ? BRAND : "hsl(var(--muted-foreground))" }}
              >English</span>
            </button>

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
