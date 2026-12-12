import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";

const BRAND = "#5D0096";
const DAYS_EN = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTHS_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function decodeWMO(code: number, isBn: boolean): string {
  if (code === 0) return isBn ? "রোদেলা" : "Clear Sky";
  if (code <= 2)  return isBn ? "মূলত পরিষ্কার" : "Mainly Clear";
  if (code === 3) return isBn ? "মেঘাচ্ছন্ন" : "Overcast";
  if (code <= 48) return isBn ? "কুয়াশা" : "Foggy";
  if (code <= 55) return isBn ? "গুঁড়ি বৃষ্টি" : "Drizzle";
  if (code <= 65) return isBn ? "বৃষ্টি" : "Rainy";
  if (code <= 82) return isBn ? "বৃষ্টির ঝাপটা" : "Rain Showers";
  return isBn ? "বজ্রঝড়" : "Thunderstorm";
}

interface WxInfo { temp: number; desc: string; }

function useDhakaWeather(isBn: boolean): WxInfo | null {
  const [wx, setWx] = useState<WxInfo | null>(null);
  useEffect(() => {
    const cached = (() => {
      try {
        const raw = localStorage.getItem("sholok_datebar_wx");
        if (!raw) return null;
        const p = JSON.parse(raw);
        if (Date.now() - p.ts > 20 * 60 * 1000) return null;
        return p as { temp: number; code: number; ts: number };
      } catch { return null; }
    })();

    if (cached) {
      setWx({ temp: cached.temp, desc: decodeWMO(cached.code, isBn) });
      return;
    }

    fetch("https://api.open-meteo.com/v1/forecast?latitude=23.8103&longitude=90.4125&current_weather=true")
      .then(r => r.json())
      .then(d => {
        const temp = Math.round(d.current_weather?.temperature ?? 0);
        const code = d.current_weather?.weathercode ?? 0;
        try { localStorage.setItem("sholok_datebar_wx", JSON.stringify({ temp, code, ts: Date.now() })); } catch {}
        setWx({ temp, desc: decodeWMO(code, isBn) });
      })
      .catch(() => {});
  }, [isBn]);
  return wx;
}

const DateBar = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const wx = useDhakaWeather(isBn);

  const now = new Date();
  const dateStr = `${DAYS_EN[now.getDay()]}, ${MONTHS_EN[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;

  return (
    <div className="border-y border-border bg-secondary/40">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 h-9 flex items-center justify-between gap-4 overflow-hidden">
        <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
          <span className="font-semibold text-foreground whitespace-nowrap">{dateStr}</span>
          <span className="hidden sm:inline text-muted-foreground/40">|</span>
          <span className="hidden sm:inline whitespace-nowrap">
            {isBn ? "একটি নতুন দিন। আবিষ্কার করার একটি জগৎ।" : "A fresh day. A world to discover."}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground flex-shrink-0">
          {wx && (
            <>
              <span className="whitespace-nowrap">
                {isBn ? "ঢাকা" : "Dhaka"} {wx.temp}° {wx.desc}
              </span>
              <span className="hidden sm:inline text-muted-foreground/40">|</span>
            </>
          )}
          <Link
            to="/register"
            className="font-semibold whitespace-nowrap hover:underline hidden sm:inline"
            style={{ color: BRAND }}
          >
            {isBn ? "শোলক আপনার করুন ↗" : "Make SHOLOK yours ↗"}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default DateBar;
