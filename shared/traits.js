// Situational strengths. A trait looks at the moment (ctx) and changes the numbers for one pitch.
// ctx: inside (metres toward the hitter, negative = away), y, mph, type, balls, strikes, outs, on (runners), risp,
//      late (last inning or later), behind (hitter's team trails), thrown (pitches by this pitcher), sameHand, mad (hit by a pitch this game)
// loc: depends on where the pitch ends up, so it is only revealed after the pitch.
// fx for hitters: window (timing), reach (ring size), ev (exit speed), speed (steps faster).
// fx for pitchers: mph, spread (miss), brk, loft (degrees off the bat), window / reach (what the hitter gets), cost (arm).
export const HITTER_TRAITS = {
  launch: { name: 'Uppercut', blurb: 'Low pitches fly. 10% harder contact at the knees.', loc: true, when: (c) => c.y < 0.75, fx: { ev: 1.1 } },
  spoiler: { name: 'Spoiler', blurb: 'With two strikes, your ring grows 18% and your timing gets easier.', when: (c) => c.strikes === 2, fx: { reach: 1.18, window: 1.15 } },
  spark: { name: 'Table Setter', blurb: 'Nobody on base? You run two steps faster and make easier contact.', when: (c) => c.on === 0, fx: { speed: 2, reach: 1.15, window: 1.1 } },
  patient: { name: 'Spin Reader', blurb: 'Anything under 85 mph is easier to time and leaves harder.', loc: true, when: (c) => c.mph < 85, fx: { window: 1.18, ev: 1.06 } },
  inside: { name: 'Turn and Burn', blurb: 'Crushes inside pitches: easier to reach, 14% harder. Weaker against pitches away.', loc: true, when: (c) => c.inside > 0.06, fx: { ev: 1.14, reach: 1.15, window: 1.1 }, bad: { when: (c) => c.inside < -0.12, fx: { reach: 0.88, ev: 0.94 } } },
  away: { name: 'Opposite Field', blurb: 'Reaches pitches away with ease and drives them 12% harder. Can be jammed inside.', loc: true, when: (c) => c.inside < -0.06, fx: { ev: 1.12, reach: 1.22, window: 1.1 }, bad: { when: (c) => c.inside > 0.12, fx: { window: 0.88, ev: 0.94 } } },
  rally: { name: 'Rally Engine', blurb: 'Every runner on base adds 4.5% power and a bigger ring.', when: (c) => c.on > 0, fx: (c) => ({ ev: 1 + 0.045 * c.on, reach: 1 + 0.03 * c.on }) },
  badball: { name: 'Bad Ball Hunter', blurb: 'Pitches outside the zone are fair game: 30% more reach on them.', loc: true, when: (c) => Math.abs(c.inside) > 0.33 || c.y < 0.47 || c.y > 1.23, fx: { reach: 1.3, ev: 1.08 } },
};
export const HITTER_PERKS = {
  heat: { name: 'Heat Seeker', blurb: '12% easier timing on pitches at 93 mph or more.', loc: true, when: (c) => c.mph >= 93, fx: { window: 1.12, ev: 1.04 } },
  high: { name: 'High Cheese', blurb: 'Drives pitches up in the zone 8% harder.', loc: true, when: (c) => c.y > 0.95, fx: { ev: 1.08 } },
  ambush: { name: 'Ambusher', blurb: 'First pitch of the at-bat: bigger ring and 6% more power.', when: (c) => c.balls + c.strikes === 0, fx: { reach: 1.1, ev: 1.06 } },
  clutch: { name: 'Clutch', blurb: 'Runner on second or third: 8% more power and easier timing.', when: (c) => c.risp, fx: { ev: 1.08, window: 1.08 } },
  comeback: { name: 'Comeback Kid', blurb: 'When your team is behind, everything gets a little easier.', when: (c) => c.behind, fx: { ev: 1.05, reach: 1.06, window: 1.05 } },
  ahead: { name: 'Ahead in the Count', blurb: 'With more balls than strikes, you swing 7% harder.', when: (c) => c.balls > c.strikes, fx: { ev: 1.07 } },
  grudge: { name: 'Grudge', blurb: 'After a pitch hits you, 12% more power for the rest of the match.', when: (c) => c.mad, fx: { ev: 1.12 } },
  wheels: { name: 'Wheels', blurb: 'Always one and a half steps faster to first.', when: () => true, fx: { speed: 1.5 } },
};
export const PITCHER_TRAITS = {
  gas: { name: 'Reach Back', blurb: 'With two strikes, every pitch gains 3 mph.', when: (c) => c.strikes === 2, fx: { mph: 3 } },
  corners: { name: 'Paints Corners', blurb: 'Aim at an edge of the zone and you miss by 40% less.', when: (c) => Math.abs(c.aimX) > 0.2 || c.aimY < 0.62 || c.aimY > 1.08, fx: { spread: 0.6 } },
  mixer: { name: 'Change of Pace', blurb: 'Follow a pitch with a different one and the hitter’s timing gets 10% harder.', when: (c) => c.last && c.last !== c.type, fx: { window: 0.9 } },
  orbit: { name: 'Orbit Ball', blurb: 'Ahead in the count, your pitches break 25% more.', when: (c) => c.strikes > c.balls, fx: { brk: 1.25 } },
  escape: { name: 'Escape Artist', blurb: 'Runner on second or third: 2 mph faster and sharper aim.', when: (c) => c.risp, fx: { mph: 2, spread: 0.7 } },
  grinder: { name: 'Settles In', blurb: 'After 20 pitches, your aim and break both improve. Your arm tires slowly.', when: (c) => c.thrown >= 20, fx: { spread: 0.75, brk: 1.12 }, always: { cost: 0.75 } },
  brushback: { name: 'Brushback', blurb: 'Aim inside and the hitter flinches: 14% tighter timing.', when: (c) => c.aimIn > 0.14, fx: { window: 0.86 } },
  worms: { name: 'Worm Burner', blurb: 'Pitches at the knees get beaten into the ground.', when: (c) => c.aimY < 0.72, fx: { loft: -8 } },
};
export const PITCHER_PERKS = {
  first: { name: 'First-Pitch Strike', blurb: 'The first pitch of an at-bat misses by 45% less.', when: (c) => c.balls + c.strikes === 0, fx: { spread: 0.55 } },
  platoon: { name: 'Matchup Ace', blurb: 'Facing a hitter on your own side (right vs right), 10% tighter timing.', when: (c) => c.sameHand, fx: { window: 0.9 } },
  putaway: { name: 'Put-Away Pitch', blurb: 'With two strikes, 20% more break.', when: (c) => c.strikes === 2, fx: { brk: 1.2 } },
  iron: { name: 'Iron Arm', blurb: 'Every pitch costs 30% less arm.', when: () => true, fx: { cost: 0.7 } },
  closer: { name: 'Last Call', blurb: 'In the final inning, 2 mph faster with better aim.', when: (c) => c.late, fx: { mph: 2, spread: 0.8 } },
  crowded: { name: 'Bases Loaded Nerves', blurb: 'Each runner on base sharpens your aim by 12%.', when: (c) => c.on > 0, fx: (c) => ({ spread: 1 - 0.12 * c.on }) },
  sinkerball: { name: 'Heavy Ball', blurb: 'Sinkers, splitters and changeups stay on the ground.', when: (c) => ['sinker', 'splitter', 'change'].includes(c.type), fx: { loft: -8 } },
  rescue: { name: 'Full Count Calm', blurb: 'With three balls, you miss by half as much.', when: (c) => c.balls === 3, fx: { spread: 0.5 } },
};

// A hitter sees the ball a little worse from a pitcher who throws from his own side.
export const SAME_HAND = { window: 0.94, reach: 0.97, ev: 0.97 };
const SIG_FX = { crusher: { reach: 1.07, ev: 1.04 }, captain: { ev: 1.06, window: 1.06 } }; // power-ups that work like a trait for one pitch

const ADD = new Set(['mph', 'speed', 'loft']);
function fold(list, ctx, sure) { // sure: only count what is certain before the pitch
  const m = { window: 1, reach: 1, ev: 1, spread: 1, brk: 1, cost: 1, mph: 0, speed: 0, loft: 0, on: [], off: [] };
  const add = (fx) => { for (const k in fx) ADD.has(k) ? (m[k] += fx[k]) : (m[k] *= fx[k]); };
  for (const t of list) {
    if (!t) continue; if (t.always) add(t.always); if (sure && t.loc) continue;
    if (t.when(ctx)) { add(typeof t.fx === 'function' ? t.fx(ctx) : t.fx); m.on.push(t.name); } else if (t.bad?.when(ctx)) { add(t.bad.fx); m.off.push(t.name); }
  }
  return m;
}
export const hitterMods = (type, perk, ctx, { sure = false, sig } = {}) => { const m = fold([HITTER_TRAITS[type.trait], HITTER_PERKS[perk]], ctx, sure); for (const fx of [ctx.sameHand && SAME_HAND, SIG_FX[sig]]) for (const k in fx || {}) m[k] *= fx[k]; return m; };
export const pitcherMods = (type, perk, ctx) => fold([PITCHER_TRAITS[type.trait], PITCHER_PERKS[perk]], ctx, false);

// The part of ctx both players can see before the pitch.
export function situation(state, seats, innings) {
  const P = seats[state.pitcher], B = seats[1 - state.pitcher], on = state.bases.filter(Boolean).length;
  return { balls: state.balls, strikes: state.strikes, outs: state.outs, on, risp: !!(state.bases[1] || state.bases[2]), late: state.inning >= innings, behind: state.score[1 - state.pitcher] < state.score[state.pitcher], thrown: state.stats[state.pitcher].pitches, sameHand: P.look.throws === B.look.bats, mad: !!state.mad[1 - state.pitcher], last: state.last };
}
