import { useEffect, useRef, useState, useCallback } from "react";
import Header from "@/components/portal/Header";
import {
  Search, X, MapPin, Navigation, Layers, Heart, Clock, ArrowLeft,
  Utensils, Hotel, Activity, ShoppingBag, GraduationCap, Zap, Coffee,
  TreePine, Menu, Share2, Loader2, LocateFixed,
} from "lucide-react";

/* MapLibre loaded from CDN — avoids Vite worker-bundling issues */
const ML_VER = "4.7.1";
const ML_CSS = "https://unpkg.com/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.css";
const ML_JS  = "https://unpkg.com/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.js";
const ml = () => (window as any).maplibregl as any;

const DHAKA = { lng: 90.4125, lat: 23.8103 };
const FREE_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const DARK_STYLE  = "https://tiles.openfreemap.org/styles/dark";
const SAT_STYLE: any = { version: 8, sources: { sat: { type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize: 256, attribution: "Esri" } }, layers: [{ id: "sat", type: "raster", source: "sat" }] };

const CATS = [
  { key:"restaurant", label:"Restaurants", Icon:Utensils,   color:"#ef4444", q:"amenity=restaurant" },
  { key:"hotel",      label:"Hotels",      Icon:Hotel,       color:"#3b82f6", q:"tourism=hotel" },
  { key:"hospital",   label:"Hospitals",   Icon:Activity,    color:"#22c55e", q:"amenity=hospital" },
  { key:"pharmacy",   label:"Pharmacy",    Icon:Zap,         color:"#8b5cf6", q:"amenity=pharmacy" },
  { key:"atm",        label:"ATM",         Icon:Layers,      color:"#f59e0b", q:"amenity=atm" },
  { key:"shopping",   label:"Shopping",    Icon:ShoppingBag, color:"#ec4899", q:"shop=supermarket" },
  { key:"school",     label:"Schools",     Icon:GraduationCap, color:"#06b6d4", q:"amenity=school" },
  { key:"cafe",       label:"Cafes",       Icon:Coffee,      color:"#a16207", q:"amenity=cafe" },
  { key:"park",       label:"Parks",       Icon:TreePine,    color:"#16a34a", q:"leisure=park" },
];

interface Place { id:string; name:string; address:string; lat:number; lng:number; category?:string; }
interface Sug   { name:string; sub:string; lat:number; lng:number; }

const LS_SAVED  = "sholok_m_saved";
const LS_RECENT = "sholok_m_recent";
const loadLS = (k:string): Place[] => { try { return JSON.parse(localStorage.getItem(k)||"[]"); } catch { return []; } };

export default function Maps() {
  const mapDiv  = useRef<HTMLDivElement>(null);
  const mapInst = useRef<any>(null);
  const pinRef  = useRef<any>(null);
  const nearPins = useRef<any[]>([]);
  const sugTimer = useRef<ReturnType<typeof setTimeout>>();
  const [mlReady, setMlReady] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [layer, setLayer]             = useState<"street"|"dark"|"satellite">("street");
  const [layerMenu, setLayerMenu]     = useState(false);
  const [locating, setLocating]       = useState(false);
  const [view, setView]               = useState<"home"|"place"|"nearby"|"dir">("home");
  const [q, setQ]                     = useState("");
  const [sugs, setSugs]               = useState<Sug[]>([]);
  const [loadSug, setLoadSug]         = useState(false);
  const [place, setPlace]             = useState<Place|null>(null);
  const [nearbyCat, setNearbyCat]     = useState("");
  const [nearbyList, setNearbyList]   = useState<Place[]>([]);
  const [loadNearby, setLoadNearby]   = useState(false);
  const [dirFrom, setDirFrom]         = useState("");
  const [dirTo, setDirTo]             = useState("");
  const [dirMode, setDirMode]         = useState<"driving"|"walking"|"cycling">("driving");
  const [dirRes, setDirRes]           = useState<{km:string;time:string;steps:string[]}|null>(null);
  const [loadDir, setLoadDir]         = useState(false);
  const [saved, setSaved]             = useState<Place[]>(() => loadLS(LS_SAVED));
  const [recent, setRecent]           = useState<Place[]>(() => loadLS(LS_RECENT));

  /* Load MapLibre from CDN */
  useEffect(() => {
    if ((window as any).maplibregl) { setMlReady(true); return; }
    if (!document.querySelector('link[href="' + ML_CSS + '"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet"; link.href = ML_CSS;
      document.head.appendChild(link);
    }
    const script = document.createElement("script");
    script.src = ML_JS; script.async = true;
    script.onload = () => setMlReady(true);
    document.head.appendChild(script);
  }, []);

  /* Map init */
  useEffect(() => {
    if (!mlReady || !mapDiv.current || mapInst.current) return;
    const maplibregl = ml();
    const m = new maplibregl.Map({
      container: mapDiv.current, style: FREE_STYLE,
      center: [DHAKA.lng, DHAKA.lat], zoom: 11, attributionControl: false,
    });
    m.addControl(new maplibregl.AttributionControl({compact:true}), "bottom-right");
    m.addControl(new maplibregl.NavigationControl({showCompass:true}), "top-right");
    m.addControl(new maplibregl.ScaleControl({unit:"metric"}), "bottom-left");
    m.on("click", async (e: any) => {
      const {lng, lat} = e.lngLat;
      let name = lat.toFixed(5) + ", " + lng.toFixed(5);
      try {
        const r = await fetch("https://nominatim.openstreetmap.org/reverse?lat=" + lat + "&lon=" + lng + "&format=json", {headers:{"User-Agent":"SholokMaps/1.0"}});
        const d = await r.json(); if (d.display_name) name = d.display_name.split(",")[0];
      } catch {}
      selectPlace({id:"click-"+Date.now(), name, address:"", lat, lng});
    });
    mapInst.current = m;
    const p = new URLSearchParams(location.search);
    const pLat = parseFloat(p.get("lat")||""), pLng = parseFloat(p.get("lng")||"");
    const pName = p.get("name")||"";
    if (pLat && pLng) m.once("idle", () => selectPlace({id:"url",name:pName||"Shared Location",address:"",lat:pLat,lng:pLng}));
    return () => { m.remove(); mapInst.current = null; };
  }, [mlReady]);

  /* Layer switching */
  useEffect(() => {
    const m = mapInst.current; if (!m) return;
    if (layer==="satellite") m.setStyle(SAT_STYLE);
    else if (layer==="dark") m.setStyle(DARK_STYLE);
    else m.setStyle(FREE_STYLE);
  }, [layer]);

  /* Search autocomplete */
  const onQ = (v:string) => {
    setQ(v); clearTimeout(sugTimer.current);
    if (!v.trim()) { setSugs([]); return; }
    setLoadSug(true);
    sugTimer.current = setTimeout(async () => {
      try {
        const c = mapInst.current?.getCenter() ?? DHAKA;
        const r = await fetch("https://photon.komoot.io/api/?q=" + encodeURIComponent(v) + "&limit=6&lat=" + c.lat + "&lon=" + c.lng);
        const d = await r.json();
        setSugs((d.features||[]).map((f:any) => ({
          name: f.properties.name||f.properties.street||"Unknown",
          sub: [f.properties.city,f.properties.state,f.properties.country].filter(Boolean).join(", "),
          lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0],
        })));
      } catch { setSugs([]); }
      setLoadSug(false);
    }, 300);
  };

  /* Select / fly to place */
  const selectPlace = useCallback((p:Place) => {
    setSugs([]); setQ(p.name); setPlace(p); setView("place");
    setNearbyList([]); setNearbyCat("");
    nearPins.current.forEach(m => m.remove()); nearPins.current = [];
    mapInst.current?.flyTo({center:[p.lng,p.lat],zoom:15,essential:true});
    pinRef.current?.remove();
    const maplibregl = ml();
    if (maplibregl && mapInst.current) {
      const el = document.createElement("div");
      el.style.cssText = "width:28px;height:28px;background:#ef4444;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,.3)";
      pinRef.current = new maplibregl.Marker({element:el}).setLngLat([p.lng,p.lat]).addTo(mapInst.current);
    }
    setRecent(prev => { const u=[p,...prev.filter(r=>r.id!==p.id)].slice(0,10); localStorage.setItem(LS_RECENT,JSON.stringify(u)); return u; });
  }, []);

  /* Saved places */
  const isSaved = (p:Place) => saved.some(s => s.id===p.id);
  const toggleSave = (p:Place) => {
    setSaved(prev => { const u=isSaved(p)?prev.filter(s=>s.id!==p.id):[p,...prev]; localStorage.setItem(LS_SAVED,JSON.stringify(u)); return u; });
  };

  /* Nearby via Overpass */
  const fetchNearby = async (catKey:string) => {
    const cat = CATS.find(c=>c.key===catKey); if (!cat) return;
    if (nearbyCat===catKey) { setNearbyList([]); setNearbyCat(""); setView(place?"place":"home"); return; }
    setNearbyCat(catKey); setLoadNearby(true); setView("nearby");
    nearPins.current.forEach(m=>m.remove()); nearPins.current=[];
    const c = mapInst.current?.getCenter() ?? DHAKA;
    const oq = "[out:json][timeout:15];(node[" + cat.q + "](around:2000," + c.lat + "," + c.lng + ");way[" + cat.q + "](around:2000," + c.lat + "," + c.lng + "););out center 40;";
    try {
      const r = await fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:"data="+encodeURIComponent(oq)});
      const d = await r.json();
      const list:Place[] = d.elements.map((el:any)=>({
        id:"osm-"+el.id, name:el.tags?.name||cat.label,
        address:el.tags?.["addr:street"]||el.tags?.["addr:full"]||"",
        lat:el.lat||el.center?.lat, lng:el.lon||el.center?.lon, category:catKey,
      })).filter((p:Place)=>p.lat&&p.lng);
      setNearbyList(list);
      const maplibregl = ml();
      list.forEach(p => {
        const el = document.createElement("div");
        el.style.cssText = "width:20px;height:20px;background:" + cat.color + ";border-radius:50%;border:2.5px solid white;box-shadow:0 2px 6px rgba(0,0,0,.25);cursor:pointer";
        el.onclick = () => selectPlace(p);
        if (mapInst.current && maplibregl)
          nearPins.current.push(new maplibregl.Marker({element:el}).setLngLat([p.lng,p.lat]).addTo(mapInst.current));
      });
    } catch { setNearbyList([]); }
    setLoadNearby(false);
  };

  /* Directions via OSRM */
  const getDir = async () => {
    if (!dirFrom.trim()||!dirTo.trim()) return;
    setLoadDir(true); setDirRes(null);
    const geo = async (q:string) => {
      const r = await fetch("https://photon.komoot.io/api/?q=" + encodeURIComponent(q) + "&limit=1");
      const d = await r.json(); const f = d.features?.[0];
      return f ? {lng:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]} : null;
    };
    try {
      const [from,to] = await Promise.all([geo(dirFrom),geo(dirTo)]);
      if (!from||!to) { setDirRes({km:"?",time:"Cannot find locations",steps:[]}); return; }
      const r = await fetch("https://router.project-osrm.org/route/v1/" + dirMode + "/" + from.lng + "," + from.lat + ";" + to.lng + "," + to.lat + "?steps=true&geometries=geojson");
      const d = await r.json();
      if (d.code!=="Ok") { setDirRes({km:"?",time:"Route not found",steps:[]}); return; }
      const route = d.routes[0];
      const km = (route.distance/1000).toFixed(1);
      const mins = Math.round(route.duration/60);
      const time = mins<60 ? mins+" min" : Math.floor(mins/60)+"h "+mins%60+"m";
      const steps = route.legs[0].steps.map((s:any)=>s.maneuver?.instruction||s.maneuver?.type||"Continue").filter(Boolean);
      const m = mapInst.current; const maplibregl = ml();
      if (m && maplibregl) {
        ["route","route-bg"].forEach(id=>{ if(m.getLayer(id))m.removeLayer(id); if(m.getSource(id))m.removeSource(id); });
        m.addSource("route-bg",{type:"geojson",data:{type:"Feature",geometry:route.geometry}});
        m.addLayer({id:"route-bg",type:"line",source:"route-bg",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":"white","line-width":8}});
        m.addSource("route",{type:"geojson",data:{type:"Feature",geometry:route.geometry}});
        m.addLayer({id:"route",type:"line",source:"route",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":"#1a73e8","line-width":5}});
        const coords = route.geometry.coordinates;
        const bounds = coords.reduce((b:any,c:any)=>b.extend(c),new maplibregl.LngLatBounds(coords[0],coords[0]));
        m.fitBounds(bounds,{padding:80});
      }
      setDirRes({km,time,steps});
    } catch { setDirRes({km:"?",time:"Routing error. Try again.",steps:[]}); }
    setLoadDir(false);
  };

  /* GPS */
  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(p => {
      mapInst.current?.flyTo({center:[p.coords.longitude,p.coords.latitude],zoom:16});
      setLocating(false);
    }, () => setLocating(false), {enableHighAccuracy:true});
  };

  /* Share link */
  const sharePlace = (p:Place) => {
    const url = location.origin + "/maps?lat=" + p.lat + "&lng=" + p.lng + "&name=" + encodeURIComponent(p.name);
    if (navigator.share) navigator.share({title:p.name,url});
    else navigator.clipboard.writeText(url).then(()=>alert("Link copied!"));
  };

  const catDef = CATS.find(c=>c.key===nearbyCat);
  const sb = "flex flex-col bg-white border-r border-gray-200 shadow-xl z-20 transition-all duration-300 overflow-hidden";

  return (
    <div className="flex flex-col" style={{height:"100dvh"}}>
      <Header />
      <div className="flex flex-1 overflow-hidden relative">

        {/* Sidebar */}
        <aside className={sb + (sidebarOpen ? " w-full md:w-[380px]" : " w-0") + " absolute md:relative inset-0 md:inset-auto max-h-[60vh] md:max-h-full"}>
          {/* Search bar */}
          <div className="p-3 border-b border-gray-100 bg-white shrink-0">
            <div className="relative">
              <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none">
                {loadSug ? <Loader2 className="w-4 h-4 text-gray-400 animate-spin"/> : <Search className="w-4 h-4 text-gray-500"/>}
              </div>
              <input value={q} onChange={e=>onQ(e.target.value)} onKeyDown={e=>e.key==="Escape"&&setSugs([])}
                placeholder="Search Sholok Maps"
                className="w-full pl-10 pr-9 py-2.5 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"/>
              {q&&<button onClick={()=>{setQ("");setSugs([]);setPlace(null);setView("home");nearPins.current.forEach(m=>m.remove());nearPins.current=[];pinRef.current?.remove();}} className="absolute right-3 inset-y-0 flex items-center"><X className="w-4 h-4 text-gray-400"/></button>}
              {sugs.length>0&&(
                <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden">
                  {sugs.map((s,i)=>(
                    <button key={i} onClick={()=>{setSugs([]);selectPlace({id:"s"+i+"-"+s.lat,name:s.name,address:s.sub,lat:s.lat,lng:s.lng});}} className="w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 text-left transition-colors">
                      <MapPin className="w-4 h-4 text-gray-400 mt-0.5 shrink-0"/>
                      <div><div className="text-sm font-medium text-gray-800">{s.name}</div>{s.sub&&<div className="text-xs text-gray-500">{s.sub}</div>}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Category chips */}
            <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1 scrollbar-hide">
              {CATS.map(cat=>(
                <button key={cat.key} onClick={()=>fetchNearby(cat.key)}
                  className={"flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-all shrink-0 " + (nearbyCat===cat.key ? "text-white border-transparent" : "bg-white text-gray-600 border-gray-200 hover:border-blue-300")}
                  style={nearbyCat===cat.key ? {background:cat.color,borderColor:cat.color} : {}}>
                  <cat.Icon className="w-3 h-3"/>{cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto">
            {/* Place details */}
            {view==="place"&&place&&(
              <div>
                <button onClick={()=>{setView("home");setPlace(null);pinRef.current?.remove();setQ("");}} className="flex items-center gap-2 px-4 py-3 text-sm text-blue-600 hover:bg-gray-50 w-full text-left border-b border-gray-100">
                  <ArrowLeft className="w-4 h-4"/>Back
                </button>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h2 className="text-xl font-semibold text-gray-900 leading-tight">{place.name}</h2>
                    {place.category&&<span className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded-full shrink-0 capitalize">{place.category}</span>}
                  </div>
                  {place.address&&<p className="text-sm text-gray-500 mb-1">{place.address}</p>}
                  <p className="text-xs text-gray-400 mb-4 flex items-center gap-1"><MapPin className="w-3 h-3"/>{place.lat.toFixed(5)}, {place.lng.toFixed(5)}</p>
                  <div className="grid grid-cols-3 gap-2 mb-5">
                    <button onClick={()=>{setDirTo(place.name);setView("dir");}} className="flex flex-col items-center gap-1 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-medium hover:bg-blue-100"><Navigation className="w-4 h-4"/>Directions</button>
                    <button onClick={()=>toggleSave(place)} className={"flex flex-col items-center gap-1 p-3 rounded-xl border text-xs font-medium transition-all " + (isSaved(place) ? "bg-red-50 border-red-200 text-red-600" : "bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100")}><Heart className={"w-4 h-4 " + (isSaved(place)?"fill-current":"")}/>{isSaved(place)?"Saved":"Save"}</button>
                    <button onClick={()=>sharePlace(place)} className="flex flex-col items-center gap-1 p-3 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 text-xs font-medium hover:bg-gray-100"><Share2 className="w-4 h-4"/>Share</button>
                  </div>
                  <div className="rounded-xl bg-gray-50 border border-gray-100 p-3 text-xs text-gray-600 mb-4">
                    <div className="font-semibold text-gray-700 mb-2">Location Details</div>
                    <div>Lat: {place.lat.toFixed(6)} · Lng: {place.lng.toFixed(6)}</div>
                    {place.category&&<div className="capitalize mt-1">Type: {place.category}</div>}
                  </div>
                  <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Nearby</div>
                  <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
                    {CATS.slice(0,6).map(cat=>(
                      <button key={cat.key} onClick={()=>fetchNearby(cat.key)} className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs whitespace-nowrap border border-gray-200 hover:border-blue-300 text-gray-600 shrink-0">
                        <cat.Icon className="w-3 h-3"/>{cat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Nearby */}
            {view==="nearby"&&(
              <div>
                <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
                  <button onClick={()=>{setView(place?"place":"home");setNearbyList([]);setNearbyCat("");nearPins.current.forEach(m=>m.remove());nearPins.current=[];}} className="text-blue-600 p-1"><ArrowLeft className="w-4 h-4"/></button>
                  <span className="text-sm font-medium" style={{color:catDef?.color}}>{catDef?.label} Nearby</span>
                </div>
                {loadNearby ? (
                  <div className="flex items-center justify-center py-12 gap-2 text-gray-400 text-sm"><Loader2 className="w-5 h-5 animate-spin"/>Finding places...</div>
                ) : nearbyList.length===0 ? (
                  <div className="text-center py-10 text-sm text-gray-400">No places found nearby</div>
                ) : (
                  <>
                    <div className="px-4 py-2 text-xs text-gray-500 border-b">{nearbyList.length} places within 2km</div>
                    {nearbyList.map(p=>(
                      <button key={p.id} onClick={()=>selectPlace(p)} className="w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 text-left transition-colors border-b border-gray-50">
                        <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{background:(catDef?.color||"#888")+"20"}}>
                          {catDef&&<catDef.Icon className="w-4 h-4" style={{color:catDef.color}}/>}
                        </div>
                        <div><div className="text-sm font-medium text-gray-800">{p.name}</div>{p.address&&<div className="text-xs text-gray-500">{p.address}</div>}</div>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* Directions */}
            {view==="dir"&&(
              <div className="p-4">
                <button onClick={()=>setView(place?"place":"home")} className="flex items-center gap-2 text-blue-600 text-sm mb-4"><ArrowLeft className="w-4 h-4"/>Back</button>
                <div className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-4"><Navigation className="w-4 h-4 text-blue-600"/>Directions</div>
                <div className="space-y-2 mb-3">
                  <div className="relative"><div className="absolute left-3 inset-y-0 flex items-center"><div className="w-2.5 h-2.5 rounded-full bg-blue-500"/></div><input value={dirFrom} onChange={e=>setDirFrom(e.target.value)} placeholder="Starting point" className="w-full pl-8 pr-3 py-2.5 bg-gray-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"/></div>
                  <div className="relative"><div className="absolute left-3 inset-y-0 flex items-center"><MapPin className="w-3.5 h-3.5 text-red-500"/></div><input value={dirTo} onChange={e=>setDirTo(e.target.value)} placeholder="Destination" className="w-full pl-8 pr-3 py-2.5 bg-gray-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"/></div>
                </div>
                <div className="flex gap-1.5 mb-4">
                  {(["driving","walking","cycling"] as const).map(m=>(
                    <button key={m} onClick={()=>setDirMode(m)} className={"flex-1 py-2 rounded-lg text-xs font-medium border capitalize transition-all " + (dirMode===m ? "bg-blue-600 text-white border-blue-600" : "text-gray-600 border-gray-200 hover:border-blue-300")}>{m==="driving"?"🚗 ":m==="walking"?"🚶 ":"🚲 "}{m}</button>
                  ))}
                </div>
                <button onClick={getDir} disabled={loadDir} className="w-full py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-2">
                  {loadDir?<><Loader2 className="w-4 h-4 animate-spin"/>Calculating...</>:"Get Directions"}
                </button>
                {dirRes&&(
                  <div className="mt-4 rounded-xl bg-blue-50 border border-blue-100 p-4">
                    <div className="text-base font-bold text-blue-800 mb-1">{dirRes.km} km · {dirRes.time}</div>
                    <div className="text-xs text-blue-500 mb-3">Via OSRM · No real-time traffic</div>
                    {dirRes.steps.length>0&&<div className="space-y-2">{dirRes.steps.slice(0,10).map((s,i)=>(
                      <div key={i} className="flex items-start gap-2 text-xs text-blue-700">
                        <span className="shrink-0 w-5 h-5 bg-blue-200 rounded-full flex items-center justify-center text-[10px] font-bold">{i+1}</span>{s}
                      </div>
                    ))}</div>}
                  </div>
                )}
              </div>
            )}

            {/* Home */}
            {view==="home"&&(
              <div className="divide-y divide-gray-100">
                {!mlReady&&<div className="flex items-center justify-center py-6 gap-2 text-gray-400 text-sm"><Loader2 className="w-4 h-4 animate-spin"/>Loading map...</div>}
                {recent.length>0&&(
                  <div className="p-4">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Recent</div>
                    {recent.slice(0,5).map(p=>(
                      <button key={p.id} onClick={()=>selectPlace(p)} className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-gray-50 rounded-lg px-2 -mx-2">
                        <Clock className="w-4 h-4 text-gray-400 shrink-0"/>
                        <div><div className="text-sm text-gray-800">{p.name}</div>{p.address&&<div className="text-xs text-gray-500 truncate max-w-xs">{p.address}</div>}</div>
                      </button>
                    ))}
                  </div>
                )}
                {saved.length>0&&(
                  <div className="p-4">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Saved Places</div>
                    {saved.map(p=>(
                      <button key={p.id} onClick={()=>selectPlace(p)} className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-gray-50 rounded-lg px-2 -mx-2 group">
                        <Heart className="w-4 h-4 text-red-400 shrink-0 fill-current"/>
                        <div className="flex-1 min-w-0"><div className="text-sm text-gray-800 truncate">{p.name}</div>{p.address&&<div className="text-xs text-gray-500 truncate">{p.address}</div>}</div>
                        <button onClick={e=>{e.stopPropagation();toggleSave(p);}} className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-red-500 p-1"><X className="w-3.5 h-3.5"/></button>
                      </button>
                    ))}
                  </div>
                )}
                {mlReady&&recent.length===0&&saved.length===0&&(
                  <div className="p-8 text-center text-gray-400">
                    <MapPin className="w-10 h-10 mx-auto mb-3 text-gray-300"/>
                    <div className="text-sm font-medium text-gray-500">Explore Bangladesh</div>
                    <div className="text-xs mt-1">Search places or tap the map</div>
                  </div>
                )}
                <div className="p-4">
                  <div className="rounded-xl bg-amber-50 border border-amber-100 p-3 text-xs text-amber-700">
                    <span className="font-semibold">Map info: </span>
                    MapLibre GL JS + OpenStreetMap · Photon geocoder · OSRM routing · All free, no Google API key required.
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Map area */}
        <div className="flex-1 relative min-w-0">
          {!mlReady&&(
            <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-10">
              <div className="text-center text-gray-500">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500"/>
                <div className="text-sm">Loading map...</div>
              </div>
            </div>
          )}
          <div ref={mapDiv} style={{width:"100%",height:"100%"}}/>
          {/* Mobile toggle */}
          <button onClick={()=>setSidebarOpen(v=>!v)} className="absolute top-3 left-3 z-10 md:hidden w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center border border-gray-200">
            {sidebarOpen?<X className="w-5 h-5 text-gray-700"/>:<Menu className="w-5 h-5 text-gray-700"/>}
          </button>
          {/* Controls */}
          <div className="absolute bottom-14 right-3 flex flex-col gap-2 z-10">
            <button onClick={locate} className="w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center hover:bg-gray-50 border border-gray-200">
              {locating?<Loader2 className="w-5 h-5 text-blue-600 animate-spin"/>:<LocateFixed className="w-5 h-5 text-gray-600"/>}
            </button>
            <div className="relative">
              <button onClick={()=>setLayerMenu(v=>!v)} className="w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center hover:bg-gray-50 border border-gray-200">
                <Layers className="w-5 h-5 text-gray-600"/>
              </button>
              {layerMenu&&(
                <div className="absolute right-12 bottom-0 bg-white rounded-xl shadow-xl border border-gray-200 p-1.5 flex flex-col gap-0.5 min-w-[130px]">
                  {([["street","Map"],["satellite","Satellite"],["dark","Dark"]] as const).map(([k,label])=>(
                    <button key={k} onClick={()=>{setLayer(k);setLayerMenu(false);}} className={"px-3 py-2 rounded-lg text-xs text-left transition-colors " + (layer===k?"bg-blue-600 text-white":"hover:bg-gray-100 text-gray-700")}>{label}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {/* Directions button */}
          <button onClick={()=>{setView("dir");setSidebarOpen(true);}} className="hidden md:flex absolute bottom-5 left-1/2 -translate-x-1/2 z-10 bg-blue-600 text-white px-5 py-2.5 rounded-full shadow-lg text-sm font-medium items-center gap-2 hover:bg-blue-700">
            <Navigation className="w-4 h-4"/>Directions
          </button>
        </div>
      </div>
    </div>
  );
}
