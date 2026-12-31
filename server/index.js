import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from './vendor/ws/wrapper.mjs';
import { Room, applySettings } from './room.js';
import { makeBot } from './bot.js';
import { Cup } from './cup.js';
import { SERIES } from '../shared/data.js';
import { LEAGUES, POINTS_MAX } from '../shared/career.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

const MAX_ROOMS = 300, MAX_CLIENTS = 700; // keeps a small public host responsive

// Files are compressed once and remembered until they change on disk.
const zip = promisify(gzip), files = new Map();
async function load(file) {
  const { mtimeMs } = await stat(file), hit = files.get(file);
  if (hit?.mtimeMs === mtimeMs) return hit;
  const body = await readFile(file), text = /\.(html|js|css|svg)$/.test(file);
  const entry = { mtimeMs, body, gz: text ? await zip(body) : null, etag: `"${createHash('sha1').update(body).digest('base64url')}"` };
  files.set(file, entry); return entry;
}

export function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.')).map((n) => n.address);
}

// A fingerprint of the rules on disk. If it stops matching the one taken at start-up, this server is out of date.
async function rules() {
  const sum = createHash('sha1');
  for (const dir of ['server', 'shared']) for (const f of (await readdir(path.join(ROOT, dir))).filter((n) => n.endsWith('.js')).sort()) sum.update(await readFile(path.join(ROOT, dir, f)));
  return sum.digest('hex');
}
const started = rules().catch(() => null);

export function createGame({ port = 3000, speed = 1 } = {}) {
  const rooms = new Map(); let waiting = null;
  const server = http.createServer(async (req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (p === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'); return; }
    if (p === '/info') {
      const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ lan: local ? lanAddresses() : [], port: server.address().port, stale: (await started) !== (await rules().catch(() => null)) })); return;
    }
    if (p === '/') p = '/index.html';
    const base = p.startsWith('/shared/') ? ROOT : path.join(ROOT, 'public'), file = path.join(base, p);
    if (!file.startsWith(base + path.sep) || !MIME[path.extname(file)]) { res.writeHead(404).end('Not found'); return; }
    try {
      const f = await load(file), head = { 'content-type': MIME[path.extname(file)], 'cache-control': /^\/(vendor|fonts)\//.test(p) ? 'public, max-age=604800' : 'no-cache', etag: f.etag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff' };
      if (req.headers['if-none-match']?.includes(f.etag)) { res.writeHead(304, head).end(); return; }
      const small = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      if (small) head['content-encoding'] = 'gzip';
      res.writeHead(200, head).end(small ? f.gz : f.body);
    } catch { res.writeHead(404).end('Not found'); }
  });

  const wss = new WebSocketServer({ server, maxPayload: 49152 });
  const newRoom = (Kind = Room) => {
    let code; const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    do code = Array.from({ length: 4 }, () => A[randomInt(A.length)]).join(''); while (rooms.has(code));
    const r = new Kind(code, { speed, onEmpty: (x) => { rooms.delete(x.code); if (waiting === x) waiting = null; } });
    rooms.set(code, r); return r;
  };

  wss.on('connection', (ws) => {
    if (wss.clients.size > MAX_CLIENTS) { ws.close(1013, 'full'); return; }
    const conn = { rtt: 0, room: null, budget: 60, alive: true, send(m) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, drop() { conn.room = null; ws.close(4000, 'replaced'); } };
    ws.conn = conn;
    const enter = (room, profile) => {
      const token = randomBytes(12).toString('hex');
      if (conn.room) { conn.room.leave(conn, true); conn.room = null; }
      conn.send({ type: 'joined', code: room.code, token });
      conn.room = room; room.join(conn, profile, token);
    };
    const refill = setInterval(() => { conn.budget = Math.min(60, conn.budget + 30); }, 1000);
    ws.on('message', (raw) => {
      if (--conn.budget < 0) return;
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      try {
        switch (m.type) {
          case 'create': case 'career': case 'solo': case 'quick': case 'tourney': if (rooms.size >= MAX_ROOMS) return conn.send({ type: 'error', text: 'The server is full right now. Try again in a few minutes.' });
        }
        switch (m.type) {
          case 'ping': conn.send({ type: 'pong', t: m.t }); if (Number.isFinite(m.rtt)) conn.rtt = Math.max(0, Math.min(600, m.rtt)); return;
          case 'create': { const r = newRoom(); if (SERIES.includes(m.series)) r.settings.series = m.series; return enter(r, m.profile); }
          case 'tourney': return enter(newRoom(Cup), m.profile);
          case 'solo': { const r = newRoom(); r.settings.tempo = 'rookie'; enter(r, m.profile); const b = makeBot(r, speed); r.join(b.conn, b.profile, null); return; }
          case 'career': { // one game of somebody's career, against the club their save says is next. The save itself stays on their device
            const L = LEAGUES[m.league]; if (!L || !m.profile || !m.foe) return; const r = newRoom(); r.career = { id: String(m.id || '').slice(0, 40), points: POINTS_MAX }; applySettings(r.settings, m.settings || {}); Object.assign(r.settings, { series: 1, tempo: L.tempo });
            const b = makeBot(r, speed, m.foe), bot = () => r.join(b.conn, b.profile, null); if (!m.home) bot(); enter(r, m.profile); if (m.home) bot(); r.start(); return;
          }
          case 'quick':
            if (waiting && !waiting.closed && waiting !== conn.room && waiting.phase === 'lobby' && waiting.seats.some((s) => s?.conn) && waiting.seats.some((s) => !s)) { const r = waiting; waiting = null; return enter(r, m.profile); }
            { const r = newRoom(); enter(r, m.profile); waiting = r; } return;
          case 'join': {
            const r = rooms.get(String(m.code || '').toUpperCase());
            if (!r) return conn.send({ type: 'error', text: 'No match has that code. Check it with your friend.' });
            if (r === conn.room) return;
            const no = r instanceof Cup ? r.refuse() : r.seats[0] && r.seats[1] ? 'That match already has two players.' : null; if (no) return conn.send({ type: 'error', text: no });
            if (waiting === r) waiting = null;
            return enter(r, m.profile);
          }
          case 'rejoin': {
            const r = rooms.get(String(m.code || '')); conn.room = r || null;
            if (!r || typeof m.token !== 'string' || r.rejoin(conn, m.token) < 0) { conn.room = null; conn.send({ type: 'gone' }); }
            return;
          }
          case 'leave': if (conn.room) { const r = conn.room; conn.room = null; r.leave(conn, true); } return;
          default: conn.room?.handle(conn, m);
        }
      } catch (e) { console.error('Message failed:', m.type, e); }
    });
    ws.on('pong', () => { conn.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => { clearInterval(refill); if (conn.room) conn.room.leave(conn, false); });
  });
  const beat = setInterval(() => wss.clients.forEach((ws) => { if (!ws.conn.alive) return ws.terminate(); ws.conn.alive = false; ws.ping(); }), 15000);
  server.on('close', () => clearInterval(beat));
  return new Promise((ok, bad) => { server.once('error', bad); server.listen(port, () => ok({ server, wss, rooms, port: server.address().port, stop: () => { rooms.forEach((r) => r.close()); wss.clients.forEach((c) => c.terminate()); server.close(); } })); });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createGame({ port }).then(({ port }) => {
    console.log(`\n  BASEBALL VERSUS is running.\n\n  You:              http://localhost:${port}`);
    for (const a of lanAddresses()) console.log(`  Same Wi-Fi:       http://${a}:${port}`);
    console.log('\n  Leave this window open while you play. Close it to stop.\n');
  }).catch((e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. The game may already be running: http://localhost:${port}` : e); process.exit(1); });
}
