(function() {
'use strict';

const STYLES = {
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
  bright: 'https://tiles.openfreemap.org/styles/bright',
};
const PHOTON = 'https://photon.komoot.io/api/';
const OSRM = 'https://router.project-osrm.org/route/v1/';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const MAPS_API = '/maps-api';
const MAPS_WS_URL = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/maps-ws`;

let map;
const st = {
  layer: localStorage.sholok_layer || 'liberty',
  dark: localStorage.sholok_dark === '1' || window.matchMedia('(prefers-color-scheme:dark)').matches,
  waypoints: [], placeMarkers: [], memberMarkers: {},
  route: null, navStep: 0, navWatch: null,
  wsConn: null, sharing: false, shareWatch: null,
  geofences: [], favorites: [], history: [], circleData: null, routeMode: false,
};

function loadSaved() {
  try { st.geofences = JSON.parse(localStorage.sholok_geofences || '[]'); } catch {}
  try { st.favorites = JSON.parse(localStorage.sholok_favorites || '[]'); } catch {}
  try { st.history = JSON.parse(localStorage.sholok_history || '[]'); } catch {}
  try { st.circleData = JSON.parse(localStorage.sholok_circle || 'null'); } catch {}
}
function saveSt(key, val) { try { localStorage['sholok_' + key] = JSON.stringify(val); } catch {} }

function initMap() {
  map = new maplibregl.Map({
    container: 'map',
    style: st.layer === 'satellite' ? buildSatStyle() : (STYLES[st.layer] || STYLES.liberty),
    center: [90.3563, 23.6850], zoom: 7, attributionControl: false,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'right');
  map.addControl(new maplibregl.GeolocateControl({
    positionOptions: { enableHighAccuracy: true }, trackUserLocation: true, showUserHeading: true,
  }), 'right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
  map.addControl(new maplibregl.FullscreenControl(), 'right');
  map.on('load', () => { addClusterSource(); st.geofences.forEach((gf, i) => drawGeofenceCircle(gf, i)); });
  map.on('click', e => { if (st.routeMode) addWaypointAt(e.lngLat.lng, e.lngLat.lat); });
}

function buildSatStyle() {
  return { version: 8, sources: {
    sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, attribution: '© Esri' },
    osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19 },
  }, layers: [{ id: 'sat', type: 'raster', source: 'sat' }, { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-opacity': .25 } }] };
}

function switchLayer(name) {
  st.layer = name; saveSt('layer', name);
  document.querySelectorAll('[data-layer]').forEach(b => b.classList.toggle('active', b.dataset.layer === name));
  map.setStyle(name === 'satellite' ? buildSatStyle() : (STYLES[name] || STYLES.liberty));
  map.once('styledata', () => { addClusterSource(); st.geofences.forEach((gf, i) => drawGeofenceCircle(gf, i)); });
}

function addClusterSource() {
  if (map.getSource('places')) return;
  map.addSource('places', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterMaxZoom: 14, clusterRadius: 50 });
  map.addLayer({ id: 'clusters', type: 'circle', source: 'places', filter: ['has', 'point_count'],
    paint: { 'circle-color': ['step', ['get', 'point_count'], '#e63946', 10, '#f4a261', 30, '#457b9d'], 'circle-radius': ['step', ['get', 'point_count'], 20, 10, 28, 30, 36], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
  map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'places', filter: ['has', 'point_count'],
    layout: { 'text-field': '{point_count_abbreviated}', 'text-size': 12 }, paint: { 'text-color': '#fff' } });
  map.addLayer({ id: 'unclustered-point', type: 'circle', source: 'places', filter: ['!', ['has', 'point_count']],
    paint: { 'circle-color': '#e63946', 'circle-radius': 7, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
  map.on('click', 'unclustered-point', e => {
    const p = e.features[0].properties, [lng, lat] = e.features[0].geometry.coordinates;
    let extra = {}; try { extra = JSON.parse(p.extra || '{}'); } catch {}
    showPlacePopup([lng, lat], p.name, extra);
  });
  map.on('click', 'clusters', e => {
    const f = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
    map.getSource('places').getClusterExpansionZoom(f[0].properties.cluster_id, (err, z) => { if (!err) map.easeTo({ center: f[0].geometry.coordinates, zoom: z }); });
  });
  ['clusters','unclustered-point'].forEach(id => {
    map.on('mouseenter', id, () => map.getCanvas().style.cursor = 'pointer');
    map.on('mouseleave', id, () => map.getCanvas().style.cursor = '');
  });
}

let searchTimer = null, searchAbort = null;
function onSearchInput(q) { clearTimeout(searchTimer); if (!q.trim()) { hideSug(); return; } searchTimer = setTimeout(() => doSearch(q), 280); }

async function doSearch(q) {
  if (searchAbort) searchAbort.abort();
  searchAbort = new AbortController();
  const c = map.getCenter();
  try {
    const r = await fetch(`${PHOTON}?q=${encodeURIComponent(q)}&limit=6&lat=${c.lat}&lon=${c.lng}`, { signal: searchAbort.signal });
    const d = await r.json(); showSug(d.features || []);
  } catch(e) { if (e.name !== 'AbortError') hideSug(); }
}

function showSug(features) {
  const el = document.getElementById('suggestions');
  if (!features.length) { el.innerHTML = '<div class="sug-none">No results found</div>'; el.style.display = 'block'; return; }
  el.innerHTML = features.map(f => {
    const p = f.properties, name = p.name || p.street || p.city || 'Unknown';
    const sub = [p.city, p.state, p.country].filter(Boolean).join(', ');
    const [lng, lat] = f.geometry.coordinates;
    return `<div class="sug-item" onclick="SM.pick(${lng},${lat},'${esc(name)}')"><span class="sug-icon">${placeIcon(p.type)}</span><div><div class="sug-name">${name}</div><div class="sug-sub">${sub}</div></div></div>`;
  }).join('');
  el.style.display = 'block';
}

function hideSug() { document.getElementById('suggestions').style.display = 'none'; }

function pick(lng, lat, name) {
  hideSug(); document.getElementById('searchInput').value = name;
  map.flyTo({ center: [lng, lat], zoom: 15, essential: true });
  clearPlaceMarkers(); addMarker(lng, lat, name, true);
  addHistory(name, lng, lat); showPlacePanel(lng, lat, name);
}

function placeIcon(t) {
  return ({ city:'🏙️', town:'🏘️', village:'🏡', street:'🛣️', house:'🏠', restaurant:'🍽️', hospital:'🏥', pharmacy:'💊', fuel:'⛽', atm:'🏧', school:'🏫', hotel:'🏨' })[t] || '📍';
}

function esc(s) { return String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'\\"'); }

function addMarker(lng, lat, label, withPopup) {
  const el = document.createElement('div'); el.className = 'custom-marker'; el.textContent = '📍';
  const m = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
  if (withPopup) m.setPopup(new maplibregl.Popup({ offset: 28 }).setText(label));
  st.placeMarkers.push(m); return m;
}

function clearPlaceMarkers() { st.placeMarkers.forEach(m => m.remove()); st.placeMarkers = []; }

function showPlacePanel(lng, lat, name) {
  document.getElementById('placeName').textContent = name;
  document.getElementById('placeCoords').textContent = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  const isFav = st.favorites.some(f => f.name === name);
  document.getElementById('favBtn').textContent = isFav ? '★ Saved' : '☆ Save';
  document.getElementById('dirBtn').onclick = () => { hidePlacePanel(); startRouteFromCurrent(lng, lat, name); };
  document.getElementById('favBtn').onclick = () => toggleFavorite(lng, lat, name);
  document.getElementById('shareLocBtn').onclick = () => shareLocation(lng, lat, name);
  document.getElementById('placePanel').style.display = 'block';
}
function hidePlacePanel() { document.getElementById('placePanel').style.display = 'none'; }

const ROUTE_COL = { driving: '#3b82f6', walking: '#22c55e', cycling: '#f59e0b' };

async function getRoute(profile) {
  if (st.waypoints.length < 2) { notify('Add at least 2 locations'); return; }
  showLoading(true);
  const coords = st.waypoints.map(w => `${w.lng},${w.lat}`).join(';');
  try {
    const r = await fetch(`${OSRM}${profile}/${coords}?steps=true&geometries=geojson&alternatives=true&overview=full`);
    const d = await r.json();
    if (d.code !== 'Ok') throw new Error(d.message || 'Routing failed');
    st.route = d; drawRoutes(d.routes, profile); showRoutePanel(d.routes, profile);
  } catch(e) { notify('Routing failed: ' + e.message, 'error'); } finally { showLoading(false); }
}

function drawRoutes(routes, profile) {
  ['route-main','route-alt0','route-alt1'].forEach(id => { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); });
  routes.slice(1).forEach((route, i) => {
    const id = 'route-alt' + i;
    map.addSource(id, { type: 'geojson', data: { type: 'Feature', geometry: route.geometry } });
    map.addLayer({ id, type: 'line', source: id, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#94a3b8', 'line-width': 5, 'line-opacity': .6 } });
  });
  map.addSource('route-main', { type: 'geojson', data: { type: 'Feature', geometry: routes[0].geometry } });
  map.addLayer({ id: 'route-main', type: 'line', source: 'route-main', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ROUTE_COL[profile] || '#3b82f6', 'line-width': 6 } });
  const coords = routes[0].geometry.coordinates;
  const bounds = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
  map.fitBounds(bounds, { padding: 90 });
}

function showRoutePanel(routes, profile) {
  const r = routes[0], km = (r.distance/1000).toFixed(1), mins = Math.round(r.duration/60);
  const timeStr = mins < 60 ? mins + ' min' : Math.floor(mins/60) + 'h ' + (mins%60) + 'm';
  document.getElementById('routeInfo').innerHTML = `<div class="route-summary"><span class="route-dist">📏 ${km} km</span><span class="route-time">⏱️ ${timeStr}</span>${routes.length > 1 ? `<span class="route-alts">${routes.length} routes</span>` : ''}</div>${profile === 'driving' ? '<div class="route-note">ℹ️ No real-time traffic (free tier)</div>' : ''}`;
  document.getElementById('routeSteps').innerHTML = r.legs[0].steps.map(s =>
    `<div class="step-item"><span class="step-icon">${manIcon(s.maneuver.type)}</span><div><div class="step-instr">${s.maneuver.instruction || manLabel(s.maneuver)}</div><div class="step-dist">${s.distance < 1000 ? Math.round(s.distance) + 'm' : (s.distance/1000).toFixed(1) + 'km'}</div></div></div>`).join('');
  document.getElementById('routePanel').style.display = 'block';
  document.getElementById('startNavBtn').onclick = () => startNav(routes[0]);
}

function manIcon(type) { return ({ turn:'↩','new name':'→',depart:'🏁',arrive:'🎯',merge:'🔀',fork:'⑂',roundabout:'🔄',rotary:'🔄','roundabout turn':'↩' })[type] || '→'; }
function manLabel(m) { return (m.modifier ? m.type + ' ' + m.modifier : m.type) || 'Continue'; }

function startNav(route) {
  st.route = route; st.navStep = 0;
  document.getElementById('routePanel').style.display = 'none';
  document.getElementById('navHUD').style.display = 'block';
  updateNavStep(0); speak(route.legs[0].steps[0]);
  st.navWatch = navigator.geolocation.watchPosition(pos => updateNavPos(pos.coords.longitude, pos.coords.latitude), null, { enableHighAccuracy: true, maximumAge: 2000 });
}

function updateNavPos(lng, lat) {
  const steps = st.route.legs[0].steps;
  if (st.navStep >= steps.length - 1) { endNav(true); return; }
  const next = steps[st.navStep + 1];
  const dist = distM(lat, lng, next.maneuver.location[1], next.maneuver.location[0]);
  document.getElementById('navDistance').textContent = dist < 1000 ? Math.round(dist) + 'm' : (dist/1000).toFixed(1) + 'km';
  if (dist < 25) { st.navStep++; updateNavStep(st.navStep); if (st.navStep < steps.length) speak(steps[st.navStep]); }
}

function updateNavStep(idx) {
  const steps = st.route.legs[0].steps; if (idx >= steps.length) return;
  const s = steps[idx];
  document.getElementById('navIcon').textContent = manIcon(s.maneuver.type);
  document.getElementById('navInstruction').textContent = s.maneuver.instruction || manLabel(s.maneuver);
  document.getElementById('navNext').textContent = idx + 1 < steps.length ? '→ ' + (steps[idx+1].maneuver.instruction || manLabel(steps[idx+1].maneuver)) : '';
}

function speak(step) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(step.maneuver.instruction || manLabel(step.maneuver)));
}

function endNav(arrived) {
  if (st.navWatch) navigator.geolocation.clearWatch(st.navWatch);
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  if (arrived) { const u = new SpeechSynthesisUtterance('You have arrived at your destination.'); window.speechSynthesis && window.speechSynthesis.speak(u); notify('🎯 Arrived!'); }
  document.getElementById('navHUD').style.display = 'none';
}

function distM(lat1, lon1, lat2, lon2) {
  const R = 6371000, r = Math.PI/180, dLat = (lat2-lat1)*r, dLon = (lon2-lon1)*r;
  return R * 2 * Math.atan2(Math.sqrt(Math.sin(dLat/2)**2 + Math.cos(lat1*r)*Math.cos(lat2*r)*Math.sin(dLon/2)**2), Math.sqrt(1 - Math.sin(dLat/2)**2 - Math.cos(lat1*r)*Math.cos(lat2*r)*Math.sin(dLon/2)**2));
}

function startRouteFromCurrent(toLng, toLat, toName) {
  document.getElementById('dirPanel').style.display = 'block'; st.routeMode = true;
  navigator.geolocation.getCurrentPosition(pos => {
    st.waypoints = [{ lng: pos.coords.longitude, lat: pos.coords.latitude, label: 'Your Location' }, { lng: toLng, lat: toLat, label: toName }];
    renderWaypoints(); getRoute(document.getElementById('profileSel').value);
  }, () => { st.waypoints = [{ lng: toLng, lat: toLat, label: toName }]; renderWaypoints(); notify('Could not get location. Click map to set start.'); });
}

async function addWaypointAt(lng, lat) {
  const label = await reverseGeocode(lng, lat); st.waypoints.push({ lng, lat, label }); renderWaypoints();
}

async function reverseGeocode(lng, lat) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`, { headers: { 'User-Agent': 'Sholok Maps (sholok.com)' } });
    const d = await r.json(); return d.display_name ? d.display_name.split(',')[0] : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch { return `${lat.toFixed(5)}, ${lng.toFixed(5)}`; }
}

function renderWaypoints() {
  document.getElementById('waypointList').innerHTML = st.waypoints.map((w, i) =>
    `<div class="waypoint-item"><span class="wp-icon">${i === 0 ? '🏁' : i === st.waypoints.length-1 ? '🎯' : '📍'}</span><input class="wp-input" value="${esc(w.label)}" onchange="st.waypoints[${i}].label=this.value"><button class="wp-del" onclick="SM.rmWp(${i})">✕</button></div>`).join('');
}

const CATS = {
  restaurant:{icon:'🍽️',q:'amenity=restaurant',label:'Restaurant'}, hospital:{icon:'🏥',q:'amenity=hospital',label:'Hospital'},
  pharmacy:{icon:'💊',q:'amenity=pharmacy',label:'Pharmacy'}, atm:{icon:'🏧',q:'amenity=atm',label:'ATM'},
  fuel:{icon:'⛽',q:'amenity=fuel',label:'Fuel Station'}, school:{icon:'🏫',q:'amenity=school',label:'School'},
  supermarket:{icon:'🛒',q:'shop=supermarket',label:'Supermarket'}, hotel:{icon:'🏨',q:'tourism=hotel',label:'Hotel'},
};

async function fetchNearby(cat) {
  const c = CATS[cat]; if (!c) return;
  const r = parseInt(document.getElementById('nearbyRadius').value) || 1000;
  const { lat, lng } = getCenter();
  showLoading(true);
  const oq = `[out:json][timeout:15];(node[${c.q}](around:${r},${lat},${lng});way[${c.q}](around:${r},${lat},${lng}););out center 60;`;
  try {
    const res = await fetch(OVERPASS, { method: 'POST', body: 'data=' + encodeURIComponent(oq) });
    const d = await res.json();
    const feats = d.elements.map(el => {
      const eLat = el.lat || el.center?.lat, eLng = el.lon || el.center?.lon;
      return { type:'Feature', geometry:{type:'Point',coordinates:[eLng,eLat]}, properties:{name:el.tags?.name || c.label, type:cat, extra:JSON.stringify(el.tags||{})} };
    }).filter(f => f.geometry.coordinates[0] && f.geometry.coordinates[1]);
    if (map.getSource('places')) map.getSource('places').setData({ type:'FeatureCollection', features:feats });
    document.getElementById('nearbyList').innerHTML = feats.length
      ? feats.map(f => `<div class="nearby-item" onclick="SM.pick(${f.geometry.coordinates[0]},${f.geometry.coordinates[1]},'${esc(f.properties.name)}')"><span style="font-size:20px">${c.icon}</span><div><div class="nearby-name">${f.properties.name}</div></div></div>`).join('')
      : '<div class="nearby-none">No places found nearby</div>';
    if (!feats.length) notify('No ' + c.label + ' found within ' + r + 'm');
  } catch { notify('Overpass API unavailable. Try again shortly.', 'error'); document.getElementById('nearbyList').innerHTML = '<div class="nearby-none">Service temporarily unavailable</div>'; }
  finally { showLoading(false); }
}

function getCenter() { const c = map.getCenter(); return { lat: c.lat, lng: c.lng }; }

function createCircle(name) {
  fetch(MAPS_API + '/create-circle', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ name }) })
  .then(r => r.json()).then(d => {
    const userId = genId(), userName = prompt('Your display name:', 'Me') || 'Me';
    st.circleData = { token: d.token, name, userId, userName }; saveSt('circle', st.circleData);
    connectWS(); showCircleUI();
  }).catch(() => notify('Failed to create circle', 'error'));
}

function joinCircle(token) {
  token = token.trim();
  fetch(MAPS_API + '/circle/' + token).then(r => r.json()).then(d => {
    if (d.error) { notify('Invalid invitation code', 'error'); return; }
    const userId = genId(), userName = prompt('Your name for "' + d.name + '":', 'Guest') || 'Guest';
    st.circleData = { token, name: d.name, userId, userName }; saveSt('circle', st.circleData);
    connectWS(); showCircleUI(); notify('Joined ' + d.name + '!');
  }).catch(() => notify('Could not join circle', 'error'));
}

function connectWS() {
  if (!st.circleData) return;
  const { token, userId, userName } = st.circleData;
  const ws = new WebSocket(`${MAPS_WS_URL}?token=${token}&userId=${userId}&name=${encodeURIComponent(userName)}`);
  st.wsConn = ws;
  document.getElementById('circleStatus').style.color = '#94a3b8';
  ws.onopen = () => { document.getElementById('circleStatus').style.color = '#16a34a'; };
  ws.onmessage = e => {
    try {
      const msg = JSON.parse(e.data);
      if (msg.type === 'location') updateMemberMarker(msg);
      else if (msg.type === 'member_joined') { notify(msg.name + ' joined'); updateMembersList(msg.userId, msg.name, true); }
      else if (msg.type === 'member_left') { updateMemberMarker({...msg,offline:true}); updateMembersList(msg.userId, msg.name, false); }
      else if (msg.type === 'sos') { notify('🆘 SOS from ' + msg.name + '!', 'error'); map.flyTo({ center:[msg.lng,msg.lat], zoom:15 }); }
      else if (msg.type === 'geofence_alert') notify('📍 ' + msg.name + ': ' + msg.event);
      else if (msg.type === 'circle_info') {
        document.getElementById('circleName').textContent = msg.name;
        Object.entries(msg.members || {}).forEach(([id, m]) => updateMembersList(id, m.name, m.online));
      }
    } catch {}
  };
  ws.onclose = () => { document.getElementById('circleStatus').style.color = '#94a3b8'; if (st.circleData) setTimeout(connectWS, 4000); };
}

function showCircleUI() {
  document.getElementById('noCircleSection').style.display = 'none';
  document.getElementById('circleSection').style.display = 'block';
  document.getElementById('circleName').textContent = st.circleData?.name || '';
  const link = `${location.origin}/maps?circle=${st.circleData?.token}`;
  document.getElementById('inviteLink').value = link;
  const qrEl = document.getElementById('qrContainer'); qrEl.innerHTML = '';
  if (window.QRCode) { try { new QRCode(qrEl, { text: link, width: 120, height: 120 }); } catch {} }
}

function startSharing() {
  if (!st.circleData || !st.wsConn) { notify('Join or create a circle first'); return; }
  st.sharing = true;
  document.getElementById('shareToggle').textContent = '🔴 Stop Sharing';
  document.getElementById('shareToggle').className = 'btn-red';
  st.shareWatch = navigator.geolocation.watchPosition(pos => {
    const { longitude: lng, latitude: lat } = pos.coords;
    if (st.wsConn?.readyState === 1) st.wsConn.send(JSON.stringify({ type:'location', lat, lng }));
    checkGeofences(lat, lng);
  }, e => notify('Location error: ' + e.message, 'error'), { enableHighAccuracy: true, maximumAge: 5000 });
}

function stopSharing() {
  st.sharing = false; if (st.shareWatch) navigator.geolocation.clearWatch(st.shareWatch);
  document.getElementById('shareToggle').textContent = '🟢 Start Sharing';
  document.getElementById('shareToggle').className = 'btn-green';
}

function sendSOS() {
  navigator.geolocation.getCurrentPosition(pos => {
    const { longitude: lng, latitude: lat } = pos.coords;
    if (st.wsConn?.readyState === 1) st.wsConn.send(JSON.stringify({ type:'sos', lat, lng }));
    const url = `${location.origin}/maps?lat=${lat}&lng=${lng}&label=SOS+Location`;
    if (navigator.share) navigator.share({ title:'🆘 SOS Emergency', text:'Emergency! My location:', url });
    else { navigator.clipboard.writeText(url); notify('SOS location copied to clipboard'); }
  }, () => notify('Cannot get location', 'error'));
}

function leaveCircle() {
  if (st.wsConn) { st.wsConn.onclose = null; st.wsConn.close(); }
  if (st.sharing) stopSharing();
  st.circleData = null; st.wsConn = null; localStorage.removeItem('sholok_circle');
  document.getElementById('noCircleSection').style.display = 'block';
  document.getElementById('circleSection').style.display = 'none';
  document.getElementById('qrContainer').innerHTML = ''; notify('Left the circle');
}

function updateMemberMarker(msg) {
  if (msg.offline) { if (st.memberMarkers[msg.userId]) { st.memberMarkers[msg.userId].remove(); delete st.memberMarkers[msg.userId]; } return; }
  if (st.memberMarkers[msg.userId]) { st.memberMarkers[msg.userId].setLngLat([msg.lng, msg.lat]); }
  else {
    const el = document.createElement('div'); el.className = 'member-marker';
    el.innerHTML = `<div class="member-avatar">${(msg.name||'U')[0].toUpperCase()}</div>`; el.title = msg.name;
    st.memberMarkers[msg.userId] = new maplibregl.Marker({ element: el }).setLngLat([msg.lng, msg.lat])
      .setPopup(new maplibregl.Popup({ offset:20 }).setHTML(`<b>${msg.name}</b><br><small>Live location</small>`)).addTo(map);
  }
}

function updateMembersList(userId, name, online) {
  let el = document.getElementById('member-' + userId);
  if (!el) { el = document.createElement('div'); el.id = 'member-' + userId; el.className = 'member-item'; document.getElementById('membersList').appendChild(el); }
  el.innerHTML = `<div class="member-dot ${online ? 'online' : 'offline'}"></div><span>${name}</span>`;
}

function addGeofence(name, lat, lng, radius) {
  const gf = { name, lat, lng, radius, inside: null }; st.geofences.push(gf); saveSt('geofences', st.geofences);
  drawGeofenceCircle(gf, st.geofences.length-1); renderGeofenceList();
}

function drawGeofenceCircle(gf, idx) {
  const id = 'gf-' + idx; if (map.getSource(id)) return;
  const pts = 64, coords = Array.from({ length: pts+1 }, (_, i) => {
    const a = (i/pts) * 2 * Math.PI;
    return [gf.lng + (gf.radius/(111320*Math.cos(gf.lat*Math.PI/180)))*Math.sin(a), gf.lat + (gf.radius/111320)*Math.cos(a)];
  });
  map.addSource(id, { type:'geojson', data:{ type:'Feature', geometry:{ type:'Polygon', coordinates:[coords] } } });
  map.addLayer({ id, type:'fill', source:id, paint:{ 'fill-color':'#3b82f6', 'fill-opacity':.15 } });
  map.addLayer({ id:id+'b', type:'line', source:id, paint:{ 'line-color':'#3b82f6', 'line-width':2, 'line-dasharray':[3,2] } });
}

function removeGeofenceAt(idx) {
  const id = 'gf-' + idx;
  if (map.getLayer(id)) map.removeLayer(id); if (map.getLayer(id+'b')) map.removeLayer(id+'b'); if (map.getSource(id)) map.removeSource(id);
  st.geofences.splice(idx, 1); saveSt('geofences', st.geofences); renderGeofenceList();
}

function renderGeofenceList() {
  document.getElementById('geofenceList').innerHTML = st.geofences.length
    ? st.geofences.map((gf, i) => `<div class="gf-item"><span>📍 ${gf.name} (${gf.radius}m)</span><button onclick="SM.rmGf(${i})">✕</button></div>`).join('')
    : '<div class="gf-none">No geofences set</div>';
}

function checkGeofences(lat, lng) {
  st.geofences.forEach((gf, i) => {
    const inside = distM(lat, lng, gf.lat, gf.lng) <= gf.radius;
    if (gf.inside !== inside) {
      gf.inside = inside; st.geofences[i] = gf; saveSt('geofences', st.geofences);
      const ev = inside ? 'Arrived at ' + gf.name : 'Left ' + gf.name; notify('📍 ' + ev);
      if (st.wsConn?.readyState === 1) st.wsConn.send(JSON.stringify({ type:'geofence_alert', event:ev }));
    }
  });
}

function shareLocation(lng, lat, name) {
  const url = `${location.origin}/maps?lat=${lat}&lng=${lng}&label=${encodeURIComponent(name)}`;
  if (navigator.share) navigator.share({ title:name, text:'View on Sholok Maps', url });
  else navigator.clipboard.writeText(url).then(() => notify('Link copied!'));
}

function toggleFavorite(lng, lat, name) {
  const idx = st.favorites.findIndex(f => f.name === name);
  if (idx >= 0) { st.favorites.splice(idx, 1); notify('Removed from saved places'); }
  else { st.favorites.unshift({ lng, lat, name, ts: Date.now() }); notify('⭐ Saved!'); }
  saveSt('favorites', st.favorites);
  document.getElementById('favBtn').textContent = idx >= 0 ? '☆ Save' : '★ Saved';
  renderFavorites();
}

function renderFavorites() {
  document.getElementById('favPanelList').innerHTML = st.favorites.length
    ? st.favorites.map(f => `<div class="fav-item" onclick="SM.pick(${f.lng},${f.lat},'${esc(f.name)}')">⭐ ${f.name}</div>`).join('')
    : '<div class="fav-none">No saved places yet</div>';
}

function addHistory(name, lng, lat) {
  st.history = st.history.filter(h => h.name !== name); st.history.unshift({ name, lng, lat });
  if (st.history.length > 15) st.history.pop(); saveSt('history', st.history); renderHistory();
}

function renderHistory() {
  document.getElementById('historyList').innerHTML = st.history.slice(0, 6)
    .map(h => `<div class="hist-item" onclick="SM.pick(${h.lng},${h.lat},'${esc(h.name)}')">🕐 ${h.name}</div>`).join('');
}

function showPlacePopup(lngLat, name, extra) {
  const hours = extra?.opening_hours || '', phone = extra?.phone || extra?.['contact:phone'] || '';
  new maplibregl.Popup().setLngLat(lngLat).setHTML(`<div class="popup-content"><b>${name}</b>${hours ? `<div>⏰ ${hours}</div>` : ''}${phone ? `<div>📞 ${phone}</div>` : ''}<div class="popup-actions"><button class="popup-btn" onclick="SM.startRouteFromCurrent(${lngLat[0]},${lngLat[1]},'${esc(name)}')">🗺️ Dir.</button><button class="popup-btn" onclick="SM.shareLocation(${lngLat[0]},${lngLat[1]},'${esc(name)}')">🔗 Share</button><button class="popup-btn" onclick="SM.toggleFavorite(${lngLat[0]},${lngLat[1]},'${esc(name)}')">⭐ Save</button></div></div>`).addTo(map);
}

function showLoading(on) { document.getElementById('loadingBar').style.display = on ? 'block' : 'none'; }

function notify(msg, type) {
  const el = document.getElementById('notification');
  el.textContent = msg; el.className = 'notification show' + (type ? ' ' + type : '');
  clearTimeout(el._t); el._t = setTimeout(() => el.className = 'notification', 3200);
}

function applyTheme() {
  document.documentElement.dataset.theme = st.dark ? 'dark' : 'light';
  document.getElementById('themeBtn').textContent = st.dark ? '☀️' : '🌙';
}

function toggleTheme() {
  st.dark = !st.dark; localStorage.sholok_dark = st.dark ? '1' : '0'; applyTheme();
  if (st.dark && st.layer === 'liberty') switchLayer('dark');
  else if (!st.dark && st.layer === 'dark') switchLayer('liberty');
}

function hideAll() {
  ['sidePanel','placePanel','dirPanel','routePanel','nearbyPanel','geoSharePanel','geofencePanel','favPanel','layerMenu'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
}

function genId() {
  if (localStorage.sholok_uid) return localStorage.sholok_uid;
  const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  return (localStorage.sholok_uid = id);
}

function startVoiceSearch() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { notify('Voice search not supported in this browser'); return; }
  const rec = new SR();
  rec.onresult = e => { const q = e.results[0][0].transcript; document.getElementById('searchInput').value = q; doSearch(q); };
  rec.onerror = () => notify('Voice search failed');
  rec.start(); notify('🎤 Listening...');
}

function bindUI() {
  const si = document.getElementById('searchInput');
  si.addEventListener('input', e => onSearchInput(e.target.value));
  si.addEventListener('keydown', e => { if (e.key==='Escape') hideSug(); if (e.key==='Enter') { hideSug(); if (si.value) doSearch(si.value); } });
  document.addEventListener('click', e => { if (!e.target.closest('#searchContainer')) hideSug(); });
  document.getElementById('voiceBtn').onclick = startVoiceSearch;
  document.getElementById('themeBtn').onclick = toggleTheme;
  document.getElementById('layerBtn').onclick = () => { const m = document.getElementById('layerMenu'); m.style.display = m.style.display==='block' ? 'none' : 'block'; };
  document.querySelectorAll('[data-layer]').forEach(b => b.onclick = () => { switchLayer(b.dataset.layer); document.getElementById('layerMenu').style.display = 'none'; });
  document.getElementById('menuBtn').onclick = () => { const sp = document.getElementById('sidePanel'); sp.style.display = sp.style.display==='block' ? 'none' : 'block'; if (sp.style.display==='block') renderHistory(); };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => document.getElementById(b.dataset.close).style.display = 'none');
  document.getElementById('closeDirBtn').onclick = () => { document.getElementById('dirPanel').style.display = 'none'; st.routeMode = false; };
  document.getElementById('menuDirections').onclick = () => { hideAll(); document.getElementById('dirPanel').style.display = 'block'; st.routeMode = true; };
  document.getElementById('menuNearby').onclick = () => { hideAll(); document.getElementById('nearbyPanel').style.display = 'block'; };
  document.getElementById('menuSharing').onclick = () => { hideAll(); document.getElementById('geoSharePanel').style.display = 'block'; };
  document.getElementById('menuGeofences').onclick = () => { hideAll(); document.getElementById('geofencePanel').style.display = 'block'; renderGeofenceList(); };
  document.getElementById('menuFavorites').onclick = () => { hideAll(); renderFavorites(); document.getElementById('favPanel').style.display = 'block'; };
  document.querySelectorAll('[data-category]').forEach(b => b.onclick = () => fetchNearby(b.dataset.category));
  document.getElementById('profileSel').onchange = () => { if (st.waypoints.length >= 2) getRoute(document.getElementById('profileSel').value); };
  document.getElementById('calcRouteBtn').onclick = () => getRoute(document.getElementById('profileSel').value);
  document.getElementById('addWpBtn').onclick = () => { const c = getCenter(); addWaypointAt(c.lng, c.lat); };
  document.getElementById('clearRouteBtn').onclick = () => {
    st.waypoints = []; renderWaypoints(); st.routeMode = false;
    ['route-main','route-alt0','route-alt1'].forEach(id => { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); });
    document.getElementById('routePanel').style.display = 'none';
  };
  document.getElementById('createCircleBtn').onclick = () => { const n = prompt('Circle name:', 'My Circle'); if (n) createCircle(n); };
  document.getElementById('joinCircleBtn').onclick = () => { const t = prompt('Enter invitation code or paste invite link:'); if (t) { const m = t.match(/circle=([a-f0-9]+)/); joinCircle(m ? m[1] : t); } };
  document.getElementById('shareToggle').onclick = () => { if (st.sharing) stopSharing(); else startSharing(); };
  document.getElementById('sosBtn').onclick = () => { if (confirm('Send SOS to all circle members?')) sendSOS(); };
  document.getElementById('copyInviteBtn').onclick = () => { navigator.clipboard.writeText(document.getElementById('inviteLink').value).then(() => notify('Copied!')); };
  document.getElementById('leaveCircleBtn').onclick = () => { if (confirm('Leave this circle?')) leaveCircle(); };
  document.getElementById('addGeofenceBtn').onclick = () => {
    const n = prompt('Geofence name (e.g. Home, Work):'); if (!n) return;
    const r = parseInt(prompt('Radius in meters:', '200')) || 200;
    navigator.geolocation.getCurrentPosition(pos => { addGeofence(n, pos.coords.latitude, pos.coords.longitude, r); notify('📍 "' + n + '" geofence added'); }, () => notify('Cannot get location', 'error'));
  };
  document.getElementById('endNavBtn').onclick = () => endNav(false);
  document.addEventListener('keydown', e => { if (e.key==='Escape') hideAll(); if (e.key==='/' && !e.target.matches('input,select,textarea')) { e.preventDefault(); si.focus(); } });
}

function init() {
  loadSaved(); applyTheme(); initMap(); bindUI();
  if (st.circleData) { showCircleUI(); connectWS(); }
  const params = new URLSearchParams(location.search);
  if (params.get('lat')) {
    const lat = parseFloat(params.get('lat')), lng = parseFloat(params.get('lng')), label = params.get('label') || 'Shared Location';
    map.once('load', () => { map.flyTo({ center:[lng,lat], zoom:15 }); addMarker(lng, lat, label, true); });
  }
  if (params.get('circle')) setTimeout(() => joinCircle(params.get('circle')), 1200);
}

document.addEventListener('DOMContentLoaded', init);

window.SM = { pick, startRouteFromCurrent, shareLocation, toggleFavorite, rmWp: (i) => { st.waypoints.splice(i,1); renderWaypoints(); }, rmGf: removeGeofenceAt };
window.st = st;
})();
