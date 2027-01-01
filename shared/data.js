// Everything about the game's content lives here: pitches, archetypes, maps, looks.
// Both the server (rules) and the browser (UI + visuals) read this file.

// mult: flight time. window/reach: how forgiving a swing is. brk: pitch break. spread: pitcher's miss.
// hint: part of the zone lit up for the hitter until the ball is thrown (a ninth, a row, nothing). ring: shows when to swing. hard: how quickly off-centre contact loses power.
import { HITTER_PERKS, PITCHER_PERKS } from './traits.js';

// sweet: how far off centre the release can be and still count as perfect. sweep: seconds for the release marker to cross.
export const TEMPOS = {
  rookie: { name: 'Rookie', mult: 2.9, window: 1.9, reach: 1.5, brk: 0.55, spread: 0.7, sweet: 0.2, sweep: 1.05, ring: true, hint: 'box', hard: 1.25, blurb: 'Slow pitches, forgiving swings, a hint of which zone the pitch is heading for, and a ring that tells you when to swing.' },
  minor: { name: 'Minor', career: true, mult: 2.35, window: 1.45, reach: 1.24, brk: 0.75, spread: 0.85, sweet: 0.15, sweep: 0.9, ring: true, hint: 'box', hard: 1.45, blurb: 'Between Rookie and Pro. Quicker pitches, but you still see the zone and the swing timer.' },
  pro: { name: 'Pro', mult: 1.85, window: 1.08, reach: 1.02, brk: 0.95, spread: 1, sweet: 0.1, sweep: 0.75, ring: false, hint: 'row', hard: 1.7, blurb: 'The online standard. Quicker pitches, no swing timer, and only a hint of high, middle or low.' },
  major: { name: 'Major', career: true, mult: 1.62, window: 1.04, reach: 1.01, brk: 0.98, spread: 1, sweet: 0.075, sweep: 0.66, ring: false, hint: 'row', hard: 1.75, blurb: 'Between Pro and Legend. Faster still, with only a hint of high, middle or low.' },
  legend: { name: 'Legend', mult: 1.45, window: 1, reach: 1, brk: 1, spread: 1, sweet: 0.05, sweep: 0.58, ring: false, hint: null, hard: 1.8, blurb: 'Full speed, full break, tight timing and no hints.' },
};
export const INNINGS = [1, 3, 5, 9];
export const SERIES = [1, 3, 5, 7]; // a single game, or best of 3, 5 or 7

// arm: metres of break toward the pitcher's throwing side (negative = glove side)
// rise: metres of vertical break (negative = drops)
export const PITCHES = {
  four: { name: 'Four-Seam', short: 'FB', mph: 96, arm: 0.06, rise: 0.12, wild: 0.0, cost: 1.0, color: '#ff5a3c', blurb: 'Pure velocity. Rides high.' },
  sinker: { name: 'Sinker', short: 'SI', mph: 93, arm: 0.26, rise: -0.24, wild: 0.1, cost: 0.95, color: '#ff9b3d', blurb: 'Runs in and dives. Ground balls.' },
  cutter: { name: 'Cutter', short: 'CT', mph: 91, arm: -0.2, rise: 0.02, wild: 0.05, cost: 0.95, color: '#ffd23d', blurb: 'Late, short cut off the barrel.' },
  slider: { name: 'Slider', short: 'SL', mph: 86, arm: -0.46, rise: -0.16, wild: 0.2, cost: 1.0, color: '#c6f24e', blurb: 'Hard sweep to the glove side.' },
  curve: { name: 'Curveball', short: 'CU', mph: 78, arm: -0.2, rise: -0.72, wild: 0.3, cost: 1.0, color: '#4ee3a0', blurb: 'Falls off the table.' },
  change: { name: 'Changeup', short: 'CH', mph: 81, arm: 0.2, rise: -0.26, wild: 0.15, cost: 0.8, color: '#4ecbf2', blurb: 'Looks like heat. Is not heat.' },
  splitter: { name: 'Splitter', short: 'SP', mph: 87, arm: 0.06, rise: -0.5, wild: 0.35, cost: 1.15, color: '#6f8dff', blurb: 'Tumbles at the last instant.' },
  screw: { name: 'Screwball', short: 'SC', mph: 80, arm: 0.5, rise: -0.3, wild: 0.35, cost: 1.2, color: '#c07bff', blurb: 'Bends the wrong way.' },
  knuckle: { name: 'Knuckleball', short: 'KN', mph: 71, arm: 0, rise: -0.1, wild: 1.2, cost: 0.95, wobble: 0.09, color: '#ff7bc8', blurb: 'Nobody knows. Not even you.' },
  two: { name: 'Two-Seam', short: 'FT', mph: 94, arm: 0.18, rise: -0.06, wild: 0.05, cost: 0.95, color: '#ff7f6b', blurb: 'A fastball that runs back over the edge.' },
  riser: { name: 'Riser', short: 'RI', mph: 92, arm: 0.02, rise: 0.36, wild: 0.2, cost: 1.15, color: '#ffe9a8', blurb: 'Climbs over the bat. Aim it up.' },
  splinker: { name: 'Splinker', short: 'SK', mph: 92, arm: 0.2, rise: -0.4, wild: 0.35, cost: 1.25, color: '#e8743b', blurb: 'Half splitter, half sinker. Hard on the arm.' },
  sweeper: { name: 'Sweeper', short: 'SW', mph: 82, arm: -0.72, rise: 0, wild: 0.3, cost: 1.05, color: '#9be84a', blurb: 'Starts at the hip, ends across the plate.' },
  slurve: { name: 'Slurve', short: 'SV', mph: 80, arm: -0.46, rise: -0.46, wild: 0.25, cost: 1.0, color: '#2fc7a1', blurb: 'Sweeps and drops together.' },
  kcurve: { name: 'Knuckle Curve', short: 'KC', mph: 83, arm: -0.08, rise: -0.6, wild: 0.3, cost: 1.1, color: '#37d6c8', blurb: 'A harder curve that falls straight down.' },
  circle: { name: 'Circle Change', short: 'CC', mph: 79, arm: 0.36, rise: -0.32, wild: 0.2, cost: 0.85, color: '#58a6ff', blurb: 'Slow, and it fades off the arm side.' },
  fork: { name: 'Forkball', short: 'FO', mph: 82, arm: 0, rise: -0.72, wild: 0.45, cost: 1.2, color: '#8f7bff', blurb: 'Drops like a stone. Hard to keep up.' },
  eephus: { name: 'Eephus', short: 'EP', mph: 56, arm: 0, rise: -0.2, wild: 0.3, cost: 0.4, arc: 3, color: '#ffffff', blurb: 'A lob from another century. Use it once.' },
};
// A mix is three to seven pitches. Focus points make single pitches better, and a smaller mix gets more of them.
export const MIX_MIN = 3, MIX_MAX = 7, FOCUS_MAX = 3;
export const focusPoints = (n) => 12 - n;
export const focusMods = (lv = 0) => ({ mph: lv * 0.5, spread: 1 - lv * 0.09, brk: 1 + lv * 0.05 });
export const MIXES = {
  power: { name: 'Power', blurb: 'Hard and up, with one slow surprise.', pitches: ['four', 'riser', 'cutter', 'splitter', 'change'] },
  ground: { name: 'Ground ball', blurb: 'Everything sinks.', pitches: ['two', 'sinker', 'splinker', 'fork', 'slider'] },
  spin: { name: 'Spin doctor', blurb: 'Breaks in every direction.', pitches: ['four', 'sweeper', 'slurve', 'kcurve', 'curve', 'screw'] },
  slow: { name: 'Junkballer', blurb: 'Nothing arrives when they expect.', pitches: ['two', 'circle', 'knuckle', 'eephus', 'slurve'] },
  closer: { name: 'Three-pitch closer', blurb: 'Few pitches, all of them sharp.', pitches: ['four', 'sweeper', 'splitter'] },
  sink: { name: 'Kitchen sink', blurb: 'Seven looks. Good luck guessing.', pitches: ['four', 'sinker', 'cutter', 'slider', 'curve', 'circle', 'knuckle'] },
};
// Makes any mix legal. No focus at all means nobody has chosen yet, so the points are spread evenly.
export function cleanMix(p, fallback) {
  const picks = Array.isArray(p?.pitches) ? [...new Set(p.pitches)].filter((k) => own(PITCHES, k)).slice(0, MIX_MAX) : [];
  if (picks.length < MIX_MIN) for (const k of fallback) if (picks.length < fallback.length && !picks.includes(k)) picks.push(k);
  const focus = {}, given = p?.focus && typeof p.focus === 'object' ? p.focus : null; let left = focusPoints(picks.length);
  if (given) for (const k of picks) { const n = Math.max(0, Math.min(FOCUS_MAX, left, Math.floor(Number(own(given, k) ? given[k] : 0)) || 0)); if (n) { focus[k] = n; left -= n; } }
  else for (let i = 0; left > 0 && i < picks.length * FOCUS_MAX; i++, left--) { const k = picks[i % picks.length]; focus[k] = (focus[k] || 0) + 1; }
  return { pitches: picks, focus };
}

export const P_STATS = { velocity: 'Velocity', control: 'Control', movement: 'Movement', stamina: 'Stamina' };
export const H_STATS = { contact: 'Contact', power: 'Power', speed: 'Speed', eye: 'Eye' };
export const BONUS_POINTS = 6;
export const STAT_CAP = 10;

export const PITCHER_TYPES = {
  flamethrower: {
    name: 'Flamethrower', blurb: 'Overpower them. Aim is a suggestion.',
    trait: 'gas', stats: { velocity: 8, control: 3, movement: 4, stamina: 5 },
    sig: { name: 'Solar Flare', blurb: 'Next pitch is 5 mph faster and wrapped in fire.' },
  },
  surgeon: {
    name: 'Surgeon', blurb: 'Lives on the black. Never misses a spot.',
    trait: 'corners', stats: { velocity: 4, control: 8, movement: 4, stamina: 4 },
    sig: { name: 'Laser Guide', blurb: 'Next pitch lands very close to where you aim, and the zone grows a touch.' },
  },
  illusionist: {
    name: 'Illusionist', blurb: 'Deception first. Make them guess.',
    trait: 'mixer', stats: { velocity: 4, control: 4, movement: 7, stamina: 5 },
    sig: { name: 'Phantom Ball', blurb: 'Next pitch vanishes for a moment in the middle of its flight.' },
  },
  bender: {
    name: 'Gravity Bender', blurb: 'Physics is a negotiation.',
    trait: 'orbit', stats: { velocity: 5, control: 3, movement: 8, stamina: 4 },
    sig: { name: 'Wormhole', blurb: 'Next pitch swerves one way, then snaps back the other.' },
  },
  closer: {
    name: 'Closer', blurb: 'Runners on? Good. An audience.',
    trait: 'escape', stats: { velocity: 7, control: 5, movement: 5, stamina: 3 },
    sig: { name: 'Lights Out', blurb: 'The hitter’s timing window shrinks by 16% on the next pitch.' },
  },
  workhorse: {
    name: 'Workhorse', blurb: 'Gets stronger while everyone else gets tired.',
    trait: 'grinder', stats: { velocity: 5, control: 5, movement: 4, stamina: 7 },
    sig: { name: 'Second Wind', blurb: 'Get 20% of your arm back and throw the next pitch with better aim.' },
  },
  intimidator: {
    name: 'Intimidator', blurb: 'Owns the inside half. Hits hard in a brawl.',
    trait: 'brushback', brawl: 1.15, stats: { velocity: 7, control: 4, movement: 4, stamina: 5 },
    sig: { name: 'Death Stare', blurb: 'The hitter’s ring shrinks by 12% on the next pitch.' },
  },
  groundskeeper: {
    name: 'Groundskeeper', blurb: 'Nothing leaves the infield.',
    trait: 'worms', stats: { velocity: 3, control: 6, movement: 6, stamina: 5 },
    sig: { name: 'Anvil', blurb: 'Next pitch drops more. If it is hit, it tends to stay low.' },
  },
};

export const HITTER_TYPES = {
  titan: {
    name: 'Titan', blurb: 'One swing. One crater.',
    trait: 'launch', stats: { contact: 3, power: 9, speed: 3, eye: 5 },
    sig: { name: 'Meteor Swing', blurb: 'If you connect on the next pitch, it leaves 7% harder.' },
  },
  sharpshooter: {
    name: 'Sharpshooter', blurb: 'Puts the barrel on anything.',
    trait: 'spoiler', stats: { contact: 8, power: 4, speed: 4, eye: 4 },
    sig: { name: 'Bullet Time', blurb: 'Next pitch travels 15% slower.' },
  },
  comet: {
    name: 'Comet', blurb: 'Turns ground balls into problems.',
    trait: 'spark', stats: { contact: 6, power: 3, speed: 9, eye: 2 },
    sig: { name: 'Warp Legs', blurb: 'If you put the next pitch in play, you get to first 20% faster.' },
  },
  oracle: {
    name: 'Oracle', blurb: 'Reads the pitch before you grip it.',
    trait: 'patient', stats: { contact: 5, power: 5, speed: 2, eye: 8 },
    sig: { name: 'Foresight', blurb: 'See roughly where the next pitch will cross the plate.' },
  },
  crusher: {
    name: 'Inside Crusher', blurb: 'Come inside. Please.',
    trait: 'inside', stats: { contact: 4, power: 7, speed: 4, eye: 5 },
    sig: { name: 'Crowd the Plate', blurb: 'You cover more plate: a 7% bigger ring and 4% harder contact on the next pitch.' },
  },
  slicer: {
    name: 'Outside Slicer', blurb: 'The far corner is home.',
    trait: 'away', stats: { contact: 6, power: 5, speed: 5, eye: 4 },
    sig: { name: 'Long Reach', blurb: 'Your ring grows by 18% on the next pitch.' },
  },
  captain: {
    name: 'Clutch Captain', blurb: 'More runners on, more damage.',
    trait: 'rally', stats: { contact: 5, power: 6, speed: 4, eye: 5 },
    sig: { name: 'Rally Cry', blurb: '6% harder contact and 6% easier timing on the next pitch.' },
  },
  enforcer: {
    name: 'Enforcer', blurb: 'Swings at anything. Hits hard in a brawl.',
    trait: 'badball', brawl: 1.15, stats: { contact: 5, power: 7, speed: 5, eye: 3 },
    sig: { name: 'Berserk', blurb: 'Next swing hits 8% harder with no loss of timing.' },
  },
};

// g: gravity m/s^2, drag: per metre, fence: metres to centre, legs: fielder speed multiplier,
// brk: pitch break multiplier, wind: [x, z] m/s^2 push on batted balls (-z = out to centre)
export const MAPS = {
  tranquility: { name: 'Tranquility Crown', place: 'The Moon', g: 5.6, drag: 0.0052, fence: 140, wall: 4, legs: 0.92, brk: 0.8, wind: [0, 0], trait: 'Low gravity. Fly balls hang forever, breaking pitches bend less.' },
  ringside: { name: 'Ringside Park', place: 'Orbit of Saturn', g: 7.6, drag: 0.005, fence: 118, wall: 3.5, legs: 0.97, brk: 1.0, wind: [1.3, 0], trait: 'Ring wind drifts everything toward right field.' },
  abyss: { name: 'The Abyssal', place: 'Trench of Europa', g: 7.2, drag: 0.0095, fence: 90, wall: 3.5, legs: 0.88, brk: 1.35, wind: [0, 0], trait: 'Heavy water. Short fences and enormous break.' },
  forge: { name: 'Caldera Forge', place: 'Io, inside the volcano', g: 9.8, drag: 0.0058, fence: 101, wall: 4.5, legs: 1.0, brk: 1.0, wind: [0, -1.4], trait: 'Heat pushes the ball out to centre. Tall wall.' },
  skyhold: { name: 'Skyhold Gardens', place: 'Above the clouds of Aurelia', g: 9.0, drag: 0.005, fence: 107, wall: 2.5, legs: 1.05, brk: 0.95, wind: [0, 0], trait: 'Thin air and quick outfielders. Fair and beautiful.' },
  horizon: { name: 'Event Horizon', place: 'The last ballpark', g: 9.2, drag: 0.0052, fence: 114, wall: 3.5, legs: 1.04, brk: 1.2, wind: [0, -2.4], trait: 'The black hole pulls every fly ball toward it.' },
  neon: { name: 'Neon Heights', place: 'Rooftop 212, New Osaka', g: 8.8, drag: 0.0054, fence: 104, wall: 5, legs: 1.02, brk: 1.05, wind: [-0.9, 0], trait: 'A rooftop park among flying cars. Short fences, tall wall, and a breeze toward left field.' },
  glacier: { name: 'Glacier Nine', place: 'The frozen moon Ymir', g: 7.0, drag: 0.0066, fence: 112, wall: 3, legs: 0.9, brk: 1.12, wind: [0, 0], trait: 'Light gravity but cold, heavy air. Fielders slip on the ice.' },
  oldmill: { name: 'Old Mill Park', place: 'Downtown', real: true, g: 9.8, drag: 0.0035, fence: 112, wall: 5, legs: 1.05, brk: 1, wind: [0, 0], skew: 0.08, trait: 'A brick ballpark in the city. Short left field behind a tall green wall.' },
  harbor: { name: 'Harbor Point', place: 'The waterfront', real: true, g: 9.8, drag: 0.0034, fence: 112, wall: 2.5, legs: 1.05, brk: 1, wind: [0, 0.6], skew: -0.08, trait: 'A sea breeze blows in, but right field is short enough to reach the water.' },
  cornfield: { name: 'Cornstalk Field', place: 'Farm country', real: true, g: 9.8, drag: 0.0038, fence: 112, wall: 1.5, legs: 1.05, brk: 1, wind: [0, 0], trait: 'A diamond cut out of the corn. Low fence and fair for everyone.' },
  redmesa: { name: 'Red Mesa Field', place: 'High desert', real: true, g: 9.8, drag: 0.0026, fence: 123, wall: 3, legs: 1.05, brk: 0.92, wind: [0, 0], trait: 'Thin desert air. The ball flies, so the fences are deep.' },
  summit: { name: 'Summit Park', place: 'Pine mountains', real: true, g: 9.8, drag: 0.003, fence: 119, wall: 3.5, legs: 0.98, brk: 0.95, wind: [0.7, 0], trait: 'Mountain air helps the hitters. A breeze drifts toward right field.' },
  rooftop: { fresh: true, name: 'Skyline Roof', place: 'Fifty floors above downtown', real: true, g: 9.8, drag: 0.0034, fence: 109, wall: 5, legs: 1.05, brk: 1, wind: [0.9, 0], trait: 'On top of a skyscraper. Wind between the towers pushes fly balls toward right field.' },
  cruise: { fresh: true, name: 'The Lido Deck', place: 'A cruise ship at sea', real: true, g: 9.8, drag: 0.0034, fence: 106, wall: 3, legs: 1.02, brk: 1.04, wind: [0, 0.9], trait: 'The ship is under way, so the wind blows in from the bow. The fences are short to make up for it.' },
  peak: { fresh: true, name: 'Cloudtop Peak', place: 'The top of the world', real: true, g: 9.8, drag: 0.0025, fence: 123, wall: 3, legs: 1, brk: 0.9, wind: [-0.8, 0], trait: 'The thinnest air there is. The ball flies and breaking pitches stay flat, so the fences are far away.' },
  cavern: { fresh: true, name: 'Echo Cavern', place: 'Deep underground', g: 9.8, drag: 0.0041, fence: 106, wall: 4, legs: 1, brk: 1.08, wind: [0, 0], trait: 'Still, damp air underground. No wind at all, and pitches bite a little harder.' },
  reef: { fresh: true, name: 'Coral Bowl', place: 'The bottom of the ocean', g: 8.4, drag: 0.0062, fence: 101, wall: 3, legs: 0.94, brk: 1.2, wind: [0, 0], trait: 'Warm, clear water. Fly balls slow down, pitches curve more, and the fences are close.' },
};

// Body builds change the silhouette and nudge the numbers. girth: [torso, limbs, belly] in metres. brawl: punch strength.
export const BUILDS = {
  balanced: { name: 'Athletic', blurb: 'No strengths, no weaknesses.', height: 1, girth: [0, 0, 0], p: {}, h: {}, brawl: 1 },
  slugger: { name: 'Slugger', blurb: 'Power +1, stamina +1. Speed -1.', height: 1, girth: [0.034, 0.016, 0.1], p: { stamina: 1 }, h: { power: 1, speed: -1 }, brawl: 1.08 },
  lanky: { name: 'Lanky', blurb: 'Velocity +1, contact +1. Power -1, control -1.', height: 1.055, girth: [-0.02, -0.009, -0.015], p: { velocity: 1, control: -1 }, h: { contact: 1, power: -1 }, brawl: 0.96 },
  compact: { name: 'Compact', blurb: 'Speed +1, control +1. Power -1.', height: 0.92, girth: [0.004, 0.004, 0], p: { control: 1 }, h: { speed: 1, power: -1 }, brawl: 0.96 },
  colossus: { name: 'Colossus', blurb: 'Power +2, velocity +1. Speed -2, control -1. Heavy fists.', height: 1.085, girth: [0.03, 0.016, 0.01], p: { velocity: 1, control: -1 }, h: { power: 2, speed: -2 }, brawl: 1.12 },
};
// Where the arm comes through. rel: release point [toward the arm side, height]. arm / rise scale the break; lift adds ride.
export const SLOTS = {
  over: { name: 'Overhand', blurb: 'More drop and ride, less run.', rel: [0.3, 2.2], arm: 0.75, rise: 1.2, lift: 0 },
  three: { name: 'Three-quarter', blurb: 'The natural arm angle.', rel: [0.45, 2.05], arm: 1, rise: 1, lift: 0 },
  side: { name: 'Sidearm', blurb: 'Huge side-to-side break, little drop.', rel: [0.85, 1.5], arm: 1.4, rise: 0.7, lift: 0 },
  under: { name: 'Submarine', blurb: 'Released near the ground. Pitches seem to climb.', rel: [0.75, 0.85], arm: 1.15, rise: 0.75, lift: 0.1 },
};
export const CELEBRATIONS = {
  moonwalk: { name: 'Moonwalk' }, robot: { name: 'Robot' }, worm: { name: 'The Worm' }, guitar: { name: 'Air Guitar' }, floss: { name: 'Floss' }, chicken: { name: 'Chicken Dance' }, disco: { name: 'Disco Fever' }, rocket: { name: 'Rocket Launch' }, flex: { name: 'Muscle Show' }, helicopter: { name: 'Helicopter' },
  bow: { name: 'Take a Bow' }, archer: { name: 'Bow and Arrow' }, sleep: { name: 'Good Night' }, wave: { name: 'Bye Bye' }, dab: { name: 'Dab' }, crane: { name: 'Crane Kick' }, pushups: { name: 'Push-Ups' }, pirouette: { name: 'Pirouette' }, drums: { name: 'Air Drums' }, zombie: { name: 'Zombie' }, lasso: { name: 'Lasso' }, surf: { name: 'Surfer' },
};

// How a hitter stands and swings. Each one gives a little and takes a little. window: timing, reach: ring size, ev: how hard the ball leaves,
// loft: degrees up or down, in / away / high / low: ring size for pitches in that spot, speed: running.
export const STANCES = {
  even: { name: 'Classic', blurb: 'Balanced. No strengths, no weaknesses.' },
  open: { name: 'Open', blurb: 'Front foot pulled back. Bigger ring on inside pitches, smaller outside.', in: 1.09, away: 0.92 },
  closed: { name: 'Closed', blurb: 'Front foot toward the plate. Bigger ring on outside pitches, smaller inside.', in: 0.92, away: 1.09 },
  crouch: { name: 'Crouch', blurb: 'Low to the ground. Bigger ring on low pitches, smaller on high ones.', low: 1.09, high: 0.92 },
  tall: { name: 'Upright', blurb: 'Standing tall. Bigger ring on high pitches, smaller on low ones.', low: 0.92, high: 1.09 },
  wide: { name: 'No stride', blurb: 'Wide and quiet. Easier timing, a little less power.', window: 1.09, ev: 0.99 },
  kick: { name: 'Leg kick', blurb: 'A big front leg kick. More power, harder timing.', window: 0.92, ev: 1.008 },
};
export const SWINGS = {
  level: { name: 'Level', blurb: 'Straight through the ball. No strengths, no weaknesses.' },
  upper: { name: 'Uppercut', blurb: 'Lifts the ball for more flies and homers. Smaller ring.', loft: 4, reach: 0.92, ev: 0.985 },
  short: { name: 'Contact', blurb: 'Short and quick. Easier timing and a bigger ring, less power.', window: 1.09, reach: 1.07, ev: 0.984 },
  big: { name: 'All out', blurb: 'Everything you have, down to one knee. More power, harder timing.', window: 0.9, reach: 0.98, ev: 1.016 },
  slap: { name: 'Slap and run', blurb: 'Hits it on the ground already running. Easier timing, a bigger ring and quicker legs, but few homers.', loft: -4, window: 1.14, reach: 1.08, speed: 3 },
  one: { name: 'One-hand finish', blurb: 'The top hand lets go. Reaches outside pitches, weaker inside.', away: 1.08, in: 0.93 },
};
// at: [how far inside, height] of the pitch, once it is known
export function styleMods(h, at) {
  const out = { window: 1, reach: 1, ev: 1, loft: 0, speed: 0 };
  for (const o of [STANCES[h.stance], SWINGS[h.swing]]) { if (!o) continue; out.window *= o.window || 1; out.reach *= o.reach || 1; out.ev *= o.ev || 1; out.loft += o.loft || 0; out.speed += o.speed || 0; if (at) out.reach *= ((at[0] > 0.08 && o.in) || (at[0] < -0.08 && o.away) || 1) * ((at[1] > 0.95 && o.high) || (at[1] < 0.75 && o.low) || 1); }
  return out;
}

export const BODIES = {
  human: { name: 'Human' }, android: { name: 'Android' }, crystal: { name: 'Crystalline' }, void: { name: 'Voidborn' },
  // beasts: coats are the colours to pick from, two is the second colour, mark the usual markings
  dog: { name: 'Dog', beast: true, coats: ['#c98f52', '#8a5a34', '#f1e4cc', '#3a2a22', '#a9a39b'], two: '#5a3821', mark: 'spots' },
  cat: { name: 'Cat', beast: true, coats: ['#e39a4c', '#8d8a8c', '#f3ede2', '#2a2629', '#b98a62'], two: '#a85a24', mark: 'stripes' },
  dino: { name: 'Dinosaur', beast: true, coats: ['#5f9a45', '#3f8f86', '#b5743c', '#7a5fb0', '#c24a3c'], two: '#2f5a30', mark: 'stripes' },
  dragon: { name: 'Dragon', beast: true, coats: ['#b8322a', '#2f8a5a', '#3a5fc0', '#2b2733', '#d9a62e'], two: '#5e1420', mark: 'stripes' },
  bear: { name: 'Bear', beast: true, coats: ['#7a4e2c', '#3a2a22', '#efe9dc', '#a8764a'], two: '#4a2d18', mark: 'plain' },
  panda: { name: 'Panda', beast: true, coats: ['#f2eee6', '#e8c9a8'], two: '#1d1b20', mark: 'socks' },
  lion: { name: 'Lion', beast: true, coats: ['#d9a04e', '#e8c890', '#b87a3a'], two: '#7a3f1a', mark: 'plain' },
  fox: { name: 'Fox', beast: true, coats: ['#d9662a', '#e9e6e2', '#6a6468', '#a83f1e'], two: '#2a1a14', mark: 'socks' },
  rabbit: { name: 'Rabbit', beast: true, coats: ['#e9e2d6', '#a58a6e', '#8f8f96', '#3a3338'], two: '#8a6a4e', mark: 'plain' },
  gorilla: { name: 'Gorilla', beast: true, coats: ['#34323a', '#6b5a4c', '#8a8a92'], two: '#77757e', mark: 'plain' },
  frog: { name: 'Frog', beast: true, coats: ['#62b344', '#2f8fd0', '#e0a51e', '#d8452e'], two: '#2f6a2a', mark: 'spots' },
  shark: { name: 'Shark', beast: true, coats: ['#6f8aa0', '#4a5a70', '#3f7fb0', '#c9d3da'], two: '#33485c', mark: 'plain' },
  duck: { name: 'Duck', beast: true, coats: ['#f4d13c', '#f3efe6', '#3f7a4a', '#7a5a3c'], two: '#c98f1e', mark: 'plain' },
  pig: { name: 'Pig', beast: true, coats: ['#f0a3a6', '#5a4a4c', '#e8c0a0'], two: '#8a4a50', mark: 'plain' },
  unicorn: { name: 'Unicorn', beast: true, coats: ['#f4f0f6', '#f2b8d8', '#a9c8f0', '#3a3448'], two: '#b06ad8', mark: 'plain' },
  alien: { name: 'Alien', beast: true, coats: ['#8fc27a', '#a9b4c0', '#9a86d8', '#5fc0b0'], two: '#3f6a4a', mark: 'spots' },
  skeleton: { name: 'Skeleton', beast: true, coats: ['#efe8d6', '#c9f0d0', '#f0c9c0'], two: '#17151d', mark: 'bones' },
  pumpkin: { name: 'Pumpkin Head', beast: true, coats: ['#e8792a', '#efe6d2', '#6a9a3a'], two: '#4f6b2a', mark: 'split' },
  baseball: { name: 'Baseball Head', beast: true, coats: ['#f4f0e6', '#d8e04a', '#f2b23a'], two: '#c9956a', mark: 'split' },
};
export const MARKS = { plain: { name: 'Plain' }, spots: { name: 'Spots' }, stripes: { name: 'Stripes' }, leopard: { name: 'Leopard' }, socks: { name: 'Socks' }, split: { name: 'Two-tone' }, bones: { name: 'Bones' } };
export const TAILS = { own: { name: 'Natural' }, none: { name: 'None' }, dog: { name: 'Dog' }, cat: { name: 'Cat' }, fox: { name: 'Fox' }, puff: { name: 'Bunny' }, lion: { name: 'Lion' }, horse: { name: 'Horse' }, pig: { name: 'Curly' }, duck: { name: 'Duck' }, shark: { name: 'Shark' }, dino: { name: 'Dinosaur' }, dragon: { name: 'Dragon' } };
// shape: [top, arms, legs] picks the body mesh the clothes are painted on. beast: only for characters with fur, scales or feathers.
export const OUTFITS = {
  jersey: { name: 'Jersey', shape: 'shirt,short,knee' }, tank: { name: 'Sleeveless', shape: 'shirt,bare,knee' }, shirtless: { name: 'Shirtless', shape: 'bare,bare,knee' }, trunks: { name: 'Beach trunks', shape: 'bare,bare,shorts' },
  suit: { name: 'Business suit', shape: 'jacket,long,long' }, tux: { name: 'Tuxedo', shape: 'jacket,long,long' }, aloha: { name: 'Aloha shirt', shape: 'jacket,short,shorts' }, denim: { name: 'Overalls', shape: 'shirt,short,long' },
  hero: { name: 'Superhero', shape: 'bare,bare,bare' }, gi: { name: 'Karate gi', shape: 'jacket,long,long' }, space: { name: 'Spacesuit', shape: 'shirt,long,long' }, knight: { name: 'Knight', shape: 'shirt,long,long' }, bones: { name: 'Skeleton suit', shape: 'bare,bare,bare' }, pajamas: { name: 'Pajamas', shape: 'jacket,long,long' },
  fur: { name: 'Just fur', shape: 'bare,bare,bare', beast: true },
};
export const HELMETS = { cap: { name: 'Ballcap' }, visor: { name: 'Star Visor' }, horns: { name: 'Horned' }, halo: { name: 'Halo' }, fin: { name: 'Finned' }, none: { name: 'No hat' }, tophat: { name: 'Top hat' }, cowboy: { name: 'Cowboy hat' }, crown: { name: 'Crown' }, party: { name: 'Party hat' }, wizard: { name: 'Wizard hat' } };
export const BATS = { ash: { name: 'Classic Ash' }, neon: { name: 'Neon Tube' }, obsidian: { name: 'Obsidian' }, plasma: { name: 'Plasma Core' } };
export const SKINS = ['#f6d2b3', '#d9a066', '#a8683c', '#6b3f26', '#8fd3c8', '#9f8be8', '#e8879b', '#b9c4cf'];
export const COLORS = ['#e8432e', '#f28c28', '#f5c518', '#58b84a', '#1fa79b', '#2f6fe0', '#5b3fd1', '#c23a9b', '#f1e9d8', '#8d99a6', '#1d2333'];

// Choosing a character also gives it a natural coat. Going back to a person gives back a person's skin.
export function become(look, body) { const b = BODIES[body]; look.body = body; if (b.beast) Object.assign(look, { skin: b.coats[0], two: b.two, mark: b.mark }); else if (!SKINS.includes(look.skin)) look.skin = SKINS[1]; return look; }
export function surprise(look, rnd = Math.random) {
  const pick = (a) => a[Math.floor(rnd() * a.length)], beasts = Object.keys(BODIES), l = become({ ...look }, pick(beasts)), b = BODIES[l.body];
  if (b.beast) { l.skin = pick(b.coats); if (!['split', 'bones', 'socks'].includes(b.mark)) l.mark = pick(['plain', b.mark, 'spots', 'stripes', 'leopard']); } else l.skin = pick(SKINS);
  l.outfit = pick(Object.keys(OUTFITS).filter((k) => b.beast || !OUTFITS[k].beast)); l.helmet = pick(Object.keys(HELMETS)); l.bat = pick(Object.keys(BATS)); l.primary = pick(COLORS); l.secondary = pick(COLORS.filter((c) => c !== l.primary)); return l;
}

export const DEFAULT_PROFILE = {
  name: 'Rookie',
  look: { build: 'balanced', dance: 'moonwalk', emote: 'bow', body: 'human', outfit: 'jersey', two: '#5a3821', mark: 'plain', tail: 'own', helmet: 'cap', bat: 'ash', skin: SKINS[1], primary: COLORS[0], secondary: COLORS[8], glow: '#58e0ff', number: 23, throws: 'R', bats: 'R' },
  pitcher: { type: 'flamethrower', perk: 'first', slot: 'three', bonus: { velocity: 0, control: 3, movement: 2, stamina: 1 }, pitches: ['four', 'slider', 'curve', 'change', 'sinker'] },
  hitter: { type: 'sharpshooter', perk: 'clutch', stance: 'even', swing: 'level', bonus: { contact: 1, power: 3, speed: 1, eye: 1 } },
};

export function statsFor(types, part, build) {
  const base = types[part.type].stats, out = {}, mod = BUILDS[build]?.[types === PITCHER_TYPES ? 'p' : 'h'] || {};
  for (const k in base) out[k] = Math.max(1, Math.min(STAT_CAP, base[k] + (part.bonus[k] || 0) + (mod[k] || 0)));
  return out;
}

// Never trust a profile: rebuild it from known-good values.
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
function cleanPart(types, perks, part, def, points = BONUS_POINTS) {
  const type = own(types, part?.type) ? part.type : def.type;
  const bonus = {}; let left = points;
  for (const k in types[type].stats) {
    const n = Math.max(0, Math.min(left, STAT_CAP - types[type].stats[k], Math.floor(Number(part?.bonus?.[k]) || 0)));
    bonus[k] = n; left -= n;
  }
  return { type, perk: own(perks, part?.perk) ? part.perk : def.perk, bonus };
}
export const cleanName = (v, d) => String(v ?? '').replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, 14) || d;
function cleanPitcher(p, d, points) {
  const pitcher = cleanPart(PITCHER_TYPES, PITCHER_PERKS, p, d, points);
  pitcher.slot = own(SLOTS, p?.slot) ? p.slot : d.slot;
  return Object.assign(pitcher, cleanMix(p, d.pitches));
}
function cleanHitter(p, d, points) {
  const hitter = cleanPart(HITTER_TYPES, HITTER_PERKS, p, d, points);
  hitter.stance = own(STANCES, p?.stance) ? p.stance : d.stance; hitter.swing = own(SWINGS, p?.swing) ? p.swing : d.swing;
  return hitter;
}
function cleanLook(l, d) {
  return {
    build: own(BUILDS, l.build) ? l.build : d.build, dance: own(CELEBRATIONS, l.dance) ? l.dance : d.dance, emote: own(CELEBRATIONS, l.emote) ? l.emote : d.emote,
    body: own(BODIES, l.body) ? l.body : d.body,
    outfit: !own(OUTFITS, l.outfit) ? d.outfit : OUTFITS[l.outfit].beast && !(own(BODIES, l.body) && BODIES[l.body].beast) ? 'trunks' : l.outfit,
    two: hex(l.two, d.two), mark: own(MARKS, l.mark) ? l.mark : d.mark, tail: own(TAILS, l.tail) ? l.tail : d.tail,
    helmet: own(HELMETS, l.helmet) ? l.helmet : d.helmet,
    bat: own(BATS, l.bat) ? l.bat : d.bat,
    skin: hex(l.skin, d.skin), primary: hex(l.primary, d.primary), secondary: hex(l.secondary, d.secondary), glow: hex(l.glow, d.glow),
    number: Math.max(0, Math.min(99, Math.floor(Number(l.number ?? d.number)) || 0)),
    throws: l.throws === 'L' ? 'L' : 'R', bats: l.bats === 'L' ? 'L' : 'R',
  };
}
// points: how many skill points each part may have. Only career games allow more than the usual six.
export function cleanProfile(p, points) {
  const pt = typeof points === 'number' ? { hitter: points, pitcher: points, mates: points } : points || {};
  const d = DEFAULT_PROFILE, you = { name: cleanName(p?.name, d.name), look: cleanLook(p?.look || {}, d.look), pitcher: cleanPitcher(p?.pitcher, d.pitcher, pt.pitcher), hitter: cleanHitter(p?.hitter, d.hitter, pt.hitter) }; if (points && p?.club) you.club = cleanName(p.club, 'Club');
  const spot = (v, n) => Math.max(0, Math.min(n, Math.floor(Number(v)) || 0)), t = p?.team, crew = (list, n, make) => Array.from({ length: n }, (_, i) => make(Array.isArray(list) ? list[i] : null, i));
  you.team = { bats: crew(t?.bats, LINEUP - 1, (m, i) => cleanMate(m, i, you, 'hitter', pt.mates)), arms: crew(t?.arms, BULLPEN - 1, (m, i) => cleanMate(m, i, you, 'pitcher', pt.mates)), bat: spot(t?.bat, LINEUP - 1), arm: spot(t?.arm, BULLPEN - 1) };
  you.power = cleanPower(p?.power); return you;
}
// The power-ups you chose for your whole team, by archetype key. null: every player uses the one that comes with their type.
export const cleanPower = (w) => ({ hitter: typeof w?.hitter === 'string' && Object.hasOwn(HITTER_TYPES, w.hitter) ? w.hitter : null, pitcher: typeof w?.pitcher === 'string' && Object.hasOwn(PITCHER_TYPES, w.pitcher) ? w.pitcher : null });
export const powerKey = (profile, man, part) => profile.power?.[part] || man[part].type;
export const powerOf = (profile, man, part) => (part === 'hitter' ? HITTER_TYPES : PITCHER_TYPES)[powerKey(profile, man, part)].sig;

// ---- the rest of the team ----
// You are the captain. Eight teammates bat with you and three more pitchers wait in the bullpen. team.bat and team.arm are your own places in the two orders.
export const LINEUP = 9, BULLPEN = 4;
const HOUSE = { hitter: ['Vance', 'Okoro', 'Reyes', 'Lind', 'Sato', 'Boone', 'Adeyemi', 'Cruz'], pitcher: ['Marsh', 'Hale', 'Ito'] };
// A teammate nobody has edited yet looks like the captain's kind and wears the captain's uniform.
function houseMate(id, you, part) {
  const at = (set, n) => { const k = Object.keys(set); return k[n % k.length]; }, bat = part === 'hitter', n = bat ? id : id + 8, L = you.look, coats = L.body === 'human' ? SKINS.slice(0, 4) : [L.skin, ...(BODIES[L.body].coats || SKINS)];
  const look = { ...L, helmet: ['visor', 'horns', 'halo', 'fin'].includes(L.helmet) ? 'cap' : L.helmet, skin: coats[(n + 1) % coats.length], number: [2, 13, 7, 34, 5, 21, 44, 18, 48, 27, 11][n], build: at(BUILDS, n * 2 + 1), dance: at(CELEBRATIONS, n * 5 + 1), emote: at(CELEBRATIONS, n * 7 + 3), throws: n === 9 ? 'L' : 'R', bats: n % 3 === 1 ? 'L' : 'R' };
  const types = bat ? HITTER_TYPES : PITCHER_TYPES, type = at(types, id * 3 + 1), bonus = {}; let left = BONUS_POINTS; for (const k of Object.keys(types[type].stats).sort((a, b) => types[type].stats[b] - types[type].stats[a])) { bonus[k] = Math.min(left, 3, STAT_CAP - types[type].stats[k]); left -= bonus[k]; }
  const skill = { type, perk: at(bat ? HITTER_PERKS : PITCHER_PERKS, id * 2 + 1), bonus };
  return { name: HOUSE[part][id], look, [part]: Object.assign(skill, bat ? { stance: at(STANCES, id), swing: at(SWINGS, id) } : { slot: at(SLOTS, id), pitches: [...Object.values(MIXES)[(id + 1) % Object.keys(MIXES).length].pitches] }) };
}
export { cleanMate as cleanPlayer };
function cleanMate(m, i, you, part, points) {
  const top = HOUSE[part].length - 1, id = Number.isInteger(m?.id) && m.id >= 0 && m.id <= top ? m.id : i, house = houseMate(id, you, part), edited = m?.edited === true, look = cleanLook((edited && m.look) || house.look, house.look), kit = !(edited && m.look?.kit === false);
  if (kit) Object.assign(look, { primary: you.look.primary, secondary: you.look.secondary, outfit: OUTFITS[you.look.outfit].beast && !BODIES[look.body].beast ? 'jersey' : you.look.outfit });
  return { id, edited, name: edited ? cleanName(m.name, house.name) : house.name, look: { ...look, kit }, [part]: (part === 'hitter' ? cleanHitter : cleanPitcher)(m?.[part] || house[part], house[part], points) };
}
// The batting order and the pitching staff, captain included. The first pitcher starts.
const rosters = new WeakMap();
export function roster(p) {
  let r = rosters.get(p); if (r) return r; const { team: t } = p, put = (list, at, me) => { const a = [...list]; a.splice(at, 0, me); return a; }, me = { name: p.name, look: p.look, pitcher: p.pitcher, hitter: p.hitter, captain: true };
  r = { bats: put(t.bats.map((m) => ({ ...m, pitcher: p.pitcher })), t.bat, me), arms: put(t.arms.map((m) => ({ ...m, hitter: p.hitter })), t.arm, me) }; rosters.set(p, r); return r;
}
// Who is on the mound and who is at the plate right now, by seat.
export const facing = (players, s) => players.map((p, i) => (i === s.pitcher ? roster(p).arms[s.arm[i]] : roster(p).bats[s.up[i]]));
