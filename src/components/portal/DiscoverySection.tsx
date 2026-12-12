import { useState, useEffect, useCallback } from "react";
import { ChevronDown } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const BLOG_BASE = "https://blog.sholok.com";
const NEWS_API_BASE = "/news-api/public";
const BRAND_RED = "#ef4444";
const PAGE_SIZE = 6;

type Category =
  | "For You"
  | "Technology"
  | "News"
  | "Webtoon"
  | "Fashion & Beauty"
  | "Living"
  | "Food"
  | "Books"
  | "Knowledge"
  | "Health"
  | "Home & Lifestyle";

const CATEGORIES: Category[] = [
  "For You",
  "Technology",
  "News",
  "Webtoon",
  "Fashion & Beauty",
  "Living",
  "Food",
  "Books",
  "Knowledge",
  "Health",
  "Home & Lifestyle",
];

const CAT_BN: Record<Category, string> = {
  "For You": "আপনার জন্য",
  "Technology": "প্রযুক্তি",
  "News": "সংবাদ",
  "Webtoon": "ওয়েবটুন",
  "Fashion & Beauty": "ফ্যাশন ও সৌন্দর্য",
  "Living": "জীবনযাপন",
  "Food": "খাবার",
  "Books": "বই",
  "Knowledge": "জ্ঞান",
  "Health": "স্বাস্থ্য",
  "Home & Lifestyle": "ঘর ও জীবনযাত্রা",
};

interface Story {
  id: number | string;
  title: string;
  titleBn?: string;
  image: string;
  category: Category;
  source: string;
  time: string;
  href: string;
  isDemo?: boolean;
}

// Demo editorial content — clearly identified as editorial/curated
const DEMO_STORIES: Story[] = [
  {
    id: "d1",
    title: "A greener skyline: Dhaka's next chapter",
    titleBn: "সবুজ ঢাকার পরবর্তী অধ্যায়",
    image: "https://images.unsplash.com/photo-1486325212027-8081e485255e?w=600&h=400&fit=crop&q=80",
    category: "News",
    source: "SHOLOK Editorial",
    time: "2 hours ago",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d2",
    title: "Small changes. A more beautiful everyday.",
    titleBn: "ছোট পরিবর্তন। আরও সুন্দর প্রতিদিন।",
    image: "https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?w=600&h=400&fit=crop&q=80",
    category: "Living",
    source: "SHOLOK Editorial",
    time: "3 hours ago",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d3",
    title: "The art of a home that feels like you",
    titleBn: "আপনার মতো একটি ঘরের শিল্প",
    image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=400&fit=crop&q=80",
    category: "Home & Lifestyle",
    source: "SHOLOK Editorial",
    time: "4 hours ago",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d4",
    title: "A quieter world, one playlist at a time",
    titleBn: "একটি প্লেলিস্টে একটি শান্ত পৃথিবী",
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&h=400&fit=crop&q=80",
    category: "Technology",
    source: "SHOLOK Editorial",
    time: "1 hour ago",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d5",
    title: "Your weekend guide to the city",
    titleBn: "শহরে আপনার সপ্তাহান্ত গাইড",
    image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=600&h=400&fit=crop&q=80",
    category: "Food",
    source: "SHOLOK Editorial",
    time: "5 hours ago",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d6",
    title: "Designing a slower, happier morning",
    titleBn: "ধীর ও সুখী সকালের নকশা",
    image: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&h=400&fit=crop&q=80",
    category: "Health",
    source: "SHOLOK Editorial",
    time: "6 hours ago",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d7",
    title: "Stories worth making time for",
    titleBn: "সময় দেওয়ার যোগ্য গল্প",
    image: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600&h=400&fit=crop&q=80",
    category: "Books",
    source: "SHOLOK Editorial",
    time: "Today",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d8",
    title: "Creators bringing new worlds to life",
    titleBn: "নতুন পৃথিবী তৈরির স্রষ্টারা",
    image: "https://images.unsplash.com/photo-1612036782180-6f0b6cd846fe?w=600&h=400&fit=crop&q=80",
    category: "Webtoon",
    source: "SHOLOK Editorial",
    time: "Today",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d9",
    title: "A thoughtful approach to everyday style",
    titleBn: "দৈনন্দিন স্টাইলের প্রতি সচেতন দৃষ্টিভঙ্গি",
    image: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=600&h=400&fit=crop&q=80",
    category: "Fashion & Beauty",
    source: "SHOLOK Editorial",
    time: "Today",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
  {
    id: "d10",
    title: "Why green spaces make cities better",
    titleBn: "কেন সবুজ স্থান শহরকে আরও ভালো করে",
    image: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=600&h=400&fit=crop&q=80",
    category: "Knowledge",
    source: "SHOLOK Editorial",
    time: "Today",
    href: `${BLOG_BASE}`,
    isDemo: true,
  },
];

function mapBlogToCategory(catName: string): Category | null {
  const c = catName.toLowerCase();
  if (c.includes("tech") || c.includes("প্রযুক্তি")) return "Technology";
  if (c.includes("news") || c.includes("সংবাদ") || c.includes("national") || c.includes("politics")) return "News";
  if (c.includes("webtoon") || c.includes("comic")) return "Webtoon";
  if (c.includes("fashion") || c.includes("beauty") || c.includes("style") || c.includes("ফ্যাশন")) return "Fashion & Beauty";
  if (c.includes("living") || c.includes("lifestyle") || c.includes("জীবন")) return "Living";
  if (c.includes("food") || c.includes("recipe") || c.includes("খাবার") || c.includes("রান্না")) return "Food";
  if (c.includes("book") || c.includes("বই") || c.includes("read")) return "Books";
  if (c.includes("knowledge") || c.includes("education") || c.includes("জ্ঞান") || c.includes("learn")) return "Knowledge";
  if (c.includes("health") || c.includes("স্বাস্থ্য") || c.includes("wellness")) return "Health";
  if (c.includes("home") || c.includes("decor") || c.includes("ঘর")) return "Home & Lifestyle";
  return null;
}

function timeAgo(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "";
  const diff = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diff < 1) return "Just now";
  if (diff < 60) return `${diff}m ago`;
  const h = Math.floor(diff / 60);
  if (h < 24) return `${h} hours ago`;
  const days = Math.floor(h / 24);
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

async function fetchNewsStories(): Promise<Story[]> {
  try {
    const r = await fetch(`${NEWS_API_BASE}/news?limit=12&page=1`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const data = await r.json();
    const arr = data.articles ?? [];
    if (!Array.isArray(arr) || arr.length === 0) return [];
    return arr.map((a: Record<string, unknown>) => ({
      id: a.id as number,
      title: (a.title_en || a.title_bn || "") as string,
      titleBn: a.title_bn as string | undefined,
      image: (a.featured_image || "") as string,
      category: "News" as Category,
      source: (a.source_name || "Sholok News") as string,
      time: timeAgo(a.publish_at as string) || "Recently",
      href: `/news/article/${a.slug as string}`,
      isDemo: false,
    }));
  } catch {
    return [];
  }
}

async function fetchBlogStories(): Promise<Story[]> {
  const paths = [
    "/api/posts?limit=20&status=published",
    "/api/posts?limit=20",
  ];
  for (const path of paths) {
    try {
      const r = await fetch(`${BLOG_BASE}${path}`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) continue;
      const data = await r.json();
      const arr = Array.isArray(data) ? data : (data.posts ?? data.data ?? data.articles ?? []);
      if (!Array.isArray(arr) || arr.length === 0) continue;
      const stories: Story[] = arr.map((p: Record<string, unknown>, i: number) => {
        const catObj = p.category as Record<string, unknown> | undefined;
        const catName =
          (catObj?.name_en as string) ||
          (catObj?.nameEn as string) ||
          (p.category_name_en as string) ||
          (p.category_name as string) ||
          "";
        const img = (p.featuredImage || p.featured_image) as string | null | undefined;
        const dateStr = (p.publishedAt || p.published_at || p.createdAt || p.created_at) as string | undefined;
        return {
          id: (p.id as number) ?? i,
          title: (p.titleEn || p.title_en || p.title) as string,
          titleBn: (p.titleBn || p.title_bn) as string | undefined,
          image: img ? (img.startsWith("http") ? img : `${BLOG_BASE}${img}`) : "",
          category: (mapBlogToCategory(catName) ?? "News") as Category,
          source: "SHOLOK Blog",
          time: timeAgo(dateStr) || "Recently",
          href: `${BLOG_BASE}/${p.slug as string}`,
          isDemo: false,
        };
      });
      return stories;
    } catch {}
  }
  return [];
}

const DiscoverySection = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";

  const [activeCategory, setActiveCategory] = useState<Category>("For You");
  const [blogStories, setBlogStories] = useState<Story[]>([]);
  const [newsStories, setNewsStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    Promise.all([fetchBlogStories(), fetchNewsStories()])
      .then(([blog, news]) => {
        setBlogStories(blog);
        setNewsStories(news);
      })
      .finally(() => setLoading(false));
  }, []);

  const allStories = useCallback((): Story[] => {
    // Use real news stories for News category; blog + demo for everything else
    const combined = [...newsStories, ...blogStories];
    // Fill in demo stories for categories not covered by real content
    const coveredCategories = new Set(combined.map(s => s.category));
    for (const demo of DEMO_STORIES) {
      if (!coveredCategories.has(demo.category)) {
        combined.push(demo);
        coveredCategories.add(demo.category);
      }
    }
    for (const demo of DEMO_STORIES) {
      if (demo.category !== "News" && !combined.find(s => s.id === demo.id)) {
        combined.push(demo);
      }
    }
    return combined;
  }, [blogStories, newsStories]);

  const getFiltered = useCallback((): Story[] => {
    const all = allStories();
    if (activeCategory === "For You") return all;
    return all.filter(s => s.category === activeCategory);
  }, [activeCategory, allStories]);

  const filtered = getFiltered();
  const displayCount = expanded ? Math.min(filtered.length, PAGE_SIZE * 2) : PAGE_SIZE;
  const displayed = filtered.slice(0, displayCount);
  const hasMore = filtered.length > displayCount;

  const skeletonCards = Array.from({ length: 6 });

  return (
    <div className="w-full bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-0">
        <h2 className="text-lg font-bold text-foreground">
          {isBn ? "কিছু ভালো আবিষ্কার করুন" : "Discover something good"}
        </h2>
        <span className="text-xs font-medium" style={{ color: BRAND_RED }}>
          {isBn ? "আপনার প্রতিদিনের জন্য কিউরেটেড" : "Curated for your everyday"}
        </span>
      </div>

      {/* Category tabs */}
      <div
        className="flex items-center border-b border-border mt-4 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
        role="tablist"
        aria-label={isBn ? "বিষয়বস্তুর বিভাগ" : "Content categories"}
      >
        {CATEGORIES.map(cat => {
          const isActive = activeCategory === cat;
          return (
            <button
              key={cat}
              role="tab"
              aria-selected={isActive}
              onClick={() => { setActiveCategory(cat); setExpanded(false); }}
              className="flex-shrink-0 px-4 h-11 text-xs font-medium transition-colors whitespace-nowrap relative"
              style={{
                color: isActive ? BRAND_RED : undefined,
                borderBottom: isActive ? `2px solid ${BRAND_RED}` : "2px solid transparent",
                marginBottom: "-1px",
              }}
            >
              {isBn ? CAT_BN[cat] : cat}
            </button>
          );
        })}
      </div>

      {/* Grid */}
      <div className="p-5">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-5">
            {skeletonCards.map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="w-full rounded-lg bg-secondary" style={{ aspectRatio: "3/2" }} />
                <div className="mt-2 h-2.5 bg-secondary rounded w-1/4" />
                <div className="mt-2 h-3 bg-secondary rounded w-full" />
                <div className="mt-1 h-3 bg-secondary rounded w-3/4" />
                <div className="mt-2 h-2.5 bg-secondary rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : displayed.length === 0 ? (
          <div className="text-center py-10 text-sm text-muted-foreground">
            {isBn ? "এই বিভাগে কোনো বিষয়বস্তু পাওয়া যায়নি।" : "No content available in this category."}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-5">
            {displayed.map(story => {
              const title = isBn && story.titleBn ? story.titleBn : story.title;
              return (
                <article key={story.id} className="min-w-0">
                  <a
                    href={story.href}
                    target={story.category === "News" ? "_self" : "_blank"}
                    rel={story.category === "News" ? undefined : "noopener noreferrer"}
                    className="block group"
                  >
                    {story.image ? (
                      <img
                        src={story.image}
                        alt={title}
                        loading="lazy"
                        className="w-full object-cover rounded-lg"
                        style={{ aspectRatio: "3/2" }}
                        onError={e => {
                          const target = e.currentTarget;
                          target.style.display = "none";
                          const placeholder = target.nextElementSibling as HTMLElement | null;
                          if (placeholder) placeholder.style.display = "flex";
                        }}
                      />
                    ) : null}
                    {/* Fallback placeholder */}
                    <div
                      className="w-full rounded-lg bg-secondary items-center justify-center"
                      style={{
                        aspectRatio: "3/2",
                        display: story.image ? "none" : "flex",
                      }}
                    />
                    <span
                      className="block mt-2 text-[10px] font-semibold uppercase tracking-wide"
                      style={{ color: BRAND_RED }}
                    >
                      {isBn ? CAT_BN[story.category] : story.category}
                    </span>
                    <h3 className="mt-1 text-xs font-semibold leading-snug line-clamp-2 text-foreground group-hover:text-primary transition-colors">
                      {title}
                    </h3>
                    <span className="mt-1 block text-[10px] text-muted-foreground">
                      {story.source}
                      {story.time ? ` · ${story.time}` : ""}
                      {story.isDemo ? " · Editorial" : ""}
                    </span>
                  </a>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Divider */}
      <div className="border-t border-border mx-5" />

      {/* Expand More / Show Less */}
      {!loading && (
        <div className="flex justify-center py-4">
          {hasMore || expanded ? (
            <button
              onClick={() => setExpanded(prev => !prev)}
              className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors px-4 py-2"
            >
              {expanded
                ? (isBn ? "কম দেখুন" : "Show Less")
                : (isBn ? "আরও দেখুন" : "Expand More")}
              <ChevronDown
                className="w-4 h-4 transition-transform duration-200"
                style={{ transform: expanded ? "rotate(180deg)" : "none" }}
              />
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default DiscoverySection;
