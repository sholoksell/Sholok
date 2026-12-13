import SearchBar from "@/components/portal/SearchBar";
import AIMode from "@/components/portal/AIMode";
import ServiceShortcuts from "@/components/portal/ServiceShortcuts";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link, useSearchParams } from "react-router-dom";

const BRAND = "#5D0096";

interface HomeHeroProps { onQueryChange?: (q: string) => void; }

const HomeHero = ({ onQueryChange }: HomeHeroProps) => {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [searchParams] = useSearchParams();
  const aiDefaultOpen = searchParams.get("mode") === "ai";

  return (
    <section className="bg-background pt-5 pb-4 sm:pt-8 sm:pb-5 border-b border-border/50">
      <div className="max-w-2xl mx-auto px-4">
        {/* Logo */}
        <div className="text-center mb-3">
          <h1
            className="tracking-tight leading-none select-none text-[2rem] sm:text-[2.5rem]"
            style={{ color: BRAND, fontWeight: 800 }}
          >
            SHOLOK
          </h1>
        </div>
        <SearchBar hero onQueryChange={onQueryChange} />
        <p className="text-center text-xs text-muted-foreground mt-3 leading-relaxed">
          {isBn ? "আপনার প্রতিদিনের সংযোগ।" : "Your everyday, connected."}{" "}
          <Link to="/about" className="font-medium hover:underline" style={{ color: BRAND }}>
            {isBn ? "শোলকের জগৎ আবিষ্কার করুন ↗" : "Discover the world of SHOLOK ↗"}
          </Link>
        </p>
        <ServiceShortcuts />
      </div>
      {/* AI Mode — directly below search */}
      <AIMode defaultOpen={aiDefaultOpen} />
    </section>
  );
};

export default HomeHero;
