import SearchBar from "@/components/portal/SearchBar";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "react-router-dom";

const BRAND = "#5D0096";

const HomeHero = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";

  return (
    <section className="bg-background pt-10 pb-5 border-b border-border/50">
      <div className="max-w-2xl mx-auto px-4">
        {/* Large hero logo — above search bar */}
        <div className="text-center mb-6">
          <h1
            className="font-black tracking-tight leading-none select-none"
            style={{ color: BRAND, fontSize: "clamp(3.5rem, 10vw, 5.5rem)" }}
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
    </section>
  );
};

export default HomeHero;
