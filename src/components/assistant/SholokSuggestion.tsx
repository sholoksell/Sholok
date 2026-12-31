import { lazy, Suspense, useEffect, useState } from "react";
import { MessageCircle, Sparkles, X } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

// The panel is only downloaded when the customer opens it, so the homepage stays fast.
const ChatPanel = lazy(() => import("./ChatPanel"));

const TEASER_KEY = "sholok-suggestion-teaser-closed";

export default function SholokSuggestion() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(TEASER_KEY)) return;
    const timer = setTimeout(() => setTeaser(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  const dismissTeaser = () => {
    setTeaser(false);
    sessionStorage.setItem(TEASER_KEY, "1");
  };
  const openChat = () => {
    dismissTeaser();
    setOpen(true);
  };

  if (open) {
    return (
      <Suspense fallback={<div role="status" className="fixed bottom-4 right-4 z-[900] rounded-full bg-[#5D0096] px-5 py-3 text-sm text-white shadow-xl">Sholok Suggestion…</div>}>
        <ChatPanel onClose={() => setOpen(false)} />
      </Suspense>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-[900] flex flex-col items-end gap-2 print:hidden">
      {teaser && (
        <div className="relative max-w-[270px] animate-in fade-in slide-in-from-bottom-2 rounded-2xl rounded-br-sm border border-border bg-card p-3 pr-8 text-card-foreground shadow-xl">
          <button type="button" onClick={dismissTeaser} aria-label={isBn ? "বার্তা বন্ধ করুন" : "Dismiss message"} className="absolute right-1.5 top-1.5 rounded p-1 text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={openChat} className="text-left text-[13px] leading-snug">
            {isBn
              ? "Sholok-এ স্বাগতম! 👋 আমি Sholok Suggestion। কী খুঁজছেন বলুন, সঠিক দামে সঠিক পণ্য খুঁজে দেব।"
              : "Welcome to Sholok! 👋 I'm Sholok Suggestion. Tell me what you're looking for, and I'll help you find the right product at the right price."}
          </button>
        </div>
      )}
      <button type="button" onClick={openChat} aria-label="Open Sholok Suggestion" className="flex items-center gap-2 rounded-full bg-[#5D0096] px-4 py-3 text-sm font-bold text-white shadow-xl transition-transform hover:scale-105">
        {teaser ? <Sparkles className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
        <span className="hidden sm:inline">Sholok Suggestion</span>
      </button>
    </div>
  );
}
