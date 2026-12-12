import { useState, useRef, useEffect, useCallback } from "react";
import {
  Sparkles, Send, X, RotateCcw, Copy, ThumbsUp, ThumbsDown,
  Loader2, ChevronRight, ShoppingBag, Newspaper, BookOpen,
  Briefcase, ExternalLink, ArrowUpRight, Mic, Square,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "react-router-dom";
import { sholokAIService, AiMessage, AiResponse, SholokIntent } from "@/services/sholokAI.service";
import { universalSearchService, ProductResult, BlogPost, getProductPrice } from "@/services/universalSearch.service";
import { newsService, NewsArticle } from "@/services/news.service";

const BRAND = "#5D0096";
const BRAND_LIGHT = "#7c3aed";

// ── Suggested prompts ─────────────────────────────────────────────────────────
const SUGGESTED_EN = [
  "Find me headphones under ৳2000",
  "What's happening in Bangladesh today?",
  "Show me technology blog posts",
  "Translate 'ভালোবাসা' to English",
  "Best smartphones to buy right now",
  "Find remote software jobs",
];
const SUGGESTED_BN = [
  "১০০০ টাকার মধ্যে ভালো headphone চাই",
  "আজকের বাংলাদেশের গুরুত্বপূর্ণ খবর",
  "প্রযুক্তি বিষয়ে ভালো ব্লগ দেখাও",
  "smartphone কিনতে চাই, কোনটা ভালো?",
  "দূরবর্তী সফটওয়্যার চাকরি খুঁজছি",
  "ঢাকার কাছে ভালো ফ্ল্যাট দেখাও",
];

// ── Service icon map ──────────────────────────────────────────────────────────
const INTENT_META: Record<SholokIntent, { icon: React.ReactNode; color: string; label: string; labelBn: string }> = {
  shopping:    { icon: <ShoppingBag className="w-3.5 h-3.5" />,  color: "#f97316", label: "Shopping",    labelBn: "কেনাকাটা" },
  news:        { icon: <Newspaper className="w-3.5 h-3.5" />,    color: "#ef4444", label: "News",        labelBn: "নিউজ" },
  blog:        { icon: <BookOpen className="w-3.5 h-3.5" />,     color: "#10b981", label: "Blog",        labelBn: "ব্লগ" },
  jobs:        { icon: <Briefcase className="w-3.5 h-3.5" />,    color: "#6366f1", label: "Jobs",        labelBn: "চাকরি" },
  weather:     { icon: <span className="text-sm">🌤️</span>,       color: "#0ea5e9", label: "Weather",     labelBn: "আবহাওয়া" },
  translate:   { icon: <span className="text-sm">🌍</span>,       color: "#8b5cf6", label: "Translate",   labelBn: "অনুবাদ" },
  dictionary:  { icon: <span className="text-sm">📖</span>,       color: "#84cc16", label: "Dictionary",  labelBn: "ডিকশনারি" },
  cafe:        { icon: <span className="text-sm">☕</span>,        color: "#92400e", label: "Cafe",        labelBn: "ক্যাফে" },
  realestate:  { icon: <span className="text-sm">🏠</span>,       color: "#0d9488", label: "Real Estate", labelBn: "রিয়েল এস্টেট" },
  finance:     { icon: <span className="text-sm">📈</span>,       color: "#16a34a", label: "Finance",     labelBn: "ফাইন্যান্স" },
  videos:      { icon: <span className="text-sm">🎬</span>,       color: "#dc2626", label: "Videos",      labelBn: "ভিডিও" },
  smartstore:  { icon: <span className="text-sm">🏪</span>,       color: "#7c3aed", label: "Smart Store", labelBn: "স্মার্ট স্টোর" },
  knowledge:   { icon: <span className="text-sm">🎓</span>,       color: "#0369a1", label: "Knowledge",   labelBn: "জ্ঞান" },
  general:     { icon: <Sparkles className="w-3.5 h-3.5" />,     color: BRAND,     label: "SHOLOK AI",   labelBn: "শোলক AI" },
};

// ── Product card (mini) ───────────────────────────────────────────────────────
const MiniProductCard = ({ p }: { p: ProductResult }) => {
  const { display, original } = getProductPrice(p);
  const disc = original ? Math.round((1 - display / original) * 100) : 0;
  return (
    <a
      href={`/shopping/product/${p.slug}`}
      className="flex-shrink-0 w-36 rounded-xl border border-border bg-card overflow-hidden hover:border-primary/50 hover:shadow-md transition-all"
    >
      <div className="relative h-28 bg-secondary">
        {p.thumbnail
          ? <img src={p.thumbnail} alt={p.name} className="w-full h-full object-cover" />
          : <div className="w-full h-full flex items-center justify-center"><ShoppingBag className="w-6 h-6 opacity-20" /></div>}
        {disc > 0 && (
          <span className="absolute top-1 left-1 bg-red-500 text-white text-[9px] font-bold px-1 py-0.5 rounded">-{disc}%</span>
        )}
      </div>
      <div className="p-2">
        <p className="text-xs font-medium line-clamp-2 leading-tight mb-1">{p.name}</p>
        <p className="text-xs font-bold" style={{ color: BRAND }}>৳{display.toLocaleString()}</p>
        {original && <p className="text-[10px] text-muted-foreground line-through">৳{original.toLocaleString()}</p>}
      </div>
    </a>
  );
};

// ── News card (mini) ──────────────────────────────────────────────────────────
const MiniNewsCard = ({ article, isBn }: { article: NewsArticle; isBn: boolean }) => {
  const title = isBn ? article.title_bn : article.title_en;
  const href = newsService.articleUrl(article.slug);
  const src = newsService.getImageUrl(article.featured_image);
  return (
    <a
      href={href}
      className="flex gap-2 p-2 rounded-lg border border-border bg-card hover:bg-secondary/50 transition-colors"
    >
      {src && (
        <div className="w-16 h-14 flex-shrink-0 rounded-md overflow-hidden bg-secondary">
          <img src={src} alt="" className="w-full h-full object-cover" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium line-clamp-2 leading-snug">{title}</p>
        <p className="text-[10px] text-muted-foreground mt-1">{article.category_name}</p>
      </div>
    </a>
  );
};

// ── Blog card (mini) ──────────────────────────────────────────────────────────
const MiniBlogCard = ({ post, isBn }: { post: BlogPost; isBn: boolean }) => {
  const title = (isBn && post.titleBn) ? post.titleBn : post.title;
  const thumb = post.coverImage?.thumbnail ?? post.coverImage?.url;
  return (
    <a
      href={`https://blog.sholok.com/${post.slug}`}
      target="_blank"
      rel="noopener noreferrer"
      className="flex gap-2 p-2 rounded-lg border border-border bg-card hover:bg-secondary/50 transition-colors"
    >
      {thumb && (
        <div className="w-16 h-14 flex-shrink-0 rounded-md overflow-hidden bg-secondary">
          <img src={thumb} alt="" className="w-full h-full object-cover" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium line-clamp-2 leading-snug">{title}</p>
        {post.category && <p className="text-[10px] text-muted-foreground mt-1">{post.category}</p>}
      </div>
    </a>
  );
};

// ── Chat bubble ───────────────────────────────────────────────────────────────
interface ChatEntry {
  id: number;
  message: AiMessage;
  response?: AiResponse;
  products?: ProductResult[];
  articles?: NewsArticle[];
  blogPosts?: BlogPost[];
  loading?: boolean;
  error?: string;
  copied?: boolean;
}

const BubbleUser = ({ text }: { text: string }) => (
  <div className="flex justify-end">
    <div
      className="max-w-[80%] px-4 py-2.5 rounded-2xl rounded-tr-sm text-white text-sm leading-relaxed"
      style={{ backgroundColor: BRAND }}
    >
      {text}
    </div>
  </div>
);

const BubbleAI = ({
  entry,
  isBn,
  onCopy,
  onFeedback,
}: {
  entry: ChatEntry;
  isBn: boolean;
  onCopy: (id: number, text: string) => void;
  onFeedback: (id: number, type: "up" | "down") => void;
}) => {
  const r = entry.response;
  const meta = r ? INTENT_META[r.intent] : INTENT_META.general;

  return (
    <div className="flex gap-2.5">
      {/* AI avatar */}
      <div
        className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-white mt-0.5"
        style={{ backgroundColor: BRAND }}
      >
        <Sparkles className="w-3.5 h-3.5" />
      </div>

      <div className="flex-1 min-w-0">
        {/* Loading */}
        {entry.loading && (
          <div className="flex items-center gap-2 py-2 text-muted-foreground text-sm">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isBn ? "SHOLOK AI ভাবছে…" : "SHOLOK AI is thinking…"}</span>
          </div>
        )}

        {/* Error */}
        {entry.error && (
          <div className="text-sm text-red-500 bg-red-50 dark:bg-red-950/30 rounded-xl px-4 py-3">
            {entry.error}
          </div>
        )}

        {/* Answer */}
        {r && !entry.loading && (
          <>
            {/* Intent badge */}
            <div className="flex items-center gap-1.5 mb-2">
              <span
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full text-white"
                style={{ backgroundColor: meta.color }}
              >
                {meta.icon}
                {isBn ? meta.labelBn : meta.label}
              </span>
            </div>

            {/* Text answer */}
            <div className="bg-secondary rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-foreground whitespace-pre-wrap">
              {r.answer}
            </div>

            {/* Products horizontal scroll */}
            {entry.products && entry.products.length > 0 && (
              <div className="mt-3">
                <p className="text-xs text-muted-foreground mb-2 font-medium">
                  {isBn ? "পণ্য খুঁজে পাওয়া গেছে:" : "Products found:"}
                </p>
                <div className="flex gap-2 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
                  {entry.products.slice(0, 6).map(p => (
                    <MiniProductCard key={p._id} p={p} />
                  ))}
                  <a
                    href={`/search?q=${encodeURIComponent(r.searchQuery)}`}
                    className="flex-shrink-0 w-20 rounded-xl border border-dashed border-border flex flex-col items-center justify-center gap-1 text-[10px] text-muted-foreground hover:text-primary hover:border-primary transition-colors p-2 text-center"
                  >
                    <ChevronRight className="w-4 h-4" />
                    {isBn ? "সব দেখুন" : "View all"}
                  </a>
                </div>
              </div>
            )}

            {/* News list */}
            {entry.articles && entry.articles.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-xs text-muted-foreground font-medium">
                  {isBn ? "সংবাদ:" : "News:"}
                </p>
                {entry.articles.slice(0, 4).map(a => (
                  <MiniNewsCard key={a.id} article={a} isBn={isBn} />
                ))}
              </div>
            )}

            {/* Blog list */}
            {entry.blogPosts && entry.blogPosts.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-xs text-muted-foreground font-medium">
                  {isBn ? "ব্লগ পোস্ট:" : "Blog posts:"}
                </p>
                {entry.blogPosts.slice(0, 3).map(p => (
                  <MiniBlogCard key={p._id} post={p} isBn={isBn} />
                ))}
              </div>
            )}

            {/* Service link */}
            {r.serviceUrl && (
              <div className="mt-2">
                {r.serviceUrl.startsWith("http") ? (
                  <a
                    href={r.serviceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    style={{ color: meta.color }}
                  >
                    {isBn ? "আরও দেখুন" : "Explore more"}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <Link
                    to={r.serviceUrl}
                    className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    style={{ color: meta.color }}
                  >
                    {isBn ? "আরও দেখুন" : "Explore more"}
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
            )}

            {/* Action row */}
            <div className="flex items-center gap-3 mt-2">
              <button
                onClick={() => onCopy(entry.id, r.answer)}
                className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
              >
                <Copy className="w-3 h-3" />
                {entry.copied ? (isBn ? "কপি হয়েছে!" : "Copied!") : (isBn ? "কপি করুন" : "Copy")}
              </button>
              <button
                onClick={() => onFeedback(entry.id, "up")}
                className="text-muted-foreground hover:text-green-500 transition-colors"
              >
                <ThumbsUp className="w-3 h-3" />
              </button>
              <button
                onClick={() => onFeedback(entry.id, "down")}
                className="text-muted-foreground hover:text-red-500 transition-colors"
              >
                <ThumbsDown className="w-3 h-3" />
              </button>
            </div>

            {/* Follow-up suggestions */}
            {r.followUpSuggestions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.followUpSuggestions.map((s, i) => (
                  <button
                    key={i}
                    className="text-[11px] px-2.5 py-1 rounded-full border border-border bg-background hover:border-primary/50 hover:bg-secondary transition-colors text-foreground"
                    onClick={() => {
                      (document.getElementById("sholok-ai-input") as HTMLInputElement | null)?.focus();
                      const ev = new CustomEvent("ai-suggestion", { detail: s });
                      document.dispatchEvent(ev);
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

// ── Main AIMode component ─────────────────────────────────────────────────────
const AIMode = ({ defaultOpen = false }: { defaultOpen?: boolean }) => {
  const { language } = useLanguage();
  const isBn = language === "BN";

  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [input, setInput] = useState("");
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(0);

  const suggested = isBn ? SUGGESTED_BN : SUGGESTED_EN;

  // Scroll to bottom
  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [chat]);

  // Listen for suggestion clicks from bubbles
  useEffect(() => {
    const handler = (e: Event) => {
      const suggestion = (e as CustomEvent<string>).detail;
      setInput(suggestion);
      inputRef.current?.focus();
    };
    document.addEventListener("ai-suggestion", handler);
    return () => document.removeEventListener("ai-suggestion", handler);
  }, []);

  // Open on defaultOpen change
  useEffect(() => {
    if (defaultOpen) setIsOpen(true);
  }, [defaultOpen]);

  const getHistory = useCallback((): AiMessage[] => {
    return chat.flatMap(e => {
      const msgs: AiMessage[] = [e.message];
      if (e.response) {
        msgs.push({ role: "assistant", content: e.response.answer, timestamp: e.id });
      }
      return msgs;
    });
  }, [chat]);

  const fetchSideData = async (response: AiResponse) => {
    const q = response.searchQuery;
    const side: { products?: ProductResult[]; articles?: NewsArticle[]; blogPosts?: BlogPost[] } = {};

    if (response.intent === "shopping" || response.intent === "smartstore") {
      try {
        const r = await universalSearchService.search(q, 8);
        side.products = r.products.slice(0, 6);
      } catch { /* ignore */ }
    }

    if (response.intent === "news") {
      try {
        const r = await newsService.getNews({ page: 1, limit: 5 });
        side.articles = r.articles;
      } catch { /* ignore */ }
    }

    if (response.intent === "blog" || response.intent === "knowledge") {
      try {
        const res = await fetch(`https://blog.sholok.com/api/posts?limit=4&status=published&search=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          side.blogPosts = Array.isArray(data.posts) ? data.posts : (Array.isArray(data) ? data : []);
        }
      } catch { /* ignore */ }
    }

    return side;
  };

  const submit = useCallback(async (query: string) => {
    const q = query.trim();
    if (!q || loading) return;

    setInput("");
    setLoading(true);

    const id = ++idRef.current;
    const userMsg: AiMessage = { role: "user", content: q, timestamp: id };
    const entry: ChatEntry = { id, message: userMsg, loading: true };
    setChat(prev => [...prev, entry]);

    try {
      const history = getHistory();
      const response = await sholokAIService.chat(history, q);
      const sideData = await fetchSideData(response);

      setChat(prev => prev.map(e =>
        e.id === id
          ? { ...e, response, loading: false, ...sideData }
          : e
      ));
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Unknown error";
      setChat(prev => prev.map(e =>
        e.id === id
          ? { ...e, loading: false, error: isBn ? `ত্রুটি হয়েছে: ${errMsg}` : `Error: ${errMsg}` }
          : e
      ));
    } finally {
      setLoading(false);
    }
  }, [loading, getHistory, isBn]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(input); }
  };

  const clearChat = () => {
    if (chat.length === 0 || !confirm(isBn ? "সব কথোপকথন মুছে ফেলবেন?" : "Clear all conversation?")) return;
    setChat([]);
  };

  const copyAnswer = (id: number, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setChat(prev => prev.map(e => e.id === id ? { ...e, copied: true } : e));
    setTimeout(() => setChat(prev => prev.map(e => e.id === id ? { ...e, copied: false } : e)), 2000);
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4">
      {/* Toggle button */}
      {!isOpen && (
        <button
          onClick={() => { setIsOpen(true); setTimeout(() => inputRef.current?.focus(), 100); }}
          className="flex items-center gap-2 mx-auto mt-2.5 px-4 py-1.5 rounded-full text-xs font-semibold text-white transition-all hover:opacity-90 shadow-sm"
          style={{ background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_LIGHT} 100%)` }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {isBn ? "AI মোড — বুদ্ধিমান অনুসন্ধান" : "AI Mode — Intelligent Search"}
        </button>
      )}

      {/* Panel */}
      {isOpen && (
        <div className="mt-3 rounded-2xl border border-border bg-card shadow-xl overflow-hidden">
          {/* Header */}
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_LIGHT} 100%)` }}
          >
            <div className="flex items-center gap-2 text-white">
              <Sparkles className="w-4 h-4" />
              <span className="font-bold text-sm">SHOLOK AI</span>
              <span className="text-xs text-white/70">
                {isBn ? "বুদ্ধিমান সহকারী" : "Your intelligent gateway"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {chat.length > 0 && (
                <button
                  onClick={clearChat}
                  className="text-white/70 hover:text-white transition-colors"
                  title={isBn ? "কথোপকথন মুছুন" : "Clear conversation"}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="text-white/70 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages area */}
          <div
            ref={messagesRef}
            className="overflow-y-auto px-4 py-4 space-y-5"
            style={{ maxHeight: "min(480px, 60vh)", minHeight: chat.length === 0 ? 0 : 200 }}
          >
            {/* Welcome + suggested prompts */}
            {chat.length === 0 && (
              <div>
                <div className="text-center py-4">
                  <div
                    className="w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-3"
                    style={{ background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_LIGHT} 100%)` }}
                  >
                    <Sparkles className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-bold text-base text-foreground">
                    {isBn ? "SHOLOK AI-তে স্বাগতম!" : "Welcome to SHOLOK AI!"}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isBn
                      ? "কেনাকাটা, খবর, ব্লগ, চাকরি — যা চান জিজ্ঞেস করুন।"
                      : "Ask anything — search, discover, compare, learn or get things done."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 justify-center">
                  {suggested.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => submit(s)}
                      className="text-xs px-3 py-1.5 rounded-full border border-border bg-background hover:border-primary/50 hover:bg-secondary transition-colors text-foreground"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Chat entries */}
            {chat.map(entry => (
              <div key={entry.id} className="space-y-3">
                <BubbleUser text={entry.message.content} />
                <BubbleAI
                  entry={entry}
                  isBn={isBn}
                  onCopy={copyAnswer}
                  onFeedback={(id, type) => console.log("feedback", id, type)}
                />
              </div>
            ))}
          </div>

          {/* Input */}
          <div className="border-t border-border px-3 py-3">
            <div className="flex items-center gap-2 bg-background rounded-xl border border-border px-3 py-2 focus-within:border-primary/50 transition-colors">
              <input
                id="sholok-ai-input"
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={isBn
                  ? "কিছু জিজ্ঞেস করুন — বাংলা বা ইংরেজিতে…"
                  : "Ask anything in Bangla or English…"}
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                disabled={loading}
                autoComplete="off"
              />
              {loading ? (
                <button
                  onClick={() => setLoading(false)}
                  className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center bg-red-100 text-red-500 hover:bg-red-200 transition-colors"
                  title="Stop"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
              ) : (
                <button
                  onClick={() => submit(input)}
                  disabled={!input.trim()}
                  className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-white transition-all disabled:opacity-30"
                  style={{ backgroundColor: BRAND }}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground text-center mt-2">
              {isBn
                ? "AI উত্তর সবসময় সঠিক নাও হতে পারে। গুরুত্বপূর্ণ সিদ্ধান্তে যাচাই করুন।"
                : "AI answers may not always be accurate. Verify important decisions."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default AIMode;
