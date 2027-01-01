// A knockout tournament for two to twelve people. It holds the players and the bracket, and runs an ordinary Room for each match.
import { DEFAULT_SETTINGS } from '../shared/parks.js';
import { cleanProfile } from '../shared/data.js';
import { Room, applySettings } from './room.js';

export const CUP_MAX = 12;
const FIRST_MS = 10000, NEXT_MS = 45000, REJOIN_MS = 120000, EMPTY_MS = 180000;
const PLAY = new Set(['arm', 'power', 'pitch', 'swing', 'take', 'charge', 'punch', 'skip', 'emote', 'sub', 'claim', 'steal', 'pickoff']);

// Who meets whom in round one, as places in the draw. Early places get the byes, and two byes never meet.
export function draw(n) { let o = [0, 1]; while (o.length < n) { const s = o.length * 2; o = o.flatMap((p) => [p, s - 1 - p]); } return o.map((p) => (p < n ? p : null)); }

export class Cup {
  constructor(code, { speed = 1, rng = Math.random, onEmpty = () => {} } = {}) {
    Object.assign(this, { code, speed, rng, onEmpty, settings: { ...DEFAULT_SETTINGS }, phase: 'lobby', members: [], rounds: [], champ: null, timers: new Set(), ids: 0, closed: false, away: REJOIN_MS });
  }
  after(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
  cancel(t) { clearTimeout(t); this.timers.delete(t); }
  by(id) { return this.members.find((p) => p.id === id); }
  of(conn) { return this.members.find((p) => p.conn === conn); }
  get host() { return (this.members.find((p) => !p.left && p.conn) || this.members.find((p) => !p.left))?.id ?? null; }
  get matches() { return this.rounds.flat(); }
  refuse() { return this.phase !== 'lobby' ? 'That tournament has already started.' : this.members.length >= CUP_MAX ? 'That tournament is full. It holds twelve players.' : null; }

  // ---- people ----
  join(conn, profile, token) {
    if (this.refuse()) return -1;
    this.members.push({ id: ++this.ids, conn, token, profile: cleanProfile(profile), play: null, watching: null, left: false, gone: null });
    this.tell(); return this.ids;
  }
  rejoin(conn, token) {
    const p = this.members.find((x) => !x.left && x.token === token); if (!p) return -1;
    if (p.conn && p.conn !== conn) p.conn.drop?.();
    p.conn = conn; this.unwatch(p); this.cancel(p.gone); this.cancel(this.emptyT);
    this.tell(p); if (p.play) p.play.room.rejoin(p.play.conn, p.token);
    return p.id;
  }
  leave(conn, forGood) {
    const p = this.of(conn); if (!p) return; p.conn = null; this.unwatch(p);
    if (forGood) this.remove(p);
    else {
      p.play?.room.leave(p.play.conn, false);
      if (this.phase === 'lobby') p.gone = this.after(this.away, () => { if (this.phase === 'lobby' && !p.conn) this.remove(p); });
      if (!this.members.some((x) => x.conn)) { this.cancel(this.emptyT); this.emptyT = this.after(EMPTY_MS, () => this.close()); }
    }
    if (!this.closed) this.tell();
  }
  remove(p) {
    p.left = true; this.cancel(p.gone); if (this.phase === 'lobby') this.members = this.members.filter((x) => x !== p);
    if (this.members.every((x) => x.left)) return this.close();
    if (p.play) p.play.room.leave(p.play.conn, true); else if (this.phase === 'play') this.advance();
    this.tell();
  }
  close() { if (this.closed) return; this.closed = true; for (const m of this.matches) m.room?.close(); for (const t of this.timers) clearTimeout(t); this.timers.clear(); this.onEmpty(this); }

  // ---- messages ----
  handle(conn, m) {
    const p = this.of(conn); if (!p) return;
    if (PLAY.has(m.type)) return void p.play?.room.handle(p.play.conn, m);
    switch (m.type) {
      case 'profile': if (!p.play) { p.profile = cleanProfile(m.profile); this.tell(); } break;
      case 'settings': if (this.phase === 'lobby' && p.id === this.host) { applySettings(this.settings, m); this.tell(); } break;
      case 'begin': if (this.phase === 'lobby' && p.id === this.host && this.members.length > 1) this.begin(); break;
      case 'ready': { const x = this.matches.find((y) => y.state === 'next' && (y.a === p.id || y.b === p.id)); if (x) { x.ready.add(p.id); if (x.ready.has(x.a) && x.ready.has(x.b)) this.play(x); this.tell(); } break; }
      case 'watch': { this.unwatch(p); const x = p.play ? null : this.matches.find((y) => y.id === m.match && y.state === 'live'); if (x) { p.watching = x; x.room.watch(p); } else this.tell(p); break; }
      case 'again': if (this.phase === 'done' && p.id === this.host) { this.members = this.members.filter((x) => !x.left && x.conn); Object.assign(this, { phase: 'lobby', rounds: [], champ: null }); this.tell(); } break;
    }
  }
  unwatch(p) { p.watching?.room?.watchers.delete(p); p.watching = null; }
  send(p, m) { p.conn?.send(m); }
  tell(only) { // everyone gets the whole picture each time, so nobody can drift out of step
    if (this.closed) return; const now = performance.now(), host = this.host;
    const m = { type: 'cup', code: this.code, phase: this.phase, host, settings: this.settings, champ: this.champ, players: this.members.map((p) => ({ id: p.id, name: p.profile.name, look: (({ primary, secondary, body, outfit, tail }) => ({ primary, secondary, body, outfit, tail }))(p.profile.look), pitcher: p.profile.pitcher.type, hitter: p.profile.hitter.type, online: !!p.conn, left: p.left })),
      rounds: this.rounds.map((r) => r.map((x) => ({ id: x.id, a: x.a, b: x.b, w: x.w, state: x.state, why: x.why, score: x.room?.g ? [...x.room.g.score] : x.score, inning: x.room?.g?.inning, top: x.room?.g?.top, ready: [...x.ready], ms: x.state === 'next' ? Math.max(0, x.due - now) : 0 }))) };
    for (const p of only ? [only] : this.members) this.send(p, { ...m, you: p.id, fresh: !!only });
  }

  // ---- the bracket ----
  begin() {
    this.phase = 'play'; const pool = this.members.map((p) => p.id); // the draw is random
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const slots = draw(pool.length).map((i) => (i === null ? null : pool[i])); let n = slots.length / 2, id = 0; this.rounds = [];
    for (; n >= 1; n /= 2) this.rounds.push(Array.from({ length: n }, () => ({ id: ++id, a: null, b: null, w: null, state: 'wait', why: null, score: null, ready: new Set(), room: null, timer: null, due: 0 })));
    this.rounds[0].forEach((x, i) => { x.a = slots[i * 2]; x.b = slots[i * 2 + 1]; if (x.a === null || x.b === null) this.settle(x, x.a ?? x.b, 'bye'); });
    this.advance(); this.tell();
  }
  settle(x, winner, why) {
    this.cancel(x.timer); Object.assign(x, { w: winner, why, state: 'done' });
    const r = this.rounds.findIndex((q) => q.includes(x)), i = this.rounds[r].indexOf(x), up = this.rounds[r + 1]?.[i >> 1];
    if (up) up[i % 2 ? 'b' : 'a'] = winner; else { this.champ = winner; this.phase = 'done'; }
  }
  advance() { // start the clock on every match whose players are known, and hand a win to anyone whose opponent has left
    for (const r of this.rounds) for (const x of r) {
      if (x.a === null || x.b === null || !['wait', 'next'].includes(x.state)) continue; const A = this.by(x.a), B = this.by(x.b);
      if (A.left || B.left) { this.settle(x, A.left ? x.b : x.a, 'walkover'); continue; }
      if (x.state === 'wait') { const ms = (r === this.rounds[0] ? FIRST_MS : NEXT_MS) / this.speed; Object.assign(x, { state: 'next', due: performance.now() + ms }); x.timer = this.after(ms, () => { this.play(x); this.tell(); }); }
    }
  }
  play(x) {
    if (x.state !== 'next' || this.closed) return; this.cancel(x.timer); x.state = 'live';
    const two = [this.by(x.a), this.by(x.b)], room = x.room = new Room(this.code, { speed: this.speed, rng: this.rng, cup: { away: this.away, over: (w, why) => this.finished(x, two, w, why), score: () => this.tell() }, onEmpty: (r) => this.finished(x, two, r.seats[0] ? 0 : 1, 'forfeit') });
    room.settings = structuredClone(this.settings);
    for (const p of two) { this.unwatch(p); const conn = { get rtt() { return p.conn?.rtt || 0; }, send: (m) => this.send(p, m) }; p.play = { room, conn }; room.join(conn, p.profile, p.token); }
    room.start(); // someone who is away gets the usual time to come back
    for (const p of two) if (!p.conn) room.leave(p.play.conn, false);
  }
  finished(x, two, w, why) {
    if (x.state !== 'live') return; x.score = x.room.g ? [...x.room.g.score] : null; const room = x.room; x.room = null;
    for (const p of two) p.play = null; for (const p of this.members) if (p.watching === x) p.watching = null;
    this.settle(x, two[w].id, why); queueMicrotask(() => { room.close(); if (!this.closed) { this.advance(); this.tell(); } });
  }
}
