import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';
import { Cup } from '../server/cup.js';
import { makeBot } from '../server/bot.js';
import { cleanProfile, CELEBRATIONS } from '../shared/data.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const person = () => { const c = { rtt: 0, log: [], send(m) { c.log.push(m); }, last: (type) => c.log.filter((m) => m.type === type).at(-1), count: (type) => c.log.filter((m) => m.type === type).length }; return c; };
function duel(series = 3, speed = 1) { // two people in a match that has just started
  const r = new Room('SERI', { speed, away: 400 }), a = person(), b = person(); r.join(a, { name: 'Ann' }, 'ta'); r.join(b, { name: 'Bob', look: { emote: 'dab' } }, 'tb');
  r.handle(a, { type: 'settings', series }); r.handle(b, { type: 'settings', series: 7 }); r.handle(a, { type: 'settings', series: 4 }); r.handle(a, { type: 'ready', ready: true }); r.handle(b, { type: 'ready', ready: true }); return { r, a, b };
}
const both = (r, a, b) => { r.handle(a, { type: 'rematch' }); r.handle(b, { type: 'rematch' }); };

test('series: wins follow the players as home and away swap, and it stops as soon as it is decided', () => {
  const { r, a, b } = duel(3); assert.equal(r.settings.series, 3); assert.deepEqual(a.last('start').series, { best: 3, wins: [0, 0], lines: [[], []], done: false });
  r.g.score = [2, 1]; r.finish(0, 'final'); let o = a.last('over'); assert.equal(o.series.done, false); assert.deepEqual(o.series.wins, [1, 0]); assert.ok(o.ms > 0);
  r.handle(a, { type: 'rematch' }); assert.equal(r.phase, 'over', 'waits for both'); r.handle(b, { type: 'rematch' });
  assert.equal(r.phase, 'intro'); assert.equal(a.last('start').you, 1, 'home and away swap'); assert.deepEqual(a.last('start').series.wins, [0, 1]); assert.deepEqual(a.last('start').series.lines, [[1], [2]]);
  r.g.score = [4, 0]; r.finish(0, 'final'); assert.deepEqual(b.last('over').series.wins, [1, 1]); both(r, a, b); // Bob levels it
  assert.equal(a.last('start').you, 0); r.g.score = [5, 3]; r.finish(0, 'final'); o = b.last('over'); assert.equal(o.series.done, true); assert.deepEqual(o.series.wins, [2, 1]); assert.deepEqual(o.series.lines, [[2, 0, 5], [1, 4, 3]]);
  both(r, a, b); assert.equal(r.phase, 'lobby'); r.close();
});
test('series: a sweep ends early, ties are broken, and a single game is unchanged', () => {
  const { r, a, b } = duel(5); for (let i = 0; i < 3; i++) { const me = r.seatOf(a); r.g.stats[me].hits = 3; r.finish(-1, 'final'); assert.equal(a.last('over').why, 'hits'); assert.equal(a.last('over').winner, me); if (i < 2) both(r, a, b); }
  assert.equal(a.last('over').series.done, true); assert.equal(Math.max(...a.last('over').series.wins), 3); r.close();
  const one = duel(1); one.r.finish(-1, 'final'); assert.equal(one.a.last('over').winner, -1, 'single games can still tie'); assert.equal(one.a.last('over').series, null); both(one.r, one.a, one.b); assert.equal(one.r.phase, 'lobby'); one.r.close();
});
test('series: the next game starts by itself, a dropped player can return between games, and leaving loses the series', async () => {
  const { r, a, b } = duel(3, 100); r.finish(0, 'final'); r.leave(b, false); assert.equal(r.closed, undefined); const b2 = person(); assert.equal(r.rejoin(b2, 'tb'), 1); assert.equal(b2.last('over').series.done, false);
  await wait(330); assert.equal(a.count('start'), 2); assert.equal(b2.last('start').you, 0);
  r.finish(0, 'final'); r.leave(b2, false); both(r, a, b2); r.nextGame(); await wait(520); // away past the limit, across a change of seats
  assert.equal(a.last('over').why, 'forfeit'); assert.equal(a.last('over').series.done, true); assert.equal(a.last('over').winner, a.last('start').you); r.close();
  const q = duel(3); q.r.finish(0, 'final'); q.r.leave(q.b, true); const o = q.a.last('over'); assert.equal(o.why, 'forfeit'); assert.equal(o.winner, 0); assert.equal(o.series.done, true); q.r.close();
});
test('emotes: only the pitcher, only after a strikeout, and only once', async () => {
  const { r, a, b } = duel(1, 100); await wait(80); assert.equal(r.phase, 'await'); r.handle(a, { type: 'emote' }); assert.equal(a.count('emote'), 0);
  r.g.strikes = 2; r.throwPitch({ pitch: 'four', x: 0, y: 0.85, charge: 0.8 }); r.g.live.target = [0, 0.85]; r.settle(null); assert.equal(a.last('result').k, true);
  r.handle(b, { type: 'emote' }); assert.equal(a.count('emote'), 0, 'not the hitter'); r.handle(a, { type: 'emote' }); r.handle(a, { type: 'emote' }); assert.equal(b.count('emote'), 1); assert.ok(CELEBRATIONS[b.last('emote').id]);
  const n = a.count('await'); r.handle(a, { type: 'skip' }); assert.equal(a.count('await'), n, 'the pitcher cannot skip it'); r.handle(b, { type: 'skip' }); assert.equal(a.count('await'), n + 1); await wait(70); assert.equal(a.count('await'), n + 1, 'play goes on once'); r.close();
  assert.equal(cleanProfile({ look: { emote: '__proto__' } }).look.emote, 'bow'); assert.equal(cleanProfile({ look: { emote: 'surf' } }).look.emote, 'surf');
});
test('the computer shows off after some strikeouts, but not all', async () => {
  let emotes = 0; const rooms = Array.from({ length: 24 }, () => { const r = new Room('E', { speed: 10 }), a = person(), b = makeBot(r, 10), send = b.conn.send; b.conn.send = (m) => { if (m.type === 'emote') emotes++; send(m); }; r.join(b.conn, b.profile, 'b'); r.join(a, {}, 'a'); r.start(); r.clearTimers(); r.nextPitch(); r.g.strikes = 2; r.throwPitch({ pitch: 'four', x: 0, y: 0.85, charge: 0.8 }); r.g.live.target = [0, 0.85]; r.settle(null); return r; });
  await wait(260); rooms.forEach((r) => r.close()); assert.ok(emotes > 0 && emotes < 24, `${emotes} of 24`);
});
test('computers play whole series, and tournaments ignore the setting', async () => {
  await Promise.all([3, 5, 7].map((series) => new Promise((ok, no) => {
    const r = new Room('B', { speed: 400 }), x = makeBot(r, 400), y = makeBot(r, 400), send = x.conn.send; const t = setTimeout(() => no(new Error('series never ended')), 50000);
    x.conn.send = (m) => { send(m); if (m.type === 'over' && m.series.done) { clearTimeout(t); try { assert.equal(Math.max(...m.series.wins), (series + 1) / 2); assert.equal(m.series.lines[0].length, m.series.wins[0] + m.series.wins[1]); r.close(); ok(); } catch (e) { r.close(); no(e); } } };
    Object.assign(r.settings, { series, innings: 1 }); r.join(x.conn, x.profile, 'x'); r.join(y.conn, y.profile, 'y');
  })));
  const c = new Cup('CUPS', { speed: 50 }), p = [person(), person()]; p.forEach((q, i) => c.join(q, {}, 't' + i)); c.settings.series = 7; c.begin(); c.play(c.matches[0]); assert.equal(c.matches[0].room.set.best, 1); c.matches[0].room.finish(0, 'final'); assert.equal(c.phase, 'done'); c.close();
});
