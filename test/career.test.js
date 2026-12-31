import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../shared/career.js';
import { DEFAULT_PROFILE, cleanProfile, statsFor, HITTER_TYPES, PITCHER_TYPES, TEMPOS } from '../shared/data.js';
import { Room } from '../server/room.js';
import { makeBot } from '../server/bot.js';
import { createGame } from '../server/index.js';

const fresh = (seed = 5) => C.newCareer(DEFAULT_PROFILE, 'Test Club', seed), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const game = (won) => ({ won, mine: won ? 5 : 1, theirs: won ? 2 : 4, stats: { hits: 6, hr: 1, k: 5, pp: 1, aces: 4 } });
const sane = (c) => { assert.ok(c.bats.length >= 8 && c.arms.length >= 3 && c.coins >= 0 && c.level <= C.LEVEL_MAX); const t = c.table; assert.equal(sum(t.map((x) => x.w)), sum(t.map((x) => x.l))); assert.equal(sum(t.map((x) => x.rs)), sum(t.map((x) => x.ra))); };

test('everybody meets everybody once, and you have a game every day', () => {
  const met = new Set(); for (let r = 0; r < 5; r++) { const f = C.fixtures(r); assert.equal(new Set(f.flat()).size, 6); assert.ok(f.some((g) => g.includes(0))); f.forEach((g) => met.add([...g].sort().join())); } assert.equal(met.size, 15);
});
test('win everything: five titles, ending with a best of seven World Series', () => {
  for (const seed of [1, 2, 3]) { const c = fresh(seed); let games = 0, last; while (!c.trophies.some((t) => t.league === 4) && games < 200) { if (c.phase === 'done') C.nextSeason(c); const t = C.today(c); assert.ok(t.foe >= 1 && t.foe <= 5); if (t.kind === 'final') last = t; C.finishGame(c, game(true)); sane(c); games++; }
    assert.deepEqual(c.trophies.map((t) => t.league), [0, 1, 2, 3, 4]); assert.equal(last.series.best, 7); assert.equal(last.series.me, 3); assert.equal(games, 4 * 8 + 10); assert.equal(c.league, 4); assert.ok(c.level > 10, `level ${c.level}`); C.nextSeason(c); assert.ok(C.today(c)); }
});
test('losing: no promotion, a new season in the same league, still some coins', () => {
  const c = fresh(); for (let i = 0; i < 5; i++) C.finishGame(c, game(false)); assert.equal(c.phase, 'done'); assert.equal(C.today(c), null); assert.equal(C.finishGame(c, game(true)), null); assert.ok(c.coins > C.START_COINS); C.nextSeason(c); assert.equal(c.league, 0); assert.equal(c.season, 2); assert.equal(c.round, 0);
  const d = fresh(), before = d.coins; C.finishGame(d, { won: false, forfeit: true, mine: 9, theirs: 0, stats: game(true).stats }); assert.equal(d.coins, before, 'walking out pays nothing'); assert.equal(d.record.l, 1);
});
test('random careers never break, and survive saving and loading at every step', () => {
  for (let seed = 1; seed < 25; seed++) { let c = fresh(seed); const r = C.dice(seed); for (let i = 0; i < 45; i++) { if (c.phase === 'done') C.nextSeason(c); C.finishGame(c, game(r() < 0.65)); if (r() < 0.6) C.buy(c, Math.floor(r() * c.offers.length)); if (r() < 0.3) C.sell(c, r() < 0.5 ? 'bats' : 'arms', Math.floor(r() * 9)); if (r() < 0.2) C.scout(c); C.best(c); sane(c); const saved = JSON.parse(JSON.stringify(C.cleanCareer(c))); assert.deepEqual(C.cleanCareer(saved), saved); assert.deepEqual(C.today(saved), C.today(c)); assert.deepEqual([saved.coins, saved.xp, saved.level, saved.table, saved.post, saved.bats.map((p) => [p.name, C.rating(p)])], [c.coins, c.xp, c.level, c.table, c.post, c.bats.map((p) => [p.name, C.rating(p)])].map((v) => JSON.parse(JSON.stringify(v ?? null)))); c = saved; } }
});
test('a damaged or made-up save is refused or repaired', () => {
  for (const x of [null, 5, 'x', {}, [], { you: {} }, { you: {}, bats: 1, arms: [], teams: [] }]) assert.equal(C.cleanCareer(x), null);
  const c = { ...fresh(), coins: 1e30, level: 500, league: 77, post: { stage: 'final', foe: 99, me: 50 }, phase: 'post', bat: -4, trophies: [{}, 5, null], bats: [null, { hitter: { type: 'nope', bonus: { contact: 1e9, power: 1e9 } }, name: '<img src=x>' }] }, d = C.cleanCareer(c); sane(d); assert.ok(d.coins <= 9999999 && d.level === C.LEVEL_MAX && d.league === 4); assert.ok(C.today(d).foe <= 5); assert.ok(!/[<>]/.test(d.bats[0].name)); assert.ok(d.bats.every((p) => C.skill(p) <= 40));
});
test('the market: buy, sell and the limits', () => {
  const c = fresh(); c.coins = 0; assert.match(C.buy(c, 0), /more coins/); c.coins = 1e6; const p = c.offers[0], had = c.bats.length; assert.equal(C.buy(c, 0), null); assert.equal(c.bats.at(-1), p); assert.equal(c.coins, 1e6 - C.price(p)); assert.equal(c.bats.length, had + 1); const back = C.resale(p); assert.ok(back < C.price(p)); C.sell(c, 'bats', had); assert.equal(c.coins, 1e6 - C.price(p) + back); assert.match(C.sell(c, 'bats', 0), /at least 8/); assert.match(C.sell(c, 'arms', 0), /at least 3/);
  for (let i = 0; i < 40; i++) { C.restock(c); C.buy(c, 0); } assert.ok(c.bats.length <= 12); c.league = 4; C.restock(c); assert.ok(Math.min(...c.offers.map((o) => C.rating(o))) > 60); C.sell(c, 'bats', 11); C.sell(c, 'bats', 10); assert.equal(C.buy(c, 0), null); C.best(c); assert.ok(c.bats.slice(0, 8).includes(c.bats.reduce((a, b) => (C.skill(b) > C.skill(a) ? b : a))));
});
test('leagues: rivals and difficulty rise, and a club looks the same every time', () => {
  let was = 0; for (let l = 0; l < 5; l++) { const c = fresh(9); c.league = l; C.startSeason(c); const P = [1, 2, 3, 4, 5].map((i) => cleanProfile(C.foeProfile(c, i), 20)), avg = P.reduce((a, p) => a + C.teamRating(p), 0) / 5; assert.ok(avg > was + 5, `${l}: ${avg}`); was = avg; assert.deepEqual(C.foeProfile(c, 3), C.foeProfile(c, 3)); assert.equal(P[0].club, c.teams[1].name); }
  const m = C.LEAGUES.map((L) => TEMPOS[L.tempo].mult); assert.deepEqual(m, [...m].sort((a, b) => b - a));
});
test('career skills never leak into games against other people', () => {
  const c = fresh(); c.level = C.LEVEL_MAX; c.you = cleanProfile({ ...c.you, hitter: { ...c.you.hitter, bonus: { contact: 9, power: 9, speed: 9, eye: 9 } } }, C.points(c)); const boss = C.myProfile(c); assert.ok(sum(cleanProfile(boss, 20).hitter.bonus) > 12);
  const r = new Room('FAIR'), a = { rtt: 0, send() {} }; r.join(a, boss, 't'); assert.ok(sum(r.seats[0].profile.hitter.bonus) <= 6); assert.equal(r.seats[0].profile.club, undefined); r.handle(a, { type: 'settings', tempo: 'major' }); assert.equal(r.settings.tempo, 'pro'); r.close();
  for (const [t, k] of [[HITTER_TYPES, 'hitter'], [PITCHER_TYPES, 'pitcher']]) assert.ok(Object.values(statsFor(t, cleanProfile(boss, 20)[k], boss.look.build)).every((v) => v <= 10));
});
test('over the network: a career game starts at once, against the right club, at the right level', async () => {
  const WS = globalThis.WebSocket, g = await createGame({ port: 0, speed: 60 }), c = fresh(3); c.league = 3; C.startSeason(c);
  for (const home of [true, false]) { const ws = new WS(`ws://127.0.0.1:${g.port}`), log = []; ws.onmessage = (e) => log.push(JSON.parse(e.data)); await new Promise((r) => { ws.onopen = r; });
    ws.send(JSON.stringify({ type: 'career', id: 'g1', league: 3, home, profile: C.myProfile(c), foe: C.foeProfile(c, 2), settings: { map: 'harbor', innings: 1, series: 7, tempo: 'rookie' } })); const until = async (t) => { for (let i = 0; i < 1500; i++) { const m = log.find((x) => x.type === t); if (m) return m; await new Promise((r) => setTimeout(r, 10)); } throw new Error('no ' + t); };
    const s = await until('start'); assert.equal(s.you, home ? 0 : 1); assert.equal(s.career, 'g1'); assert.equal(s.settings.tempo, 'major'); assert.equal(s.settings.innings, 1); assert.equal(s.series, null); assert.equal(s.players[1 - s.you].club, c.teams[2].name); assert.equal(s.players[s.you].club, 'Test Club'); assert.ok(!log.some((x) => x.type === 'lobby')); await until('await'); ws.close(); }
  for (const bad of [{ league: 9 }, { league: 'constructor' }, { league: 1 }]) { const ws = new WS(`ws://127.0.0.1:${g.port}`); await new Promise((r) => { ws.onopen = r; }); ws.send(JSON.stringify({ type: 'career', ...bad })); await new Promise((r) => setTimeout(r, 60)); ws.close(); } assert.ok(g.rooms.size <= 2); g.stop();
});
test('two computers can finish a career game in every league, always with a winner', async () => {
  await Promise.all([0, 1, 2, 3, 4].map((l) => new Promise((done, bad) => { const c = fresh(l + 1); c.league = l; C.startSeason(c); const r = new Room('CARB', { speed: 400 }); r.career = { id: 'x', points: 20 }; Object.assign(r.settings, { tempo: C.LEAGUES[l].tempo, innings: 1 }); const wrap = (p) => { const b = makeBot(r, 400, p), s = b.conn.send; b.conn.send = (m) => { s(m); if (m.type === 'over') { try { assert.ok(m.winner >= 0); assert.equal(m.career, 'x'); r.handle(b.conn, { type: 'rematch' }); assert.equal(r.phase, 'over'); r.close(); done(); } catch (e) { bad(e); } } }; r.join(b.conn, b.profile, null); }; wrap(C.foeProfile(c, 1)); wrap(C.foeProfile(c, 2)); r.start(); })));
});
