import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from '../server/vendor/ws/wrapper.mjs';
import { createGame } from '../server/index.js';
import { Room } from '../server/room.js';
import { makeBot } from '../server/bot.js';
import { cleanProfile, styleMods, BONUS_POINTS, PITCHES, MIXES, MAPS, statsFor, PITCHER_TYPES , BODIES, OUTFITS, SKINS, become, surprise } from '../shared/data.js';
import { WEATHER, BALLS, GRAVITY, AIR, SHAPES, DEFAULT_PARK, DEFAULT_SETTINGS, cleanPark, parkFor } from '../shared/parks.js';
import { advance, walk, buildPitch, pitchPos, resolveSwing, SWING_LEAD, simulateHit, resolvePlay, CATCH_LOW } from '../shared/physics.js';

test("stances and swings: only known ones, and the ring and power follow the choice", () => {
  const p = cleanProfile({ hitter: { stance: "constructor", swing: "__proto__" } }).hitter; assert.equal(p.stance, "even"); assert.equal(p.swing, "level");
  const q = cleanProfile({ hitter: { stance: "kick", swing: "slap" } }).hitter; assert.equal(q.stance, "kick"); assert.equal(q.swing, "slap");
  assert.deepEqual(styleMods(p, [0.2, 0.6]), { window: 1, reach: 1, ev: 1, loft: 0, speed: 0 }); assert.ok(styleMods({ stance: "open", swing: "level" }, [0.2, 0.8]).reach > 1); assert.ok(styleMods({ stance: "open", swing: "level" }, [-0.2, 0.8]).reach < 1); assert.equal(styleMods({ stance: "open", swing: "level" }).reach, 1);
});
test('hostile profiles are rebuilt from safe values', () => {
  const p = cleanProfile({ name: '<img src=x onerror=1>'.repeat(9), look: { body: '__proto__', skin: 'url(x)', number: 1e9 }, pitcher: { type: 'constructor', bonus: { velocity: 99, control: 99 }, pitches: ['four', 'four', 'nope'] }, hitter: null });
  assert.ok(p.name.length <= 14 && !/[<>]/.test(p.name));
  assert.equal(p.look.body, 'human'); assert.equal(p.look.number, 99);
  assert.equal(p.pitcher.pitches.length, 5); assert.equal(new Set(p.pitcher.pitches).size, 5);
  assert.ok(Object.values(p.pitcher.bonus).reduce((a, b) => a + b, 0) <= BONUS_POINTS);
  assert.doesNotThrow(() => cleanProfile(undefined));
});
test('pitch mixes stay legal', () => {
  const mix = (pitcher) => cleanProfile({ pitcher }).pitcher, sum = (m) => Object.values(m.focus).reduce((a, b) => a + b, 0);
  const all = mix({ pitches: Object.keys(PITCHES), focus: Object.fromEntries(Object.keys(PITCHES).map((k) => [k, 99])) });
  assert.equal(all.pitches.length, 7); assert.equal(sum(all), 5); assert.ok(Object.values(all.focus).every((n) => n <= 3));
  const three = mix({ pitches: ['eephus', 'fork', 'two'] }); assert.deepEqual(three.pitches, ['eephus', 'fork', 'two']); assert.equal(sum(three), 9);
  assert.equal(sum(mix({ pitches: ['four', 'fork', 'two'], focus: {} })), 0, 'choosing no focus is respected');
  assert.deepEqual(mix({ pitches: ['four', 'fork', 'two'], focus: { four: -4, fork: 'x', curve: 3, __proto__: { two: 2 } } }).focus, {});
  for (const m of Object.values(MIXES)) assert.deepEqual(mix({ pitches: m.pitches }).pitches, m.pitches);
});
test('every pitch lands on its target', () => {
  for (const type in PITCHES) for (const sig of [null, 'bender', 'illusionist']) {
    const p = buildPitch({ type, x: 0.1, y: 0.8, charge: 0.85, stats: statsFor(PITCHER_TYPES, { type: 'surgeon', bonus: {} }), stamina: 100, hand: 'R', map: MAPS.abyss, tempo: 1.7, sig }, Math.random);
    const [x, y, z] = pitchPos(p, p.T);
    assert.ok(Math.abs(x - p.target[0]) < 1e-6 && Math.abs(y - p.target[1]) < 1e-6 && Math.abs(z) < 1e-6, type);
  }
});
test('early swings pull the ball, on both sides of the plate', () => {
  const avg = (bats, off) => { let s = 0; for (let i = 0; i < 300; i++) s += resolveSwing({ pitch: { T: 0.7, mph: 90, target: [0, 0.85] }, t: 0.7 - SWING_LEAD + off, x: 0, y: 0.85, stats: { contact: 6, power: 5 }, bats }, Math.random).phi; return s / 300; };
  assert.ok(avg('R', -0.05) < -10 && avg('R', 0.05) > 10 && avg('L', -0.05) > 10);
});
test('runners', () => {
  assert.equal(walk([true, true, true]).runs, 1);
  assert.deepEqual(walk([false, true, false]).bases, [true, true, false]);
  assert.equal(advance({ result: 'HR', bases: 4 }, [true, true, true], 0, 5).runs, 4);
  assert.equal(advance({ result: 'DP', ground: true }, [true, false, true], 1, 5).runs, 0, 'no run on an inning-ending double play');
  const dp = advance({ result: 'DP', ground: true }, [true, false, true], 0, 5); assert.equal(dp.outs, 2); assert.equal(dp.runs, 1);
  const sf = advance({ result: 'OUT', tags: { 3: 3.3 } }, [true, false, true], 1, 5); assert.equal(sf.runs, 1); assert.deepEqual(sf.bases, [true, false, false]);
});
test('bots can finish many full matches with legal states', async () => {
  const runs = [];
  await Promise.all(Array.from({ length: 24 }, (_, n) => new Promise((done, fail) => {
    const speed = 150, room = new Room('T' + n, { speed }); let last = null;
    const a = makeBot(room, speed), b = makeBot(room, speed), send = a.conn.send;
    a.conn.send = (m) => {
      try {
        const s = m.state;
        if (s) { assert.ok(s.outs >= 0 && s.outs <= 3 && s.balls < 4 && s.strikes < 3); if (last) assert.ok(s.score[0] >= last[0] && s.score[1] >= last[1]); last = s.score;
          for (const i of [0, 1]) assert.equal(s.frames[i].reduce((x, y) => x + (y || 0), 0), s.score[i], 'line score adds up'); }
        if (m.type === 'over') { runs.push(s.score[0] + s.score[1]); if (m.winner >= 0) assert.ok(s.score[m.winner] > s.score[1 - m.winner]); room.close(); done(); }
      } catch (e) { room.close(); fail(e); }
      send(m);
    };
    const nth = (o, k) => Object.keys(o)[k % Object.keys(o).length]; Object.assign(room.settings, { map: nth(MAPS, n), weather: nth(WEATHER, n), ball: nth(BALLS, n * 2 + 1) });
    if (n > 17) Object.assign(room.settings, { map: 'custom', custom: cleanPark({ fence: n % 2 ? 85 : 145, wall: n % 3 ? 1 : 12, gravity: nth(GRAVITY, n), air: nth(AIR, n + 1), shape: nth(SHAPES, n) }) });
    room.join(a.conn, a.profile, 'x'); room.join(b.conn, b.profile, 'y');
  })));
  console.log('runs per 3-inning match:', runs.join(' '));
});
test('looks: characters and outfits are rebuilt from safe values, and never change the numbers', () => {
  const L = (look) => cleanProfile({ look }).look; const odd = L({ body: 'constructor', outfit: '__proto__', mark: 'toString', tail: {}, two: 'red', helmet: 7 });
  assert.deepEqual([odd.body, odd.outfit, odd.mark, odd.tail, odd.helmet], ['human', 'jersey', 'plain', 'own', 'cap']); assert.match(odd.two, /^#[0-9a-f]{6}$/i);
  assert.equal(L({ body: 'human', outfit: 'fur' }).outfit, 'trunks', 'people keep their trunks on'); assert.equal(L({ body: 'dog', outfit: 'fur' }).outfit, 'fur');
  for (const b in BODIES) for (const o in OUTFITS) { const l = L({ body: b, outfit: o }); assert.equal(l.body, b); assert.ok(OUTFITS[l.outfit].shape.split(',').length === 3); }
  for (let i = 0; i < 300; i++) { const l = surprise(cleanProfile({}).look); assert.deepEqual(L(l), l, 'a surprise is always a legal look'); }
  assert.equal(become(become({ skin: '#a8683c' }, 'dino'), 'human').skin, SKINS[1]);
});
test('two browsers over the network: join, play, drop, rejoin, forfeit', async () => {
  const g = await createGame({ port: 0, speed: 40 });
  const client = () => new Promise((ok) => {
    const ws = new WebSocket(`ws://localhost:${g.port}`), log = [], waits = [];
    const c = { ws, log, say: (m) => ws.send(JSON.stringify(m)), next: (type) => new Promise((r, no) => { const i = log.findIndex((m) => m.type === type); if (i >= 0) return r(log.splice(i, 1)[0]); const t = setTimeout(() => no(new Error('no ' + type)), 5000); waits.push({ type, r: (m) => { clearTimeout(t); r(m); } }); }) };
    ws.on('message', (d) => { const m = JSON.parse(d), i = waits.findIndex((w) => w.type === m.type); if (i >= 0) waits.splice(i, 1)[0].r(m); else log.push(m); });
    ws.on('open', () => ok(c));
  });
  try {
    const a = await client(), b = await client(), x = await client();
    a.say({ type: 'create' }); const { code } = await a.next('joined');
    b.say({ type: 'join', code: code.toLowerCase() }); const { token } = await b.next('joined');
    x.say({ type: 'join', code }); assert.match((await x.next('error')).text, /two players/);
    a.say({ type: 'settings', map: 'forge', innings: 1, tempo: 'legend' });
    b.say({ type: 'settings', map: 'abyss' }); // guests cannot change settings
    a.say({ type: 'ready', ready: true }); await new Promise((r) => setTimeout(r, 30)); b.say({ type: 'ready', ready: true });
    const s = await a.next('start'); assert.equal(s.settings.map, 'forge'); assert.equal(s.you, 0);
    await a.next('await');
    b.say({ type: 'pitch', pitch: 'four', x: 0, y: 0.8, charge: 0.85 }); // the hitter cannot pitch
    a.say({ type: 'pitch', pitch: 'four', x: 0, y: 0.8, charge: 0.85 });
    const p = await b.next('pitch'); assert.equal(p.id, 1);
    a.say({ type: 'swing', id: 1, t: 0.5, x: 0, y: 0.8 }); // nor can the pitcher swing
    b.say({ type: 'take', id: 1 }); assert.equal((await a.next('result')).swing, null);
    b.ws.terminate(); assert.equal((await a.next('peer')).online, false);
    const b2 = await client(); b2.say({ type: 'rejoin', code, token }); assert.equal((await b2.next('start')).resumed, true);
    assert.equal((await a.next('peer')).online, true);
    b2.say({ type: 'leave' }); const over = await a.next('over'); assert.equal(over.winner, 0); assert.equal(over.why, 'forfeit');
    const res = await fetch(`http://localhost:${g.port}/..%2fpackage.json`); assert.equal(res.status, 404);
  } finally { g.stop(); }
});

// ---- archetypes, throwing and brawls ----
const { hitterMods, pitcherMods } = await import('../shared/traits.js');
const { HITTER_TYPES, SLOTS, CELEBRATIONS, BUILDS } = await import('../shared/data.js');
const { HITTER_TRAITS, PITCHER_TRAITS, HITTER_PERKS } = await import('../shared/traits.js');
const { Brawl } = await import('../server/brawl.js');
const calm = { inside: 0, y: 0.85, mph: 90, balls: 1, strikes: 1, on: 0, aimX: 0, aimY: 0.85, aimIn: 0, thrown: 3 };
test('situational traits help when they should', () => {
  const f = (t, c, o) => hitterMods(HITTER_TYPES[t], null, { ...calm, ...c }, o);
  assert.ok(f('crusher', { inside: 0.2 }).ev > 1 && f('crusher', { inside: -0.2 }).ev < 1); assert.ok(f('slicer', { inside: -0.2 }).reach > 1 && f('slicer', { inside: 0.2 }).window < 1);
  assert.ok(f('captain', { on: 3 }).ev > f('captain', { on: 1 }).ev && f('captain', { on: 0 }).ev === 1); assert.ok(f('captain', { on: 0 }, { sig: 'captain' }).ev > 1.05); assert.ok(f('captain', { on: 0, sameHand: true }).window < 1 && f('captain', { on: 0, sameHand: false }).window === 1);
  assert.equal(f('crusher', { inside: 0.2 }, { sure: true }).ev, 1, 'location stays secret before the pitch');
  assert.ok(pitcherMods(PITCHER_TYPES.closer, null, { ...calm, risp: true }).mph > 0);
  for (const t of Object.values(HITTER_TYPES)) assert.ok(HITTER_TRAITS[t.trait]); for (const t of Object.values(PITCHER_TYPES)) assert.ok(PITCHER_TRAITS[t.trait]);
});
test('release timing moves the ball the right way, and every arm angle hits its target', () => {
  const base = { type: 'four', x: 0, y: 0.85, charge: 0.85, stats: statsFor(PITCHER_TYPES, { type: 'surgeon', bonus: {} }), stamina: 100, hand: 'R', map: MAPS.skyhold, tempo: 2 };
  const y = (acc) => { let s = 0; for (let i = 0; i < 200; i++) s += buildPitch({ ...base, acc }, Math.random).target[1]; return s / 200; };
  assert.ok(y(-0.8) > 0.93 && y(0.8) < 0.77); for (const slot in SLOTS) { const p = buildPitch({ ...base, slot }, Math.random), q = pitchPos(p, p.T); assert.ok(Math.abs(q[0] - p.target[0]) < 1e-6 && Math.abs(q[1] - p.target[1]) < 1e-6); }
  const c = cleanProfile({ look: { build: '__proto__', dance: 'x' }, pitcher: { slot: 'constructor', perk: 'toString' }, hitter: { perk: 9 } }); assert.ok(BUILDS[c.look.build] && CELEBRATIONS[c.look.dance] && SLOTS[c.pitcher.slot] && HITTER_PERKS[c.hitter.perk]);
});
test('brawl: jab stops a haymaker, block stops a jab, haymaker breaks a block', () => {
  let t = 0, q = [], out = null; const mk = () => { t = 0; q = []; out = null; const after = (ms, f) => q.push([t + ms, f]); return new Brawl({ after, now: () => t, say() {}, done: (w) => (out = w) }); };
  const run = (to) => { for (;;) { q.sort((a, b) => a[0] - b[0]); if (!q.length || q[0][0] > to) break; const [at, f] = q.shift(); t = at; f(); } t = to; };
  let b = mk(); b.act(0, 'hook'); run(100); b.act(1, 'jab'); run(1500); assert.deepEqual(b.hp, [92, 100]);
  b = mk(); b.act(0, 'block'); b.act(1, 'jab'); run(300); assert.deepEqual(b.hp, [100, 100]); b.act(1, 'hook'); run(500); assert.equal(b.f[1].seq, 2, 'still off balance');
  b = mk(); b.act(0, 'block'); b.act(1, 'hook'); run(600); assert.ok(b.hp[0] < 100); run(30000); assert.equal(out, 1, 'most health left wins at the bell');
});
test('a hit batter can charge the mound, and the game carries on', async () => {
  const room = new Room('HBPX', { speed: 60 }), logs = [[], []]; let me = [];
  const seat = (i) => ({ rtt: 0, send(m) { logs[i].push(m); if (m.type === 'charge' && m.seat === i) room.handle(me[i], { type: 'charge', go: true }); if (m.type === 'fight' && i === 1 && m.act !== 'over') setTimeout(() => room.handle(me[1], { type: 'punch', act: 'jab' }), 8); } });
  me = [seat(0), seat(1)]; room.join(me[0], {}, 'a'); room.join(me[1], {}, 'b'); me.forEach((c) => room.handle(c, { type: 'ready', ready: true }));
  const until = async (f) => { for (let i = 0; i < 400; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error('timed out in ' + room.phase); };
  await until(() => room.phase === 'await'); room.rng = () => 0.5; for (let k = 0; k < 9 && !logs[0].some((m) => m.kind === 'hbp'); k++) { await until(() => room.phase === 'await'); room.throwPitch({ pitch: 'four', x: -0.95, y: 1, charge: 0.85 }); room.handle(me[1], { type: 'take', id: room.g.pitchId }); }
  await until(() => logs[0].some((m) => m.type === 'fought')); assert.equal(logs[0].find((m) => m.type === 'fought').winner, 1); assert.ok(room.g.bases[0]); assert.ok(room.g.dazed[0] > 0);
  const n = logs[0].filter((m) => m.type === 'await').length; await until(() => logs[0].filter((m) => m.type === 'await').length > n); room.close();
});

test('stadium settings: only the host sets them, and custom stadiums are rebuilt from safe values', () => {
  const bad = cleanPark({ name: '<b>Hi</b>'.repeat(9), scene: '__proto__', fence: 1e9, wall: NaN, shape: 'constructor', grass: 'red;}', gravity: 4, extra: 'x' });
  assert.ok(!/[<>]/.test(bad.name) && bad.name.length <= 20); assert.equal(bad.fence, 145); assert.equal(bad.wall, DEFAULT_PARK.wall); assert.deepEqual(Object.keys(bad), Object.keys(DEFAULT_PARK)); assert.equal(bad.scene, DEFAULT_PARK.scene); assert.equal(bad.grass, DEFAULT_PARK.grass);
  assert.deepEqual(cleanPark(bad), bad, 'cleaning twice changes nothing'); assert.deepEqual(cleanPark(null), DEFAULT_PARK);
  const room = new Room('PARK', {}), mk = () => ({ rtt: 0, send() {} }), a = mk(), b = mk(); room.join(a, {}, 'x'); room.join(b, {}, 'y');
  room.handle(b, { type: 'settings', weather: 'snow' }); assert.equal(room.settings.weather, 'clear');
  room.handle(a, { type: 'settings', map: 'custom' }); assert.equal(room.settings.map, 'ringside', 'a custom stadium must come with one');
  room.handle(a, { type: 'settings', map: 'custom', custom: { name: 'Mine', fence: 90 }, weather: 'toString', ball: 'beach', time: 'night' }); assert.equal(room.settings.custom.fence, 90); assert.equal(room.settings.weather, 'clear'); assert.equal(room.settings.ball, 'beach'); assert.equal(room.settings.time, 'night'); room.handle(a, { type: 'settings', crowd: 'dinos', fill: 'full' }); room.handle(a, { type: 'settings', crowd: 'constructor', fill: 7 }); room.handle(b, { type: 'settings', crowd: 'frogs' }); assert.equal(room.settings.crowd, 'dinos'); assert.equal(room.settings.fill, 'full'); assert.equal(cleanPark({ crowd: 'robots' }).crowd, 'robots'); room.close();
  for (const map of [...Object.keys(MAPS), 'custom']) for (const weather in WEATHER) for (const ball in BALLS) { const p = parkFor({ map, custom: bad, weather, ball }); for (const k of ['g', 'drag', 'brk', 'legs', 'ev', 'reach', 'spread', 'mph', 'size', 'fence', 'wall']) assert.ok(Number.isFinite(p[k]), k); assert.ok(p.wind.every(Number.isFinite) && p.name && p.place && p.trait); }
});

test('a ball that has touched the ground is never a catch, and every catch is at knee height or above', () => {
  let s = 11; const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, seen = { air: 0, ground: 0 };
  for (let n = 0; n < 24000; n++) {
    const map = parkFor({ ...DEFAULT_SETTINGS, map: Object.keys(MAPS)[n % Object.keys(MAPS).length] }), sim = simulateHit({ ev: 16 + rng() * 38, la: -25 + rng() * 75, phi: -45 + rng() * 90 }, map), p = resolvePlay(sim, map, 5, n % 7 === 0, [n % 2 === 0, false, n % 3 === 0], n % 3, rng);
    const low = sim.pts.findIndex((q) => q[1] <= 0.05), i = Math.round(p.time / sim.DT); if (low >= 0) assert.ok(sim.bounceAt >= 0 && sim.bounceAt <= low, 'touching down is always noticed');
    if (['Line out', 'Fly out', 'Pop out'].includes(p.how)) { seen.air++; assert.ok(p.at[1] >= CATCH_LOW, `${p.how} at ${p.at[1]}`); assert.ok(low < 0 || i < low, `${p.how} after it landed`); } else if (p.ground) seen.ground++;
  }
  assert.ok(seen.air > 2000 && seen.ground > 2000);
});
