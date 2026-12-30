import { MAPS, TEMPOS, INNINGS, PITCHES, PITCHER_TYPES, HITTER_TYPES, statsFor, cleanProfile } from '../shared/data.js';
import { buildPitch, resolveSwing, simulateHit, resolvePlay, advance, walk, isStrike, WINDUP } from '../shared/physics.js';

const PITCH_CLOCK = 25000, REJOIN_MS = 45000, MERCY = 10, MAX_INNING_EXTRA = 6, HALF_CAP = 8;
const num = (v, a, b, d) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

// One match between two seats. Seat 0 is home (pitches first), seat 1 is away (bats first).
export class Room {
  constructor(code, { speed = 1, rng = Math.random, onEmpty = () => {} } = {}) {
    Object.assign(this, { code, rng, onEmpty, speed, seats: [null, null], settings: { map: 'ringside', innings: 3, tempo: 'rookie' }, phase: 'lobby', g: null, timers: new Set(), solo: false });
  }
  // ---- plumbing ----
  after(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms / this.speed); this.timers.add(t); return t; }
  cancel(t) { clearTimeout(t); this.timers.delete(t); }
  clearTimers() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
  send(i, m) { this.seats[i]?.conn?.send(m); }
  all(m) { this.send(0, m); this.send(1, m); }
  seatOf(conn) { return this.seats.findIndex((s) => s?.conn === conn); }

  join(conn, profile, token) {
    const i = this.seats[0] ? (this.seats[1] ? -1 : 1) : 0;
    if (i < 0) return -1;
    this.seats[i] = { conn, token, profile: cleanProfile(profile), ready: false, bot: !!conn.isBot };
    if (conn.isBot) this.solo = true;
    this.lobby();
    return i;
  }
  rejoin(conn, token) {
    const i = this.seats.findIndex((s) => s && !s.bot && s.token === token);
    if (i < 0) return -1;
    const s = this.seats[i];
    if (s.conn && s.conn !== conn) s.conn.drop?.();
    s.conn = conn;
    if (s.gone) { this.cancel(s.gone); s.gone = null; }
    this.lobby();
    if (this.phase !== 'lobby') { this.send(i, { type: 'start', you: i, resumed: true, ...this.view() }); this.send(1 - i, { type: 'peer', online: true }); }
    if (this.phase === 'await') this.send(i, { type: 'await', state: this.state(), clock: PITCH_CLOCK });
    // A pitch may have been waiting on the player who dropped.
    if (this.phase === 'paused') { this.phase = 'await'; this.nextPitch(); }
    return i;
  }
  leave(conn, forGood) {
    const i = this.seatOf(conn); if (i < 0) return;
    const s = this.seats[i], other = this.seats[1 - i];
    const quit = () => {
      this.seats[i] = null;
      const o = this.seats[1 - i];
      if (!o || o.bot || !o.conn) return this.close();
      if (this.phase !== 'lobby' && this.phase !== 'over') this.finish(1 - i, 'forfeit');
      else if (this.phase === 'over') this.send(1 - i, { type: 'peer', online: false, left: true });
      if (i === 0) { this.seats = [o, null]; this.swapped = true; }
      if (this.phase === 'lobby') this.lobby();
    };
    if (forGood || this.phase === 'lobby' && !other || this.phase === 'over') return quit();
    s.conn = null;
    this.send(1 - i, { type: 'peer', online: false, wait: REJOIN_MS });
    s.gone = this.after(REJOIN_MS * this.speed, quit);
    if (this.phase === 'lobby') this.lobby();
  }
  close() { this.clearTimers(); this.closed = true; for (const s of this.seats) s?.conn?.closeBot?.(); this.onEmpty(this); }

  lobby() {
    if (this.phase !== 'lobby') return;
    this.seats.forEach((_, i) => this.send(i, { type: 'lobby', code: this.code, you: i, solo: this.solo, settings: this.settings, players: this.seats.map((s) => s && { profile: s.profile, ready: s.ready, online: !!s.conn }) }));
  }

  // ---- messages ----
  handle(conn, m) {
    const i = this.seatOf(conn); if (i < 0) return;
    const s = this.seats[i], g = this.g;
    switch (m.type) {
      case 'profile': if (this.phase === 'lobby') { s.profile = cleanProfile(m.profile); this.lobby(); } break;
      case 'settings':
        if (this.phase !== 'lobby' || i !== 0) break;
        if (Object.hasOwn(MAPS, m.map)) this.settings.map = m.map;
        if (INNINGS.includes(m.innings)) this.settings.innings = m.innings;
        if (Object.hasOwn(TEMPOS, m.tempo)) this.settings.tempo = m.tempo;
        this.seats.forEach((p) => { if (p && !p.bot) p.ready = false; });
        this.lobby(); break;
      case 'ready':
        if (this.phase !== 'lobby') break;
        s.ready = !!m.ready; this.lobby();
        if (this.seats.every((p) => p && p.ready && p.conn)) this.start();
        break;
      case 'arm':
        if (g && !g.armed[i] && g.energy[i] >= 100 && this.phase === 'await') { g.armed[i] = true; this.all({ type: 'armed', seat: i }); }
        break;
      case 'pitch': if (this.phase === 'await' && i === g.pitcher) this.throwPitch(m); break;
      case 'swing': if (this.phase === 'flight' && i === 1 - g.pitcher && m.id === g.pitchId) this.settle({ t: num(m.t, -2, 9, 9), x: num(m.x, -2, 2, 0), y: num(m.y, -1, 3, 0.8), power: !!m.power }); break;
      case 'take': if (this.phase === 'flight' && i === 1 - g.pitcher && m.id === g.pitchId) this.settle(null); break;
      case 'rematch':
        if (this.phase !== 'over') break;
        s.again = true; this.all({ type: 'rematch', seat: i });
        if (this.seats.every((p) => p && (p.again || p.bot))) { this.phase = 'lobby'; this.g = null; this.seats.forEach((p) => { p.again = false; p.ready = p.bot; }); if (!this.solo) this.seats.reverse(); this.lobby(); }
        break;
    }
  }

  // ---- match flow ----
  start() {
    this.phase = 'await';
    const line = () => ({ runs: 0, hits: 0, hr: 0, k: 0, bb: 0, pitches: 0, topMph: 0, topEv: 0, far: 0 });
    this.g = { inning: 1, top: true, pitcher: 0, balls: 0, strikes: 0, outs: 0, bases: [false, false, false], score: [0, 0], frames: [[], []], energy: [30, 30], armed: [false, false], stamina: [100, 100], pitchId: 0, stats: [line(), line()], over: false };
    this.g.frames[1][0] = 0;
    this.all0({ type: 'start', resumed: false });
    this.after(4200, () => this.nextPitch());
  }
  all0(m) { this.seats.forEach((_, i) => this.send(i, { ...m, you: i, ...this.view() })); }
  view() { return { players: this.seats.map((s) => s?.profile), settings: this.settings, state: this.state() }; }
  state() {
    const { inning, top, pitcher, balls, strikes, outs, bases, score, frames, energy, armed, stamina, stats, pitchId } = this.g;
    return structuredClone({ inning, top, pitcher, balls, strikes, outs, bases, score, frames, energy, armed, stamina, stats, pitchId });
  }
  nextPitch() {
    const g = this.g; if (!g || g.over) return;
    if (this.seats.some((s) => !s || (!s.conn && !s.bot))) { this.phase = 'paused'; return; }
    this.phase = 'await';
    this.all({ type: 'await', state: this.state(), clock: PITCH_CLOCK });
    this.clock = this.after(PITCH_CLOCK, () => this.phase === 'await' && this.throwPitch({ pitch: 'four', x: 0, y: 0.85, charge: 0.7 }));
  }
  throwPitch(m) {
    const g = this.g, p = this.seats[g.pitcher], h = this.seats[1 - g.pitcher], bat = 1 - g.pitcher;
    const type = p.profile.pitcher.pitches.includes(m.pitch) ? m.pitch : p.profile.pitcher.pitches[0];
    this.cancel(this.clock);
    const stats = statsFor(PITCHER_TYPES, p.profile.pitcher);
    g.sigP = g.armed[g.pitcher] ? p.profile.pitcher.type : null;
    g.sigH = g.armed[bat] ? h.profile.hitter.type : null;
    for (const i of [0, 1]) if (g.armed[i]) { g.armed[i] = false; g.energy[i] = 0; }
    g.live = buildPitch({ type, x: num(m.x, -0.7, 0.7, 0), y: num(m.y, 0.15, 1.7, 0.85), charge: num(m.charge, 0.1, 1, 0.5), stats, stamina: g.stamina[g.pitcher], hand: p.profile.look.throws, map: MAPS[this.settings.map], tempo: TEMPOS[this.settings.tempo].mult, ease: TEMPOS[this.settings.tempo], sig: g.sigP, slow: g.sigH === 'sharpshooter' }, this.rng);
    g.stamina[g.pitcher] = Math.max(0, g.stamina[g.pitcher] - PITCHES[type].cost * (2.6 - stats.stamina * 0.17));
    g.stats[g.pitcher].pitches++; g.stats[g.pitcher].topMph = Math.max(g.stats[g.pitcher].topMph, g.live.mph);
    g.pitchId++; this.phase = 'flight';
    const eye = statsFor(HITTER_TYPES, h.profile.hitter).eye;
    const msg = { type: 'pitch', id: g.pitchId, pitch: g.live, sigP: g.sigP, sigH: g.sigH, energy: g.energy, stamina: g.stamina, read: Math.max(0.12, 0.82 - eye * 0.065), foresight: g.sigH === 'oracle' || TEMPOS[this.settings.tempo].guide };
    const lag = Math.min(0.3, ((p.conn?.rtt || 0) + (h.conn?.rtt || 0)) / 2000);
    // The pitcher's view starts a touch later so the hitter's swing arrives in time to look live.
    this.send(bat, { ...msg, hold: 0 }); this.send(g.pitcher, { ...msg, hold: lag });
    this.flight = this.after((WINDUP + g.live.T + 1.2) * 1000, () => this.phase === 'flight' && this.settle(null));
  }
  gain(i, n) { this.g.energy[i] = Math.min(100, this.g.energy[i] + n); }

  settle(swing) {
    const g = this.g, bat = 1 - g.pitcher, P = g.pitcher, pitch = g.live, map = MAPS[this.settings.map];
    if (swing && swing.t > pitch.T + 0.12) swing = null;
    this.cancel(this.flight); this.phase = 'result';
    const hp = this.seats[bat].profile, stats = statsFor(HITTER_TYPES, hp.hitter);
    const out = { type: 'result', id: g.pitchId, swing, target: pitch.target };
    let ms = 1500; const strike = isStrike(pitch.target, pitch.laser ? 0.055 : 0);
    const endBatter = () => { g.balls = 0; g.strikes = 0; };
    const strikeOut = () => { g.outs++; g.stats[P].k++; this.gain(P, 22); out.k = true; ms = 2300; endBatter(); };

    if (!swing) {
      const inside = pitch.target[0] * (hp.look.bats === 'L' ? 1 : -1);
      if (inside > 0.74 && pitch.target[1] < 1.9) { out.kind = 'hbp'; }
      else if (strike) { out.kind = 'strike'; this.gain(P, 9); if (++g.strikes >= 3) strikeOut(); }
      else { out.kind = 'ball'; this.gain(bat, 9); if (++g.balls >= 4) out.kind = 'walk'; }
      if (out.kind === 'hbp' || out.kind === 'walk') {
        const w = walk(g.bases); g.bases = w.bases; out.moves = w.moves; this.score(bat, w.runs); g.stats[bat].bb++; out.runs = w.runs; ms = 2600; endBatter();
      }
    } else {
      const hit = resolveSwing({ pitch, ...swing, stats, bats: hp.look.bats, sig: g.sigH, ease: TEMPOS[this.settings.tempo] }, this.rng);
      out.timing = hit.timing; out.dt = hit.dt;
      if (!hit.contact) { out.kind = 'miss'; this.gain(P, 11); if (++g.strikes >= 3) strikeOut(); }
      else {
        out.hit = { ev: hit.ev, la: hit.la, phi: hit.phi };
        if (hit.foul) { out.kind = 'foul'; this.gain(bat, 6); if (g.strikes < 2) g.strikes++; ms = 2300; }
        else {
          const sim = simulateHit(hit, map);
          const play = resolvePlay(sim, map, stats.speed, g.sigH === 'comet', g.bases, g.outs, this.rng);
          const end = play.at, far = Math.hypot(end[0], end[2]);
          out.kind = 'play'; out.play = play; out.ft = Math.round(far * 3.281); out.evMph = Math.round(hit.ev * 2.237);
          const adv = advance(play, g.bases, g.outs, stats.speed);
          out.moves = adv.moves; out.runs = adv.runs; g.bases = adv.bases; g.outs = adv.outs;
          this.score(bat, adv.runs);
          const L = g.stats[bat]; L.topEv = Math.max(L.topEv, out.evMph);
          if (play.bases) { L.hits++; this.gain(bat, 14 + play.bases * 5); if (play.result === 'HR') { L.hr++; L.far = Math.max(L.far, out.ft); } }
          else this.gain(P, play.result === 'DP' ? 28 : 14);
          ms = (Math.max(play.time, Math.min(play.arrive || 0, play.time + 2.4)) + (play.result === 'HR' ? 3.6 : 1.9)) * 1000;
          endBatter();
        }
      }
    }
    const next = this.afterPlay();
    if (next === 'switch' && g.outs < 3) out.capped = true;
    out.state = this.state(); out.ms = ms; out.next = next;
    this.all(out);
    this.after(ms, () => {
      if (next === 'over') { const [a, b] = g.score; return this.finish(a > b ? 0 : a < b ? 1 : -1, 'final'); }
      if (next === 'switch') { this.changeSides(); return; }
      this.nextPitch();
    });
  }
  score(i, runs) { const g = this.g; g.score[i] += runs; g.stats[i].runs += runs; const f = g.frames[i]; f[g.inning - 1] = (f[g.inning - 1] || 0) + runs; }
  afterPlay() {
    const g = this.g, N = this.settings.innings, [home, away] = g.score;
    if (!g.top && g.inning >= N && home > away) return 'over'; // walk-off
    const capped = g.outs < 3 && (g.frames[1 - g.pitcher][g.inning - 1] || 0) >= HALF_CAP; // a rout moves on
    if (g.outs < 3 && !capped) return 'pitch';
    if (g.top && g.inning >= N && home > away) return 'over';
    if (!g.top && (Math.abs(home - away) >= MERCY || (g.inning >= N && home !== away) || g.inning >= N + MAX_INNING_EXTRA)) return 'over';
    return 'switch';
  }
  changeSides() {
    const g = this.g;
    if (!g.top) g.inning++;
    g.top = !g.top; g.pitcher = 1 - g.pitcher; g.outs = g.balls = g.strikes = 0;
    g.stamina = g.stamina.map((s, i) => (i === g.pitcher ? Math.min(100, s + 45) : s));
    g.armed = [false, false];
    const extra = g.inning > this.settings.innings; g.bases = [false, extra, false];
    g.frames[1 - g.pitcher][g.inning - 1] = 0;
    this.phase = 'switch';
    this.all({ type: 'switch', state: this.state(), extra });
    this.after(3600, () => this.nextPitch());
  }
  finish(winner, why) {
    const g = this.g; if (!g || g.over) return;
    g.over = true; this.clearTimersExceptGone(); this.phase = 'over';
    this.all({ type: 'over', winner, why, state: this.state() });
  }
  clearTimersExceptGone() { const keep = this.seats.map((s) => s?.gone); for (const t of [...this.timers]) if (!keep.includes(t)) this.cancel(t); }
}
