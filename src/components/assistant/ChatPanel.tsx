import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Maximize2, Mic, Minus, RotateCcw, Send, Square, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface Product {
  id: number; name: string; image: string | null; category: string | null; brand: string | null;
  price: number; regularPrice: number; discountPercent: number; stock: number; inStock: boolean; url: string; summary: string | null;
}
interface Message {
  role: "user" | "assistant";
  content: string;
  products?: Product[];
  comparison?: { label: string; values: (string | null)[] }[] | null;
  provider?: string;
  private?: boolean;
}
interface Saved { messages: Message[]; prefs: Record<string, unknown>; lang: string }
type Outgoing = { message?: string; image?: string; compareIds?: number[] };

const STORE = "sholok-suggestion";
const API = "/api/assistant";
const money = (n: number) => `৳${n.toLocaleString("en-US")}`;

const load = (): Saved => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "");
    if (Array.isArray(saved.messages)) return saved;
  } catch { /* nothing saved yet */ }
  return { messages: [], prefs: {}, lang: "auto" };
};

const SPEECH_LANG: Record<string, string> = { bn: "bn-BD", en: "en-US", hi: "hi-IN", ar: "ar-SA" };

/** Phone photos are large; send a small JPEG and keep nothing. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

function Picture({ src, alt }: { src: string | null; alt: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg bg-muted text-center text-[10px] text-muted-foreground">No image</div>;
  return <img src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} className="h-20 w-16 shrink-0 rounded-lg bg-muted object-cover" />;
}

export default function ChatPanel({ onClose }: { onClose: () => void }) {
  const { language } = useLanguage();
  const [saved, setSaved] = useState<Saved>(load);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ error: string; retry: Outgoing } | null>(null);
  const [notice, setNotice] = useState("");
  const [minimized, setMinimized] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const [vision, setVision] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognition = useRef<any>(null);
  const generation = useRef(0);

  const { messages, lang } = saved;
  const ui = lang === "auto" ? (language === "BN" ? "bn" : "en") : lang;
  const isBn = ui === "bn";
  const t = (en: string, bn: string) => (isBn ? bn : en);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify({ ...saved, messages: saved.messages.slice(-30) })); } catch { /* storage full or blocked */ }
  }, [saved]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy, failed, minimized]);
  useEffect(() => {
    fetch(`${API}/status`).then(r => r.json()).then(s => setVision(!!s.vision)).catch(() => setVision(false));
    return () => { recognition.current?.abort(); window.speechSynthesis?.cancel(); };
  }, []);

  const request = useCallback(async (out: Outgoing) => {
    const turn = ++generation.current;
    setBusy(true);
    setFailed(null);
    setNotice("");
    try {
      const history = saved.messages.filter(m => !m.private).slice(-6).map(m => ({ role: m.role, content: m.content.slice(0, 500) }));
      const res = await fetch(API + "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...out, history, prefs: saved.prefs, lang: saved.lang === "auto" && (out.image || out.compareIds) ? ui : saved.lang }),
        signal: AbortSignal.timeout(45000),
      });
      const data = await res.json().catch(() => ({}));
      if (turn !== generation.current) return;
      if (!res.ok || typeof data.reply !== "string") throw new Error(data.message || "");
      const answer: Message = { role: "assistant", content: data.reply, products: data.products, comparison: data.comparison, provider: data.provider, private: data.private };
      setSaved(s => {
        const list = [...s.messages];
        // Order numbers and phone numbers are never kept in the browser or sent again.
        if (data.private && list.length) list[list.length - 1] = { role: "user", content: "🔒 Order lookup", private: true };
        return { ...s, prefs: data.prefs || s.prefs, messages: [...list, answer] };
      });
      if (speak && window.speechSynthesis) {
        const voice = new SpeechSynthesisUtterance(data.reply);
        voice.lang = SPEECH_LANG[data.lang] || "en-US";
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(voice);
      }
    } catch (error) {
      if (turn !== generation.current) return;
      const message = error instanceof Error ? error.message : "";
      setFailed({ error: message && !/fetch|abort|timed/i.test(message) ? message : t("Could not reach the assistant.", "সহকারীর সাথে সংযোগ হয়নি।"), retry: out });
    } finally {
      if (turn === generation.current) setBusy(false);
    }
  }, [saved, speak, ui]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (out: Outgoing, shown: string) => {
    if (busy) return;
    setSaved(s => ({ ...s, messages: [...s.messages, { role: "user", content: shown }] }));
    setPicked([]);
    request(out);
  };
  const submit = (text = input) => {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    send({ message }, message);
  };

  const toggleMic = () => {
    if (listening) { recognition.current?.stop(); return; }
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) {
      setNotice(t("Voice input is not supported in this browser. Please type instead.", "এই ব্রাউজারে ভয়েস ইনপুট নেই। লিখে পাঠান।"));
      return;
    }
    const r = new Recognition();
    r.lang = SPEECH_LANG[ui];
    r.interimResults = true;
    r.onresult = (e: any) => setInput(Array.from(e.results).map((x: any) => x[0].transcript).join(" ").slice(0, 500));
    r.onerror = (e: any) => setNotice(e.error === "not-allowed" || e.error === "service-not-allowed"
      ? t("Microphone permission was denied. Allow it in your browser, or type instead.", "মাইক্রোফোনের অনুমতি নেই। ব্রাউজারে অনুমতি দিন অথবা লিখুন।")
      : t("I could not hear that. Tap the mic to retry.", "শুনতে পাইনি। আবার মাইক চাপুন।"));
    r.onend = () => setListening(false);
    recognition.current = r;
    setNotice("");
    try { r.start(); setListening(true); } catch { setListening(false); }
  };

  const pickImage = async (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setNotice(t("Please choose a JPG, PNG or WebP photo.", "JPG, PNG বা WebP ছবি দিন।"));
    if (file.size > 8 * 1024 * 1024) return setNotice(t("The photo must be under 8 MB.", "ছবি ৮ MB-এর কম হতে হবে।"));
    try { send({ image: await shrink(file) }, t("📷 Photo search", "📷 ছবি দিয়ে খোঁজ")); }
    catch { setNotice(t("That file is not a readable image.", "ছবিটি পড়া যাচ্ছে না।")); }
  };

  const clear = () => {
    generation.current += 1;
    window.speechSynthesis?.cancel();
    setBusy(false);
    setFailed(null);
    setPicked([]);
    setSaved(s => ({ ...s, messages: [], prefs: {} }));
  };

  const chips = isBn
    ? [["পণ্য খুঁজুন", "সব পণ্য দেখান"], ["৩০০০ টাকার মধ্যে", "৩০০০ টাকার মধ্যে পণ্য দেখান"], ["ছাড় দেখুন", "ছাড়ের পণ্য দেখান"], ["উপহার বাছাই", "উপহারের জন্য পণ্য দেখান"], ["ডেলিভারি চার্জ", "ডেলিভারি চার্জ কত?"], ["অর্ডার ট্র্যাক", "অর্ডার ট্র্যাক করতে চাই"]]
    : [["Find products", "Show me all products"], ["Under ৳3,000", "Recommend products under 3000 taka"], ["Discounts", "Show products with discounts"], ["Gift ideas", "Help me choose a gift"], ["Delivery charge", "Calculate delivery charge"], ["Track order", "Track my order"]];

  const iconButton = "rounded-lg p-1.5 hover:bg-white/15";

  return (
    <section
      role="dialog"
      aria-label="Sholok Suggestion"
      className={`fixed bottom-0 right-0 z-[1100] flex w-full flex-col overflow-hidden border border-border bg-background text-foreground shadow-2xl animate-in fade-in slide-in-from-bottom-4 sm:bottom-4 sm:right-4 sm:w-[390px] sm:rounded-2xl rounded-t-2xl print:hidden ${minimized ? "" : "h-[85dvh] sm:h-[min(640px,calc(100dvh-2rem))]"}`}
    >
      <header className="flex items-center gap-2 bg-[#5D0096] px-3 py-2.5 text-white">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold">Sholok Suggestion</h2>
          <p className="truncate text-[11px] opacity-80">{t("AI shopping assistant · no login needed", "AI শপিং সহকারী · লগইন লাগবে না")}</p>
        </div>
        <select aria-label="Language" value={lang} onChange={e => setSaved(s => ({ ...s, lang: e.target.value }))} className="rounded-md bg-white/15 px-1 py-1 text-[11px] text-white outline-none [&>option]:text-black">
          <option value="auto">Auto</option><option value="bn">বাংলা</option><option value="en">English</option><option value="hi">हिन्दी</option><option value="ar">العربية</option>
        </select>
        <button type="button" className={iconButton} aria-label={speak ? "Mute voice replies" : "Read replies aloud"} aria-pressed={speak} onClick={() => { window.speechSynthesis?.cancel(); setSpeak(v => !v); }}>
          {speak ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
        <button type="button" className={iconButton} aria-label="Clear conversation" onClick={clear}><Trash2 className="h-4 w-4" /></button>
        <button type="button" className={iconButton} aria-label={minimized ? "Restore chat" : "Minimize chat"} onClick={() => setMinimized(v => !v)}>
          {minimized ? <Maximize2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
        </button>
        <button type="button" className={iconButton} aria-label="Close chat" onClick={onClose}><X className="h-4 w-4" /></button>
      </header>

      {!minimized && (
        <>
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-3 text-[13px]" aria-live="polite">
            <p className="max-w-[90%] rounded-2xl rounded-tl-sm bg-muted px-3 py-2">
              {t("Welcome to Sholok! 👋 I'm Sholok Suggestion. Tell me what you're looking for, and I'll help you find the right product at the right price.",
                "Sholok-এ স্বাগতম! 👋 আমি Sholok Suggestion। কী খুঁজছেন বলুন, সঠিক দামে সঠিক পণ্য খুঁজে দেব। বাংলা, English বা Banglish-এ লিখতে পারেন।")}
            </p>
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-1.5">
                {chips.map(([label, text]) => (
                  <button key={label} type="button" onClick={() => submit(text)} className="rounded-full border border-[#5D0096]/30 px-3 py-1.5 text-xs hover:bg-accent">{label}</button>
                ))}
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div className={m.role === "user" ? "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-[#5D0096] px-3 py-2 text-white" : "space-y-2"}>
                  {m.role === "user" ? m.content : <p dir="auto" className="w-fit max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-tl-sm bg-muted px-3 py-2">{m.content}</p>}

                  {!m.comparison && m.products?.map(p => (
                    <article key={p.id} className="flex gap-2.5 rounded-xl border border-border bg-card p-2">
                      <Picture src={p.image} alt={p.name} />
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 text-[12.5px] font-semibold leading-snug">{p.name}</h3>
                        <p className="mt-0.5">
                          <span className="font-bold text-[#5D0096] dark:text-purple-300">{money(p.price)}</span>
                          {p.discountPercent > 0 && <><s className="ml-1.5 text-[11px] text-muted-foreground">{money(p.regularPrice)}</s><span className="ml-1.5 text-[11px] font-bold text-red-500">-{p.discountPercent}%</span></>}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          <span className={p.inStock ? "text-green-600" : "text-red-500"}>{p.inStock ? t("In stock", "স্টকে আছে") : t("Out of stock", "স্টক নেই")}</span>
                          {p.category && ` · ${p.category}`}{p.brand && ` · ${p.brand}`}
                        </p>
                        <div className="mt-1 flex items-center justify-between">
                          <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-[11.5px] font-bold text-[#5D0096] underline-offset-2 hover:underline dark:text-purple-300">{t("View details", "বিস্তারিত দেখুন")}</a>
                          <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <input type="checkbox" checked={picked.includes(p.id)} disabled={!picked.includes(p.id) && picked.length >= 4}
                              onChange={() => setPicked(v => (v.includes(p.id) ? v.filter(x => x !== p.id) : [...v, p.id]))} />
                            {t("Compare", "তুলনা")}
                          </label>
                        </div>
                      </div>
                    </article>
                  ))}

                  {m.comparison && m.products && (
                    <div className="overflow-x-auto rounded-xl border border-border">
                      <table className="w-full text-[11.5px]">
                        <thead>
                          <tr>
                            <th />
                            {m.products.map(p => (
                              <th key={p.id} className="min-w-[110px] p-2 align-top font-semibold">
                                <div className="flex flex-col items-center gap-1"><Picture src={p.image} alt={p.name} /><a href={p.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{p.name}</a></div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {m.comparison.map(row => (
                            <tr key={row.label} className="border-t border-border">
                              <th className="p-2 text-left font-medium text-muted-foreground">{row.label}</th>
                              {row.values.map((v, j) => <td key={j} className="p-2 text-center">{v ?? "Not available"}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {busy && (
              <div role="status" aria-label={t("Typing", "লিখছে")} className="flex w-fit gap-1 rounded-2xl bg-muted px-3 py-3">
                {[0, 150, 300].map(d => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />)}
              </div>
            )}
            {failed && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/40 px-3 py-2 text-destructive">
                <span className="flex-1">{failed.error}</span>
                <button type="button" onClick={() => request(failed.retry)} className="flex items-center gap-1 font-bold"><RotateCcw className="h-3.5 w-3.5" />{t("Retry", "আবার")}</button>
              </div>
            )}
          </div>

          {picked.length >= 2 && (
            <button type="button" disabled={busy} onClick={() => send({ compareIds: picked }, t(`Compare ${picked.length} products`, `${picked.length}টি পণ্য তুলনা করুন`))} className="mx-3 mb-2 rounded-lg bg-accent py-2 text-xs font-bold text-accent-foreground">
              {t(`Compare ${picked.length} products`, `${picked.length}টি পণ্য তুলনা করুন`)}
            </button>
          )}
          {(notice || listening) && <p role="status" className="px-3 pb-1 text-[11px] text-muted-foreground">{listening ? t("🔴 Listening… tap stop when done, then edit and send.", "🔴 শুনছি… শেষ হলে থামান, তারপর ঠিক করে পাঠান।") : notice}</p>}

          <form onSubmit={e => { e.preventDefault(); submit(); }} className="flex items-center gap-1 border-t border-border p-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { pickImage(e.target.files?.[0]); e.target.value = ""; }} />
            <button type="button" aria-label={t("Search by photo", "ছবি দিয়ে খুঁজুন")} title={vision ? t("Search by photo", "ছবি দিয়ে খুঁজুন") : t("Photo search is unavailable right now", "ছবি দিয়ে খোঁজা এখন বন্ধ")}
              onClick={() => (vision ? fileRef.current?.click() : setNotice(t("Photo search is not available right now. Please describe the product in words.", "এই মুহূর্তে ছবি দিয়ে খোঁজা যাচ্ছে না। পণ্যটি লিখে জানান।")))}
              className={`rounded-lg p-2 hover:bg-muted ${vision ? "text-[#5D0096] dark:text-purple-300" : "text-muted-foreground/50"}`}>
              <ImagePlus className="h-5 w-5" />
            </button>
            <button type="button" aria-label={listening ? "Stop listening" : "Start voice input"} aria-pressed={listening} onClick={toggleMic}
              className={`rounded-lg p-2 ${listening ? "animate-pulse bg-red-500 text-white" : "text-[#5D0096] hover:bg-muted dark:text-purple-300"}`}>
              {listening ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <input value={input} onChange={e => setInput(e.target.value)} maxLength={500} dir="auto" aria-label={t("Your message", "আপনার বার্তা")} placeholder={t("What are you looking for?", "কী খুঁজছেন?")}
              className="min-w-0 flex-1 rounded-full border border-input bg-background px-3 py-2 text-base outline-none focus:border-[#5D0096] sm:text-[13px]" />
            <button type="submit" disabled={busy || !input.trim()} aria-label={t("Send", "পাঠান")} className="rounded-full bg-[#5D0096] p-2.5 text-white disabled:opacity-40"><Send className="h-4 w-4" /></button>
          </form>
          <p className="px-3 pb-1.5 text-center text-[10px] text-muted-foreground">
            {t("Don't share passwords or card numbers. General questions may be processed by Google Gemini or Groq.", "পাসওয়ার্ড বা কার্ড নম্বর দেবেন না। সাধারণ প্রশ্ন Google Gemini বা Groq প্রসেস করতে পারে।")}
          </p>
        </>
      )}
    </section>
  );
}
