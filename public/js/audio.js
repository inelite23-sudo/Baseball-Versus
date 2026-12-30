// All sound is synthesised, so there is nothing to download.
import { makeMusic } from './music.js';
let ac, master, crowdGain, noiseBuf, on = localStorage.getItem('bv-sound') !== 'off';
export const soundOn = () => on;
export function toggleSound() { on = !on; localStorage.setItem('bv-sound', on ? 'on' : 'off'); unlock(); if (master) master.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.05); return on; }
// ---------- music ----------
let track, musicOn = localStorage.getItem('bv-music') !== 'off', mood = 'menu', shown = '';
export const musicPlaying = () => musicOn;
export function toggleMusic() { musicOn = !musicOn; localStorage.setItem('bv-music', musicOn ? 'on' : 'off'); if (musicOn && !on) toggleSound(); unlock(); beat(); return musicOn; }
export const songName = () => track?.song() || '';
export function nextSong() { unlock(); if (!musicOn) toggleMusic(); else if (!on) toggleSound(); track?.skip(); beat(); }
export function setMood(m) { mood = m; }
function beat() { // keeps the next moment of the track queued up; silent while the page is in the background
  if (!track || ac.state !== 'running') return; const want = musicOn && on && !document.hidden ? mood : '';
  if (want !== shown) { if (want) track.mood(want, 1.4, want === 'party' ? 0.06 : 0.25); else track.quiet(); shown = want; } if (want) track.fill(ac.currentTime + 0.3);
}
setInterval(beat, 60); document.addEventListener('visibilitychange', beat);
export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); master = ac.createGain(); master.gain.value = on ? 0.55 : 0; const c = ac.createDynamicsCompressor(); master.connect(c).connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.5; crowdGain = ac.createGain(); crowdGain.gain.value = 0.018 * size; n.connect(f).connect(crowdGain).connect(master); n.start(); track = makeMusic(ac, master, noiseBuf);
}
function tone(f0, f1, dur, { type = 'sine', vol = 0.3, at = 0, a = 0.004 } = {}) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(freq, dur, { vol = 0.3, at = 0, q = 0.8, to, type = 'bandpass', a = 0.003 } = {}) {
  if (!ac) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
}
// a kitten or a puppy somewhere in the stands
const meow = (at, k) => { tone(620 * k, 980 * k, 0.13, { type: 'triangle', vol: 0.05, at, a: 0.04 }); tone(960 * k, 560 * k, 0.26, { type: 'triangle', vol: 0.05, at: at + 0.12, a: 0.03 }); };
const yip = (at, k) => { for (const d of [0, 0.17]) { tone(720 * k, 300 * k, 0.09, { type: 'sawtooth', vol: 0.05, at: at + d }); hiss(1300 * k, 0.06, { vol: 0.06, at: at + d }); } };
// everyone else's cheer
const woo = (at, k) => { tone(330 * k, 620 * k, 0.16, { type: 'sawtooth', vol: 0.022, at, a: 0.05 }); tone(620 * k, 470 * k, 0.4, { type: 'sawtooth', vol: 0.022, at: at + 0.15, a: 0.03 }); hiss(1500 * k, 0.45, { vol: 0.03, at, a: 0.08 }); };
const whistle = (at, k) => { tone(1700 * k, 2500 * k, 0.14, { vol: 0.03, at, a: 0.02 }); tone(2300 * k, 1500 * k, 0.28, { vol: 0.03, at: at + 0.16, a: 0.02 }); }, clap = (at, k) => { for (let i = 0; i < 5; i++) hiss(1300 * k, 0.05, { vol: 0.07, at: at + i * 0.17, q: 1.4 }); };
const squeak = (at, k) => { for (const d of [0, 0.11, 0.22]) tone(1500 * k, 2100 * k, 0.07, { type: 'triangle', vol: 0.04, at: at + d, a: 0.01 }); }, honk = (at, k) => { for (const d of [0, 0.2]) tone(300 * k, 230 * k, 0.16, { type: 'square', vol: 0.028, at: at + d, a: 0.02 }); }, bleat = (at, k) => { for (let i = 0; i < 4; i++) tone(410 * k, 350 * k, 0.08, { type: 'triangle', vol: 0.07, at: at + i * 0.075, a: 0.015 }); };
const ribbit = (at, k) => { for (let i = 0; i < 3; i++) tone(170 * k, 240 * k, 0.05, { type: 'square', vol: 0.035, at: at + i * 0.055, a: 0.008 }); tone(230 * k, 420 * k, 0.14, { type: 'square', vol: 0.035, at: at + 0.2, a: 0.02 }); }, roar = (at, k) => { tone(210 * k, 75 * k, 0.6, { type: 'sawtooth', vol: 0.07, at, a: 0.08 }); hiss(420 * k, 0.55, { vol: 0.08, at, to: 180, a: 0.08 }); };
const beep = (at, k) => { for (const [d, f] of [[0, 880], [0.09, 1320], [0.18, 1100]]) tone(f * k, f * k, 0.07, { type: 'square', vol: 0.022, at: at + d }); }, warble = (at, k) => { for (let i = 0; i < 5; i++) tone((i % 2 ? 980 : 640) * k, (i % 2 ? 640 : 980) * k, 0.1, { vol: 0.045, at: at + i * 0.09, a: 0.02 }); };
const VOICE = { both: [meow, yip], kittens: [meow], puppies: [yip], people: [woo, woo, clap, whistle], bunnies: [squeak], penguins: [honk], pandas: [bleat], frogs: [ribbit], dinos: [roar], robots: [beep], aliens: [warble], zoo: [meow, yip, woo, clap, squeak, honk, ribbit, roar, beep, warble] }, LOUD = { full: 1.25, normal: 1, half: 0.6, few: 0.25, empty: 0 };
let voices = VOICE.both, size = 1;
export function setCrowd(kind, fill) { voices = VOICE[kind] || VOICE.both; size = LOUD[fill] ?? 1; if (ac) crowdGain.gain.setTargetAtTime(0.018 * size, ac.currentTime, 0.3); }
export function crowd(level) { if (!ac) return; const t = ac.currentTime; for (let i = 0; i < Math.ceil(level * 11 * size); i++) voices[Math.floor(Math.random() * voices.length)](0.1 + Math.random() * (0.6 + level * 2), 0.8 + Math.random() * 0.5); crowdGain.gain.cancelScheduledValues(t); crowdGain.gain.setTargetAtTime((0.018 + level * 0.2) * size, t, 0.12); crowdGain.gain.setTargetAtTime(0.018 * size, t + 0.8 + level * 2, 0.9); }
export const sfx = {
  click: () => tone(620, 880, 0.06, { type: 'triangle', vol: 0.12 }), pick: () => tone(440, 520, 0.05, { type: 'square', vol: 0.05 }),
  whoosh: (mph = 90) => hiss(500 + mph * 8, 0.35, { vol: 0.12, to: 2600, a: 0.12 }), swing: () => hiss(900, 0.17, { vol: 0.24, to: 300, a: 0.05 }),
  mitt: () => { hiss(900, 0.07, { vol: 0.75, type: 'lowpass' }); tone(170, 70, 0.11, { vol: 0.5 }); },
  crack: (q = 1) => { hiss(2800, 0.05, { vol: 0.8 * q + 0.2, q: 0.6 }); tone(980, 330, 0.07, { type: 'triangle', vol: 0.6 }); tone(210, 90, 0.16, { vol: 0.45 * q }); },
  strike: () => { tone(300, 220, 0.12, { type: 'sawtooth', vol: 0.12 }); }, ball: () => tone(500, 430, 0.1, { vol: 0.12 }),
  out: () => [330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.2, { type: 'triangle', vol: 0.2, at: i * 0.1 })),
  hit: () => [392, 494, 587].forEach((f, i) => tone(f, f, 0.18, { type: 'triangle', vol: 0.2, at: i * 0.08 })),
  hr: () => { [392, 494, 587, 784, 988, 1175].forEach((f, i) => tone(f, f, 0.42, { type: 'square', vol: 0.09, at: i * 0.11 })); for (let i = 0; i < 6; i++) hiss(300, 0.6, { vol: 0.4, at: 1 + i * 0.35, type: 'lowpass', to: 80 }); },
  bell: () => [0, 0.22].forEach((at) => { tone(1180, 1170, 0.9, { vol: 0.2, at }); tone(2950, 2930, 0.6, { vol: 0.08, at }); }),
  punch: (big) => { hiss(big ? 700 : 1100, big ? 0.12 : 0.07, { vol: big ? 0.9 : 0.55, type: 'lowpass', to: 150 }); tone(big ? 150 : 230, 55, big ? 0.22 : 0.1, { vol: big ? 0.7 : 0.4 }); },
  dance: () => { if (musicOn) return; /* the music takes over */ const n = [262, 330, 392, 330, 294, 349, 440, 349]; for (let i = 0; i < 32; i++) { tone(n[i % 8] * (i % 16 > 7 ? 1.12 : 1), n[i % 8], 0.13, { type: 'square', vol: 0.05, at: i * 0.15 }); if (i % 2 === 0) tone(110, 45, 0.12, { vol: 0.35, at: i * 0.15 }); else hiss(5200, 0.05, { vol: 0.12, at: i * 0.15 }); } },
  ace: (n = 1) => [660, 880, 1100].forEach((f, i) => tone(f * (1 + Math.min(5, n) * 0.06), f * (1 + Math.min(5, n) * 0.06), 0.16, { type: 'triangle', vol: 0.16, at: i * 0.06 })),
  perfect: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.4, { type: 'square', vol: 0.07, at: i * 0.05 })); hiss(3200, 0.12, { vol: 0.5 }); tone(130, 50, 0.3, { vol: 0.6 }); },
  thunder: () => { hiss(900, 0.25, { vol: 0.35, type: 'lowpass', at: 0.25 }); hiss(260, 2.6, { vol: 0.75, type: 'lowpass', to: 50, at: 0.35, a: 0.08 }); hiss(120, 1.8, { vol: 0.5, type: 'lowpass', to: 40, at: 1.3, a: 0.2 }); },
  lock: (good) => tone(good ? 880 : 300, good ? 1320 : 240, 0.09, { type: 'triangle', vol: 0.18 }),
  arm: () => { tone(200, 1400, 0.5, { type: 'sawtooth', vol: 0.12, a: 0.2 }); tone(800, 1600, 0.4, { vol: 0.12, at: 0.25 }); },
  start: () => [262, 330, 392, 523, 392, 523].forEach((f, i) => tone(f, f, 0.22, { type: 'square', vol: 0.07, at: i * 0.15 })),
};
