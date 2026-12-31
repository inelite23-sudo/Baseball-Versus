import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { makeBot, botProfile } from '../server/bot.js';
import { cleanProfile, roster, facing, LINEUP, BULLPEN, BODIES, OUTFITS, HITTER_TYPES, PITCHER_TYPES, BONUS_POINTS, MIX_MIN, MIX_MAX } from '../shared/data.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const person = () => { const c = { rtt: 0, log: [], send(m) { c.log.push(m); }, last: (type) => c.log.filter((m) => m.type === type).at(-1), count: (type) => c.log.filter((m) => m.type === type).length }; return c; };
async function match() { const r = new Room('TEAM', { speed: 100, rng: () => 0.5 }), a = person(), b = person(); r.join(a, { name: 'Ann' }, 'a'); r.join(b, { name: 'Bob', team: { bat: 3 } }, 'b'); r.start(); await wait(80); assert.equal(r.phase, 'await'); return { r, a, b }; }
const sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);

test('team: every profile gets nine batters and four pitchers, and cleaning twice changes nothing', () => {
  for (const raw of [undefined, null, {}, { team: 5 }, { team: { bats: 'x', arms: { 0: 1 }, bat: 1e9, arm: -4 } }, { team: { bats: [null, 3, { id: '__proto__', edited: true, name: '<b>', look: { body: 'constructor', kit: 0, primary: 'red' }, hitter: { type: 'toString', bonus: { power: 1e9, contact: 99 } } }], arms: Array(500).fill({ edited: true, pitcher: { pitches: Array(99).fill('four') } }), bat: NaN, arm: '2' } }, botProfile()]) {
    const p = cleanProfile(raw), R = roster(p); assert.equal(R.bats.length, LINEUP); assert.equal(R.arms.length, BULLPEN); assert.equal(R.bats.filter((m) => m.captain).length, 1); assert.equal(R.arms.filter((m) => m.captain).length, 1);
    for (const m of [...R.bats, ...R.arms]) { assert.ok(Object.hasOwn(BODIES, m.look.body) && Object.hasOwn(OUTFITS, m.look.outfit) && Object.hasOwn(HITTER_TYPES, m.hitter.type) && Object.hasOwn(PITCHER_TYPES, m.pitcher.type)); assert.ok(m.name.length && !/[<>]/.test(m.name)); assert.match(m.look.primary, /^#[0-9a-f]{6}$/i); assert.ok(sum(m.hitter.bonus) <= BONUS_POINTS && sum(m.pitcher.bonus) <= BONUS_POINTS); assert.ok(m.pitcher.pitches.length >= MIX_MIN && m.pitcher.pitches.length <= MIX_MAX); }
    assert.deepEqual(cleanProfile(p), p); assert.ok(JSON.stringify(p).length < 12000);
  }
});
test('team: teammates wear your uniform until they are given their own, and edits are kept', () => {
  let p = cleanProfile({}); p.team.bats[0].name = 'Zoe'; p.team.bats[0].edited = true; p.team.bats[0].look.body = 'cat'; p = cleanProfile(p); p.look.primary = '#123456'; p.look.outfit = 'tux'; p.look.body = 'dog'; p = cleanProfile(p);
  const [z, other] = p.team.bats; assert.equal(z.name, 'Zoe'); assert.equal(z.look.body, 'cat'); assert.equal(z.look.primary, '#123456'); assert.equal(z.look.outfit, 'tux'); assert.equal(other.look.body, 'dog', 'untouched teammates follow the captain');
  z.look.kit = false; z.look.outfit = 'hero'; z.look.primary = '#abcdef'; p = cleanProfile(p); p.look.primary = '#000000'; p = cleanProfile(p); assert.equal(p.team.bats[0].look.outfit, 'hero'); assert.equal(p.team.bats[0].look.primary, '#abcdef');
});
test('bullpen: only the pitcher, only before a pitch, and nobody comes back', async () => {
  const { r, a, b } = await match(), ask = (c, arm) => r.handle(c, { type: 'sub', arm });
  r.g.stamina[0] = 20; for (const k of [0, -1, BULLPEN, 1.5, '1', null, NaN]) ask(a, k); ask(b, 1); assert.equal(a.count('sub'), 0);
  ask(a, 2); const s = b.last('sub').state; assert.equal(s.arm[0], 2); assert.equal(s.stamina[0], 100); assert.equal(s.fresh[0][0], 20); assert.deepEqual(s.used[0], [true, false, false, false]); ask(a, 0); assert.equal(a.count('sub'), 1, 'the starter is done');
  const p = roster(r.seats[0].profile).arms[2].pitcher; r.handle(a, { type: 'pitch', pitch: p.pitches[1], x: 0, y: 0.85, charge: 0.8 }); assert.equal(a.last('pitch').pitch.type, p.pitches[1], 'throws the new pitcher’s own pitches'); ask(a, 1); assert.equal(a.count('sub'), 1, 'not while the ball is in the air');
  r.close();
});
test('lineup: batters come up in order, and the next one waits until the play is over', async () => {
  const { r, a } = await match(); const strike = () => { r.g.strikes = 2; r.throwPitch({ pitch: 'four', x: 0, y: 0.85, charge: 0.8 }); r.g.live.target = [0, 0.85]; r.settle(null); };
  strike(); assert.equal(a.last('result').state.up[1], 0, 'still the same batter during the result'); r.cancel(r.nextT); r.nextPitch(); assert.equal(a.last('await').state.up[1], 1);
  r.g.strikes = 0; r.throwPitch({ pitch: 'four', x: 0, y: 0.85, charge: 0.8 }); r.g.live.target = [0, 0.85]; r.settle(null); r.cancel(r.nextT); r.nextPitch(); assert.equal(a.last('await').state.up[1], 1, 'one strike is not a turn');
  strike(); r.cancel(r.nextT); r.nextPitch(); strike(); assert.equal(r.g.outs, 3); r.cancel(r.nextT); r.changeSides(); assert.deepEqual(r.g.up, [0, 3]); assert.equal(facing(r.seats.map((s) => s.profile), r.g)[1].name, roster(r.seats[1].profile).arms[0].name);
  r.close();
});
test('lineup: over whole games the right runners stand on the bases', async () => {
  let subs = 0, turns = 0; await Promise.all(Array.from({ length: 6 }, () => new Promise((ok, no) => {
    const r = new Room('B', { speed: 500 }), x = makeBot(r, 500), y = makeBot(r, 500), send = x.conn.send, t = setTimeout(() => no(new Error('never ended')), 45000); let last = null;
    x.conn.send = (m) => { try { if (m.type === 'sub') subs++; if (m.state) { const s = m.state; s.on.forEach((v, i) => assert.equal(v != null, s.bases[i], `base ${i + 1} after ${m.type}`)); const men = s.on.filter((v) => v != null); assert.equal(new Set(men).size, men.length); if (m.type === 'await') { assert.ok(!men.includes(s.up[1 - s.pitcher]), 'nobody bats while on base'); if (last && last.pitcher === s.pitcher && last.up !== s.up[1 - s.pitcher]) { assert.equal(s.up[1 - s.pitcher], (last.up + 1) % LINEUP); turns++; } last = { pitcher: s.pitcher, up: s.up[1 - s.pitcher] }; } } } catch (e) { clearTimeout(t); r.close(); return no(e); } send(m); if (m.type === 'over') { clearTimeout(t); r.close(); ok(); } };
    Object.assign(r.settings, { innings: 9, series: 1 }); r.join(x.conn, x.profile, 'x'); r.join(y.conn, y.profile, 'y');
  }))); assert.ok(turns > 100); assert.ok(subs > 0, 'the computer uses its bullpen');
});
