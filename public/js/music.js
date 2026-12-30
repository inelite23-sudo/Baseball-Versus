// An original house track, played live from code: four on the floor at 122 bpm in A minor, so it sits under the game's other sounds.
export const BPM = 122, STEP = 60 / BPM / 4; // one sixteenth
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// four chords a loop, one bar each: [bass note, chord notes]. A new loop comes round every eight bars.
const LOOPS = [
  [[33, [57, 60, 64, 67]], [38, [57, 60, 62, 65]], [40, [55, 59, 62, 64]], [33, [57, 60, 64, 71]]],
  [[29, [57, 60, 64, 67]], [31, [55, 59, 62, 64]], [40, [55, 59, 62, 67]], [33, [55, 57, 60, 64]]],
  [[38, [57, 60, 65, 69]], [31, [55, 59, 65, 67]], [36, [55, 59, 64, 67]], [33, [57, 60, 64, 67]]],
  [[29, [57, 60, 65, 67]], [33, [57, 60, 64, 69]], [38, [57, 60, 62, 69]], [40, [56, 59, 62, 64]]],
];
const STABS = [[0, 3, 6, 10, 13], [2, 5, 8, 11, 14], [0, 3, 8, 11, 14], [2, 6, 7, 10, 14]], BASS = [[2, 0], [3, 0], [6, 0], [7, 12], [10, 0], [11, 0], [14, 7]];
const RIFFS = [[[0, 76], [3, 74], [6, 72], [10, 69], [14, 72]], [[2, 69], [4, 72], [7, 76], [10, 79], [12, 76]], [[0, 81], [3, 79], [6, 76], [8, 74], [11, 76]], [[2, 76], [5, 74], [8, 72], [11, 74], [14, 69]]];
// what plays in each mood. cut: how open the filter is. gain: overall level.
export const MOODS = {
  menu: { kick: 0.8, clap: 0.5, hat: 0.6, bass: 0.8, stab: 1, lead: 0.55, pad: 1, cut: 5200, gain: 0.85 },
  play: { kick: 0.8, clap: 0.6, hat: 0.7, bass: 0.9, stab: 0.75, lead: 0, pad: 0.6, cut: 3400, gain: 0.62 },
  tense: { kick: 0.75, clap: 0, hat: 0.9, bass: 1, stab: 0.35, lead: 0, pad: 1.1, cut: 900, gain: 0.62 }, // two strikes, full count, bases loaded
  flight: { kick: 0.6, clap: 0, hat: 0.35, bass: 0.7, stab: 0, lead: 0, pad: 0.5, cut: 700, gain: 0.4 }, // the pitch is on its way: leave room to listen
  fight: { kick: 1.1, clap: 0.9, hat: 1, bass: 1.2, stab: 0.5, lead: 0.4, pad: 0, cut: 7000, gain: 0.85 },
  party: { kick: 1.1, clap: 1, hat: 1, bass: 1.1, stab: 1.1, lead: 1, pad: 0.8, cut: 14000, gain: 1.15 }, // home runs and the final score
};
// ac: any audio context. out: where to send the sound. noise: a buffer of white noise.
export function makeMusic(ac, out, noise) {
  const bus = ac.createGain(), cut = ac.createBiquadFilter(), pump = ac.createGain(), drums = ac.createGain(), echo = ac.createDelay(1), back = ac.createGain(), wet = ac.createGain();
  bus.gain.value = 0; cut.type = 'lowpass'; cut.frequency.value = 3400; cut.Q.value = 0.9; echo.delayTime.value = STEP * 3; back.gain.value = 0.38; wet.gain.value = 0.32;
  pump.connect(cut).connect(bus); drums.connect(bus); echo.connect(back).connect(echo); echo.connect(wet).connect(pump); bus.connect(out);
  let mood = MOODS.menu, step = 0, next = 0;
  const env = (g, t, v, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const osc = (type, f, t, d, to, detune = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(to); o.start(t); o.stop(t + d); return o; };
  const hiss = (t, d, v, type, f, a = 0.002) => { const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; q.type = type; q.frequency.value = f; env(g, t, v, a, d); s.connect(q).connect(g).connect(drums); s.start(t, Math.random() * 2, d + 0.1); };
  function play(n, t) { // n: sixteenths since the start
    const s = n % 16, bar = Math.floor(n / 16), m = mood, [root, notes] = LOOPS[Math.floor(bar / 8) % 4][bar % 4], fill = bar % 8 === 7 && s >= 12, breath = bar % 32 === 31; // the last bar of each long loop drops the kick
    if (m.kick && s % 4 === 0 && !breath) { const g = ac.createGain(); hiss(t, 0.012, 0.16 * m.kick, 'bandpass', 3200); env(g, t, 0.46 * m.kick, 0.002, 0.26); osc('sine', 150, t, 0.36, g).frequency.exponentialRampToValueAtTime(44, t + 0.09); g.connect(drums); pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.3, t); pump.gain.linearRampToValueAtTime(1, t + STEP * 3.2); }
    if (m.clap && (s === 4 || s === 12)) for (const d of [0, 0.011, 0.024]) hiss(t + d, d ? 0.13 : 0.03, 0.62 * m.clap, 'bandpass', 1700);
    if (m.hat) { if (s % 4 === 2) hiss(t, 0.16, 0.36 * m.hat, 'highpass', 7600); else hiss(t, 0.035, (s % 2 ? 0.15 : 0.22) * m.hat, 'highpass', 9200); if (fill && m.clap) hiss(t, 0.06, 0.4 * m.clap, 'bandpass', 2300); }
    if (m.bass) for (const [at, up] of BASS) if (at === s) { const g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(620, t); f.frequency.exponentialRampToValueAtTime(140, t + 0.17); env(g, t, 0.17 * m.bass, 0.005, 0.2); osc('sawtooth', hz(root + 12 + up), t, 0.26, f); osc('sine', hz(root + up + (root < 31 ? 12 : 0)), t, 0.26, g); f.connect(g).connect(pump); }
    if (m.stab && STABS[Math.floor(bar / 4) % 4].includes(s)) { const g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(480, t + 0.2); env(g, t, 0.2 * m.stab, 0.004, 0.24); for (const k of notes) { osc('sawtooth', hz(k), t, 0.3, f, -7); osc('square', hz(k), t, 0.3, f, 7); } f.connect(g); g.connect(pump); g.connect(echo); }
    if (m.lead && bar % 4 !== 3) for (const [at, k] of RIFFS[Math.floor(bar / 8) % 4]) if (at === s) { const g = ac.createGain(); env(g, t, 0.2 * m.lead, 0.004, 0.26); osc('triangle', hz(k), t, 0.32, g); osc('sine', hz(k + 12), t, 0.32, g, 4); g.connect(pump); g.connect(echo); }
    if (m.pad && s === 0) { const g = ac.createGain(), L = STEP * 16; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045 * m.pad, t + 0.5); g.gain.setValueAtTime(0.045 * m.pad, t + L - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + L + 0.3); for (const k of notes) for (const d of [-9, 8]) osc('sawtooth', hz(k), t, L + 0.35, g, d); g.connect(pump); }
  }
  return {
    // fills in every note due before `until`. If the page stalled, carry on from now instead of rushing to catch up.
    fill(until) { if (next < ac.currentTime) next = ac.currentTime + 0.06; while (next < until) { play(step, next + (step % 2 ? STEP * 0.14 : 0)); step++; next += STEP; } },
    mood(name, level = 1, slow = 0.25) { const m = MOODS[name] || MOODS.play, t = ac.currentTime; mood = m; bus.gain.setTargetAtTime(m.gain * level, t, slow); cut.frequency.setTargetAtTime(m.cut, t, slow); },
    quiet(slow = 0.08) { bus.gain.setTargetAtTime(0, ac.currentTime, slow); },
  };
}
