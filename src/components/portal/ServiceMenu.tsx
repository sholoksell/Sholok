import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  Search, ArrowUpRight,
  Mail, ShoppingCart, Store, Newspaper, FileText,
  BookOpen, BookMarked, Tv, Wallet, TrendingUp,
  MapPin, Building2, Music, Trophy, Coffee,
  Languages, LineChart, Cloud, Briefcase,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const BRAND = "#5D0096";

type Service = {
  icon: React.ElementType;
  labelEn: string;
  labelBn: string;
  category: string;
  categoryBn: string;
  path: string;
  external: boolean;
};

const SERVICES: Service[] = [
  // Community & Publishing
  { icon: Coffee,     labelEn: "Cafe",          labelBn: "ক্যাফে",           category: "Community & Publishing",    categoryBn: "কমিউনিটি ও প্রকাশনা",         path: "/cafe",                    external: false },
  { icon: FileText,   labelEn: "Blog",          labelBn: "ব্লগ",              category: "Community & Publishing",    categoryBn: "কমিউনিটি ও প্রকাশনা",         path: "/blog",                    external: false },
  // Shopping & Marketplace
  { icon: ShoppingCart, labelEn: "Shopping",    labelBn: "শপিং",              category: "Shopping & Marketplace",    categoryBn: "শপিং ও মার্কেটপ্লেস",         path: "https://shopping.sholok.com", external: true  },
  { icon: Store,      labelEn: "Smart Store",   labelBn: "স্মার্ট স্টোর",     category: "Shopping & Marketplace",    categoryBn: "শপিং ও মার্কেটপ্লেস",         path: "/smartstore",              external: false },
  // Information & Knowledge
  { icon: Newspaper,  labelEn: "News",          labelBn: "নিউজ",              category: "Information & Knowledge",   categoryBn: "তথ্য ও জ্ঞান",                path: "/news",                    external: false },
  { icon: LineChart,  labelEn: "Knowledge",     labelBn: "জ্ঞান ইন",          category: "Information & Knowledge",   categoryBn: "তথ্য ও জ্ঞান",                path: "/qna",                     external: false },
  { icon: BookOpen,   labelEn: "Dictionary",    labelBn: "অভিধান",             category: "Information & Knowledge",   categoryBn: "তথ্য ও জ্ঞান",                path: "/dictionary",              external: false },
  // Utilities
  { icon: MapPin,     labelEn: "Map",           labelBn: "ম্যাপস",             category: "Utilities",                 categoryBn: "ইউটিলিটি",                    path: "https://maps.google.com/maps?q=Dhaka,Bangladesh&z=7",                    external: true },
  { icon: Languages,  labelEn: "Translator",    labelBn: "ট্রান্সলেট",          category: "Utilities",                 categoryBn: "ইউটিলিটি",                    path: "/translate",               external: false },
  { icon: Cloud,      labelEn: "Weather",       labelBn: "আবহাওয়া",            category: "Utilities",                 categoryBn: "ইউটিলিটি",                    path: "/weather",                 external: false },
  { icon: Mail,       labelEn: "Mail",          labelBn: "মেইল",               category: "Utilities",                 categoryBn: "ইউটিলিটি",                    path: "/mail/",                   external: false },
  // Entertainment
  { icon: BookMarked, labelEn: "Webtoon",       labelBn: "ওয়েবটুন",            category: "Entertainment",             categoryBn: "বিনোদন",                      path: "/webtoon/",                external: false },
  { icon: BookOpen,   labelEn: "Series",        labelBn: "সিরিজ",              category: "Entertainment",             categoryBn: "বিনোদন",                      path: "/series/",                 external: false },
  { icon: Tv,         labelEn: "TV / Videos",   labelBn: "টিভি",               category: "Entertainment",             categoryBn: "বিনোদন",                      path: "/tv",                      external: false },
  { icon: Music,      labelEn: "Music",         labelBn: "মিউজিক",             category: "Entertainment",             categoryBn: "বিনোদন",                      path: "/music/",                  external: false },
  // Finance & Lifestyle
  { icon: TrendingUp, labelEn: "Finance",       labelBn: "ফাইন্যান্স",           category: "Finance & Lifestyle",       categoryBn: "ফাইন্যান্স ও লাইফস্টাইল",    path: "/finance",                 external: false },
  { icon: Trophy,     labelEn: "Sports",        labelBn: "স্পোর্টস",            category: "Finance & Lifestyle",       categoryBn: "ফাইন্যান্স ও লাইফস্টাইল",    path: "/sports/",                 external: false },
  { icon: Building2,  labelEn: "Real Estate",   labelBn: "রিয়েল এস্টেট",       category: "Finance & Lifestyle",       categoryBn: "ফাইন্যান্স ও লাইফস্টাইল",    path: "/realestate",              external: false },
  { icon: Wallet,     labelEn: "Pay",           labelBn: "পে",                 category: "Finance & Lifestyle",       categoryBn: "ফাইন্যান্স ও লাইফস্টাইল",    path: "/pay",                     external: false },
  { icon: Briefcase,  labelEn: "Job Portal",    labelBn: "জব পোর্টাল",          category: "Finance & Lifestyle",       categoryBn: "ফাইন্যান্স ও লাইফস্টাইল",    path: "/job-portal/",             external: false },
];

const CATEGORIES = [
  { key: "Community & Publishing",  bn: "কমিউনিটি ও প্রকাশনা" },
  { key: "Shopping & Marketplace",  bn: "শপিং ও মার্কেটপ্লেস" },
  { key: "Information & Knowledge", bn: "তথ্য ও জ্ঞান" },
  { key: "Utilities",               bn: "ইউটিলিটি" },
  { key: "Entertainment",           bn: "বিনোদন" },
  { key: "Finance & Lifestyle",     bn: "ফাইন্যান্স ও লাইফস্টাইল" },
];

const ABOUT_LINKS = [
  { en: "Introduction", bn: "পরিচিতি",        path: "/about" },
  { en: "Overview",     bn: "সংক্ষিপ্ত বিবরণ", path: "/about#overview" },
  { en: "Our Purpose",  bn: "আমাদের লক্ষ্য",   path: "/about#purpose" },
];

const HELP_LINKS = [
  { en: "Help Center",          bn: "হেল্প সেন্টার",    path: "/help" },
  { en: "FAQ",                  bn: "সাধারণ প্রশ্ন",   path: "/help#faq" },
  { en: "Contact",              bn: "যোগাযোগ",          path: "/help#contact" },
];

export function ServiceMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [query, setQuery] = useState("");

  const filtered = SERVICES.filter((s) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return s.labelEn.toLowerCase().includes(q) || s.labelBn.includes(query);
  });

  const close = () => onOpenChange(false);

  const renderServiceLink = (svc: Service) => {
    const content = (
      <>
        <span className="w-7 h-7 rounded-md bg-secondary flex items-center justify-center shrink-0">
          <svc.icon className="w-4 h-4 text-muted-foreground" />
        </span>
        <span className="flex-1 text-sm font-medium">{isBn ? svc.labelBn : svc.labelEn}</span>
        <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
      </>
    );
    const cls =
      "flex items-center gap-3 px-4 py-2 rounded-md hover:bg-secondary/60 transition-colors cursor-pointer";
    return svc.external ? (
      <a key={svc.labelEn} href={svc.path} className={cls} onClick={close}>
        {content}
      </a>
    ) : (
      <Link key={svc.labelEn} to={svc.path} className={cls} onClick={close}>
        {content}
      </Link>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="flex flex-col p-0 gap-0 w-80 max-w-[90vw]"
      >
        {/* Header */}
        <SheetHeader className="px-5 pt-5 pb-4 border-b border-border shrink-0">
          <SheetTitle
            className="text-2xl font-extrabold tracking-tight leading-none"
            style={{ color: BRAND }}
          >
            SHOLOK
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground mt-1">
            {isBn ? "আপনার প্রতিদিনের সংযোগ।" : "Your everyday, connected."}
          </SheetDescription>
        </SheetHeader>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          <Accordion type="multiple" defaultValue={["services"]} className="divide-y divide-border">
            {/* About Sholok */}
            <AccordionItem value="about" className="border-0">
              <AccordionTrigger className="px-5 py-3.5 text-sm font-semibold hover:no-underline">
                {isBn ? "শোলক সম্পর্কে" : "About Sholok"}
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="flex flex-col px-2">
                  {ABOUT_LINKS.map((item) => (
                    <Link
                      key={item.en}
                      to={item.path}
                      className="flex items-center justify-between px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/60 rounded-md transition-colors"
                      onClick={close}
                    >
                      <span>{isBn ? item.bn : item.en}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </Link>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Services */}
            <AccordionItem value="services" className="border-0">
              <AccordionTrigger className="px-5 py-3.5 text-sm font-semibold hover:no-underline">
                {isBn ? "সার্ভিস" : "Services"}
              </AccordionTrigger>
              <AccordionContent className="pb-3">
                {/* Search field */}
                <div className="px-4 pb-3">
                  <label className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 bg-background focus-within:ring-1 focus-within:ring-primary/40">
                    <Search className="w-4 h-4 text-muted-foreground shrink-0" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={isBn ? "সার্ভিস খুঁজুন..." : "Find a service..."}
                      className="text-sm bg-transparent outline-none w-full text-foreground placeholder:text-muted-foreground"
                    />
                  </label>
                </div>

                {/* Category groups */}
                {filtered.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-muted-foreground text-center">
                    {isBn ? "কোনো সার্ভিস পাওয়া যায়নি।" : "No matching services."}
                  </p>
                ) : (
                  CATEGORIES.map(({ key, bn }) => {
                    const group = filtered.filter((s) => s.category === key);
                    if (!group.length) return null;
                    return (
                      <div key={key} className="mb-3">
                        <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground px-5 pb-1.5">
                          {isBn ? bn : key}
                        </h3>
                        <div className="flex flex-col px-3">
                          {group.map(renderServiceLink)}
                        </div>
                      </div>
                    );
                  })
                )}
              </AccordionContent>
            </AccordionItem>

            {/* Help */}
            <AccordionItem value="help" className="border-0">
              <AccordionTrigger className="px-5 py-3.5 text-sm font-semibold hover:no-underline">
                {isBn ? "সাহায্য" : "Help"}
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="flex flex-col px-2">
                  {HELP_LINKS.map((item) => (
                    <Link
                      key={item.en}
                      to={item.path}
                      className="flex items-center justify-between px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/60 rounded-md transition-colors"
                      onClick={close}
                    >
                      <span>{isBn ? item.bn : item.en}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </Link>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>

        {/* Footer CTA */}
        <div className="shrink-0 p-4 border-t border-border">
          <Button asChild variant="outline" className="w-full gap-1.5">
            <Link to="/services" onClick={close}>
              {isBn ? "সব সার্ভিস অন্বেষণ করুন" : "Explore all services"}
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
