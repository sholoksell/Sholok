import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";
import { newsService, NewsArticle, getCategoryColor, formatRelativeTime } from "@/services/news.service";

const TABS_BN = ["জাতীয়","রাজনীতি","ব্যবসা","বিশ্ব","স্বাস্থ্য","খেলাধুলা","বিনোদন","জীবনধারা"];
const TABS_EN = ["National","Politics","Business","World","Health","Sports","Entertainment","Lifestyle"];
const CAT_SLUGS = ["national","politics","business","world","health","sports","entertainment","lifestyle"];

function NewsImg({ article }: { article: NewsArticle }) {
  const [err, setErr] = useState(false);
  const src = newsService.getImageUrl(article.featured_image);
  if (!src || err) return (
    <div style={{width:"100%",height:"100%",background:"hsl(var(--secondary))",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,color:"hsl(var(--muted-foreground))",fontWeight:700}}>
      {article.category_name?.slice(0,2).toUpperCase() ?? "NW"}
    </div>
  );
  return <img src={src} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}} onError={() => setErr(true)} loading="lazy" />;
}

function NewsSkeleton() {
  const pulse = {background:"hsl(var(--secondary))",borderRadius:4,animation:"pulse 1.6s ease-in-out infinite"} as React.CSSProperties;
  return (
    <div className="news-grid-portal">
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.45}}`}</style>
      <div className="news-lead-col">
        <div style={{...pulse,aspectRatio:"1.85",maxHeight:215,borderRadius:6,marginBottom:10}} />
        <div style={{...pulse,height:11,width:"45%",marginBottom:8}} />
        <div style={{...pulse,height:19,marginBottom:4}} />
        <div style={{...pulse,height:19,width:"80%",marginBottom:8}} />
        <div style={{...pulse,height:11,width:"30%"}} />
      </div>
      <div className="news-tiles-col">
        {[0,1,2,3].map(i => (
          <div key={i} className="news-tile-portal" style={{alignItems:"flex-start"}}>
            <div style={{...pulse,width:76,height:62,borderRadius:6,flexShrink:0}} />
            <div style={{flex:1,minWidth:0}}>
              <div style={{...pulse,height:10,width:"40%",marginBottom:6}} />
              <div style={{...pulse,height:12,marginBottom:4}} />
              <div style={{...pulse,height:12,width:"70%",marginBottom:6}} />
              <div style={{...pulse,height:10,width:"30%"}} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SourceBadge({ name }: { name: string | null }) {
  if (!name) return null;
  return (
    <span style={{
      display:"inline-block",fontSize:10,fontWeight:600,padding:"2px 7px",
      borderRadius:3,background:"rgba(93,0,150,.08)",color:"#5D0096",
      border:"1px solid rgba(93,0,150,.18)",letterSpacing:.2,marginTop:4
    }}>{name}</span>
  );
}

function ArticleLink({ article, children, style }: { article: NewsArticle; children: React.ReactNode; style?: React.CSSProperties }) {
  const href = article.source_url || newsService.articleUrl(article.slug);
  if (article.source_url) {
    return <a href={href} target="_blank" rel="noopener noreferrer" style={{textDecoration:"none",color:"inherit",...style}}>{children}</a>;
  }
  return <Link to={href} style={{textDecoration:"none",color:"inherit",...style}}>{children}</Link>;
}

export function FeaturedNews() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [tab, setTab] = useState(0);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [leadHov, setLeadHov] = useState(false);
  const [tileHov, setTileHov] = useState(-1);

  useEffect(() => {
    setLoading(true);
    setError(false);
    const slug = CAT_SLUGS[tab];
    newsService.getNews({ category: slug, limit: 5 })
      .then(r => { setArticles(Array.isArray(r.articles) ? r.articles : []); setLoading(false); })
      .catch(() => { setArticles([]); setLoading(false); setError(true); });
  }, [tab]);

  const lead = articles[0];
  const rest = articles.slice(1, 5);
  const catColor = getCategoryColor(CAT_SLUGS[tab]);

  return (
    <section className="portal-panel" aria-label={isBn ? "আজকের খবর" : "Today's news"}>
      <div className="tabs-bar">
        {TABS_BN.map((bn, i) => (
          <button key={i} data-active={tab === i ? "true" : undefined} onClick={() => setTab(i)}>
            {isBn ? bn : TABS_EN[i]}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{padding:"16px 16px 0"}}><NewsSkeleton /></div>
      ) : error || !lead ? (
        <div style={{padding:"40px 20px",textAlign:"center"}}>
          <div style={{fontSize:36,marginBottom:10}}>📰</div>
          <p style={{fontSize:13,color:"hsl(var(--muted-foreground))"}}>
            {error ? (isBn ? "খবর লোড করা যায়নি" : "Could not load news") : (isBn ? "কোনো খবর পাওয়া যায়নি" : "No articles found")}
          </p>
        </div>
      ) : (
        <div className="news-grid-portal">
          <div className="news-lead-col">
            <ArticleLink article={lead} style={{display:"block"}}>
              <div style={{overflow:"hidden",borderRadius:6,aspectRatio:"1.85",maxHeight:215,background:"hsl(var(--secondary))",position:"relative"}}
                onMouseEnter={() => setLeadHov(true)} onMouseLeave={() => setLeadHov(false)}>
                <div style={{width:"100%",height:"100%",transform:leadHov?"scale(1.04)":"scale(1)",transition:"transform .35s ease"}}>
                  <NewsImg article={lead} />
                </div>
                <span style={{position:"absolute",bottom:8,left:8,background:catColor,color:"#fff",fontSize:10,fontWeight:700,padding:"3px 8px",borderRadius:4,letterSpacing:.3}}>
                  {isBn ? TABS_BN[tab] : TABS_EN[tab]}
                </span>
              </div>
              <div style={{marginTop:10}}>
                <SourceBadge name={lead.source_name} />
                <h2 className="news-title-portal" style={{fontSize:19,lineHeight:1.4,margin:"6px 0"}}>
                  {isBn ? (lead.title_bn || lead.title_en) : lead.title_en}
                </h2>
                {(lead.summary_en || lead.summary_bn) && (
                  <p className="news-summary-portal">
                    {isBn ? (lead.summary_bn || lead.summary_en || "") : (lead.summary_en || "")}
                  </p>
                )}
                <span className="news-time-portal">{formatRelativeTime(lead.publish_at, language)}</span>
              </div>
            </ArticleLink>
          </div>

          <div className="news-tiles-col">
            {rest.map((a, i) => (
              <ArticleLink key={a.id} article={a} style={{display:"flex"}}>
                <div className="news-tile-portal"
                  onMouseEnter={() => setTileHov(i)} onMouseLeave={() => setTileHov(-1)}
                  style={{display:"flex",width:"100%",background:tileHov===i?"hsl(var(--secondary))":"transparent",borderRadius:6,transition:"background .15s",padding:"4px 0"}}>
                  <div className="news-thumb-portal" style={{overflow:"hidden",borderRadius:6,flexShrink:0}}>
                    <div style={{width:"100%",height:"100%",transform:tileHov===i?"scale(1.07)":"scale(1)",transition:"transform .3s ease"}}>
                      <NewsImg article={a} />
                    </div>
                  </div>
                  <div style={{minWidth:0,paddingLeft:4}}>
                    <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:3}}>
                      <span style={{width:7,height:7,borderRadius:"50%",background:catColor,flexShrink:0,display:"inline-block"}} />
                      <span style={{fontSize:10,fontWeight:600,color:catColor}}>{a.category_name}</span>
                    </div>
                    <h2 className="news-title-portal">{isBn ? (a.title_bn || a.title_en) : a.title_en}</h2>
                    <div style={{display:"flex",alignItems:"center",gap:6,marginTop:3}}>
                      {a.source_name && <span style={{fontSize:9,color:"hsl(var(--muted-foreground))",fontWeight:600}}>{a.source_name}</span>}
                      <span className="news-time-portal" style={{fontSize:10}}>{formatRelativeTime(a.publish_at, language)}</span>
                    </div>
                  </div>
                </div>
              </ArticleLink>
            ))}
          </div>
        </div>
      )}

      <div className="section-foot-portal">
        <Link to="/news" style={{color:"hsl(var(--primary))",fontSize:11,fontWeight:600,textDecoration:"none"}}>
          {isBn ? "সব খবর দেখুন →" : "View all news →"}
        </Link>
      </div>
    </section>
  );
}

export function ShoppingPanel() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const MAIN_TABS_EN = ["Category Picks","Trending Now","Shopping","Benefits","Shopping Live"];
  const MAIN_TABS_BN = ["ক্যাটাগরি পিকস","ট্রেন্ডিং নাউ","শপিং","বেনিফিটস","শপিং লাইভ"];
  const CAT_EN = ["All","Women's Clothing","Men's Clothing","Beauty & Makeup","Fashion & Lifestyle"];
  const CAT_BN = ["সব","মহিলা পোশাক","পুরুষ পোশাক","বিউটি ও মেকআপ","ফ্যাশন ও লাইফস্টাইল"];
  const CAT_SEARCH = ["","lawn","chiffon","embroidered","silk"];
  const [mainTab, setMainTab] = useState(0);
  const [catTab, setCatTab] = useState(0);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [sortOrder, setSortOrder] = useState<"recommended"|"price_asc"|"top_rated">("recommended");
  const PER_PAGE = 4;

  useEffect(() => {
    setLoading(true); setPage(1);
    const params = new URLSearchParams({ limit: "16" });
    const kw = CAT_SEARCH[catTab]; if (kw) params.set("search", kw);
    if (mainTab === 1) params.set("sort", "newest");
    if (mainTab === 3) params.set("featured", "true");
    if (mainTab === 4) { params.set("featured", "true"); params.set("sort", "newest"); }
    fetch(`https://sholok.com/api/products/public?${params.toString()}`, { cache: "no-store" })
      .then(r => r.json())
      .then((data: any) => {
        const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : [];
        if (sortOrder === "price_asc") list.sort((a,b) => Number(a.salePrice||a.price||0) - Number(b.salePrice||b.price||0));
        else if (sortOrder === "top_rated") list.sort((a,b) => Number(b.featured||0) - Number(a.featured||0));
        setProducts(list); setTotalPages(Math.max(1, Math.ceil(list.length / PER_PAGE)));
      }).catch(() => setProducts([])).finally(() => setLoading(false));
  }, [mainTab, catTab, sortOrder]);

  const paged = products.slice((page-1)*PER_PAGE, page*PER_PAGE);
  const IMAGE_BASE = "https://shopping.sholok.com";
  function getImg(p: any) {
    const raw = p.thumbnail||p.image||(Array.isArray(p.images)?p.images[0]:"")||"";
    if (!raw) return "";
    if (raw.startsWith("http")) return raw;
    if (raw.startsWith("/uploads")) return IMAGE_BASE+raw;
    return IMAGE_BASE+"/uploads/"+raw.replace(/^\//,"");
  }
  function getPrice(p: any) { return Number(p.salePrice||p.price||p.regularPrice||0); }
  function getCompare(p: any) { return Number(p.comparePrice||p.regularPrice||0); }
  function getDisc(p: any) { const sp=getPrice(p),cp=getCompare(p); return cp>sp&&sp>0?Math.round(((cp-sp)/cp)*100):null; }

  return (
    <section className="portal-panel">
      <div className="tabs-bar" style={{overflowX:"auto",whiteSpace:"nowrap"}}>
        {MAIN_TABS_EN.map((t,i) => (
          <button key={i} data-active={mainTab===i?"true":undefined}
            onClick={() => { setMainTab(i); setPage(1); }} style={{whiteSpace:"nowrap"}}>
            {isBn ? MAIN_TABS_BN[i] : t}
          </button>
        ))}
      </div>
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 16px",borderBottom:"1px solid hsl(var(--border))",flexWrap:"wrap"}}>
        {CAT_EN.map((cat,i) => (
          <button key={i} onClick={() => { setCatTab(i); setPage(1); }}
            style={{padding:"5px 16px",borderRadius:999,fontSize:12,fontWeight:600,border:"none",cursor:"pointer",transition:"background .15s, color .15s",
              background:catTab===i?"hsl(var(--primary))":"hsl(var(--secondary))",
              color:catTab===i?"hsl(var(--primary-foreground))":"hsl(var(--foreground))"}}>
            {isBn ? CAT_BN[i] : cat}
          </button>
        ))}
        <select value={sortOrder} onChange={e => { setSortOrder(e.target.value as any); setPage(1); }}
          style={{marginLeft:"auto",fontSize:11,border:"1px solid hsl(var(--border))",borderRadius:6,padding:"5px 8px",background:"hsl(var(--background))",color:"hsl(var(--foreground))",cursor:"pointer",minWidth:140}}>
          <option value="recommended">{isBn?"প্রস্তাবিত":"Recommended"}</option>
          <option value="price_asc">{isBn?"দাম: কম থেকে বেশি":"Price: low to high"}</option>
          <option value="top_rated">{isBn?"শীর্ষ রেটেড":"Top rated"}</option>
        </select>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:12,padding:"16px"}}>
        {loading ? Array.from({length:PER_PAGE}).map((_,i) => (
          <div key={i} style={{borderRadius:10,border:"1px solid hsl(var(--border))",overflow:"hidden",background:"hsl(var(--card))"}}>
            <div style={{aspectRatio:"1",background:"hsl(var(--secondary))"}} />
            <div style={{padding:"8px"}}>
              <div style={{height:11,background:"hsl(var(--secondary))",borderRadius:4,marginBottom:6}} />
              <div style={{height:13,background:"hsl(var(--secondary))",borderRadius:4,width:"55%"}} />
            </div>
          </div>
        )) : paged.length===0 ? (
          <div style={{gridColumn:"1/-1",textAlign:"center",padding:"32px",fontSize:13,color:"hsl(var(--muted-foreground))"}}>
            {isBn?"কোনো পণ্য পাওয়া যায়নি":"No products found"}
          </div>
        ) : paged.map((p,i) => {
          const img=getImg(p), sp=getPrice(p), cp=getCompare(p), disc=getDisc(p);
          const href=p.slug?`https://shopping.sholok.com/product/${p.slug}`:"https://shopping.sholok.com";
          return (
            <a key={p._id||i} href={href} target="_blank" rel="noopener noreferrer"
              style={{textDecoration:"none",color:"inherit",borderRadius:10,border:"1px solid hsl(var(--border))",overflow:"hidden",background:"hsl(var(--card))",display:"block",transition:"box-shadow .15s"}}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow="0 4px 14px rgba(0,0,0,.1)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow=""; }}>
              <div style={{position:"relative",aspectRatio:"1",overflow:"hidden",background:"hsl(var(--secondary))"}}>
                {disc!==null && <span style={{position:"absolute",top:8,left:8,background:"#ef4444",color:"#fff",fontSize:10,fontWeight:700,padding:"2px 6px",borderRadius:4,zIndex:1}}>{disc}% OFF</span>}
                <button onClick={e => e.preventDefault()}
                  style={{position:"absolute",top:6,right:6,background:"rgba(255,255,255,.88)",border:"none",borderRadius:"50%",width:28,height:28,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",zIndex:1}}>
                  <svg width="13" height="13" fill="none" stroke="#888" strokeWidth="2" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                </button>
                {img ? <img src={img} alt={p.name} style={{width:"100%",height:"100%",objectFit:"cover"}} onError={e => { (e.currentTarget as HTMLImageElement).style.display="none"; }} />
                  : <div style={{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:28}}>🛍️</div>}
              </div>
              <div style={{padding:"8px 10px 10px"}}>
                <p style={{fontSize:11,fontWeight:500,lineHeight:1.4,margin:"0 0 5px",overflow:"hidden",display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical"}}>
                  {isBn&&p.nameBn?p.nameBn:p.name}
                </p>
                <div style={{display:"flex",alignItems:"baseline",gap:5}}>
                  <span style={{fontSize:13,fontWeight:700,color:"hsl(var(--primary))"}}>৳{sp.toLocaleString()}</span>
                  {cp>sp && <span style={{fontSize:11,color:"hsl(var(--muted-foreground))",textDecoration:"line-through"}}>৳{cp.toLocaleString()}</span>}
                </div>
              </div>
            </a>
          );
        })}
      </div>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 16px",borderTop:"1px solid hsl(var(--border))"}}>
        <a href="https://shopping.sholok.com" target="_blank" rel="noopener noreferrer"
          style={{fontSize:12,color:"hsl(var(--primary))",textDecoration:"none",fontWeight:500}}>
          {isBn?"পরবর্তী পছন্দ আবিষ্কার করুন":"Discover your next favorite"}
        </a>
        <div style={{display:"flex",alignItems:"center",gap:6}}>
          <button onClick={() => setPage(p => Math.max(1,p-1))} disabled={page<=1}
            style={{background:"none",border:"1px solid hsl(var(--border))",borderRadius:4,width:24,height:24,display:"flex",alignItems:"center",justifyContent:"center",cursor:page<=1?"not-allowed":"pointer",opacity:page<=1?.4:1,fontSize:14}}>‹</button>
          <span style={{fontSize:12,fontWeight:600}}>{page}/{totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages,p+1))} disabled={page>=totalPages}
            style={{background:"none",border:"1px solid hsl(var(--border))",borderRadius:4,width:24,height:24,display:"flex",alignItems:"center",justifyContent:"center",cursor:page>=totalPages?"not-allowed":"pointer",opacity:page>=totalPages?.4:1,fontSize:14}}>›</button>
          <a href="https://shopping.sholok.com" target="_blank" rel="noopener noreferrer"
            style={{fontSize:12,color:"hsl(var(--primary))",textDecoration:"none",marginLeft:4,fontWeight:500}}>
            {isBn?"আরও দেখুন":"View more"}
          </a>
        </div>
      </div>
    </section>
  );
}

// ── Discovery card ──
function DiscoveryCard({ article, isBn }: { article: NewsArticle; isBn: boolean }) {
  const [hov, setHov] = useState(false);
  const catColor = getCategoryColor(article.category_slug);
  const href = article.source_url || newsService.articleUrl(article.slug);
  const isExternal = !!article.source_url;
  const img = newsService.getImageUrl(article.featured_image);

  const inner = (
    <div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      <div style={{aspectRatio:"16/10",overflow:"hidden",borderRadius:8,background:"hsl(var(--secondary))"}}>
        {img ? (
          <img src={img} alt=""
            style={{width:"100%",height:"100%",objectFit:"cover",
              transform:hov?"scale(1.04)":"scale(1)",transition:"transform .35s ease"}}
            onError={e => { (e.currentTarget as HTMLImageElement).style.display="none"; }} />
        ) : (
          <div style={{width:"100%",height:"100%",display:"flex",alignItems:"center",
            justifyContent:"center",fontSize:13,fontWeight:700,color:"hsl(var(--muted-foreground))"}}>
            {article.category_name?.slice(0,2).toUpperCase()}
          </div>
        )}
      </div>
      <div style={{paddingTop:10}}>
        <div style={{fontSize:11,fontWeight:700,color:catColor,marginBottom:5,letterSpacing:.2,textTransform:"capitalize"}}>
          {article.category_name}
        </div>
        <h3 style={{
          fontSize:14,fontWeight:700,lineHeight:1.45,margin:"0 0 8px",
          color: hov ? "#D31710" : "hsl(var(--foreground))",transition:"color .15s",
          display:"-webkit-box",WebkitLineClamp:3,WebkitBoxOrient:"vertical",overflow:"hidden",
        }}>
          {isBn ? (article.title_bn || article.title_en) : article.title_en}
        </h3>
        <div style={{fontSize:11,color:"hsl(var(--muted-foreground))",display:"flex",alignItems:"center",gap:4,flexWrap:"wrap"}}>
          {article.source_name && <span style={{fontWeight:600}}>{article.source_name}</span>}
          {article.source_name && <span>·</span>}
          <span>{formatRelativeTime(article.publish_at, isBn?"BN":"EN")}</span>
        </div>
      </div>
    </div>
  );

  const linkStyle: React.CSSProperties = {textDecoration:"none",color:"inherit",display:"block"};
  return isExternal
    ? <a href={href} target="_blank" rel="noopener noreferrer" style={linkStyle}>{inner}</a>
    : <Link to={href} style={linkStyle}>{inner}</Link>;
}

function DiscoverySkeleton() {
  const pulse: React.CSSProperties = {background:"hsl(var(--secondary))",borderRadius:4,animation:"pulse 1.6s ease-in-out infinite"};
  return (
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:20}}>
      {[0,1,2,3,4,5].map(i => (
        <div key={i}>
          <div style={{...pulse,aspectRatio:"16/10",borderRadius:8,marginBottom:10}} />
          <div style={{...pulse,height:11,width:"40%",marginBottom:7}} />
          <div style={{...pulse,height:14,marginBottom:5}} />
          <div style={{...pulse,height:14,width:"80%",marginBottom:9}} />
          <div style={{...pulse,height:11,width:"50%"}} />
        </div>
      ))}
    </div>
  );
}

const DISC_TABS = [
  { en:"For You",          bn:"সবকিছু",           slug:null },
  { en:"Technology",       bn:"প্রযুক্তি",         slug:"technology" },
  { en:"News",             bn:"সংবাদ",             slug:"world" },
  { en:"Webtoon",          bn:"ওয়েবটুন",          slug:"entertainment" },
  { en:"Fashion & Beauty", bn:"ফ্যাশন ও বিউটি",   slug:"fashion" },
  { en:"Living",           bn:"লিভিং",             slug:"living" },
  { en:"Food",             bn:"খাদ্য",             slug:"food" },
  { en:"Books",            bn:"বই",                slug:"books" },
  { en:"Knowledge",        bn:"জ্ঞান",             slug:"science" },
  { en:"Health",           bn:"স্বাস্থ্য",          slug:"health" },
];

export function DiscoveryPanel() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [tab, setTab] = useState(0);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [expandHov, setExpandHov] = useState(false);

  useEffect(() => {
    setLoading(true);
    setExpanded(false);
    const slug = DISC_TABS[tab].slug;
    newsService.getNews({ category: slug || undefined, limit: 12 })
      .then(r => { setArticles(Array.isArray(r.articles) ? r.articles : []); setLoading(false); })
      .catch(() => { setArticles([]); setLoading(false); });
  }, [tab]);

  const shown = expanded ? articles : articles.slice(0, 6);

  return (
    <section className="portal-panel" style={{padding:0,overflow:"hidden"}}>
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}`}</style>

      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"16px 20px 0"}}>
        <h2 style={{margin:0,fontSize:17,fontWeight:700,color:"hsl(var(--foreground))"}}>
          {isBn ? "কিছু আবিষ্কার করুন" : "Discover something good"}
        </h2>
        <span style={{fontSize:11,color:"#D31710",fontWeight:600,letterSpacing:.1}}>
          {isBn ? "আপনার জন্য বাছাই" : "Curated for your everyday"}
        </span>
      </div>

      <div style={{display:"flex",overflowX:"auto",padding:"10px 20px 0",borderBottom:"1px solid hsl(var(--border))",scrollbarWidth:"none",gap:0}}>
        {DISC_TABS.map((t,i) => (
          <button key={i} onClick={() => setTab(i)} style={{
            background:"none",border:"none",cursor:"pointer",
            padding:"6px 14px 10px",fontSize:13,whiteSpace:"nowrap",
            fontWeight: tab===i ? 700 : 500,
            color: tab===i ? "#D31710" : "hsl(var(--foreground))",
            borderBottom: tab===i ? "2px solid #D31710" : "2px solid transparent",
            marginBottom:-1,transition:"color .15s",flexShrink:0,
          }}>
            {isBn ? t.bn : t.en}
          </button>
        ))}
      </div>

      <div style={{padding:"20px"}}>
        {loading ? <DiscoverySkeleton /> : articles.length===0 ? (
          <div style={{textAlign:"center",padding:"40px",color:"hsl(var(--muted-foreground))"}}>
            {isBn ? "কোনো খবর নেই" : "No articles found"}
          </div>
        ) : (
          <>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:20}}>
              {shown.map(a => <DiscoveryCard key={a.id} article={a} isBn={isBn} />)}
            </div>
            {articles.length > 6 && (
              <div style={{textAlign:"center",marginTop:20}}>
                <button
                  onClick={() => setExpanded(e => !e)}
                  onMouseEnter={() => setExpandHov(true)}
                  onMouseLeave={() => setExpandHov(false)}
                  style={{
                    background: expandHov ? "hsl(var(--secondary))" : "none",
                    border:"1px solid hsl(var(--border))",borderRadius:20,
                    padding:"8px 28px",fontSize:13,fontWeight:600,
                    color:"hsl(var(--foreground))",cursor:"pointer",
                    display:"inline-flex",alignItems:"center",gap:6,
                    transition:"background .15s",
                  }}>
                  {expanded ? (isBn?"কম দেখুন":"Show Less") : (isBn?"আরও দেখুন":"Expand More")}
                  <span style={{fontSize:14,display:"inline-block",transition:"transform .2s",transform:expanded?"rotate(180deg)":"none"}}>⌄</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

// ── Shared listing-card helper ────────────────────────────────────────────────
interface ListingItem {
  id: string;
  image: string;
  categoryLabel: string;
  categoryColor: string;
  title: string;
  subtitle: string;
  meta: string;
  href: string;
}

function ListingCard({ item }: { item: ListingItem }) {
  const [hov, setHov] = useState(false);
  return (
    <a
      href={item.href}
      style={{ textDecoration: "none", color: "inherit", display: "block" }}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
    >
      {/* Image — 16:10, same as DiscoveryCard */}
      <div style={{ aspectRatio: "16/10", overflow: "hidden", borderRadius: 8, background: "hsl(var(--secondary))" }}>
        <img
          src={item.image}
          alt={item.title}
          style={{
            width: "100%", height: "100%", objectFit: "cover",
            transform: hov ? "scale(1.04)" : "scale(1)",
            transition: "transform .35s ease",
          }}
          onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
          loading="lazy"
        />
      </div>
      {/* Text */}
      <div style={{ paddingTop: 10 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: item.categoryColor, marginBottom: 5, letterSpacing: .2, textTransform: "capitalize" }}>
          {item.categoryLabel}
        </div>
        <h3 style={{
          fontSize: 14, fontWeight: 700, lineHeight: 1.45, margin: "0 0 8px",
          color: hov ? "#D31710" : "hsl(var(--foreground))", transition: "color .15s",
          display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden",
        }}>
          {item.title}
        </h3>
        <div style={{ fontSize: 11, color: "hsl(var(--muted-foreground))", display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600 }}>{item.subtitle}</span>
          <span>·</span>
          <span>{item.meta}</span>
        </div>
      </div>
    </a>
  );
}

function ListingSectionSkeleton() {
  const pulse: React.CSSProperties = { background: "hsl(var(--secondary))", borderRadius: 4, animation: "pulse 1.6s ease-in-out infinite" };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 20 }}>
      {[0, 1, 2].map(i => (
        <div key={i}>
          <div style={{ ...pulse, aspectRatio: "16/10", borderRadius: 8, marginBottom: 10 }} />
          <div style={{ ...pulse, height: 11, width: "40%", marginBottom: 7 }} />
          <div style={{ ...pulse, height: 14, marginBottom: 5 }} />
          <div style={{ ...pulse, height: 14, width: "80%", marginBottom: 9 }} />
          <div style={{ ...pulse, height: 11, width: "50%" }} />
        </div>
      ))}
    </div>
  );
}

// ── Real Estate Showcase ──────────────────────────────────────────────────────
const RE_ITEMS: ListingItem[] = [
  {
    id: "re1",
    image: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&auto=format&fit=crop",
    categoryLabel: "Apartment",
    categoryColor: "#7c3aed",
    title: "Luxury Apartment in Gulshan",
    subtitle: "Gulshan 2, Dhaka",
    meta: "৳ 2.5 Crore · For Sale",
    href: "/realestate",
  },
  {
    id: "re4",
    image: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800&auto=format&fit=crop",
    categoryLabel: "Commercial",
    categoryColor: "#2563eb",
    title: "Commercial Building in Motijheel",
    subtitle: "Motijheel, Dhaka",
    meta: "৳ 12 Crore · For Sale",
    href: "/realestate",
  },
  {
    id: "re3",
    image: "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?w=800&auto=format&fit=crop",
    categoryLabel: "Villa",
    categoryColor: "#16a34a",
    title: "Duplex Villa in Dhanmondi",
    subtitle: "Dhanmondi 8A, Dhaka",
    meta: "৳ 1.8 Crore / month · For Rent",
    href: "/realestate",
  },
];

export function RealEstateShowcase() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [expandHov, setExpandHov] = useState(false);

  return (
    <section className="portal-panel" style={{ padding: 0, overflow: "hidden" }}>
      {/* Header — same style as DiscoveryPanel */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px 0" }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "hsl(var(--foreground))" }}>
          {isBn ? "আপনার স্বপ্নের বাড়ি খুঁজুন" : "Find Your Perfect Home"}
        </h2>
        <span style={{ fontSize: 11, color: "#D31710", fontWeight: 600, letterSpacing: .1 }}>
          {isBn ? "প্রপার্টি আবিষ্কার করুন" : "Explore properties near you"}
        </span>
      </div>

      {/* Grid */}
      <div style={{ padding: "20px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 20 }} className="re-showcase-grid">
          {RE_ITEMS.map(item => <ListingCard key={item.id} item={item} />)}
        </div>

        {/* Expand More — same style as DiscoveryPanel */}
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <a
            href="/realestate"
            onMouseEnter={() => setExpandHov(true)}
            onMouseLeave={() => setExpandHov(false)}
            style={{
              background: expandHov ? "hsl(var(--secondary))" : "none",
              border: "1px solid hsl(var(--border))", borderRadius: 20,
              padding: "8px 28px", fontSize: 13, fontWeight: 600,
              color: "hsl(var(--foreground))", cursor: "pointer",
              display: "inline-flex", alignItems: "center", gap: 6,
              transition: "background .15s", textDecoration: "none",
            }}
          >
            {isBn ? "আরও প্রপার্টি দেখুন" : "Explore More Properties"}
            <span style={{ fontSize: 14 }}>⌄</span>
          </a>
        </div>
      </div>
    </section>
  );
}

// ── Café Showcase ─────────────────────────────────────────────────────────────
const CAFE_ITEMS: ListingItem[] = [
  {
    id: "s7",
    image: "https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=800&auto=format&fit=crop",
    categoryLabel: "Coffee & Tea",
    categoryColor: "#d97706",
    title: "Sylheti Tea House",
    subtitle: "Zindabazar, Sylhet",
    meta: "⭐ 4.9 · 2,134 reviews",
    href: "/cafe",
  },
  {
    id: "s9",
    image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&auto=format&fit=crop",
    categoryLabel: "Bakery & Café",
    categoryColor: "#e11d48",
    title: "The Bake House",
    subtitle: "Gulshan 2, Dhaka",
    meta: "⭐ 4.7 · 3,241 reviews",
    href: "/cafe",
  },
  {
    id: "s8",
    image: "https://images.unsplash.com/photo-1537047902294-62a40c20a6ae?w=800&auto=format&fit=crop",
    categoryLabel: "Restaurant",
    categoryColor: "#0d9488",
    title: "Sea Breeze Cafe",
    subtitle: "Patenga, Chittagong",
    meta: "⭐ 4.5 · 1,876 reviews",
    href: "/cafe",
  },
];

export function CafeShowcase() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [expandHov, setExpandHov] = useState(false);

  return (
    <section className="portal-panel" style={{ padding: 0, overflow: "hidden" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px 0" }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "hsl(var(--foreground))" }}>
          {isBn ? "আপনার পছন্দের জায়গা আবিষ্কার করুন" : "Discover Your Next Favorite Spot"}
        </h2>
        <span style={{ fontSize: 11, color: "#D31710", fontWeight: 600, letterSpacing: .1 }}>
          {isBn ? "ক্যাফে ও রেস্তোরাঁ" : "Explore cafés & restaurants"}
        </span>
      </div>

      {/* Grid */}
      <div style={{ padding: "20px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 20 }} className="cafe-showcase-grid">
          {CAFE_ITEMS.map(item => <ListingCard key={item.id} item={item} />)}
        </div>

        {/* Expand More */}
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <a
            href="/cafe"
            onMouseEnter={() => setExpandHov(true)}
            onMouseLeave={() => setExpandHov(false)}
            style={{
              background: expandHov ? "hsl(var(--secondary))" : "none",
              border: "1px solid hsl(var(--border))", borderRadius: 20,
              padding: "8px 28px", fontSize: 13, fontWeight: 600,
              color: "hsl(var(--foreground))", cursor: "pointer",
              display: "inline-flex", alignItems: "center", gap: 6,
              transition: "background .15s", textDecoration: "none",
            }}
          >
            {isBn ? "আরও ক্যাফে দেখুন" : "Explore More Cafés"}
            <span style={{ fontSize: 14 }}>⌄</span>
          </a>
        </div>
      </div>
    </section>
  );
}

