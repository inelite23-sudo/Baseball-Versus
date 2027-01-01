// The career screens: your season, your team, the market and your player. The rules are in /shared/career.js.
import * as C from '/shared/career.js';
import * as D from '/shared/data.js';
import * as T from '/shared/traits.js';

const KEY = 'bv-career';
export function careerMode(x) { // x: what this needs from main.js
  const { h, ui, toast, send, sfx, engine, openModal, closeModal, locker, home, pressed } = x;
  let c = null, tab = 'season', on = false, main = null;
  const load = () => { try { c = C.cleanCareer(JSON.parse(localStorage.getItem(KEY))); } catch { c = null; } return c; };
  const slim = (o = {}) => { const { team, ...you } = c.you; return JSON.stringify({ ...c, you, ...o }); }, wl = (w, l) => `${w} ${w === 1 ? 'win' : 'wins'}, ${l} ${l === 1 ? 'loss' : 'losses'}`; // your team is in bats and arms, not in your player
  const save = () => { try { localStorage.setItem(KEY, slim()); } catch { toast('This browser would not save your career. Check that storage is allowed.'); } };
  // While you are in career mode the locker room works on your career player instead of your usual one.
  const enter = () => { if (!on) { on = true; main = x.getProfile(); } x.setProfile(c.you); }, exit = () => { if (on) { on = false; x.setProfile(main); main = null; } };
  const L = () => C.LEAGUES[c.league], coin = (n) => h('span.coin', {}, h('i', { 'aria-hidden': 'true' }), n.toLocaleString('en-US'), h('span.sr', {}, ' coins')), clubDot = (i) => h('i.dot', { css: { background: i ? c.teams[i].color : c.you.look.primary } });
  const ovr = (n) => h('b.ovr' + (n >= 80 ? '.elite' : n >= 60 ? '.mid' : ''), { title: 'Overall rating' }, String(n)), typeOf = (p) => (p.hitter ? D.HITTER_TYPES : D.PITCHER_TYPES)[p[C.partOf(p)].type];
  const stats = (p) => { const k = C.partOf(p), names = k === 'hitter' ? D.H_STATS : D.P_STATS, v = D.statsFor(k === 'hitter' ? D.HITTER_TYPES : D.PITCHER_TYPES, p[k], p.look.build); return h('div.mini', {}, Object.entries(names).map(([id, n]) => h('span', {}, h('small', {}, n), h('b', {}, String(v[id]))))); };
  const about = (p) => `${typeOf(p).name} · ${p.hitter ? (p.look.bats === 'L' ? 'bats left' : 'bats right') : (p.look.throws === 'L' ? 'left-handed' : 'right-handed')}`, face = (p) => h('i.face', { css: { background: p.look.skin } });
  const spare = () => { const pt = C.points(c), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), cap = (k, t) => Math.min(pt[k], 40 - sum(t[c.you[k].type].stats)); return Math.max(0, cap('hitter', D.HITTER_TYPES) - sum(c.you.hitter.bonus)) + Math.max(0, cap('pitcher', D.PITCHER_TYPES) - sum(c.you.pitcher.bonus)); };

  function open(to) {
    if (!load()) return create(); if (c.pending && !x.playing()) { c.pending = null; save(); }
    enter(); if (to) tab = to; show();
  }
  function stage() { x.toScreen('career'); engine.clearCast(); engine.setShift(); engine.setPark({ map: c?.park || 'oldmill' }); engine.setMode('tour'); }

  // ---- a new career ----
  function create() {
    exit(); c = null; stage(); const you = x.getProfile(), name = h('input', { id: 'cn', type: 'text', maxLength: 14, value: you.name === 'Rookie' ? '' : you.name, placeholder: 'Your name', autocomplete: 'off' }), club = h('input', { id: 'cc', type: 'text', maxLength: 14, placeholder: 'Club name', autocomplete: 'off' });
    let body = you.look.body; const who = h('div.chips', {}), draw = () => who.replaceChildren(...Object.entries(D.BODIES).map(([id, o]) => h('button.btn' + (body === id ? '.on' : ''), { ...pressed(body === id), onclick: () => { body = id; sfx.pick(); draw(); } }, o.name))); draw();
    const go = () => { const look = { ...you.look }; if (body !== look.body) D.become(look, body); const n = name.value.trim() || 'Rookie'; c = C.newCareer({ ...you, name: n, look }, club.value.trim() || `${n}s`.slice(0, 14)); save(); enter(); sfx.start(); locker('look'); toast('Welcome to the Sandlot League. Set up your player, then press Done.'); };
    ui.replaceChildren(h('main.lobby.career', {}, h('div.top', {}, h('h2', {}, 'Career mode'), h('div.chips', {}, h('button.btn', { onclick: restore }, 'Load a save code'), h('button.btn', { onclick: home }, 'Main menu'))),
      h('div.page.new', {}, h('p', {}, 'Start at the bottom with a club nobody has heard of. Win games to earn coins and level up, buy better players, and climb five leagues to win the World Series.'),
        h('div.two', {}, h('div', {}, h('label.f', { htmlFor: 'cn' }, 'Player name'), name), h('div', {}, h('label.f', { htmlFor: 'cc' }, 'Club name'), club)), h('div', {}, h('label.f', {}, 'Who are you?'), who), h('ol.ladder', {}, C.LEAGUES.map((l) => h('li', {}, h('b', {}, l.name), h('span', {}, `${D.TEMPOS[l.tempo].name} difficulty · win the ${l.title}`)))), h('button.btn.go.big', { onclick: go }, 'Start my career'))));
  }

  // ---- the hub ----
  function show(t = tab) {
    tab = t; const same = ui.querySelector('.career')?.dataset.tab === t && x.screen() === 'career', top = same ? ui.querySelector('.career').scrollTop : 0; if (x.screen() !== 'career') stage(); const left = spare();
    const bar = h('div.xp', { title: 'Experience' }, h('i', { css: { width: `${c.level >= C.LEVEL_MAX ? 100 : (c.xp / C.need(c.level)) * 100}%` } }));
    ui.replaceChildren(h('main.lobby.career', { 'data-tab': t }, h('div.top', {}, h('div', {}, h('h2', {}, c.club), h('p.dim', {}, `${L().name} · Season ${c.season} · ${wl(c.record.w, c.record.l)}`)), h('div.purse', {}, coin(c.coins), h('div.lvl', {}, h('b', {}, `Level ${c.level}`), bar, h('small', {}, c.level >= C.LEVEL_MAX ? 'Top level' : `${c.xp} / ${C.need(c.level)} XP`)))),
      h('div.tabs', { role: 'tablist' }, [['season', 'Season'], ['team', 'Team'], ['market', 'Market'], ['you', left ? `My player (${left})` : 'My player'], ['more', 'More']].map(([id, n]) => h('button', { role: 'tab', 'aria-selected': String(t === id), onclick: () => { sfx.pick(); show(id); } }, n))),
      h('div.page', {}, { season, team, market, you, more }[t]())));
    ui.querySelector('.career').scrollTop = top; const tabs = ui.querySelector('.tabs'), at = tabs.querySelector('[aria-selected=true]'); tabs.scrollLeft = at.offsetLeft - (tabs.clientWidth - at.offsetWidth) / 2;
  }
  const act = (f, good) => () => { const err = f(); if (err) { sfx.out(); return toast(err); } save(); sfx.pick(); show(); if (good) toast(good); };

  function season() {
    const t = C.today(c), S = C.standings(c), post = c.phase === 'post' && c.post, champ = c.phase === 'done' && c.trophies.at(-1)?.season === c.season && c.trophies.at(-1);
    const chips = (label, list, val, put, name) => h('div', {}, h('label.f', {}, label), h('div.chips', {}, list.map((v) => h('button.btn' + (val === v ? '.on' : ''), { ...pressed(val === v), onclick: act(() => put(v)) }, name(v)))));
    let head;
    if (t) { const foe = D.cleanProfile(C.foeProfile(c, t.foe), C.POINTS_MAX), mine = C.teamRating(D.cleanProfile(C.myProfile(c), C.points(c))); engine.prepare(foe); const side = (n, i, r, note) => h('div.who', {}, h('div.bar', {}, h('i', { css: { background: i ? c.teams[i].color : c.you.look.primary } }), h('i', { css: { background: i ? c.teams[i].trim : c.you.look.secondary } })), h('div.in', {}, h('h3', {}, n), h('p.dim', {}, wl(c.table[i].w, c.table[i].l)), h('p', {}, 'Team rating ', ovr(r)), h('p.dim', {}, note)));
      const A = side(c.club, 0, mine, t.home ? 'Home, pitches first' : 'Away, hits first'), B = side(foe.club, t.foe, C.teamRating(foe), t.home ? 'Away, hits first' : 'Home, pitches first');
      head = [h('h3.kick', {}, t.title, t.series && h('span', {}, ` · Best of ${t.series.best}, you ${t.series.me}, them ${t.series.them}`)), h('div.duel', {}, t.home ? B : A, h('div.vs2', {}, 'VS'), t.home ? A : B), h('button.btn.go.big', { onclick: play }, 'Play ball')]; }
    else head = [h('h3.kick', {}, champ ? (champ.league === C.LEAGUES.length - 1 ? 'World Series champions' : `You won the ${C.LEAGUES[champ.league].title}`) : 'Season over'), h('p', {}, champ ? (champ.league < c.league ? `Next stop: the ${L().name}. The pitching is tougher and so are the clubs, but it pays more.` : 'Defend your title. Every rival gets stronger.') : `Another go at the ${L().name}. You keep your players, your coins and your level.`), h('button.btn.go.big', { onclick: act(() => { C.nextSeason(c); }) }, champ && champ.league < c.league ? `Start in the ${L().name}` : 'Start the next season')];
    return [h('section.next', {}, head),
      h('div.cols', {}, h('section', {}, h('h3', {}, 'Standings'), h('p.dim', {}, 'The top four make the playoffs.'), h('table.table', {}, h('tr', {}, ['', 'Club', 'W', 'L', 'Runs'].map((n) => h('th', {}, n))), S.map((r, n) => h('tr' + (r.i === 0 ? '.me' : '') + (n === 3 ? '.cut' : ''), {}, h('td', {}, String(n + 1)), h('td', {}, clubDot(r.i), r.name), h('td', {}, String(r.w)), h('td', {}, String(r.l)), h('td', {}, `${r.rs}–${r.ra}`))))),
        h('section', {}, h('h3', {}, 'Your season'), h('div.games', {}, c.log.map((g) => h('div', {}, h('b' + (g.mine > g.theirs ? '.ok' : '.bad'), {}, g.mine > g.theirs ? 'Won' : 'Lost'), h('span', {}, `${g.mine}–${g.theirs} ${g.home ? 'vs' : 'at'} ${C.clubName(c, g.foe)}`), h('small.dim', {}, { season: '', semi: 'Semifinal', final: 'Final' }[g.kind]))), c.phase === 'season' && Array.from({ length: 5 - c.round }, (_, k) => { const g = C.fixtures(c.round + k).find((q) => q.includes(0)), foe = g[0] || g[1]; return h('div.dim', {}, h('b', {}, k ? 'Later' : 'Next'), h('span', {}, `${g[1] === 0 ? 'vs' : 'at'} ${C.clubName(c, foe)}`)); }), post && h('div.dim', {}, h('b', {}, 'Next'), h('span', {}, `${t.title} against ${C.clubName(c, t.foe)}`))))),
      h('section', {}, h('div.set2', {}, chips('Innings', D.INNINGS, c.innings, (v) => { c.innings = v; }, String), h('label.pick', {}, h('b', {}, 'Your home park'), h('select', { onchange: (e) => { c.park = e.target.value; save(); sfx.pick(); engine.setPark({ map: c.park }); } }, Object.entries(D.MAPS).map(([id, m]) => h('option', { value: id, selected: c.park === id }, m.name))))), h('p.dim', {}, h('b', {}, `${L().name}, ${D.TEMPOS[L().tempo].name} difficulty: `), D.TEMPOS[L().tempo].blurb))];
  }
  function play() {
    const t = C.today(c); if (!t) return; sfx.click(); c.pending = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; save();
    send({ type: 'career', id: c.pending, league: c.league, home: t.home, profile: C.myProfile(c), foe: C.foeProfile(c, t.foe), settings: { map: t.home ? c.park : c.teams[t.foe].map, innings: c.innings } });
  }

  function team() {
    const row = (list, p, i, at, n) => { const bench = i >= n, move = (d) => act(() => { [c[list][i], c[list][i + d]] = [c[list][i + d], c[list][i]]; }); return h('div.man', {}, face(p), ovr(C.rating(p)), h('div.id', {}, h('b', {}, p.name), h('small', {}, about(p))), stats(p), h('div.step', {}, h('button', { disabled: !i, 'aria-label': `Move ${p.name} up`, onclick: i ? move(-1) : null }, '↑'), h('button', { disabled: i === c[list].length - 1, 'aria-label': `Move ${p.name} down`, onclick: i < c[list].length - 1 ? move(1) : null }, '↓')), h('button.btn', { onclick: () => ask(`Sell ${p.name}?`, `You get ${C.resale(p)} coins. ${bench ? '' : 'The next player on the bench moves into the team.'}`, 'Sell', act(() => C.sell(c, list, i), `${p.name} is sold.`)) }, 'Sell ', coin(C.resale(p)))); };
    const group = (list, part, label, benchLabel, n) => { const at = list === 'bats' ? c.bat : c.arm, key = list === 'bats' ? 'bat' : 'arm', me = h('div.man.cap', {}, face(c.you), ovr(C.rating(c.you, part)), h('div.id', {}, h('b', {}, c.you.name), h('small', {}, 'You')), stats({ look: c.you.look, [part]: c.you[part] }), h('div.step', {}, h('button', { disabled: !at, 'aria-label': 'Move yourself up', onclick: at ? act(() => { c[key]--; }) : null }, '↑'), h('button', { disabled: at >= n, 'aria-label': 'Move yourself down', onclick: at < n ? act(() => { c[key]++; }) : null }, '↓')), h('button.btn', { onclick: () => { sfx.pick(); locker(part); } }, 'Train')), rows = c[list].slice(0, n).map((p, i) => row(list, p, i, at, n)); rows.splice(at, 0, me);
      return [h('h3', {}, label), h('div.order', {}, rows), c[list].length > n && [h('h3', {}, benchLabel), h('div.order.bench', {}, c[list].slice(n).map((p, i) => row(list, p, i + n, at, n)))]]; };
    return [h('div.chips', {}, h('button.btn.go', { onclick: act(() => C.best(c), 'Your best players are in the team.') }, 'Pick my best team'), h('p.dim', { css: { 'align-self': 'center' } }, 'Move a bench player up to put them in the team.')), group('bats', 'hitter', 'Batting order', 'Bench hitters', 8), group('arms', 'pitcher', 'Pitchers. The first one starts', 'Spare pitchers', 3)];
  }
  function market() {
    const worst = (p) => { const list = p.hitter ? c.bats.slice(0, 8) : c.arms.slice(0, 3), low = Math.min(...list.map((q) => C.rating(q))); return C.rating(p) - low; };
    return [h('div.chips', {}, h('button.btn', { onclick: act(() => C.scout(c), 'New players are in.') }, 'Find new players ', coin(C.scoutCost(c))), h('p.dim', { css: { 'align-self': 'center' } }, 'The market also changes after every game. Better leagues have better players. Sell yours on the Team tab.')),
      h('div.shop', {}, c.offers.map((p, i) => { const up = worst(p), cost = C.price(p); return h('div.offer', {}, h('div.hd', {}, face(p), h('div.id', {}, h('b', {}, p.name), h('small', {}, `${p.hitter ? 'Hitter' : 'Pitcher'} · ${about(p)}`)), ovr(C.rating(p))), stats(p), h('small.dim', {}, h('b', {}, `${T[p.hitter ? 'HITTER_TRAITS' : 'PITCHER_TRAITS'][typeOf(p).trait].name}. `), typeOf(p).blurb), p.pitcher && h('small.dim', {}, p.pitcher.pitches.map((k) => D.PITCHES[k].name).join(', ')), h('div.ft', {}, h('span' + (up > 0 ? '.ok' : '.dim'), {}, up > 0 ? `+${up} on your weakest` : 'No better than yours'), h('button.btn' + (c.coins >= cost ? '.go' : ''), { 'aria-label': `Buy ${p.name} for ${cost} coins`, onclick: act(() => C.buy(c, i), `${p.name} joins your bench. Use Pick my best team to play them.`) }, 'Buy ', coin(cost)))); }), !c.offers.length && h('p', {}, 'You bought everybody. New players arrive after your next game.'))];
  }
  function you() {
    const left = spare(), card = (part, types, to) => h('section.offer', {}, h('div.hd', {}, face(c.you), h('div.id', {}, h('b', {}, part === 'hitter' ? 'At the plate' : 'On the mound'), h('small', {}, types[c.you[part].type].name)), ovr(C.rating(c.you, part))), stats({ look: c.you.look, [part]: c.you[part] }), h('button.btn', { onclick: () => { sfx.pick(); locker(to); } }, part === 'hitter' ? 'Train hitting' : 'Train pitching'));
    return [left ? h('p.call', {}, `You have ${left} skill ${left > 1 ? 'points' : 'point'} to spend.`) : h('p.dim', {}, c.level < C.LEVEL_MAX ? 'Every level gives you one hitting point and one pitching point.' : 'You reached the top level.'), h('div.shop', {}, card('hitter', D.HITTER_TYPES, 'hitter'), card('pitcher', D.PITCHER_TYPES, 'pitcher')), h('div.chips', {}, [['power', 'Power-ups'], ['look', 'Character'], ['wear', 'Outfit and club colours'], ['pitches', 'Pitches'], ['swing', 'Stance and swing'], ['dance', 'Emotes']].map(([id, n]) => h('button.btn', { onclick: () => { sfx.pick(); locker(id); } }, n))), h('p.dim', {}, 'Your whole club wears your outfit and colours.')];
  }
  function more() {
    const won = C.LEAGUES.map((l, i) => [l, c.trophies.filter((t) => t.league === i).length]), club = h('input', { id: 'cc', type: 'text', maxLength: 14, value: c.club, onchange: (e) => { c.club = D.cleanName(e.target.value, c.club); save(); show(); } });
    return [h('section', {}, h('h3', {}, 'The road to the World Series'), h('ol.ladder', {}, won.map(([l, n], i) => h('li' + (i === c.league ? '.here' : n ? '.won' : ''), {}, h('b', {}, l.name), h('span', {}, n ? `Won ${n > 1 ? `${n} times` : 'once'}: ${l.title}` : i === c.league ? `You are here. Win the ${l.title}${i < 4 ? ' to move up' : ''}.` : `${D.TEMPOS[l.tempo].name} difficulty · ${l.title}`))))),
      h('section', {}, h('h3', {}, 'Career record'), h('div.mini.big', {}, [['Wins', c.record.w], ['Losses', c.record.l], ['Home runs', c.record.hr], ['Strikeouts', c.record.k], ['Titles', c.trophies.length]].map(([n, v]) => h('span', {}, h('small', {}, n), h('b', {}, String(v)))))),
      h('section', {}, h('label.f', { htmlFor: 'cc' }, 'Club name'), club), h('section', {}, h('h3', {}, 'Your save'), h('p.dim', {}, 'Your career is saved in this browser. To move it to another phone or computer, copy the save code here and load it there. Clearing your browser data deletes it.'), h('div.chips', {}, h('button.btn', { onclick: copy }, 'Copy save code'), h('button.btn', { onclick: restore }, 'Load a save code'), h('button.btn', { onclick: () => ask('Start over?', 'This deletes this career, with all its players, coins and titles. Copy a save code first if you might want it back.', 'Delete and start over', () => { localStorage.removeItem(KEY); exit(); create(); }) }, 'Start over'), h('button.btn', { onclick: home }, 'Main menu')))];
  }
  function ask(title, text, yes, go) { openModal(h('h2', {}, title), h('p', {}, text), h('div.acts', {}, h('button.btn.go', { onclick: () => { closeModal(); go(); } }, yes), h('button.btn', { onclick: closeModal }, 'Cancel'))); }

  // ---- save codes: the save, squeezed and written as text ----
  const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
  async function code() { const raw = new TextEncoder().encode(slim({ pending: null })), z = 'CompressionStream' in window, b = z ? await pipe(raw, new CompressionStream('gzip')) : raw; let s = ''; for (const v of b) s += String.fromCharCode(v); return (z ? 'BV1' : 'BV0') + btoa(s); }
  async function decode(s) { try { s = s.replace(/\s/g, ''); if (!/^BV[01]/.test(s) || s.length > 400000) return null; let b = Uint8Array.from(atob(s.slice(3)), (q) => q.charCodeAt(0)); if (s[2] === '1') b = await pipe(b, new DecompressionStream('gzip')); return C.cleanCareer(JSON.parse(new TextDecoder().decode(b))); } catch { return null; } }
  async function copy() { const s = await code(); try { await navigator.clipboard.writeText(s); toast('Save code copied. Paste it somewhere safe.'); } catch { openModal(h('h2', {}, 'Save code'), h('p', {}, 'Select it all and copy it.'), h('textarea', { rows: 6, readOnly: true, value: s, onfocus: (e) => e.target.select() }), h('div.acts', {}, h('button.btn.go', { onclick: closeModal }, 'Done'))); } }
  function restore() {
    const box = h('textarea', { rows: 6, placeholder: 'Paste your save code', 'aria-label': 'Save code' });
    openModal(h('h2', {}, 'Load a save code'), localStorage.getItem(KEY) ? h('p', {}, 'This replaces the career in this browser.') : null, box, h('div.acts', {}, h('button.btn.go', { onclick: async () => { const got = await decode(box.value); if (!got) return toast('That is not a complete save code. Copy all of it and try again.'); c = got; save(); closeModal(); exit(); open('season'); toast(`Welcome back, ${c.you.name}.`); } }, 'Load'), h('button.btn', { onclick: closeModal }, 'Cancel')));
  }

  // ---- a game has ended ----
  // Counts a game once, even if the page was closed and opened again in between.
  function over(id, game) { if (!load() || !id || c.pending !== id) return null; const r = C.finishGame(c, game); save(); if (on) x.setProfile(c.you); return r; }
  const result = (m, seat) => over(m.career, { won: m.winner === seat, mine: m.state.score[seat], theirs: m.state.score[1 - seat], stats: m.state.stats[seat] });
  const forfeit = (id) => over(id, { won: false, forfeit: true });
  function report(r) { // the pay slip under the score
    return h('div.pay', {}, h('table', {}, r.lines.map(([n, a, b]) => h('tr', {}, h('td', {}, n), h('td', {}, coin(a)), h('td', {}, `${b} XP`))), h('tr.sum', {}, h('td', {}, 'You earned'), h('td', {}, coin(r.coins)), h('td', {}, `${r.xp} XP`))), r.news.map((n) => h('p.call', {}, n)));
  }
  return { open, exit, over: result, forfeit, report, get on() { return on; }, tidy: (p) => (on ? D.cleanProfile(p, C.points(c)) : D.cleanProfile(p)), allow: (part) => (on ? C.points(c)[part] : D.BONUS_POINTS), keep: (p) => { c.you = p; save(); }, game: () => { load(); const t = c && C.today(c); return t && { title: t.title, series: t.series }; } };
}
