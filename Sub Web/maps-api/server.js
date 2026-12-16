const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const crypto = require('crypto');

const app = express();
app.use(express.json());
app.use((req, res, next) => { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); next(); });

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/maps-ws' });

const circles = new Map(); // token -> { name, members: {userId: {...}}, geofences: [] }

function broadcast(token, data, excludeWs) {
  wss.clients.forEach(ws => {
    if (ws.circleToken === token && ws !== excludeWs && ws.readyState === 1)
      ws.send(JSON.stringify(data));
  });
}

app.post('/create-circle', (req, res) => {
  const token = crypto.randomBytes(16).toString('hex');
  circles.set(token, { name: req.body.name || 'My Circle', members: {} });
  res.json({ token });
});

app.get('/circle/:token', (req, res) => {
  const c = circles.get(req.params.token);
  if (!c) return res.status(404).json({ error: 'Not found' });
  res.json({ name: c.name, memberCount: Object.keys(c.members).length });
});

wss.on('connection', (ws, req) => {
  const p = new URL(req.url, 'http://x').searchParams;
  ws.circleToken = p.get('token');
  ws.userId = p.get('userId') || crypto.randomBytes(8).toString('hex');
  ws.userName = decodeURIComponent(p.get('name') || 'Anonymous');

  const circle = circles.get(ws.circleToken);
  if (!circle) { ws.close(4004, 'Circle not found'); return; }

  circle.members[ws.userId] = { name: ws.userName, online: true, ts: Date.now() };
  broadcast(ws.circleToken, { type: 'member_joined', userId: ws.userId, name: ws.userName }, ws);
  ws.send(JSON.stringify({ type: 'circle_info', name: circle.name, members: circle.members }));

  ws.on('message', data => {
    try {
      const msg = JSON.parse(data);
      if (msg.type === 'location') {
        circle.members[ws.userId] = { ...circle.members[ws.userId], lat: msg.lat, lng: msg.lng, battery: msg.battery, ts: Date.now() };
        broadcast(ws.circleToken, { type: 'location', userId: ws.userId, name: ws.userName, lat: msg.lat, lng: msg.lng, battery: msg.battery, ts: Date.now() }, ws);
      } else if (msg.type === 'sos') {
        broadcast(ws.circleToken, { type: 'sos', userId: ws.userId, name: ws.userName, lat: msg.lat, lng: msg.lng }, ws);
      } else if (msg.type === 'geofence_alert') {
        broadcast(ws.circleToken, { type: 'geofence_alert', userId: ws.userId, name: ws.userName, event: msg.event }, ws);
      }
    } catch {}
  });

  ws.on('close', () => {
    if (circle.members[ws.userId]) {
      circle.members[ws.userId].online = false;
      broadcast(ws.circleToken, { type: 'member_left', userId: ws.userId, name: ws.userName }, null);
    }
  });
});

server.listen(5004, () => console.log('Sholok Maps API on port 5004'));
