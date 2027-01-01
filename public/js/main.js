// Screens, controls and the connection. Drawing the world is engine.js; the rules live on the server.
import { Engine } from './engine.js';
import { sfx, crowd, unlock, toggleSound, soundOn, toggleMusic, musicPlaying, songName, nextSong, setMood } from './audio.js';
import { careerMode } from './career.js';
import * as D from '/shared/data.js';
import * as T from '/shared/traits.js';
import * as K from '/shared/parks.js';
import { ZONE, SWING_LEAD, swingRadius, sweetSpot, breakOf, pitchPos, stealer, PICKOFFS } from '/shared/physics.js';

const $ = (s) => document.querySelector(s), ui = $('#ui'), hud = $('#hud'), modal = $('#modal'), over = $('#over'), view = $('#view');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// h('div.card', {onclick, ...}, children) builds elements; text is always inserted as text, never as HTML
function h(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); /* not e[k]: there a handler returning false would cancel the key press */ else if (k === 'css') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat(9).filter((c) => c != null && c !== false)); return e;
}
// Phones and tablets get on-screen buttons and drag-to-aim. A laptop with both switches to whichever was used last.
const touch = () => document.body.classList.contains('touch'), setTouch = (on) => { if (on !== touch()) { document.body.classList.toggle('touch', on); if (G) renderHud(); } };
document.body.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
const small = () => touch() && matchMedia('(max-width:640px),(max-height:500px)').matches; // a phone: fewer words, and the rarely used things folded away
// long rows of choices scroll sideways on a phone, so bring the chosen one into view
const tuck = () => { if (small()) for (const r of ui.querySelectorAll('.chips')) { const on = r.querySelector('[aria-pressed=true]'); if (on && r.scrollWidth > r.clientWidth + 4) r.scrollLeft = on.offsetLeft - r.offsetLeft - (r.clientWidth - on.offsetWidth) / 2; } };
const pressed = (v) => ({ 'aria-pressed': String(!!v) });

let engine; try { engine = new Engine(view); } catch (e) { document.body.prepend(h('div.box', { css: { position: 'fixed', inset: '20% 10% auto', 'z-index': 9 } }, h('h2', {}, 'No 3D graphics'), h('p', {}, 'This browser could not start WebGL. Turn on hardware acceleration in its settings, or try Chrome, Edge or Firefox.'))); throw e; }
let profile; try { profile = D.cleanProfile(JSON.parse(localStorage.getItem('bv-profile')) || D.DEFAULT_PROFILE); } catch { profile = D.cleanProfile(D.DEFAULT_PROFILE); }
const saveProfile = () => { if (career.on) return career.keep(profile); localStorage.setItem('bv-profile', JSON.stringify(profile)); send({ type: 'profile', profile }); };

// ---------- connection ----------
let ws, heard = 0, queue = [], rtt = 0, wantClosed = false, retry = 0;
// Your seat is remembered twice: for this tab, and on this device, so closing the page by accident does not cost you the match.
const read = (store, k) => { try { return JSON.parse(store.getItem(k)); } catch { return null; } };
const session = {
  get: () => read(sessionStorage, 'bv-session'), saved: () => read(localStorage, 'bv-seat'),
  set(s) { const old = this.get(); if (s) { sessionStorage.setItem('bv-session', JSON.stringify(s)); localStorage.setItem('bv-seat', JSON.stringify(s)); } else { sessionStorage.removeItem('bv-session'); if (old && this.saved()?.token === old.token) localStorage.removeItem('bv-seat'); } },
};
// Two tabs in one browser can play each other, so before taking a remembered seat, ask whether another open tab is using it.
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('bv-seat') : null;
if (tabs) tabs.onmessage = (e) => { if (e.data.ask && e.data.ask === session.get()?.token) tabs.postMessage({ mine: e.data.ask }); };
const inUse = (token) => new Promise((ok) => { if (!tabs) return ok(false); const hear = (e) => { if (e.data.mine === token) done(true); }, done = (v) => { tabs.removeEventListener('message', hear); clearTimeout(t); ok(v); }, t = setTimeout(done, 300, false); tabs.addEventListener('message', hear); tabs.postMessage({ ask: token }); });
let back = null; // set while returning to a seat after the page was closed: { join: the invite code to fall back on }
function send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else if (['create', 'join', 'quick', 'solo', 'tourney', 'career'].includes(m.type)) { queue = [m]; connect(); } }
function connect() {
  if (ws && ws.readyState < 2) return; ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { retry = 0; const s = session.get(); if (s && !queue.length) ws.send(JSON.stringify({ type: 'rejoin', ...s })); queue.forEach((m) => ws.send(JSON.stringify(m))); queue = []; ping(); };
  ws.onmessage = (e) => { heard = performance.now(); const m = JSON.parse(e.data); on[m.type]?.(m); };
  ws.onclose = (e) => { if (e.code === 4000) return toast('This match was opened in another tab.'); if (session.get() || queue.length) { if (retry++ < 45) { toast('Connection lost. Reconnecting…'); setTimeout(connect, Math.min(4000, 400 * retry)); } else { sessionStorage.removeItem('bv-session'); toast('Could not reach the game server. Reload the page to try again.'); home(); } } };
}
function ping() { if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'ping', t: performance.now(), rtt })); }
setInterval(ping, 2500);

// ---------- state ----------
let G = null, lobby = null, cup = null, screen = 'home';
const table = () => lobby || cup, isHost = () => (lobby ? lobby.you === lobby.host : !!cup && cup.phase === 'lobby' && cup.you === cup.host), showTable = () => (lobby ? showLobby() : showCup());
const names = () => G.players.map((p) => p.club || p.name), pitching = () => G.state.pitcher === G.you, otherName = () => names()[1 - G.you];
const on = {
  pong(m) { const r = performance.now() - m.t; rtt = rtt ? rtt * 0.7 + r * 0.3 : r; },
  joined(m) { session.set({ code: m.code, token: m.token }); },
  gone() { session.set(null); const b = back; back = null; if (b?.join) return send({ type: 'join', code: b.join, profile }); if (b) return toast('Your last match ended while you were away.'); if (G?.career) { G = null; career.open('season'); return toast('The game server restarted, so that game does not count. You can play it again.'); } if (G || screen === 'lobby') { toast(cup ? 'That tournament has ended.' : 'That match has ended.'); cup = lobby = null; home(); } },
  error(m) { toast(m.text); if (!table()) session.set(null); },
  lobby(m) { welcome(); if (lobby && ['locker', 'builder'].includes(screen)) { lobby = m; return; } const fresh = screen !== 'lobby'; if (lobby && m.players.filter(Boolean).length > lobby.players.filter(Boolean).length && !fresh) sfx.hit(); lobby = m; G = null; if (fresh) engine.clearCast(); if (engine.setPark(m.settings) || fresh) engine.setMode('tour'); showLobby(); },
  cup(m) {
    welcome();
    const was = cup, first = !was || was.code !== m.code, up = nextUp(m), before = was && nextUp(was); cup = { ...m, at: performance.now() }; lobby = null; if (m.fresh) G = null;
    if (was && m.phase === 'lobby' && m.players.length > was.players.length) sfx.hit();
    if (up && up.id !== before?.id && (G || ['locker', 'builder'].includes(screen))) { toast('Your next match starts soon.'); if (G?.watch) renderHud(); }
    if (G || (['locker', 'builder'].includes(screen) && !first)) return; const fresh = screen !== 'lobby' || first; if (fresh) engine.clearCast(); if (engine.setPark(m.settings) || fresh) engine.setMode('tour'); if (m.phase === 'done' && was && was.phase !== 'done') { sfx.hr(); crowd(1); } showCup();
  },
  start(m) {
    welcome();
    clearTimeout(buildT); engine.setShift(); draft = null;
    G = { career: m.career, watch: !!m.watch, you: m.you, players: m.players, settings: m.settings, series: m.series, state: m.state, men: D.facing(m.players, m.state), phase: 'intro', pick: 0, marks: [], aim: [0, 0.85] }; screen = 'game'; ui.replaceChildren(); modal.hidden = true;
    engine.setPark(m.settings); engine.setCast(m.players, m.state); engine.setMode(m.resumed ? myView() : 'tour'); buildHud(); if (!m.resumed) { sfx.start(); crowd(0.7); const day = m.career && career.game(); banner(day ? day.title : K.parkFor(m.settings).name, day ? `${names()[1]} at ${names()[0]}${day.series ? ` · You ${day.series.me}, them ${day.series.them}` : ''}` : m.series ? `Game ${m.series.lines[0].length + 1} of ${m.series.best} · ${standing(m.series)}` : `${names()[1]} at ${names()[0]}`, { long: true }); setTimeout(() => G && engine.setMode(myView()), 2700); }
  },
  await(m) { if (!G) return; if (G.watch) G.you = 1 - m.state.pitcher; endFight(); clearTimeout(G.reveal); clearTimeout(G.cardT); H.swing.hidden = true; const newBatter = m.state.balls + m.state.strikes === 0; if (newBatter) G.marks = []; field(m.state); Object.assign(G, { state: m.state, phase: 'await', steal: false, pitch: null, swung: false, gloat: false, charge: null, power: null, deadline: performance.now() + m.clock }); engine.resetPitch(m.state); engine.setMode(myView()); renderHud(); },
  steal(m) { if (!G) return; G.steal = m.on; renderHud(); },
  pickoff(m) {
    if (!G) return; if (G.pen) closePen(); G.charge = G.power = null; G.phase = 'result'; G.res = null; G.steal = false; G.state.throws = m.state.throws; renderHud(); const s = engine.pickoff(m), base = BASE[m.from];
    G.reveal = setTimeout(() => { if (!G) return; G.state = m.state; engine.setState(m.state); renderHud(); const mine = m.out === pitching() || G.watch; if (m.out) { sfx.out(); crowd(0.8); } else sfx.ball(); banner(m.out ? 'Picked off' : m.wild ? 'Error' : 'Back in time', m.out ? `Caught leaning off ${base}` : m.wild ? `The throw gets away. Runner takes ${BASE[m.from + 1]}` : `Runner is safe at ${base}`, { color: m.out ? (mine ? '#ffc44d' : '#ff5436') : '#6fe08c' }); }, (s + 0.15) * 1000);
  },
  sub(m) { // a new pitcher comes in from the bullpen
    if (!G) return; if (G.pen) closePen(); on.await(m); const p = G.men[m.seat]; sfx.arm(); crowd(0.6); engine.map.park.cheer(1); banner(m.seat === G.you ? 'New pitcher' : 'Pitching change', `Now pitching: ${p.name} (${D.PITCHER_TYPES[p.pitcher.type].name})`, { long: true, color: p.look.primary });
  },
  power(m) { if (!G) return; G.players[m.seat].power = m.power; renderHud(); },
  armed(m) { if (!G) return; G.state.armed[m.seat] = true; sfx.arm(); const p = G.men[m.seat]; banner(D.powerOf(G.players[m.seat], p, G.state.pitcher === m.seat ? 'pitcher' : 'hitter').name, `${p.name} is charged up`, { color: p.look.glow }); renderHud(); },
  pitch(m) { if (!G) return; if (G.pen) closePen(); Object.assign(G, { phase: 'flight', pitch: m, swung: false, charge: null, res: null }); G.state.energy = m.energy; G.state.stamina = m.stamina; G.state.armed = [false, false]; engine.res = null; engine.startPitch(m, !pitching()); renderHud(); if (pitching() && m.pitch.perfect) sfx.ace(m.hot); },
  result(m) {
    if (!G) return; G.res = m; G.shown = G.gloat = false; engine.result(m); G.phase = 'result'; renderHud();
    const p = G.pitch?.pitch, wait = p ? Math.max(0, p.T + 0.1 - engine.pitchT()) : 0, P = m.play, d = m.kind === 'play' ? wait + (P.relay || P.outAt || P.off || P.tagOut ? (P.relay?.arrive ?? P.arrive) + 0.1 : P.tags ? P.time + Math.max(...Object.values(P.tags)) : P.time + (P.bases || !P.arrive ? 0.1 : 0.5)) : m.kind === 'foul' ? wait + 0.35 : wait;
    G.reveal = setTimeout(() => reveal(m), d * 1000); if (m.read) G.cardT = setTimeout(() => swingCard(m), wait * 1000);
  },
  emote(m) { if (!G || G.phase !== 'result') return; clearTimeout(G.cardT); H.swing.hidden = true; G.gloat = true; $('#banner').className = ''; engine.gloat(m.id); toast(`${G.men[m.seat].name}: ${D.CELEBRATIONS[m.id].name}`); renderHud(); },
  charge(m) {
    if (!G) return; H.swing.hidden = true; G.phase = 'charge'; const mine = m.seat === G.you && !G.watch; if (!mine) return banner('Uh oh', G.watch ? `${names()[m.seat]} is staring down the mound` : `${otherName()} is staring you down`, { long: true, color: '#ff5436' });
    const left = h('i', { css: { width: '100%' } }), say = (go) => () => { sfx.click(); send({ type: 'charge', go }); endFight(); };
    H.ask?.remove(); hud.append((H.ask = h('div.ask', {}, h('h3', {}, 'That one hurt'), h('p', {}, 'First base is yours either way. Win the fight for energy and a rattled pitcher. Lose it and you’ll be the one seeing stars.'), h('div.acts', {}, h('button.btn.go', { onclick: say(true) }, 'Charge the mound (F)'), h('button.btn', { onclick: say(false) }, 'Take your base')), h('div.meter', {}, left)))); void left.offsetWidth; left.style.transition = `width ${m.ms}ms linear`; left.style.width = '0%';
  },
  charged(m) { if (!G) return; endFight(); if (!m.go) { engine.bean = 0; engine.sendRunners(engine.walkMoves || [], null); if (pitching() || G.watch) banner('No fight today', `${G.watch ? names()[G.you] : otherName()} jogs to first`); } },
  brawl(m) {
    if (!G) return; endFight(); G.phase = 'brawl'; engine.startBrawl(m.intro); renderHud(); if (m.intro) banner(G.watch ? 'It’s a brawl' : pitching() ? 'Here they come' : 'Go get ’em', 'Both benches clear', { long: true, color: '#ff5436' });
    const bar = (i, r) => { const f = h('i', { css: { width: '100%' } }); H['hp' + i] = f; return h('div.hp' + (r ? '.r' : ''), {}, h('b', {}, G.men[i].name), h('div', {}, f)); }, P = G.state.pitcher;
    hud.append((H.fight = h('div.fight', {}, h('div.bars', {}, bar(1 - P), (H.bell = h('span', {}, '')), bar(P, true)), G.watch ? h('div.keys', {}) : touch() ? h('div.keys.pad3', {}, fistBtn('jab', 'Jab', 'Fast'), fistBtn('hook', 'Haymaker', 'Breaks a block'), fistBtn('block', 'Block', 'Hold')) : h('div.keys', {}, h('span', {}, h('kbd', {}, 'Left click'), 'Jab. Fast, stops a haymaker.'), h('span', {}, h('kbd', {}, 'Right click'), 'Haymaker. Slow, breaks a block.'), h('span', {}, h('kbd', {}, 'Hold Space'), 'Block. Makes jabs bounce off.'))))); if (m.hp) setHp(m.hp);
  },
  fight(m) { if (!G) return; engine.fightMove(m); if (m.act === 'bell') { G.bell = performance.now() + m.ms; banner('Fight', '', { color: '#ffc44d' }); } if (m.hp) setHp(m.hp); },
  fought(m) {
    if (!G) return; G.state = m.state; G.phase = 'result'; G.bell = 0; H.bell && (H.bell.textContent = ''); H.fight?.querySelector('.keys').remove(); setHp(m.hp); engine.endBrawl(m.winner); const won = m.winner === G.you; setTimeout(() => { if (!G) return; if (G.watch) { sfx.hr(); return banner(m.winner < 0 ? 'Broken up' : 'Knockout', m.winner < 0 ? 'The umpire has seen enough' : `${names()[m.winner]} wins the fight`, { long: true, color: '#ffc44d' }); } won ? sfx.hr() : sfx.out(); banner(m.winner < 0 ? 'Broken up' : won ? 'Knockout' : 'You got rocked', m.winner < 0 ? 'The umpire has seen enough' : won ? `+40 power-up energy. ${otherName()} is dazed.` : `You are dazed for a few pitches${pitching() ? ' and your arm is sore' : ''}.`, { long: true, color: won ? '#ffc44d' : m.winner < 0 ? '#f6ecd8' : '#ff5436' }); }, 700); renderHud();
  },
  switch(m) { if (!G) return; endFight(); if (G.res?.capped) toast('Eight runs in. That half-inning is over.'); G.state = m.state; if (G.watch) G.you = 1 - m.state.pitcher; field(m.state); G.phase = 'switch'; G.marks = []; engine.setCast(G.players, m.state); engine.setMode('tour'); renderHud(); const me = pitching(); banner(m.extra ? 'Extra innings' : G.watch ? `${names()[G.you]} hits` : me ? 'You pitch' : 'You hit', m.extra && G.watch ? 'A runner starts on second.' : m.extra ? `${me ? 'You pitch' : 'You hit'}. A runner starts on second.` : `${m.state.top ? 'Top' : 'Bottom'} of inning ${m.state.inning}`, { long: true }); },
  peer(m) { if (m.left) { if (G) G.left = true; toast('Your opponent left.'); const b = $('#again'); if (b) { b.disabled = true; b.textContent = 'Opponent left'; } } else { const card = !m.online && G && G.phase !== 'over'; if (!card) toast(m.online ? 'Your opponent is back.' : 'Your opponent dropped. Their spot is being held.'); awayCard(card ? m : null); } },
  over(m) { if (!G) return; awayCard(null); endFight(); clearTimeout(G.reveal); G.state = m.state; G.phase = 'over'; G.series = m.series; if (m.career && !G.pay) G.pay = career.over(m, G.you); $('#banner').className = ''; engine.setMode('tour'); engine.setState(m.state); hud.hidden = true; const won = m.winner === G.you; if (won || G.watch) sfx.hr(); else sfx.out(); crowd(1); engine.map.park.cheer(2); showOver(m, won); },
  rematch(m) { if (G && m.seat !== G.you) toast(G.series && !G.series.done ? `${otherName()} is ready for the next game.` : `${otherName()} wants a rematch.`); },
};
const welcome = () => { if (back) { back = null; toast('Welcome back. You have your spot again.'); } };
// While the other player is away: how long their spot is held, and after a while the choice to take the win
function awayCard(m) {
  clearTimeout(awayCard.t); H.away?.remove(); H.away = null; if (!m) return; const end = performance.now() + m.wait, b = h('button.btn.go', { hidden: m.claim > 0, onclick: () => { sfx.click(); send({ type: 'claim' }); } }, 'Take the win');
  hud.append((H.away = h('div.away', { role: 'status' }, h('div', {}, h('b', {}, `${otherName()} dropped`), h('span', {}, 'Holding their spot for ', h('span', { 'data-due': end }, inSecs(m.wait)))), b))); awayCard.t = setTimeout(() => { b.hidden = false; }, m.claim);
}
// how a series stands, from your side
function standing(S) { const [a, b] = [S.wins[G.you], S.wins[1 - G.you]]; return a === b ? `Tied ${a} to ${b}` : a > b ? `You ${S.done ? 'won' : 'lead'} ${a} to ${b}` : `${otherName()} ${S.done ? 'won' : 'leads'} ${b} to ${a}`; }
function setHp(hp) { [0, 1].forEach((i) => H['hp' + i] && (H['hp' + i].style.width = hp[i] + '%')); }
function endFight() { H.ask?.remove(); H.fight?.remove(); H.ask = H.fight = null; if (G) { G.bell = 0; G.block = false; } }
const press = (e, down, up) => { e.addEventListener('pointerdown', (v) => { v.preventDefault(); try { e.setPointerCapture(v.pointerId); } catch { /* already lifted */ } e.classList.add('down'); down(v); }); for (const k of ['pointerup', 'pointercancel']) e.addEventListener(k, (v) => { e.classList.remove('down'); if (up) up(v); }); return e; };
const fistBtn = (act, name, sub) => press(h('button', {}, h('b', {}, name), h('small', {}, sub)), () => { if (act === 'block' && G) G.block = true; punch(act); }, act === 'block' && (() => { if (G) G.block = false; punch('drop'); }));
const punch = (act) => { if (!G?.watch && G?.phase === 'brawl' && G.bell) send({ type: 'punch', act }); };
// who is pitching and who is up, from here on
function field(state) { const was = G.men?.[G.you]; G.men = D.facing(G.players, state); if (state.pitcher === G.you && G.men[G.you] !== was) G.pick = 0; }
const myView = () => (pitching() ? 'pitch' : 'bat');

// After every swing: when you swung, where the ball met your ring, and how hard it left. Both players see it.
const GRADE = { Perfect: '#ffc44d', Good: '#6fe08c', Early: '#f6ecd8', Late: '#f6ecd8', Okay: '#f6ecd8' };
function swingCard(m) {
  if (!G) return; const r = m.read, [x, y] = r.at, word = (w) => h('b', { css: { color: GRADE[w] || '#ff5436' } }, w), pic = h('div.pic');
  pic.innerHTML = `<svg viewBox="-120 -84 240 168" aria-hidden="true"><ellipse rx="72" ry="50" fill="rgba(102,203,255,.14)" stroke="#66cbff" stroke-width="4"/><ellipse rx="21.6" ry="15" fill="none" stroke="#ffc44d" stroke-width="3" stroke-dasharray="6 4"/><circle cx="${+x * 72}" cy="${+y * -50}" r="9" fill="#fff" stroke="#ff5436" stroke-width="3"/></svg>`;
  H.swing.className = 'swing' + (r.pp ? ' pp' : ''); H.swing.hidden = false;
  H.swing.replaceChildren(h('div.gr', {}, word(m.timing), h('i', {}, '/'), word(r.touch)), h('div.tm', {}, h('span', {}, 'Early'), h('div', {}, h('i', { css: { left: `${50 + Math.max(-1.1, Math.min(1.1, r.tn)) * 42}%` } })), h('span', {}, 'Late')), pic, h('p', {}, r.ev != null ? `${r.ev} mph · ${r.la}° launch` : `${Math.abs(m.dt)} ms ${m.dt < 0 ? 'early' : 'late'}`));
  if (r.pp) { sfx.perfect(); crowd(0.6); banner('Perfect Perfect', `${r.ev} mph off the bat`, { color: '#ffc44d' }); }
}
const BASE = ['home', 'first', 'second', 'third'];
function reveal(m) {
  if (!G || G.phase === 'over') return; const st = m.steal;
  if (st) { // the count changes now, the bases once the throw gets there
    G.reveal = setTimeout(() => { if (!G) return; G.shown = true; G.state = m.state; engine.setState(m.state); renderHud(); const mine = pitching() !== st.safe || G.watch; if (st.safe) sfx.hit(); else sfx.out(); crowd(0.8); banner(st.safe ? 'Stolen base' : 'Caught stealing', st.safe ? `Runner is in safely at ${BASE[st.from + 1]}` : `Thrown out at ${BASE[st.from + 1]}`, { color: st.safe ? '#6fe08c' : mine ? '#ffc44d' : '#ff5436' }); }, Math.max(0, engine.theft ? engine.theft.arr + 0.15 - engine.now() : 0) * 1000);
    m = { ...m, state: { ...m.state, bases: G.state.bases, on: G.state.on, outs: m.state.outs - (st.safe ? 0 : 1) } };
  }
  G.shown = !st; G.state = m.state; engine.setState(m.state); engine.react(m); renderHud(); if (m.target && G.pitch) G.marks.push({ x: m.target[0], y: m.target[1], color: D.PITCHES[G.pitch.pitch.type].color });
  const mine = !pitching() && !G.watch, t = m.timing && (mine || G.watch) ? `${m.timing}${m.timing === 'Perfect' ? ' timing' : `, ${Math.abs(m.dt)} ms off`}` : '', P = m.play, score = m.runs ? `${m.runs} ${m.runs > 1 ? 'runs score' : 'run scores'}` : '';
  const say = (a, b, o) => banner(a, b, o), good = '#6fe08c', bad = '#ff5436', gold = '#ffc44d', fan = (s) => { sfx.out(); crowd(0.8); engine.map.park.cheer(m.side ? 2 : 1); if (!mine) sfx.ace(m.side ? 5 : 3); say(m.side ? 'Struck out the side' : 'Struck out', s + (mine || G.watch ? '' : ` · +${m.side ? 46 : 26} energy`), { color: mine ? bad : gold, long: !!m.side }); };
  switch (m.kind) {
    case 'ball': sfx.ball(); return say('Ball', '', { color: good });
    case 'strike': sfx.strike(); return m.k ? fan(m.paint ? 'Caught looking at one on the edge' : 'Caught looking') : say(m.paint ? 'Painted' : 'Strike', m.paint ? `Called strike on the edge${mine || G.watch ? '' : ' · +15 energy'}` : 'Called', { color: gold });
    case 'miss': return m.k ? fan(t || 'Swung through it') : say('Swing and a miss', t, { color: gold });
    case 'foul': return say('Foul', t);
    case 'walk': return say('Walk', score || 'Ball four', { color: good });
    case 'hbp': return say('Hit by pitch', score || (mine || G.watch ? 'Right in the ribs' : 'That got away from you'), { color: good });
    case 'play': {
      const why = m.notes?.hit.slice(0, 2).join(', '), info = [`${m.evMph} mph off the bat`, P.bases && !P.infield ? `${m.ft} ft` : '', score, why].filter(Boolean).join(' · ');
      if (P.result === 'HR') { sfx.hr(); crowd(1); return say(m.runs === 4 ? 'Grand slam' : 'Home run', `${m.ft} ft · ${m.evMph} mph off the bat${m.runs > 1 ? ` · ${m.runs} runs` : ''}${why ? ` · ${why}` : ''}`, { long: true, color: gold }); }
      if (P.error) { sfx.hit(); crowd(0.6); return say('Error', [`${P.by} ${P.ground ? 'boots it' : 'drops it'}`, 'Everyone is safe', score].filter(Boolean).join(' · '), { color: good }); }
      if (P.bases) { sfx.hit(); crowd(0.7); return say(P.rule ? 'Ground-rule double' : ['', 'Single', 'Double', 'Triple'][P.bases], info, { color: good }); }
      const ups = (m.moves || []).filter(([a, b]) => a && b > a && b < 4 && P.tags?.[a]).map(([, b]) => (b === 3 ? 'Runner takes third' : 'Runner takes second')), where = P.tagOut ? `Caught by ${P.by}, runner thrown out at ${['', 'second', 'third', 'home'][P.tagOut]}` : P.off ? `Caught by ${P.by}, runner caught off ${['', 'first', 'second', 'third'][P.off]}` : P.chain ? P.chain.join(' to ') : `To ${P.by}`;
      sfx.out(); if (P.result === 'DP') crowd(0.8); return say(P.how, [where, score, ...ups, t, m.notes?.bad.length ? 'Not your pitch' : m.notes?.pitch[0]].filter(Boolean).join(' · '), { color: bad });
    }
  }
}
function banner(a, b = '', { long = false, color } = {}) { const e = $('#banner'); e.className = ''; e.replaceChildren(h('b', {}, a), h('span', {}, b)); e.style.setProperty('--k', color || '#f6ecd8'); void e.offsetWidth; e.className = 'show' + (long ? ' long' : ''); }
let tt; function toast(s) { const e = $('#toast'); e.textContent = s; e.className = 'show'; clearTimeout(tt); tt = setTimeout(() => (e.className = ''), 3600); }

// ---------- screens ----------
function leave() {
  const id = G?.career, early = id && G.phase !== 'over'; session.set(null); send({ type: 'leave' }); G = lobby = cup = null; if (!id) return home();
  modal.hidden = true; $('#banner').className = ''; const r = early && career.forfeit(id); career.open('season'); if (r) toast(r.news[0] || 'You walked out, so it counts as a loss.');
}
function home() {
  career.exit(); screen = 'home'; G = null; hud.hidden = true; $('#banner').className = ''; modal.hidden = true; engine.clearCast(); engine.cool(); if (!engine.map) { const all = Object.keys(D.MAPS); engine.setPark({ map: all[Math.floor(Math.random() * all.length)] }); } engine.setMode('menu');
  const code = h('input', { type: 'text', maxLength: 4, placeholder: 'CODE', 'aria-label': 'Match code', autocomplete: 'off', onkeydown: (e) => e.key === 'Enter' && join() }), join = () => (code.value.trim().length === 4 ? send({ type: 'join', code: code.value.trim(), profile }) : (toast('Match codes are four letters.'), code.focus()));
  ui.replaceChildren(h('main.home', {},
    h('div', {}, h('h1', {}, h('span', {}, 'Baseball'), h('span.vs', {}, 'Versus')), h('p.lead', {}, 'One of you pitches. One of you hits. The ballpark is wherever you like.')),
    h('div.menu', {}, h('button.btn.go', { onclick: () => send({ type: 'create', profile }) }, 'Play a friend'), h('div.row', {}, code, h('button.btn', { onclick: join }, 'Join')), h('button.btn.gold', { onclick: () => career.open('season') }, 'Career mode'), h('button.btn', { onclick: () => send({ type: 'create', series: 3, profile }) }, small() ? 'Series' : 'Series (best of 3, 5 or 7)'), h('button.btn', { onclick: () => send({ type: 'quick', profile }) }, 'Find an opponent'), h('button.btn', { onclick: () => send({ type: 'tourney', profile }) }, small() ? 'Tournament' : 'Tournament (2 to 12 players)'), h('button.btn', { onclick: () => send({ type: 'solo', profile }) }, small() ? 'Practice' : 'Practice against the computer'), h('div.row.pair', {}, h('button.btn', { onclick: () => { man = null; locker('power'); } }, 'Power-ups'), h('button.btn', { onclick: () => { man = null; locker('team'); } }, 'Team and lockers')), h('button.btn', { onclick: () => builder(parks.length ? 0 : -1) }, 'Stadium builder')),
    h('div.foot', {}, h('button.btn.bare', { onclick: help }, 'How to play'), small() ? h('button.btn.bare', { onclick: () => openModal(h('h2', {}, 'Settings'), h('div.acts', {}, settingsButtons()), h('div.acts', {}, h('button.btn.go', { onclick: closeModal }, 'Done'))) }, 'Settings') : settingsButtons())));
}
function settingsButtons() {
  const label = () => { s.textContent = `Sound: ${soundOn() ? 'on' : 'off'}`; mu.textContent = `Music: ${musicPlaying() ? 'on' : 'off'}`; so.textContent = songName() ? `Song: ${songName()} (skip)` : 'Skip song'; }, s = h('button.btn.bare', { onclick: () => { toggleSound(); label(); } }), mu = h('button.btn.bare', { onclick: () => { toggleMusic(); label(); } }), so = h('button.btn.bare', { onclick: () => { nextSong(); label(); } }); label();
  const tick = setInterval(() => (so.isConnected ? label() : clearInterval(tick)), 1000); // songs change by themselves
  const full = touch() && document.fullscreenEnabled && h('button.btn.bare', { onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }, 'Full screen');
  const q = h('button.btn.bare', { onclick: () => { const L = ['low', 'medium', 'high']; engine.setQuality(L[(L.indexOf(engine.quality) + 1) % 3]); q.textContent = `Graphics: ${engine.quality}`; } }, `Graphics: ${engine.quality}`); return [s, mu, so, q, full];
}
// the music follows the match: hushed for the pitch, dark when it matters, wide open for a home run
setInterval(() => {
  const s = G?.state, r = G?.res; if (!s) return setMood('menu');
  setMood(G.phase === 'over' || (G.phase === 'result' && G.gloat) || (G.phase === 'result' && G.shown && r?.play?.result === 'HR') ? 'party' : ['charge', 'brawl'].includes(G.phase) ? 'fight' : G.phase === 'flight' ? 'flight' : G.phase === 'await' && (s.strikes === 2 || s.balls === 3 || s.bases.every(Boolean)) ? 'tense' : 'play');
}, 100);
function openModal(...kids) { modal.replaceChildren(h('div.box', {}, ...kids)); modal.hidden = false; modal.querySelector('button')?.focus(); }
const closeModal = () => { modal.hidden = true; };
function help() {
  const t = touch();
  openModal(h('h2', {}, 'How to play'), h('dl', {},
    h('dt', {}, 'Pitching'), h('dd', {}, `${t ? 'Tap a pitch. Drag anywhere to aim. Hold the Throw button to build power and let go in the gold arc. Then tap it again when' : 'Pick a pitch with the number keys. Aim with the mouse. Hold the left button to build power and let go in the gold arc. Then click again when'} the marker crosses the green zone. Early sails high, late dives low. Filling past the gold throws harder but wanders and tires your arm.`),
    h('dt', {}, 'Perfect pitches'), h('dd', {}, 'Hit the gold arc and the green zone together and the pitch is faster, sharper and goes almost exactly where you aimed. String them together for more energy. Strikes on the edge of the zone are harder to hit well, and strikeouts give the most energy.'),
    h('dt', {}, 'Your pitch mix'), h('dd', {}, 'Choose three to seven pitches in the locker room, put them in any order, and spend focus points to make your favourites faster, sharper and more accurate. A smaller mix gets more points but is easier to guess. You can save up to six mixes.'),
    h('dt', {}, 'Mixing it up'), h('dd', {}, 'Throw the same pitch three times running and it gets easier to time. A big change of speed makes it harder. Dots show which way each pitch will move.'),
    h('dt', {}, 'Hitting'), h('dd', {}, `${t ? 'Drag anywhere to move the ring to where the ball will cross. Tap Swing to swing. Power swings harder with' : 'Move the ring to where the ball will cross. Left click swings. Right click swings harder with'} a smaller ring and tighter timing. Do nothing to take the pitch. Before each pitch part of the strike zone lights up, then goes dark when the ball is thrown: one box on Rookie, a whole row on Pro, nothing on Legend. A pitch off the plate lights the nearest part.`),
    h('dt', {}, 'Perfect Perfect'), h('dd', {}, 'After a swing you see your timing and your contact. Swing on time with the ball in the middle of your ring and it is Perfect Perfect, the best way to hit a home run. Anything less loses power fast.'),
    h('dt', {}, 'Timing'), h('dd', {}, 'Swing early to pull the ball, late to push it the other way. Get the ring slightly under the ball to lift it.'),
    h('dt', {}, 'Power-ups'), h('dd', {}, 'Strikes, hits and good takes fill your power-up bar. When it is full, ' + (t ? 'tap Use' : 'press Q') + ' and it works on the next pitch. Choose yours under Power-ups in the main menu or lobby, or press Change during a game.'),
    h('dt', {}, 'Stadiums, weather, balls and crowds'), h('dd', {}, 'The host picks them all before the match. The crowd is just for show. The others change how the game plays: wind and thin air carry fly balls, rain makes pitches wild, fog hides the ball, a softball is easier to hit. The flag in centre field shows the wind. Design up to eight stadiums of your own in the Stadium builder.'),
    h('dt', {}, 'Series'), h('dd', {}, 'Play best of 3, 5 or 7 against a friend or the computer. Home and away swap after every game, and a tied game goes to whoever had more hits, then more strikeouts. The host picks the length before the first game.'),
    h('dt', {}, 'Your team'), h('dd', {}, `Nine batters take turns in the order you set, and four pitchers share the work. Set the order, looks and skills in the locker room under Team. Your pitcher tires with every throw, so before a pitch ${t ? 'tap Bullpen' : 'press B'} to bring in a fresh arm. A pitcher who comes out cannot go back in that game.`),
    h('dt', {}, 'Closed the game by accident?'), h('dd', {}, 'Open it again in the same browser and you go straight back into your match. Your spot is held for three minutes, or two in a tournament. After 45 seconds your opponent may choose to take the win.'),
    h('dt', {}, 'Career mode'), h('dd', {}, 'Create a player and take a small club through five leagues to the World Series. Games earn coins for the market and experience for your player. It is saved in this browser, and a save code moves it to another device.'),
    h('dt', {}, 'Emotes'), h('dd', {}, `After you strike someone out, ${t ? 'tap Emote' : 'press E'} to celebrate on the mound. Pick your strikeout and home run emotes in the locker room.`),
    h('dt', {}, 'Tournaments'), h('dd', {}, 'Two to twelve people join with one code and the host starts it. The draw is random. Lose once and you are out. Unless there are 2, 4 or 8 of you, some players skip the first round. While you wait you can watch any live match.'),
    h('dt', {}, 'Your look'), h('dd', {}, 'In the locker room you can be a person, a dog, a dinosaur and plenty more, wearing anything from a suit to nothing but fur. Your whole team matches you. It is just for show.'),
    h('dt', {}, 'Stance and swing'), h('dd', {}, 'Pick how you stand and how you swing in the locker room. Each one gives a little and costs a little. Your opponent can see your stance, so they may pitch around it.'),
    h('dt', {}, 'Traits'), h('dd', {}, 'Every type has a strength that switches on in the right moment, and you pick one more in the locker room. Active ones glow at the top of the screen.'),
    h('dt', {}, 'Hit by a pitch'), h('dd', {}, 'You can take your base or charge the mound. Jabs stop haymakers, blocks stop jabs, haymakers break blocks.'),
    h('dt', {}, 'Stealing bases'), h('dd', {}, `With a runner on first or second and the next base open, ${t ? 'tap Steal' : 'press R'} before the pitch and he runs as it is thrown. Fast runners and slow pitches give the best odds. The pitcher cannot see that he is going, but may ${t ? 'tap Throw to first' : 'press T'} to throw over, twice for each batter. That usually catches a runner who was about to steal. If you hit the ball while he runs, he can go further and is harder to double up, but a caught line drive can leave him stranded.`),
    h('dt', {}, 'Left and right'), h('dd', {}, 'A hitter is a little weaker against a pitcher who throws from the same side: lefty against lefty, or righty against righty. Mix both into your lineup and bullpen.'),
    h('dt', {}, 'Fielding'), h('dd', {}, 'Once in a long while a fielder makes an error and everyone is safe. Fielders and runners play on their own. You only ever control the pitcher or the hitter. With a runner on first, a grounder can become a double play if both throws beat the runners, so slow runners and slow hitters are at risk. On a deep fly ball runners wait for the catch and then try for the next base. A strong throw can catch them.')), h('div.acts', {}, h('button.btn.go', { onclick: closeModal }, 'Got it')));
}
// ---------- pitch mixes ----------
let mixes = []; try { mixes = JSON.parse(localStorage.getItem('bv-mixes')).filter((m) => m?.name).slice(0, 6).map((m) => ({ name: String(m.name).slice(0, 16), ...D.cleanMix(m, D.DEFAULT_PROFILE.pitcher.pitches) })); } catch { mixes = []; }
const keepMixes = () => localStorage.setItem('bv-mixes', JSON.stringify(mixes));
function pitchTab(set) {
  const P = who().pitcher, n = P.pitches.length, left = D.focusPoints(n) - Object.values(P.focus).reduce((a, b) => a + b, 0), same = (m) => m.pitches.join() === P.pitches.join() && (!m.focus || P.pitches.every((k) => (m.focus[k] || 0) === (P.focus[k] || 0)));
  const swap = (i, j) => { const a = [...P.pitches]; [a[i], a[j]] = [a[j], a[i]]; P.pitches = a; }, load = (m) => set(() => { P.pitches = [...m.pitches]; P.focus = m.focus && { ...m.focus }; });
  const name = h('input', { type: 'text', maxLength: 16, placeholder: 'Name this mix', 'aria-label': 'Name this mix', onkeydown: (e) => e.key === 'Enter' && save() });
  const save = () => {
    const nm = name.value.trim(); if (!nm) { toast('Give the mix a name first.'); return name.focus(); }
    const at = mixes.findIndex((m) => m.name.toLowerCase() === nm.toLowerCase()), m = { name: nm, pitches: [...P.pitches], focus: { ...P.focus } };
    if (at >= 0) mixes[at] = m; else if (mixes.length >= 6) return toast('You have six saved mixes. Delete one first.'); else mixes.push(m);
    keepMixes(); sfx.pick(); toast(`Saved ${nm}.`); locker();
  };
  return [
    h('div', {}, h('label.f', {}, `Your mix: ${n} pitches. Focus points left: ${left}`), h('p.dim', {}, 'Focus makes a pitch faster, sharper and more accurate. A smaller mix gets more points.'),
      h('div.mix', {}, P.pitches.map((id, i) => { const p = D.PITCHES[id], f = P.focus[id] || 0; return h('div.mixrow', { css: { '--c': p.color } }, h('kbd', {}, String(i + 1)), h('b', {}, p.name), h('div.pips', { role: 'img', 'aria-label': `Focus ${f} of ${D.FOCUS_MAX}` }, Array.from({ length: D.FOCUS_MAX }, (_, k) => h('i' + (k < f ? '.b' : '')))),
        h('div.step', {}, h('button', { disabled: !f, 'aria-label': `Less focus on ${p.name}`, onclick: set(() => { P.focus[id] = f - 1; }) }, '−'), h('button', { disabled: !left || f >= D.FOCUS_MAX, 'aria-label': `More focus on ${p.name}`, onclick: set(() => { P.focus[id] = f + 1; }) }, '+'), h('button', { disabled: !i, 'aria-label': `Move ${p.name} up`, onclick: set(() => swap(i, i - 1)) }, '↑'), h('button', { disabled: i === n - 1, 'aria-label': `Move ${p.name} down`, onclick: set(() => swap(i, i + 1)) }, '↓'), h('button', { disabled: n <= D.MIX_MIN, 'aria-label': `Remove ${p.name}`, onclick: set(() => { P.pitches = P.pitches.filter((k) => k !== id); }) }, '×'))); })),
      h('div.saver', {}, name, h('button.btn', { onclick: save }, 'Save mix'))),
    mixes.length > 0 && h('div', {}, h('label.f', {}, 'Saved mixes'), h('div.chips', {}, mixes.map((m, i) => h('div.saved', {}, h('button.btn' + (same(m) ? '.on' : ''), { ...pressed(same(m)), onclick: load(m) }, m.name), h('button.btn', { 'aria-label': `Delete ${m.name}`, onclick: () => { mixes.splice(i, 1); keepMixes(); locker(); } }, '×'))))),
    h('div', {}, h('label.f', {}, 'Ready-made mixes'), h('div.pitchpick', {}, Object.values(D.MIXES).map((m) => h('button.card.small', { ...pressed(same(m)), onclick: load(m) }, h('b', {}, m.name), h('small', {}, m.blurb))))),
    h('div', {}, h('label.f', {}, `All pitches: tap to add or remove, ${D.MIX_MIN} to ${D.MIX_MAX} in a mix`), h('div.pitchpick', {}, Object.entries(D.PITCHES).map(([id, p]) => { const has = P.pitches.includes(id); return h('button.card', { ...pressed(has), css: { '--c': p.color }, onclick: () => { if (has ? n <= D.MIX_MIN : n >= D.MIX_MAX) return toast(has ? `A mix needs at least ${D.MIX_MIN} pitches.` : `A mix holds ${D.MIX_MAX} pitches. Remove one first.`); set(() => { P.pitches = has ? P.pitches.filter((k) => k !== id) : [...P.pitches, id]; })(); } }, h('b', {}, p.name), h('small', {}, `${p.mph} mph. ${p.blurb}`)); }))),
  ].filter(Boolean);
}
let tab = 'team', when = 'emote'; // which celebration is being picked
// ---------- the team ----------
let man = null; // the teammate being edited: ['bats' or 'arms', place in that list]. null is you
const who = () => (man ? profile.team[man[0]][man[1]] : profile);
// the power-ups to choose from. put: wraps what happens on a tap
function powers(part, put) {
  const now = profile.power?.[part] || null, card = (id, name, blurb) => h('button.card.small', { ...pressed(now === id), onclick: put(() => { profile.power = { ...profile.power, [part]: id }; }) }, h('b', {}, name), h('small', {}, blurb));
  return h('div', {}, h('label.f', {}, part === 'hitter' ? 'When you are hitting' : 'When you are pitching'), h('div.types', {}, card(null, 'Each player’s own', 'Everyone uses the power-up of their own type.'), Object.entries(part === 'hitter' ? D.HITTER_TYPES : D.PITCHER_TYPES).map(([id, o]) => card(id, o.sig.name, o.sig.blurb))));
}
function pickPower() {
  if (!G || G.watch || G.state.armed[G.you]) return; const part = pitching() ? 'pitcher' : 'hitter';
  openModal(h('h2', {}, 'Choose your power-up'), h('p.dim', {}, 'The game keeps going while this is open.'), powers(part, (f) => () => { f(); profile = career.tidy(profile); saveProfile(); send({ type: 'power', power: profile.power }); sfx.pick(); closeModal(); }), h('div.acts', {}, h('button.btn', { onclick: closeModal }, 'Back to the game')));
}
const swatch = (l) => h('i', { css: { background: `linear-gradient(90deg, ${l.primary} 50%, ${l.skin} 50%)` } });
function teamTab() {
  const list = (part, at, types, key) => { const all = D.roster(profile)[part], T_ = profile.team, back = (i) => (i < T_[at] ? i : i - 1); // back: from a place in the order to a place in the saved list
    const move = (i, j) => () => { const a = [...T_[part]]; a.splice(T_[at], 0, null); [a[i], a[j]] = [a[j], a[i]]; T_[at] = a.indexOf(null); T_[part] = a.filter(Boolean); profile = D.cleanProfile(profile); saveProfile(); sfx.pick(); locker(); };
    const edit = (p, i) => () => { man = p.captain ? null : [part, back(i)]; sfx.pick(); locker('look'); };
    return h('div.order', {}, all.map((p, i) => h('div.mate' + (p.captain ? '.cap' : ''), {}, h('kbd', {}, String(i + 1)), swatch(p.look), h('div', {}, h('b', {}, p.name, h('span', {}, ` #${p.look.number}`)), h('small', {}, [part === 'arms' && (i ? 'Bullpen' : 'Starter'), p.captain && 'You', types[p[key].type].name, part === 'bats' ? (p.look.bats === 'L' ? 'bats left' : 'bats right') : (p.look.throws === 'L' ? 'left-handed' : 'right-handed')].filter(Boolean).join(' · '))),
      h('div.step', {}, h('button', { disabled: !i, 'aria-label': `Move ${p.name} up`, onclick: i ? move(i, i - 1) : null }, '↑'), h('button', { disabled: i === all.length - 1, 'aria-label': `Move ${p.name} down`, onclick: i < all.length - 1 ? move(i, i + 1) : null }, '↓')), h('button.btn', { 'aria-label': `Edit ${p.name}`, onclick: edit(p, i) }, 'Edit')))); };
  return [h('p.dim', {}, 'Tap Edit to change anyone’s name, looks and skills. Teammates wear your uniform unless you give them their own.'), h('label.f', {}, 'Batting order'), list('bats', 'bat', D.HITTER_TYPES, 'hitter'), h('label.f', {}, 'Pitchers. The first one starts, the others wait in the bullpen'), list('arms', 'arm', D.PITCHER_TYPES, 'pitcher')];
}
function locker(t = tab) {
  if (career.on) { man = null; if (t === 'team') t = 'look'; } if (t === 'team') man = null; const TABS = [!career.on && ['team', 'Team'], ['look', 'Character'], ['wear', 'Outfit'], !man && ['power', 'Power-ups'], man?.[0] !== 'bats' && ['pitcher', 'Pitcher'], man?.[0] !== 'bats' && ['pitches', 'Pitches'], man?.[0] !== 'arms' && ['hitter', 'Hitter'], man?.[0] !== 'arms' && ['swing', 'Swing'], ['dance', 'Emotes']].filter(Boolean), me = who(); if (!TABS.some((x) => x[0] === t)) t = 'look'; if (man) when = man[0] === 'bats' ? 'dance' : 'emote';
  tab = t; const top = ui.querySelector('.scroll')?.scrollTop || 0, same = screen === 'locker' && ui.dataset.tab === t; screen = 'locker'; ui.dataset.tab = t;
  engine.setMode('locker'); engine.showcase(me.look, t === 'dance' ? 'dance' : ['hitter', 'swing'].includes(t) || man?.[0] === 'bats' ? 'hitter' : 'pitcher', me.name, me.pitcher?.slot, me.hitter); if (engine.show) engine.show.dance = me.look[when];
  const L = me.look, set = (f) => () => { f(); if (man) me.edited = true; profile = career.tidy(profile); saveProfile(); sfx.pick(); locker(); };
  const sw = (list, key, label) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, [...new Set(list)].map((c) => h('button.sw', { css: { '--c': c }, ...pressed(L[key] === c), 'aria-label': `${label} ${c}`, onclick: set(() => (L[key] = c)) })), h('input', { type: 'color', value: L[key], title: 'Any colour', 'aria-label': `${label}: any colour`, onchange: (e) => set(() => (L[key] = e.target.value))() })));
  const beast = D.BODIES[L.body].beast && D.BODIES[L.body], luck = () => h('button.btn', { css: { 'justify-self': 'start' }, onclick: set(() => (me.look = D.surprise(L))) }, 'Surprise me');
  const chips = (set_, key, label, put = (id) => (L[key] = id)) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, Object.entries(set_).map(([id, o]) => h('button.btn' + (L[key] === id ? '.on' : ''), { ...pressed(L[key] === id), onclick: set(() => put(id)) }, o.name))));
  const pickOne = (label, set_, val, put, wide) => h('div', {}, h('label.f', {}, label), h('div.' + (wide ? 'types' : 'pitchpick'), {}, Object.entries(set_).map(([id, o]) => h('button.card.small', { ...pressed(val === id), onclick: set(() => put(id)) }, h('b', {}, o.name), o.blurb && h('small', {}, o.blurb)))));
  const part = (key, types, labels, traits, perks) => {
    const P = me[key], K = types[P.type], full = D.statsFor(types, P, L.build), used = Object.values(P.bonus).reduce((a, b) => a + b, 0), left = career.allow(key) - used;
    return [h('div.types', {}, Object.entries(types).map(([id, o]) => h('button.card', { ...pressed(P.type === id), onclick: set(() => { P.type = id; }) }, h('b', {}, o.name), h('small', {}, o.blurb)))),
      h('div.sig', {}, h('b', {}, `Strength: ${traits[K.trait].name}. `), traits[K.trait].blurb), h('div.sig', {}, h('b', {}, `Power-up: ${K.sig.name}. `), K.sig.blurb, !man && h('button.btn.swap', { onclick: () => { sfx.pick(); locker('power'); } }, 'Choose another')),
      h('div', {}, h('label.f', {}, `Skill points left: ${left}`), Object.entries(labels).map(([k, name]) => h('div.stat', {}, h('span', {}, name), h('div.pips', {}, Array.from({ length: 10 }, (_, i) => h('i' + (i >= full[k] ? '' : i < K.stats[k] ? '.a' : '.b')))), h('div.step', {}, h('button', { disabled: !P.bonus[k], 'aria-label': `Less ${name}`, onclick: set(() => P.bonus[k]--) }, '−'), h('button', { disabled: !left || K.stats[k] + P.bonus[k] >= D.STAT_CAP, 'aria-label': `More ${name}`, onclick: set(() => P.bonus[k]++) }, '+'))))), pickOne('Pick one more trait', perks, P.perk, (id) => (P.perk = id), true)];
  };
  const body = t === 'look' ? [
    h('div.two', {}, h('div', {}, h('label.f', { htmlFor: 'pn' }, 'Name'), h('input', { id: 'pn', type: 'text', maxLength: 14, value: me.name, onchange: (e) => set(() => (me.name = e.target.value))() })), h('div', {}, h('label.f', { htmlFor: 'nn' }, 'Jersey number'), h('input', { id: 'nn', type: 'number', min: 0, max: 99, value: L.number, onchange: (e) => set(() => (L.number = e.target.value))() }))),
    luck(), chips(D.BODIES, 'body', man ? `Who is ${me.name}?` : 'Who are you?', (id) => D.become(L, id)), sw(beast ? [...beast.coats, ...D.COLORS] : D.SKINS, 'skin', beast ? 'Main colour' : 'Skin colour'), beast && sw([beast.two, '#f1e9d8', '#1d1b20', ...D.COLORS.slice(0, 8)], 'two', 'Second colour'), beast && chips(D.MARKS, 'mark', 'Markings'), chips(D.TAILS, 'tail', 'Tail'), h('p.dim', {}, 'Characters, outfits and tails are just for looks. Only the build below changes how you play.'), pickOne('Build', D.BUILDS, L.build, (id) => (L.build = id)),
    h('div.two', {}, man?.[0] !== 'bats' && chips({ R: { name: 'Right' }, L: { name: 'Left' } }, 'throws', 'Throws'), man?.[0] !== 'arms' && chips({ R: { name: 'Right' }, L: { name: 'Left' } }, 'bats', 'Bats')),
  ].filter(Boolean) : t === 'wear' ? [
    man && h('div', {}, h('label.f', {}, 'Uniform'), h('div.chips', {}, [[true, 'Team uniform'], [false, 'Their own']].map(([v, n]) => h('button.btn' + (L.kit === v ? '.on' : ''), { ...pressed(L.kit === v), onclick: set(() => (L.kit = v)) }, n)))), !L.kit && luck(), L.kit ? h('p.dim', {}, 'Wears the same outfit and colours as you. Pick Their own to dress them differently.') : chips(Object.fromEntries(Object.entries(D.OUTFITS).filter(([, o]) => beast || !o.beast)), 'outfit', 'Outfit'), !L.kit && sw(D.COLORS, 'primary', 'Main colour'), !L.kit && sw(D.COLORS, 'secondary', 'Second colour'), chips(D.HELMETS, 'helmet', 'Headgear'), chips(D.BATS, 'bat', 'Bat'), sw(['#58e0ff', '#7dffb0', '#ffd23d', '#ff7a3d', '#ff5a9e', '#b07bff', '#ffffff'], 'glow', 'Glow'),
  ].filter(Boolean) : t === 'team' ? teamTab() : t === 'power' ? [h('p.dim', {}, 'Good plays fill your power-up bar during a game. When it is full, press Use and it works on the next pitch. Your choice counts for your whole team.'), ...['hitter', 'pitcher'].map((k) => powers(k, set))] : t === 'pitcher' ? [...part('pitcher', D.PITCHER_TYPES, D.P_STATS, T.PITCHER_TRAITS, T.PITCHER_PERKS), pickOne('Arm angle', D.SLOTS, me.pitcher.slot, (id) => (me.pitcher.slot = id), true)]
    : t === 'pitches' ? pitchTab(set)
    : t === 'swing' ? [h('p.dim', {}, 'Mix any stance with any swing. Each has a small upside and a small cost.'), pickOne('Batting stance', D.STANCES, me.hitter.stance, (id) => (me.hitter.stance = id), true), pickOne('Swing type', D.SWINGS, me.hitter.swing, (id) => (me.hitter.swing = id), true)]
    : t === 'dance' ? [!man && h('div.chips', {}, [['emote', 'After a strikeout'], ['dance', 'After a home run']].map(([k, n]) => h('button.btn' + (when === k ? '.on' : ''), { ...pressed(when === k), onclick: () => { when = k; sfx.pick(); locker(); } }, n))), h('p.dim', {}, when === 'dance' ? 'Plays by itself when you hit one out. Your teammates on base will join in.' : `Strike someone out as the pitcher, then ${touch() ? 'tap Emote' : 'press E'} to show off.`), h('div.types', {}, Object.entries(D.CELEBRATIONS).map(([id, o]) => h('button.card.small', { ...pressed(L[when] === id), onclick: set(() => (L[when] = id)) }, h('b', {}, o.name))))].filter(Boolean)
    : part('hitter', D.HITTER_TYPES, D.H_STATS, T.HITTER_TRAITS, T.HITTER_PERKS);
  ui.replaceChildren(h('main.locker' + (['team', 'look', 'wear', 'swing', 'dance'].includes(t) ? '.seen' : ''), {}, h('header', {}, man ? h('div.whom', {}, h('h2', {}, me.name), h('button.btn', { onclick: () => locker('team') }, 'Back to team')) : h('h2', {}, career.on ? 'My player' : 'Locker room'), h('button.btn.go', { onclick: () => { engine.setShift(); if (career.on) career.open(); else if (table()) { engine.clearCast(); engine.setPark(table().settings); engine.setMode('tour'); showTable(); } else home(); } }, 'Done')),
    h('div.tabs', { role: 'tablist' }, TABS.map(([id, n]) => h('button', { role: 'tab', 'aria-selected': String(t === id), onclick: () => locker(id) }, n))), h('div.scroll', {}, body)));
  if (same) ui.querySelector('.scroll').scrollTop = top; const r = ui.querySelector('.locker').getBoundingClientRect(), on = ui.querySelector('.tabs [aria-selected=true]'), bar = on.parentElement; engine.setShift(r.top <= 0 && innerHeight < 520 ? r.right / innerWidth / 2 : 0, r.top > 0 ? (r.top / innerHeight - 1) / 2 : 0); bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2; tuck();
}
// ---------- stadium builder ----------
let parks = []; try { parks = JSON.parse(localStorage.getItem('bv-parks')).filter((p) => p?.name).slice(0, 8).map(K.cleanPark); } catch { parks = []; }
const keepParks = () => localStorage.setItem('bv-parks', JSON.stringify(parks));
let draft = null, slot = -1, buildT = 0;
const showDraft = (ms = 0) => { clearTimeout(buildT); buildT = setTimeout(() => { if (screen === 'builder') { engine.setPark({ map: 'custom', custom: K.cleanPark(draft), time: draft.time, crowd: draft.crowd, weather: 'clear' }); engine.setMode('tour'); } }, ms); };
function builder(i) { // i: a saved stadium, or -1 for a new one
  if (i !== undefined) { if (i < 0 && parks.length >= 8) return toast('You have eight saved stadiums. Delete one first.'); slot = i; draft = i >= 0 ? { ...parks[i] } : { ...K.DEFAULT_PARK, name: parks.some((p) => p.name === K.DEFAULT_PARK.name) ? `Stadium ${parks.length + 1}` : K.DEFAULT_PARK.name }; engine.clearCast(); }
  const same = screen === 'builder', top = same && i === undefined ? ui.querySelector('.scroll')?.scrollTop : 0; screen = 'builder'; hud.hidden = true; modal.hidden = true; showDraft(same ? 120 : 0);
  const set = (k, v) => () => { sfx.pick(); draft[k] = v; builder(); }, M = K.customMap(K.cleanPark(draft));
  const chips = (label, list, k) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, Object.entries(list).map(([id, o]) => h('button.btn' + (draft[k] === id ? '.on' : ''), { ...pressed(draft[k] === id), onclick: set(k, id) }, o.name))));
  const sws = (label, list, k) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, list.map((c, n) => h('button.sw', { css: { '--c': c }, ...pressed(draft[k] === c), 'aria-label': `${label} ${n + 1}`, onclick: set(k, c) })), h('input', { type: 'color', value: draft[k], 'aria-label': `Pick any colour for ${label.toLowerCase()}`, onchange: (e) => { draft[k] = e.target.value; builder(); } })));
  const ft = (m) => `${Math.round(m * 3.281)} feet`, slide = (label, k, [a, b], step) => { const out = h('span.dim', {}, ft(draft[k])); return h('div', {}, h('label.f', { for: `s-${k}` }, `${label}: `, out), h('input', { id: `s-${k}`, type: 'range', min: a, max: b, step, value: draft[k], oninput: (e) => { draft[k] = +e.target.value; out.textContent = ft(draft[k]); trait.textContent = K.customMap(K.cleanPark(draft)).trait; showDraft(250); } })); };
  const trait = h('p.dim', {}, M.trait), name = h('input', { type: 'text', maxLength: 20, value: draft.name, 'aria-label': 'Stadium name', oninput: (e) => { draft.name = e.target.value; }, onchange: () => showDraft() });
  const back = () => { clearTimeout(buildT); engine.setShift(); draft = null; if (table()) { engine.setPark(table().settings); engine.setMode('tour'); showTable(); } else home(); };
  const save = () => { const p = K.cleanPark(draft); if (slot >= 0) parks[slot] = p; else parks.push(p); keepParks(); sfx.hit(); toast(`Saved ${p.name}.`); if (isHost()) { table().settings = { ...table().settings, map: 'custom', custom: p, time: p.time, crowd: p.crowd }; send({ type: 'settings', map: 'custom', custom: p, time: p.time, crowd: p.crowd }); } back(); };
  ui.replaceChildren(h('main.locker.build', {}, h('header', {}, h('h2', {}, 'Stadium builder'), h('div.chips', {}, h('button.btn', { onclick: back }, 'Cancel'), h('button.btn.go', { onclick: save }, 'Save'))),
    h('div.scroll', {},
      parks.length > 0 && h('div', {}, h('label.f', {}, 'Your stadiums'), h('div.chips', {}, parks.map((p, n) => h('div.saved', {}, h('button.btn' + (slot === n ? '.on' : ''), { ...pressed(slot === n), onclick: () => builder(n) }, p.name), h('button.btn', { 'aria-label': `Delete ${p.name}`, onclick: () => { parks.splice(n, 1); keepParks(); if (slot === n) slot = -1; else if (slot > n) slot--; builder(); } }, '×'))), h('button.btn' + (slot < 0 ? '.on' : ''), { ...pressed(slot < 0), onclick: () => builder(-1) }, '+ New'))),
      h('div', {}, h('label.f', {}, 'Name'), name, trait),
      h('div', {}, h('label.f', {}, 'Scenery'), h('div.scenes', {}, Object.entries(D.MAPS).sort(([, a], [, b]) => (!!b.fresh - !!a.fresh) || (!!b.real - !!a.real)).map(([id, x]) => h('button.map', { ...pressed(draft.scene === id), css: { 'background-image': `url(/maps/${id}.jpg)` }, onclick: set('scene', id) }, h('span', {}, x.place))))),
      D.MAPS[draft.scene].real && chips('Time of day', K.TIMES, 'time'),
      slide('Centre field fence', 'fence', K.FENCE, 1), slide('Wall height', 'wall', K.WALL, 0.5), chips('Outfield shape', K.SHAPES, 'shape'), chips('Gravity', K.GRAVITY, 'gravity'), chips('Air', K.AIR, 'air'),
      chips('Seating', K.STANDS, 'stands'), chips('Crowd', K.CROWDS, 'crowd'), chips('Mowing pattern', K.PATTERNS, 'pattern'), sws('Grass', K.GRASS, 'grass'), sws('Dirt', K.DIRT, 'dirt'), sws('Walls and seats', K.PAINT, 'paint'), sws('Trim', K.TRIM, 'trim'))));
  if (top) ui.querySelector('.scroll').scrollTop = top;
  tuck();
  const r = ui.querySelector('.build').getBoundingClientRect(); if (r.top > 0) engine.setShift(0, (r.top / innerHeight - 1) / 2); else engine.setShift(r.right < innerWidth ? r.right / innerWidth / 2 : 0, 0);
}
// The game window keeps the rules it started with, so say so when the files have moved on without it.
function outdated() { if (document.querySelector('.stale')) return; const local = /^(localhost|127\.|10\.|192\.168\.)/.test(location.hostname); document.body.append(h('div.stale', { role: 'alert' }, h('b', {}, 'The game was updated. '), local ? 'Close the black START GAME window, open START GAME again, then refresh this page.' : 'Refresh this page.')); }
let lan = null; fetch('/info').then((r) => r.json()).then((i) => { if (i.stale !== false) outdated(); const a = i.lan.find((x) => x.startsWith('192.168.')) || i.lan[0]; if (a) lan = `http://${a}:${i.port}`; if (screen === 'lobby') showTable(); }).catch(() => {});
function invite(code, text, share) { // the code, the link and a way to send it
  const local = ['localhost', '127.0.0.1'].includes(location.hostname), link = `${local && lan ? lan : location.origin}/?join=${code}`;
  return h('div.share', {}, h('div.code', {}, code), h('div', {}, h('p', {}, local && lan ? 'Friends on your Wi-Fi can open this link:' : text), h('div.chips', {}, touch() && navigator.share && h('button.btn', { onclick: () => navigator.share({ title: 'Baseball Versus', text: share, url: link }).catch(() => {}) }, 'Send invite'), h('button.btn', { onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { toast(link); } } }, 'Copy invite link'), h('span.dim.link', { css: { 'user-select': 'text', 'align-self': 'center' } }, link))));
}
function showLobby() {
  const at = ui.querySelector('.lobby')?.scrollTop || 0, along = ui.querySelector('.maps')?.scrollLeft || 0; screen = 'lobby'; hud.hidden = true; modal.hidden = true;
  const m = lobby, host = m.you === m.host, me = m.players[m.you], S = m.settings, full = m.players[0] && m.players[1];
  const who = (p, side) => { if (p) engine.prepare(p.profile); return h('div.who', {}, h('div.bar', {}, h('i', { css: { background: p?.profile.look.primary || '#2e2742' } }), h('i', { css: { background: p?.profile.look.secondary || '#2e2742' } })), h('div.in', {}, p ? [h('h3', {}, p.profile.name), h('p.dim.kind', {}, `${D.PITCHER_TYPES[p.profile.pitcher.type].name} · ${D.HITTER_TYPES[p.profile.hitter.type].name}`), h('p.st' + (p.ready ? '.ok' : ''), {}, p.ready ? 'Ready' : 'Getting ready')] : [h('h3.dim', {}, 'Open seat'), h('p.dim', {}, 'Waiting for someone to join')], h('p.dim', {}, side))); };
  ui.replaceChildren(h('main.lobby', {},
    h('div.top', {}, m.solo ? h('h2', {}, 'Practice match') : invite(m.code, 'Send your friend this link:', 'Play me in Baseball Versus'), h('div.chips', {}, h('button.btn', { onclick: () => locker('power') }, 'Power-ups'), h('button.btn', { onclick: () => locker('team') }, 'Team and lockers'), h('button.btn', { onclick: leave }, 'Leave'))),
    h('div.duel', {}, who(m.players[1], 'Away, hits first'), h('div.vs2', {}, 'VS', host && h('button.btn', { onclick: () => { sfx.pick(); send({ type: 'settings', swap: true }); } }, 'Switch sides')), who(m.players[0], 'Home, pitches first')),
    setup(S, host, h('button.btn' + (me.ready ? '.on' : '.go'), { css: { 'font-size': '24px', padding: '14px 40px' }, onclick: () => { sfx.click(); send({ type: 'ready', ready: !me.ready }); } }, me.ready ? (full ? 'Ready. Waiting…' : 'Ready. Waiting for a player') : 'Ready up'))));
  ui.querySelector('.lobby').scrollTop = at; ui.querySelector('.maps').scrollLeft = along;
}
// the park and rules, shared by the match lobby and the tournament lobby
let rulesOpen = false;
function setup(S, host, go, note = 'The host picks the park.') {
  const P = K.parkFor(S), drop = (label, set, key) => h('label.pick', {}, h('b', {}, label), h('select', { disabled: !host, onchange: (e) => { sfx.pick(); send({ type: 'settings', [key]: e.target.value }); } }, Object.entries(set).map(([id, o]) => h('option', { value: id, selected: S[key] === id }, o.name)))), mine = parks.findIndex((p) => JSON.stringify(p) === JSON.stringify(S.custom));
  const opt = (label, set, key, name) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, set.map((v) => h('button.btn' + (S[key] === v ? '.on' : ''), { ...pressed(S[key] === v), disabled: !host && S[key] !== v, onclick: host ? () => send({ type: 'settings', [key]: v }) : null }, name(v)))));
  const about = h('p.dim', {}, h('b', {}, `${D.TEMPOS[S.tempo].name}: `), D.TEMPOS[S.tempo].blurb, S.weather !== 'clear' && [h('b', {}, ` ${K.WEATHER[S.weather].name}: `), K.WEATHER[S.weather].blurb], S.ball !== 'classic' && [h('b', {}, ` ${K.BALLS[S.ball].name}: `), K.BALLS[S.ball].blurb]), set = h('div.set', {}, lobby && opt('Series', D.SERIES, 'series', (v) => (v === 1 ? 'Single game' : `Best of ${v}`)), opt('Innings', D.INNINGS, 'innings', String), opt('Difficulty', Object.keys(D.TEMPOS).filter((k) => !D.TEMPOS[k].career), 'tempo', (v) => D.TEMPOS[v].name), opt('Brawls', [true, false], 'brawls', (v) => (v ? 'On' : 'Off')), h('div.picks', {}, drop('Weather', K.WEATHER, 'weather'), drop('Ball', K.BALLS, 'ball'), drop('Crowd', K.CROWDS, 'crowd'), drop('Seats', K.FILLS, 'fill'), (P.real || P.custom) && drop('Time', K.TIMES, 'time')));
  const fold = small() && h('details.fold', { open: rulesOpen, ontoggle: (e) => { rulesOpen = e.target.open; } }, h('summary', {}, h('b', {}, 'Match rules'), h('span', {}, [lobby && S.series > 1 && `Best of ${S.series}`, `${S.innings} innings`, D.TEMPOS[S.tempo].name].filter(Boolean).join(' · '))), set, about);
  return h('div', { css: { display: 'grid', gap: '14px' } }, h('p.trait', {}, h('b', {}, `${P.name}, ${P.place}. `), P.trait), !fold && about,
      h('div.maps', {}, host && h('button.map.make', { onclick: () => builder(-1) }, h('span', {}, '+ Build your own')), host && parks.map((p, i) => h('button.map', { ...pressed(S.map === 'custom' && JSON.stringify(S.custom) === JSON.stringify(p)), css: { 'background-image': `url(/maps/${p.scene}.jpg)` }, onclick: () => { sfx.pick(); send({ type: 'settings', map: 'custom', custom: p, time: p.time, crowd: p.crowd }); } }, h('span', {}, p.name))), Object.entries(D.MAPS).sort(([, a], [, b]) => (!!b.fresh - !!a.fresh) || (!!b.real - !!a.real)).map(([id, x]) => h('button.map', { ...pressed(S.map === id), disabled: !host, css: { 'background-image': `url(/maps/${id}.jpg)` }, onclick: () => { sfx.pick(); send({ type: 'settings', map: id }); } }, h('span', {}, x.name)))),
      h('div.rules', {}, fold || set, h('div.chips', {}, !host && h('span.dim' + (go ? '' : '.solo'), { css: { 'align-self': 'center' } }, note), host && S.map === 'custom' && mine >= 0 && h('button.btn', { onclick: () => builder(mine) }, 'Edit stadium'), go)));
}
// ---------- tournament ----------
const nextUp = (c) => c.rounds.flat().find((x) => x.state === 'next' && (x.a === c.you || x.b === c.you));
const inSecs = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s > 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`; };
setInterval(() => { for (const e of document.querySelectorAll('[data-due]')) e.textContent = inSecs(+e.dataset.due - performance.now()); }, 250);
function toCup() { if (G?.watch) send({ type: 'watch', match: null }); G = null; hud.hidden = true; $('#banner').className = ''; engine.clearCast(); engine.setPark(cup.settings); engine.setMode('tour'); showCup(); }
function showCup() {
  const c = cup, old = ui.querySelector('.bracket'), at = ui.querySelector('.lobby')?.scrollTop || 0, along = ui.querySelector('.maps, .bracket')?.scrollLeft || 0; screen = 'lobby'; hud.hidden = true; modal.hidden = true;
  const host = c.you === c.host, by = (id) => c.players.find((p) => p.id === id), hostName = by(c.host)?.name || '', n = c.players.length, tag = (p) => [p.id === c.you && 'You', p.id === c.host && 'Host', p.left ? 'Left' : !p.online && 'Reconnecting'].filter(Boolean).join(' · ');
  const tools = h('div.chips', {}, h('button.btn', { onclick: () => locker('power') }, 'Power-ups'), h('button.btn', { onclick: () => locker('team') }, 'Team and lockers'), h('button.btn', { onclick: leave }, 'Leave'));
  if (c.phase === 'lobby') {
    const seat = (p) => h('div.who', {}, h('div.bar', {}, h('i', { css: { background: p?.look.primary || '#2e2742' } }), h('i', { css: { background: p?.look.secondary || '#2e2742' } })), h('div.in', {}, p ? [h('h3', {}, p.name), h('p.dim.kind', {}, tag(p) || `${D.PITCHER_TYPES[p.pitcher].name} · ${D.HITTER_TYPES[p.hitter].name}`)] : [h('h3.dim', {}, 'Open'), h('p.dim', {}, 'Waiting for a player')]));
    ui.replaceChildren(h('main.lobby', {}, h('div.top', {}, invite(c.code, 'Send everyone this link:', 'Join my Baseball Versus tournament'), tools),
      h('div.field', {}, Array.from({ length: 12 }, (_, i) => seat(c.players[i]))),
      setup(c.settings, host, host ? h('button.btn.go.big', { disabled: n < 2, onclick: () => { sfx.click(); send({ type: 'begin' }); } }, n < 2 ? 'Waiting for players' : `Start with ${n} players`) : null, `${hostName} picks the park and starts the tournament.`)));
  } else {
    const title = (i) => ['Final', 'Semifinals', 'Quarterfinals', 'First round'][c.rounds.length - 1 - i], up = nextUp(c), live = c.rounds.flat().filter((x) => x.state === 'live'), out = c.rounds.flat().some((x) => x.state === 'done' && x.w !== c.you && (x.a === c.you || x.b === c.you)), foe = up && by(up.a === c.you ? up.b : up.a); engine.prepare(profile.look); if (foe) engine.prepare(foe.look);
    const why = { bye: 'Skips round', walkover: 'Opponent left', forfeit: 'Forfeit', hits: 'Won on hits', strikeouts: 'Won on strikeouts', coin: 'Won on a coin toss' }, due = (x) => h('span', { 'data-due': c.at + x.ms }, inSecs(c.at + x.ms - performance.now()));
    const line = (x, id, k) => h('div.side' + (x.w !== null && x.w === id ? '.won' : x.w !== null ? '.lost' : ''), {}, h('i', { css: { background: by(id)?.look.primary || '#2e2742' } }), h('span' + (id === null ? '.dim' : ''), {}, id === null ? 'To be decided' : by(id).name, id === c.you && h('em', {}, ' (you)')), h('b', {}, x.score ? String(x.score[k]) : ''));
    const card = (x) => h('div.tie' + (x.state === 'live' ? '.live' : x.why === 'bye' ? '.bye' : ''), {}, x.why === 'bye' ? line(x, x.w, 0) : [line(x, x.a, 0), line(x, x.b, 1)], h('p', {}, x.state === 'live' ? `Live · ${x.inning ? `${x.top ? 'Top' : 'Bottom'} ${x.inning}` : 'Starting'}` : x.state === 'next' ? ['Starts in ', due(x)] : x.state === 'done' ? why[x.why] || 'Final score' : 'Waiting', x.state === 'live' && h('button.btn', { onclick: () => { sfx.click(); send({ type: 'watch', match: x.id }); } }, 'Watch')));
    const champ = by(c.champ), head = c.phase === 'done' ? h('div.call', {}, h('h2.champ', {}, champ.id === c.you ? 'You are the champion' : `${champ.name} is the champion`), h('p', {}, host ? 'Play again with everyone who is still here.' : `Waiting for ${hostName} to start another.`), host && h('button.btn.go.big', { onclick: () => send({ type: 'again' }) }, 'Play again'))
      : up ? h('div.call', {}, h('h2', {}, `You play ${foe.name}`), h('p', {}, 'Starts in ', due(up), up.ready.includes(c.you) ? `. Waiting for ${foe.name} to be ready.` : ', or as soon as you are both ready.'), !up.ready.includes(c.you) && h('button.btn.go.big', { onclick: () => { sfx.click(); send({ type: 'ready' }); } }, 'I’m ready'))
      : h('div.call', {}, h('h2', {}, out ? 'You are out' : 'You are through'), h('p', {}, live.length ? `${out ? 'Stay and watch' : 'Your next opponent is being decided. Watch'} a live match below.` : 'The next match starts soon.'));
    ui.replaceChildren(h('main.lobby.cup', {}, h('div.top', {}, h('h2', {}, 'Tournament'), tools), head, h('div.bracket' + (c.rounds.length > 3 ? '.deep' : ''), {}, c.rounds.map((r, i) => h('section', {}, h('h3', {}, title(i)), h('div', {}, r.map(card)))))));
  }
  ui.querySelector('.lobby').scrollTop = at; const s = ui.querySelector('.maps, .bracket'); if (s) s.scrollLeft = along;
  if (c.phase !== 'lobby' && !old) { const i = c.rounds.findIndex((r) => r.some((x) => x.state !== 'done')); if (i > 0) s.scrollLeft = s.children[i].offsetLeft; } // on a phone, open on the round being played
}
function lineScore(s) { const n = Math.max(G.settings.innings, s.frames[0].length, s.frames[1].length); return h('table', {}, h('tr', {}, h('th', {}, ''), Array.from({ length: n }, (_, i) => h('th', {}, String(i + 1))), h('th', {}, 'R')), [1, 0].map((t) => h('tr', {}, h('td', {}, names()[t]), Array.from({ length: n }, (_, i) => h('td', {}, String(s.frames[t][i] ?? '–'))), h('td', {}, String(s.score[t]))))); }
function showOver(m, won) {
  const s = m.state, a = s.stats[G.you], b = s.stats[1 - G.you], row = (n, k, u = '') => [h('b', {}, `${a[k]}${u}`), h('span.dim', {}, n), h('b', {}, `${b[k]}${u}`)];
  const S = m.series, more = S && !S.done, game = S?.lines[0].length, short = matchMedia('(max-width:640px)').matches;
  const acts = G.career ? h('div.acts', {}, h('button.btn.go', { onclick: leave }, 'Continue')) : cup ? h('div.acts', {}, h('button.btn.go', { onclick: toCup }, 'Back to the bracket')) : h('div.acts', {}, h('button.btn.go', { id: 'again', disabled: m.why === 'forfeit', onclick: (e) => { e.target.disabled = true; e.target.textContent = 'Waiting for them…'; send({ type: 'rematch' }); } }, more ? `Play game ${game + 1}` : S ? 'New series' : 'Rematch'), h('button.btn', { onclick: leave }, more ? 'Leave the series' : 'Main menu'), more && h('span.dim', { css: { 'align-self': 'center' } }, 'Starts by itself in ', h('span', { 'data-due': performance.now() + m.ms }, inSecs(m.ms))));
  const games = S && [h('p', { css: { 'font-weight': 700, 'font-size': '21px' } }, `Best of ${S.best}. ${standing(S)}.`), h('table.set', {}, h('tr', {}, h('th', {}, 'Series'), S.lines[0].map((_, i) => h('th', {}, `${short ? 'G' : 'Game '}${i + 1}`)), h('th', {}, 'Wins')), [G.you, 1 - G.you].map((t) => h('tr', {}, h('td', {}, names()[t]), S.lines[t].map((r, i) => h('td' + (r > S.lines[1 - t][i] ? '.w' : ''), {}, String(r))), h('td', {}, String(S.wins[t])))))];
  openModal(h('h2', { css: { 'font-size': S || G.pay?.champion >= 0 ? '58px' : '76px', color: won ? 'var(--gold)' : m.winner < 0 ? 'var(--cream)' : 'var(--red)' } }, m.winner < 0 ? 'Tie game' : G.pay?.champion >= 0 ? (G.pay.champion === 4 ? 'World Series champions' : 'Champions') : G.watch ? `${names()[m.winner]} wins` : `You ${won ? 'win' : 'lose'}${more ? ` game ${game}` : S ? ' the series' : ''}`), m.why === 'forfeit' && h('p', {}, `${names()[1 - m.winner]} left the match.`), { hits: 1, strikeouts: 1, coin: 1 }[m.why] && h('p', {}, `Still tied after extra innings, so ${names()[m.winner]} ${cup ? 'goes through' : 'wins'} on ${{ hits: 'more hits', strikeouts: 'more strikeouts', coin: 'a coin toss' }[m.why]}.`), G.pay && career.report(G.pay), G.career && acts, games, S && acts, S && h('label.f', {}, `Game ${Math.max(1, game)}`), lineScore(s),
    h('div.vsstat', {}, h('span', {}, names()[G.you]), h('span', {}, ''), h('span', {}, otherName()), row('Hits', 'hits'), row('Home runs', 'hr'), row('Longest homer', 'far', ' ft'), row('Strikeouts thrown', 'k'), row('Perfect Perfects', 'pp'), row('Perfect pitches', 'aces'), row('Hardest hit', 'topEv', ' mph'), row('Fastest pitch', 'topMph', ' mph'), a.ko + b.ko > 0 && row('Fights won', 'ko')),
    !S && !G.career && acts);
}

// ---------- in-game display ----------
let H = {};
function buildHud() {
  hud.hidden = false; const T = (i) => { const n = h('b', {}, '0'); H['r' + i] = n; return h('div.tm', {}, h('i', { css: { background: G.players[i].look.primary } }), h('span', {}, G.players[i].name), G.series && h('em.wins', { 'aria-label': `${G.series.wins[i]} games won` }, Array.from({ length: (G.series.best + 1) / 2 }, (_, k) => h('i' + (k < G.series.wins[i] ? '.on' : '')))), n); };
  const dots = (c, n) => h('span.' + c, {}, c.toUpperCase(), Array.from({ length: n }, () => h('i'))), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 60 44'); svg.setAttribute('width', 62); svg.setAttribute('role', 'img');
  H.bases = [[46, 28], [30, 12], [14, 28]].map(([x, y]) => { const r = document.createElementNS(ns, 'rect'); for (const [k, v] of Object.entries({ x: x - 8, y: y - 8, width: 16, height: 16, transform: `rotate(45 ${x} ${y})` })) r.setAttribute(k, v); svg.append(r); return r; }); H.svg = svg;
  H.throw = press(h('button.main', {}, ''), (e) => { sfx.click(); startCharge(stamp(e)); }, (e) => release(stamp(e))); H.swingB = press(h('button.main', {}, 'Swing'), (e) => swing(stamp(e), false)); H.powB = press(h('button.alt', {}, 'Power'), (e) => swing(stamp(e), true)); H.emo = h('button.main.go', { onclick: emote }, 'Emote'); H.skip = h('button.main', { onclick: () => send({ type: 'skip' }) }, 'Skip');
  hud.replaceChildren(h('div.bug', {}, h('div', {}, T(1), T(0)), h('div.sit', {}, svg, (H.inn = h('div.inn'))), (H.cnt = h('div.cnt', {}, dots('b', 3), dots('s', 2), dots('o', 2)))),
    (H.role = h('div.role')), (H.traits = h('div.traits')), h('div.tr', {}, (H.clock = h('b', { css: { font: '900 34px var(--disp)' } })), h('button.btn' + (G.watch ? '' : '.burger'), { onclick: pause }, G.watch ? 'Stop watching' : 'Menu')), (H.last = h('div.last', { hidden: true })), (H.swing = h('div.swing', { hidden: true })), (H.ars = h('div.arsenal')), (H.pow = h('div.power')), (H.run = h('div.run')), (H.pad = h('div.pad')), (H.hint = h('div.hint')), (H.emoD = h('button.btn.go.emo', { hidden: true, onclick: emote }, 'Emote (E)'))); renderHud();
}
function pause() { if (G.watch) return toCup(); openModal(h('h2', {}, 'Match menu'), h('p.dim', {}, G.series ? `Game ${G.series.lines[0].length + 1} of a best of ${G.series.best}. ${standing(G.series)}. ` : '', 'The match keeps going while this is open.'), lineScore(G.state), h('div.acts', {}, h('button.btn.go', { onclick: closeModal }, 'Back to the game'), touch() && G.phase === 'await' && [pitching() && restArms(G.state, G.you).length > 0 && h('button.btn', { onclick: () => { closeModal(); pen(); } }, `Bullpen (arm ${Math.round(G.state.stamina[G.you])}%)`), !G.state.armed[G.you] && h('button.btn', { onclick: () => { closeModal(); pickPower(); } }, 'Change power-up')], h('button.btn', { onclick: help }, 'How to play'), settingsButtons(), h('button.btn', { onclick: leave }, cup ? 'Leave the tournament' : G.career ? 'Walk out (counts as a loss)' : 'Forfeit and leave'))); }
function renderHud() {
  if (!G || hud.hidden) return; const s = G.state, me = G.you, P = pitching(), prof = G.men[me];
  H.r0.textContent = s.score[0]; H.r1.textContent = s.score[1]; H.inn.replaceChildren(h('small', {}, s.top ? 'TOP' : 'BOT'), String(s.inning)); H.bases.forEach((r, i) => r.setAttribute('fill', s.bases[i] ? '#ffc44d' : '#2e2742')); H.svg.setAttribute('aria-label', 'Runners on: ' + (['first', 'second', 'third'].filter((_, i) => s.bases[i]).join(', ') || 'none'));
  [['b', s.balls], ['s', s.strikes], ['o', s.outs]].forEach(([c, n]) => H.cnt.querySelectorAll(`.${c} i`).forEach((e, i) => e.classList.toggle('on', i < n)));
  const wait = G.phase === 'await'; H.role.replaceChildren(h('b', {}, G.watch ? `${names()[me]} is hitting` : P ? 'You are pitching' : 'You are hitting'), h('span', {}, G.watch ? `${otherName()} is pitching` : wait || G.phase === 'flight' || G.phase === 'sent' ? (P ? `${prof.name} pitching to ${G.men[1 - me].name}` : `${prof.name} up, batting ${nth(s.up[me])}. ${G.men[1 - me].name} on the mound`) : ''));
  const live = G.phase === 'result' && G.res?.kind === 'play'; H.pow.hidden = G.watch || live || ['charge', 'brawl'].includes(G.phase); H.ars.hidden = !P || H.pow.hidden || (touch() && (!wait || G.power != null)); H.role.hidden = G.phase === 'brawl' || (touch() && !G.watch); renderTraits(); H.ars.classList.toggle('many', prof.pitcher.pitches.length > 5); if (P) H.ars.replaceChildren(...prof.pitcher.pitches.map((id, i) => h('button', { css: { '--c': D.PITCHES[id].color }, ...pressed(G.pick === i), onclick: () => pickPitch(i) }, h('kbd', {}, String(i + 1)), D.PITCHES[id].name, h('em', {}, `${D.PITCHES[id].mph + K.parkFor(G.settings).mph}`))), h('p', {}, s.streak >= 2 && prof.pitcher.pitches[G.pick] === s.last ? `They have seen ${s.streak} of these in a row.` : D.PITCHES[prof.pitcher.pitches[G.pick]].blurb), h('button.pen' + (s.stamina[me] < 35 && restArms(s, me).length ? '.hot' : '') + (s.stamina[me] < 50 && restArms(s, me).length ? '.tired' : ''), { disabled: !wait || G.power != null || !restArms(s, me).length, onclick: pen }, touch() ? `Bullpen (arm ${Math.round(s.stamina[me])}%)` : 'Bullpen (B)'), h('p', {}, `Arm: ${Math.round(s.stamina[me])}%`, h('div.meter', {}, h('i', { css: { width: s.stamina[me] + '%', background: s.stamina[me] < 35 ? 'var(--red)' : 'var(--green)' } }))));
  const from = stealer(s.bases), nRun = from ? D.roster(G.players[1 - s.pitcher]).bats[s.on[from - 1]] : null; H.run.hidden = !nRun || G.watch || !wait; H.run.classList.toggle('p', P);
  if (!H.run.hidden) { const fast = Math.round(D.statsFor(D.HITTER_TYPES, nRun.hitter, nRun.look.build).speed), left = PICKOFFS - s.throws; H.run.replaceChildren(h('small', {}, h('span', {}, `${nRun.name} on ${BASE[from]}, `), `speed ${fast}`), P ? h('button.btn', { disabled: !left || G.power != null, onclick: pickoff }, `Throw to ${BASE[from]}${touch() ? (left ? ` (${left})` : '') : ' (T)'}`) : h('button.btn' + (G.steal ? '.on' : ''), { ...pressed(!!G.steal), onclick: steal }, G.steal ? 'Stealing. Cancel' : `Steal ${BASE[from + 1]}${touch() ? '' : ' (R)'}`), ...(P && !touch() ? [h('small', {}, left ? `${left} left for this batter` : 'None left for this batter')] : [])); }
  const sig = D.powerOf(G.players[me], prof, P ? 'pitcher' : 'hitter'), e = Math.round(s.energy[me]), full = e >= 100; H.pow.className = 'power' + (full ? ' full' : '') + (P ? '' : ' bat');
  if (touch()) H.pow.replaceChildren(full && !s.armed[me] ? h('button.btn.on', { onclick: arm }, `Use ${sig.name}`) : h('button.pill', { disabled: !wait || s.armed[me], 'aria-label': `Power-up: ${sig.name}, ${e}%. Change`, onclick: pickPower }, h('small', {}, s.armed[me] ? 'On for the next pitch' : 'Power-up'), h('b', {}, sig.name), h('div.meter', {}, h('i', { css: { width: e + '%' } }))));
  else H.pow.replaceChildren(h('div.h', {}, h('em', {}, 'Power-up'), h('span', {}, s.armed[me] ? 'On for the next pitch' : full ? 'Ready' : `${e}%`)), h('div.h', {}, h('b', {}, sig.name), h('button.chg', { disabled: !wait || s.armed[me], onclick: pickPower }, touch() ? 'Power-ups' : 'Change')), h('div.meter', {}, h('i', { css: { width: e + '%' } })), h('small', {}, sig.blurb), ...(full && !s.armed[me] ? [h('button.btn.on', { onclick: arm }, touch() ? `Use ${sig.name}` : `Use ${sig.name} (Q)`)] : []));
  if (full && !s.armed[me] && !G.told && !G.watch && !touch()) { G.told = true; toast(`Your power-up is ready. Press Q or click Use ${sig.name}.`); }
  const show = canEmote(); if (show) H.emoD.textContent = `${D.CELEBRATIONS[prof.look.emote].name} (E)`; H.emoD.hidden = !show || touch(); const homer = G.phase === 'result' && (!P && G.gloat || G.shown && G.res?.play?.result === 'HR'); // Skip is only for the show itself: once the next pitch is due, the bat is back
  if (touch()) { // which buttons are under your thumbs
    const want = G.watch ? [] : P ? (show ? [H.emo] : ['await', 'sent'].includes(G.phase) ? [H.throw] : []) : homer ? [H.skip] : ['await', 'flight'].includes(G.phase) || (G.phase === 'result' && !live) ? [H.powB, H.swingB] : [];
    if (want.length !== H.pad.children.length || want.some((b, i) => H.pad.children[i] !== b)) H.pad.replaceChildren(...want); H.throw.textContent = G.power == null ? 'Hold to throw' : 'Tap on green'; H.throw.classList.toggle('dimmed', !wait); H.throw.classList.toggle('go', G.power != null); for (const b of [H.swingB, H.powB]) b.classList.toggle('dimmed', G.phase !== 'flight' || G.swung); H.pad.hidden = false;
  } else H.pad.hidden = true;
  H.hint.textContent = G.watch ? '' : touch() ? (s.stats[s.pitcher].pitches > 4 || !(wait || (!P && G.phase === 'flight')) ? '' : P ? 'Drag anywhere to aim. Hold Throw, let go in the gold arc.' : 'Drag anywhere to move your ring. Tap Swing as the ball arrives.') : homer ? (P ? '' : 'Press Space to skip the show') : P ? (wait ? (G.power == null ? 'Aim, hold the left button, let go in the gold arc' : 'Click when the marker crosses the green zone') : '') : D.TEMPOS[G.settings.tempo].ring ? 'Watch which zone lights up, then follow the ball. Click when the gold ring closes on your circle.' : D.TEMPOS[G.settings.tempo].hint ? 'The lit row is where it’s heading. Left click swings. Right click swings harder.' : 'Left click swings. Right click swings harder.'; const mineNext = G.watch && cup && nextUp(cup); if (mineNext) { H.hint.hidden = false; return void H.hint.replaceChildren('Your match starts in ', h('span', { 'data-due': cup.at + mineNext.ms }, inSecs(cup.at + mineNext.ms - performance.now()))); } H.hint.hidden = !H.hint.textContent || (!wait && !homer && G.res?.play?.result !== 'HR' && !(!P && G.phase === 'flight'));
  const pt = G.pitch?.pitch; H.last.hidden = !(pt && G.res); if (pt) { H.last.style.setProperty('--c', D.PITCHES[pt.type].color); H.last.replaceChildren(h('b', {}, `${Math.round(pt.mph)} mph`), D.PITCHES[pt.type].name); }
}
// strengths that are switched on right now; ones that depend on location stay hidden until the pitch
function renderTraits() {
  if (!H.traits || !G) return; const s = G.state, P = pitching(), me = G.men[G.you], wait = G.phase === 'await' && !G.watch, side = G.men[1 - s.pitcher].look.bats === 'L' ? 1 : -1; let on = [];
  if (!G.watch && (wait || G.phase === 'flight')) { const c = T.situation(s, G.men, G.settings.innings); on = P ? T.pitcherMods(D.PITCHER_TYPES[me.pitcher.type], me.pitcher.perk, { ...c, type: me.pitcher.pitches[G.pick], aimX: G.aim[0], aimY: G.aim[1], aimIn: G.aim[0] * side }).on : T.hitterMods(D.HITTER_TYPES[me.hitter.type], me.hitter.perk, c, { sure: true }).on; if (c.sameHand) on.push(`${G.men[s.pitcher].look.throws === 'L' ? 'Lefty vs lefty' : 'Righty vs righty'}${P ? '' : ': a little harder'}`); if (s.dazed[G.you]) on.push('Dazed'); }
  const key = on.join(); if (H.traits.dataset.k === key) return; H.traits.dataset.k = key; H.traits.replaceChildren(...on.map((n) => h('span' + (n === 'Dazed' || n.endsWith('harder') ? '.bad' : ''), {}, n)));
}
const pickPitch = (i) => { if (G && pitching() && i < G.men[G.you].pitcher.pitches.length && G.phase === 'await' && G.power == null) { G.pick = i; sfx.pick(); renderHud(); } };
const nth = (i) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][i], restArms = (s, i) => s.used[i].map((u, k) => k).filter((k) => !s.used[i][k] && k !== s.arm[i]);
// the bullpen: bring in somebody fresh before a pitch
const closePen = () => { if (G) G.pen = false; closeModal(); };
function pen() {
  if (!canAct() || !pitching() || G.phase !== 'await' || G.power != null || G.charge != null) return; const s = G.state, me = G.you; G.pen = true; sfx.click();
  openModal(h('h2', {}, 'Bullpen'), h('p.dim', {}, 'A new pitcher comes in with a rested arm. Whoever leaves the mound is done for this game.'), h('div.staff', {}, D.roster(G.players[me]).arms.map((p, k) => { const now = k === s.arm[me], done = s.used[me][k]; return h('div.arm' + (done ? '.done' : ''), {}, h('i', { css: { background: p.look.primary } }), h('div', {}, h('b', {}, p.name), h('small', {}, `${D.PITCHER_TYPES[p.pitcher.type].name} · ${p.look.throws === 'L' ? 'Left' : 'Right'}-handed`), h('small', {}, p.pitcher.pitches.map((id) => D.PITCHES[id].name).join(', '))), h('span', {}, `Arm ${Math.round(s.fresh[me][k])}%`), now || done ? h('em', {}, now ? 'Pitching now' : 'Done') : h('button.btn.go', { onclick: () => { sfx.pick(); send({ type: 'sub', arm: k }); closePen(); } }, 'Bring in')); })), h('div.acts', {}, h('button.btn', { onclick: closePen }, 'Keep pitching')));
}
const canEmote = () => !!G && !G.watch && G.phase === 'result' && G.shown && !!G.res?.k && pitching() && !G.gloat, emote = () => { if (canEmote()) { sfx.click(); send({ type: 'emote' }); } };
const steal = () => { if (canAct() && !pitching() && G.phase === 'await' && stealer(G.state.bases)) { sfx.pick(); send({ type: 'steal', on: !G.steal }); } };
const pickoff = () => { if (canAct() && pitching() && G.phase === 'await' && G.power == null && G.charge == null && G.state.throws < PICKOFFS && stealer(G.state.bases)) { sfx.click(); send({ type: 'pickoff' }); } };
const arm = () => { if (G && G.phase === 'await' && G.state.energy[G.you] >= 100) send({ type: 'arm' }); };

// ---------- controls ----------
const mouse = [innerWidth / 2, innerHeight / 2], stamp = (e) => (e.timeStamp > 0 && Math.abs(performance.now() - e.timeStamp) < 250 ? e.timeStamp : performance.now()) / 1000;
let drag = null; // the finger that is aiming: it moves the ring like a trackpad, so it never covers what you are looking at
const GAIN = 1.35;
function dragAim(e) {
  const dx = (e.clientX - drag.x) * GAIN, dy = (e.clientY - drag.y) * GAIN; drag.x = e.clientX; drag.y = e.clientY; if (!G || !['await', 'flight'].includes(G.phase) || G.swung || G.power != null) return;
  const [a, b] = engine.toScreen(...G.aim), [x, y] = engine.toPlate(a + dx, b + dy); if (Number.isFinite(x)) aimAt(x, y);
}
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') setTouch(true); else if (e.pointerType === 'mouse' && matchMedia('(pointer: fine)').matches) setTouch(false); }, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => { if (drag?.id === e.pointerId) drag = null; });
addEventListener('pointerup', unlock); // iPhones only allow sound once a finger lifts
addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') { if (drag?.id === e.pointerId) dragAim(e); return; } mouse[0] = e.clientX; mouse[1] = e.clientY; });
addEventListener('contextmenu', (e) => { if (screen === 'game') e.preventDefault(); });
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
const RATE = 1 / 1.0;
const canAct = () => G && !G.watch && modal.hidden;
function startCharge(now) { if (canAct() && G.phase === 'await' && pitching() && G.charge == null) { if (G.power != null) return lock(now); G.charge = now; } }
// after the power meter, a marker sweeps across the release bar
const mySweet = () => sweetSpot(D.statsFor(D.PITCHER_TYPES, G.men[G.you].pitcher, G.men[G.you].look.build), D.TEMPOS[G.settings.tempo]);
const marker = (now) => { const u = (now - G.sweep) / D.TEMPOS[G.settings.tempo].sweep; return u < 1 ? -1 + 2 * u : 3 - 2 * u; };
function lock(now) { if (!G || G.power == null || G.phase !== 'await') return; const acc = clamp(marker(now), -1, 1), good = Math.abs(acc) <= mySweet(); sfx.lock(good); send({ type: 'pitch', pitch: G.men[G.you].pitcher.pitches[G.pick], x: G.aim[0], y: G.aim[1], charge: G.power, acc }); G.power = null; G.phase = 'sent'; G.locked = { acc, good, at: now }; renderHud(); }
function release(now) { if (!G || G.charge == null) return; const c = clamp((now - G.charge) * RATE, 0, 1); G.charge = null; if (c < 0.12 || G.phase !== 'await') return; G.power = c; G.sweep = now; renderHud(); }
function swing(now, power) { if (!canAct() || G.phase !== 'flight' || pitching() || G.swung) return; const t = now - engine.p.t0; if (t < 0 || t > G.pitch.pitch.T + 0.12) return; G.swung = true; if (touch()) renderHud(); send({ type: 'swing', id: G.pitch.id, t, x: G.aim[0], y: G.aim[1], power }); engine.doSwing(t, G.aim[0], G.aim[1], power); }
view.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { drag ??= { id: e.pointerId, x: e.clientX, y: e.clientY }; return; } mouse[0] = e.clientX; mouse[1] = e.clientY; if (!G) return; if (G.phase === 'brawl') return punch(e.button === 2 ? 'hook' : 'jab'); if (G.power == null) updateAim(); const n = stamp(e); if (pitching()) { if (e.button === 0) startCharge(n); } else swing(n, e.button === 2 || e.shiftKey); });
addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch' && e.button === 0) release(stamp(e)); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && G && G.phase !== 'over') return modal.hidden ? pause() : closeModal(); if (e.target.matches?.('input') || !canAct() || e.repeat) return;
  const key = e.key.toLowerCase(); if (G.phase === 'charge' && key === 'f' && H.ask) return H.ask.querySelector('button').click();
  if (G.phase === 'brawl') { if (e.code === 'Space') { e.preventDefault(); G.block = true; punch('block'); } else if (key === 'j') punch('jab'); else if (key === 'k') punch('hook'); return; }
  if (e.code === 'Space' && G.phase === 'result' && !pitching() && (G.gloat || G.res?.play?.result === 'HR')) { e.preventDefault(); return send({ type: 'skip' }); }
  if (key === 'e') return emote(); if (key === 'b') return pen(); if (key === 'r') return steal(); if (key === 't') return pickoff();
  if (/^[1-7]$/.test(e.key)) pickPitch(+e.key - 1); else if (e.key.toLowerCase() === 'q') arm(); else if (e.code === 'Space') { e.preventDefault(); if (pitching()) startCharge(stamp(e)); else swing(stamp(e), e.shiftKey); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space') { if (G?.phase === 'brawl') { G.block = false; punch('drop'); } else release(stamp(e)); } });
addEventListener('blur', () => { if (G) { G.charge = null; if (G.block) { G.block = false; punch('drop'); } } });
function aimAt(x, y) { const lim = pitching() ? 0.95 : 0.65; G.aim = [clamp(x, -lim, lim), clamp(y, 0.2, 1.65)]; }
function updateAim() { if (touch() || !G || !['await', 'flight'].includes(G.phase) || G.swung || G.power != null) return; const [x, y] = engine.toPlate(...mouse); if (Number.isFinite(x)) aimAt(x, y); }

// ---------- overlay: zone, reticles, marks ----------
const cx = over.getContext('2d');
function sizeOver() { const p = Math.min(devicePixelRatio || 1, 2); over.width = innerWidth * p; over.height = innerHeight * p; cx.setTransform(p, 0, 0, p, 0, 0); } addEventListener('resize', sizeOver); sizeOver();
// An iPhone reports its new size a moment after it has been turned.
for (const [on, ev] of [[window, 'orientationchange'], [window, 'pageshow'], [window.visualViewport, 'resize']]) on?.addEventListener(ev, () => { for (const ms of [60, 350]) setTimeout(() => { if (view.dataset.s !== `${innerWidth}x${innerHeight}`) { view.dataset.s = `${innerWidth}x${innerHeight}`; scrollTo(0, 0); dispatchEvent(new Event('resize')); } }, ms); });
// no pinch or double-tap zoom in the middle of an at-bat
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
// keep the screen on while a match is being played
let awake = null; const stayAwake = async () => { const want = !!G && document.visibilityState === 'visible'; if (want && !awake && navigator.wakeLock) { try { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); } catch { awake = null; } } else if (!want && awake) { awake.release().catch(() => {}); awake = null; } }; setInterval(stayAwake, 4000);
// Coming back from another app: a phone may have dropped the line without saying so.
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; stayAwake(); lastT = performance.now(); if (!session.get() || !ws) return; if (ws.readyState > 1) return connect(); const was = heard; ping(); setTimeout(() => { if (heard === was && ws?.readyState === 1 && document.visibilityState === 'visible') { ws.onclose = null; ws.close(); ws = null; connect(); } }, 2500); });
let inked = false;
function drawOver(now) {
  if (inked) cx.clearRect(0, 0, innerWidth, innerHeight); inked = false; if (!G || !['await', 'sent', 'flight', 'result'].includes(G.phase) || ['play', 'tour', 'emote', 'steal'].includes(engine.mode)) return; inked = true;
  const P = pitching(), S = (x, y) => engine.toScreen(x, y), [x0, y0] = S(-ZONE.x, ZONE.y1), [x1, y1] = S(ZONE.x, ZONE.y0), unit = Math.abs(x1 - x0) / (ZONE.x * 2), pt = engine.pitchT(), pk = G.pitch;
  cx.lineWidth = 2; cx.strokeStyle = 'rgba(246,236,216,.75)'; cx.strokeRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0); cx.strokeStyle = 'rgba(246,236,216,.16)'; cx.lineWidth = 1; cx.beginPath(); for (const k of [1 / 3, 2 / 3]) { cx.moveTo(x0 + (x1 - x0) * k, y0); cx.lineTo(x0 + (x1 - x0) * k, y1); cx.moveTo(x0, y0 + (y1 - y0) * k); cx.lineTo(x1, y0 + (y1 - y0) * k); } cx.stroke();
  for (const m of G.marks) { const [a, b] = S(m.x, m.y); cx.globalAlpha = 0.6; cx.fillStyle = m.color; cx.beginPath(); cx.arc(a, b, unit * 0.036, 0, 7); cx.fill(); cx.globalAlpha = 1; }
  const [ax, ay] = S(...G.aim), prof = G.men[G.you];
  if (P && G.phase === 'await') {
    const c = D.PITCHES[prof.pitcher.pitches[G.pick]].color, r = 30; cx.lineWidth = 3; cx.strokeStyle = c; cx.beginPath(); cx.arc(ax, ay, unit * 0.037, 0, 7); cx.stroke();
    const ch = G.charge == null ? 0 : clamp((now - G.charge) * RATE, 0, 1), A = -Math.PI / 2; cx.lineWidth = 8; cx.strokeStyle = 'rgba(20,17,31,.8)'; cx.beginPath(); cx.arc(ax, ay, r, 0, 7); cx.stroke();
    cx.strokeStyle = '#ffc44d'; cx.beginPath(); cx.arc(ax, ay, r, A + 6.283 * 0.8, A + 6.283 * 0.9); cx.stroke(); if (ch) { cx.lineWidth = 4; cx.strokeStyle = Math.abs(ch - 0.85) < 0.05 ? '#fff' : ch > 0.9 ? '#ff5436' : '#6fe08c'; cx.beginPath(); cx.arc(ax, ay, r, A, A + 6.283 * ch); cx.stroke(); }
    const pp = prof.pitcher, st = D.statsFor(D.PITCHER_TYPES, pp, prof.look.build), bk = breakOf(pp.pitches[G.pick], st, K.parkFor(G.settings), D.TEMPOS[G.settings.tempo], pp.slot, prof.look.throws, D.focusMods(pp.focus[pp.pitches[G.pick]])); cx.fillStyle = c; // which way it will move
    for (let i = 1; i <= 7; i++) { const q = i / 8, [a, b] = S(G.aim[0] - bk[0] * q ** 1.6, G.aim[1] - bk[1] * q ** 1.6 + 0.0); cx.globalAlpha = 0.9 - q * 0.75; cx.beginPath(); cx.arc(a, b, 4.5 - q * 2.5, 0, 7); cx.fill(); } cx.globalAlpha = 1;
    if (ch >= 1) release(now);
    if (G.power == null) drawRelease(-1, null); else { const m = marker(now); drawRelease(m, null); if (m <= -1 && now > G.sweep + 0.3) lock(now); }
  }
  if (P && G.locked && now - G.locked.at < 1.4 && G.phase !== 'await') drawRelease(G.locked.acc, G.locked);
  if (!P && !G.watch && ['await', 'flight', 'result'].includes(G.phase)) {
    const st = D.statsFor(D.HITTER_TYPES, prof.hitter, prof.look.build), ez = D.TEMPOS[G.settings.tempo], hm = T.hitterMods(D.HITTER_TYPES[prof.hitter.type], prof.hitter.perk, T.situation(G.state, G.men, G.settings.innings), { sure: true, sig: pk?.sigH }), grow = K.parkFor(G.settings).reach * hm.reach * D.styleMods(prof.hitter).reach * (pk?.sigH === 'slicer' ? 1.18 : 1) * (pk?.sigP === 'intimidator' ? 0.88 : 1), r = swingRadius(st, false, ez) * unit * grow, q = swingRadius(st, true, ez) * unit * grow; cx.lineWidth = 8; cx.strokeStyle = 'rgba(20,17,31,.55)'; cx.beginPath(); cx.ellipse(ax, ay, r * 1.45, r, 0, 0, 7); cx.stroke(); cx.lineWidth = 4; cx.strokeStyle = G.swung ? '#ffc44d' : prof.look.glow; cx.stroke(); cx.lineWidth = 1.5; cx.globalAlpha = 0.55; cx.beginPath(); cx.ellipse(ax, ay, q * 1.45, q, 0, 0, 7); cx.stroke(); cx.globalAlpha = 1; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(ax, ay, 3, 0, 7); cx.fill();
    if (pk && G.phase === 'flight') { const [tx, ty] = pk.pitch.target, left = pk.pitch.T - SWING_LEAD - pt;
      if (pk.sigH === 'oracle') { if (pt > 0) { const [a, b] = S(tx, ty); cx.strokeStyle = '#ffc44d'; cx.lineWidth = 3; cx.setLineDash([6, 5]); cx.beginPath(); cx.arc(a, b, unit * 0.15, 0, 7); cx.stroke(); cx.setLineDash([]); } } // the Oracle's signature sees roughly where it will cross
      else if (ez.hint && pt < 0.12) { // one ninth or one row of the zone lights up through the windup and is gone as the ball leaves the hand; a ball off the plate lights the nearest one
        const cell = (v, lo, hi) => clamp(Math.floor((v - lo) / (hi - lo) * 3), 0, 2), row = ez.hint === 'row', i = row ? 0 : cell(tx, -ZONE.x, ZONE.x), j = cell(ty, ZONE.y0, ZONE.y1), w = ZONE.x * 2 / 3, hh = (ZONE.y1 - ZONE.y0) / 3, [a, b] = S(-ZONE.x + w * i, ZONE.y0 + hh * (j + 1)), [c, d] = S(-ZONE.x + w * (row ? 3 : i + 1), ZONE.y0 + hh * j);
        cx.globalAlpha = clamp((0.12 - pt) / 0.12, 0, 1); cx.fillStyle = 'rgba(255,196,77,.5)'; cx.fillRect(a, b, c - a, d - b); cx.strokeStyle = '#ffc44d'; cx.lineWidth = 4; cx.strokeRect(a, b, c - a, d - b); cx.globalAlpha = 1; }
      if (ez.ring && !G.swung && pt > 0) { const now_ = Math.abs(left) < 0.09, k = 1 + 1.1 * clamp(left / (pk.pitch.T * 0.8), 0, 1); cx.strokeStyle = now_ ? '#6fe08c' : '#ffc44d'; cx.lineWidth = now_ ? 8 : 4; cx.beginPath(); cx.ellipse(ax, ay, r * 1.45 * k, r * k, 0, 0, 7); cx.stroke(); if (now_) { cx.font = '900 34px "Big Shoulders Display"'; cx.textAlign = 'center'; cx.fillStyle = '#6fe08c'; cx.fillText('SWING', ax, ay + r + 34); } } } // timing only: it closes on your own circle
    if (pk && G.phase === 'flight' && pt / pk.pitch.T > pk.read) { cx.font = '900 26px "Big Shoulders Display"'; cx.textAlign = 'center'; cx.fillStyle = D.PITCHES[pk.pitch.type].color; cx.fillText(D.PITCHES[pk.pitch.type].name.toUpperCase(), (x0 + x1) / 2, y0 - 22); }
  }
}

// The release slider. It is on screen the whole time you pitch: dim while you build power, bright once the marker is moving.
function drawRelease(m, done) {
  const live = done || G.power != null, side = touch() && innerHeight > innerWidth, room = innerWidth - 156, x = side ? room / 2 + 6 : innerWidth / 2, w = side ? Math.min(150, room / 2 - 14) : touch() ? Math.min(170, innerWidth * 0.17) : Math.min(190, innerWidth * 0.16), s = mySweet() * w, Y = side ? H.pow.getBoundingClientRect().bottom - 82 : innerHeight - (touch() ? 44 : 128), bar = (c, a) => { cx.fillStyle = c; cx.fillRect(x - a, Y - 11, a * 2, 22); };
  cx.fillStyle = '#14111f'; if (touch()) cx.fillRect(x - w - 6, Y - 17, w * 2 + 12, 34); else cx.fillRect(x - w - 12, Y - 50, w * 2 + 24, 74); cx.globalAlpha = live ? 1 : 0.5; bar('#ff5436', w); bar('#ffc44d', Math.min(w, s * 2.4)); bar('#6fe08c', s); cx.globalAlpha = 1;
  const X = x + clamp(m, -1, 1) * w; cx.fillStyle = '#14111f'; cx.fillRect(X - 6, Y - 18, 12, 36); cx.fillStyle = '#fff'; cx.fillRect(X - 4, Y - 16, 8, 32);
  if (touch() && !live) return; if (touch()) { cx.shadowColor = '#000'; cx.shadowBlur = 8; }
  cx.font = `900 ${side ? 20 : 24}px "Big Shoulders Display"`; cx.textAlign = 'center'; cx.fillStyle = done ? (done.good ? '#6fe08c' : '#ffc44d') : live ? '#fff' : '#b9adc4'; cx.fillText(done ? (G.pitch?.pitch.perfect && G.phase !== 'sent' ? `PERFECT PITCH${G.pitch.hot > 1 ? ` x${G.pitch.hot}` : ''}` : done.good ? 'GOOD RELEASE' : done.acc < 0 ? 'EARLY, IT WILL SAIL' : 'LATE, IT WILL DIVE') : live ? (touch() ? 'TAP ON GREEN' : 'CLICK ON GREEN') : 'RELEASE', x, Y - 24); cx.shadowBlur = 0;
}

// ---------- loop ----------
let lastT = performance.now();
function frame(n) {
  requestAnimationFrame(frame); const ms = n - lastT, dt = ms / 1000; lastT = n; engine.steady(ms, !G || ['await', 'over', 'switch'].includes(G.phase)); engine.tick = n / 1000; engine.frame(dt); updateAim(); drawOver(n / 1000); engine.tick = null;
  if (G && !hud.hidden) { if (G.phase === 'await' && pitching()) renderTraits(); if (H.bell && G.bell) H.bell.textContent = String(Math.max(0, Math.ceil((G.bell - performance.now()) / 1000)));
    const left = Math.ceil((G.deadline - performance.now()) / 1000); H.clock.textContent = G.phase === 'await' && left <= 10 && left >= 0 ? `:${String(left).padStart(2, '0')}` : ''; }
}
// Taking a pitch is decided on a timer, so it still works if the tab is in the background.
setInterval(() => { if (G && !G.watch && G.phase === 'flight' && !pitching() && !G.swung && G.pitch && engine.pitchT() > G.pitch.pitch.T + 0.13) { G.swung = true; send({ type: 'take', id: G.pitch.id }); } }, 30);

document.fonts.load('900 40px "Big Shoulders Display"').finally(() => {
  home(); requestAnimationFrame(frame); const j = new URLSearchParams(location.search).get('join'); if (location.search) history.replaceState(null, '', '/');
  resume(j);
});
const career = careerMode({ h, ui, toast, send, sfx, engine, openModal, closeModal, locker, home, pressed, getProfile: () => profile, setProfile: (p) => { profile = p; }, screen: () => screen, toScreen: (s) => { screen = s; hud.hidden = true; modal.hidden = true; G = null; }, playing: () => !!G || !!session.get() });
async function resume(j) {
  if (session.get() && !j) return connect(); const s = session.get() || session.saved(); // the page was closed and opened again: go straight back, unless another tab is playing that seat
  if (s?.token && (!j || j.toUpperCase() === s.code) && !(await inUse(s.token)) && screen === 'home') { back = { join: j }; session.set(s); toast('Getting you back into your match…'); return connect(); }
  if (j) { sessionStorage.removeItem('bv-session'); send({ type: 'join', code: j, profile }); }
}
window.BV = { engine, get G() { return G; }, get cup() { return cup; }, D };
