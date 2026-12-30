// A computer opponent that plays through the same messages a person's browser would send.
import { PITCHES, HITTER_TYPES, PITCHER_TYPES, SKINS, COLORS, MAPS, statsFor } from '../shared/data.js';
import { isStrike, gauss, SWING_LEAD, WINDUP } from '../shared/physics.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SKILL = { // the computer gets the same forgiving swing as you, so on Rookie its own aim is far worse
  rookie: { time: 0.16, aim: 0.27, chase: 0.5, miss: 0.16 }, pro: { time: 0.072, aim: 0.155, chase: 0.3, miss: 0.08 }, legend: { time: 0.034, aim: 0.085, chase: 0.18, miss: 0.06 },
 };

export function botProfile() {
  const pt = pick(Object.keys(PITCHER_TYPES)), ht = pick(Object.keys(HITTER_TYPES));
  return {
    name: pick(['ORBIT-9', 'Big Dipper', 'Vega', 'Null', 'Comet Kid', 'Rigel', 'Dusty Nova']),
    look: { body: pick(['android', 'void', 'crystal', 'human']), helmet: pick(['cap', 'visor', 'horns', 'halo', 'fin']), bat: pick(['ash', 'neon', 'obsidian', 'plasma']), skin: pick(SKINS), primary: pick(COLORS.slice(3, 8)), secondary: pick(COLORS.slice(8)), glow: pick(['#ffd23d', '#7dffb0', '#ff7bc8']), number: Math.floor(Math.random() * 99), throws: pick(['R', 'R', 'L']), bats: pick(['R', 'R', 'L']) },
    pitcher: { type: pt, bonus: { control: 3, velocity: 2, movement: 1 }, pitches: ['four', ...Object.keys(PITCHES).filter((k) => k !== 'four').sort(() => Math.random() - 0.5).slice(0, 4)] },
    hitter: { type: ht, bonus: { contact: 3, power: 2, speed: 1 } },
  };
}

export function makeBot(room, speed = 1) {
  const later = (s, f) => setTimeout(f, (s * 1000) / speed);
  let me = 1, prof = botProfile(), dead = false;
  const act = (m) => !dead && room.handle(conn, m);
  const conn = {
    isBot: true, rtt: 0, closeBot() { dead = true; },
    send(m) {
      if (dead) return;
      if (m.type === 'lobby') { me = m.you; if (!m.players[me].ready) later(0.05, () => act({ type: 'ready', ready: true })); }
      if (m.type === 'start') me = m.you;
      if (m.type === 'await') {
        const s = m.state, pitching = s.pitcher === me;
        if (s.energy[me] >= 100 && Math.random() < 0.5) later(0.4, () => act({ type: 'arm' }));
        if (pitching) later(1.4 + Math.random() * 1.6, () => {
          const ahead = s.strikes === 2, behind = s.balls >= 2;
          const easy = room.settings.tempo === 'rookie', wide = easy ? 0.2 : behind ? 0.2 : ahead ? 0.36 : 0.29;
          act({ type: 'pitch', pitch: easy && Math.random() < 0.5 ? 'four' : pick(prof.pitcher.pitches), x: (Math.random() * 2 - 1) * wide, y: 0.85 + (Math.random() * 2 - 1) * (wide + 0.1), charge: 0.85 + gauss(Math.random) * SKILL[room.settings.tempo].miss * 0.6 });
        });
      }
      if (m.type === 'pitch' && room.g.pitcher !== me) {
        const k = SKILL[room.settings.tempo], p = m.pitch, st = statsFor(HITTER_TYPES, prof.hitter);
        const off = PITCHES[p.type].mph < 84 ? -0.018 : 0.008; // fooled a little by off-speed
        const want = Math.random() < (isStrike(p.target) ? 0.8 : k.chase + (room.g.strikes === 2 ? 0.12 : 0) - st.eye * 0.012);
        const fog = p.ghost ? 1.5 : p.worm ? 1.4 : 1;
        if (!want) return later(WINDUP + p.T + 0.15, () => act({ type: 'take', id: m.id }));
        const t = p.T - SWING_LEAD + off + gauss(Math.random) * k.time * fog;
        later(WINDUP + t, () => act({ type: 'swing', id: m.id, t, x: p.target[0] + gauss(Math.random) * k.aim * fog, y: p.target[1] + gauss(Math.random) * k.aim * 0.9 * fog, power: room.g.balls > room.g.strikes && Math.random() < 0.5 }));
      }
    },
  };
  return { conn, profile: prof };
}
