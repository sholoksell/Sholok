import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, ArrowUpRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link } from "react-router-dom";

const BRAND = "#5D0096";

interface Note { id: number; text: string; }

function readLS<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch { return fallback; }
}
function writeLS<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

const DEFAULT_LINKS = [
  { label: "Cafe",     labelBn: "ক্যাফে",    to: "/cafe" },
  { label: "Blog",     labelBn: "ব্লগ",       to: "/blog" },
  { label: "Shopping", labelBn: "শপিং",       to: "https://shopping.sholok.com" },
  { label: "News",     labelBn: "নিউজ",       to: "/news" },
];

const DAY_EN = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_BN = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহ", "শুক্র", "শনি"];

const CalendarWidget = () => {
  const { language } = useLanguage();
  const isBn = language === "BN";

  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(today.getDate());

  const [notes, setNotes] = useState<Note[]>(() => readLS<Note[]>("sholok-notes", []));
  const [noteText, setNoteText] = useState("");
  const [editing, setEditing] = useState<number | null>(null);

  const saveNotes = (updated: Note[]) => { setNotes(updated); writeLS("sholok-notes", updated); };

  const addNote = () => {
    const t = noteText.trim();
    if (!t) return;
    if (editing !== null) {
      saveNotes(notes.map(n => n.id === editing ? { ...n, text: t } : n));
      setEditing(null);
    } else {
      saveNotes([...notes, { id: Date.now(), text: t }]);
    }
    setNoteText("");
  };

  const startDays = month.getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();

  const monthLabel = isBn
    ? month.toLocaleDateString("bn-BD", { month: "long", year: "numeric" })
    : month.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Heading */}
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className="text-sm font-bold text-foreground">
          {isBn ? "আপনার উইজেট বোর্ড" : "Your widget board"}
        </h2>
        <span className="text-[10px]" style={{ color: BRAND }}>
          {isBn ? "একটু গোছানো" : "A little organized"}
        </span>
      </div>

      {/* Calendar */}
      <div className="px-4 pb-3">
        {/* Month navigation */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-foreground">{monthLabel}</span>
          <div className="flex">
            <button
              onClick={() => { setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1)); setSelected(0); }}
              className="p-1 rounded hover:bg-secondary transition-colors"
              aria-label={isBn ? "আগের মাস" : "Previous month"}
            >
              <ChevronLeft className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
            <button
              onClick={() => { setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1)); setSelected(0); }}
              className="p-1 rounded hover:bg-secondary transition-colors"
              aria-label={isBn ? "পরের মাস" : "Next month"}
            >
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Day headers */}
        <div className="grid grid-cols-7 mb-1">
          {(isBn ? DAY_BN : DAY_EN).map((d, i) => (
            <div key={i} className="text-center text-[9px] text-muted-foreground font-medium py-0.5">
              {isBn ? d.slice(0, 2) : d}
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7 gap-y-0.5">
          {Array.from({ length: startDays }, (_, i) => <div key={`b${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = i + 1;
            const isToday =
              day === today.getDate() &&
              month.getMonth() === today.getMonth() &&
              month.getFullYear() === today.getFullYear();
            const isSel = selected === day;
            return (
              <button
                key={day}
                onClick={() => setSelected(day)}
                aria-label={`${day}`}
                aria-pressed={isSel}
                className={`
                  w-full aspect-square flex items-center justify-center rounded text-[11px] transition-colors
                  ${isSel ? "text-white font-bold" : isToday ? "bg-secondary font-semibold text-foreground" : "hover:bg-secondary text-foreground"}
                `}
                style={isSel ? { backgroundColor: BRAND } : undefined}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Notes */}
      <div className="border-t border-border px-4 py-3">
        <h3 className="text-xs font-semibold mb-1 flex items-center justify-between">
          <span>{isBn ? "দ্রুত নোট" : "Quick notes"}</span>
          <span className="text-[9px] font-normal text-muted-foreground">
            {isBn ? "এই ডিভাইসে সংরক্ষিত" : "Saved on this device"}
          </span>
        </h3>
        <form
          className="flex gap-1.5 mb-2"
          onSubmit={e => { e.preventDefault(); addNote(); }}
        >
          <input
            type="text"
            value={noteText}
            onChange={e => setNoteText(e.target.value)}
            placeholder={isBn ? (editing !== null ? "নোট সম্পাদনা করুন…" : "কিছু মনে রাখুন…") : (editing !== null ? "Edit your note…" : "Something to remember…")}
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="submit"
            className="flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center transition-colors text-white"
            style={{ backgroundColor: BRAND }}
            aria-label={isBn ? "নোট যোগ করুন" : "Add note"}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>
        {notes.length === 0 && (
          <p className="text-[10px] text-muted-foreground italic">
            {isBn ? "কোনো নোট নেই।" : "No notes yet."}
          </p>
        )}
        <div className="space-y-1 max-h-28 overflow-y-auto">
          {notes.map(n => (
            <div key={n.id} className="flex items-start gap-1.5 group">
              <span className="flex-1 min-w-0 text-[11px] text-foreground break-words leading-snug py-0.5">{n.text}</span>
              <div className="flex shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => { setEditing(n.id); setNoteText(n.text); }}
                  className="p-0.5 hover:text-primary transition-colors"
                  aria-label={isBn ? "সম্পাদনা" : "Edit"}
                >
                  <Pencil className="w-3 h-3 text-muted-foreground" />
                </button>
                <button
                  onClick={() => saveNotes(notes.filter(x => x.id !== n.id))}
                  className="p-0.5 hover:text-destructive transition-colors"
                  aria-label={isBn ? "মুছুন" : "Delete"}
                >
                  <Trash2 className="w-3 h-3 text-muted-foreground" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Links */}
      <div className="border-t border-border px-4 py-3">
        <h3 className="text-xs font-semibold mb-2">{isBn ? "দ্রুত লিঙ্ক" : "Quick links"}</h3>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {DEFAULT_LINKS.map(link => (
            link.to.startsWith("http") ? (
              <a
                key={link.label}
                href={link.to}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-medium capitalize hover:underline flex items-center gap-0.5"
                style={{ color: BRAND }}
              >
                {isBn ? link.labelBn : link.label}
                <ArrowUpRight className="w-3 h-3 inline" />
              </a>
            ) : (
              <Link
                key={link.label}
                to={link.to}
                className="text-[11px] font-medium capitalize hover:underline flex items-center gap-0.5"
                style={{ color: BRAND }}
              >
                {isBn ? link.labelBn : link.label}
                <ArrowUpRight className="w-3 h-3 inline" />
              </Link>
            )
          ))}
        </div>
      </div>
    </div>
  );
};

export default CalendarWidget;
