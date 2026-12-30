// Screens, controls and the connection. Drawing the world is engine.js; the rules live on the server.
import { Engine } from './engine.js';
import { sfx, crowd, unlock, toggleSound, soundOn } from './audio.js';
import * as D from '/shared/data.js';
import { ZONE, SWING_LEAD, swingRadius, pitchPos } from '/shared/physics.js';

const $ = (s) => document.querySelector(s), ui = $('#ui'), hud = $('#hud'), modal = $('#modal'), over = $('#over'), view = $('#view');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// h('div.card', {onclick, ...}, children) builds elements; text is always inserted as text, never as HTML
function h(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'css') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat(9).filter((c) => c != null && c !== false)); return e;
}
const pressed = (v) => ({ 'aria-pressed': String(!!v) });

let engine; try { engine = new Engine(view); } catch (e) { document.body.prepend(h('div.box', { css: { position: 'fixed', inset: '20% 10% auto', 'z-index': 9 } }, h('h2', {}, 'No 3D graphics'), h('p', {}, 'This browser could not start WebGL. Turn on hardware acceleration in its settings, or try Chrome, Edge or Firefox.'))); throw e; }
let profile; try { profile = D.cleanProfile(JSON.parse(localStorage.getItem('bv-profile')) || D.DEFAULT_PROFILE); } catch { profile = D.cleanProfile(D.DEFAULT_PROFILE); }
const saveProfile = () => { localStorage.setItem('bv-profile', JSON.stringify(profile)); send({ type: 'profile', profile }); };

// ---------- connection ----------
let ws, queue = [], rtt = 0, wantClosed = false, retry = 0;
const session = { get: () => { try { return JSON.parse(sessionStorage.getItem('bv-session')); } catch { return null; } }, set: (s) => (s ? sessionStorage.setItem('bv-session', JSON.stringify(s)) : sessionStorage.removeItem('bv-session')) };
function send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else if (['create', 'join', 'quick', 'solo'].includes(m.type)) { queue = [m]; connect(); } }
function connect() {
  if (ws && ws.readyState < 2) return; ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { retry = 0; const s = session.get(); if (s && !queue.length) ws.send(JSON.stringify({ type: 'rejoin', ...s })); queue.forEach((m) => ws.send(JSON.stringify(m))); queue = []; ping(); };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); on[m.type]?.(m); };
  ws.onclose = (e) => { if (e.code === 4000) return toast('This match was opened in another tab.'); if (session.get() || queue.length) { if (retry++ < 14) { toast('Connection lost. Reconnecting…'); setTimeout(connect, Math.min(4000, 400 * retry)); } else { session.set(null); toast('Could not reach the game server.'); home(); } } };
}
function ping() { if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'ping', t: performance.now(), rtt })); }
setInterval(ping, 2500);

// ---------- state ----------
let G = null, lobby = null, screen = 'home';
const names = () => G.players.map((p) => p.name), pitching = () => G.state.pitcher === G.you, otherName = () => G.players[1 - G.you].name;
const on = {
  pong(m) { const r = performance.now() - m.t; rtt = rtt ? rtt * 0.7 + r * 0.3 : r; },
  joined(m) { session.set({ code: m.code, token: m.token }); },
  gone() { session.set(null); if (G || screen === 'lobby') { toast('That match has ended.'); home(); } },
  error(m) { toast(m.text); if (screen !== 'lobby') session.set(null); },
  lobby(m) { const fresh = screen !== 'lobby'; if (lobby && m.players.filter(Boolean).length > lobby.players.filter(Boolean).length && !fresh) sfx.hit(); lobby = m; G = null; if (fresh || engine.map?.id !== m.settings.map) { engine.clearCast(); engine.setMap(m.settings.map); engine.setMode('tour'); } showLobby(); },
  start(m) {
    G = { you: m.you, players: m.players, settings: m.settings, state: m.state, phase: 'intro', pick: 0, marks: [], aim: [0, 0.85] }; screen = 'game'; ui.replaceChildren(); modal.hidden = true;
    engine.setMap(m.settings.map); engine.setCast(m.players, m.state); engine.setMode(m.resumed ? myView() : 'tour'); buildHud(); if (!m.resumed) { sfx.start(); crowd(0.7); banner(D.MAPS[m.settings.map].name, `${names()[1]} at ${names()[0]}`, { long: true }); setTimeout(() => G && engine.setMode(myView()), 2700); }
  },
  await(m) { if (!G) return; clearTimeout(G.reveal); const newBatter = m.state.balls + m.state.strikes === 0; if (newBatter) G.marks = []; Object.assign(G, { state: m.state, phase: 'await', pitch: null, swung: false, charge: null, deadline: performance.now() + m.clock }); engine.resetPitch(m.state); engine.setMode(myView()); renderHud(); },
  armed(m) { if (!G) return; G.state.armed[m.seat] = true; sfx.arm(); const p = G.players[m.seat], part = G.state.pitcher === m.seat ? D.PITCHER_TYPES[p.pitcher.type] : D.HITTER_TYPES[p.hitter.type]; banner(part.sig.name, `${p.name} is charged up`, { color: p.look.glow }); renderHud(); },
  pitch(m) { if (!G) return; Object.assign(G, { phase: 'flight', pitch: m, swung: false, charge: null, res: null }); G.state.energy = m.energy; G.state.stamina = m.stamina; G.state.armed = [false, false]; engine.res = null; engine.startPitch(m, !pitching()); renderHud(); },
  result(m) {
    if (!G) return; G.res = m; engine.result(m); G.phase = 'result'; renderHud();
    const p = G.pitch?.pitch, wait = p ? Math.max(0, p.T + 0.1 - engine.pitchT()) : 0, d = m.kind === 'play' ? wait + m.play.time + (m.play.bases || !m.play.arrive ? 0.1 : 0.5) : m.kind === 'foul' ? wait + 0.35 : wait;
    G.reveal = setTimeout(() => reveal(m), d * 1000);
  },
  switch(m) { if (!G) return; if (G.res?.capped) toast('Eight runs in. That half-inning is over.'); G.state = m.state; G.phase = 'switch'; G.marks = []; engine.setCast(G.players, m.state); engine.setMode('tour'); renderHud(); const me = pitching(); banner(m.extra ? 'Extra innings' : me ? 'You pitch' : 'You hit', m.extra ? `${me ? 'You pitch' : 'You hit'}. A runner starts on second.` : `${m.state.top ? 'Top' : 'Bottom'} of inning ${m.state.inning}`, { long: true }); },
  peer(m) { if (m.left) { if (G) G.left = true; toast('Your opponent left.'); const b = $('#again'); if (b) { b.disabled = true; b.textContent = 'Opponent left'; } } else toast(m.online ? 'Your opponent is back.' : 'Your opponent dropped. Holding their spot for 45 seconds.'); },
  over(m) { if (!G) return; clearTimeout(G.reveal); G.state = m.state; G.phase = 'over'; engine.setMode('tour'); engine.setState(m.state); hud.hidden = true; const won = m.winner === G.you; if (won) sfx.hr(); else sfx.out(); crowd(1); engine.map.park.cheer(2); showOver(m, won); },
  rematch(m) { if (G && m.seat !== G.you) toast(`${otherName()} wants a rematch.`); },
};
const myView = () => (pitching() ? 'pitch' : 'bat');

function reveal(m) {
  if (!G || G.phase === 'over') return; G.state = m.state; engine.setState(m.state); engine.react(m); renderHud(); if (m.target && G.pitch) G.marks.push({ x: m.target[0], y: m.target[1], color: D.PITCHES[G.pitch.pitch.type].color });
  const mine = !pitching(), t = m.timing && mine ? `${m.timing}${m.timing === 'Perfect' ? ' timing' : `, ${Math.abs(m.dt)} ms off`}` : '', P = m.play, score = m.runs ? `${m.runs} ${m.runs > 1 ? 'runs score' : 'run scores'}` : '';
  const say = (a, b, o) => banner(a, b, o), good = '#6fe08c', bad = '#ff5436', gold = '#ffc44d';
  switch (m.kind) {
    case 'ball': sfx.ball(); return say('Ball', '', { color: good });
    case 'strike': sfx.strike(); return m.k ? (sfx.out(), crowd(0.5), say('Struck out', 'Caught looking', { color: bad })) : say('Strike', 'Called', { color: gold });
    case 'miss': return m.k ? (sfx.out(), crowd(0.5), say('Struck out', t || 'Swung through it', { color: bad })) : say('Swing and a miss', t, { color: gold });
    case 'foul': return say('Foul', t);
    case 'walk': return say('Walk', score || 'Ball four', { color: good });
    case 'hbp': return say('Hit by pitch', score || 'Take your base', { color: good });
    case 'play': {
      const info = [`${m.evMph} mph off the bat`, P.bases && !P.infield ? `${m.ft} ft` : '', score].filter(Boolean).join(' · ');
      if (P.result === 'HR') { sfx.hr(); crowd(1); return say(m.runs === 4 ? 'Grand slam' : 'Home run', `${m.ft} ft · ${m.evMph} mph off the bat${m.runs > 1 ? ` · ${m.runs} runs` : ''}`, { long: true, color: gold }); }
      if (P.bases) { sfx.hit(); crowd(0.7); return say(P.rule ? 'Ground-rule double' : ['', 'Single', 'Double', 'Triple'][P.bases], info, { color: good }); }
      sfx.out(); return say(P.how, [`To ${P.by}`, score, t].filter(Boolean).join(' · '), { color: bad });
    }
  }
}
function banner(a, b = '', { long = false, color } = {}) { const e = $('#banner'); e.className = ''; e.replaceChildren(h('b', {}, a), h('span', {}, b)); e.style.setProperty('--k', color || '#f6ecd8'); void e.offsetWidth; e.className = 'show' + (long ? ' long' : ''); }
let tt; function toast(s) { const e = $('#toast'); e.textContent = s; e.className = 'show'; clearTimeout(tt); tt = setTimeout(() => (e.className = ''), 3600); }

// ---------- screens ----------
function leave() { session.set(null); send({ type: 'leave' }); G = lobby = null; home(); }
function home() {
  screen = 'home'; G = null; hud.hidden = true; modal.hidden = true; engine.clearCast(); if (!engine.map) engine.setMap(['ringside', 'horizon', 'skyhold', 'abyss', 'tranquility', 'forge'][Math.floor(Math.random() * 6)]); engine.setMode('menu');
  const code = h('input', { type: 'text', maxLength: 4, placeholder: 'CODE', 'aria-label': 'Match code', autocomplete: 'off', onkeydown: (e) => e.key === 'Enter' && join() }), join = () => (code.value.trim().length === 4 ? send({ type: 'join', code: code.value.trim(), profile }) : (toast('Match codes are four letters.'), code.focus()));
  ui.replaceChildren(h('main.home', {},
    h('div', {}, h('h1', {}, h('span', {}, 'Baseball'), h('span.vs', {}, 'Versus')), h('p.lead', {}, 'One of you pitches. One of you hits. The ballpark is orbiting Saturn.')),
    h('div.menu', {}, h('button.btn.go', { onclick: () => send({ type: 'create', profile }) }, 'Play a friend'), h('div.row', {}, code, h('button.btn', { onclick: join }, 'Join')), h('button.btn', { onclick: () => send({ type: 'quick', profile }) }, 'Find an opponent'), h('button.btn', { onclick: () => send({ type: 'solo', profile }) }, 'Practice against the computer'), h('button.btn', { onclick: () => locker('look') }, `Locker room: ${profile.name}`)),
    h('div.foot', {}, h('button.btn.bare', { onclick: help }, 'How to play'), settingsButtons())));
}
function settingsButtons() {
  const s = h('button.btn.bare', { onclick: () => { toggleSound(); s.textContent = `Sound: ${soundOn() ? 'on' : 'off'}`; } }, `Sound: ${soundOn() ? 'on' : 'off'}`);
  const q = h('button.btn.bare', { onclick: () => { const L = ['low', 'medium', 'high']; engine.setQuality(L[(L.indexOf(engine.quality) + 1) % 3]); q.textContent = `Graphics: ${engine.quality}`; } }, `Graphics: ${engine.quality}`); return [s, q];
}
function openModal(...kids) { modal.replaceChildren(h('div.box', {}, ...kids)); modal.hidden = false; modal.querySelector('button')?.focus(); }
const closeModal = () => { modal.hidden = true; };
function help() {
  openModal(h('h2', {}, 'How to play'), h('dl', {},
    h('dt', {}, 'Pitching'), h('dd', {}, 'Pick a pitch with 1 to 5. Aim with the mouse. Hold the left button and let go when the ring reaches the gold arc. Too early or too late and the ball wanders.'),
    h('dt', {}, 'Hitting'), h('dd', {}, 'Move the ring to where the ball will cross. Left click swings. Right click swings harder with a smaller ring and tighter timing. Do nothing to take the pitch.'),
    h('dt', {}, 'Timing'), h('dd', {}, 'Swing early to pull the ball, late to push it the other way. Get the ring slightly under the ball to lift it.'),
    h('dt', {}, 'Signature'), h('dd', {}, 'Strikes, hits and good takes charge your meter. When it is full, press Q to arm your archetype’s special for the next pitch.'),
    h('dt', {}, 'Fielding'), h('dd', {}, 'Fielders and runners play on their own. You only ever control the pitcher or the hitter.')), h('div.acts', {}, h('button.btn.go', { onclick: closeModal }, 'Got it')));
}
let tab = 'look';
function locker(t = tab) {
  tab = t; const top = ui.querySelector('.scroll')?.scrollTop || 0, same = screen === 'locker' && ui.dataset.tab === t; screen = 'locker'; ui.dataset.tab = t;
  engine.setMode('locker'); engine.showcase(profile.look, t === 'hitter' ? 'hitter' : 'pitcher', profile.name);
  const L = profile.look, set = (f) => () => { f(); profile = D.cleanProfile(profile); saveProfile(); sfx.pick(); locker(); };
  const sw = (list, key, label) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, list.map((c) => h('button.sw', { css: { '--c': c }, ...pressed(L[key] === c), 'aria-label': `${label} ${c}`, onclick: set(() => (L[key] = c)) }))));
  const chips = (set_, key, label) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, Object.entries(set_).map(([id, o]) => h('button.btn' + (L[key] === id ? '.on' : ''), { ...pressed(L[key] === id), onclick: set(() => (L[key] = id)) }, o.name))));
  const part = (key, types, labels) => {
    const P = profile[key], T = types[P.type], used = Object.values(P.bonus).reduce((a, b) => a + b, 0), left = D.BONUS_POINTS - used;
    return [h('div.types', {}, Object.entries(types).map(([id, o]) => h('button.card', { ...pressed(P.type === id), onclick: set(() => { P.type = id; }) }, h('b', {}, o.name), h('small', {}, o.blurb)))),
      h('div.sig', {}, h('b', {}, `Signature: ${T.sig.name}. `), T.sig.blurb),
      h('div', {}, h('label.f', {}, `Skill points left: ${left}`), Object.entries(labels).map(([k, name]) => h('div.stat', {}, h('span', {}, name), h('div.pips', {}, Array.from({ length: 10 }, (_, i) => h('i' + (i < T.stats[k] ? '.a' : i < T.stats[k] + P.bonus[k] ? '.b' : '')))), h('div.step', {}, h('button', { disabled: !P.bonus[k], 'aria-label': `Less ${name}`, onclick: set(() => P.bonus[k]--) }, '−'), h('button', { disabled: !left || T.stats[k] + P.bonus[k] >= D.STAT_CAP, 'aria-label': `More ${name}`, onclick: set(() => P.bonus[k]++) }, '+')))))];
  };
  const body = t === 'look' ? [
    h('div.two', {}, h('div', {}, h('label.f', { htmlFor: 'pn' }, 'Name'), h('input', { id: 'pn', type: 'text', maxLength: 14, value: profile.name, onchange: (e) => { profile = D.cleanProfile({ ...profile, name: e.target.value }); saveProfile(); e.target.value = profile.name; } })), h('div', {}, h('label.f', { htmlFor: 'nn' }, 'Jersey number'), h('input', { id: 'nn', type: 'number', min: 0, max: 99, value: L.number, onchange: (e) => set(() => (L.number = e.target.value))() }))),
    chips(D.BODIES, 'body', 'Body'), chips(D.HELMETS, 'helmet', 'Headgear'), chips(D.BATS, 'bat', 'Bat'), sw(D.COLORS, 'primary', 'Jersey'), sw(D.COLORS, 'secondary', 'Trim and pants'), sw(D.SKINS, 'skin', 'Skin or crystal colour'), sw(['#58e0ff', '#7dffb0', '#ffd23d', '#ff7a3d', '#ff5a9e', '#b07bff', '#ffffff'], 'glow', 'Glow'),
    h('div.two', {}, chips({ R: { name: 'Right' }, L: { name: 'Left' } }, 'throws', 'Throws'), chips({ R: { name: 'Right' }, L: { name: 'Left' } }, 'bats', 'Bats')),
  ] : t === 'pitcher' ? [...part('pitcher', D.PITCHER_TYPES, D.P_STATS), h('div', {}, h('label.f', {}, `Your five pitches (${profile.pitcher.pitches.length} of ${D.REPERTOIRE_SIZE} chosen). Picking a new one replaces the oldest.`), h('div.pitchpick', {}, Object.entries(D.PITCHES).map(([id, p]) => { const has = profile.pitcher.pitches.includes(id); return h('button.card', { ...pressed(has), css: { '--c': p.color }, onclick: has ? null : set(() => { profile.pitcher.pitches = [...profile.pitcher.pitches.slice(1), id]; }) }, h('b', {}, p.name), h('small', {}, `${p.mph} mph. ${p.blurb}`)); })))]
    : part('hitter', D.HITTER_TYPES, D.H_STATS);
  ui.replaceChildren(h('main.locker', {}, h('header', {}, h('h2', {}, 'Locker room'), h('button.btn.go', { onclick: () => { if (lobby) { engine.clearCast(); engine.setMode('tour'); showLobby(); } else home(); } }, 'Done')),
    h('div.tabs', { role: 'tablist' }, [['look', 'Look'], ['pitcher', 'Pitcher'], ['hitter', 'Hitter']].map(([id, n]) => h('button', { role: 'tab', 'aria-selected': String(t === id), onclick: () => locker(id) }, n))), h('div.scroll', {}, body)));
  if (same) ui.querySelector('.scroll').scrollTop = top;
}
let lan = null; fetch('/info').then((r) => r.json()).then((i) => { const a = i.lan.find((x) => x.startsWith('192.168.')) || i.lan[0]; if (a) lan = `http://${a}:${i.port}`; if (screen === 'lobby') showLobby(); }).catch(() => {});
function showLobby() {
  if (screen === 'locker' && ui.querySelector('.locker') && document.activeElement?.closest?.('.locker')) return; screen = 'lobby'; hud.hidden = true; modal.hidden = true;
  const m = lobby, host = m.you === 0, me = m.players[m.you], S = m.settings, local = ['localhost', '127.0.0.1'].includes(location.hostname), link = `${local && lan ? lan : location.origin}/?join=${m.code}`, full = m.players[0] && m.players[1];
  const who = (p, side) => h('div.who', {}, h('div.bar', {}, h('i', { css: { background: p?.profile.look.primary || '#2e2742' } }), h('i', { css: { background: p?.profile.look.secondary || '#2e2742' } })), h('div.in', {}, p ? [h('h3', {}, p.profile.name), h('p.dim', {}, `${D.PITCHER_TYPES[p.profile.pitcher.type].name} · ${D.HITTER_TYPES[p.profile.hitter.type].name}`), h('p.st' + (p.ready ? '.ok' : ''), {}, p.ready ? 'Ready' : 'Getting ready')] : [h('h3.dim', {}, 'Open seat'), h('p.dim', {}, 'Waiting for someone to join')], h('p.dim', {}, side)));
  const opt = (label, set, key, name) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, set.map((v) => h('button.btn' + (S[key] === v ? '.on' : ''), { ...pressed(S[key] === v), disabled: !host && S[key] !== v, onclick: host ? () => send({ type: 'settings', [key]: v }) : null }, name(v)))));
  ui.replaceChildren(h('main.lobby', {},
    h('div.top', {}, m.solo ? h('h2', {}, 'Practice match') : h('div.share', {}, h('div.code', {}, m.code), h('div', {}, h('p', {}, local && lan ? 'Friends on your Wi-Fi can open this link:' : 'Send your friend this link:'), h('div.chips', {}, h('button.btn', { onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { toast(link); } } }, 'Copy invite link'), h('span.dim', { css: { 'user-select': 'text', 'align-self': 'center' } }, link)))), h('div.chips', {}, h('button.btn', { onclick: () => locker('look') }, 'Locker room'), h('button.btn', { onclick: leave }, 'Leave'))),
    h('div.duel', {}, who(m.players[1], 'Away, hits first'), h('div.vs2', {}, 'VS'), who(m.players[0], 'Home, pitches first')),
    h('div', { css: { display: 'grid', gap: '14px' } }, h('p.trait', {}, h('b', {}, `${D.MAPS[S.map].place}. `), D.MAPS[S.map].trait), h('p.dim', {}, h('b', {}, `${D.TEMPOS[S.tempo].name}: `), D.TEMPOS[S.tempo].blurb), h('div.maps', {}, Object.entries(D.MAPS).map(([id, x]) => h('button.map', { ...pressed(S.map === id), disabled: !host, css: { 'background-image': `url(/maps/${id}.jpg)` }, onclick: () => { sfx.pick(); send({ type: 'settings', map: id }); } }, h('span', {}, x.name)))),
      h('div.rules', {}, h('div.set', {}, opt('Innings', D.INNINGS, 'innings', String), opt('Difficulty', Object.keys(D.TEMPOS), 'tempo', (v) => D.TEMPOS[v].name)), h('div.chips', {}, !host && h('span.dim', { css: { 'align-self': 'center' } }, 'The host picks the park.'), h('button.btn' + (me.ready ? '.on' : '.go'), { css: { 'font-size': '24px', padding: '14px 40px' }, onclick: () => { sfx.click(); send({ type: 'ready', ready: !me.ready }); } }, me.ready ? (full ? 'Ready. Waiting…' : 'Ready. Waiting for a player') : 'Ready up'))))));
}
function lineScore(s) { const n = Math.max(G.settings.innings, s.frames[0].length, s.frames[1].length); return h('table', {}, h('tr', {}, h('th', {}, ''), Array.from({ length: n }, (_, i) => h('th', {}, String(i + 1))), h('th', {}, 'R')), [1, 0].map((t) => h('tr', {}, h('td', {}, names()[t]), Array.from({ length: n }, (_, i) => h('td', {}, String(s.frames[t][i] ?? '–'))), h('td', {}, String(s.score[t]))))); }
function showOver(m, won) {
  const s = m.state, a = s.stats[G.you], b = s.stats[1 - G.you], row = (n, k, u = '') => [h('b', {}, `${a[k]}${u}`), h('span.dim', {}, n), h('b', {}, `${b[k]}${u}`)];
  openModal(h('h2', { css: { 'font-size': '76px', color: won ? 'var(--gold)' : m.winner < 0 ? 'var(--cream)' : 'var(--red)' } }, m.winner < 0 ? 'Tie game' : won ? 'You win' : 'You lose'), m.why === 'forfeit' && h('p', {}, `${otherName()} left the match.`), lineScore(s),
    h('div.vsstat', {}, h('span', {}, G.players[G.you].name), h('span', {}, ''), h('span', {}, otherName()), row('Hits', 'hits'), row('Home runs', 'hr'), row('Longest homer', 'far', ' ft'), row('Strikeouts thrown', 'k'), row('Hardest hit', 'topEv', ' mph'), row('Fastest pitch', 'topMph', ' mph')),
    h('div.acts', {}, h('button.btn.go', { id: 'again', disabled: m.why === 'forfeit', onclick: (e) => { e.target.disabled = true; e.target.textContent = 'Waiting for them…'; send({ type: 'rematch' }); } }, 'Rematch'), h('button.btn', { onclick: leave }, 'Main menu')));
}

// ---------- in-game display ----------
let H = {};
function buildHud() {
  hud.hidden = false; const T = (i) => { const n = h('b', {}, '0'); H['r' + i] = n; return h('div.tm', {}, h('i', { css: { background: G.players[i].look.primary } }), h('span', {}, G.players[i].name), n); };
  const dots = (c, n) => h('span.' + c, {}, c.toUpperCase(), Array.from({ length: n }, () => h('i'))), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 60 44'); svg.setAttribute('width', 62); svg.setAttribute('role', 'img');
  H.bases = [[46, 28], [30, 12], [14, 28]].map(([x, y]) => { const r = document.createElementNS(ns, 'rect'); for (const [k, v] of Object.entries({ x: x - 8, y: y - 8, width: 16, height: 16, transform: `rotate(45 ${x} ${y})` })) r.setAttribute(k, v); svg.append(r); return r; }); H.svg = svg;
  hud.replaceChildren(h('div.bug', {}, h('div', {}, T(1), T(0)), h('div.sit', {}, svg, (H.inn = h('div.inn'))), (H.cnt = h('div.cnt', {}, dots('b', 3), dots('s', 2), dots('o', 2)))),
    (H.role = h('div.role')), h('div.tr', {}, (H.clock = h('b', { css: { font: '900 34px var(--disp)' } })), h('button.btn', { onclick: pause }, 'Menu')), (H.last = h('div.last', { hidden: true })), (H.ars = h('div.arsenal')), (H.pow = h('div.power')), (H.hint = h('div.hint'))); renderHud();
}
function pause() { openModal(h('h2', {}, 'Match menu'), h('p.dim', {}, 'The match keeps going while this is open.'), lineScore(G.state), h('div.acts', {}, h('button.btn.go', { onclick: closeModal }, 'Back to the game'), h('button.btn', { onclick: help }, 'How to play'), settingsButtons(), h('button.btn', { onclick: leave }, 'Forfeit and leave'))); }
function renderHud() {
  if (!G || hud.hidden) return; const s = G.state, me = G.you, P = pitching(), prof = G.players[me];
  H.r0.textContent = s.score[0]; H.r1.textContent = s.score[1]; H.inn.replaceChildren(h('small', {}, s.top ? 'TOP' : 'BOT'), String(s.inning)); H.bases.forEach((r, i) => r.setAttribute('fill', s.bases[i] ? '#ffc44d' : '#2e2742')); H.svg.setAttribute('aria-label', 'Runners on: ' + (['first', 'second', 'third'].filter((_, i) => s.bases[i]).join(', ') || 'none'));
  [['b', s.balls], ['s', s.strikes], ['o', s.outs]].forEach(([c, n]) => H.cnt.querySelectorAll(`.${c} i`).forEach((e, i) => e.classList.toggle('on', i < n)));
  const wait = G.phase === 'await'; H.role.replaceChildren(h('b', {}, P ? 'You are pitching' : 'You are hitting'), h('span', {}, wait ? (P ? `to ${otherName()}` : `${otherName()} is choosing a pitch`) : ''));
  const live = G.phase === 'result' && G.res?.kind === 'play'; H.pow.hidden = live; H.ars.hidden = !P || live; if (P) H.ars.replaceChildren(...prof.pitcher.pitches.map((id, i) => h('button', { css: { '--c': D.PITCHES[id].color }, ...pressed(G.pick === i), onclick: () => pickPitch(i) }, h('kbd', {}, String(i + 1)), D.PITCHES[id].name, h('em', {}, `${D.PITCHES[id].mph}`))), h('p', {}, D.PITCHES[prof.pitcher.pitches[G.pick]].blurb), h('p', {}, `Arm: ${Math.round(s.stamina[me])}%`, h('div.meter', {}, h('i', { css: { width: s.stamina[me] + '%', background: s.stamina[me] < 35 ? 'var(--red)' : 'var(--green)' } }))));
  const sig = (P ? D.PITCHER_TYPES[prof.pitcher.type] : D.HITTER_TYPES[prof.hitter.type]).sig, e = Math.round(s.energy[me]), full = e >= 100; H.pow.className = 'power' + (full ? ' full' : '');
  H.pow.replaceChildren(h('div.h', {}, h('b', {}, sig.name), h('span', {}, s.armed[me] ? 'Armed' : full ? 'Ready' : `${e}%`)), h('div.meter', {}, h('i', { css: { width: e + '%' } })), h('small', {}, sig.blurb), ...(full && !s.armed[me] ? [h('button.btn.on', { onclick: arm }, 'Press Q to arm')] : []));
  H.hint.textContent = P ? (wait ? 'Aim, hold the left button, release on the gold arc' : '') : D.TEMPOS[G.settings.tempo].guide ? 'Cover the dashed circle. Click when the closing ring reaches it.' : 'Left click swings. Right click swings harder.'; H.hint.hidden = !H.hint.textContent || (!wait && !(!P && G.phase === 'flight'));
  const pt = G.pitch?.pitch; H.last.hidden = !(pt && G.res); if (pt) { H.last.style.setProperty('--c', D.PITCHES[pt.type].color); H.last.replaceChildren(h('b', {}, `${Math.round(pt.mph)} mph`), D.PITCHES[pt.type].name); }
}
const pickPitch = (i) => { if (G && pitching() && i < 5 && G.phase === 'await') { G.pick = i; sfx.pick(); renderHud(); } };
const arm = () => { if (G && G.phase === 'await' && G.state.energy[G.you] >= 100) send({ type: 'arm' }); };

// ---------- controls ----------
const mouse = [innerWidth / 2, innerHeight / 2], stamp = (e) => (e.timeStamp > 0 && Math.abs(performance.now() - e.timeStamp) < 250 ? e.timeStamp : performance.now()) / 1000;
addEventListener('pointermove', (e) => { mouse[0] = e.clientX; mouse[1] = e.clientY; });
addEventListener('contextmenu', (e) => { if (screen === 'game') e.preventDefault(); });
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
const RATE = 1 / 1.0;
const canAct = () => G && modal.hidden;
function startCharge(now) { if (canAct() && G.phase === 'await' && pitching() && G.charge == null) G.charge = now; }
function release(now) { if (!G || G.charge == null) return; const c = clamp((now - G.charge) * RATE, 0, 1); G.charge = null; if (c < 0.12) return; send({ type: 'pitch', pitch: G.players[G.you].pitcher.pitches[G.pick], x: G.aim[0], y: G.aim[1], charge: c }); G.phase = 'sent'; }
function swing(now, power) { if (!canAct() || G.phase !== 'flight' || pitching() || G.swung) return; const t = now - engine.p.t0; if (t < 0 || t > G.pitch.pitch.T + 0.12) return; G.swung = true; send({ type: 'swing', id: G.pitch.id, t, x: G.aim[0], y: G.aim[1], power }); engine.doSwing(t, G.aim[0], G.aim[1], power); }
view.addEventListener('pointerdown', (e) => { mouse[0] = e.clientX; mouse[1] = e.clientY; if (!G) return; updateAim(); const n = stamp(e); if (pitching()) { if (e.button === 0) startCharge(n); } else swing(n, e.button === 2 || e.shiftKey); });
addEventListener('pointerup', (e) => { if (e.button === 0) release(stamp(e)); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && G && G.phase !== 'over') return modal.hidden ? pause() : closeModal(); if (e.target.matches?.('input') || !canAct() || e.repeat) return;
  if (/^[1-5]$/.test(e.key)) pickPitch(+e.key - 1); else if (e.key.toLowerCase() === 'q') arm(); else if (e.code === 'Space') { e.preventDefault(); if (pitching()) startCharge(stamp(e)); else swing(stamp(e), e.shiftKey); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space') release(stamp(e)); });
addEventListener('blur', () => { if (G) G.charge = null; });
function updateAim() { if (!G || !['await', 'flight'].includes(G.phase) || G.swung) return; const [x, y] = engine.toPlate(...mouse); if (Number.isFinite(x)) G.aim = [clamp(x, -0.65, 0.65), clamp(y, 0.2, 1.65)]; }

// ---------- overlay: zone, reticles, marks ----------
const cx = over.getContext('2d');
function sizeOver() { const p = Math.min(devicePixelRatio || 1, 2); over.width = innerWidth * p; over.height = innerHeight * p; cx.setTransform(p, 0, 0, p, 0, 0); } addEventListener('resize', sizeOver); sizeOver();
function drawOver(now) {
  cx.clearRect(0, 0, innerWidth, innerHeight); if (!G || !['await', 'sent', 'flight', 'result'].includes(G.phase) || engine.mode === 'play' || engine.mode === 'tour') return;
  const P = pitching(), S = (x, y) => engine.toScreen(x, y), [x0, y0] = S(-ZONE.x, ZONE.y1), [x1, y1] = S(ZONE.x, ZONE.y0), unit = Math.abs(x1 - x0) / (ZONE.x * 2), pt = engine.pitchT(), pk = G.pitch;
  cx.lineWidth = 2; cx.strokeStyle = 'rgba(246,236,216,.75)'; cx.strokeRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0); cx.strokeStyle = 'rgba(246,236,216,.16)'; cx.lineWidth = 1; cx.beginPath(); for (const k of [1 / 3, 2 / 3]) { cx.moveTo(x0 + (x1 - x0) * k, y0); cx.lineTo(x0 + (x1 - x0) * k, y1); cx.moveTo(x0, y0 + (y1 - y0) * k); cx.lineTo(x1, y0 + (y1 - y0) * k); } cx.stroke();
  for (const m of G.marks) { const [a, b] = S(m.x, m.y); cx.globalAlpha = 0.6; cx.fillStyle = m.color; cx.beginPath(); cx.arc(a, b, unit * 0.036, 0, 7); cx.fill(); cx.globalAlpha = 1; }
  const [ax, ay] = S(...G.aim), prof = G.players[G.you];
  if (P && G.phase === 'await') {
    const c = D.PITCHES[prof.pitcher.pitches[G.pick]].color, r = 30; cx.lineWidth = 3; cx.strokeStyle = c; cx.beginPath(); cx.arc(ax, ay, unit * 0.037, 0, 7); cx.stroke();
    const ch = G.charge == null ? 0 : clamp((now - G.charge) * RATE, 0, 1), A = -Math.PI / 2; cx.lineWidth = 8; cx.strokeStyle = 'rgba(20,17,31,.8)'; cx.beginPath(); cx.arc(ax, ay, r, 0, 7); cx.stroke();
    cx.strokeStyle = '#ffc44d'; cx.beginPath(); cx.arc(ax, ay, r, A + 6.283 * 0.8, A + 6.283 * 0.9); cx.stroke(); if (ch) { cx.lineWidth = 4; cx.strokeStyle = Math.abs(ch - 0.85) < 0.05 ? '#fff' : ch > 0.9 ? '#ff5436' : '#6fe08c'; cx.beginPath(); cx.arc(ax, ay, r, A, A + 6.283 * ch); cx.stroke(); }
    if (ch >= 1) release(now);
  }
  if (!P && ['await', 'flight'].includes(G.phase)) {
    const st = D.statsFor(D.HITTER_TYPES, prof.hitter), ez = D.TEMPOS[G.settings.tempo], r = swingRadius(st, false, ez) * unit, q = swingRadius(st, true, ez) * unit; cx.lineWidth = 3; cx.strokeStyle = G.swung ? '#ffc44d' : prof.look.glow; cx.beginPath(); cx.ellipse(ax, ay, r * 1.45, r, 0, 0, 7); cx.stroke(); cx.lineWidth = 1.5; cx.globalAlpha = 0.55; cx.beginPath(); cx.ellipse(ax, ay, q * 1.45, q, 0, 0, 7); cx.stroke(); cx.globalAlpha = 1; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(ax, ay, 3, 0, 7); cx.fill();
    if (pk && pk.foresight && pt > 0 && G.phase === 'flight') { const [a, b] = S(...pk.pitch.target); cx.strokeStyle = '#ffc44d'; cx.lineWidth = 3; cx.setLineDash([6, 5]); cx.beginPath(); cx.arc(a, b, unit * 0.075, 0, 7); cx.stroke(); cx.setLineDash([]);
      const left = pk.pitch.T - SWING_LEAD - pt; if (ez.guide && !G.swung) { const now_ = Math.abs(left) < 0.09; cx.strokeStyle = now_ ? '#6fe08c' : '#ffc44d'; cx.lineWidth = now_ ? 7 : 4; cx.beginPath(); cx.arc(a, b, unit * (0.075 + 0.36 * clamp(left / (pk.pitch.T * 0.8), 0, 1)), 0, 7); cx.stroke(); if (now_) { cx.font = '900 34px "Big Shoulders Display"'; cx.textAlign = 'center'; cx.fillStyle = '#6fe08c'; cx.fillText('SWING', a, b + unit * 0.2); } } }
    if (pk && G.phase === 'flight' && pt / pk.pitch.T > pk.read) { cx.font = '900 26px "Big Shoulders Display"'; cx.textAlign = 'center'; cx.fillStyle = D.PITCHES[pk.pitch.type].color; cx.fillText(D.PITCHES[pk.pitch.type].name.toUpperCase(), (x0 + x1) / 2, y0 - 22); }
  }
}

// ---------- loop ----------
let lastT = performance.now();
function frame(n) {
  requestAnimationFrame(frame); const dt = (n - lastT) / 1000; lastT = n; engine.frame(dt); updateAim(); drawOver(performance.now() / 1000);
  if (G && !hud.hidden) { const left = Math.ceil((G.deadline - performance.now()) / 1000); H.clock.textContent = G.phase === 'await' && left <= 10 && left >= 0 ? `:${String(left).padStart(2, '0')}` : ''; }
}
// Taking a pitch is decided on a timer, so it still works if the tab is in the background.
setInterval(() => { if (G && G.phase === 'flight' && !pitching() && !G.swung && G.pitch && engine.pitchT() > G.pitch.pitch.T + 0.13) { G.swung = true; send({ type: 'take', id: G.pitch.id }); } }, 30);

document.fonts.load('900 40px "Big Shoulders Display"').finally(() => {
  home(); requestAnimationFrame(frame); const j = new URLSearchParams(location.search).get('join'); if (location.search) history.replaceState(null, '', '/');
  if (j) { session.set(null); send({ type: 'join', code: j, profile }); } else if (session.get()) connect();
});
window.BV = { engine, get G() { return G; }, D };
