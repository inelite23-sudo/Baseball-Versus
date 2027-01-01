import { WEATHER, BALLS, TIMES, CROWDS, FILLS, DEFAULT_SETTINGS, cleanPark, parkFor } from '../shared/parks.js';
import { roster, MAPS, TEMPOS, INNINGS, SERIES, PITCHES, focusMods, PITCHER_TYPES, HITTER_TYPES, BUILDS, statsFor, styleMods, cleanProfile, cleanPower, powerKey, facing, LINEUP, BULLPEN } from '../shared/data.js';
import { hitterMods, pitcherMods, situation } from '../shared/traits.js';
import { Brawl } from './brawl.js';
import { buildPitch, resolveSwing, simulateHit, resolvePlay, advance, walk, isStrike, isPainted, homeToFirst, WINDUP, stealer, stealOdds, pickOdds, PICKOFFS, ERROR_CHANCE } from '../shared/physics.js';

const PITCH_CLOCK = 25000, REJOIN_MS = 180000, SOLO_REJOIN_MS = 600000, CLAIM_MS = 45000, MERCY = 10, MAX_INNING_EXTRA = 6, HALF_CAP = 8, CHARGE_MS = 6000, BRAWL_INTRO = 3000, DAZED = 4, REST = 10, TIRE = 1.45, EMOTE_MS = 4200, NEXT_GAME_MS = 25000;
// who stands on which base (as places in the batting order) once the runners have moved. keep: runners nobody pushed stay put
const shift = (on, moves, batter, keep) => { const n = keep ? [...on] : [null, null, null]; for (const [from, to] of moves) if (to >= 1 && to <= 3) n[to - 1] = from ? on[from - 1] : batter; return n; };
const num = (v, a, b, d) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

// The host's choices, checked one by one. Used by matches and tournaments.
export function applySettings(set, m) {
  if (typeof m.map === 'string' && Object.hasOwn(MAPS, m.map)) set.map = m.map;
  if (m.map === 'custom' && m.custom) { set.map = 'custom'; set.custom = cleanPark(m.custom); }
  for (const [k, list] of [['weather', WEATHER], ['ball', BALLS], ['time', TIMES], ['crowd', CROWDS], ['fill', FILLS]]) if (typeof m[k] === 'string' && Object.hasOwn(list, m[k])) set[k] = m[k];
  if (INNINGS.includes(m.innings)) set.innings = m.innings;
  if (SERIES.includes(m.series)) set.series = m.series;
  if (typeof m.tempo === 'string' && Object.hasOwn(TEMPOS, m.tempo) && !TEMPOS[m.tempo].career) set.tempo = m.tempo;
  if (typeof m.brawls === 'boolean') set.brawls = m.brawls;
}

// One match between two seats. Seat 0 is home (pitches first), seat 1 is away (bats first). Either one can be the host, who picks the rules and the sides.
export class Room {
  constructor(code, { speed = 1, rng = Math.random, onEmpty = () => {}, cup = null, away = cup?.away ?? REJOIN_MS, claim = CLAIM_MS } = {}) {
    Object.assign(this, { code, rng, onEmpty, speed, seats: [null, null], settings: { ...DEFAULT_SETTINGS }, phase: 'lobby', g: null, set: { best: 1, wins: [0, 0], lines: [[], []], done: true }, timers: new Set(), solo: false, cup, away, claim, watchers: new Set() });
  }
  // ---- plumbing ----
  after(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms / this.speed); this.timers.add(t); return t; }
  cancel(t) { clearTimeout(t); this.timers.delete(t); }
  clearTimers() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
  send(i, m) { this.seats[i]?.conn?.send(m); }
  all(m) { this.send(0, m); this.send(1, m); this.show(m); }
  show(m) { for (const w of this.watchers) if (w.live) w.conn?.send(m); }
  // Spectators see the hitter's view. They join in between pitches, so they never see half a play.
  watch(w) { w.live = this.phase === 'await' || this.phase === 'intro'; this.watchers.add(w); w.conn?.send({ type: 'start', you: 1 - this.g.pitcher, watch: true, resumed: true, ...this.view() }); if (this.phase === 'await') w.conn?.send({ type: 'await', state: this.state(), clock: PITCH_CLOCK }); }
  seatOf(conn) { return this.seats.findIndex((s) => s?.conn === conn); }

  join(conn, profile, token) {
    const i = this.seats[0] ? (this.seats[1] ? -1 : 1) : 0;
    if (i < 0) return -1;
    this.seats[i] = { conn, token, profile: cleanProfile(profile, this.career?.points), host: !this.seats.some((s) => s), ready: false, bot: !!conn.isBot };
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
    if (this.phase !== 'lobby') { this.send(i, { type: 'start', you: i, resumed: true, ...this.view() }); this.send(1 - i, { type: 'peer', online: true }); this.tellGone(i); }
    if (this.phase === 'await') this.send(i, { type: 'await', state: this.state(), clock: PITCH_CLOCK }); if (this.phase === 'await' && this.g.steal && i !== this.g.pitcher) this.send(i, { type: 'steal', on: true });
    if (this.phase === 'charge') this.send(i, { type: 'charge', seat: 1 - this.g.pitcher, ms: Math.max(0, this.offerEnd - performance.now()) });
    if (this.phase === 'brawl') { this.send(i, { type: 'brawl', intro: 0, hp: this.fight?.hp }); if (this.fight) this.send(i, { type: 'fight', act: 'bell', ms: Math.max(0, this.fight.end - this.fight.now()) }); }
    if (this.phase === 'over') this.send(i, { ...this.ended, ms: Math.max(0, this.nextAt - performance.now()) });
    // A pitch may have been waiting on the player who dropped.
    if (this.phase === 'paused') { this.phase = 'await'; this.nextPitch(); }
    return i;
  }
  leave(conn, forGood) {
    const i = this.seatOf(conn); if (i < 0) return;
    const s = this.seats[i], other = this.seats[1 - i];
    const quit = () => {
      const i = this.seats.indexOf(s); if (i < 0) return; // seats may have swapped since they left
      this.seats[i] = null;
      const o = this.seats[1 - i];
      if (!o || o.bot || !o.conn) return this.close();
      if (this.phase !== 'lobby' && this.phase !== 'over') this.finish(1 - i, 'forfeit');
      else if (this.phase === 'over' && !this.set.done) this.wrap(1 - i, 'forfeit', true);
      else if (this.phase === 'over') this.send(1 - i, { type: 'peer', online: false, left: true });
      o.host = true; if (i === 0) { this.seats = [o, null]; this.swapped = true; }
      if (this.phase === 'lobby') this.lobby();
    };
    if (forGood) return quit();
    // Closing the page is often an accident, so the seat is held for a while, even in an empty lobby.
    s.conn = null; const away = other?.bot ? SOLO_REJOIN_MS : this.away; if (s.gone) this.cancel(s.gone);
    s.quit = quit; s.goneAt = performance.now(); s.away = away; s.gone = this.after(away * this.speed, quit); this.tellGone(1 - i);
    if (this.phase === 'lobby') this.lobby();
  }
  tellGone(i) { // tell seat i that the other player is away, how long the seat is held, and when they may take the win instead
    const o = this.seats[1 - i]; if (!o?.gone) return; const t = performance.now() - o.goneAt; this.send(i, { type: 'peer', online: false, wait: Math.max(0, o.away - t), claim: Math.max(0, this.claim - t) });
  }
  close() { this.clearTimers(); this.closed = true; for (const s of this.seats) s?.conn?.closeBot?.(); this.onEmpty(this); }

  lobby() {
    if (this.phase !== 'lobby' || this.cup || this.career) return;
    this.seats.forEach((_, i) => this.send(i, { type: 'lobby', code: this.code, you: i, host: this.seats.findIndex((s) => s?.host), solo: this.solo, settings: this.settings, players: this.seats.map((s) => s && { profile: s.profile, ready: s.ready, online: !!s.conn }) }));
  }

  // ---- messages ----
  handle(conn, m) {
    const i = this.seatOf(conn); if (i < 0) return;
    const s = this.seats[i], g = this.g;
    switch (m.type) {
      case 'profile': if (this.phase === 'lobby') { s.profile = cleanProfile(m.profile); this.lobby(); } break;
      case 'settings':
        if (this.phase !== 'lobby' || !s.host) break;
        applySettings(this.settings, m); if (m.swap === true) this.seats.reverse(); // home and away change places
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
      case 'power': // choose another power-up during a game, until it is armed
        if (g && !g.over && !g.armed[i]) { s.profile.power = cleanPower(m.power); this.all({ type: 'power', seat: i, power: s.profile.power }); }
        break;
      case 'sub': this.bringIn(i, m.arm); break;
      case 'steal': // the hitter sends a runner on the next pitch. Only the hitter is told
        if (this.phase === 'await' && i === 1 - g.pitcher) { g.steal = m.on ? stealer(g.bases) : 0; this.send(i, { type: 'steal', on: !!g.steal }); } break;
      case 'pickoff': if (this.phase === 'await' && i === g.pitcher) this.pickoff(); break;
      case 'claim': { const o = this.seats[1 - i]; if (o?.gone && g && !g.over && performance.now() - o.goneAt >= this.claim) { this.cancel(o.gone); o.gone = null; o.quit(); } break; }
      case 'pitch': if (this.phase === 'await' && i === g.pitcher) this.throwPitch(m); break;
      case 'swing': if (this.phase === 'flight' && i === 1 - g.pitcher && m.id === g.pitchId) this.settle({ t: num(m.t, -2, 9, 9), x: num(m.x, -2, 2, 0), y: num(m.y, -1, 3, 0.8), power: !!m.power }); break;
      case 'take': if (this.phase === 'flight' && i === 1 - g.pitcher && m.id === g.pitchId) this.settle(null); break;
      case 'charge': if (this.phase === 'charge' && i === 1 - g.pitcher) this.answer(!!m.go); break;
      case 'punch': if (this.phase === 'brawl' && this.fight) this.fight.act(i, m.act); break;
      case 'emote': // the pitcher shows off after a strikeout, once
        if (this.phase === 'result' && g.gloat && i === g.pitcher) { const f = g.gloat; g.gloat = null; this.cancel(this.nextT); this.nextT = this.after(EMOTE_MS, f); g.skip = f; this.all({ type: 'emote', seat: i, id: this.men()[i].look.emote }); } break;
      case 'skip': if (this.phase === 'result' && g.skip && i === 1 - g.pitcher) { const f = g.skip; g.skip = null; this.cancel(this.nextT); f(); } break;
      case 'rematch':
        if (this.phase !== 'over' || this.career) break;
        s.again = true; this.all({ type: 'rematch', seat: i });
        if (this.seats.every((p) => p && (p.again || p.bot))) { if (!this.set.done) { this.nextGame(); break; } this.phase = 'lobby'; this.g = null; this.seats.forEach((p) => { p.again = false; p.ready = p.bot; }); if (!this.solo || this.seats[0] !== this.firstHome) this.seats.reverse(); this.lobby(); }
        break;
    }
  }

  // ---- match flow ----
  start(fresh = true) {
    if (fresh) this.firstHome = this.seats[0]; // in practice you go back to the side you picked
    if (fresh) this.set = { best: this.cup ? 1 : this.settings.series, wins: [0, 0], lines: [[], []], done: false };
    this.phase = 'intro'; // nobody can pitch until the introductions are done
    const line = () => ({ runs: 0, hits: 0, hr: 0, k: 0, bb: 0, pitches: 0, topMph: 0, topEv: 0, far: 0, ko: 0, pp: 0, aces: 0 });
    this.g = { inning: 1, top: true, pitcher: 0, balls: 0, strikes: 0, outs: 0, bases: [false, false, false], score: [0, 0], frames: [[], []], energy: [30, 30], armed: [false, false], stamina: [100, 100], pitchId: 0, stats: [line(), line()], mad: [false, false], dazed: [0, 0], last: null, streak: 0, hot: [0, 0], fans: 0, over: false, up: [0, 0], due: false, on: [null, null, null], arm: [0, 0], steal: 0, go: 0, throws: 0, fresh: [0, 1].map(() => Array(BULLPEN).fill(100)), used: [0, 1].map(() => Array(BULLPEN).fill(false)) };
    this.g.frames[1][0] = 0;
    this.all0({ type: 'start', resumed: false }); this.tellGone(0); this.tellGone(1);
    this.after(4200, () => this.nextPitch());
  }
  all0(m) { this.seats.forEach((_, i) => this.send(i, { ...m, you: i, ...this.view() })); }
  nextGame() { // the next game of a series, with home and away swapped
    if (this.phase !== 'over' || this.set.done) return; this.cancel(this.nextT); this.seats.reverse(); this.set.wins.reverse(); this.set.lines.reverse(); this.seats.forEach((s) => { if (s) s.again = false; }); this.start(false);
  }
  series() { const { best, wins, lines, done } = this.set; return best > 1 ? structuredClone({ best, wins, lines, done }) : null; }
  view() { return { career: this.career?.id, series: this.series(), players: this.seats.map((s) => s?.profile), settings: this.settings, state: this.state() }; }
  state() {
    const { inning, top, pitcher, balls, strikes, outs, bases, score, frames, energy, armed, stamina, stats, pitchId, mad, dazed, last, streak, hot, up, on, arm, fresh, used, throws } = this.g;
    return structuredClone({ inning, top, pitcher, balls, strikes, outs, bases, score, frames, energy, armed, stamina, stats, pitchId, mad, dazed, last, streak, hot, up, on, arm, used, throws, fresh: fresh.map((f, i) => f.map((v, k) => (k === arm[i] ? stamina[i] : v))) });
  }
  men() { return facing(this.seats.map((s) => s.profile), this.g); } // the pitcher and the batter right now, by seat
  stepUp() { const g = this.g; if (g.due) { g.due = false; const b = 1 - g.pitcher; g.up[b] = (g.up[b] + 1) % LINEUP; } }
  bringIn(i, k) { // a pitching change, before the pitch. Whoever leaves the mound is done for the game
    const g = this.g; if (this.phase !== 'await' || i !== g.pitcher || !Number.isInteger(k) || k < 0 || k >= BULLPEN || k === g.arm[i] || g.used[i][k]) return;
    const old = g.arm[i]; g.used[i][old] = true; g.fresh[i][old] = g.stamina[i]; g.arm[i] = k; g.stamina[i] = g.fresh[i][k]; g.hot[i] = g.dazed[i] = g.streak = g.steal = 0; g.last = null; this.cancel(this.clock);
    this.all({ type: 'sub', seat: i, state: this.state(), clock: PITCH_CLOCK }); this.windClock();
  }
  nextPitch() {
    const g = this.g; if (!g || g.over) return; this.stepUp(); g.steal = 0;
    if (this.seats.some((s) => !s || (!s.conn && !s.bot))) { this.phase = 'paused'; return; }
    this.phase = 'await'; for (const w of this.watchers) w.live = true;
    this.all({ type: 'await', state: this.state(), clock: PITCH_CLOCK });
    this.windClock();
  }
  windClock() {
    this.clock = this.after(PITCH_CLOCK, () => this.phase === 'await' && this.throwPitch({ pitch: 'four', x: 0, y: 0.85, charge: 0.7 }));
  }
  throwPitch(m) {
    const g = this.g, p = this.seats[g.pitcher], h = this.seats[1 - g.pitcher], bat = 1 - g.pitcher, men = this.men(), pp = men[g.pitcher], hh = men[bat];
    const type = pp.pitcher.pitches.includes(m.pitch) ? m.pitch : pp.pitcher.pitches[0];
    this.cancel(this.clock);
    const T = TEMPOS[this.settings.tempo], inSide = hh.look.bats === 'L' ? 1 : -1, stats = statsFor(PITCHER_TYPES, pp.pitcher, pp.look.build);
    g.sigP = g.armed[g.pitcher] ? powerKey(p.profile, pp, 'pitcher') : null;
    g.sigH = g.armed[bat] ? powerKey(h.profile, hh, 'hitter') : null;
    for (const i of [0, 1]) if (g.armed[i]) { g.armed[i] = false; g.energy[i] = 0; }
    const x = num(m.x, -1, 1, 0), y = num(m.y, 0.15, 1.7, 0.85), charge = num(m.charge, 0.1, 1, 0.5);
    const ctx = { ...situation(g, men, this.settings.innings), type, aimX: x, aimY: y, aimIn: x * inSide };
    g.pm = pitcherMods(PITCHER_TYPES[pp.pitcher.type], pp.pitcher.perk, ctx); g.ctx = ctx;
    const fm = focusMods(pp.pitcher.focus[type]); g.pm.mph += fm.mph; g.pm.spread *= fm.spread; g.pm.brk *= fm.brk;
    const park = parkFor(this.settings); g.pm.mph += park.mph; g.pm.spread *= park.spread;
    g.streak = g.last === type ? g.streak + 1 : 1; g.offspeed = g.last && Math.abs(PITCHES[g.last].mph - PITCHES[type].mph) >= 9; g.last = type;
    if (g.sigP === 'workhorse') g.stamina[g.pitcher] = Math.min(100, g.stamina[g.pitcher] + 20);
    if (g.dazed[g.pitcher] > 0) { g.dazed[g.pitcher]--; g.pm.spread *= 1.35; }
    g.live = buildPitch({ type, x, y, charge, acc: num(m.acc, -1, 1, 0), slot: pp.pitcher.slot, mods: g.pm, stats, stamina: g.stamina[g.pitcher], hand: pp.look.throws, map: park, tempo: T.mult, ease: T, sig: g.sigP, slow: g.sigH === 'sharpshooter' }, this.rng);
    g.stamina[g.pitcher] = Math.max(0, g.stamina[g.pitcher] - PITCHES[type].cost * TIRE * (2.6 - stats.stamina * 0.17) * g.pm.cost * (charge > 0.93 ? 1.6 : 1));
    // perfect deliveries build energy, faster the longer you keep it up
    if (g.live.perfect) { g.hot[g.pitcher]++; g.stats[g.pitcher].aces++; this.gain(g.pitcher, 4 + Math.min(4, g.hot[g.pitcher])); } else g.hot[g.pitcher] = 0;
    g.stats[g.pitcher].pitches++; g.stats[g.pitcher].topMph = Math.max(g.stats[g.pitcher].topMph, g.live.mph);
    g.pitchId++; this.phase = 'flight'; g.go = g.steal; g.steal = 0;
    const eye = statsFor(HITTER_TYPES, hh.hitter, hh.look.build).eye;
    const msg = { type: 'pitch', id: g.pitchId, pitch: g.live, sigP: g.sigP, sigH: g.sigH, energy: g.energy, stamina: g.stamina, hot: g.hot[g.pitcher], read: Math.max(0.12, 0.82 - eye * 0.065), foresight: g.sigH === 'oracle', go: g.go };
    const lag = Math.min(0.3, ((p.conn?.rtt || 0) + (h.conn?.rtt || 0)) / 2000);
    // The pitcher's view starts a touch later so the hitter's swing arrives in time to look live.
    this.send(bat, { ...msg, hold: 0 }); this.send(g.pitcher, { ...msg, hold: lag }); this.show({ ...msg, hold: lag + 0.1, foresight: false });
    this.flight = this.after((WINDUP + g.live.T + 1.2) * 1000, () => this.phase === 'flight' && this.settle(null));
  }
  gain(i, n) { this.g.energy[i] = Math.min(100, this.g.energy[i] + n); }

  settle(swing) {
    const g = this.g, bat = 1 - g.pitcher, P = g.pitcher, pitch = g.live, map = parkFor(this.settings);
    if (swing && swing.t > pitch.T + 0.12) swing = null;
    this.cancel(this.flight); this.phase = 'result';
    const hp = this.men()[bat], stats = statsFor(HITTER_TYPES, hp.hitter, hp.look.build), base = TEMPOS[this.settings.tempo], inSide = hp.look.bats === 'L' ? 1 : -1;
    const ctx = { ...g.ctx, inside: pitch.target[0] * inSide, y: pitch.target[1], mph: pitch.mph }, hm = hitterMods(HITTER_TYPES[hp.hitter.type], hp.hitter.perk, ctx, { sig: g.sigH }), form = styleMods(hp.hitter, [ctx.inside, ctx.y]);
    // seeing the same pitch again and again makes it easier to time; a big change of speed makes it harder
    const read = (1 + 0.05 * Math.min(4, Math.max(0, g.streak - 2))) * (g.offspeed ? 0.95 : 1), daze = g.dazed[bat] > 0 ? 0.88 : 1; if (g.dazed[bat] > 0) g.dazed[bat]--;
    const paint = isPainted(pitch.target); // a pitch on the black is hard to square up
    const ease = { ...base, window: (pitch.perfect ? 0.86 : 1) * base.window * hm.window * form.window * g.pm.window * read * daze * (g.sigP === 'closer' ? 0.84 : 1), reach: (paint ? 0.87 : 1) * (pitch.perfect ? 0.95 : 1) * base.reach * map.reach * hm.reach * form.reach * g.pm.reach * (g.sigP === 'intimidator' ? 0.88 : 1) * (g.sigH === 'slicer' ? 1.18 : 1) }; stats.speed = Math.min(12, stats.speed + hm.speed + form.speed);
    const out = { type: 'result', id: g.pitchId, swing, target: pitch.target, notes: { hit: hm.on, bad: hm.off, pitch: g.pm.on }, speed: stats.speed, paint, perfect: pitch.perfect };
    let ms = 1500; const strike = isStrike(pitch.target, pitch.laser ? 0.03 : 0);
    const endBatter = () => { g.balls = 0; g.strikes = 0; g.last = null; g.streak = g.throws = 0; g.due = true; };
    const go = g.go; g.go = 0;
    const strikeOut = () => { g.outs++; g.stats[P].k++; g.fans++; this.gain(P, 26); g.stamina[P] = Math.min(100, g.stamina[P] + 4); out.k = true; if (g.fans === 3 && g.outs === 3) { out.side = true; this.gain(P, 20); } ms = 2900; endBatter(); };

    if (!swing) {
      if (ctx.inside > 0.74 && pitch.target[1] < 1.9) { out.kind = 'hbp'; g.mad[bat] = true; this.gain(bat, 25); g.stamina[P] = Math.max(0, g.stamina[P] - 6); }
      else if (strike) { out.kind = 'strike'; this.gain(P, paint ? 15 : 9); if (++g.strikes >= 3) strikeOut(); }
      else { out.kind = 'ball'; this.gain(bat, 9); if (++g.balls >= 4) out.kind = 'walk'; }
      if (out.kind === 'hbp' || out.kind === 'walk') {
        const w = walk(g.bases); g.bases = w.bases; g.on = shift(g.on, w.moves, g.up[bat], true); out.moves = w.moves; this.score(bat, w.runs); g.stats[bat].bb++; out.runs = w.runs; ms = 2600; endBatter();
      }
    } else {
      const hit = resolveSwing({ pitch, ...swing, stats, bats: hp.look.bats, sig: g.sigH, ease, ev: hm.ev * form.ev * map.ev * (paint ? 0.93 : 1), loft: form.loft + g.pm.loft - (g.sigP === 'groundskeeper' ? 13 : 0) }, this.rng);
      out.timing = hit.timing; out.dt = hit.dt; out.read = { tn: hit.tn, at: hit.at, touch: hit.touch, pp: hit.pp, la: hit.contact ? Math.round(hit.la) : null, ev: hit.contact ? Math.round(hit.ev * 2.237) : null }; if (hit.pp) { g.stats[bat].pp++; this.gain(bat, 10); }
      if (!hit.contact) { out.kind = 'miss'; this.gain(P, 11); if (++g.strikes >= 3) strikeOut(); }
      else {
        out.hit = { ev: hit.ev, la: hit.la, phi: hit.phi };
        const sim = simulateHit(hit, map), play = hit.foul ? null : resolvePlay(sim, map, stats.speed, g.sigH === 'comet', g.bases, g.outs, this.rng, this.legs(bat), go);
        if (hit.foul || play.foul) { // pulled or pushed foul, or carried foul by the wind
          out.kind = 'foul'; this.gain(bat, 6); if (g.strikes < 2) g.strikes++; ms = 2300; }
        else {
          const end = play.at, far = Math.hypot(end[0], end[2]);
          out.kind = 'play'; out.play = play; out.ft = Math.round(far * 3.281); out.evMph = Math.round(hit.ev * 2.237);
          const adv = advance(play, g.bases, g.outs, stats.speed, go);
          out.moves = adv.moves; out.runs = adv.runs; g.bases = adv.bases; g.on = shift(g.on, adv.moves, g.up[bat]); g.outs = adv.outs;
          this.score(bat, adv.runs);
          const L = g.stats[bat]; L.topEv = Math.max(L.topEv, out.evMph);
          if (play.error) this.gain(bat, 8); // reaching on an error is not a hit
          else if (play.bases) { L.hits++; this.gain(bat, 14 + play.bases * 5); if (play.result === 'HR') { L.hr++; L.far = Math.max(L.far, out.ft); } }
          else this.gain(P, play.result === 'DP' ? 28 : 14);
          ms = (Math.max(play.time, Math.min(play.arrive || 0, play.time + 2.4), play.relay?.arrive || 0, ...Object.values(play.tags || {}).map((s) => play.time + s)) + (play.result === 'HR' ? 8.2 : 1.9)) * 1000; // homers get a trot home and a dance
          endBatter();
        }
      }
    }
    if (go && g.outs < 3 && ['ball', 'strike', 'miss'].includes(out.kind)) { // the catcher throws to the base
      const safe = this.rng() < stealOdds(this.legs(bat)[go - 1], pitch, go); this.moveRunner(go, safe); this.gain(safe ? bat : P, safe ? 8 : 12); out.steal = { from: go, safe }; ms = Math.max(ms, 3600);
    }
    const next = this.afterPlay();
    if (next === 'switch' && g.outs < 3) out.capped = true;
    out.state = this.state(); out.ms = ms; out.next = next;
    const fight = out.kind === 'hbp' && next === 'pitch' && this.settings.brawls; if (fight) { out.offer = true; ms = 1300; }
    this.all(out); if (out.runs) this.cup?.score();
    const done = () => { g.skip = g.gloat = null; if (fight) return this.offer(); this.carryOn(next); };
    this.nextT = this.after(ms, done); g.skip = out.play?.result === 'HR' ? done : null; g.gloat = out.k ? done : null;
  }
  carryOn(next) {
    if (next === 'over') { const [a, b] = this.g.score; return this.finish(a > b ? 0 : a < b ? 1 : -1, 'final'); }
    if (next === 'switch') return this.changeSides(); this.nextPitch();
  }
  moveRunner(from, safe) { // one runner goes up a base, or is out
    const g = this.g; g.bases = [...g.bases]; g.on = [...g.on]; if (safe) { g.bases[from] = true; g.on[from] = g.on[from - 1]; } else g.outs++; g.bases[from - 1] = false; g.on[from - 1] = null;
  }
  // The pitcher throws to a base before the pitch. It nearly always catches a runner who was about to steal, and almost never one who was not.
  pickoff() {
    const g = this.g, P = g.pitcher, from = stealer(g.bases); if (!from || g.throws >= PICKOFFS) return;
    this.cancel(this.clock); this.phase = 'result'; g.throws++; const out = this.rng() < pickOdds(this.legs(1 - P)[from - 1], g.steal === from), wild = !out && this.rng() < ERROR_CHANCE; g.steal = 0;
    if (out || wild) this.moveRunner(from, wild); if (out) this.gain(P, 12); g.stamina[P] = Math.max(0, g.stamina[P] - 1.5);
    const next = this.afterPlay(); this.all({ type: 'pickoff', from, out, wild, state: this.state(), next }); this.nextT = this.after(out || wild ? 3200 : 2400, () => this.carryOn(next));
  }

  // ---- hit by a pitch: take your base, or settle it on the mound ----
  offer() {
    this.phase = 'charge'; this.offerEnd = performance.now() + CHARGE_MS; this.all({ type: 'charge', seat: 1 - this.g.pitcher, ms: CHARGE_MS });
    this.offerT = this.after(CHARGE_MS + 400, () => this.answer(false));
  }
  answer(go) {
    if (this.phase !== 'charge') return; this.cancel(this.offerT); this.all({ type: 'charged', go });
    if (!go) { this.phase = 'result'; return void this.after(1900, () => this.nextPitch()); }
    this.phase = 'brawl'; this.all({ type: 'brawl', intro: BRAWL_INTRO });
    this.after(BRAWL_INTRO, () => {
      if (this.phase !== 'brawl') return; const P = this.g.pitcher, tough = this.men().map((s, i) => BUILDS[s.look.build].brawl * ((i === P ? PITCHER_TYPES[s.pitcher.type] : HITTER_TYPES[s.hitter.type]).brawl || 1));
      this.fight = new Brawl({ after: (ms, f) => this.after(ms, f), now: () => performance.now() * this.speed, say: (m) => this.all({ type: 'fight', ...m }), power: tough, done: (w, hp) => this.fought(w, hp) });
      this.all({ type: 'fight', act: 'bell', ms: 20000 });
    });
  }
  fought(winner, hp) {
    const g = this.g; this.fight = null; if (!g || g.over) return; this.phase = 'result';
    if (winner >= 0) { this.gain(winner, 40); g.stats[winner].ko++; const l = 1 - winner; g.dazed[l] = DAZED; if (l === g.pitcher) g.stamina[l] = Math.max(0, g.stamina[l] - 15); }
    this.all({ type: 'fought', winner, hp, state: this.state() }); this.after(5200, () => this.nextPitch());
  }
  legs(i) { const bats = roster(this.seats[i].profile).bats; return this.g.on.map((n) => { const p = bats[n]; return p ? statsFor(HITTER_TYPES, p.hitter, p.look.build).speed : 5; }); } // how fast the runner on each base is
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
    const g = this.g; g.fans = 0; this.stepUp();
    if (!g.top) g.inning++;
    g.top = !g.top; g.pitcher = 1 - g.pitcher; g.throws = g.steal = g.outs = g.balls = g.strikes = 0; g.last = null; g.streak = 0; g.dazed = [0, 0];
    g.stamina = g.stamina.map((s, i) => (i === g.pitcher ? Math.min(100, s + REST) : s));
    g.armed = [false, false];
    const extra = g.inning > this.settings.innings; g.bases = [false, extra, false]; g.on = [null, extra ? (g.up[1 - g.pitcher] + LINEUP - 1) % LINEUP : null, null]; // the last batter of the order so far starts on second
    g.frames[1 - g.pitcher][g.inning - 1] = 0;
    this.phase = 'switch';
    this.all({ type: 'switch', state: this.state(), extra }); this.cup?.score();
    this.after(3600, () => this.nextPitch());
  }
  finish(winner, why) {
    const g = this.g; if (!g || g.over) return;
    if (winner < 0 && (this.cup || this.career || this.set.best > 1)) { // a tournament or a series needs a winner: most hits, then most strikeouts, then a coin toss
      const [a, b] = g.stats, d = a.hits - b.hits || a.k - b.k; why = a.hits !== b.hits ? 'hits' : d ? 'strikeouts' : 'coin'; winner = d ? (d > 0 ? 0 : 1) : this.rng() < 0.5 ? 0 : 1;
    }
    g.over = true; this.fight = null; for (const w of this.watchers) w.live = true; this.clearTimersExceptGone(); this.phase = 'over';
    this.wrap(winner, why); this.cup?.over(winner, why);
  }
  wrap(winner, why, left = false) { // the end of a game, and of the series once somebody has won enough of them
    const S = this.set, g = this.g; this.cancel(this.nextT); if (why !== 'forfeit') { if (winner >= 0) S.wins[winner]++; S.lines.forEach((l, i) => l.push(g.score[i])); }
    S.done = why === 'forfeit' || S.best === 1 || S.wins[winner] > S.best / 2; const ms = S.done ? 0 : NEXT_GAME_MS / this.speed; this.nextAt = performance.now() + ms;
    this.all((this.ended = { type: 'over', career: this.career?.id, winner, why, left, state: this.state(), series: this.series(), ms })); if (!S.done) this.nextT = this.after(NEXT_GAME_MS, () => this.nextGame());
  }
  clearTimersExceptGone() { const keep = this.seats.map((s) => s?.gone); for (const t of [...this.timers]) if (!keep.includes(t)) this.cancel(t); }
}
