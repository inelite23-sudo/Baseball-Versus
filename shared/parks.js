// Weather, balls and custom stadiums. parkFor() turns a match's settings into the numbers the physics uses, so the server and both browsers always agree.
import { MAPS } from './data.js';

// Every effect multiplies the park's own numbers. ev: how hard the ball comes off the bat. spread: how far pitches miss. wind is added on.
export const WEATHER = {
  clear: { name: 'Clear', blurb: 'No extra effects.' },
  heat: { name: 'Heat wave', ev: 1.015, drag: 0.92, blurb: 'Hot, thin air. Fly balls carry farther.' },
  rain: { name: 'Rain', ev: 0.98, drag: 1.05, legs: 0.94, spread: 1.12, blurb: 'A slick ball is harder to control and fielders slow down.' },
  storm: { name: 'Thunderstorm', ev: 0.98, drag: 1.05, legs: 0.9, spread: 1.22, wind: [-1.8, 0.6], blurb: 'Wild pitches, slow fielders and a gale toward left field.' },
  snow: { name: 'Snow', ev: 0.96, drag: 1.08, legs: 0.87, blurb: 'The cold ball dies in the air, but fielders wade after it.' },
  fog: { name: 'Fog', brk: 1.05, blurb: 'Thick fog hides the ball for the first part of every pitch.' },
  out: { name: 'Wind blowing out', wind: [0, -2.4], blurb: 'Fly balls carry over the wall.' },
  in: { name: 'Wind blowing in', wind: [0, 2.4], blurb: 'Home runs get knocked down. A pitcher’s day.' },
  cross: { name: 'Crosswind', wind: [2.6, 0], blurb: 'Everything drifts toward right field.' },
};
// size: how big the ball looks. reach: how easy it is to hit. mph: added to every pitch.
export const BALLS = {
  classic: { name: 'Classic', size: 1, blurb: 'White leather, red stitches.' },
  juiced: { name: 'Juiced', size: 1, ev: 1.05, blurb: 'Wound too tight. Jumps off the bat.' },
  dead: { name: 'Dead ball', size: 1, ev: 0.93, brk: 1.08, blurb: 'Soft and scuffed. Homers are rare, breaking pitches bite.' },
  softball: { name: 'Softball', size: 1.4, ev: 0.96, reach: 1.15, mph: -6, blurb: 'Bigger, slower and easier to hit.' },
  golf: { name: 'Golf ball', size: 0.72, ev: 1.07, drag: 0.88, reach: 0.88, blurb: 'Tiny and hard to hit, but it flies forever.' },
  fire: { name: 'Fireball', size: 1.05, mph: 4, spread: 1.12, blurb: 'Every pitch is faster and a little wilder.' },
  ice: { name: 'Ice ball', size: 1.05, brk: 1.22, spread: 1.15, blurb: 'Slippery. Huge movement, poor control.' },
  beach: { name: 'Beach ball', size: 2.7, ev: 1.03, drag: 2.1, reach: 1.35, mph: -16, brk: 1.35, gust: 2.5, blurb: 'Enormous, floaty and at the mercy of the wind.' },
  disco: { name: 'Disco ball', size: 1.1, blurb: 'Plays like a classic. Looks like a party.' },
};
export const TIMES = { day: { name: 'Day' }, sunset: { name: 'Sunset' }, night: { name: 'Night' } };

// ---------- the stadium builder ----------
export const PATTERNS = { stripes: { name: 'Stripes', id: 0 }, checks: { name: 'Checkerboard', id: 1 }, rings: { name: 'Rings', id: 2 }, natural: { name: 'Natural', id: 3 } };
export const SHAPES = { even: { name: 'Even', skew: 0 }, left: { name: 'Short left field', skew: 0.14 }, right: { name: 'Short right field', skew: -0.14 } };
export const STANDS = { small: { name: 'Bleachers' }, classic: { name: 'Ballpark' }, grand: { name: 'Grand stadium' } };
// who is in the stands, and how full they are. Only for looks and sound: neither changes how the game plays.
export const CROWDS = { both: { name: 'Kittens and puppies' }, kittens: { name: 'Kittens' }, puppies: { name: 'Puppies' }, people: { name: 'Baseball fans' }, bunnies: { name: 'Bunnies' }, penguins: { name: 'Penguins' }, pandas: { name: 'Pandas' }, frogs: { name: 'Frogs' }, dinos: { name: 'Dinosaurs' }, robots: { name: 'Robots' }, aliens: { name: 'Aliens' }, zoo: { name: 'Everyone' } };
export const FILLS = { full: { name: 'Sold out', k: 1 }, normal: { name: 'Busy', k: 0.8 }, half: { name: 'Half full', k: 0.4 }, few: { name: 'A few fans', k: 0.08 }, empty: { name: 'Empty', k: 0 } };
export const GRAVITY = { moon: { name: 'Moon', g: 6.4 }, light: { name: 'Light', g: 8.2 }, earth: { name: 'Earth', g: 9.8 }, heavy: { name: 'Heavy', g: 11.5 } };
export const AIR = { thin: { name: 'Thin', drag: 0.0028, brk: 0.92 }, normal: { name: 'Normal', drag: 0.0036, brk: 1 }, thick: { name: 'Thick', drag: 0.0052, brk: 1.15 } };
export const GRASS = ['#4f9a3a', '#2f7a3a', '#8a9a3c', '#1f7a6c', '#3c4fa8', '#7a4fb0', '#c04a7a', '#c9743a', '#8a8c96', '#e4ecf4'], DIRT = ['#b98a56', '#a5532f', '#d9bf8a', '#6b4a38', '#4c4b52', '#7a6a8e'];
export const PAINT = ['#1f5a3c', '#24365e', '#7a2a24', '#3a2a3c', '#1d2333', '#8a6a3c', '#d8c9b0', '#5b3fd1'], TRIM = ['#ffd23d', '#ffffff', '#7fe3ff', '#ff7a2a', '#ff5a9a', '#6fe08c', '#a88aff'];
export const FENCE = [85, 145], WALL = [1, 12];
export const DEFAULT_PARK = { name: 'My Stadium', scene: 'oldmill', fence: 114, wall: 3, shape: 'even', gravity: 'earth', air: 'normal', pattern: 'stripes', grass: GRASS[0], dirt: DIRT[0], paint: PAINT[0], trim: TRIM[0], stands: 'classic', crowd: 'both', time: 'day' };

const own = (o, k, d) => (typeof k === 'string' && Object.hasOwn(o, k) ? k : d), hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const span = (v, [a, b], d) => (Number.isFinite(v) ? Math.round(Math.max(a, Math.min(b, v)) * 2) / 2 : d);
// Never trust a park that arrives over the network: rebuild it from known-good values.
export function cleanPark(p) {
  const d = DEFAULT_PARK, name = String(p?.name ?? '').replace(/[^\p{L}\p{N} _.\-'!&]/gu, '').trim().slice(0, 20) || d.name;
  return { name, scene: own(MAPS, p?.scene, d.scene), fence: span(p?.fence, FENCE, d.fence), wall: span(p?.wall, WALL, d.wall), shape: own(SHAPES, p?.shape, d.shape), gravity: own(GRAVITY, p?.gravity, d.gravity), air: own(AIR, p?.air, d.air),
    pattern: own(PATTERNS, p?.pattern, d.pattern), grass: hex(p?.grass, d.grass), dirt: hex(p?.dirt, d.dirt), paint: hex(p?.paint, d.paint), trim: hex(p?.trim, d.trim), stands: own(STANDS, p?.stands, d.stands), crowd: own(CROWDS, p?.crowd, d.crowd), time: own(TIMES, p?.time, d.time) };
}
const feet = (m) => Math.round(m * 3.281);
export function customMap(c) {
  const G = GRAVITY[c.gravity], A = AIR[c.air];
  return { name: c.name, place: `Custom stadium at ${MAPS[c.scene].place}`, scene: c.scene, custom: c, g: G.g, drag: A.drag, brk: A.brk, fence: c.fence, wall: c.wall, skew: SHAPES[c.shape].skew, legs: 1, wind: [0, 0],
    trait: `${feet(c.fence)} feet to centre, ${feet(c.wall)}-foot wall. ${G.name} gravity, ${A.name.toLowerCase()} air${c.shape === 'even' ? '' : `, ${SHAPES[c.shape].name.toLowerCase()}`}.` };
}
export function parkFor(s) {
  const base = s.map === 'custom' ? customMap(s.custom || DEFAULT_PARK) : { scene: s.map, ...MAPS[s.map] }, w = WEATHER[s.weather] || WEATHER.clear, b = BALLS[s.ball] || BALLS.classic, m = (k) => (w[k] ?? 1) * (b[k] ?? 1), gust = b.gust ?? 1;
  return { ...base, drag: base.drag * m('drag'), brk: base.brk * m('brk'), legs: base.legs * m('legs'), wind: [0, 1].map((i) => (base.wind[i] + (w.wind?.[i] ?? 0)) * gust), ev: m('ev'), reach: m('reach'), spread: m('spread'), mph: b.mph ?? 0, size: b.size };
}
export const DEFAULT_SETTINGS = { map: 'ringside', innings: 3, series: 1, tempo: 'pro', brawls: true, weather: 'clear', ball: 'classic', time: 'day', crowd: 'both', fill: 'normal', custom: null };
