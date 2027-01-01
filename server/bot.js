// A computer opponent that plays through the same messages a person's browser would send.
import { PITCHES, HITTER_TYPES, PITCHER_TYPES, SKINS, COLORS, BUILDS, SLOTS, CELEBRATIONS, STANCES, SWINGS, statsFor, surprise, DEFAULT_PROFILE, LINEUP, BULLPEN } from '../shared/data.js';
import { HITTER_PERKS, PITCHER_PERKS } from '../shared/traits.js';
import { isStrike, gauss, SWING_LEAD, WINDUP, stealer, PICKOFFS } from '../shared/physics.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SKILL = { // the computer gets the same forgiving swing as you, so on Rookie its own aim is far worse
  rookie: { time: 0.16, aim: 0.27, chase: 0.5, miss: 0.16, fists: 0.9 }, minor: { time: 0.112, aim: 0.208, chase: 0.4, miss: 0.12, fists: 0.75 }, pro: { time: 0.072, aim: 0.155, chase: 0.3, miss: 0.08, fists: 0.6 }, major: { time: 0.061, aim: 0.134, chase: 0.24, miss: 0.07, fists: 0.5 }, legend: { time: 0.052, aim: 0.115, chase: 0.18, miss: 0.06, fists: 0.42 },
 };

function person() {
  const pt = pick(Object.keys(PITCHER_TYPES)), ht = pick(Object.keys(HITTER_TYPES));
  return {
    look: { ...surprise(DEFAULT_PROFILE.look), build: pick(Object.keys(BUILDS)), dance: pick(Object.keys(CELEBRATIONS)), emote: pick(Object.keys(CELEBRATIONS)), primary: pick(COLORS.slice(3, 8)), secondary: pick(COLORS.slice(8)), glow: pick(['#ffd23d', '#7dffb0', '#ff7bc8']), number: Math.floor(Math.random() * 99), throws: pick(['R', 'R', 'L']), bats: pick(['R', 'R', 'L']) },
    pitcher: { type: pt, perk: pick(Object.keys(PITCHER_PERKS)), slot: pick(['three', 'three', 'over', 'side', 'under']), bonus: { control: 3, velocity: 2, movement: 1 }, pitches: ['four', ...Object.keys(PITCHES).filter((k) => k !== 'four').sort(() => Math.random() - 0.5).slice(0, 3 + Math.floor(Math.random() * 3))] },
    hitter: { type: ht, perk: pick(Object.keys(HITTER_PERKS)), stance: pick(Object.keys(STANCES)), swing: pick(Object.keys(SWINGS)), bonus: { contact: 3, power: 2, speed: 1 } },
  };
}

const NAMES = ['Pluto', 'Io', 'Titan', 'Juno', 'Cass', 'Halley', 'Mira', 'Atlas', 'Zed', 'Lyra', 'Quark', 'Blip', 'Astro', 'Nim', 'Echo', 'Sol'];
export function botProfile() { // a captain, eight more batters and three more pitchers, about half of them the captain's kind
  const cap = { name: pick(['ORBIT-9', 'Big Dipper', 'Vega', 'Null', 'Comet Kid', 'Rigel', 'Dusty Nova']), ...person() }, names = [...NAMES].sort(() => Math.random() - 0.5);
  const mate = (id, name) => { const p = person(); if (Math.random() < 0.5) p.look = { ...p.look, ...(({ body, skin, two, mark, tail }) => ({ body, skin, two, mark, tail }))(cap.look) }; return { ...p, id, name, edited: true }; };
  return { ...cap, team: { bats: Array.from({ length: LINEUP - 1 }, (_, i) => mate(i, names[i])), arms: Array.from({ length: BULLPEN - 1 }, (_, i) => mate(i, names[i + 8])), bat: 2, arm: 0 } };
}

export function makeBot(room, speed = 1, profile = botProfile()) {
  const later = (s, f) => setTimeout(f, (s * 1000) / speed);
  let me = 1, prof = profile, dead = false;
  let foe = null, fighting = false;
  const act = (m) => !dead && room.handle(conn, m);
  const box = () => { // throws something every so often; faster on harder difficulties
    if (!fighting || dead) return; const r = Math.random();
    act({ type: 'punch', act: foe === 'block' ? 'hook' : r < 0.55 ? 'jab' : r < 0.8 ? 'hook' : 'block' }); later(SKILL[room.settings.tempo].fists * (0.6 + Math.random() * 0.9), box);
  };
  const conn = {
    isBot: true, rtt: 0, closeBot() { dead = true; },
    send(m) {
      if (dead) return;
      if (m.type === 'lobby') { me = m.you; if (!m.players[me].ready) later(0.05, () => act({ type: 'ready', ready: true })); }
      if (m.type === 'start') { me = m.you; fighting = false; }
      if (m.type === 'charge' && m.seat === me) later(1.2, () => act({ type: 'charge', go: Math.random() < (room.men()[me].hitter.type === 'enforcer' ? 0.85 : 0.5) }));
      if (m.type === 'fought' || m.type === 'over') fighting = false;
      if (m.type === 'fight') {
        if (m.act === 'bell') { fighting = true; foe = null; box(); }
        else if (m.seat !== me) { foe = m.act; if (m.act === 'jab' && Math.random() < 0.3 / SKILL[room.settings.tempo].fists * 0.5) later(0.02, () => act({ type: 'punch', act: 'block' })); }
      }
      if (m.type === 'result' && m.k && room.g.pitcher === me && Math.random() < 0.6) later(1.3, () => act({ type: 'emote' })); // rubs it in
      if (m.type === 'await' || m.type === 'sub') {
        const s = m.state, pitching = s.pitcher === me;
        const next = pitching && s.stamina[me] < 34 ? s.fresh[me].findIndex((v, k) => k !== s.arm[me] && !s.used[me][k]) : -1; if (next >= 0) return later(1.2, () => act({ type: 'sub', arm: next })); // a tired arm comes out
        if (s.energy[me] >= 100 && Math.random() < 0.5) later(0.4, () => act({ type: 'arm' }));
        const from = stealer(s.bases);
        if (from && pitching && s.throws < PICKOFFS && Math.random() < 0.13) return later(1 + Math.random(), () => act({ type: 'pickoff' }));
        if (from && !pitching && Math.random() < (room.legs(me)[from - 1] - 2.5) * 0.035) later(0.3 + Math.random() * 0.8, () => act({ type: 'steal', on: true }));
        if (pitching) later(1.4 + Math.random() * 1.6, () => {
          const men = room.men(), arm = men[me].pitcher;
          const ahead = s.strikes === 2, behind = s.balls >= 2;
          const easy = ['rookie', 'minor'].includes(room.settings.tempo), wide = easy ? 0.2 : behind ? 0.2 : ahead ? 0.36 : 0.29;
          const wildOne = Math.random() < (arm.type === 'intimidator' ? 0.05 : 0.02), side = men[1 - me].look.bats === 'L' ? 1 : -1; // sometimes one gets away
          if (wildOne) return act({ type: 'pitch', pitch: 'four', x: side * 0.92, y: 1.05, charge: 0.85 });
          act({ type: 'pitch', acc: gauss(Math.random) * SKILL[room.settings.tempo].miss * 1.5, pitch: easy && Math.random() < 0.5 ? 'four' : pick(arm.pitches), x: (Math.random() * 2 - 1) * wide, y: 0.85 + (Math.random() * 2 - 1) * (wide + 0.1), charge: 0.85 + gauss(Math.random) * SKILL[room.settings.tempo].miss * 0.6 });
        });
      }
      if (m.type === 'pitch' && room.g.pitcher !== me) {
        const k = SKILL[room.settings.tempo], p = m.pitch, who = room.men()[me], st = statsFor(HITTER_TYPES, who.hitter, who.look.build);
        const off = PITCHES[p.type].mph < 84 ? -0.018 : 0.008; // fooled a little by off-speed
        const want = Math.abs(p.target[0]) < 0.7 && Math.random() < (isStrike(p.target) ? 0.8 : k.chase + (room.g.strikes === 2 ? 0.12 : 0) - st.eye * 0.012);
        const fog = p.ghost ? 1.5 : p.worm ? 1.4 : 1;
        if (!want) return later(WINDUP + p.T + 0.15, () => act({ type: 'take', id: m.id }));
        const t = p.T - SWING_LEAD + off + gauss(Math.random) * k.time * fog;
        later(WINDUP + t, () => act({ type: 'swing', id: m.id, t, x: p.target[0] + gauss(Math.random) * k.aim * fog, y: p.target[1] + gauss(Math.random) * k.aim * 0.9 * fog, power: room.g.balls > room.g.strikes && Math.random() < 0.5 }));
      }
    },
  };
  return { conn, profile: prof };
}
