import { Link } from "react-router-dom";
import {
  Coffee, BookOpen, ShoppingBag, Newspaper, Store, MapPin,
  GraduationCap, Palette, Film, Tv, Music, Languages, BookA,
  TrendingUp, Trophy, Cloud, Home, Briefcase,
  ArrowRight, ArrowUpRight, Zap, Globe, Heart,
} from "lucide-react";
import HomeHeader from "@/components/portal/HomeHeader";
import Footer from "@/components/portal/Footer";

const BRAND = "#5D0096";
const BRAND_LIGHT = "rgba(93,0,150,0.08)";

const services = [
  { icon: Coffee,       name: "Cafe",         desc: "Discover cafes, coffee shops, and places to enjoy food and drinks.",              href: "/cafe",                      external: false },
  { icon: BookOpen,     name: "Blog",         desc: "Explore articles, stories, ideas, and useful lifestyle content.",                 href: "https://blog.sholok.com",    external: true  },
  { icon: ShoppingBag,  name: "Shopping",     desc: "Browse products, discover collections, and shop online.",                        href: "https://shopping.sholok.com", external: true },
  { icon: Newspaper,    name: "News",         desc: "Stay informed with news, updates, and stories across different categories.",      href: "/news",                      external: false },
  { icon: Store,        name: "Smart Store",  desc: "Explore a smarter shopping experience and discover curated products.",            href: "/smartstore",                external: false },
  { icon: MapPin,       name: "Map",          desc: "Explore places and locations through interactive map-based discovery.",           href: "/maps",                      external: false },
  { icon: GraduationCap, name: "Knowledge",   desc: "Discover educational information, useful resources, and learning content.",      href: "/qna",                       external: false },
  { icon: Palette,      name: "Webtoon",      desc: "Explore illustrated stories and webtoon entertainment.",                         href: "/webtoon",                   external: false },
  { icon: Film,         name: "Series",       desc: "Discover series and episodic entertainment content.",                            href: "/series",                    external: false },
  { icon: Tv,           name: "TV / Videos",  desc: "Explore video content and entertainment in one place.",                          href: "/tv",                        external: false },
  { icon: Music,        name: "Music",        desc: "Discover and enjoy music content and playlists.",                                href: "/music",                     external: false },
  { icon: Languages,    name: "Translator",   desc: "Translate text and communicate easily across languages.",                        href: "/translate",                 external: false },
  { icon: BookA,        name: "Dictionary",   desc: "Explore word meanings, vocabulary, and language references.",                    href: "/dictionary",                external: false },
  { icon: TrendingUp,   name: "Finance",      desc: "Explore financial information, market data, and related services.",              href: "/finance",                   external: false },
  { icon: Trophy,       name: "Sports",       desc: "Stay updated with sports content, scores, and information.",                     href: "/sports",                    external: false },
  { icon: Cloud,        name: "Weather",      desc: "Check weather forecasts and real-time conditions.",                              href: "/weather",                   external: false },
  { icon: Home,         name: "Real Estate",  desc: "Explore property listings and real estate opportunities.",                       href: "/realestate",                external: false },
  { icon: Briefcase,    name: "Job Portal",   desc: "Discover job opportunities and career-related services.",                        href: "/job-portal",                external: false },
] as const;

const pillars = [
  {
    icon: Zap,
    title: "Discover",
    desc: "Find services and content that match your interests across categories.",
  },
  {
    icon: Globe,
    title: "Explore",
    desc: "Move freely between different experiences — all from one connected platform.",
  },
  {
    icon: Heart,
    title: "Connect",
    desc: "Access useful everyday digital experiences without switching between apps.",
  },
];

const About = () => (
  <div className="min-h-screen bg-background">
    {/* Title for SEO */}
    <title>About SHOLOK | Your Everyday, Connected</title>

    <HomeHeader />

    {/* ── Hero ─────────────────────────────────────────────────────────────── */}
    <section
      className="relative overflow-hidden"
      style={{ background: "linear-gradient(135deg, #5D0096 0%, #8B34CC 60%, #9B59B6 100%)" }}
    >
      {/* dot-grid texture */}
      <div
        className="absolute inset-0 opacity-10"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.65) 1px, transparent 0)",
          backgroundSize: "28px 28px",
        }}
      />

      <div className="relative max-w-4xl mx-auto px-5 pt-16 pb-20 sm:pt-24 sm:pb-28 text-center text-white">
        {/* S mark */}
        <div
          className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-6 font-black text-2xl"
          style={{
            background: "rgba(255,255,255,0.15)",
            backdropFilter: "blur(8px)",
            border: "1.5px solid rgba(255,255,255,0.3)",
          }}
        >
          S
        </div>

        <h1
          className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight mb-4"
          style={{ textWrap: "balance" } as React.CSSProperties}
        >
          Everything You Need,<br className="hidden sm:block" /> Connected in One Place.
        </h1>

        <p className="text-white/80 text-base sm:text-lg max-w-2xl mx-auto mb-8 leading-relaxed">
          SHOLOK brings everyday digital services together in one connected platform — shopping,
          news, entertainment, knowledge, finance, and lifestyle, all in one place.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <a
            href="#services"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold text-purple-900 bg-white hover:bg-white/90 transition-colors shadow-lg"
          >
            Explore All Services <ArrowRight className="w-4 h-4" />
          </a>
          <Link
            to="/home"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold text-white hover:bg-white/10 transition-colors border border-white/30"
          >
            Visit SHOLOK Home
          </Link>
        </div>
      </div>

      {/* wave bottom edge */}
      <div className="absolute bottom-0 left-0 right-0 overflow-hidden leading-none">
        <svg
          viewBox="0 0 1440 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full block"
          style={{ height: 48 }}
          aria-hidden="true"
        >
          <path
            d="M0 48L1440 48L1440 20C1200 48 960 4 720 20C480 36 240 0 0 20L0 48Z"
            fill="hsl(var(--background))"
          />
        </svg>
      </div>
    </section>

    {/* ── About section ───────────────────────────────────────────────────── */}
    <section className="max-w-3xl mx-auto px-5 py-14 text-center">
      <p
        className="text-xs font-bold tracking-widest uppercase mb-3"
        style={{ color: BRAND }}
      >
        About SHOLOK
      </p>
      <h2 className="text-2xl sm:text-3xl font-black text-foreground mb-4">
        One Platform. Many Possibilities.
      </h2>
      <p className="text-muted-foreground leading-relaxed text-base">
        SHOLOK is a connected digital platform designed to bring useful everyday services
        together. From shopping and news to entertainment, knowledge, finance, and lifestyle
        discovery — SHOLOK makes it easier to explore different experiences without having to
        jump between apps and websites.
      </p>
    </section>

    {/* ── Services grid ───────────────────────────────────────────────────── */}
    <section id="services" className="max-w-6xl mx-auto px-5 pb-16">
      <div className="text-center mb-10">
        <p
          className="text-xs font-bold tracking-widest uppercase mb-3"
          style={{ color: BRAND }}
        >
          Our Services
        </p>
        <h2 className="text-2xl sm:text-3xl font-black text-foreground">
          Explore Everything SHOLOK Offers
        </h2>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
        {services.map(({ icon: Icon, name, desc, href, external }) => {
          const card = (
            <div className="group relative bg-card border border-border rounded-2xl p-4 flex flex-col gap-3 h-full cursor-pointer transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 hover:border-purple-200">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors group-hover:bg-purple-100"
                style={{ backgroundColor: BRAND_LIGHT }}
              >
                <Icon
                  className="w-5 h-5 transition-colors group-hover:text-purple-700"
                  style={{ color: BRAND }}
                />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-foreground leading-snug mb-1">{name}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">{desc}</p>
              </div>
              <div
                className="flex items-center gap-1 text-xs font-semibold transition-colors"
                style={{ color: BRAND }}
              >
                <span>Explore</span>
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </div>
          );

          return external ? (
            <a
              key={name}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="block h-full"
            >
              {card}
            </a>
          ) : (
            <Link key={name} to={href} className="block h-full">
              {card}
            </Link>
          );
        })}
      </div>
    </section>

    {/* ── How SHOLOK connects everything ──────────────────────────────────── */}
    <section className="border-t border-border">
      <div className="max-w-4xl mx-auto px-5 py-14">
        <div className="text-center mb-10">
          <p
            className="text-xs font-bold tracking-widest uppercase mb-3"
            style={{ color: BRAND }}
          >
            How it works
          </p>
          <h2 className="text-2xl sm:text-3xl font-black text-foreground">
            How SHOLOK Connects Everything
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {pillars.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="flex flex-col items-center text-center p-6 rounded-2xl border border-border bg-card"
            >
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
                style={{ backgroundColor: BRAND_LIGHT }}
              >
                <Icon className="w-6 h-6" style={{ color: BRAND }} />
              </div>
              <h3 className="text-base font-bold text-foreground mb-2">{title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>

    {/* ── Final CTA ───────────────────────────────────────────────────────── */}
    <section className="max-w-6xl mx-auto px-5 pb-16">
      <div
        className="rounded-3xl px-6 py-14 text-center text-white relative overflow-hidden"
        style={{ background: "linear-gradient(135deg, #5D0096 0%, #8B34CC 100%)" }}
      >
        {/* dot-grid */}
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.5) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="relative">
          <p className="text-xs font-bold tracking-widest text-white/70 uppercase mb-3">
            Get started
          </p>
          <h2 className="text-2xl sm:text-3xl font-black mb-2">
            Your everyday, connected.
          </h2>
          <p className="text-white/80 mb-8 text-sm sm:text-base">
            Start exploring everything SHOLOK has to offer.
          </p>
          <Link
            to="/home"
            className="inline-flex items-center gap-2 px-8 py-3 rounded-full text-sm font-bold text-purple-900 bg-white hover:bg-white/90 transition-colors shadow-lg"
          >
            Explore SHOLOK <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>

    <Footer />
  </div>
);

export default About;
