import test from 'node:test';
import assert from 'node:assert/strict';
import { Cup, draw } from '../server/cup.js';
import { makeBot } from '../server/bot.js';
import { DEFAULT_PROFILE } from '../shared/data.js';
import { WebSocket } from '../server/vendor/ws/wrapper.mjs';
import { createGame } from '../server/index.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000, what = 'timed out') => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(what); await wait(4); } };
// players driven by the computer opponent, each remembering what they were sent
function field(n, speed = 400) {
  const cup = new Cup('CUPS', { speed }), men = Array.from({ length: n }, (_, i) => { const own = () => cup.members.find((p) => p.id === i + 1)?.play?.room, desk = { handle: (c, m) => cup.handle(c, m), get settings() { return cup.settings; }, get seats() { return own()?.seats || []; }, men: () => own()?.men() || [DEFAULT_PROFILE, DEFAULT_PROFILE], legs: (i) => own()?.legs(i) || [5, 5, 5], get g() { return own()?.g || { pitcher: -1, balls: 0, strikes: 0 }; } }, b = makeBot(desk, speed), log = [], send = b.conn.send; b.conn.send = (m) => { log.push(m); send.call(b.conn, m); }; b.conn.closeBot = null; cup.join(b.conn, b.profile, `t${i}`); return { conn: b.conn, log, id: i + 1, last: (t) => log.findLast((m) => m.type === t) }; });
  return { cup, men };
}
const legal = (cup, n) => {
  assert.equal(cup.phase, 'done'); assert.ok(cup.by(cup.champ)); const real = cup.matches.filter((m) => m.why !== 'bye'); assert.equal(real.length, n - 1, 'everyone but the champion loses once');
  const lost = real.map((m) => (m.w === m.a ? m.b : m.a)); assert.equal(new Set(lost).size, n - 1); assert.ok(!lost.includes(cup.champ));
  for (const m of cup.matches) assert.ok(m.state === 'done' && (m.w === m.a || m.w === m.b) && m.room === null);
};

test('the draw has a place for everyone and no empty match', () => {
  for (let n = 2; n <= 12; n++) { const d = draw(n); assert.deepEqual(d.filter((x) => x !== null).sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i)); for (let i = 0; i < d.length; i += 2) assert.ok(d[i] !== null || d[i + 1] !== null); }
});
test('tournaments of 2 to 12 players finish with one champion', async () => {
  await Promise.all([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(async (n) => {
    const { cup, men } = field(n); cup.handle(men[0].conn, { type: 'settings', innings: 1, tempo: 'pro' });
    cup.handle(men[1].conn, { type: 'begin' }); assert.equal(cup.phase, 'lobby', 'only the host starts it'); cup.handle(men[0].conn, { type: 'begin' });
    assert.ok(cup.refuse()); await until(() => cup.phase === 'done', 45000, `${n} players never finished`); await wait(5); legal(cup, n);
    for (const p of men) { const c = p.last('cup'); assert.equal(c.champ, cup.champ); assert.ok(JSON.stringify(c).length < 9000); assert.ok(!JSON.stringify(c).includes('"t0"'), 'no private tokens are sent'); }
    cup.handle(men[0].conn, { type: 'again' }); assert.equal(cup.phase, 'lobby'); assert.equal(cup.members.length, n); cup.close();
  }));
});
test('leaving a tournament: opponents move on, wherever it happens', async () => {
  const { cup, men } = field(8), man = (id) => men[id - 1]; cup.handle(men[0].conn, { type: 'settings', innings: 1 }); cup.handle(men[0].conn, { type: 'begin' });
  cup.leave(men[0].conn, true); assert.equal(cup.host, 2, 'a new host takes over'); const early = cup.matches.find((m) => m.a === 1 || m.b === 1); assert.equal(early.why, 'walkover'); // before the match
  await until(() => cup.matches.some((m) => m.state === 'live')); const live = cup.matches.find((m) => m.state === 'live'), quit = live.a; cup.leave(man(quit).conn, true); assert.equal(live.w, live.b); assert.equal(live.why, 'forfeit'); // in the middle of one
  assert.equal(man(live.b).last('over').why, 'forfeit');
  await until(() => cup.phase === 'done', 30000); assert.ok(![1, quit].includes(cup.champ)); for (const p of men) cup.leave(p.conn, true); assert.ok(cup.closed);
});
test('dropping out and coming back mid-match, and with both players away', async () => {
  const { cup, men } = field(3, 60); cup.away = 250; cup.handle(men[0].conn, { type: 'settings', innings: 3 }); cup.handle(men[0].conn, { type: 'begin' });
  await until(() => cup.matches.some((m) => m.state === 'live')); const m = cup.matches.find((x) => x.state === 'live'), A = men[m.a - 1], B = men[m.b - 1];
  cup.leave(A.conn, false); assert.equal(m.state, 'live'); assert.equal(B.last('peer').online, false); await wait(60); A.log.length = 0; const at = cup.rejoin(A.conn, `t${m.a - 1}`); assert.equal(at, m.a); assert.equal(A.last('cup').fresh, true); assert.equal(A.last('start').resumed, true);
  assert.equal(cup.rejoin(A.conn, 'wrong'), -1); cup.leave(A.conn, false); cup.leave(B.conn, false); await wait(20); assert.equal(m.state, 'live');
  await until(() => m.state === 'done', 2000); assert.equal(m.w, m.b, 'the first to run out of time loses'); assert.ok(cup.matches.at(-1).state !== 'wait'); cup.close();
});
test('spectators see every play but cannot touch the match', async () => {
  const { cup, men } = field(3, 200); cup.handle(men[0].conn, { type: 'settings', innings: 1 }); cup.handle(men[0].conn, { type: 'begin' });
  await until(() => cup.matches.some((m) => m.state === 'live')); const m = cup.matches.find((x) => x.state === 'live'), W = men.find((p) => p.id !== m.a && p.id !== m.b), A = men[m.a - 1]; W.log.length = 0;
  cup.handle(W.conn, { type: 'watch', match: m.id }); assert.equal(W.last('start').watch, true); const n = m.room.g.pitchId; cup.handle(W.conn, { type: 'pitch', pitch: 'four', x: 0, y: 1 }); assert.equal(m.room.g.pitchId, n);
  await until(() => m.state === 'done', 30000); const got = (p, t) => p.log.filter((x) => x.type === t).map((x) => x.id); assert.ok(got(W, 'result').length > 3); assert.deepEqual(got(W, 'result'), got(A, 'result').slice(-got(W, 'result').length)); assert.equal(got(W, 'pitch').length, got(W, 'result').length); assert.equal(W.last('over').winner, A.last('over').winner);
  await until(() => cup.phase === 'done', 30000); assert.ok(W.log.filter((x) => x.type === 'start').at(-1).watch === undefined, 'their own final replaced the show'); cup.close();
});
test('ties are broken, and settings are checked', () => {
  const { cup, men } = field(2); cup.handle(men[0].conn, { type: 'settings', map: '__proto__', weather: 'snow', innings: 99 }); assert.equal(cup.settings.map, 'ringside'); assert.equal(cup.settings.weather, 'snow'); assert.equal(cup.settings.innings, 3);
  cup.begin(); const m = cup.matches[0]; cup.play(m); const r = m.room; r.g.stats[1].hits = 3; r.finish(-1, 'final'); assert.equal(m.w, m.b); assert.equal(men[0].last('over').why, 'hits'); cup.close();
});
test('over the network: twelve join one code, a thirteenth is turned away', async () => {
  const game = await createGame({ port: 0, speed: 50 }), all = [];
  const open = () => new Promise((ok) => { const ws = new WebSocket(`ws://localhost:${game.port}`), c = { ws, log: [], say: (m) => ws.send(JSON.stringify(m)), last: (t) => c.log.findLast((m) => m.type === t) }; ws.on('message', (d) => c.log.push(JSON.parse(d))); ws.on('open', () => ok(c)); all.push(c); });
  const host = await open(); host.say({ type: 'tourney', profile: { name: 'Host' } }); await until(() => host.last('cup')); const code = host.last('cup').code;
  for (let i = 0; i < 11; i++) { const c = await open(); c.say({ type: 'join', code, profile: { name: `P${i}` } }); await until(() => c.last('cup')); }
  const late = await open(); late.say({ type: 'join', code }); await until(() => late.last('error')); assert.match(late.last('error').text, /full/);
  host.say({ type: 'begin' }); const on = () => all.slice(0, 12).filter((c) => c.last('start')); await until(() => on().length === 8); // the other four skip round one late.say({ type: 'join', code }); await until(() => /started/.test(late.last('error').text));
  const quit = on()[0], token = quit.last('joined').token; quit.ws.close(); await wait(50); const back = await open(); back.say({ type: 'rejoin', code, token }); await until(() => back.last('start')); assert.equal(back.last('start').resumed, true);
  all.forEach((c) => c.say({ type: 'leave' })); await until(() => game.rooms.size === 0); game.stop();
});
