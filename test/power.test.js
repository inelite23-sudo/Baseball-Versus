import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { DEFAULT_PROFILE, HITTER_TYPES, PITCHER_TYPES, cleanProfile, powerOf, roster } from '../shared/data.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), person = () => { const c = { rtt: 0, log: [], send(m) { c.log.push(m); }, last: (t) => c.log.filter((m) => m.type === t).at(-1) }; return c; };
test('a chosen power-up survives cleaning, bad ones are dropped, and it counts for the whole team', () => {
  const p = cleanProfile({ ...DEFAULT_PROFILE, power: { hitter: 'oracle', pitcher: 'constructor' } }); assert.deepEqual(p.power, { hitter: 'oracle', pitcher: null }); assert.deepEqual(cleanProfile(p).power, p.power);
  for (const m of roster(p).bats) assert.equal(powerOf(p, m, 'hitter').name, 'Foresight'); for (const m of roster(p).arms) assert.equal(powerOf(p, m, 'pitcher'), PITCHER_TYPES[m.pitcher.type].sig); for (const x of [null, 5, { power: 3 }, { power: { hitter: {} } }]) assert.deepEqual(cleanProfile(x).power, { hitter: null, pitcher: null });
});
test('every power-up works with any player type, and can be changed in a game until it is armed', async () => {
  for (const pitcher of Object.keys(PITCHER_TYPES)) for (const hitter of Object.keys(HITTER_TYPES).slice(0, pitcher === 'closer' ? 8 : 1)) {
    const r = new Room('POWR', { speed: 200 }), a = person(), b = person(); r.join(a, {}, 'a'); r.join(b, {}, 'b'); r.start(); await wait(40); assert.equal(r.phase, 'await');
    r.handle(a, { type: 'power', power: { pitcher } }); r.handle(b, { type: 'power', power: { hitter } }); assert.deepEqual(b.last('power'), { type: 'power', seat: 1, power: { hitter, pitcher: null } }); r.g.energy = [100, 100]; r.handle(a, { type: 'arm' }); r.handle(b, { type: 'arm' });
    r.handle(a, { type: 'power', power: { pitcher: null } }); assert.equal(r.seats[0].profile.power.pitcher, pitcher, 'too late once armed'); r.handle(a, { type: 'pitch', pitch: 'four', x: 0, y: 0.85, charge: 0.85 });
    const m = b.last('pitch'); assert.equal(m.sigP, pitcher); assert.equal(m.sigH, hitter); assert.equal(m.foresight, hitter === 'oracle'); assert.equal(!!m.pitch.ghost, pitcher === 'illusionist'); r.close();
  }
});
