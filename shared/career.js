// Career mode: one player, one club, five leagues and a World Series. Everything here is plain data and rules, used by the page and by the tests.
// The page keeps the save on the player's own device. Coins and levels only exist in career games.
import { PITCHER_TYPES, HITTER_TYPES, BUILDS, SLOTS, STANCES, SWINGS, PITCHES, MIXES, CELEBRATIONS, BODIES, COLORS, MAPS, INNINGS, STAT_CAP, LINEUP, BULLPEN, DEFAULT_PROFILE, surprise, become, cleanProfile, cleanPlayer, cleanName } from './data.js';
import { HITTER_PERKS, PITCHER_PERKS } from './traits.js';

// tempo: the difficulty of the games. foe and market: how many skill points the players there have. pay: multiplies every coin you earn.
export const LEAGUES = [
  { name: 'Sandlot League', tempo: 'rookie', foe: [0, 3], market: [0, 5], pay: 1, prize: 500, title: 'Sandlot Cup', best: 3 },
  { name: 'Minor League', tempo: 'minor', foe: [2, 6], market: [2, 8], pay: 1.5, prize: 900, title: 'Minor League title', best: 3 },
  { name: 'Pro League', tempo: 'pro', foe: [5, 10], market: [4, 11], pay: 2.2, prize: 1600, title: 'Pro League title', best: 3 },
  { name: 'All-Star League', tempo: 'major', foe: [8, 14], market: [7, 15], pay: 3.2, prize: 2800, title: 'All-Star title', best: 3 },
  { name: 'World League', tempo: 'legend', foe: [12, 19], market: [10, 20], pay: 4.5, prize: 6000, title: 'World Series', best: 7 },
];
export const POINTS_MAX = 20, LEVEL_MAX = 19, BENCH_BATS = 4, BENCH_ARMS = 3, OFFERS = 8, START_COINS = 300;
const TEAMS = 6, ROUNDS = 5, HITTERS = LINEUP - 1, ARMS = BULLPEN - 1;
const CLUBS = [['Moon Dogs', 'dog'], ['River Rats', 'human'], ['Alley Cats', 'cat'], ['Neon Foxes', 'fox'], ['Salt Sharks', 'shark'], ['Red Comets', 'human'], ['Sky Pirates', 'human'], ['Gold Bears', 'bear'], ['Dust Devils', 'human'], ['Jade Dragons', 'dragon'], ['Star Lions', 'lion'], ['Lava Frogs', 'frog'], ['Lucky Ducks', 'duck'], ['Royal Hogs', 'pig'], ['Void Kings', 'void'], ['Bone Crew', 'skeleton'], ['Swift Hares', 'rabbit'], ['Dino Might', 'dino'], ['Bamboo Boys', 'panda'], ['Moss Giants', 'gorilla'], ['Iron Droids', 'android'], ['Star Horns', 'unicorn'], ['Area 51', 'alien'], ['Patch Kings', 'pumpkin'], ['Crystal Nine', 'crystal'], ['Night Owls', 'human'], ['Storm Crew', 'human'], ['Hardballs', 'baseball']];
const NAMES = ['Abbott', 'Alvarez', 'Banks', 'Bell', 'Castro', 'Chen', 'Cole', 'Cortez', 'Diaz', 'Drake', 'Ellis', 'Fields', 'Flores', 'Frost', 'Garza', 'Grant', 'Hayes', 'Hart', 'Ibarra', 'Jones', 'Kane', 'Kim', 'Knox', 'Lopez', 'Mack', 'Mori', 'Nash', 'Nguyen', 'Ortiz', 'Park', 'Pike', 'Quinn', 'Ramos', 'Reed', 'Rios', 'Rowe', 'Santos', 'Shaw', 'Silva', 'Stone', 'Tanaka', 'Tate', 'Vega', 'Wade', 'Wells', 'West', 'Wolfe', 'Wu', 'York', 'Zamora'], FIRST = 'ABCDEFGHJKLMNOPRSTVWZ';

// ---- chance: a seeded generator, so a rival club looks the same every time you meet it ----
export function dice(seed) { let s = seed >>> 0; const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.seed = () => s; return f; }
function roll(c, f) { const r = dice(c.rnd), out = f(r); c.rnd = r.seed(); return out; }
const pick = (r, a) => a[Math.floor(r() * a.length)], between = (r, [a, b]) => a + Math.floor(r() * (b - a + 1)), keys = Object.keys, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- players ----
const typesOf = (part) => (part === 'hitter' ? HITTER_TYPES : PITCHER_TYPES), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
export const partOf = (p) => (p.hitter ? 'hitter' : 'pitcher');
export function skill(p, part = partOf(p)) { const s = p[part]; return sum(typesOf(part)[s.type].stats) + sum(s.bonus); }
export const rating = (p, part) => clamp(Math.round(41 + (skill(p, part) - 20) * 2.8), 30, 99);
export const price = (p) => Math.round((60 + 14 * Math.max(0, skill(p) - 20) ** 1.75) / 10) * 10;
export const resale = (p) => Math.round((price(p) * 0.6) / 10) * 10;
function makePlayer(r, part, points, body) {
  const types = typesOf(part), type = pick(r, keys(types)), base = types[type].stats, bonus = {}, want = clamp(20 + points - sum(base), 0, POINTS_MAX); for (const k in base) bonus[k] = 0; // points are counted from 20, so every type is worth the same
  for (let left = want, tries = 200; left > 0 && tries--;) { const k = pick(r, keys(base)); if (base[k] + bonus[k] < STAT_CAP) { bonus[k]++; left--; } }
  let look = surprise({ ...DEFAULT_PROFILE.look }, r); if (body) become(look, body); look = { ...look, build: pick(r, keys(BUILDS)), dance: pick(r, keys(CELEBRATIONS)), emote: pick(r, keys(CELEBRATIONS)), number: Math.floor(r() * 99) + 1, throws: r() < 0.3 ? 'L' : 'R', bats: r() < 0.35 ? 'L' : 'R' };
  const s = { type, perk: pick(r, keys(part === 'hitter' ? HITTER_PERKS : PITCHER_PERKS)), bonus }; if (part === 'hitter') Object.assign(s, { stance: pick(r, keys(STANCES)), swing: pick(r, keys(SWINGS)) }); else Object.assign(s, { slot: pick(r, keys(SLOTS)), pitches: r() < 0.5 ? [...pick(r, Object.values(MIXES)).pitches] : ['four', ...keys(PITCHES).filter((k) => k !== 'four').map((k) => [r(), k]).sort((a, b) => a[0] - b[0]).slice(0, 3 + Math.floor(r() * 2)).map((x) => x[1])] });
  return { name: `${pick(r, FIRST)}. ${pick(r, NAMES)}`, edited: true, look, [part]: s };
}
export const points = (c) => { const n = Math.min(POINTS_MAX, 1 + c.level); return { hitter: n, pitcher: n, mates: POINTS_MAX }; };
export const need = (level) => 100 + 35 * (level - 1); // xp from this level to the next

// ---- a club ----
// The profile that is sent to the server for a game: you, your eight best hitters and your three pitchers.
export const myProfile = (c) => ({ ...c.you, club: c.club, team: { bats: c.bats.slice(0, HITTERS), arms: c.arms.slice(0, ARMS), bat: c.bat, arm: c.arm } });
export function foeProfile(c, i) {
  const t = c.teams[i], r = dice(t.seed), body = () => (r() < 0.7 ? t.body : undefined), level = () => clamp(t.power + Math.round((r() - 0.5) * 4), 0, POINTS_MAX), cap = { ...makePlayer(r, 'hitter', level(), t.body), pitcher: makePlayer(r, 'pitcher', level()).pitcher };
  Object.assign(cap.look, { primary: t.color, secondary: t.trim }); return { ...cap, club: t.name, team: { bats: Array.from({ length: HITTERS }, (_, id) => ({ ...makePlayer(r, 'hitter', level(), body()), id })), arms: Array.from({ length: ARMS }, (_, id) => ({ ...makePlayer(r, 'pitcher', level(), body()), id })), bat: Math.floor(r() * 5), arm: 0 } };
}
export function teamRating(p) { const all = [rating(p, 'hitter') * 1.5, rating(p, 'pitcher') * 1.5, ...p.team.bats.map((m) => rating(m)), ...p.team.arms.map((m) => rating(m) * 0.7)]; return Math.round(sum(all) / (3 + p.team.bats.length + p.team.arms.length * 0.7)); }

export function newCareer(you, club, seed = Date.now()) {
  const c = { v: 1, rnd: seed >>> 0, club: cleanName(club, 'My Club'), level: 1, xp: 0, coins: START_COINS, league: 0, season: 0, bat: 2, arm: 0, bats: [], arms: [], offers: [], innings: 3, park: 'oldmill', trophies: [], record: { w: 0, l: 0, hr: 0, k: 0 }, pending: null };
  if (!Object.hasOwn(MAPS, c.park)) c.park = keys(MAPS)[0];
  c.you = cleanProfile({ ...you, hitter: { ...you.hitter, bonus: {} }, pitcher: { ...you.pitcher, bonus: {} } }, points(c));
  roll(c, (r) => { for (let i = 0; i < HITTERS; i++) c.bats.push(makePlayer(r, 'hitter', between(r, [0, 2]))); for (let i = 0; i < ARMS; i++) c.arms.push(makePlayer(r, 'pitcher', between(r, [0, 2]))); });
  restock(c); startSeason(c); return c;
}
// ---- the season: six clubs, everybody meets once, the best four play on ----
export function startSeason(c) {
  c.season++; const L = LEAGUES[c.league], rings = c.trophies.filter((t) => t.league === LEAGUES.length - 1).length;
  roll(c, (r) => {
    const clubs = [...CLUBS].map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).filter((x) => x[0] !== c.club), maps = keys(MAPS), dye = COLORS.slice(0, 8).filter((x) => x !== c.you.look.primary).map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    c.teams = [{ me: true }, ...Array.from({ length: TEAMS - 1 }, (_, i) => { const color = dye[i]; return { name: clubs[i][0], body: clubs[i][1], color, trim: pick(r, COLORS.filter((x) => x !== color)), map: pick(r, maps), seed: Math.floor(r() * 4294967296), power: clamp(L.foe[0] + Math.round(((L.foe[1] - L.foe[0]) * i) / (TEAMS - 2)) + (c.league === LEAGUES.length - 1 ? Math.min(3, rings) : 0), 0, POINTS_MAX) }; })];
  });
  c.table = c.teams.map(() => ({ w: 0, l: 0, rs: 0, ra: 0 })); c.round = 0; c.phase = 'season'; c.post = null; c.log = [];
}
// Round robin: everyone sits in a circle and it turns by one each day.
export function fixtures(round) { const ring = [1, 2, 3, 4, 5], turn = ring.map((_, i) => ring[(i + round) % ring.length]), all = [0, ...turn]; return Array.from({ length: TEAMS / 2 }, (_, i) => (round % 2 ? [all[i], all[TEAMS - 1 - i]] : [all[TEAMS - 1 - i], all[i]])); } // [away, home]
export const clubName = (c, i) => (i === 0 ? c.club : c.teams[i].name);
export function standings(c) { return c.table.map((t, i) => ({ ...t, i, name: clubName(c, i) })).sort((a, b) => b.w - a.w || a.l - b.l || b.rs - b.ra - (a.rs - a.ra) || a.i - b.i); }
// The next game to play, or null when the season is over.
export function today(c) {
  const L = LEAGUES[c.league];
  if (c.phase === 'season') { const g = fixtures(c.round).find((x) => x.includes(0)), foe = g[0] || g[1]; return { foe, home: g[1] === 0, kind: 'season', title: `Game ${c.round + 1} of ${ROUNDS}` }; }
  if (c.phase === 'post') { const P = c.post, n = P.me + P.them, final = P.stage === 'final'; return { foe: P.foe, home: n % 2 ? !P.edge : P.edge, kind: P.stage, title: final ? `${L.title}, game ${n + 1}` : 'Semifinal', series: P.best > 1 ? { best: P.best, me: P.me, them: P.them } : null }; }
  return null;
}
const strength = (c, i) => (i === 0 ? skillOfMine(c) : c.teams[i].power), skillOfMine = (c) => clamp((teamRating(cleanProfile(myProfile(c), points(c))) - 41) / 2.8, 0, POINTS_MAX);
function simulate(c, r, a, b) { const p = 1 / (1 + Math.exp((strength(c, b) - strength(c, a)) * 0.22)), w = r() < p, lose = Math.floor(r() * 5), win = lose + 1 + Math.floor(r() * 4); return w ? [win, lose] : [lose, win]; }
function note(c, a, b, sa, sb) { const A = c.table[a], B = c.table[b]; A.rs += sa; A.ra += sb; B.rs += sb; B.ra += sa; (sa > sb ? A : B).w++; (sa > sb ? B : A).l++; }

// ---- after a game ----
// game: { won, mine, theirs, stats, forfeit }. Returns what to show: { coins, xp, lines, ups, news }
export function finishGame(c, game) {
  const t = today(c); if (!t) return null; const L = LEAGUES[c.league], s = game.stats || {}, n = (v, top) => clamp(Math.floor(Number(v)) || 0, 0, top), out = { coins: 0, xp: 0, lines: [], ups: 0, news: [], title: t.title, foe: clubName(c, t.foe), won: !!game.won };
  const add = (name, coins, xp) => { coins = Math.round(coins * L.pay); xp = Math.round(xp * (1 + 0.15 * c.league)); out.coins += coins; out.xp += xp; out.lines.push([name, coins, xp]); };
  if (!game.forfeit) {
    add(game.won ? 'Win' : 'Game played', game.won ? 100 : 40, game.won ? 60 : 30);
    for (const [k, name, top, coins, xp] of [['hits', 'Hits', 15, 4, 3], ['hr', 'Home runs', 6, 20, 10], ['k', 'Strikeouts', 15, 6, 4], ['pp', 'Perfect Perfects', 6, 8, 5], ['aces', 'Perfect pitches', 20, 2, 1]]) { const v = n(s[k], top); if (v) add(`${name} x${v}`, v * coins, v * xp); }
    c.record.hr += n(s.hr, 99); c.record.k += n(s.k, 99);
  }
  c.record[game.won ? 'w' : 'l']++; let mine = n(game.mine, 99), theirs = n(game.theirs, 99); if (game.won && mine <= theirs) mine = theirs + 1; if (!game.won && theirs <= mine) theirs = mine + 1;
  c.log.push({ foe: t.foe, home: t.home, kind: t.kind, mine, theirs });
  if (t.kind === 'season') {
    roll(c, (r) => { for (const [a, b] of fixtures(c.round)) { if (a === 0) note(c, 0, b, mine, theirs); else if (b === 0) note(c, 0, a, mine, theirs); else note(c, a, b, ...simulate(c, r, a, b)); } });
    if (++c.round >= ROUNDS) { const S = standings(c), at = S.findIndex((x) => x.i === 0); if (at < 4) { c.phase = 'post'; c.post = { stage: 'semi', foe: S[3 - at].i, edge: at < 2, best: 1, me: 0, them: 0, other: at === 0 || at === 3 ? [S[1].i, S[2].i] : [S[0].i, S[3].i], seed: at }; out.news.push(`You finished ${['first', 'second', 'third', 'fourth'][at]} and made the playoffs. Next: a semifinal against ${clubName(c, c.post.foe)}.`); } else { c.phase = 'done'; out.news.push(`You finished ${at === 4 ? 'fifth' : 'last'}. Only the top four make the playoffs, so the season is over.`); } }
  } else {
    const P = c.post; P[game.won ? 'me' : 'them']++; const half = P.best / 2;
    if (P.them > half) { c.phase = 'done'; out.news.push(P.stage === 'final' ? `You lost the ${L.title}. So close. Come back stronger next season.` : 'You are out in the semifinal. A new season starts when you are ready.'); }
    else if (P.me > half && P.stage === 'semi') { const [a, b] = P.other, rival = roll(c, (r) => { const [x, y] = simulate(c, r, a, b); return x > y ? a : b; }), S = standings(c).map((x) => x.i); c.post = { stage: 'final', foe: rival, edge: S.indexOf(0) < S.indexOf(rival), best: L.best, me: 0, them: 0 }; out.news.push(c.league === LEAGUES.length - 1 ? `You are going to the World Series! Best of ${L.best} against ${clubName(c, rival)}.` : `You are in the final for the ${L.title}! Best of ${L.best} against ${clubName(c, rival)}.`); }
    else if (P.me > half) { c.phase = 'done'; c.trophies.push({ league: c.league, season: c.season }); out.champion = c.league; out.lines.push([L.title, L.prize, 150]); out.coins += L.prize; out.xp += 150; if (c.league < LEAGUES.length - 1) { c.league++; c.moved = true; out.news.push(`You won the ${L.title}! You move up to the ${LEAGUES[c.league].name}.`); } else out.news.push('You won the World Series! Next season every rival will be after your crown.'); }
  }
  if (c.phase === 'done') c.post = null; c.coins += out.coins; c.xp += out.xp; while (c.level < LEVEL_MAX && c.xp >= need(c.level)) { c.xp -= need(c.level); c.level++; out.ups++; } if (c.level >= LEVEL_MAX) c.xp = 0;
  if (out.ups) out.news.push(`Level ${c.level}! You have ${out.ups} more hitting ${out.ups > 1 ? 'points' : 'point'} and ${out.ups} more pitching ${out.ups > 1 ? 'points' : 'point'} to spend.`);
  c.pending = null; restock(c); return out;
}
export const nextSeason = (c) => { if (c.phase === 'done') startSeason(c); };

// ---- the market ----
export function restock(c) { const L = LEAGUES[c.league]; roll(c, (r) => { c.offers = Array.from({ length: OFFERS }, (_, i) => makePlayer(r, i < 5 ? 'hitter' : 'pitcher', between(r, L.market))); c.offers.sort((a, b) => partOf(a).localeCompare(partOf(b)) || skill(b) - skill(a)); }); }
export const scoutCost = (c) => Math.round((25 * LEAGUES[c.league].pay) / 5) * 5;
export function scout(c) { const k = scoutCost(c); if (c.coins < k) return `You need ${k} coins for that.`; c.coins -= k; restock(c); return null; }
const listOf = (part) => (part === 'hitter' ? 'bats' : 'arms'), starters = { bats: HITTERS, arms: ARMS }, room = { bats: HITTERS + BENCH_BATS, arms: ARMS + BENCH_ARMS };
export function buy(c, i) {
  const p = c.offers[i]; if (!p) return 'That player is gone.'; const list = listOf(partOf(p)); if (c.coins < price(p)) return `You need ${price(p) - c.coins} more coins.`;
  if (c[list].length >= room[list]) return `Your bench is full. Sell a ${list === 'bats' ? 'hitter' : 'pitcher'} first.`; c.coins -= price(p); c.offers.splice(i, 1); c[list].push(p); return null;
}
export function sell(c, list, i) { if (!c[list]?.[i]) return 'That player is gone.'; if (c[list].length <= starters[list]) return `You need at least ${starters[list]} ${list === 'bats' ? 'hitters' : 'pitchers'} besides you. Buy a replacement first.`; c.coins += resale(c[list][i]); c[list].splice(i, 1); return null; }
export function best(c) { for (const list of ['bats', 'arms']) { const n = starters[list], top = [...c[list]].sort((a, b) => skill(b) - skill(a)).slice(0, n), stay = c[list].slice(0, n).filter((p) => top.includes(p)), come = top.filter((p) => !stay.includes(p)); c[list] = [...stay, ...come, ...c[list].filter((p) => !top.includes(p))]; } }

// Never trust a save, whether it was edited by hand, pasted in or written by an older version: rebuild it from known-good values. Returns null if it is not a career at all.
export function cleanCareer(x) {
  if (!x || typeof x !== 'object' || !x.you || !Array.isArray(x.bats) || !Array.isArray(x.arms) || !Array.isArray(x.teams)) return null;
  const int = (v, a, b, d = a) => (Number.isFinite(Number(v)) ? clamp(Math.floor(Number(v)), a, b) : d), last = LEAGUES.length - 1, c = newCareer(x.you, x.club, int(x.rnd, 0, 4294967295));
  Object.assign(c, { level: int(x.level, 1, LEVEL_MAX), coins: int(x.coins, 0, 9999999), league: int(x.league, 0, last), season: int(x.season, 1, 9999), innings: INNINGS.includes(x.innings) ? x.innings : 3, park: Object.hasOwn(MAPS, x.park) ? x.park : c.park, bat: int(x.bat, 0, HITTERS), arm: int(x.arm, 0, ARMS), moved: !!x.moved });
  c.xp = int(x.xp, 0, need(c.level) - 1); c.you = cleanProfile(x.you, points(c)); const crew = (a, list, part) => a.filter((p) => p?.[part]).slice(0, list ? room[list] : OFFERS).map((p) => { const { id, ...m } = cleanPlayer({ ...p, edited: true, id: 0 }, 0, c.you, part, POINTS_MAX); return m; });
  for (const [list, part] of [['bats', 'hitter'], ['arms', 'pitcher']]) { const got = crew(x[list], list, part); c[list] = [...got, ...c[list]].slice(0, Math.max(starters[list], got.length)); }
  if (Array.isArray(x.offers)) c.offers = [...crew(x.offers, null, 'hitter'), ...crew(x.offers, null, 'pitcher')].slice(0, OFFERS);
  c.trophies = (Array.isArray(x.trophies) ? x.trophies : []).slice(0, 500).map((t) => ({ league: int(t?.league, 0, last), season: int(t?.season, 1, 9999) })); for (const k in c.record) c.record[k] = int(x.record?.[k], 0, 999999);
  const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d), rival = (v) => int(v, 1, TEAMS - 1), T = x.teams.slice(1, TEAMS);
  if (T.length === TEAMS - 1 && Array.isArray(x.table) && x.table.length === TEAMS && ['season', 'post', 'done'].includes(x.phase)) {
    c.teams = [{ me: true }, ...T.map((t, i) => ({ name: cleanName(t?.name, CLUBS[i][0]), body: Object.hasOwn(BODIES, t?.body) ? t.body : 'human', color: hex(t?.color, COLORS[i]), trim: hex(t?.trim, COLORS[8]), map: Object.hasOwn(MAPS, t?.map) ? t.map : c.park, seed: int(t?.seed, 0, 4294967295), power: int(t?.power, 0, POINTS_MAX) }))];
    c.table = x.table.map((t) => ({ w: int(t?.w, 0, 99), l: int(t?.l, 0, 99), rs: int(t?.rs, 0, 9999), ra: int(t?.ra, 0, 9999) })); c.round = int(x.round, 0, ROUNDS); c.phase = x.phase; if (c.phase === 'season' && c.round >= ROUNDS) c.round = ROUNDS - 1;
    const P = x.post; if (c.phase === 'post') { if (!P) c.phase = 'done'; else { const final = P.stage === 'final', top = final ? LEAGUES[c.league].best : 1; c.post = { stage: final ? 'final' : 'semi', foe: rival(P.foe), edge: !!P.edge, best: top, me: int(P.me, 0, Math.floor(top / 2)), them: int(P.them, 0, Math.floor(top / 2)) }; if (!final) Object.assign(c.post, { other: [rival(P.other?.[0]), rival(P.other?.[1])], seed: int(P.seed, 0, 3) }); } }
    c.log = (Array.isArray(x.log) ? x.log : []).slice(-20).map((g) => ({ foe: rival(g?.foe), home: !!g?.home, kind: ['semi', 'final'].includes(g?.kind) ? g.kind : 'season', mine: int(g?.mine, 0, 99), theirs: int(g?.theirs, 0, 99) }));
  }
  c.pending = typeof x.pending === 'string' ? x.pending.slice(0, 40) : null; c.rnd = int(x.rnd, 0, 4294967295); return c;
}
