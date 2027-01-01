// Ball flight, contact and fielding. Shared so the browser draws exactly what the server ruled.
// Axes: home plate is the origin, +y up, -z toward centre field, +x toward first base side.
import { PITCHES, SLOTS } from './data.js';

export const MOUND_Z = -18.4, RELEASE_Z = -17, WINDUP = 1.15, SWING_LEAD = 0.09;
export const ZONE = { x: 0.3, y0: 0.5, y1: 1.2 };
export const BASE = 27.4;
const S = BASE / Math.SQRT2;
export const BASES = [[0, 0], [S, -S], [0, -2 * S], [-S, -S]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// ---------- pitching ----------
export const sweetSpot = (stats, ease = {}) => (ease.sweet ?? 0) + stats.control * 0.01; // release timing this close to centre is perfect
export function breakOf(type, stats, map, ease, slot, hand, mods = {}) { // [x, y] metres of movement
  const P = PITCHES[type], A = SLOTS[slot], mv = (0.72 + stats.movement * 0.056) * map.brk * (ease.brk ?? 1) * (mods.brk ?? 1);
  return [P.arm * A.arm * (hand === 'L' ? 1 : -1) * mv, (P.rise * A.rise + A.lift) * mv];
}
// charge: 0-1 effort (0.85 is ideal, above 0.93 is overthrowing). acc: release timing, -1 early (high) to 1 late (low), 0 perfect.
export function buildPitch({ type, x, y, charge, acc = 0, stats, stamina, hand, map, tempo, ease = {}, sig, slow, slot = 'three', mods = {} }, rng) {
  const P = PITCHES[type], h = hand === 'L' ? 1 : -1; // arm side sign on x
  const tired = 1 - stamina / 100;
  const A = SLOTS[slot], miss = Math.abs(charge - 0.85), off = Math.sign(acc) * Math.max(0, Math.abs(acc) - sweetSpot(stats, ease));
  let mph = P.mph + (stats.velocity - 5) * 1.3 + (charge - 0.85) * 12 - tired * 5 + gauss(rng) * 0.5 + (mods.mph || 0);
  let spread = (0.032 + miss * 0.24) * (mods.spread ?? 1) * (1.55 - stats.control * 0.1) * (1 + P.wild * 0.7) * (1 + tired * 0.8) * (ease.spread ?? 1);
  let mv = (0.72 + stats.movement * 0.056) * map.brk * (ease.brk ?? 1) * (mods.brk ?? 1), slip = Math.abs(off) * 0.34 * (1.5 - stats.control * 0.08) * (1 + P.wild * 0.5) * (ease.spread ?? 1) * (mods.spread ?? 1);
  const perfect = off === 0 && miss <= 0.05; // both halves of the delivery on the mark: harder, sharper and right where you aimed
  if (perfect) { mph += 1.2; spread *= 0.4; mv *= 1.07; }
  if (sig === 'flamethrower') mph += 5;
  if (sig === 'surgeon') { spread *= 0.3; slip *= 0.4; }
  if (sig === 'workhorse') { spread *= 0.6; slip *= 0.6; }
  if (sig === 'illusionist') mv *= 1.05;
  // letting go early sails it high to the arm side, late buries it low to the glove side
  const dir = Math.sign(off), tx = clamp(x - dir * h * slip * 0.6 + gauss(rng) * spread, -1.05, 1.05), ty = clamp(y - dir * slip + gauss(rng) * spread, 0.08, 2.1);
  const pitch = {
    type, mph: Math.round(mph * 10) / 10,
    T: (-RELEASE_Z / (mph * 0.44704)) * tempo * (slow ? 1.15 : 1),
    rel: [h * A.rel[0], A.rel[1], RELEASE_Z], target: [tx, ty],
    perfect, brk: [P.arm * A.arm * h * mv, (P.rise * A.rise + A.lift - (sig === 'groundskeeper' ? 0.24 : 0)) * mv],
    wob: P.wobble ? [P.wobble * mv, rng() * 6.28, 1.4 + rng() * 0.9] : null,
    worm: sig === 'bender' ? (rng() < 0.5 ? -0.34 : 0.34) : 0,
    arc: P.arc, ghost: sig === 'illusionist', fire: sig === 'flamethrower', laser: sig === 'surgeon',
  };
  return pitch;
}

export function pitchPos(p, t, out = [0, 0, 0]) {
  const s = t / p.T, k = Math.min(s, 1), late = Math.pow(k, 2.3);
  // straight line toward (target - break), then the break arrives late
  let x = p.rel[0] + (p.target[0] - p.brk[0] - p.rel[0]) * s + p.brk[0] * late;
  let y = p.rel[1] + (p.target[1] - p.brk[1] - p.rel[1]) * s + p.brk[1] * late + (p.arc || 1.1) * k * (1 - k) * p.T;
  if (p.wob) {
    const env = Math.sin(Math.PI * k) * p.wob[0];
    x += env * Math.sin(k * 6.28 * p.wob[2] + p.wob[1]); y += env * 0.6 * Math.cos(k * 6.28 * p.wob[2] * 0.8 + p.wob[1]);
  }
  if (p.worm) x += p.worm * Math.sin(Math.PI * Math.pow(k, 1.6)) * (k < 1 ? 1 : 0);
  out[0] = x; out[1] = Math.max(0.05, y); out[2] = p.rel[2] * (1 - s);
  return out;
}
export const isStrike = ([x, y], grow = 0) => Math.abs(x) <= ZONE.x + 0.035 + grow && y >= ZONE.y0 - 0.035 - grow && y <= ZONE.y1 + 0.035 + grow;

// a strike on the very edge of the zone
export const isPainted = (at) => isStrike(at) && !(Math.abs(at[0]) < ZONE.x - 0.03 && at[1] > ZONE.y0 + 0.03 && at[1] < ZONE.y1 - 0.03);

// ---------- hitting ----------
export const swingWindow = (s, power, ease = {}) => (0.078 + 0.0052 * s.contact) * (power ? 0.8 : 1) * (ease.window ?? 1);
export const swingRadius = (s, power, ease = {}) => (0.15 + 0.009 * s.contact) * (power ? 0.8 : 1) * (ease.reach ?? 1);

export function resolveSwing({ pitch, t, x, y, power, stats, bats, sig, ease = {}, ev: boost = 1, loft = 0 }, rng) {
  const dt = t - (pitch.T - SWING_LEAD), win = swingWindow(stats, power, ease), r = swingRadius(stats, power, ease);
  const dx = x - pitch.target[0], dy = y - pitch.target[1], e = Math.hypot(dx / (r * 1.45), dy / r), tn = dt / win;
  // tn: timing, -1 to 1 across the window. at: where the ball crossed inside your ring, 1 being its edge.
  const lim = (v) => Math.round(clamp(v, -1.6, 1.6) * 100) / 100, pt = Math.abs(tn) < 0.25, pc = e < 0.3, pp = pt && pc;
  const info = { tn: lim(tn), at: [lim(-dx / (r * 1.45)), lim(-dy / r)], pp, touch: pc ? 'Perfect' : e < 0.55 ? 'Good' : e < 0.8 ? 'Okay' : e <= 1 ? 'Weak' : 'Missed', dt: Math.round(dt * 1000), timing: Math.abs(tn) < 0.25 ? 'Perfect' : tn < 0 ? (tn < -0.65 ? 'Very early' : 'Early') : tn > 0.65 ? 'Very late' : 'Late' };
  if (Math.abs(tn) > 1 || e > 1) return { ...info, contact: false };
  const q = (1 - 0.6 * tn * tn) * (1 - 0.62 * e * e);
  const side = bats === 'L' ? -1 : 1;
  let ev = 19 + 21.5 * q ** (ease.hard ?? 1.5) + stats.power * 0.6 * q ** 3 + (pp ? 3 : 0) + (pitch.mph - 88) * 0.06 + gauss(rng) * 1.3;
  if (power) ev *= 1.09;
  ev *= boost; if (sig === 'enforcer') ev *= 1.08;
  if (sig === 'titan') ev *= 1.07;
  let la = pp ? 22 + loft * 0.5 + gauss(rng) * 5 : 11 + loft + (-dy / r) * 40 + gauss(rng) * 5;
  const phi = tn * 52 * side + gauss(rng) * 5;
  const foul = Math.abs(phi) > 45 || (e > 0.86 && rng() < 0.65);
  if (foul && Math.abs(phi) <= 45) la = 50 + rng() * 30;
  return { ...info, contact: true, foul, q, ev, la: clamp(la, -25, 82), phi: foul && Math.abs(phi) <= 45 ? 180 - phi : phi };
}

export const fenceAt = (map, phi) => map.fence * (0.86 + 0.14 * Math.cos(2 * phi)) * (1 + (map.skew || 0) * Math.sin(phi)); // phi in radians, negative toward left field. skew above 0 shortens left and deepens right

// How far the wall is in any direction. Past the foul lines it curves in toward the backstop. The stands are drawn along this same line.
const LINE = Math.PI / 4, BAG = 27.43;
export function wallDist(map, th) {
  const a = Math.abs(th); if (a <= LINE) return fenceAt(map, th);
  const s = Math.min(1, (a - LINE) / (Math.PI * 0.42)), k = s * s * (3 - 2 * s); return fenceAt(map, LINE * Math.sign(th)) * (1 - k) + 17 * k;
}
// foul: it first came down outside the lines, left the field out there, or was outside them when it stopped or passed first or third.
export function simulateHit(hit, map) {
  const DT = 1 / 60, la = (hit.la * Math.PI) / 180, ph = (hit.phi * Math.PI) / 180;
  let [x, y, z] = [0, 0.95, 0];
  let vx = hit.ev * Math.cos(la) * Math.sin(ph), vy = hit.ev * Math.sin(la), vz = -hit.ev * Math.cos(la) * Math.cos(ph);
  const pts = [[x, y, z]]; let bounceAt = -1, hr = false, over = false, wallAt = -1, foul = null;
  for (let i = 1; i < 60 * 14; i++) {
    const v = Math.hypot(vx, vy, vz), air = y > 0.06 || Math.abs(vy) > 0.1; // still falling counts as in the air, so touching down is always noticed as a bounce
    if (air) {
      const w = bounceAt < 0 ? Math.min(1, y / 6) : 0;
      vx += (-map.drag * v * vx + map.wind[0] * w) * DT; vz += (-map.drag * v * vz + map.wind[1] * w) * DT;
      vy += (-map.g - map.drag * v * vy) * DT;
    } else {
      if (bounceAt < 0) bounceAt = i;
      const k = Math.max(0, 1 - (3.2 * DT) / Math.max(0.01, Math.hypot(vx, vz)));
      vx *= k; vz *= k; vy = 0; y = 0.05;
    }
    x += vx * DT; y += vy * DT; z += vz * DT;
    if (y < 0.05 && vy < 0) {
      y = 0.05; if (bounceAt < 0) bounceAt = i;
      vy = -vy * 0.42; if (vy < 0.9) vy = 0; vx *= 0.8; vz *= 0.8;
    }
    const d = Math.hypot(x, z), a = Math.atan2(x, -z);
    const out = Math.abs(a) > LINE + 0.1 / Math.max(1, d); // the line itself is fair
    if (foul === null && bounceAt >= 0 && (out && bounceAt === i || d >= BAG)) foul = out;
    if (!over && d >= wallDist(map, a)) {
      if (y > map.wall) { over = true; foul ??= out; hr = bounceAt < 0 && !foul; wallAt = i; }
      else {
        const nx = x / d, nz = z / d, vn = vx * nx + vz * nz;
        if (vn > 0) { vx -= 1.4 * vn * nx; vz -= 1.4 * vn * nz; if (wallAt < 0) wallAt = i; }
        const f = wallDist(map, a) - 0.05; x = nx * f; z = nz * f;
      }
    }
    pts.push([x, y, z]);
    if (over && y <= 0.06) break;
    if (!air && Math.hypot(vx, vz) < 0.05) break;
  }
  const e = pts[pts.length - 1]; foul ??= Math.abs(Math.atan2(e[0], -e[2])) > LINE;
  return { pts, DT, bounceAt, hr, over, wallAt, foul };
}

// ---------- fielding ----------
export function fielderSpots(map) {
  const k = map.fence / 116, L = 1 - (map.skew || 0) * 0.45, R = 2 - L;
  return [
    { pos: 'P', x: 0, z: -17.2, v: 2.6, react: 0.6 }, { pos: 'C', x: 0, z: 1.7, v: 3.5, react: 0.8 },
    { pos: '1B', x: 16.5, z: -26, v: 4.2, react: 0.35 }, { pos: '2B', x: 9.5, z: -38.5, v: 4.8, react: 0.35 },
    { pos: 'SS', x: -10, z: -38, v: 5, react: 0.35 }, { pos: '3B', x: -17.5, z: -25.5, v: 4.4, react: 0.32 },
    { pos: 'LF', x: -37 * k * L, z: -73 * k * L, v: 6, react: 0.75 }, { pos: 'CF', x: 0, z: -89 * k, v: 6.5, react: 0.7 }, { pos: 'RF', x: 37 * k * R, z: -73 * k * R, v: 6, react: 0.75 },
  ];
}
export const homeToFirst = (speed) => 4.55 - 0.1 * speed;

const dist2 = (p, b) => Math.hypot(p[0] - b[0], p[2] - b[1]);

export const CATCH_LOW = 0.6; // a ball in the air is only an out if it is caught at knee height or above, so nothing that looks grounded is called a catch
const AIR_REACH = 1.6; // metres a fielder can stretch for a ball in the air
export const legTime = (speed) => 3.75 - 0.09 * speed; // seconds for a runner to get from one base to the next
const PIVOT = 1.68; // seconds from the ball reaching second to it reaching first, on an average turn
export const ERROR_CHANCE = 0.012; // how often a play that should be an out gets dropped
// Stealing. Only the front runner with an open base ahead may go, and only to second or third. Returns the base he is on, or 0.
export const stealer = (bases) => (bases[1] && !bases[2] ? 2 : bases[0] && !bases[1] ? 1 : 0);
export const PICKOFFS = 2; // throws to a base allowed for each batter
// His chance of beating the catcher's throw: fast runners and slow pitches help, third base is a shorter throw.
export const stealOdds = (speed, pitch, from) => clamp(0.52 + (speed - 5) * 0.045 - (pitch.mph - 86) * 0.01 - (from === 2 ? 0.1 : 0) - (pitch.perfect ? 0.05 : 0), 0.1, 0.8);
export const pickOdds = (speed, going) => (going ? clamp(0.85 - (speed - 5) * 0.03, 0.65, 0.95) : 0.03);

export function resolvePlay(sim, map, speed, warp, bases, outs, rng, legs, go = 0) {
  const play = fieldIt(sim, map, speed, warp, bases, outs, rng, legs, go);
  if (!play.by || play.bases || sim.foul || rng() >= ERROR_CHANCE) return play;
  return { result: 'E', how: 'Error', bases: 1, error: true, by: play.by, who: play.who, time: play.time, at: play.at, ground: play.ground, infield: true, arrive: play.time + 2 }; // everyone is safe and moves up one base
}
// Decides what happens to a fair ball. go: the base a stealing runner left from, or 0. bases: [first, second, third] booleans. legs: the speed of the runner on each base.
function fieldIt(sim, map, speed, warp, bases, outs, rng, legs = [5, 5, 5], go = 0) {
  const spots = fielderSpots(map), { pts, DT, bounceAt } = sim;
  if (sim.hr) return { result: 'HR', bases: 4, by: null, time: sim.pts.length * DT, at: pts[pts.length - 1] };
  let who = -1, idx = pts.length - 1;
  const limit = sim.over ? sim.wallAt : pts.length;
  outer: for (let i = 6; i < limit; i++) {
    const t = i * DT, p = pts[i], flew = bounceAt < 0 || i < bounceAt;
    if (p[1] > 2.9 || (flew && p[1] < CATCH_LOW)) continue; // too high, or dropping in front of them: let it bounce, then play it off the ground
    for (let f = 0; f < 9; f++) {
      const s = spots[f], run = Math.max(0, t - s.react) * s.v * map.legs;
      if (Math.hypot(p[0] - s.x, p[2] - s.z) <= (flew ? AIR_REACH : 1.05) + run && !(f < 2 && t < 0.7 && !flew && Math.abs(p[0] - s.x) > 1.6)) { who = f; idx = i; break outer; }
    }
  }
  if (sim.foul && (who < 0 || (bounceAt >= 0 && idx >= bounceAt))) return { result: 'F', foul: true, bases: 0, by: null }; // only a catch in the air counts out there
  if (sim.over && who < 0) return { result: '2B', bases: 2, by: null, time: sim.pts.length * DT, at: pts[pts.length - 1], rule: true };
  if (who < 0) { // nobody reached it before it stopped: closest fielder walks to it
    const p = pts[idx]; let best = 1e9;
    spots.forEach((s, f) => { const a = s.react + Math.hypot(p[0] - s.x, p[2] - s.z) / (s.v * map.legs); if (a < best) { best = a; who = f; } });
    var tField = Math.max(best, idx * DT);
  } else tField = idx * DT;
  const at = pts[idx], caught = bounceAt < 0 || idx < bounceAt, name = spots[who].pos, deep = Math.hypot(at[0], at[2]);
  if (caught) {
    const label = sim.pts.slice(0, idx).some((p) => p[1] > 5) ? (deep < 45 ? 'Pop out' : 'Fly out') : 'Line out';
    const out = { result: 'OUT', how: label, by: name, who, time: tField, at };
    return outs > 1 || !bases.some(Boolean) ? out : who < 6 ? doubledOff(out, bases, rng, go) : tagUp(out, bases, legs, rng, go);
  }
  const h1 = homeToFirst(speed) * (warp ? 0.8 : 1), infield = who < 6;
  const throwT = (b) => tField + (infield ? 0.62 : 0.85) + dist2(at, BASES[b]) / (infield ? 36 : 33) + (dist2(at, BASES[b]) > 60 ? 0.35 : 0);
  if (infield && throwT(1) < h1) {
    const out = { result: 'OUT', how: 'Ground out', by: name, who, time: tField, at, throwTo: 1, arrive: throwT(1), ground: true };
    if (!bases[0] || outs > 1) return out;
    // Runner on first: race the throw against him, then the second throw against the hitter. With the bases full the pitcher goes home first.
    const turn = PIVOT + (rng() + rng() - 1) * 0.55, late = (b) => throwT(b % 4) - (legTime(legs[b - 2]) - 0.45 - (go === b - 1 ? 1.4 : 0)), full = bases[1] && bases[2]; // he starts with a lead
    const two = (b) => late(b) < 0 && throwT(b % 4) + turn < h1, to = full && who === 0 && two(4) ? 4 : two(2) ? 2 : 0;
    const cover = to === 4 ? 1 : who === 2 || who === 3 ? 4 : 3, first = who === 2 ? 3 : 2;
    if (to) return { ...out, result: 'DP', how: 'Double play', throwTo: to, arrive: throwT(to % 4), outAt: to, cover, relay: { to: 1, arrive: throwT(to % 4) + turn, cover: first }, chain: [name, spots[cover].pos, spots[first].pos] };
    if (late(2) < -0.1) return { ...out, how: 'Force out', throwTo: 2, arrive: throwT(2), outAt: 2, cover, chain: [name, spots[cover].pos] };
    return out;
  }
  let n = 1;
  if (!infield || deep > 48) {
    if (h1 * 1.86 < throwT(2) - 0.05) n = 2;
    if (n === 2 && h1 * 2.75 < throwT(3) + 0.05) n = 3;
  }
  return { result: n + 'B', bases: n, by: name, who, time: tField, at, throwTo: Math.min(n + 1, 3), arrive: throwT(Math.min(n + 1, 3)), infield, deep };
}

// A line drive caught in the infield: a runner who had started for the next base may not get back in time.
function doubledOff(out, bases, rng, go) {
  if (out.how !== 'Line out') return out;
  let best = null; for (const b of [1, 2, 3]) if (bases[b - 1] && (!go || b === go)) { const t = 0.5 + dist2(out.at, BASES[b]) / 36; if (!best || t < best.t) best = { b, t }; }
  if (best.t > 0.5 + rng() * 0.6 + (go ? 0.9 : 0)) return out; // somebody who was stealing is a long way from his base
  const cover = best.b === 1 ? 2 : best.b === 3 ? 5 : out.who === 3 ? 4 : 3, own = cover === out.who;
  return { ...out, result: 'DP', how: 'Double play', throwTo: best.b, arrive: out.time + best.t, off: best.b, cover, self: own };
}
// A fly ball caught in the outfield: each runner weighs his own legs against the throw. The throw goes after the lead runner who tries.
function tagUp(out, bases, legs, rng, go) {
  const tags = {}, gather = Math.max(0, Math.hypot(out.at[0], out.at[2]) - 72) * 0.045; let lead = 0, arrive = 0, thrown = 0; // going back on a deep one, he has to stop and turn before he can throw
  for (const b of [3, 2, 1]) {
    if (!bases[b - 1] || b === go || (b < 3 && bases[b] && !tags[b + 1])) continue; // nobody passes the runner ahead
    const D = dist2(out.at, BASES[(b + 1) % 4]), throwIn = 0.85 + gather + D / 33 + (D > 60 ? 0.35 : 0), run = legTime(legs[b - 1]) + 0.1, spare = throwIn - run;
    if (spare < (lead ? -0.35 : 0.05)) continue; // a runner behind can go while the ball is thrown ahead of him
    tags[b] = run; if (lead) continue; lead = b + 1; arrive = throwIn + (rng() + rng() - 1) * 0.45; if (arrive < run) thrown = b;
  }
  if (!lead) return out;
  const cover = lead === 4 ? 1 : lead === 3 ? 5 : 3, res = { ...out, tags, throwTo: lead, arrive: out.time + arrive, cover };
  return thrown ? { ...res, result: 'DP', how: 'Double play', tagOut: thrown } : { ...res, how: tags[3] ? 'Sacrifice fly' : out.how };
}

// Moves runners. Returns { bases, runs, outs, moves:[[from,to]] } (0 = batter/home start, 4 = scored, -1 = out)
export function advance(play, bases, outs, speed, go = 0) {
  const nb = [false, false, false], moves = []; let runs = 0;
  const put = (from, to) => { moves.push([from, to]); if (to >= 4) runs++; else if (to > 0) nb[to - 1] = true; };
  if (play.result === 'OUT' || play.result === 'DP') {
    const add = play.result === 'DP' ? 2 : 1;
    const gone = play.off || play.tagOut || (play.outAt || play.result === 'DP' ? (play.outAt || 2) - 1 : 0), safe = play.outAt && play.result === 'OUT'; // which runner is out, and whether the hitter is safe because of it
    if (outs + add >= 3) return { bases: nb, runs: 0, outs: 3, moves: gone ? [[gone, -1], [0, -1]] : [[0, -1]] };
    if (play.ground) {
      for (const b of [3, 2, 1]) if (bases[b - 1]) put(b, b === gone ? -1 : b + 1);
    } else {
      for (const b of [3, 2, 1]) if (bases[b - 1]) put(b, b === gone ? -1 : play.tags?.[b] ? b + 1 : b);
    }
    put(0, safe ? 1 : -1);
    return { bases: nb, runs, outs: outs + add, moves };
  }
  const n = play.bases, far = !play.infield && !play.rule, extra = play.error ? 0 : n === 1 && !play.infield && (outs === 2 || speed >= 5 || play.deep > 75) ? 1 : n === 2 && (outs === 2 || speed >= 6) && !play.rule ? 1 : 0;
  if (bases[2]) put(3, 4);
  if (bases[1]) put(2, Math.min(4, 2 + n + (n === 1 ? (go === 2 && far ? 1 : extra) : 0)));
  if (bases[0]) put(1, Math.min(4, 1 + n + (go === 1 && far ? 1 : n === 2 ? extra : 0)));
  put(0, n);
  return { bases: nb, runs, outs, moves };
}
export function walk(bases) {
  const nb = [...bases], moves = [[0, 1]]; let runs = 0;
  if (!nb[0]) nb[0] = true;
  else { moves.push([1, 2]); if (!nb[1]) nb[1] = true; else { moves.push([2, 3]); if (!nb[2]) nb[2] = true; else { runs = 1; moves.push([3, 4]); } } }
  return { bases: nb, runs, moves };
}
