// Six original EDM songs, played live from code. Each lasts about a minute (groove, build, drop, bigger drop), then another one takes over.
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// chords: one per bar, [bass note, chord notes]. lead: four bars of [sixteenth, note]. hits: where the big chords land in the drop.
export const SONGS = [
  { name: 'First Pitch', bpm: 128, kick: 'four', bass: 'pump', hits: [0, 3, 6, 8, 11, 14], voice: 'saw',
    chords: [[33, [57, 60, 64, 69]], [29, [57, 60, 65, 69]], [36, [55, 60, 64, 67]], [31, [55, 59, 62, 67]]],
    lead: [[[0, 76], [3, 76], [6, 74], [8, 72], [11, 74], [14, 76]], [[0, 77], [3, 76], [6, 72], [8, 69], [14, 72]], [[0, 79], [3, 79], [6, 76], [8, 72], [11, 74], [14, 76]], [[0, 74], [3, 71], [6, 74], [8, 79], [12, 74]]] },
  { name: 'Moonshot', bpm: 138, kick: 'four', bass: 'roll', hits: [2, 6, 10, 14], voice: 'saw', arp: 1, // trance
    chords: [[28, [55, 59, 64, 67]], [36, [55, 60, 64, 67]], [31, [55, 59, 62, 67]], [38, [54, 57, 62, 66]]],
    lead: [[[0, 71], [6, 76], [12, 79]], [[0, 79], [6, 76], [12, 74]], [[0, 74], [6, 79], [12, 83]], [[0, 81], [6, 78], [12, 74]]] },
  { name: 'Grand Slam', bpm: 150, kick: 'hard', bass: 'off', hits: [0, 8], voice: 'saw', // hardstyle
    chords: [[38, [57, 62, 65, 69]], [34, [58, 62, 65, 70]], [29, [57, 60, 65, 69]], [36, [55, 60, 64, 67]]],
    lead: [[[0, 74], [2, 74], [4, 77], [6, 76], [8, 74], [12, 69]], [[0, 70], [2, 70], [4, 74], [6, 77], [8, 74], [12, 70]], [[0, 72], [2, 72], [4, 77], [6, 81], [8, 79], [12, 77]], [[0, 76], [2, 76], [4, 79], [6, 76], [8, 72], [10, 74], [12, 76]]] },
  { name: 'Rally Cap', bpm: 126, kick: 'four', bass: 'growl', hits: [2, 7, 10, 15], voice: 'pluck', swing: 0.14, // bass house
    chords: [[31, [58, 62, 65, 67]], [39, [58, 62, 63, 67]], [36, [58, 60, 63, 67]], [38, [57, 60, 62, 66]]],
    lead: [[[0, 67], [3, 70], [6, 72], [10, 70], [12, 67], [14, 65]], [[0, 67], [3, 70], [6, 74], [10, 72], [12, 70]], [[0, 67], [3, 70], [6, 72], [10, 75], [12, 74], [14, 72]], [[0, 69], [3, 66], [6, 69], [10, 72], [12, 74]]] },
  { name: 'Extra Innings', bpm: 174, kick: 'break', bass: 'reese', hits: [0, 6, 12], voice: 'saw', arp: 1, // drum and bass
    chords: [[29, [56, 60, 65, 68]], [37, [56, 61, 65, 68]], [32, [56, 60, 63, 68]], [39, [55, 58, 63, 67]]],
    lead: [[[0, 72], [6, 75], [12, 77]], [[0, 77], [6, 75], [10, 73], [12, 72]], [[0, 75], [6, 80], [12, 79]], [[0, 79], [6, 75], [12, 70]]] },
  { name: 'Walk-Off', bpm: 130, kick: 'four', bass: 'pump', hits: [0, 3, 6, 10, 12], voice: 'pluck', arp: 1,
    chords: [[31, [55, 59, 62, 67]], [33, [57, 61, 64, 69]], [35, [54, 59, 62, 66]], [30, [54, 57, 61, 66]]],
    lead: [[[0, 74], [3, 78], [6, 79], [10, 78], [12, 74]], [[0, 76], [3, 73], [6, 76], [10, 81], [12, 78]], [[0, 78], [3, 74], [6, 78], [10, 83], [12, 81]], [[0, 81], [3, 78], [6, 76], [8, 73], [12, 76]]] },
];
export const BUILD = 8, DROP = 16, BARS = 40; // the bar where each part starts, and the length of a song
// what plays in each mood. cut: how open the filter is. gain: overall level.
export const MOODS = {
  menu: { drums: 0.95, synth: 1, lead: 0.9, cut: 14000, gain: 0.85 },
  play: { drums: 0.95, synth: 0.9, lead: 0.7, cut: 9000, gain: 0.66 },
  tense: { drums: 0.9, synth: 0.9, lead: 0.3, cut: 2200, gain: 0.66 }, // two strikes, full count, bases loaded
  flight: { drums: 0.7, synth: 0.7, lead: 0.2, cut: 1300, gain: 0.46 }, // the pitch is on its way: leave room to listen
  fight: { drums: 1.1, synth: 1, lead: 0.8, cut: 15000, gain: 0.85, drop: 1 },
  party: { drums: 1.1, synth: 1.1, lead: 1.1, cut: 18000, gain: 1.1, drop: 1 }, // home runs and the final score go straight to the drop
};
// ac: any audio context. out: where to send the sound. noise: a buffer of white noise. first: which song to open with.
export function makeMusic(ac, out, noise, first) {
  const gainNode = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const bus = gainNode(0, out), cut = ac.createBiquadFilter(), pump = gainNode(1, cut), drums = gainNode(1, bus), wet = gainNode(0.28, pump), echo = ac.createDelay(1), back = gainNode(0.36, echo);
  cut.type = 'lowpass'; cut.frequency.value = 9000; cut.Q.value = 0.7; cut.connect(bus); echo.connect(back); echo.connect(wet);
  const crush = ac.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 5) * 0.42; crush.curve = curve; crush.connect(drums);
  // seven slightly out-of-tune saws recorded into one loop, so a huge chord costs one player per note
  const wide = [220, 880].map((base) => { const n = ac.sampleRate * 2, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let v = 0; v < 7; v++) { const dt = Math.round(base * 2 * (1 + (v - 3) * 0.0036)) / n, vol = c === v % 2 ? 0.2 : 0.34; let p = (v * 0.37 + c * 0.21) % 1; for (let i = 0; i < n; i++) { let s = 2 * p - 1; if (p < dt) { const x = p / dt; s -= x + x - x * x - 1; } else if (p > 1 - dt) { const x = (p - 1) / dt; s -= x * x + x + x + 1; } d[i] += s * vol; if ((p += dt) >= 1) p -= 1; } } } return { base, b }; });
  let mood = MOODS.menu, song = 0, bag = [], step = 0, next = 0, len = 0.1, jump = false;
  const pick = (i) => { song = i; len = 60 / SONGS[i].bpm / 4; echo.delayTime.value = len * 3; };
  const deal = () => { if (!bag.length) { bag = SONGS.map((_, i) => i).sort(() => Math.random() - 0.5); if (bag[0] === song) bag.push(bag.shift()); } pick(bag.shift()); }; // every song once before any repeats
  if (first === undefined) deal(); else pick(first);
  const env = (g, t, v, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const hold = (g, t, v, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.linearRampToValueAtTime(v * 0.6, t + d * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + d); }; // stays loud, then lets go
  const osc = (type, f, t, d, to, detune = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(to); o.start(t); o.stop(t + d); return o; };
  const hiss = (t, d, v, type, f, a = 0.002, to) => { const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; q.type = type; q.frequency.setValueAtTime(f, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + a + d); env(g, t, v, a, d); s.connect(q).connect(g).connect(drums); s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05); };
  const saw = (k, t, d, to) => { const w = wide[k > 69 ? 1 : 0], s = ac.createBufferSource(); s.buffer = w.b; s.loop = true; s.playbackRate.value = hz(k) / w.base; s.connect(to); s.start(t, Math.random()); s.stop(t + d); };
  const filter = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  function kick(t, kind, v) {
    const hard = kind === 'hard', g = gainNode(0, hard ? crush : drums), d = hard ? 0.3 : 0.24; hiss(t, 0.012, 0.2 * v, 'bandpass', 3600); env(g, t, (hard ? 0.5 : 0.52) * v, 0.002, d);
    osc('sine', hard ? 240 : 170, t, d + 0.08, g).frequency.exponentialRampToValueAtTime(hard ? 52 : 46, t + (hard ? 0.12 : 0.08));
    pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.22, t); pump.gain.linearRampToValueAtTime(1, t + Math.min(0.32, len * 3.2));
  }
  const snare = (t, v) => { hiss(t, 0.13, 0.55 * v, 'bandpass', 1900); hiss(t, 0.09, 0.22 * v, 'highpass', 6000); const g = gainNode(0, drums); env(g, t, 0.2 * v, 0.002, 0.1); osc('triangle', 210, t, 0.13, g); };
  function bass(S, s, t, root, v) {
    const low = root < 31 ? root + 12 : root, note = (d, vol, type, open, shut, up = 0) => { const g = gainNode(0, pump), f = filter('lowpass', open, 4, g); f.frequency.setValueAtTime(open, t); f.frequency.exponentialRampToValueAtTime(shut, t + d); env(g, t, vol * v, 0.005, d); osc(type, hz(low + 12 + up), t, d + 0.05, f); osc('sine', hz(low + up), t, d + 0.05, g); return f; };
    if (S.bass === 'pump' && s % 2 === 0) note(len * 1.8, 0.17, 'sawtooth', s % 4 === 2 ? 1500 : 800, 260);
    else if (S.bass === 'roll' && s % 4) note(len * 0.95, 0.19, 'sawtooth', s % 4 === 2 ? 1300 : 750, 220);
    else if (S.bass === 'off' && s % 4 === 2) note(len * 1.9, 0.24, 'sawtooth', 1500, 300);
    else if (S.bass === 'growl') { const at = [[0, 0], [3, 0], [5, 12], [6, 0], [8, 0], [11, 10], [13, 12], [14, 0]].find((x) => x[0] === s); if (at) { const f = note(len * 2, 0.13, 'square', 300, 300, at[1]); f.Q.value = 7; f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(2300, t + len); f.frequency.linearRampToValueAtTime(240, t + len * 2); } }
    else if (S.bass === 'reese' && (s === 0 || s === 6 || s === 10)) { const d = len * (s === 0 ? 6 : s === 6 ? 4 : 6), g = gainNode(0, pump), f = filter('lowpass', 900, 3, g); f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1500, t + d / 2); f.frequency.linearRampToValueAtTime(400, t + d); env(g, t, 0.17 * v, 0.01, d); for (const c of [-16, 16]) osc('sawtooth', hz(low + 12), t, d, f, c); osc('sine', hz(low), t, d, g); }
  }
  function play(n, t) { // n: sixteenths since the song began
    const S = SONGS[song], s = n % 16, bar = Math.floor(n / 16), m = mood, D = m.drums, [root, notes] = S.chords[bar % 4];
    const drop = bar >= DROP, big = bar >= DROP + 16, build = bar >= BUILD && !drop, rise = build ? (n - BUILD * 16) / ((DROP - BUILD) * 16) : 0, hush = bar === DROP - 1 && s >= 12, last = bar === BARS - 1; // hush: one silent beat before the drop
    if ((drop && s === 0 && (bar - DROP) % 8 === 0) || n === 0) { hiss(t, 1.6, 0.3 * D, 'highpass', 5200); const g = gainNode(0, drums); env(g, t, 0.34 * D, 0.004, 0.7); osc('sine', 90, t, 0.75, g).frequency.exponentialRampToValueAtTime(32, t + 0.6); }
    if (n === (DROP - 4) * 16) hiss(t, 0.05, 0.3 * D, 'highpass', 900, len * 60, 9000); // the riser
    // drums
    const broken = S.kick === 'break' && !build;
    if (broken ? s === 0 || s === 10 : s % 4 === 0 && (!build || bar < DROP - 4)) kick(t, S.kick, build ? 0.7 * D : (drop ? 1 : 0.85) * D);
    if (build && bar >= DROP - 4 && !hush && s % (bar < DROP - 2 ? 4 : bar < DROP - 1 ? 2 : 1) === 0) snare(t, (0.3 + rise * 0.55) * D);
    if (!build && s % 8 === 4) snare(t, (drop ? 1 : 0.75) * D);
    if (last && s >= 8 && s % 2 === 0) snare(t, (0.4 + s * 0.03) * D); // a fill that leads into the next song
    if (!hush) { if (!broken && s % 4 === 2 && !build) hiss(t, 0.14, (drop ? 0.38 : 0.28) * D, 'highpass', 7600); if (drop || broken || s % 2 === 0) hiss(t, 0.03, (s % 2 ? 0.12 : 0.2) * D, 'highpass', 9500); if (big && s % 4 === 2) hiss(t, 0.06, 0.16 * D, 'bandpass', 5200); }
    if (hush) return;
    // bass, chords and tune
    if (!build) bass(S, s, t, root, m.synth);
    if (drop ? S.hits.includes(s) : s === 0) { // short and bright in the drop, one long note otherwise
      const d = drop ? len * 2.6 : len * 15.5, g = gainNode(0, pump), f = filter('lowpass', drop ? 9000 : 700 + rise * rise * 7000, 0.8, g), v = (drop ? 0.17 : 0.065 + rise * 0.05) * m.synth;
      if (drop) { f.frequency.setValueAtTime(9000, t); f.frequency.exponentialRampToValueAtTime(1500, t + d); hold(g, t, v, d); g.connect(echo); } else { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.12); g.gain.setValueAtTime(v, t + d - 0.1); g.gain.linearRampToValueAtTime(0.0001, t + d); }
      for (const k of notes) saw(k, t, d + 0.05, f); if (drop) saw(notes[0] - 12, t, d + 0.05, f);
    }
    if (S.arp && (drop || build)) { const g = gainNode(0, pump), k = notes[[0, 2, 1, 3, 2, 1, 3, 2][s % 8]] + 12 + (s % 8 > 3 ? 12 : 0); env(g, t, (big ? 0.13 : 0.1) * m.synth, 0.003, 0.13); osc('sawtooth', hz(k), t, 0.16, filter('lowpass', 1200 + (drop ? 3800 : rise * 3800), 2, g)); g.connect(echo); }
    if (drop || build || bar >= 4) { const line = S.lead[bar % 4], i = line.findIndex((x) => x[0] === s); if (i >= 0) {
      const k = line[i][1], d = Math.min(((line[i + 1]?.[0] ?? 16) - s) * len * 0.95, len * 6), g = gainNode(0, pump), v = (drop ? (S.voice === 'saw' ? 0.21 : 0.36) : 0.2) * m.lead;
      if (drop && S.voice === 'saw') { hold(g, t, v, d + 0.08); saw(k, t, d + 0.12, filter('lowpass', 9500, 0.8, g)); } else { env(g, t, v, 0.004, 0.3); osc('triangle', hz(k), t, 0.34, g); osc('square', hz(k), t, 0.34, filter('lowpass', 3200, 1, g), 5); }
      if (big) { const h = gainNode(0, pump); env(h, t, v * 0.4, 0.005, d); osc('triangle', hz(k + 12), t, d + 0.03, h); h.connect(echo); } g.connect(echo);
    } }
  }
  return {
    // fills in every note due before `until`. If the page stalled, carry on from now instead of rushing to catch up.
    fill(until) {
      if (next < ac.currentTime) next = ac.currentTime + 0.06;
      while (next < until) {
        if (jump && step % 4 === 0) { jump = false; if (step < DROP * 16) step = DROP * 16; }
        if (step >= BARS * 16) { step = 0; deal(); }
        play(step, next + (step % 2 ? len * (SONGS[song].swing || 0) : 0)); step++; next += len;
      }
    },
    mood(name, level = 1, slow = 0.25) { const m = MOODS[name] || MOODS.play, t = ac.currentTime; if (m.drop && !mood.drop) jump = true; mood = m; bus.gain.setTargetAtTime(m.gain * level, t, slow); cut.frequency.setTargetAtTime(m.cut, t, slow); },
    quiet(slow = 0.08) { bus.gain.setTargetAtTime(0, ac.currentTime, slow); },
    skip() { deal(); step = DROP * 16; }, // straight to the best part of another song
    song: () => SONGS[song].name,
  };
}
