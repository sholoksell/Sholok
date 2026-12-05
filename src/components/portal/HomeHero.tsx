import SearchBar from "@/components/portal/SearchBar";
import AIMode from "@/components/portal/AIMode";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link, useSearchParams } from "react-router-dom";

const BRAND = "#5D0096";

const HomeHero = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [searchParams] = useSearchParams();
  const aiDefaultOpen = searchParams.get("mode") === "ai";

  return (
    <section className="bg-background pt-8 pb-5 border-b border-border/50">
      <div className="max-w-2xl mx-auto px-4">
        {/* Logo */}
        <div className="text-center mb-3">
          <h1
            className="tracking-tight leading-none select-none"
            style={{ color: BRAND, fontSize: "2.5rem", fontWeight: 800 }}
          >
            SHOLOK
          </h1>
        </div>
        <SearchBar hero />
        <p className="text-center text-xs text-muted-foreground mt-3 leading-relaxed">
          {isBn ? "আপনার প্রতিদিনের সংযোগ।" : "Your everyday, connected."}{" "}
          <Link to="/about" className="font-medium hover:underline" style={{ color: BRAND }}>
            {isBn ? "শলোকের জগৎ আবিষ্কার করুন ↗" : "Discover the world of SHOLOK ↗"}
          </Link>
        </p>
      </div>
      {/* AI Mode — directly below search */}
      <AIMode defaultOpen={aiDefaultOpen} />
    </section>
  );
};

export default HomeHero;
