import { useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/contexts/LanguageContext";

export function LoginWidget() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  return (
    <section className="portal-panel">
      <div className="acct-panel-wrap">
        <div style={{fontSize:13,fontWeight:700,marginBottom:4}}>
          {isBn ? "স্বাগতম!" : "Welcome!"}
        </div>
        <p style={{fontSize:12,color:"hsl(var(--muted-foreground))",marginBottom:16,lineHeight:1.5}}>
          {isBn
            ? "লগইন করুন এবং Sholok-এর সমস্ত সুবিধা উপভোগ করুন।"
            : "Sign in to enjoy all of Sholok's features."}
        </p>
        <Link to="/login" className="acct-login-btn">
          {isBn ? "লগইন করুন" : "Sign In"}
        </Link>
        <div style={{marginTop:12,display:"flex",justifyContent:"center",gap:16,fontSize:12}}>
          <Link to="/register" style={{color:"hsl(var(--primary))",textDecoration:"none"}}>
            {isBn ? "নিবন্ধন করুন" : "Create Account"}
          </Link>
          <Link to="/forgot-password" style={{color:"hsl(var(--muted-foreground))",textDecoration:"none"}}>
            {isBn ? "পাসওয়ার্ড ভুলে গেছেন?" : "Forgot Password?"}
          </Link>
        </div>
      </div>
    </section>
  );
}

const DAYS_BN = ["রবি","সোম","মঙ্গল","বুধ","বৃহ","শুক্র","শনি"];
const DAYS_EN = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

export function CalendarWidget() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selected, setSelected] = useState(today.getDate());
  const [note, setNote] = useState("");

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(firstDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const monthNames = isBn
    ? ["জানু","ফেব","মার্চ","এপ্রি","মে","জুন","জুলাই","আগ","সেপ্ট","অক্টো","নভে","ডিসে"]
    : ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  function prevMonth() {
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  }
  function nextMonth() {
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  }

  return (
    <section className="portal-panel">
      <div className="panel-head">
        <h2>{isBn ? "ক্যালেন্ডার" : "Calendar"}</h2>
        <div style={{display:"flex",gap:4,alignItems:"center"}}>
          <button onClick={prevMonth} style={{background:"none",border:"none",cursor:"pointer",padding:"2px 6px",borderRadius:4,fontSize:14}}>‹</button>
          <span style={{fontSize:12,fontWeight:600}}>{monthNames[month]} {year}</span>
          <button onClick={nextMonth} style={{background:"none",border:"none",cursor:"pointer",padding:"2px 6px",borderRadius:4,fontSize:14}}>›</button>
        </div>
      </div>
      <div className="cal-board">
        <div className="cal-grid" style={{marginBottom:4}}>
          {(isBn ? DAYS_BN : DAYS_EN).map((d, i) => (
            <div key={i} style={{textAlign:"center",fontSize:10,fontWeight:600,color:"hsl(var(--muted-foreground))",padding:"2px 0"}}>{d}</div>
          ))}
        </div>
        <div className="cal-grid">
          {cells.map((d, i) => {
            const isToday = d === today.getDate() && month === today.getMonth() && year === today.getFullYear();
            const isSel = d === selected;
            return (
              <button key={i}
                className={`cal-day${isToday ? " today" : ""}${isSel ? " selected" : ""}`}
                onClick={() => d && setSelected(d)}
                style={{fontSize:11}}>
                {d || ""}
              </button>
            );
          })}
        </div>
        <div className="notes-section">
          <div style={{fontSize:11,fontWeight:600,marginBottom:6,color:"hsl(var(--muted-foreground))"}}>
            {isBn ? `${selected} তারিখের নোট` : `Notes for ${selected}`}
          </div>
          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            rows={2}
            placeholder={isBn ? "নোট লিখুন..." : "Write a note…"}
            style={{width:"100%",fontSize:11,padding:"6px 8px",borderRadius:6,border:"1px solid hsl(var(--border))",background:"hsl(var(--background))",color:"hsl(var(--foreground))",resize:"none",boxSizing:"border-box",fontFamily:"inherit"}}
          />
        </div>
      </div>
    </section>
  );
}

const FORECAST = [
  {day:"Mon",icon:"☀️",hi:32,lo:26},
  {day:"Tue",icon:"⛅",hi:30,lo:25},
  {day:"Wed",icon:"🌧️",hi:27,lo:23},
  {day:"Thu",icon:"⛅",hi:29,lo:24},
  {day:"Fri",icon:"☀️",hi:33,lo:27},
];
const FORECAST_BN = ["সোম","মঙ্গল","বুধ","বৃহ","শুক্র"];

export function WeatherWidget() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  return (
    <section className="portal-panel">
      <div className="panel-head">
        <h2>{isBn ? "আবহাওয়া" : "Weather"}</h2>
        <span style={{fontSize:11,color:"hsl(var(--muted-foreground))"}}>📍 {isBn ? "ঢাকা" : "Dhaka"}</span>
      </div>
      <div className="wth-main">
        <span style={{fontSize:44}}>⛅</span>
        <div>
          <div className="wth-temp">30°C</div>
          <div style={{fontSize:12,color:"hsl(var(--muted-foreground))"}}>
            {isBn ? "আংশিক মেঘলা" : "Partly Cloudy"}
          </div>
        </div>
      </div>
      <div className="wth-extra">
        <div style={{textAlign:"center"}}>
          <div style={{fontSize:10,color:"hsl(var(--muted-foreground))"}}>💧 {isBn ? "আর্দ্রতা" : "Humidity"}</div>
          <div style={{fontSize:13,fontWeight:600}}>78%</div>
        </div>
        <div style={{textAlign:"center"}}>
          <div style={{fontSize:10,color:"hsl(var(--muted-foreground))"}}>💨 {isBn ? "বায়ু" : "Wind"}</div>
          <div style={{fontSize:13,fontWeight:600}}>12 km/h</div>
        </div>
        <div style={{textAlign:"center"}}>
          <div style={{fontSize:10,color:"hsl(var(--muted-foreground))"}}>☔ {isBn ? "বৃষ্টি" : "Rain"}</div>
          <div style={{fontSize:13,fontWeight:600}}>20%</div>
        </div>
      </div>
      <div className="wth-forecast">
        {FORECAST.map((f, i) => (
          <div key={i} style={{textAlign:"center"}}>
            <div style={{fontSize:10,color:"hsl(var(--muted-foreground))"}}>{isBn ? FORECAST_BN[i] : f.day}</div>
            <div style={{fontSize:16,margin:"4px 0"}}>{f.icon}</div>
            <div style={{fontSize:11,fontWeight:600}}>{f.hi}°</div>
            <div style={{fontSize:10,color:"hsl(var(--muted-foreground))"}}>{f.lo}°</div>
          </div>
        ))}
      </div>
    </section>
  );
}

const MARKET = [
  {sym:"DSEX",val:"6,241",chg:"+0.42%",up:true},
  {sym:"USD/BDT",val:"109.5",chg:"-0.1%",up:false},
  {sym:"EUR/BDT",val:"119.2",chg:"+0.3%",up:true},
  {sym:"GOLD",val:"৳2,850",chg:"+0.8%",up:true},
];

const SVG_POINTS = "0,60 20,55 40,45 60,50 80,35 100,40 120,30 140,38 160,25 180,28";

export function FinanceWidget() {
  const { language } = useLanguage();
  const isBn = language === "BN";
  return (
    <section className="portal-panel">
      <div className="panel-head">
        <h2>{isBn ? "বাজার দর" : "Markets"}</h2>
        <span style={{fontSize:10,color:"hsl(var(--muted-foreground))"}}>
          {isBn ? "লাইভ" : "Live"}
        </span>
      </div>
      <div className="mkt-panel-inner">
        <svg width="100%" height="60" viewBox="0 0 180 70" style={{display:"block",marginBottom:12}}>
          <defs>
            <linearGradient id="mgrd" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.3" />
              <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,60 ${SVG_POINTS} 180,60`} fill="url(#mgrd)" />
          <polyline points={SVG_POINTS} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          {MARKET.map(({sym,val,chg,up}) => (
            <div key={sym} style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:12}}>
              <span style={{fontWeight:600}}>{sym}</span>
              <span>{val}</span>
              <span style={{color: up ? "#16a34a" : "#dc2626",fontWeight:600,fontSize:11}}>{chg}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
