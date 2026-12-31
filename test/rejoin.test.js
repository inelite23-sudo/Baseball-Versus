import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { Cup } from '../server/cup.js';
import { makeBot } from '../server/bot.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const person = () => { const c = { rtt: 0, log: [], send(m) { c.log.push(m); }, last: (type) => c.log.filter((m) => m.type === type).at(-1), count: (type) => c.log.filter((m) => m.type === type).length }; return c; };
const duel = async (o = {}) => { const r = new Room('BACK', { speed: 100, away: 300, claim: 80, ...o }), a = person(), b = person(); r.join(a, { name: 'Ann' }, 'ta'); r.join(b, { name: 'Bob' }, 'tb'); r.start(); await wait(70); assert.equal(r.phase, 'await'); return { r, a, b }; };

test('a closed page can come back to a match, a lobby and a finished game', async () => {
  const { r, a, b } = await duel(); r.leave(b, false); const p = a.last('peer'); assert.equal(p.online, false); assert.ok(p.wait > 200 && p.claim > 0); await wait(120);
  const b2 = person(); assert.equal(r.rejoin(b2, 'tb'), 1); assert.equal(b2.last('start').resumed, true); assert.equal(a.last('peer').online, true); await wait(260); assert.equal(r.g.over, false, 'the old timer is gone');
  r.finish(0, 'final'); r.leave(b2, false); const b3 = person(); assert.equal(r.rejoin(b3, 'tb'), 1); assert.equal(b3.last('over').winner, 0); r.handle(a, { type: 'rematch' }); r.handle(b3, { type: 'rematch' }); assert.equal(r.phase, 'lobby'); r.close();
  const l = new Room('LOBB', { away: 100 }), h = person(); l.join(h, {}, 'h'); l.leave(h, false); assert.ok(!l.closed, 'waiting alone in a lobby'); const h2 = person(); assert.equal(l.rejoin(h2, 'h'), 0); assert.ok(h2.last('lobby')); l.leave(h2, false); await wait(140); assert.ok(l.closed, 'an empty lobby is let go in the end');
});
test('the win can be claimed only after a while, and only while the other player is away', async () => {
  const { r, a, b } = await duel(); r.handle(a, { type: 'claim' }); assert.equal(r.g.over, false); r.leave(b, false); r.handle(a, { type: 'claim' }); assert.equal(r.g.over, false, 'too soon'); await wait(100); r.handle(a, { type: 'claim' }); assert.equal(a.last('over').why, 'forfeit'); assert.equal(a.last('over').winner, 0); assert.equal(r.rejoin(person(), 'tb'), -1); r.close();
  const t = await duel(); t.r.leave(t.b, false); await wait(340); assert.equal(t.a.last('over').why, 'forfeit', 'and nobody waits for ever'); t.r.close();
});
test('both players away: each finds the match again, and learns the other is still gone', async () => {
  const { r, a, b } = await duel(); r.leave(a, false); r.leave(b, false); await wait(60); const a2 = person(); assert.equal(r.rejoin(a2, 'ta'), 0); assert.equal(a2.last('peer').online, false); const b2 = person(); assert.equal(r.rejoin(b2, 'tb'), 1); assert.equal(a2.last('peer').online, true); assert.equal(b2.count('peer'), 0); r.nextPitch(); assert.equal(r.phase, 'await'); r.close();
});
test('practice waits for you', async () => {
  const r = new Room('SOLO', { speed: 100, away: 20 }), a = person(), x = makeBot(r, 100); r.join(a, {}, 'ta'); r.join(x.conn, x.profile, null); r.start(); await wait(70); r.leave(a, false); await wait(80); assert.ok(!r.closed); assert.ok(r.rejoin(person(), 'ta') >= 0); r.close();
});
test('tournaments: come back after closing, claim a win, and use the bullpen and emotes', async () => {
  const c = new Cup('CUPB', { speed: 100 }), p = [person(), person()]; c.away = 5000; p.forEach((q, i) => c.join(q, {}, 't' + i)); c.begin(); c.play(c.matches[0]); const R = c.matches[0].room; R.claim = 40; await wait(70);
  const by = (seat) => p.find((q) => q.last('start').you === seat); by(0).log; c.handle(by(0), { type: 'sub', arm: 1 }); assert.equal(R.g.arm[0], 1);
  R.g.strikes = 2; R.throwPitch({ pitch: 'four', x: 0, y: 0.85, charge: 0.8 }); R.g.live.target = [0, 0.85]; R.settle(null); c.handle(by(0), { type: 'emote' }); assert.equal(by(1).count('emote'), 1);
  c.leave(p[0], false); const q = person(); assert.ok(c.rejoin(q, 't0') > 0); assert.equal(q.last('start').resumed, true); c.leave(q, false); await wait(60); c.handle(p[1], { type: 'claim' }); await wait(10); assert.equal(c.phase, 'done'); assert.equal(c.champ, 2); c.close();
});

test('lobby: only the host switches home and away, and stays the host', async () => {
  const r = new Room('SIDE', { speed: 100 }), a = person(), b = person(); r.join(a, { name: 'Ann' }, 'ta'); r.handle(a, { type: 'settings', swap: true }); assert.equal(a.last('lobby').you, 1, 'even before a friend joins'); r.join(b, { name: 'Bob' }, 'tb');
  let l = b.last('lobby'); assert.equal(l.you, 0); assert.equal(l.host, 1); r.handle(b, { type: 'settings', swap: true, innings: 9 }); assert.equal(r.settings.innings, 3); assert.equal(r.seatOf(b), 0); r.handle(a, { type: 'settings', innings: 5 }); assert.equal(r.settings.innings, 5);
  r.handle(b, { type: 'ready', ready: true }); r.handle(a, { type: 'settings', swap: true }); assert.equal(b.last('lobby').players[1].ready, false); r.handle(a, { type: 'settings', swap: true });
  for (const c of [a, b]) r.handle(c, { type: 'ready', ready: true }); await wait(70); assert.equal(r.phase, 'await'); assert.equal(b.last('start').you, 0); r.handle(b, { type: 'pitch', pitch: 'four', x: 0, y: 0.8, charge: 0.8 }); assert.equal(r.phase, 'flight', 'home pitches first');
  r.finish(0, 'final'); for (const c of [a, b]) r.handle(c, { type: 'rematch' }); l = a.last('lobby'); assert.equal(l.you, 0); assert.equal(l.host, 0, 'sides change for the rematch, the host does not'); r.leave(a, true); assert.equal(b.last('lobby').host, b.last('lobby').you, 'the other player takes over'); r.close();
});
test('practice keeps the side you picked, after a single game or a series', async () => {
  for (const series of [1, 3]) { const r = new Room('SOLS', { speed: 100 }), a = person(), x = makeBot(r, 100); r.join(a, {}, 'ta'); r.join(x.conn, x.profile, null); r.handle(a, { type: 'settings', swap: true, series }); assert.equal(r.seatOf(a), 1); r.start();
    for (let i = 0; i < 2 && r.phase !== 'lobby'; i++) { r.finish(r.seatOf(a), 'final'); r.handle(a, { type: 'rematch' }); } assert.equal(r.phase, 'lobby'); assert.equal(r.seatOf(a), 1); assert.equal(a.last('lobby').host, 1); r.close(); }
});
