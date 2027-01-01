import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateHit, resolvePlay, advance } from '../shared/physics.js';
import { DEFAULT_SETTINGS, parkFor } from '../shared/parks.js';
import { Room } from '../server/room.js';
import { cleanProfile } from '../shared/data.js';

const map = parkFor(DEFAULT_SETTINGS); let s = 11; const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const many = (n, bases, outs, legs, batter = 5, only = () => true) => { const all = []; while (n--) { const p = resolvePlay(simulateHit({ ev: 18 + rng() * 32, la: -20 + rng() * 60, phi: -45 + rng() * 90 }, map), map, batter, false, bases, outs, rng, legs); if (only(p)) all.push([p, advance(p, bases, outs, batter)]); } return all; };
const share = (a, f) => a.filter(f).length / a.length, F = false, T = true, ground = (p) => p.ground, deep = (p) => !p.bases && p.who >= 6 && Math.hypot(p.at[0], p.at[2]) > 85;

test('double plays come from the timing: slow runners and slow hitters hit into more', () => {
  const dp = ([p]) => p.result === 'DP', slow = many(5000, [T, F, F], 0, [1, 1, 1], 1, ground), quick = many(5000, [T, F, F], 0, [10, 5, 5], 10, ground);
  assert.ok(share(slow, dp) > share(quick, dp) + 0.25, share(slow, dp) + ' ' + share(quick, dp)); assert.ok(share(many(5000, [T, F, F], 0, [5, 5, 5], 5, ground), dp) > 0.42);
  assert.equal(share(many(2500, [F, T, T], 0, [5, 5, 5], 5, ground), dp), 0, 'no force, no double play on the ground'); assert.equal(share(many(2500, [T, T, T], 2, [5, 5, 5]), dp), 0, 'never with two out');
});
test('outs, bases and runs always add up', () => {
  for (const outs of [0, 1, 2]) for (let k = 0; k < 8; k++) { const bases = [1, 2, 4].map((b) => !!(k & b));
    for (const [p, a] of many(700, bases, outs, [3, 6, 9])) { if (p.foul) continue; const add = a.outs - outs, on = a.bases.filter(Boolean).length, before = bases.filter(Boolean).length + 1;
      if (a.outs >= 3) { assert.equal(a.outs, 3); assert.equal(a.runs, 0); continue; } assert.equal(on + a.runs + add, before, JSON.stringify([p, a])); assert.equal(add, p.bases ? 0 : p.result === 'DP' ? 2 : 1);
      assert.equal(new Set(a.moves.map((m) => m[1]).filter((t) => t > 0 && t < 4)).size, on); assert.equal(a.moves.filter((m) => m[1] < 0).length, add); if (p.relay) assert.ok(p.relay.arrive > p.arrive + 0.8); } }
});
test('runners tag up on deep fly balls, from every base', () => {
  const up = (b) => ([, a]) => a.moves.some(([f, t]) => f === b && t > b);
  assert.ok(share(many(9000, [F, F, T], 0, [5, 5, 5], 5, deep), up(3)) > 0.95); assert.ok(share(many(9000, [F, T, F], 1, [5, 5, 5], 5, deep), up(2)) > 0.9); assert.ok(share(many(9000, [T, F, F], 0, [5, 5, 5], 5, deep), up(1)) > 0.6);
  const mid = (p) => !p.bases && p.who >= 6 && !deep(p); assert.ok(share(many(9000, [F, T, F], 0, [5, 10, 5], 5, mid), up(2)) > share(many(9000, [F, T, F], 0, [5, 1, 5], 5, mid), up(2)) + 0.08, 'quick runners go on shorter ones');
  assert.equal(share(many(4000, [T, T, T], 2, [5, 5, 5], 5, deep), ([p]) => !!p.tags), 0);
});
test('the server uses the speed of the runner who is on base', () => {
  const r = new Room('LEGS', { speed: 100 }), c = () => ({ rtt: 0, send() {} }), p = cleanProfile({}); r.join(c(), p, 'a'); r.join(c(), p, 'b'); r.start(); r.g.on = [2, null, 5]; const l = r.legs(1); assert.equal(l.length, 3); assert.equal(l[1], 5); assert.ok(l.every((v) => v > 0 && v < 14)); r.close();
});
