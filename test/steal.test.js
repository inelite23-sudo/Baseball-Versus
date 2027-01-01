import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { stealer, stealOdds, pickOdds, advance, resolvePlay, simulateHit, ERROR_CHANCE, PICKOFFS } from '../shared/physics.js';
import { MAPS } from '../shared/data.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), person = () => { const c = { rtt: 0, log: [], send(m) { c.log.push(m); }, last: (t) => c.log.filter((m) => m.type === t).at(-1) }; return c; };
async function match(bases, roll = { v: 0.5 }) { // home pitches, away hits
  const r = new Room('STEA', { speed: 200, rng: () => roll.v }), a = person(), b = person(); r.join(a, {}, 'a'); r.join(b, {}, 'b'); r.start(); await wait(40); assert.equal(r.phase, 'await');
  r.g.bases = bases; r.g.on = bases.map((x, i) => (x ? i + 4 : null)); r.nextPitch(); return { r, a, b, roll };
}
const ball = { type: 'pitch', pitch: 'four', x: 0.9, y: 0.85, charge: 0.85 };
test('who may steal', () => {
  for (const [b, want] of [[[0, 0, 0], 0], [[1, 0, 0], 1], [[0, 1, 0], 2], [[0, 0, 1], 0], [[1, 1, 0], 2], [[1, 0, 1], 1], [[0, 1, 1], 0], [[1, 1, 1], 0]]) assert.equal(stealer(b.map(Boolean)), want);
  const p = (mph, perfect) => ({ mph, perfect }); assert.ok(stealOdds(8, p(88), 1) > stealOdds(4, p(88), 1)); assert.ok(stealOdds(5, p(76), 1) > stealOdds(5, p(97), 1)); assert.ok(stealOdds(5, p(88), 2) < stealOdds(5, p(88), 1)); assert.ok(pickOdds(5, true) > 0.7 && pickOdds(5, false) < 0.05);
});
test('a steal is secret, and ends in a stolen base or an out', async () => {
  for (const safe of [true, false]) {
    const { r, a, b, roll } = await match([true, false, false]); r.handle(a, { type: 'steal', on: true }); assert.equal(r.g.steal, 0, 'the pitcher cannot send a runner'); r.handle(b, { type: 'steal', on: true }); assert.deepEqual(b.last('steal'), { type: 'steal', on: true }); assert.equal(a.last('steal'), undefined); assert.equal(a.last('await').state.steal, undefined);
    r.handle(b, { type: 'steal', on: false }); assert.equal(r.g.steal, 0); r.handle(b, { type: 'steal', on: true }); r.handle(a, ball); assert.equal(a.last('pitch').go, 1); roll.v = safe ? 0 : 0.99; r.handle(b, { type: 'take', id: r.g.pitchId });
    const m = b.last('result'); assert.equal(m.kind, 'ball'); assert.deepEqual(m.steal, { from: 1, safe }); assert.deepEqual(m.state.bases, [false, safe, false]); assert.deepEqual(m.state.on, [null, safe ? 4 : null, null]); assert.equal(m.state.outs, safe ? 0 : 1); assert.equal(m.state.balls, 1); r.close();
  }
});
test('being caught for the third out ends the half-inning and the hitter starts over next time', async () => {
  const { r, b, a, roll } = await match([true, false, false]); r.g.outs = 2; r.handle(b, { type: 'steal', on: true }); r.handle(a, ball); roll.v = 0.99; const up = r.g.up[1]; r.handle(b, { type: 'take', id: r.g.pitchId }); await wait(25); assert.equal(r.g.pitcher, 1); assert.equal(r.g.up[1], up); assert.equal(r.g.outs, 0); assert.equal(r.g.balls, 0); r.close();
});
test('pickoffs: catch a runner who is going, almost never one who is not, twice for each batter', async () => {
  const { r, a, b, roll } = await match([true, false, false]); r.handle(b, { type: 'pickoff' }); assert.equal(r.phase, 'await'); r.handle(a, { type: 'pickoff' }); assert.equal(b.last('pickoff').out, false); assert.equal(r.phase, 'result'); await wait(25); assert.equal(r.phase, 'await');
  r.handle(a, { type: 'pickoff' }); await wait(25); r.handle(a, { type: 'pickoff' }); assert.equal(r.phase, 'await', 'no third throw'); assert.equal(r.g.throws, PICKOFFS); r.close();
  const q = await match([true, false, true]); q.r.handle(q.b, { type: 'steal', on: true }); q.r.handle(q.a, { type: 'pickoff' }); const m = q.b.last('pickoff'); assert.equal(m.out, true); assert.deepEqual(m.state.bases, [false, false, true]); assert.equal(m.state.outs, 1); assert.equal(m.going, undefined); q.r.close();
});
test('nobody can steal with no open base, and bases never get muddled', async () => {
  const { r, b } = await match([true, true, true]); r.handle(b, { type: 'steal', on: true }); assert.equal(r.g.steal, 0); r.close();
  for (const go of [0, 1, 2]) for (const bases of [[true, false, false], [true, false, true], [false, true, false], [true, true, false]]) { if (go && stealer(bases) !== go) continue; for (const n of [1, 2, 3]) { const p = { result: n + 'B', bases: n, deep: 60 }, a = advance(p, bases, 0, 5, go), all = bases.filter(Boolean).length + 1; assert.equal(a.bases.filter(Boolean).length + a.runs, all); } }
});
test('errors are very rare, put the hitter on, and move everyone up one', () => {
  let outs = 0, errs = 0; for (let i = 0; i < 24000; i++) { const map = MAPS.oldmill, bases = [i % 2 === 0, i % 3 === 0, i % 5 === 0], p = resolvePlay(simulateHit({ ev: 22 + Math.random() * 24, la: -10 + Math.random() * 60, phi: -42 + Math.random() * 84 }, map), map, 5, false, bases, 0, Math.random, [5, 5, 5], i % 4 === 0 ? stealer(bases) : 0);
    if (p.error) { errs++; const a = advance(p, bases, 0, 5); assert.equal(a.outs, 0); assert.deepEqual(a.bases, [true, bases[0], bases[1]]); assert.equal(a.runs, +bases[2]); } else if (!p.bases) outs++; }
  const rate = errs / (errs + outs); assert.ok(rate > ERROR_CHANCE * 0.6 && rate < ERROR_CHANCE * 1.5, String(rate));
});
