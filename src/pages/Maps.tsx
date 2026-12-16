import { useEffect, useRef, useState, useCallback } from "react";

import {
  Search, X, MapPin, Navigation, Layers, Heart, Clock, ArrowLeft,
  Utensils, Hotel, Activity, ShoppingBag, GraduationCap, Zap, Coffee,
  TreePine, Menu, Share2, Loader2, LocateFixed, AlertTriangle, Shield,
  Crosshair, Route, Trash2, ChevronUp, ChevronDown, Bell,
  Copy, QrCode, Gauge, Fuel, Bus, Train, Flame, Building2, Settings,
} from "lucide-react";

/* ── CDN ───────────────────────────────────────── */
const ML_VER = "4.7.1";
const ML_CSS = "https://unpkg.com/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.css";
const ML_JS  = "https://unpkg.com/maplibre-gl@" + ML_VER + "/dist/maplibre-gl.js";
const ml = () => (window as any).maplibregl as any;
const DHAKA = { lng: 90.4125, lat: 23.8103 };
const RED = "#E53935";
const STYLES: Record<string, any> = {
  street:    "https://tiles.openfreemap.org/styles/liberty",
  dark:      "https://tiles.openfreemap.org/styles/dark",
  satellite: { version:8, sources:{ sat:{ type:"raster", tiles:["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize:256, attribution:"Esri" } }, layers:[{ id:"sat", type:"raster", source:"sat" }] },
};

/* ── Category data ──────────────────────────────── */
const CATS = [
  { key:"restaurant", label:"Restaurants",  emoji:"🍽️", color:"#E53935", q:"amenity=restaurant" },
  { key:"hotel",      label:"Hotels",        emoji:"🏨", color:"#1565C0", q:"tourism=hotel" },
  { key:"hospital",   label:"Hospitals",     emoji:"🏥", color:"#2E7D32", q:"amenity=hospital" },
  { key:"pharmacy",   label:"Pharmacy",      emoji:"💊", color:"#6A1B9A", q:"amenity=pharmacy" },
  { key:"atm",        label:"ATMs",          emoji:"🏧", color:"#F57F17", q:"amenity=atm" },
  { key:"bank",       label:"Banks",         emoji:"🏦", color:"#1976D2", q:"amenity=bank" },
  { key:"petrol",     label:"Petrol",        emoji:"⛽", color:"#E65100", q:"amenity=fuel" },
  { key:"shopping",   label:"Shopping",      emoji:"🛒", color:"#C2185B", q:"shop=supermarket" },
  { key:"mall",       label:"Malls",         emoji:"🏬", color:"#7B1FA2", q:"shop=mall" },
  { key:"school",     label:"Schools",       emoji:"🏫", color:"#0288D1", q:"amenity=school" },
  { key:"cafe",       label:"Cafes",         emoji:"☕", color:"#795548", q:"amenity=cafe" },
  { key:"park",       label:"Parks",         emoji:"🌳", color:"#388E3C", q:"leisure=park" },
  { key:"police",     label:"Police",        emoji:"🚔", color:"#283593", q:"amenity=police" },
  { key:"fire",       label:"Fire Station",  emoji:"🚒", color:"#B71C1C", q:"amenity=fire_station" },
  { key:"bus",        label:"Bus Stations",  emoji:"🚌", color:"#00838F", q:"amenity=bus_station" },
  { key:"train",      label:"Train",         emoji:"🚆", color:"#4527A0", q:"railway=station" },
  { key:"tourist",    label:"Tourist",       emoji:"🗺️", color:"#1B5E20", q:"tourism=attraction" },
  { key:"mosque",     label:"Mosques",       emoji:"🕌", color:"#1A237E", q:"amenity=place_of_worship" },
];

/* ── Types ──────────────────────────────────────── */
interface Place { id:string; name:string; address:string; lat:number; lng:number; cat?:string; }
interface GPSData { lat:number; lng:number; accuracy:number; speed:number|null; heading:number|null; alt:number|null; }
interface TrackPt { lat:number; lng:number; t:number; }
interface Geofence { id:string; name:string; lat:number; lng:number; radius:number; type:"safe"|"alert"; }

/* ── Geocoding: Photon (OSM) autocomplete, Nominatim fallback for explicit lookups ── */
type SugKey = "main"|"from"|"to";
const PHOTON = "https://photon.komoot.io/api/";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const SUG_TTL = 10*60*1000, SUG_MAX = 150;
const sugCache = new Map<string,{t:number;v:Place[]}>();

function mapPhoton(d:any):Place[] {
  const seen = new Set<string>(); const out:Place[] = [];
  for (const f of d?.features||[]) {
    const p = f.properties||{}; const co = f.geometry?.coordinates;
    if (!co||co.length<2||!isFinite(co[0])||!isFinite(co[1])) continue;
    const name = p.name||[p.housenumber,p.street].filter(Boolean).join(" ")||p.city||p.state||p.country;
    if (!name) continue;
    const parts:string[] = [];
    [p.street&&p.street!==name?p.street:"", p.district||p.locality||"", p.city||p.county||"", p.state||"", p.country||""].forEach((x:string)=>{
      if (x&&x!==name&&parts[parts.length-1]!==x) parts.push(x);
    });
    const address = parts.slice(0,3).join(", ");
    const key = (name+"|"+address).toLowerCase();
    if (seen.has(key)) continue; seen.add(key);
    out.push({id:"ph-"+(p.osm_type||"")+(p.osm_id||"")+"-"+co[1].toFixed(5)+","+co[0].toFixed(5),name,address,lat:co[1],lng:co[0]});
  }
  return out;
}

async function photonSuggest(q:string, c:{lat:number;lng:number}, signal?:AbortSignal):Promise<Place[]> {
  const t = q.trim();
  const key = t.toLowerCase()+"|"+c.lat.toFixed(0)+","+c.lng.toFixed(0);
  const hit = sugCache.get(key);
  if (hit&&Date.now()-hit.t<SUG_TTL) return hit.v;
  const url = PHOTON+"?q="+encodeURIComponent(t)+"&limit=8&lang=en&zoom=6&location_bias_scale=0.6&lat="+c.lat.toFixed(4)+"&lon="+c.lng.toFixed(4);
  const r = await fetch(url,{signal});
  if (!r.ok) throw new Error("HTTP "+r.status);
  const v = mapPhoton(await r.json());
  sugCache.delete(key); sugCache.set(key,{t:Date.now(),v});
  if (sugCache.size>SUG_MAX) sugCache.delete(sugCache.keys().next().value as string);
  return v;
}

async function resolveText(q:string, c:{lat:number;lng:number}):Promise<Place|null> {
  try { const l = await photonSuggest(q,c); if (l[0]) return l[0]; } catch {}
  try {
    const r = await fetch(NOMINATIM+"?format=jsonv2&limit=1&accept-language=en&q="+encodeURIComponent(q.trim()));
    if (!r.ok) return null;
    const f = (await r.json())[0]; if (!f) return null;
    const dn:string[] = String(f.display_name||"").split(",").map((s:string)=>s.trim());
    return {id:"nm-"+f.osm_type+f.osm_id,name:f.name||dn[0]||q,address:dn.slice(1,4).join(", "),lat:parseFloat(f.lat),lng:parseFloat(f.lon)};
  } catch { return null; }
}

/* ── LocalStorage ───────────────────────────────── */
const LS = { saved:"sm_saved3", recent:"sm_recent3", history:"sm_hist3", gf:"sm_gf3" };
function loadLS<T>(k:string, d:T): T { try { return JSON.parse(localStorage.getItem(k)||"null") ?? d; } catch { return d; } }
function saveLS(k:string, v:unknown) { try { localStorage.setItem(k,JSON.stringify(v)); } catch {} }

/* ── Geo helpers ────────────────────────────────── */
function circleGeoJSON(lat:number, lng:number, radiusM:number) {
  const pts = 64, coords:number[][] = [];
  for (let i=0;i<=pts;i++) {
    const a=(i*360/pts)*Math.PI/180;
    coords.push([lng+(radiusM/(111320*Math.cos(lat*Math.PI/180)))*Math.sin(a), lat+(radiusM/111320)*Math.cos(a)]);
  }
  return { type:"Feature", geometry:{ type:"Polygon", coordinates:[coords] } };
}
function haversine(la1:number,lo1:number,la2:number,lo2:number) {
  const R=6371000,dLa=((la2-la1)*Math.PI)/180,dLo=((lo2-lo1)*Math.PI)/180;
  const a=Math.sin(dLa/2)**2+Math.cos(la1*Math.PI/180)*Math.cos(la2*Math.PI/180)*Math.sin(dLo/2)**2;
  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

type TabKey = "map"|"search"|"nearby"|"routes"|"tools";
type LayerKey = "street"|"dark"|"satellite";
type DirMode = "driving"|"walking"|"cycling";

/* ══════════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════════ */
export default function Maps() {
  /* refs */
  const mapDiv    = useRef<HTMLDivElement>(null);
  const mapInst   = useRef<any>(null);
  const pinRef    = useRef<any>(null);
  const nearPins  = useRef<any[]>([]);
  const watchRef  = useRef<number|null>(null);
  const histRef   = useRef<TrackPt[]>([]);
  const sugReq    = useRef<Record<SugKey,{id:number;ctl:AbortController|null;timer:ReturnType<typeof setTimeout>|undefined}>>({main:{id:0,ctl:null,timer:undefined},from:{id:0,ctl:null,timer:undefined},to:{id:0,ctl:null,timer:undefined}});
  const dirPins   = useRef<{from:any;to:any}>({from:null,to:null});

  /* CDN */
  const [mlReady, setMlReady] = useState(false);

  /* Layout */
  const [tab, setTab]           = useState<TabKey>("map");
  const [sheet, setSheet]       = useState(false);
  const [sheetFull, setSheetFull] = useState(false);
  const [layer, setLayer]       = useState<LayerKey>("street");
  const [layerMenu, setLayerMenu] = useState(false);

  /* Search */
  const [q, setQ]               = useState("");
  const [sugs, setSugs]         = useState<Place[]>([]);
  const [sugMeta, setSugMeta]   = useState<Record<SugKey,{loading:boolean;err:string;q:string}>>({main:{loading:false,err:"",q:""},from:{loading:false,err:"",q:""},to:{loading:false,err:"",q:""}});
  const [hi, setHi]             = useState<Record<SugKey,number>>({main:-1,from:-1,to:-1});
  const loadSug = sugMeta.main.loading;

  /* Place */
  const [place, setPlace]       = useState<Place|null>(null);

  /* Nearby */
  const [nearbyCat, setNearbyCat]     = useState("");
  const [nearbyList, setNearbyList]   = useState<Place[]>([]);
  const [loadNearby, setLoadNearby]   = useState(false);

  /* Directions */
  const [dirFrom, setDirFrom]   = useState("");
  const [dirTo, setDirTo]       = useState("");
  const [dirMode, setDirMode]   = useState<DirMode>("driving");
  const [dirRes, setDirRes]     = useState<{km:string;time:string;steps:string[]}|null>(null);
  const [loadDir, setLoadDir]   = useState(false);
  const [fromSugs, setFromSugs] = useState<Place[]>([]);
  const [toSugs, setToSugs]     = useState<Place[]>([]);
  const [fromPlace, setFromPlace] = useState<Place|null>(null);
  const [toPlace, setToPlace]     = useState<Place|null>(null);

  /* Saved / Recent */
  const [saved, setSaved]       = useState<Place[]>(()=>loadLS(LS.saved,[]));
  const [recent, setRecent]     = useState<Place[]>(()=>loadLS(LS.recent,[]));

  /* GPS */
  const [gps, setGps]           = useState<GPSData|null>(null);
  const [tracking, setTracking] = useState(false);
  const [trackHistory, setTrackHistory] = useState<TrackPt[]>(()=>loadLS(LS.history,[]));

  /* Geofences */
  const [geofences, setGeofences] = useState<Geofence[]>(()=>loadLS(LS.gf,[]));
  const [gfAlert, setGfAlert]   = useState<string|null>(null);
  const [addingGf, setAddingGf] = useState(false);
  const [newGfCenter, setNewGfCenter] = useState<{lat:number;lng:number}|null>(null);
  const [newGfName, setNewGfName] = useState("");
  const [newGfRadius, setNewGfRadius] = useState(500);
  const [newGfType, setNewGfType] = useState<"safe"|"alert">("safe");

  /* SOS */
  const [sosConfirm, setSosConfirm] = useState(false);

  /* Share */
  const [copied, setCopied]     = useState("");

  /* ── CDN Load ─────────────────────────────────── */
  useEffect(() => {
    if ((window as any).maplibregl) { setMlReady(true); return; }
    if (!document.querySelector('[data-mlcss]')) {
      const link=document.createElement("link"); link.rel="stylesheet"; link.href=ML_CSS; link.dataset.mlcss="1"; document.head.appendChild(link);
    }
    const s=document.createElement("script"); s.src=ML_JS; s.async=true; s.onload=()=>setMlReady(true); document.head.appendChild(s);
  }, []);

  /* ── Map Init ─────────────────────────────────── */
  const addOverlays = useCallback(() => {
    const m=mapInst.current; if (!m||!m.isStyleLoaded()) return;
    if (gps) addGPSToMap(m, gps.lat, gps.lng, gps.accuracy);
    if (histRef.current.length>1) addHistoryToMap(m);
    geofences.forEach(gf=>addGfToMap(m,gf));
  }, [gps, geofences]);

  useEffect(() => {
    if (!mlReady||!mapDiv.current||mapInst.current) return;
    const ML=ml();
    const m=new ML.Map({
      container:mapDiv.current, style:STYLES.street,
      center:[DHAKA.lng,DHAKA.lat], zoom:11, attributionControl:false,
    });
    m.addControl(new ML.AttributionControl({compact:true}),"bottom-right");
    m.addControl(new ML.NavigationControl({showCompass:true}),"top-right");
    m.addControl(new ML.ScaleControl({unit:"metric"}),"bottom-left");
    m.on("style.load", ()=>addOverlays());
    m.on("click", handleMapClick);
    mapInst.current=m;
    histRef.current=loadLS(LS.history,[]);
    const p=new URLSearchParams(location.search);
    const pLat=parseFloat(p.get("lat")||""),pLng=parseFloat(p.get("lng")||"");
    if (pLat&&pLng) m.once("idle",()=>selectPlace({id:"url",name:p.get("name")||"Shared Location",address:"",lat:pLat,lng:pLng}));
    return () => { stopTracking(); m.remove(); mapInst.current=null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mlReady]);

  /* ── Layer switch ─────────────────────────────── */
  useEffect(() => {
    const m=mapInst.current; if (!m) return;
    m.setStyle(STYLES[layer]);
  }, [layer]);

  /* ── GPS watch ────────────────────────────────── */
  useEffect(() => {
    if (!tracking) {
      if (watchRef.current!==null) { navigator.geolocation.clearWatch(watchRef.current); watchRef.current=null; }
      return;
    }
    if (!navigator.geolocation) { setTracking(false); return; }
    watchRef.current=navigator.geolocation.watchPosition(pos=>{
      const {latitude:lat,longitude:lng,accuracy,speed,heading,altitude}=pos.coords;
      const g:GPSData={lat,lng,accuracy,speed,heading,alt:altitude};
      setGps(g);
      const m=mapInst.current; if (m&&m.isStyleLoaded()) addGPSToMap(m,lat,lng,accuracy);
      checkGeofences(lat,lng);
      const now=Date.now();
      const h=histRef.current;
      if (!h.length||now-h[h.length-1].t>15000) {
        const updated=[...h.slice(-500),{lat,lng,t:now}];
        histRef.current=updated;
        setTrackHistory(updated);
        saveLS(LS.history,updated);
        const m2=mapInst.current; if (m2&&m2.isStyleLoaded()) addHistoryToMap(m2);
      }
    },()=>{},{enableHighAccuracy:true,maximumAge:5000});
    return ()=>{ if (watchRef.current!==null) navigator.geolocation.clearWatch(watchRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking]);

  /* ── Map helpers ─────────────────────────────── */
  function addGPSToMap(m:any, lat:number, lng:number, accuracy:number) {
    const circData=circleGeoJSON(lat,lng,accuracy);
    if (m.getSource("gps-acc")) { m.getSource("gps-acc").setData(circData); }
    else {
      m.addSource("gps-acc",{type:"geojson",data:circData});
      m.addLayer({id:"gps-acc-fill",type:"fill",source:"gps-acc",paint:{"fill-color":"#1565C0","fill-opacity":0.12}});
      m.addLayer({id:"gps-acc-line",type:"line",source:"gps-acc",paint:{"line-color":"#1565C0","line-width":1.5}});
    }
    const dotData={type:"Feature",geometry:{type:"Point",coordinates:[lng,lat]}};
    if (m.getSource("gps-dot")) { m.getSource("gps-dot").setData(dotData); }
    else {
      m.addSource("gps-dot",{type:"geojson",data:dotData});
      m.addLayer({id:"gps-dot",type:"circle",source:"gps-dot",paint:{"circle-radius":9,"circle-color":"#1565C0","circle-stroke-width":3,"circle-stroke-color":"white","circle-pitch-alignment":"map"}});
    }
  }

  function addHistoryToMap(m:any) {
    const h=histRef.current; if (h.length<2) return;
    const lineData={type:"Feature",geometry:{type:"LineString",coordinates:h.map(p=>[p.lng,p.lat])}};
    if (m.getSource("track-hist")) m.getSource("track-hist").setData(lineData);
    else {
      m.addSource("track-hist",{type:"geojson",data:lineData});
      m.addLayer({id:"track-hist",type:"line",source:"track-hist",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":RED,"line-width":2.5,"line-opacity":0.7}});
    }
  }

  function addGfToMap(m:any, gf:Geofence) {
    const color=gf.type==="safe"?"#2E7D32":RED;
    const data=circleGeoJSON(gf.lat,gf.lng,gf.radius);
    if (!m.getSource("gf-"+gf.id)) {
      m.addSource("gf-"+gf.id,{type:"geojson",data});
      m.addLayer({id:"gf-fill-"+gf.id,type:"fill",source:"gf-"+gf.id,paint:{"fill-color":color,"fill-opacity":0.08}});
      m.addLayer({id:"gf-line-"+gf.id,type:"line",source:"gf-"+gf.id,paint:{"line-color":color,"line-width":2,"line-dasharray":[4,3]}});
    }
  }

  function removeGfFromMap(gfId:string) {
    const m=mapInst.current; if (!m||!m.isStyleLoaded()) return;
    ["gf-fill-","gf-line-"].forEach(p=>{ if(m.getLayer(p+gfId))m.removeLayer(p+gfId); });
    if (m.getSource("gf-"+gfId)) m.removeSource("gf-"+gfId);
  }

  function stopTracking() {
    if (watchRef.current!==null) { navigator.geolocation.clearWatch(watchRef.current); watchRef.current=null; }
    setTracking(false);
  }

  function checkGeofences(lat:number, lng:number) {
    geofences.forEach(gf=>{
      if (haversine(lat,lng,gf.lat,gf.lng)<=gf.radius) setGfAlert("Inside: "+gf.name);
    });
  }

  /* ── Map click ───────────────────────────────── */
  const handleMapClick = useCallback(async (e:any) => {
    const {lng,lat}=e.lngLat;
    if (addingGf) { setNewGfCenter({lat,lng}); setAddingGf(false); return; }
    let name=lat.toFixed(5)+", "+lng.toFixed(5);
    try {
      const r=await fetch("https://nominatim.openstreetmap.org/reverse?lat="+lat+"&lon="+lng+"&format=json",{headers:{"User-Agent":"SholokMaps/1.0"}});
      const d=await r.json(); if (d.display_name) name=d.display_name.split(",")[0];
    } catch {}
    selectPlace({id:"tap-"+Date.now(),name,address:"",lat,lng});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[addingGf]);

  /* ── Search (shared controller: debounce, abort, stale-guard, cache) ── */
  const listSetters:Record<SugKey,(p:Place[])=>void> = {main:setSugs,from:setFromSugs,to:setToSugs};
  const cancelSuggest=(key:SugKey)=>{
    const s=sugReq.current[key]; clearTimeout(s.timer); s.ctl?.abort(); s.ctl=null; s.id++;
  };
  const closeSuggest=(key:SugKey)=>{
    cancelSuggest(key); listSetters[key]([]);
    setSugMeta(m=>({...m,[key]:{loading:false,err:"",q:""}})); setHi(h=>({...h,[key]:-1}));
  };
  const suggest=(key:SugKey,text:string)=>{
    cancelSuggest(key);
    const s=sugReq.current[key]; const id=s.id; const t=text.trim();
    setHi(h=>({...h,[key]:-1}));
    if (t.length<2){ listSetters[key]([]); setSugMeta(m=>({...m,[key]:{loading:false,err:"",q:""}})); return; }
    setSugMeta(m=>({...m,[key]:{loading:true,err:"",q:t}}));
    s.timer=setTimeout(async()=>{
      const ctl=new AbortController(); s.ctl=ctl;
      try {
        const c=mapInst.current?.getCenter()??DHAKA;
        const list=await photonSuggest(t,{lat:c.lat,lng:c.lng},ctl.signal);
        if (id!==s.id) return;
        listSetters[key](list); setSugMeta(m=>({...m,[key]:{loading:false,err:"",q:t}}));
      } catch (e:any) {
        if (e?.name==="AbortError"||id!==s.id) return;
        listSetters[key]([]);
        setSugMeta(m=>({...m,[key]:{loading:false,err:String(e?.message||"").includes("429")?"Too many searches. Please wait a moment and try again.":"Search is unavailable right now. Check your connection and try again.",q:t}}));
      }
    },300);
  };
  useEffect(()=>()=>{(["main","from","to"] as SugKey[]).forEach(k=>{const s=sugReq.current[k];clearTimeout(s.timer);s.ctl?.abort();});},[]);

  const onSugKey=(e:React.KeyboardEvent,key:SugKey,list:Place[],pick:(p:Place)=>void)=>{
    if (e.key==="ArrowDown"||e.key==="ArrowUp") {
      if (!list.length) return; e.preventDefault();
      const n=list.length; const cur=hi[key];
      setHi(h=>({...h,[key]:e.key==="ArrowDown"?(cur+1)%n:(cur-1+n)%n}));
    } else if (e.key==="Enter") {
      if (!list.length) return; e.preventDefault();
      pick(list[hi[key]>=0?hi[key]:0]);
    } else if (e.key==="Escape") { closeSuggest(key); }
  };

  const onSearch=(v:string)=>{ setQ(v); suggest("main",v); };

  /* ── Directions field pick ───────────────────── */
  const placeDirPin=(key:"from"|"to",p:Place)=>{
    const m=mapInst.current; const ML=ml();
    dirPins.current[key]?.remove(); dirPins.current[key]=null;
    if (!m||!ML) return;
    const el=document.createElement("div");
    if (key==="to") {
      el.style.cssText="width:28px;height:36px;";
      el.innerHTML='<svg viewBox="0 0 24 32" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 20 12 20S24 21 24 12C24 5.37 18.63 0 12 0z" fill="'+RED+'"/><circle cx="12" cy="12" r="5" fill="white"/></svg>';
    } else {
      el.style.cssText="width:18px;height:18px;border-radius:50%;background:#1565C0;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,.35);";
    }
    dirPins.current[key]=new ML.Marker({element:el,anchor:key==="to"?"bottom":"center"}).setLngLat([p.lng,p.lat]).addTo(m);
    m.flyTo({center:[p.lng,p.lat],zoom:14,essential:true});
  };
  const pickDir=(key:"from"|"to",p:Place)=>{
    closeSuggest(key);
    if (key==="from"){setDirFrom(p.name);setFromPlace(p);} else {setDirTo(p.name);setToPlace(p);}
    placeDirPin(key,p);
  };
  const editDir=(key:"from"|"to",v:string)=>{
    if (key==="from"){setDirFrom(v); if(fromPlace){setFromPlace(null);dirPins.current.from?.remove();dirPins.current.from=null;}}
    else {setDirTo(v); if(toPlace){setToPlace(null);dirPins.current.to?.remove();dirPins.current.to=null;}}
    suggest(key,v);
  };

  /* ── Select place ────────────────────────────── */
  const selectPlace=useCallback((p:Place)=>{
    closeSuggest("main"); setQ(p.name); setPlace(p);
    setSheet(true); setSheetFull(false); setTab("map");
    nearPins.current.forEach(m=>m.remove()); nearPins.current=[];
    pinRef.current?.remove();
    mapInst.current?.flyTo({center:[p.lng,p.lat],zoom:15,essential:true});
    const ML=ml();
    if (ML&&mapInst.current) {
      const el=document.createElement("div");
      el.style.cssText="width:28px;height:36px;cursor:pointer;";
      el.innerHTML='<svg viewBox="0 0 24 32" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 20 12 20S24 21 24 12C24 5.37 18.63 0 12 0z" fill="'+RED+'"/><circle cx="12" cy="12" r="5" fill="white"/></svg>';
      pinRef.current=new ML.Marker({element:el,anchor:"bottom"}).setLngLat([p.lng,p.lat]).addTo(mapInst.current);
    }
    setRecent(prev=>{const u=[p,...prev.filter(r=>r.id!==p.id)].slice(0,20);saveLS(LS.recent,u);return u;});
  },[]);

  const isSaved=(p:Place)=>saved.some(s=>s.id===p.id);
  const toggleSave=(p:Place)=>setSaved(prev=>{const u=isSaved(p)?prev.filter(s=>s.id!==p.id):[p,...prev];saveLS(LS.saved,u);return u;});

  /* ── Nearby ──────────────────────────────────── */
  const fetchNearby=async(catKey:string)=>{
    const cat=CATS.find(c=>c.key===catKey); if (!cat) return;
    if (nearbyCat===catKey&&nearbyList.length){setNearbyList([]);setNearbyCat("");return;}
    setNearbyCat(catKey); setLoadNearby(true);
    nearPins.current.forEach(m=>m.remove()); nearPins.current=[];
    const c=mapInst.current?.getCenter()??DHAKA;
    const oq=`[out:json][timeout:15];(node[${cat.q}](around:2000,${c.lat},${c.lng});way[${cat.q}](around:2000,${c.lat},${c.lng}););out center 40;`;
    try {
      const r=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",body:"data="+encodeURIComponent(oq)});
      const d=await r.json();
      const list:Place[]=d.elements.map((el:any)=>({
        id:"osm-"+el.id,name:el.tags?.name||cat.label,
        address:el.tags?.["addr:street"]||"",
        lat:el.lat||el.center?.lat,lng:el.lon||el.center?.lon,cat:catKey,
      })).filter((p:Place)=>p.lat&&p.lng);
      setNearbyList(list);
      const ML=ml();
      list.forEach(p=>{
        const el=document.createElement("div");
        el.style.cssText=`width:26px;height:26px;background:${cat.color};border-radius:50%;border:2.5px solid white;box-shadow:0 2px 8px rgba(0,0,0,.3);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:12px;line-height:1;`;
        el.textContent=cat.emoji;
        el.onclick=()=>selectPlace(p);
        if (mapInst.current&&ML) nearPins.current.push(new ML.Marker({element:el}).setLngLat([p.lng,p.lat]).addTo(mapInst.current));
      });
    } catch {setNearbyList([]);}
    setLoadNearby(false);
  };

  /* ── Directions ──────────────────────────────── */
  const getDirections=async()=>{
    if (!dirFrom.trim()||!dirTo.trim()) return;
    setLoadDir(true); setDirRes(null);
    const ctr=mapInst.current?.getCenter()??DHAKA;
    const resolve=async(text:string,sel:Place|null)=>sel&&sel.name===text?sel:resolveText(text,{lat:ctr.lat,lng:ctr.lng});
    try {
      const [from,to]=await Promise.all([resolve(dirFrom,fromPlace),resolve(dirTo,toPlace)]);
      if (!from||!to){setDirRes({km:"?",time:"Cannot find "+(!from?"starting point \""+dirFrom+"\"":"destination \""+dirTo+"\""),steps:[]});setLoadDir(false);return;}
      const routeBase=dirMode==="walking"?"https://routing.openstreetmap.de/routed-foot/route/v1/foot":dirMode==="cycling"?"https://routing.openstreetmap.de/routed-bike/route/v1/bike":"https://router.project-osrm.org/route/v1/driving";
      const r=await fetch(`${routeBase}/${from.lng},${from.lat};${to.lng},${to.lat}?steps=true&geometries=geojson`);
      const d=await r.json();
      if (d.code!=="Ok"){setDirRes({km:"?",time:"Route not found",steps:[]});setLoadDir(false);return;}
      const route=d.routes[0];
      const km=(route.distance/1000).toFixed(1);
      const mins=Math.round(route.duration/60);
      const time=mins<60?mins+" min":Math.floor(mins/60)+"h "+(mins%60)+"m";
      const steps=route.legs[0].steps.map((s:any)=>{
        const t=s.maneuver?.type||"";const mod=s.maneuver?.modifier?" ("+s.maneuver.modifier+")":"";const nm=s.name?" on "+s.name:"";
        return (t+mod+nm).trim()||"Continue";
      }).filter(Boolean);
      const m=mapInst.current; const ML=ml();
      const addRouteToMap=()=>{
        ["route","route-bg"].forEach(id=>{if(m!.getLayer(id))m!.removeLayer(id);if(m!.getSource(id))m!.removeSource(id);});
        m!.addSource("route-bg",{type:"geojson",data:{type:"Feature",geometry:route.geometry}});
        m!.addLayer({id:"route-bg",type:"line",source:"route-bg",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":"white","line-width":10}});
        m!.addSource("route",{type:"geojson",data:{type:"Feature",geometry:route.geometry}});
        m!.addLayer({id:"route",type:"line",source:"route",layout:{"line-join":"round","line-cap":"round"},paint:{"line-color":"#1565C0","line-width":6}});
        const coords=route.geometry.coordinates;
        const bounds=coords.reduce((b:any,cc:any)=>b.extend(cc),new ML.LngLatBounds(coords[0],coords[0]));
        m!.fitBounds(bounds,{padding:{top:80,bottom:220,left:40,right:40}});
      };
      if(m&&ML){try{addRouteToMap();}catch{m.once("idle",()=>{try{addRouteToMap();}catch{}});}}
      setDirRes({km,time,steps});
      setSheetFull(false);
    } catch {setDirRes({km:"?",time:"Routing error",steps:[]});}
    setLoadDir(false);
  };

  /* ── GPS ─────────────────────────────────────── */
  const locateOnce=()=>{
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos=>{
      const {latitude:lat,longitude:lng,accuracy}=pos.coords;
      mapInst.current?.flyTo({center:[lng,lat],zoom:16,essential:true});
      const m=mapInst.current; if (m&&m.isStyleLoaded()) addGPSToMap(m,lat,lng,accuracy);
    },()=>{},{enableHighAccuracy:true});
  };

  const toggleTracking=()=>{
    if (tracking){stopTracking();return;}
    if (!navigator.geolocation){alert("Geolocation not supported");return;}
    setTracking(true); mapInst.current?.flyTo({zoom:16});
  };

  /* ── SOS ─────────────────────────────────────── */
  const sendSOS=()=>{
    if (!gps) return;
    const msg=`\u{1F198} SOS EMERGENCY - I need help!\n\n\u{1F4CD} My location: ${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}\n\u{1F5FA}️ Google Maps: https://www.google.com/maps?q=${gps.lat},${gps.lng}\n\u{23F0} Time: ${new Date().toLocaleString()}`;
    if (navigator.share) navigator.share({title:"\u{1F198} SOS Emergency",text:msg}).catch(()=>{});
    else { navigator.clipboard.writeText(msg); setCopied("sos"); setTimeout(()=>setCopied(""),2000); }
    setSosConfirm(false);
  };

  /* ── Share ───────────────────────────────────── */
  const sharePlace=(p:Place)=>{
    const url=location.origin+"/maps?lat="+p.lat+"&lng="+p.lng+"&name="+encodeURIComponent(p.name);
    if (navigator.share) navigator.share({title:p.name,url}).catch(()=>{});
    else { navigator.clipboard.writeText(url); setCopied("link"); setTimeout(()=>setCopied(""),2000); }
  };
  const copyCoords=(p:Place)=>{ navigator.clipboard.writeText(p.lat.toFixed(6)+", "+p.lng.toFixed(6)); setCopied("coords"); setTimeout(()=>setCopied(""),2000); };

  /* ── Geofence helpers ────────────────────────── */
  const saveNewGf=()=>{
    if (!newGfCenter||!newGfName.trim()) return;
    const gf:Geofence={id:Date.now().toString(),name:newGfName,lat:newGfCenter.lat,lng:newGfCenter.lng,radius:newGfRadius,type:newGfType};
    setGeofences(prev=>{const u=[...prev,gf];saveLS(LS.gf,u);return u;});
    const m=mapInst.current; if (m&&m.isStyleLoaded()) addGfToMap(m,gf);
    setNewGfCenter(null); setNewGfName(""); setNewGfRadius(500);
  };
  const deleteGf=(id:string)=>{
    removeGfFromMap(id);
    setGeofences(prev=>{const u=prev.filter(g=>g.id!==id);saveLS(LS.gf,u);return u;});
  };

  /* ── History export ──────────────────────────── */
  const exportGPX=()=>{
    const pts=histRef.current; if (!pts.length) return;
    const gpx=`<?xml version="1.0"?><gpx version="1.1" creator="SholokMaps"><trk><name>Sholok Track</name><trkseg>${pts.map(p=>`<trkpt lat="${p.lat}" lon="${p.lng}"><time>${new Date(p.t).toISOString()}</time></trkpt>`).join("")}</trkseg></trk></gpx>`;
    const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([gpx],{type:"application/gpx+xml"})); a.download="sholok-track.gpx"; a.click();
  };

  /* ── Tab helpers ─────────────────────────────── */
  const goTab=(t:TabKey)=>{ setTab(t); setSheet(t!=="map"); if (t!=="map") setSheetFull(true); };

  /* ══════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════ */
  const sheetY=sheet?(sheetFull?"translate-y-0":"translate-y-[calc(100%_-_220px)]"):"translate-y-full";

  /* Place card (shared between mobile sheet and desktop sidebar) */
  const PlaceCard=()=>place?(
    <div>
      <div className="flex items-start justify-between gap-2 mb-3 px-4 pt-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900 leading-tight">{place.name}</h2>
          {place.address&&<p className="text-sm text-gray-500 mt-0.5">{place.address}</p>}
          <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3"/>{place.lat.toFixed(5)}, {place.lng.toFixed(5)}</p>
        </div>
        <button onClick={()=>{setPlace(null);setSheet(false);pinRef.current?.remove();setQ("");}} className="p-1.5 rounded-full hover:bg-gray-100"><X className="w-4 h-4 text-gray-500"/></button>
      </div>
      <div className="grid grid-cols-4 gap-2 px-4 pb-4 border-b border-gray-100">
        <button onClick={()=>{setDirTo(place.name);setToPlace(place);goTab("routes");}} className="flex flex-col items-center gap-1 p-3 rounded-xl bg-blue-50 text-blue-700 text-xs font-medium hover:bg-blue-100"><Navigation className="w-4 h-4"/>Directions</button>
        <button onClick={()=>toggleSave(place)} className={"flex flex-col items-center gap-1 p-3 rounded-xl border text-xs font-medium transition-all "+(isSaved(place)?"bg-red-50 text-red-600 border-red-200":"bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100")}><Heart className={"w-4 h-4 "+(isSaved(place)?"fill-current":"")}/>{isSaved(place)?"Saved":"Save"}</button>
        <button onClick={()=>sharePlace(place)} className="flex flex-col items-center gap-1 p-3 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 text-xs font-medium hover:bg-gray-100"><Share2 className="w-4 h-4"/>{copied==="link"?"Copied!":"Share"}</button>
        <button onClick={()=>copyCoords(place)} className="flex flex-col items-center gap-1 p-3 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 text-xs font-medium hover:bg-gray-100"><Copy className="w-4 h-4"/>{copied==="coords"?"Copied!":"Copy"}</button>
      </div>
      <div className="px-4 py-3">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Nearby</p>
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
          {CATS.slice(0,8).map(cat=>(
            <button key={cat.key} onClick={()=>fetchNearby(cat.key)} className={"flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs whitespace-nowrap border shrink-0 transition-all "+(nearbyCat===cat.key?"text-white border-transparent":"bg-white text-gray-600 border-gray-200 hover:border-blue-300")} style={nearbyCat===cat.key?{background:cat.color}:{}}>
              <span>{cat.emoji}</span>{cat.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  ):null;

  /* Nearby list */
  const NearbyPanel=()=>{
    const cat=CATS.find(c=>c.key===nearbyCat);
    return (
      <div>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 sticky top-0 bg-white z-10">
          <button onClick={()=>{setNearbyList([]);setNearbyCat("");setSheet(!!place);}} className="p-1 text-blue-600"><ArrowLeft className="w-4 h-4"/></button>
          <span className="text-sm font-semibold" style={{color:cat?.color}}>{cat?.emoji} {cat?.label} Nearby</span>
          {!loadNearby&&<span className="ml-auto text-xs text-gray-400">{nearbyList.length} found</span>}
        </div>
        {loadNearby?(
          <div className="flex items-center justify-center py-12 gap-2 text-gray-400 text-sm"><Loader2 className="w-5 h-5 animate-spin"/>Finding places...</div>
        ):nearbyList.length===0?(
          <div className="text-center py-12 text-sm text-gray-400"><MapPin className="w-8 h-8 mx-auto mb-2 text-gray-300"/>No places found nearby</div>
        ):(
          <div className="overflow-y-auto" style={{maxHeight:"calc(80dvh - 60px)"}}>
            {nearbyList.map(p=>(
              <button key={p.id} onClick={()=>selectPlace(p)} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-left border-b border-gray-50 transition-colors">
                <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-lg" style={{background:(cat?.color||"#888")+"20"}}>{cat?.emoji}</div>
                <div className="min-w-0"><div className="text-sm font-medium text-gray-800 truncate">{p.name}</div>{p.address&&<div className="text-xs text-gray-500 truncate">{p.address}</div>}</div>
                <Navigation className="w-4 h-4 text-gray-300 shrink-0 ml-auto"/>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  /* Directions panel */
  const DirectionsPanel=()=>(
    <div className="p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-4"><Navigation className="w-4 h-4" style={{color:RED}}/>Directions</div>
      <div className="space-y-2 mb-3">
        {(["from","to"] as const).map(key=>{
          const val=key==="from"?dirFrom:dirTo; const list=key==="from"?fromSugs:toSugs; const meta=sugMeta[key];
          const showStatus=!list.length&&val.trim().length>=2&&meta.q===val.trim();
          return (
        <div className="relative" key={key}>
          <div className="absolute left-3 inset-y-0 flex items-center z-10">{key==="from"?<div className="w-2.5 h-2.5 rounded-full bg-blue-500"/>:<MapPin className="w-3.5 h-3.5" style={{color:RED}}/>}</div>
          <input value={val} role="combobox" aria-expanded={list.length>0} aria-autocomplete="list" autoComplete="off"
            onChange={e=>editDir(key,e.target.value)}
            onKeyDown={e=>onSugKey(e,key,list,p=>pickDir(key,p))}
            onFocus={()=>{if(val.trim().length>=2&&!(key==="from"?fromPlace:toPlace))suggest(key,val);}}
            onBlur={()=>closeSuggest(key)}
            placeholder={key==="from"?"Starting point":"Destination"}
            className="w-full pl-8 pr-8 py-2.5 bg-gray-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"/>
          {meta.loading&&<Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin"/>}
          {(list.length>0||meta.err||showStatus)&&(
            <div role="listbox" onMouseDown={e=>e.preventDefault()} className="absolute left-0 right-0 top-full mt-1 bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden max-h-64 overflow-y-auto">
              {list.map((s,i)=>(<button key={s.id} role="option" aria-selected={i===hi[key]} onClick={()=>pickDir(key,s)} className={"w-full flex items-start gap-2 px-3 py-2.5 hover:bg-gray-50 text-left border-b border-gray-50 last:border-0 "+(i===hi[key]?"bg-gray-100":"")}><MapPin className="w-3 h-3 mt-0.5 shrink-0 text-gray-400"/><div className="min-w-0"><div className="text-xs font-medium text-gray-800 truncate">{s.name}</div>{s.address&&<div className="text-[10px] text-gray-500 truncate">{s.address}</div>}</div></button>))}
              {!list.length&&<div className={"px-3 py-3 text-xs "+(meta.err?"text-red-600":"text-gray-400")}>{meta.err||"No results for \""+val.trim()+"\""}</div>}
            </div>
          )}
        </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 mb-4">
        {(["driving","walking","cycling"] as DirMode[]).map(m=>(
          <button key={m} onClick={()=>setDirMode(m)} className={"flex-1 py-2 rounded-lg text-xs font-medium border capitalize transition-all "+(dirMode===m?"text-white border-transparent":"text-gray-600 border-gray-200 hover:border-blue-300")} style={dirMode===m?{background:RED}:{}}>
            {m==="driving"?"🚗":m==="walking"?"🚶":"🚲"} {m}
          </button>
        ))}
      </div>
      <button onClick={getDirections} disabled={loadDir} className="w-full py-2.5 text-white rounded-lg text-sm font-semibold disabled:opacity-60 flex items-center justify-center gap-2" style={{background:RED}}>
        {loadDir?<><Loader2 className="w-4 h-4 animate-spin"/>Calculating...</>:"Get Directions"}
      </button>
      {dirRes&&(
        <div className="mt-4 rounded-xl p-4 border" style={{background:"#FFF3F3",borderColor:"#FFCDD2"}}>
          <div className="text-base font-bold mb-1" style={{color:RED}}>{dirRes.km} km · {dirRes.time}</div>
          <div className="text-xs text-gray-500 mb-3">Via OSRM · No real-time traffic</div>
          {dirRes.steps.length>0&&<div className="space-y-2 overflow-y-auto max-h-48">{dirRes.steps.slice(0,12).map((s,i)=>(
            <div key={i} className="flex items-start gap-2 text-xs text-gray-700">
              <span className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold" style={{background:RED}}>{i+1}</span>{s}
            </div>
          ))}</div>}
        </div>
      )}
    </div>
  );

  /* GPS panel */
  const GPSPanel=()=>(
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2 font-semibold text-gray-800"><Crosshair className="w-4 h-4" style={{color:RED}}/>GPS Tracker</div>
      {gps&&(
        <div className="rounded-xl p-3 text-xs grid grid-cols-2 gap-2" style={{background:"#FFF3F3"}}>
          <div><span className="text-gray-500">Latitude</span><div className="font-mono font-bold text-gray-800">{gps.lat.toFixed(6)}</div></div>
          <div><span className="text-gray-500">Longitude</span><div className="font-mono font-bold text-gray-800">{gps.lng.toFixed(6)}</div></div>
          <div><span className="text-gray-500">Accuracy</span><div className="font-semibold text-gray-800">{gps.accuracy.toFixed(0)}m</div></div>
          {gps.speed!==null&&<div><span className="text-gray-500">Speed</span><div className="font-semibold text-gray-800">{(gps.speed*3.6).toFixed(1)} km/h</div></div>}
          {gps.heading!==null&&<div><span className="text-gray-500">Heading</span><div className="font-semibold text-gray-800">{gps.heading.toFixed(0)}°</div></div>}
          {gps.alt!==null&&<div><span className="text-gray-500">Altitude</span><div className="font-semibold text-gray-800">{gps.alt.toFixed(0)}m</div></div>}
        </div>
      )}
      {!gps&&!tracking&&<p className="text-sm text-gray-400">Enable tracking to see GPS data</p>}
      <button onClick={toggleTracking} className={"w-full py-3 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 "+(tracking?"bg-green-600":"bg-blue-600")}>
        {tracking?<><Loader2 className="w-4 h-4 animate-spin"/>Live Tracking ON — Stop</>:<><LocateFixed className="w-4 h-4"/>Start Live GPS Tracking</>}
      </button>
      <p className="text-xs text-gray-400">Note: Continuous background tracking may not work reliably when the browser is backgrounded.</p>
      {trackHistory.length>0&&(
        <div className="rounded-xl bg-gray-50 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-gray-700">Route History ({trackHistory.length} pts)</span>
            <div className="flex gap-2">
              <button onClick={exportGPX} className="text-xs text-blue-600 hover:underline flex items-center gap-1"><Route className="w-3 h-3"/>GPX</button>
              <button onClick={()=>{histRef.current=[];setTrackHistory([]);saveLS(LS.history,[]);const m=mapInst.current;if(m&&m.isStyleLoaded()){if(m.getLayer("track-hist"))m.removeLayer("track-hist");if(m.getSource("track-hist"))m.removeSource("track-hist");}}} className="text-xs text-red-500 hover:underline flex items-center gap-1"><Trash2 className="w-3 h-3"/>Clear</button>
            </div>
          </div>
          <div className="text-xs text-gray-500">Track shown in red on the map</div>
        </div>
      )}
    </div>
  );

  /* Geofence panel */
  const GeofencePanel=()=>(
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold text-gray-800"><Shield className="w-4 h-4" style={{color:RED}}/>Geofences</div>
        <button onClick={()=>{setAddingGf(true);setSheet(false);}} className="text-xs px-3 py-1.5 rounded-full text-white" style={{background:RED}}>+ Tap map</button>
      </div>
      {addingGf&&<p className="text-xs text-blue-600 bg-blue-50 rounded-lg px-3 py-2">Tap on the map to place a geofence center…</p>}
      {newGfCenter&&(
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 space-y-2">
          <p className="text-xs font-semibold text-gray-700">New Geofence at {newGfCenter.lat.toFixed(4)}, {newGfCenter.lng.toFixed(4)}</p>
          <input value={newGfName} onChange={e=>setNewGfName(e.target.value)} placeholder="Zone name (e.g. Home)" className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"/>
          <div className="flex items-center gap-2 text-xs text-gray-600">
            <span>Radius:</span>
            <input type="range" min="100" max="5000" step="100" value={newGfRadius} onChange={e=>setNewGfRadius(+e.target.value)} className="flex-1"/>
            <span className="font-mono">{newGfRadius}m</span>
          </div>
          <div className="flex gap-2">
            {(["safe","alert"] as const).map(t=>(
              <button key={t} onClick={()=>setNewGfType(t)} className={"flex-1 py-1.5 rounded-lg text-xs font-medium border capitalize "+( newGfType===t?"text-white border-transparent":"text-gray-600 border-gray-200")} style={newGfType===t?{background:t==="safe"?"#2E7D32":RED}:{}}>
                {t==="safe"?"✅ Safe":"⚠️ Alert"} zone
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={saveNewGf} className="flex-1 py-2 rounded-lg text-xs font-semibold text-white" style={{background:"#2E7D32"}}>Save Zone</button>
            <button onClick={()=>setNewGfCenter(null)} className="px-4 py-2 rounded-lg text-xs text-gray-600 border border-gray-200">Cancel</button>
          </div>
        </div>
      )}
      {geofences.length===0&&!newGfCenter&&<p className="text-sm text-gray-400">No geofences. Tap "Tap map" then click to place one.</p>}
      {geofences.map(gf=>(
        <div key={gf.id} className="flex items-center gap-3 p-3 rounded-xl border" style={{borderColor:gf.type==="safe"?"#C8E6C9":"#FFCDD2",background:gf.type==="safe"?"#F1F8E9":"#FFF3F3"}}>
          <div className="text-lg">{gf.type==="safe"?"✅":"⚠️"}</div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-gray-800">{gf.name}</div>
            <div className="text-xs text-gray-500">{gf.radius}m radius · {gf.type}</div>
          </div>
          <button onClick={()=>deleteGf(gf.id)} className="p-1.5 text-gray-400 hover:text-red-500"><Trash2 className="w-4 h-4"/></button>
        </div>
      ))}
    </div>
  );

  /* SOS panel */
  const SOSPanel=()=>(
    <div className="p-4 space-y-4">
      <div className="text-center">
        <div className="text-4xl mb-2">🆘</div>
        <h3 className="text-xl font-bold" style={{color:RED}}>Emergency SOS</h3>
        <p className="text-sm text-gray-500 mt-1">Share your coordinates with emergency contacts</p>
      </div>
      {!gps&&<div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0"/>Enable GPS tracking first for accurate location</div>}
      {gps&&(
        <div className="bg-gray-50 rounded-xl p-3 text-xs font-mono text-gray-700">
          📍 {gps.lat.toFixed(6)}, {gps.lng.toFixed(6)}
          {gps.accuracy&&<span className="text-gray-400 ml-2">(±{gps.accuracy.toFixed(0)}m)</span>}
        </div>
      )}
      {sosConfirm?(
        <div className="space-y-2">
          <p className="text-sm text-center text-gray-700 font-medium">Confirm: Share your location as SOS?</p>
          <div className="flex gap-2">
            <button onClick={sendSOS} className="flex-1 py-3 rounded-xl text-white font-bold text-sm" style={{background:RED}}>Yes, Send SOS</button>
            <button onClick={()=>setSosConfirm(false)} className="flex-1 py-3 rounded-xl border border-gray-300 text-gray-700 font-medium text-sm">Cancel</button>
          </div>
          {copied==="sos"&&<p className="text-xs text-center text-green-600">SOS message copied to clipboard!</p>}
        </div>
      ):(
        <button onClick={()=>{if(!gps)locateOnce();setSosConfirm(true);}} className="w-full py-4 rounded-xl text-white text-lg font-bold flex items-center justify-center gap-3 shadow-lg" style={{background:RED}}>
          <AlertTriangle className="w-6 h-6"/>SEND SOS
        </button>
      )}
      <p className="text-xs text-gray-400 text-center">This shares your coordinates via your device's sharing feature. SHOLOK does not automatically contact emergency services.</p>
    </div>
  );

  /* Home panel */
  const HomePanel=()=>(
    <div>
      {recent.length>0&&(
        <div className="p-4 border-b border-gray-100">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Recent</div>
          {recent.slice(0,5).map(p=>(
            <button key={p.id} onClick={()=>selectPlace(p)} className="w-full flex items-center gap-3 py-2.5 px-2 -mx-2 hover:bg-gray-50 rounded-xl text-left transition-colors">
              <Clock className="w-4 h-4 text-gray-400 shrink-0"/>
              <div className="min-w-0"><div className="text-sm text-gray-800 truncate">{p.name}</div>{p.address&&<div className="text-xs text-gray-500 truncate">{p.address}</div>}</div>
            </button>
          ))}
        </div>
      )}
      {saved.length>0&&(
        <div className="p-4">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Saved Places</div>
          {saved.map(p=>(
            <div key={p.id} className="flex items-center gap-3 py-2.5">
              <button onClick={()=>selectPlace(p)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                <Heart className="w-4 h-4 text-red-400 fill-current shrink-0"/>
                <div className="min-w-0"><div className="text-sm text-gray-800 truncate">{p.name}</div>{p.address&&<div className="text-xs text-gray-500 truncate">{p.address}</div>}</div>
              </button>
              <button onClick={()=>toggleSave(p)} className="p-1 text-gray-300 hover:text-red-400"><X className="w-3.5 h-3.5"/></button>
            </div>
          ))}
        </div>
      )}
      {recent.length===0&&saved.length===0&&(
        <div className="p-8 text-center text-gray-400">
          <MapPin className="w-10 h-10 mx-auto mb-3 text-gray-200"/>
          <div className="text-sm font-medium text-gray-500">Explore Bangladesh</div>
          <div className="text-xs mt-1">Search places or tap the map</div>
        </div>
      )}
      <div className="px-4 pb-4">
        <div className="rounded-xl p-3 text-xs" style={{background:"#FFF3F3"}}>
          <span className="font-semibold" style={{color:RED}}>Map info: </span>
          <span className="text-gray-600">MapLibre GL + OpenFreeMap · Photon geocoder · OSRM routing · All free</span>
        </div>
      </div>
    </div>
  );

  /* Category grid for Nearby tab */
  const CategoryGrid=()=>(
    <div className="p-4">
      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Find Nearby</div>
      <div className="grid grid-cols-3 gap-2">
        {CATS.map(cat=>(
          <button key={cat.key} onClick={()=>{fetchNearby(cat.key);}} className={"flex flex-col items-center gap-1.5 p-3 rounded-xl border text-center transition-all "+(nearbyCat===cat.key?"text-white border-transparent":"bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50")} style={nearbyCat===cat.key?{background:cat.color}:{}}>
            <span className="text-2xl leading-none">{cat.emoji}</span>
            <span className="text-xs font-medium leading-tight" style={nearbyCat===cat.key?{color:"white"}:{color:"#374151"}}>{cat.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  /* Tools tab */
  const ToolsMenu=()=>{
    const [toolSub, setToolSub]=useState<"gps"|"gf"|"sos"|"">("");
    return (
      <div>
        {!toolSub&&(
          <div className="p-4 space-y-2">
            <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Tools & Safety</div>
            {[
              {key:"gps",icon:"📡",label:"GPS Tracker",sub:"Live tracking, speed, accuracy"},
              {key:"gf",icon:"🔵",label:"Geofencing",sub:"Create zone alerts"},
              {key:"sos",icon:"🆘",label:"Emergency SOS",sub:"Share location with contacts"},
            ].map(t=>(
              <button key={t.key} onClick={()=>setToolSub(t.key as any)} className="w-full flex items-center gap-4 p-4 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 text-left transition-colors">
                <span className="text-2xl">{t.icon}</span>
                <div><div className="text-sm font-semibold text-gray-800">{t.label}</div><div className="text-xs text-gray-500">{t.sub}</div></div>
                <ChevronDown className="w-4 h-4 text-gray-400 ml-auto rotate-[-90deg]"/>
              </button>
            ))}
          </div>
        )}
        {toolSub==="gps"&&<div><button onClick={()=>setToolSub("")} className="flex items-center gap-2 px-4 pt-3 text-blue-600 text-sm"><ArrowLeft className="w-4 h-4"/>Back</button><GPSPanel/></div>}
        {toolSub==="gf"&&<div><button onClick={()=>setToolSub("")} className="flex items-center gap-2 px-4 pt-3 text-blue-600 text-sm"><ArrowLeft className="w-4 h-4"/>Back</button><GeofencePanel/></div>}
        {toolSub==="sos"&&<div><button onClick={()=>setToolSub("")} className="flex items-center gap-2 px-4 pt-3 text-blue-600 text-sm"><ArrowLeft className="w-4 h-4"/>Back</button><SOSPanel/></div>}
      </div>
    );
  };

  /* ── Sheet content router ────────────────────── */
  const sheetContent=()=>{
    if (nearbyCat&&nearbyList.length>0||loadNearby) return <NearbyPanel/>;
    if (place&&tab==="map") return <PlaceCard/>;
    if (tab==="search") return (
      <div>
        <div className="px-4 pt-4 pb-3 sticky top-0 bg-white z-10 border-b border-gray-100">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"/>
            {loadSug&&<Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin"/>}
            <input autoFocus value={q} onChange={e=>onSearch(e.target.value)} onKeyDown={e=>onSugKey(e,"main",sugs,selectPlace)} autoComplete="off" placeholder="Search places..." className="w-full pl-9 pr-8 py-2.5 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"/>
            {q&&<button onClick={()=>{setQ("");setSugs([]);}} className="absolute right-3 top-1/2 -translate-y-1/2"><X className="w-4 h-4 text-gray-400"/></button>}
          </div>
        </div>
        <div>
          {sugs.map((s,i)=>(
            <button key={s.id} onClick={()=>selectPlace(s)} className={"w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-left border-b border-gray-50 "+(i===hi.main?"bg-gray-100":"")}>
              <MapPin className="w-4 h-4 text-gray-400 shrink-0"/>
              <div className="min-w-0"><div className="text-sm font-medium text-gray-800 truncate">{s.name}</div>{s.address&&<div className="text-xs text-gray-500 truncate">{s.address}</div>}</div>
            </button>
          ))}
          {!sugs.length&&!loadSug&&sugMeta.main.err&&<div className="text-center py-8 px-4 text-sm text-red-600">{sugMeta.main.err}</div>}
          {!sugs.length&&!loadSug&&!sugMeta.main.err&&q.trim().length>=2&&<div className="text-center py-8 text-sm text-gray-400">No results for "{q}"</div>}
          {!q&&<HomePanel/>}
        </div>
      </div>
    );
    if (tab==="nearby") return (
      <div>
        {nearbyCat?<NearbyPanel/>:<div><div className="px-4 py-3 border-b border-gray-100 font-semibold text-gray-800 text-sm">🔍 Find Nearby</div><CategoryGrid/></div>}
      </div>
    );
    if (tab==="routes") return (
      <div>
        <div className="px-4 py-3 border-b border-gray-100 font-semibold text-gray-800 text-sm flex items-center gap-2"><Route className="w-4 h-4" style={{color:RED}}/>Directions</div>
        {DirectionsPanel()}
      </div>
    );
    if (tab==="tools") return <ToolsMenu/>;
    return <HomePanel/>;
  };

  /* ── Desktop sidebar content ────────────────── */
  const DesktopSidebar=()=>(
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-gray-100 shrink-0">
        <div className="relative">
          {loadSug?<Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin"/>:<Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500"/>}
          <input value={q} onChange={e=>onSearch(e.target.value)} onKeyDown={e=>onSugKey(e,"main",sugs,selectPlace)} onFocus={()=>{if(q.trim().length>=2&&!place)suggest("main",q);}} onBlur={()=>closeSuggest("main")} autoComplete="off" placeholder="Search Sholok Maps" className="w-full pl-9 pr-9 py-2.5 bg-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:bg-white transition-all" style={{"--tw-ring-color":RED} as any}/>
          {q&&<button onClick={()=>{setQ("");setSugs([]);setPlace(null);pinRef.current?.remove();setNearbyList([]);setNearbyCat([]);}} className="absolute right-3 top-1/2 -translate-y-1/2"><X className="w-4 h-4 text-gray-400"/></button>}
          {(sugs.length>0||(sugMeta.main.q!==""&&sugMeta.main.q===q.trim()&&!loadSug))&&(
            <div role="listbox" onMouseDown={e=>e.preventDefault()} className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden max-h-96 overflow-y-auto">
              {!sugs.length&&<div className={"px-4 py-3 text-xs "+(sugMeta.main.err?"text-red-600":"text-gray-400")}>{sugMeta.main.err||"No results for \""+q.trim()+"\""}</div>}
              {sugs.map((s,i)=>(
                <button key={s.id} role="option" aria-selected={i===hi.main} onClick={()=>selectPlace(s)} className={"w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 text-left transition-colors "+(i===hi.main?"bg-gray-100":"")}>
                  <MapPin className="w-4 h-4 text-gray-400 mt-0.5 shrink-0"/>
                  <div><div className="text-sm font-medium text-gray-800">{s.name}</div>{s.address&&<div className="text-xs text-gray-500">{s.address}</div>}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1 scrollbar-hide">
          {CATS.map(cat=>(
            <button key={cat.key} onClick={()=>fetchNearby(cat.key)} className={"flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border shrink-0 transition-all "+(nearbyCat===cat.key?"text-white border-transparent":"bg-white text-gray-600 border-gray-200 hover:border-gray-300")} style={nearbyCat===cat.key?{background:cat.color}:{}}>
              {cat.emoji} {cat.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex border-b border-gray-100 shrink-0">
        {[{key:"search",label:"Search"},{key:"nearby",label:"Nearby"},{key:"routes",label:"Routes"},{key:"tools",label:"Tools"}].map(t=>(
          <button key={t.key} onClick={()=>setTab(t.key as TabKey)} className={"flex-1 py-2.5 text-xs font-medium border-b-2 transition-colors "+(tab===t.key?"border-current":"border-transparent text-gray-500 hover:text-gray-700")} style={tab===t.key?{color:RED,borderColor:RED}:{}}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto">
        {nearbyCat&&(loadNearby||nearbyList.length>0)?<NearbyPanel/>:place&&tab!=="nearby"&&tab!=="routes"?<PlaceCard/>:
          tab==="routes"?DirectionsPanel():
          tab==="nearby"?<CategoryGrid/>:
          tab==="tools"?<ToolsMenu/>:
          <HomePanel/>
        }
      </div>
    </div>
  );

  /* ── Main render ─────────────────────────────── */
  return (
    <div className="flex flex-col overflow-hidden" style={{height:"100dvh"}}>


      {/* Geofence alert banner */}
      {gfAlert&&(
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-4 py-2 rounded-full text-white text-sm shadow-lg" style={{background:"#F57F17"}}>
          <Bell className="w-4 h-4"/>{gfAlert}
          <button onClick={()=>setGfAlert(null)} className="ml-1"><X className="w-3.5 h-3.5"/></button>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* ── Desktop sidebar ── */}
        <aside className="hidden md:flex flex-col w-[380px] bg-white border-r border-gray-200 shadow-lg z-20 overflow-hidden shrink-0">
          {DesktopSidebar()}
        </aside>

        {/* ── Map area (always full on mobile) ── */}
        <div className="flex-1 relative overflow-hidden">
          {/* Loading overlay */}
          {!mlReady&&(
            <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-20">
              <div className="text-center text-gray-500">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" style={{color:RED}}/>
                <div className="text-sm">Loading Sholok Maps…</div>
              </div>
            </div>
          )}

          {/* Map canvas */}
          <div ref={mapDiv} style={{width:"100%",height:"100%"}}/>

          {/* Mobile: floating top search */}
          <div className="md:hidden absolute top-2 left-2 right-2 z-20 flex items-center gap-2">
            <div className="flex-1 relative">
              {loadSug?<Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin"/>:<Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500"/>}
              <input value={q} onChange={e=>{onSearch(e.target.value);goTab("search");}} onKeyDown={e=>onSugKey(e,"main",sugs,selectPlace)} autoComplete="off" onFocus={()=>goTab("search")}
                placeholder="Search Sholok Maps"
                className="w-full pl-9 pr-8 py-2.5 bg-white rounded-full text-sm focus:outline-none shadow-lg border border-gray-200"/>
              {q&&<button onClick={()=>{setQ("");setSugs([]);}} className="absolute right-3 top-1/2 -translate-y-1/2"><X className="w-4 h-4 text-gray-400"/></button>}
            </div>
          </div>

          {/* Mobile: GPS indicator banner */}
          {tracking&&gps&&(
            <div className="md:hidden absolute top-14 left-2 right-2 z-20 flex items-center gap-2 px-3 py-2 rounded-xl text-white text-xs" style={{background:"rgba(21,101,192,0.9)"}}>
              <Crosshair className="w-3.5 h-3.5 text-blue-200 shrink-0 animate-pulse"/>
              <span className="font-mono">{gps.lat.toFixed(4)}, {gps.lng.toFixed(4)}</span>
              {gps.speed!==null&&<span className="ml-auto">{(gps.speed*3.6).toFixed(0)} km/h</span>}
            </div>
          )}

          {/* Adding geofence overlay */}
          {addingGf&&(
            <div className="md:hidden absolute top-16 left-2 right-2 z-20 flex items-center gap-2 px-3 py-2 rounded-xl text-white text-xs" style={{background:"rgba(229,57,53,0.9)"}}>
              <Shield className="w-3.5 h-3.5 shrink-0"/>Tap on the map to place your geofence center
              <button onClick={()=>setAddingGf(false)} className="ml-auto"><X className="w-4 h-4"/></button>
            </div>
          )}

          {/* FABs */}
          <div className="absolute right-3 z-20 flex flex-col gap-2 top-16 md:top-auto md:bottom-24">
            <button onClick={locateOnce} className="w-11 h-11 bg-white rounded-full shadow-lg flex items-center justify-center hover:bg-gray-50 border border-gray-200">
              <LocateFixed className="w-5 h-5 text-gray-600"/>
            </button>
            <div className="relative">
              <button onClick={()=>setLayerMenu(v=>!v)} className="w-11 h-11 bg-white rounded-full shadow-lg flex items-center justify-center hover:bg-gray-50 border border-gray-200">
                <Layers className="w-5 h-5 text-gray-600"/>
              </button>
              {layerMenu&&(
                <div className="absolute right-full top-0 mr-2 bg-white rounded-xl shadow-xl border border-gray-200 p-1.5 flex flex-col gap-0.5 min-w-[120px]">
                  {([["street","🗺️ Map"],["satellite","🛰️ Satellite"],["dark","🌙 Dark"]] as const).map(([k,label])=>(
                    <button key={k} onClick={()=>{setLayer(k);setLayerMenu(false);}} className={"px-3 py-2 rounded-lg text-xs text-left transition-colors "+(layer===k?"text-white":"hover:bg-gray-100 text-gray-700")} style={layer===k?{background:RED}:{}}>{label}</button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Mobile: bottom sheet */}
          <div className={`md:hidden absolute left-0 right-0 bg-white rounded-t-2xl shadow-2xl z-30 transition-transform duration-300 ${sheetY}`}
            style={{bottom:"calc(56px + env(safe-area-inset-bottom, 0px))", maxHeight:"85dvh", overflowY:"auto"}}>
            {/* Handle */}
            <div className="sticky top-0 bg-white z-10 pt-2 pb-1">
              <div className="flex justify-center">
                <button onClick={()=>setSheetFull(v=>!v)} className="w-10 h-1 bg-gray-300 rounded-full"/>
              </div>
              {sheet&&tab!=="map"&&(
                <div className="flex border-b border-gray-100 mt-2">
                  {([["search","🔍"],["nearby","📍"],["routes","🧭"],["tools","⚙️"]] as const).map(([t,icon])=>(
                    <button key={t} onClick={()=>goTab(t)} className={"flex-1 py-2 text-xs font-medium border-b-2 transition-colors "+(tab===t?"border-current":"border-transparent text-gray-400")} style={tab===t?{color:RED,borderColor:RED}:{}}>{icon}</button>
                  ))}
                </div>
              )}
            </div>
            {sheetContent()}
          </div>

          {/* Mobile: bottom nav */}
          <nav className="md:hidden absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-40 flex items-center px-1" style={{minHeight:"56px",paddingBottom:"env(safe-area-inset-bottom, 0px)"}}>
            {([
              {key:"map",    icon:"🗺️", label:"Map"},
              {key:"search", icon:"🔍", label:"Search"},
              {key:"nearby", icon:"📍", label:"Nearby"},
              {key:"routes", icon:"🧭", label:"Routes"},
              {key:"tools",  icon:"⚙️", label:"Tools"},
            ] as const).map(t=>(
              <button key={t.key} onClick={()=>goTab(t.key)} className={"flex-1 flex flex-col items-center gap-0.5 py-1.5 transition-colors "+(tab===t.key?"":"text-gray-500")}>
                <span className="text-lg leading-none">{t.icon}</span>
                <span className="text-[10px] font-medium" style={tab===t.key?{color:RED}:{}}>{t.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
