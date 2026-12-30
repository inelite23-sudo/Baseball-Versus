// Every movement, written as key poses and played back with smooth, overshoot-free curves.
// Poses are for a right-hander facing +z (right hand is -x). Hitters face the plate, pitcher toward +x.
import { WINDUP, SWING_LEAD } from '/shared/physics.js';

const LAYOUT = { pel: 3, hip: 1, yaw: 1, lean: 1, side: 1, hR: 3, hL: 3, fR: 3, fL: 3, pR: 1, pL: 1, tR: 1, tL: 1, head: 1, nod: 1, bat: 3, eR: 1, eL: 1, one: 1 };
export const AT = {}; let n = 0; for (const k in LAYOUT) { AT[k] = n; n += LAYOUT[k]; } export const SIZE = n;
const BASE = { pel: [0, 0.935, 0], hip: 0, yaw: 0, lean: 0.05, side: 0, hR: [-0.27, 0.9, 0.1], hL: [0.27, 0.9, 0.1], fR: [-0.13, 0.065, 0], fL: [0.13, 0.065, 0.02], pR: 0, pL: 0, tR: -0.2, tL: 0.2, head: 0, nod: 0, bat: [0, -1, 0.2], eR: 0.15, eL: 0.15, one: 0 };
const pose = (o, from = BASE) => { const a = new Float32Array(SIZE); for (const k in LAYOUT) [].concat(o[k] ?? from[k]).forEach((v, i) => { a[AT[k] + i] = v; }); return a; };
export const mix = (a, b, k, out = new Float32Array(SIZE)) => { for (let i = 0; i < SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; };

function clip(keys, { loop = 0 } = {}) { // keys: [time, partial pose]; anything unsaid carries over from the key before
  let prev = BASE; const T = [], K = []; for (const [t, o] of keys) { prev = { ...prev, ...o }; T.push(t); K.push(pose(prev)); }
  const m = T.length, tan = K.map(() => new Float32Array(SIZE));
  for (let i = 0; i < m; i++) for (let j = 0; j < SIZE; j++) {
    const a = i > 0 ? i - 1 : loop ? m - 2 : -1, b = i < m - 1 ? i + 1 : loop ? 1 : -1; if (a < 0 || b < 0) continue;
    const h0 = i > 0 ? T[i] - T[i - 1] : T[m - 1] - T[m - 2], h1 = i < m - 1 ? T[i + 1] - T[i] : T[1] - T[0], d0 = (K[i][j] - K[a][j]) / h0, d1 = (K[b][j] - K[i][j]) / h1;
    if (d0 * d1 > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; tan[i][j] = (w1 + w2) / (w1 / d0 + w2 / d1); }
  }
  return (t) => {
    if (loop) t = ((t % loop) + loop) % loop; if (t <= T[0]) return K[0]; if (t >= T[m - 1]) return K[m - 1];
    let i = 0; while (t > T[i + 1]) i++; const h = T[i + 1] - T[i], s = (t - T[i]) / h, s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = (s3 - 2 * s2 + s) * h, c = 3 * s2 - 2 * s3, d = (s3 - s2) * h, o = new Float32Array(SIZE);
    for (let j = 0; j < SIZE; j++) o[j] = a * K[i][j] + b * tan[i][j] + c * K[i + 1][j] + d * tan[i + 1][j]; return o;
  };
}

// ---- pitching: 0 is the instant the ball leaves the hand ----
const SET = { pel: [0, 0.93, 0], hip: -1.0, yaw: -1.05, lean: 0.06, hR: [0.06, 1.2, 0.26], hL: [0.13, 1.22, 0.29], fR: [-0.02, 0.065, -0.05], fL: [0.03, 0.065, 0.2], tR: -1.35, tL: -1.0, head: 0.1, eR: 0.3, eL: 0.3 };
const throwClip = clip([
  [-WINDUP, SET],
  [-0.92, { pel: [-0.01, 0.92, -0.02], hip: -1.15, yaw: -1.2, hR: [0.03, 1.3, 0.25], hL: [0.1, 1.32, 0.28], fL: [0.03, 0.2, 0.2], pL: 0.3 }],
  [-0.68, { pel: [0, 0.945, -0.03], hip: -1.5, yaw: -1.55, lean: 0.12, hR: [0.02, 1.36, 0.22], hL: [0.09, 1.38, 0.25], fL: [0.1, 0.62, 0.2], pL: 0.45, tL: -1.2, head: 0.05 }],
  [-0.46, { pel: [0.01, 0.86, 0.17], hip: -1.45, yaw: -1.55, lean: 0.1, hR: [-0.06, 1.02, -0.02], hL: [0.14, 1.22, 0.5], fL: [0.12, 0.34, 0.62], pL: 0.2, eR: 0.5, eL: 0.6 }],
  [-0.27, { pel: [0.01, 0.8, 0.45], hip: -1.15, yaw: -1.5, lean: 0.02, side: 0.08, hR: [-0.2, 1.08, -0.3], hL: [0.12, 1.42, 0.98], fR: [-0.02, 0.09, -0.05], fL: [0.09, 0.14, 1.08], pR: 0.35, pL: -0.15, tL: -0.5, eR: 0.85, eL: 0.8 }],
  [-0.14, { pel: [0.01, 0.76, 0.66], hip: -0.55, yaw: -1.25, lean: -0.05, side: 0.12, hR: [-0.33, 1.6, 0.02], hL: [0.24, 1.32, 1.12], fR: [-0.03, 0.13, -0.03], fL: [0.08, 0.065, 1.27], pR: 0.75, pL: 0, tR: -0.9, tL: -0.1, eR: 1, eL: 0.7 }],
  [-0.055, { pel: [0.01, 0.76, 0.76], hip: 0.0, yaw: -0.35, lean: 0.02, side: 0.24, hR: [-0.5, 1.62, 0.5], hL: [0.3, 1.2, 0.98], fR: [-0.05, 0.16, 0.0], pR: 1.0, tR: -0.5, eR: 1, eL: 0.4 }],
  [0, { pel: [0.01, 0.78, 0.83], hip: 0.25, yaw: 0.38, lean: 0.42, side: 0.3, hR: [-0.441, 1.775, 1.372], hL: [0.28, 1.12, 0.95], fR: [-0.06, 0.2, 0.06], pR: 1.15, tR: -0.3, head: 0.05, eR: 0.9 }],
  [0.055, { pel: [0.02, 0.79, 0.88], hip: 0.4, yaw: 0.75, lean: 0.72, side: 0.2, hR: [-0.12, 1.3, 1.72], hL: [0.3, 1.06, 0.88], fR: [-0.1, 0.28, 0.14] }],
  [0.14, { pel: [0.02, 0.81, 0.94], hip: 0.6, yaw: 1.05, lean: 0.98, side: 0.06, hR: [0.26, 0.76, 1.5], hL: [0.3, 1.0, 0.75], fR: [-0.2, 0.46, 0.28], pR: 1.25, eR: 0.4 }],
  [0.3, { pel: [0.0, 0.83, 1.02], hip: 0.55, yaw: 0.95, lean: 0.95, hR: [0.33, 0.62, 1.3], hL: [0.32, 0.98, 0.78], fR: [-0.36, 0.5, 0.72], pR: 0.9, eR: 0.2 }],
  [0.52, { pel: [-0.08, 0.8, 1.1], hip: 0.2, yaw: 0.35, lean: 0.62, side: 0, hR: [-0.12, 0.8, 1.5], hL: [0.3, 1.0, 1.4], fR: [-0.36, 0.09, 1.2], pR: 0.1, tR: -0.2 }],
  [0.85, { pel: [-0.12, 0.82, 1.14], hip: 0, yaw: 0, lean: 0.45, hR: [-0.38, 0.82, 1.5], hL: [0.14, 0.92, 1.56], fR: [-0.38, 0.065, 1.16], pR: 0 }],
]);

// Arm angles bend the same delivery: [hand x, hand y, body tilt, forward bend, hip drop] at release
const SLOT_FX = { over: [0.147, 0.147, 0.14, 0, 0], three: null, side: [-0.392, -0.54, -0.42, 0.12, -0.05], under: [-0.294, -1.177, -0.8, 0.5, -0.16] };
export function throwAt(t, slot) {
  const p = throwClip(t), f = SLOT_FX[slot]; if (!f) return p; const q = Float32Array.from(p), d = t + 0.01, w = Math.exp(-((d / (d < 0 ? 0.13 : 0.07)) ** 2)), b = Math.exp(-((d / (d < 0 ? 0.3 : 0.2)) ** 2));
  q[AT.hR] += f[0] * w; q[AT.hR + 1] += f[1] * w; q[AT.side] += f[2] * b; q[AT.lean] += f[3] * b; q[AT.pel + 1] += f[4] * b; if (slot !== 'over') q[AT.eR] += (0.4 - q[AT.eR]) * w; return q;
}

// ---- hitting ----
const STANCE = { pel: [-0.05, 0.86, -0.03], hip: -0.1, yaw: -0.22, lean: 0.22, hR: [-0.26, 1.36, 0.24], hL: [-0.26, 1.36, 0.24], fR: [-0.35, 0.065, -0.02], fL: [0.31, 0.065, 0.02], tR: 0.05, tL: 0.4, head: 1.2, nod: 0.05, bat: [-0.22, 0.92, -0.26], eR: 0.8, eL: 0.35 };
const STRIDE = { pel: [-0.02, 0.83, -0.02], hip: -0.2, yaw: -0.62, lean: 0.22, hR: [-0.36, 1.39, 0.17], hL: [-0.36, 1.39, 0.17], fL: [0.42, 0.065, 0.03], pL: 0, tL: 0.6, bat: [-0.3, 0.86, -0.42] };
// How each hitter waits, and how they get from there to the swing. Every stride lands in the same place, so any stance fits any swing.
const both = (v) => ({ hR: v, hL: v });
const STANCES = {
  even: {},
  open: { hip: 0.32, yaw: 0.0, fL: [0.33, 0.065, -0.24], tL: 0.95, fR: [-0.34, 0.065, 0.03], ...both([-0.28, 1.38, 0.2]), bat: [-0.12, 0.96, -0.24] },
  closed: { hip: -0.42, yaw: -0.52, fL: [0.28, 0.065, 0.2], tL: 0.05, ...both([-0.32, 1.37, 0.16]), bat: [-0.3, 0.88, -0.36] },
  crouch: { pel: [-0.05, 0.7, -0.08], lean: 0.42, ...both([-0.27, 1.13, 0.27]), bat: [-0.62, 0.68, -0.38], fR: [-0.4, 0.065, -0.02], fL: [0.38, 0.065, 0.02] },
  tall: { pel: [-0.03, 0.925, -0.01], lean: 0.08, ...both([-0.27, 1.53, 0.18]), bat: [-0.06, 0.99, -0.06], fR: [-0.17, 0.065, -0.02], fL: [0.15, 0.065, 0.04], eR: 1 },
  wide: { pel: [-0.03, 0.77, -0.03], lean: 0.24, ...both([-0.3, 1.27, 0.22]), bat: [-0.36, 0.86, -0.34], fR: [-0.43, 0.065, -0.02], fL: [0.42, 0.065, 0.03] },
  kick: { pel: [-0.07, 0.89, -0.02], ...both([-0.27, 1.41, 0.22]), bat: [-0.16, 0.95, -0.2], fL: [0.25, 0.065, 0.03] },
};
const LIFT = {
  tall: [[0.42, { pel: [-0.1, 0.9, -0.02], hip: -0.4, yaw: -0.6, ...both([-0.33, 1.52, 0.15]), fL: [0.14, 0.26, 0.06], pL: 0.4, bat: [-0.1, 0.94, -0.34] }], [0.62, { fL: [0.19, 0.22, 0.05] }]],
  wide: [[0.45, { pel: [-0.09, 0.765, -0.03], hip: -0.3, yaw: -0.55, ...both([-0.36, 1.3, 0.17]), fL: [0.42, 0.085, 0.03], pL: 0.35, bat: [-0.3, 0.87, -0.42] }]],
  crouch: [[0.42, { pel: [-0.12, 0.71, -0.06], hip: -0.36, yaw: -0.58, ...both([-0.34, 1.2, 0.2]), fL: [0.3, 0.17, 0.04], pL: 0.35, bat: [-0.46, 0.76, -0.46] }], [0.62, { fL: [0.34, 0.15, 0.04] }]],
  kick: [[0.34, { pel: [-0.15, 0.885, -0.03], hip: -0.5, yaw: -0.62, lean: 0.16, ...both([-0.34, 1.43, 0.17]), fL: [-0.02, 0.5, 0.14], pL: 0.55, tL: 0.15, bat: [-0.1, 0.93, -0.36] }], [0.58, { pel: [-0.13, 0.875, -0.03], fL: [0.06, 0.46, 0.13] }], [0.82, { pel: [-0.06, 0.85, -0.02], fL: [0.32, 0.17, 0.06], pL: 0.1, tL: 0.5 }]],
};
const NORMAL_LIFT = [[0.42, { pel: [-0.13, 0.86, -0.03], hip: -0.38, yaw: -0.58, ...both([-0.33, 1.4, 0.18]), fL: [0.24, 0.2, 0.05], pL: 0.35, bat: [-0.12, 0.92, -0.38] }], [0.62, { fL: [0.27, 0.19, 0.05] }]];
export const STANCE_POSE = {}, LOAD = {}; for (const k in STANCES) { const o = { ...STANCE, ...STANCES[k] }; STANCE_POSE[k] = pose(o); LOAD[k] = clip([[0, o], ...(LIFT[k] || NORMAL_LIFT), [1, { ...STRIDE, lean: 0.22, tR: 0.05, fR: STANCE.fR, eR: STANCE.eR }]]); }
export const loadAt = (k, id) => (LOAD[id] || LOAD.even)(k); // 0 to 1: weight back, front foot up, stride
const S = SWING_LEAD;
const SWING_KEYS = [
  [0, STRIDE],
  [S * 0.4, { pel: [0, 0.82, -0.01], hip: 0.4, yaw: -0.25, lean: 0.2, ...both([-0.3, 1.24, 0.2]), fR: [-0.35, 0.09, 0], pR: 0.3, tR: 0.35, bat: [-0.75, 0.56, -0.36], head: 1.0, nod: 0.2 }],
  [S * 0.72, { pel: [0.02, 0.82, 0], hip: 0.85, yaw: 0.3, ...both([-0.1, 1.07, 0.38]), pR: 0.6, tR: 0.7, bat: [-0.86, 0.02, 0.45], head: 0.6, eR: 0.35 }],
  [S, { pel: [0.03, 0.83, 0], hip: 1.1, yaw: 0.72, lean: 0.14, ...both([0.09, 1.0, 0.46]), fR: [-0.33, 0.12, 0.03], pR: 0.85, tR: 1.0, bat: [0.05, -0.12, 1], head: 0.25, nod: 0.4 }],
  [S + 0.035, { hip: 1.25, yaw: 1.08, ...both([0.27, 1.05, 0.46]), bat: [0.85, 0.02, 0.5] }],
  [S + 0.08, { pel: [0.05, 0.85, 0], hip: 1.35, yaw: 1.4, lean: 0.04, ...both([0.4, 1.2, 0.3]), bat: [0.75, 0.42, -0.5], head: 0.5, nod: 0.15, eL: 0.7 }],
  [S + 0.17, { pel: [0.06, 0.87, 0], hip: 1.4, yaw: 1.68, lean: -0.06, ...both([0.34, 1.44, 0.08]), fR: [-0.29, 0.14, 0.05], pR: 1.0, tR: 1.2, bat: [-0.05, 0.42, -0.9], head: 1.0, nod: -0.05, eL: 0.95 }],
  [S + 0.34, { yaw: 1.78, ...both([0.29, 1.47, 0.02]), bat: [-0.55, 0.02, -0.82], head: 1.3 }],
  [S + 0.95, { yaw: 1.62, bat: [-0.5, -0.05, -0.85] }],
];
// What each kind of swing does differently, by key number above.
const SWINGS = {
  level: {},
  upper: { 1: { ...both([-0.3, 1.19, 0.2]), bat: [-0.76, 0.36, -0.46] }, 2: { ...both([-0.1, 1.03, 0.36]), bat: [-0.82, -0.3, 0.45], lean: 0.1 }, 3: { lean: 0.02 }, 4: { ...both([0.27, 1.13, 0.46]), bat: [0.78, 0.3, 0.5] }, 5: { ...both([0.38, 1.38, 0.3]), bat: [0.58, 0.68, -0.38], lean: -0.1 }, 6: { ...both([0.3, 1.6, 0.12]), bat: [-0.05, 0.62, -0.78], lean: -0.2, nod: -0.25 }, 7: { ...both([0.25, 1.62, 0.04]), bat: [-0.5, 0.25, -0.82] }, 8: { bat: [-0.46, 0.16, -0.86] } },
  short: { 5: { yaw: 1.2, hip: 1.25, ...both([0.36, 1.13, 0.38]), bat: [0.93, 0.24, 0.0] }, 6: { yaw: 1.32, hip: 1.25, lean: 0.06, ...both([0.36, 1.2, 0.3]), bat: [0.66, 0.42, -0.6], pR: 0.75, head: 0.8 }, 7: { yaw: 1.36, ...both([0.34, 1.22, 0.26]), bat: [0.5, 0.42, -0.74], head: 1.0 }, 8: { yaw: 1.3, bat: [0.5, 0.4, -0.75] } },
  big: { 1: { ...both([-0.33, 1.26, 0.16]), hip: 0.45 }, 5: { yaw: 1.52, hip: 1.45, pel: [0.06, 0.82, 0] }, 6: { yaw: 1.98, hip: 1.6, pel: [0.08, 0.72, 0], lean: -0.1, ...both([0.27, 1.3, -0.04]), fR: [-0.34, 0.14, 0.06], pR: 1.25, bat: [-0.42, 0.3, -0.85] }, 7: { yaw: 2.16, pel: [0.07, 0.6, 0], ...both([0.2, 1.2, -0.1]), fR: [-0.36, 0.14, 0.06], bat: [-0.8, 0.0, -0.5], head: 1.5 }, 8: { yaw: 2.05, pel: [0.07, 0.64, 0], bat: [-0.78, -0.08, -0.55] } },
  slap: { 2: { pel: [0.05, 0.83, 0] }, 3: { pel: [0.1, 0.84, 0.01], lean: 0.18 }, 4: { pel: [0.13, 0.85, 0.01], ...both([0.33, 0.99, 0.44]), bat: [0.88, -0.22, 0.4] }, 5: { pel: [0.18, 0.86, 0.03], yaw: 1.25, lean: 0.2, ...both([0.48, 1.0, 0.28]), bat: [0.76, -0.46, -0.42], fR: [-0.22, 0.17, 0.12], eL: 0.4 }, 6: { pel: [0.27, 0.88, 0.05], yaw: 1.25, hip: 1.45, lean: 0.24, ...both([0.52, 0.98, 0.16]), bat: [0.42, -0.66, -0.62], fR: [0.1, 0.24, 0.24], pR: 0.8, eL: 0.4 }, 7: { pel: [0.42, 0.925, 0.07], yaw: 1.4, hip: 1.5, lean: 0.24, ...both([0.62, 0.96, 0.08]), bat: [0.3, -0.72, -0.62], fR: [0.62, 0.075, 0.22], pR: 0, tR: 1.4, fL: [0.42, 0.12, 0.03], pL: 0.7 }, 8: { pel: [0.55, 0.94, 0.08], yaw: 1.5, lean: 0.1, ...both([0.72, 0.98, 0.08]), fL: [0.36, 0.13, 0.03], pL: 0.8 } },
  one: { 4: { hR: [0.27, 1.05, 0.46], one: 0 }, 5: { hL: [0.44, 1.26, 0.28], hR: [0.3, 1.18, 0.4], bat: [0.7, 0.52, -0.48], one: 0.55 }, 6: { hL: [0.5, 1.6, 0.0], hR: [0.06, 1.12, 0.42], bat: [0.12, 0.72, -0.7], one: 1, eR: 0.2, eL: 0.5 }, 7: { hL: [0.46, 1.68, -0.12], hR: [-0.02, 1.02, 0.4], bat: [-0.32, 0.5, -0.8], eL: 0.5 }, 8: { hL: [0.45, 1.6, -0.12], hR: [-0.04, 0.98, 0.36], bat: [-0.3, 0.34, -0.88] } },
};
const SWING = {}; for (const k in SWINGS) SWING[k] = clip(SWING_KEYS.map(([t, o], i) => [t, { ...o, ...SWINGS[k][i] }]));
export function swingAt(t, aim, id) { // bends the path so the barrel really passes through the aim point
  const p = Float32Array.from((SWING[id] || SWING.level)(t)), w = Math.exp(-(((t - S) / 0.028) ** 2)), low = Math.max(0, 0.85 - aim[1]) * 0.28 * Math.exp(-(((t - S) / 0.12) ** 2)); p[AT.pel + 1] -= low; p[AT.hR + 1] -= low; p[AT.hL + 1] -= low;
  const d = [0, 1, 2].map((i) => aim[i] - p[AT.hR + i]), l = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) p[AT.bat + i] += (d[i] / l - p[AT.bat + i]) * w; return p;
}

// ---- running: one full stride pair per unit ----
const RUN_FOOT = [[0, 0.36, 0.075, -0.15], [0.14, 0.02, 0.065, 0], [0.3, -0.4, 0.13, 0.75], [0.44, -0.52, 0.42, 1.25], [0.62, -0.16, 0.5, 0.9], [0.78, 0.3, 0.4, 0.2], [0.9, 0.46, 0.2, -0.2], [1, 0.36, 0.075, -0.15]];
const footClip = clip(RUN_FOOT.map(([t, z, y, p]) => [t, { fR: [-0.075, y, z], pR: p }]), { loop: 1 });
export function runAt(ph, k = 1) { // k: 1 sprint, 0.5 jog
  const o = pose({}), a = footClip(ph), b = footClip(ph + 0.5), s = Math.cos((ph - 0.95) * 6.283), j = 0.35 + 0.65 * k;
  o[AT.pel + 1] = 0.885 + 0.032 * Math.cos((ph - 0.42) * 12.566); o[AT.lean] = 0.08 + 0.2 * k; o[AT.hip] = s * 0.16 * j; o[AT.yaw] = -s * 0.24 * j; o[AT.side] = Math.sin(ph * 6.283) * 0.03;
  for (const [H, src, sg] of [['R', a, 1], ['L', b, -1]]) { const f = AT['f' + H], h = AT['h' + H], sw = -s * sg; o[f] = -0.075 * sg; o[f + 1] = 0.065 + (src[AT.fR + 1] - 0.065) * j; o[f + 2] = src[AT.fR + 2] * j; o[AT['p' + H]] = src[AT.pR] * j; o[AT['t' + H]] = 0; o[h] = -(0.24 - Math.max(0, sw) * 0.1) * sg; o[h + 1] = 1.08 + Math.max(0, sw) * 0.24 - Math.max(0, -sw) * 0.06; o[h + 2] = 0.1 + sw * 0.32 * j; o[AT['e' + H]] = 0.1; }
  o[AT.head] = 0; return o;
}

export const P = {
  stand: pose({ hR: [-0.25, 0.84, 0.08], hL: [0.25, 0.84, 0.08] }),
  lookIn: pose({ ...SET, lean: 0.42, pel: [0, 0.91, -0.03], hip: -0.7, yaw: -0.35, hR: [-0.2, 0.98, 0.12], hL: [0.2, 1.0, 0.48], tR: -0.9, tL: -0.4 }), set: pose(SET),
  ready: pose({ pel: [0, 0.74, -0.1], lean: 0.62, hR: [-0.27, 0.62, 0.42], hL: [0.25, 0.56, 0.48], fR: [-0.37, 0.065, -0.02], fL: [0.37, 0.065, 0.05], tR: -0.35, tL: 0.35 }),
  wait: pose({ pel: [0, 0.86, -0.07], lean: 0.5, hR: [-0.2, 0.62, 0.28], hL: [0.2, 0.62, 0.28], fR: [-0.27, 0.065, 0], fL: [0.27, 0.065, 0.03], eR: 0.5, eL: 0.5 }), // hands on knees
  lead: pose({ pel: [0, 0.76, -0.08], lean: 0.5, hR: [-0.34, 0.72, 0.34], hL: [0.34, 0.72, 0.34], fR: [-0.42, 0.065, 0], fL: [0.42, 0.065, 0], eR: 0.4, eL: 0.4 }),
  crouch: pose({ pel: [0, 0.42, -0.12], lean: 0.3, hR: [-0.17, 0.42, -0.16], hL: [0.05, 0.72, 0.5], fR: [-0.27, 0.1, 0.04], fL: [0.27, 0.1, 0.04], pR: 0.35, pL: 0.35, tR: -0.6, tL: 0.6, eL: 0.4 }),
  ump: pose({ pel: [0, 0.76, -0.1], lean: 0.6, hR: [-0.2, 0.66, 0.26], hL: [0.18, 0.7, 0.26], fR: [-0.3, 0.065, -0.12], fL: [0.28, 0.065, 0.12], eR: 0.6, eL: 0.6 }),
  high: pose({ lean: -0.14, hR: [-0.06, 1.78, 0.24], hL: [0.1, 1.98, 0.28], fR: [-0.17, 0.065, -0.14], fL: [0.17, 0.065, 0.1], nod: -0.5, eL: 0.4, eR: 0.4 }),
  chest: pose({ pel: [0, 0.88, 0], lean: 0.12, hR: [-0.06, 1.18, 0.4], hL: [0.1, 1.24, 0.47], fR: [-0.2, 0.065, -0.1], fL: [0.2, 0.065, 0.12] }),
  scoop: pose({ pel: [0, 0.56, -0.12], lean: 0.98, hR: [-0.07, 0.3, 0.5], hL: [0.06, 0.16, 0.56], fR: [-0.35, 0.065, -0.05], fL: [0.35, 0.065, 0.1], nod: 0.3 }),
  stretch: pose({ pel: [0, 0.72, 0.3], lean: 0.32, yaw: -0.5, hip: -0.3, hR: [-0.35, 1.0, 0.1], hL: [0.16, 1.32, 0.95], fR: [-0.08, 0.1, -0.2], fL: [0.06, 0.065, 0.85], pR: 0.6, tR: -1 }),
  slump: pose({ pel: [0, 0.915, 0], lean: 0.3, hR: [-0.24, 0.8, 0.14], hL: [0.24, 0.8, 0.14], bat: [0.1, -1, 0.35], nod: 0.55 }),
  hips: pose({ lean: 0.02, hR: [-0.21, 0.98, 0.02], hL: [0.21, 0.98, 0.02], eR: 0.9, eL: 0.9, nod: 0.25 }),
  arms: pose({ lean: -0.12, hR: [-0.34, 2.02, 0.08], hL: [0.34, 2.02, 0.08], eR: 0.6, eL: 0.6, nod: -0.2 }),
  after: pose({ pel: [0, 0.92, 0], hip: 0.3, yaw: 0.35, hR: [-0.1, 0.92, 0.26], hL: [0.02, 0.92, 0.28], bat: [0.45, -0.72, 0.5], fL: [0.25, 0.065, 0.03], fR: [-0.22, 0.065, 0], head: 1 }),
};
export const pumpAt = clip([[0, { hR: [-0.27, 0.9, 0.1] }], [0.18, { hR: [-0.32, 1.62, 0.28], hL: [0.24, 1.15, 0.25], lean: -0.05, eR: 0.6 }], [0.38, { pel: [0, 0.86, 0], hR: [-0.26, 1.08, 0.34], lean: 0.22, yaw: 0.25 }], [0.6, { hR: [-0.28, 1.2, 0.3], yaw: 0.15 }], [1.3, { hR: [-0.27, 0.9, 0.1], hL: [0.25, 0.9, 0.1], pel: [0, 0.93, 0], lean: 0.05, yaw: 0 }]]);
export const punchAt = clip([[0, { ...{ pel: [0, 0.8, -0.05], lean: 0.4, hR: [-0.2, 0.75, 0.26], hL: [0.18, 0.75, 0.26] } }], [0.25, { pel: [0, 0.93, 0], lean: 0.05, yaw: -0.4, hR: [-0.35, 1.5, 0.05], eR: 0.9 }], [0.4, { yaw: 0.2, hR: [-0.22, 1.45, 0.55] }], [0.62, { yaw: -0.15, hR: [-0.3, 1.25, 0.25] }], [1.1, { hR: [-0.25, 0.85, 0.1], hL: [0.25, 0.85, 0.1], yaw: 0 }]]);

// ---- brawling ----
const GUARD = { pel: [0, 0.88, 0], hip: -0.5, yaw: -0.5, lean: 0.18, hR: [-0.1, 1.4, 0.3], hL: [0.1, 1.45, 0.42], fR: [-0.17, 0.065, -0.2], fL: [0.13, 0.065, 0.2], tR: -0.7, tL: -0.1, eR: 0.25, eL: 0.25, head: 0, nod: 0.12, side: 0 };
export const F = {
  guard: pose(GUARD), block: pose({ ...GUARD, pel: [0, 0.82, -0.06], lean: 0.36, hR: [-0.08, 1.53, 0.3], hL: [0.09, 1.55, 0.32], nod: 0.35, eR: 0, eL: 0 }),
  ko: pose({ pel: [0, 0.95, 0], lean: -0.05, hR: [-0.6, 1.5, -0.02], hL: [0.62, 1.38, -0.02], fR: [-0.28, 0.08, 0.02], fL: [0.25, 0.08, 0.0], pR: -0.5, pL: -0.5, nod: -0.2, eR: 0.7, eL: 0.7 }),
};
export const jabAt = clip([[0, GUARD], [0.07, { hL: [0.14, 1.42, 0.34], yaw: -0.35 }], [0.17, { pel: [0, 0.87, 0.14], yaw: -1.0, hip: -0.7, hL: [0.0, 1.52, 0.83], lean: 0.24 }], [0.24, { hL: [0.01, 1.51, 0.76] }], [0.4, GUARD]]);
export const hookAt = clip([[0, GUARD], [0.34, { pel: [-0.05, 0.84, -0.12], yaw: -1.35, hip: -0.9, hR: [-0.5, 1.2, -0.28], hL: [0.18, 1.42, 0.38], lean: 0.1, eR: 0.9, side: 0.15 }], [0.44, { yaw: -0.5, hip: 0, hR: [-0.5, 1.45, 0.25], pel: [0, 0.86, 0.1] }], [0.52, { pel: [0.03, 0.88, 0.2], yaw: 0.75, hip: 0.5, hR: [0.02, 1.55, 0.86], lean: 0.26, pR: 0.7, eR: 0.9 }], [0.64, { yaw: 1.1, hR: [0.42, 1.38, 0.5] }], [0.98, GUARD]]);
export const hurtAt = clip([[0, GUARD], [0.07, { pel: [0, 0.89, -0.12], lean: -0.3, nod: -0.55, hR: [-0.32, 1.25, 0.25], hL: [0.34, 1.3, 0.3], yaw: -0.1 }], [0.2, { lean: -0.22, nod: -0.3 }], [0.5, GUARD]]);
export const dizzyAt = (t) => { const a = Math.sin(t * 9), p = pose({ ...GUARD, pel: [a * 0.06, 0.86, 0], lean: 0.1 + a * 0.1, side: a * 0.16, hR: [-0.45, 1.15 + a * 0.12, 0.2], hL: [0.45, 1.15 - a * 0.12, 0.2], nod: a * 0.25, head: Math.cos(t * 9) * 0.3 }); return p; };
export const beanedAt = clip([[0, STANCE], [0.08, { pel: [-0.05, 0.84, -0.1], lean: 0.42, yaw: 0.5, side: 0.2, hR: [-0.1, 1.2, 0.26], hL: [-0.1, 1.2, 0.26], nod: 0.4 }], [0.45, { pel: [-0.12, 0.8, -0.14], lean: 0.5, fR: [-0.4, 0.065, -0.12] }], [1.1, { pel: [-0.05, 0.92, 0], lean: 0.1, yaw: 0.9, hip: 0.8, side: 0, hR: [-0.05, 0.98, 0.3], hL: [-0.05, 0.98, 0.3], bat: [0.2, -0.9, 0.4], nod: 0, fR: [-0.18, 0.065, -0.05], fL: [0.2, 0.065, 0.05] }]]);

// ---- emotes: home run dances and strikeout celebrations ----
// Each returns a pose plus: x/z (metres from the spot), ry (turn), y (height), tip (whole-body lean), fx (sparks).
const S2 = Math.sin, TAU = 6.2832, tri = (x) => Math.abs(((x % 1) + 1) % 1 * 2 - 1) * 2 - 1, step = (x) => { const f = x - Math.floor(x), k = Math.min(1, f * 5); return Math.floor(x) + k * k * (3 - 2 * k); };
const FLEX = [{ hR: [-0.42, 1.72, 0.05], hL: [0.42, 1.72, 0.05], eR: 1, eL: 1, lean: -0.08 }, { hR: [-0.14, 1.12, 0.3], hL: [0.14, 1.16, 0.32], eR: 0.9, eL: 0.9, lean: 0.25, pel: [0, 0.88, 0] }, { hR: [-0.42, 1.72, 0.05], hL: [0.66, 1.62, 0.12], eR: 1, eL: 0.4, yaw: -0.4, fL: [0.42, 0.065, 0.1], pel: [-0.1, 0.86, 0] }, { hR: [-0.2, 1.0, 0.02], hL: [0.2, 1.0, 0.02], eR: 1, eL: 1, yaw: 0.5, nod: -0.2 }].map((o) => pose(o));
const ROBOT = [{ hR: [-0.27, 1.22, 0.34], hL: [0.27, 0.86, 0.05] }, { hR: [-0.27, 1.22, 0.34], hL: [0.27, 1.22, 0.34], yaw: 0.5 }, { hR: [-0.5, 1.72, 0.02], hL: [0.5, 1.12, 0.02], eR: 1, eL: 1, yaw: -0.4 }, { hR: [-0.5, 1.12, 0.02], hL: [0.5, 1.72, 0.02], eR: 1, eL: 1, side: 0.2 }, { hR: [-0.27, 0.86, 0.05], hL: [0.27, 1.22, 0.34], lean: 0.6, yaw: 0.3 }].map((o) => pose(o));
const ease01 = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const DANCE = {
  moonwalk(t) { const u = t * 1.5, a = (u % 1), s = Math.floor(u) % 2, c = (t % 4) / 4, z = -1.3 * (c < 0.8 ? c / 0.8 : 1 - (c - 0.8) / 0.2), e = a * a * (3 - 2 * a), slide = 0.2 - 0.42 * e, plant = -0.22 + 0.42 * e, R = s ? slide : plant, L = s ? plant : slide;
    return { p: pose({ pel: [0, 0.9, 0], lean: 0.16, fR: [-0.09, 0.065 + (s ? 0 : 0.05), R], fL: [0.09, 0.065 + (s ? 0.05 : 0), L], pR: s ? 0 : 0.6, pL: s ? 0.6 : 0, hR: [-0.24, 1.0, 0.16 + 0.22 * S2(u * 3.14)], hL: [0.2, 1.72, 0.14], eL: 0.9, nod: 0.35 }), z, ry: 1.1 }; },
  robot(t) { const u = t * 2.1, i = Math.floor(u), k = Math.min(1, (u - i) * 4.5), a = ROBOT[(i * 3) % 5], b = ROBOT[((i + 1) * 3) % 5], p = mix(a, b, k); p[AT.head] = [0.6, -0.6, 0, 0.4][i % 4]; return { p, ry: 0.5 * step(u / 2) }; },
  worm(t) { if (t < 0.6) { const k = t / 0.6; return { p: mix(P.stand, P.arms, k), tip: 0 }; } const w = t * 6.5, k = Math.min(1, (t - 0.6) / 0.35), a = S2(w), b = S2(w - 1.5), c = S2(w - 3); return { p: pose({ pel: [0, 0.95, -0.1 * b], lean: -0.28 - 0.32 * a, hip: 0, hR: [-0.34, 1.22, 0.24 + 0.06 * a], hL: [0.34, 1.22, 0.24 + 0.06 * a], eR: 0.9, eL: 0.9, fR: [-0.1, 0.12, 0.02 - 0.2 * Math.max(0, c)], fL: [0.1, 0.12, 0.02 - 0.2 * Math.max(0, c)], pR: 1.2, pL: 1.2, nod: -0.35 }), tip: 1.5 * k, y: 0.22 * k + 0.05 * Math.max(0, b), z: Math.min(1.6, (t - 0.6) * 0.4) - 1.2 * k }; },
  guitar(t) { const w = t * 12, b = S2(t * 6), kick = t % 3 > 2.4 ? S2(((t % 3) - 2.4) / 0.6 * 3.14) : 0; return { p: pose({ pel: [0, 0.84 + 0.02 * b, 0], lean: -0.14 + 0.12 * b, side: 0.12, hL: [0.5, 1.34, 0.3], hR: [-0.02, 1.02 + 0.1 * S2(w), 0.3], eR: 0.7, eL: 0.2, fR: [-0.36, 0.065, -0.05], fL: [0.36 + kick * 0.05, 0.065 + kick * 0.65, 0.05 + kick * 0.6], nod: 0.3 * b, head: 0.2 }), ry: 0.4 * S2(t * 1.3), y: kick * 0.12 }; },
  floss(t) { const u = t * 2.6, a = S2(u * 3.14), side = Math.cos(u * 1.57) > 0 ? 1 : -1; return { p: pose({ pel: [-0.11 * a, 0.89, 0], hip: 0, side: -0.12 * a, hR: [-0.18 + 0.36 * a, 0.98, side > 0 ? 0.3 : -0.26], hL: [0.18 + 0.36 * a, 0.98, side > 0 ? -0.26 : 0.3], eR: 0.1, eL: 0.1, fR: [-0.2, 0.065, 0], fL: [0.2, 0.065, 0] }) }; },
  chicken(t) { const m = Math.floor((t % 4.4) / 1.1), q = Math.abs(S2(t * 11)); return { p: pose([{ hR: [-0.3, 1.62, 0.26 + 0.1 * q], hL: [0.3, 1.62, 0.26 + 0.1 * q], eR: 0.6, eL: 0.6 }, { hR: [-0.17, 1.3, 0.14], hL: [0.17, 1.3, 0.14], eR: 0.2 + 1.5 * q, eL: 0.2 + 1.5 * q, side: 0.1 * S2(t * 5) }, { pel: [0.08 * S2(t * 11), 0.72 - 0.08 * S2(t * 5), -0.08], lean: 0.42, hip: 0.35 * S2(t * 11), hR: [-0.17, 1.12, 0.3], hL: [0.17, 1.12, 0.3], eR: 1, eL: 1, fR: [-0.2, 0.065, 0], fL: [0.2, 0.065, 0] }, { hR: [-0.03 - 0.16 * q, 1.42, 0.42], hL: [0.03 + 0.16 * q, 1.42, 0.42], eR: 0.6, eL: 0.6 }][m]) }; },
  disco(t) { const u = t * 1.9, k = 0.5 + 0.5 * Math.tanh(3 * S2(u * 3.14)), b = Math.abs(S2(u * 3.14)); return { p: pose({ pel: [0.09 * (1 - 2 * k), 0.88 - 0.03 * b, 0], hip: 0.2 * (1 - 2 * k), yaw: 0.35 * (1 - 2 * k), side: 0.12 * (1 - 2 * k), hR: [0.34 - 0.85 * k, 0.88 + 1.05 * k, 0.28 - 0.1 * k], hL: [0.21, 0.98, 0.02], eL: 0.9, eR: 0.5, fR: [-0.26, 0.065, 0], fL: [0.28, 0.065 + 0.03 * k, 0.04], nod: -0.3 * k }), ry: t % 5 > 4.3 ? ((t % 5) - 4.3) / 0.7 * TAU : 0 }; },
  rocket(t) { const c = t % 5.2; if (c < 1.3) return { p: pose({ pel: [0.012 * S2(t * 60), 0.62, -0.1], lean: 0.35, hR: [-0.14, 0.95, 0.24], hL: [0.14, 0.95, 0.24], fR: [-0.13, 0.065, 0], fL: [0.13, 0.065, 0], nod: -0.4 }), fx: 0.5 }; const k = c - 1.3; if (k < 2.2) return { p: pose({ hR: [-0.05, 2.1, 0.05], hL: [0.05, 2.1, 0.05], fR: [-0.06, 0.02, 0], fL: [0.06, 0.02, 0], pR: 1.1, pL: 1.1, nod: -0.5 }), y: 5.2 * k - 2.364 * k * k, ry: k / 2.2 * TAU * 2, fx: k < 1.1 ? 2 : 0 }; return { p: mix(P.crouch, P.arms, Math.min(1, (k - 2.2) * 3)) }; },
  flex(t) { const u = t / 0.95, i = Math.floor(u), k = Math.min(1, (u - i) * 4), p = mix(FLEX[i % 4], FLEX[(i + 1) % 4], k * k * (3 - 2 * k)); p[AT.hR + 1] += 0.012 * S2(t * 26); p[AT.hL + 1] += 0.012 * S2(t * 26); return { p, ry: 0.3 * S2(t * 0.8) }; },
  helicopter(t) { const w = Math.min(t, 1.2) / 1.2, a = t * 15, h = t > 1.4 ? 0.45 + 0.15 * S2(t * 2.4) : 0, k = Math.min(1, Math.max(0, (t - 1.4) * 1.5)); return { p: pose({ hR: [-0.1 + 0.42 * Math.cos(a) * w, 1.94, 0.42 * S2(a) * w], hL: [0.4, 1.1, 0.12], fR: [-0.12, 0.065 + 0.12 * k, 0.05 * S2(t * 14)], fL: [0.14, 0.065 + 0.25 * k, -0.12 * k], pR: 0.8 * k, pL: 0.9 * k, nod: -0.35, eR: 0.3 }), y: h * k, ry: k * t * 5, fx: k ? 0.4 : 0 }; },
  bow(t) { const c = t % 3.2, k = ease01(c / 0.5) * (1 - ease01((c - 1.9) / 0.5)); return { p: pose({ pel: [0, 0.93 - 0.05 * k, -0.14 * k], lean: 1.05 * k, hR: [-0.3 + 0.36 * k, 0.95 - 0.1 * k, 0.08 + 0.24 * k], hL: [0.3 + 0.36 * k, 0.95 + 0.25 * k, 0.05 - 0.12 * k], eL: 0.6, nod: 0.25 * k, fR: [-0.13, 0.065, -0.2 * k], fL: [0.13, 0.065, 0.08 * k] }) }; },
  archer(t) { const c = t % 3.4, d = ease01((c - 0.45) / 0.75), r = ease01((c - 1.45) / 0.1), w = ease01((c - 1.95) / 0.3); return { p: pose({ pel: [0, 0.88, 0], yaw: -0.25 * d, hL: [0.6 - 0.3 * w, 1.5 - 0.55 * w, 0.24], hR: [0.42 - 0.5 * d - 0.3 * r + 0.24 * w, 1.5 + 0.04 * r + 0.2 * w, 0.26 - 0.1 * d - 0.12 * r + 0.18 * w], eR: 1.1, eL: 0.2, fR: [-0.3, 0.065, 0], fL: [0.32, 0.065, 0.04], head: 0.9, nod: -0.12 }), ry: 0.15, fx: c > 1.45 && c < 1.6 ? 1.5 : 0 }; },
  sleep(t) { const k = ease01(t / 0.45), a = S2(t * 1.9); return { p: pose({ pel: [0.03 * a, 0.92 - 0.02 * Math.abs(a), 0], side: 0.2 * k + 0.05 * a, lean: 0.06, hR: [-0.3 + 0.46 * k, 0.95 + 0.52 * k, 0.08 + 0.12 * k], hL: [0.3 - 0.02 * k, 0.95 + 0.36 * k, 0.05 + 0.1 * k], eR: 0.2, eL: 0.5, nod: 0.3 * k, head: 0.25 * k }) }; },
  wave(t) { const a = S2(t * 11), b = Math.abs(S2(t * 5.5)); return { p: pose({ pel: [-0.04, 0.92 - 0.03 * b, 0], side: 0.1 * S2(t * 5.5), hR: [-0.42 + 0.15 * a, 1.92, 0.14], hL: [0.21, 0.98, 0.02], eL: 0.9, eR: 0.5, fR: [-0.17, 0.065, 0], fL: [0.17, 0.065, 0.03], nod: -0.08 }), ry: 0.15 * S2(t * 2) }; },
  dab(t) { const u = t / 0.85, s = Math.floor(u) % 2 ? -1 : 1, k = ease01((u % 1) * 5) * (1 - ease01(((u % 1) - 0.82) * 5.5)), near = [s * 0.12 * k - s * 0.28 * (1 - k), 1.0 + 0.62 * k, 0.12 + 0.17 * k], far = [s * (0.28 + 0.38 * k), 1.0 + 0.86 * k, 0.12 - 0.08 * k]; return { p: pose({ pel: [-0.05 * s * k, 0.9 - 0.05 * k, 0], side: -0.14 * s * k, lean: 0.12 * k, yaw: 0.25 * s * k, hR: s > 0 ? near : far, hL: s > 0 ? far : near, eR: 0.7, eL: 0.7, nod: 0.55 * k, head: -0.3 * s * k, fR: [-0.24, 0.065, 0], fL: [0.24, 0.065, 0] }) }; },
  crane(t) { const c = t % 3, u = ease01(c / 0.5), j = Math.max(0, Math.min(1, (c - 1.45) / 0.55)), air = S2(j * 3.1416), f = c > 1.45 ? 1 : 0, k = f ? S2(Math.min(1, j * 1.15) * 3.1416) : 0, up = u * (1 - f); return { p: pose({ pel: [-0.05 * up, 0.93, 0], lean: -0.25 * k, hR: [-0.3 - 0.32 * u, 1.0 + 0.72 * u - 0.3 * k, 0.05], hL: [0.3 + 0.32 * u, 1.0 + 0.72 * u - 0.3 * k, 0.05], eR: 0.8, eL: 0.8, fR: [-0.1, 0.065 + 0.95 * k, 0.75 * k], pR: -0.9 * k, fL: [0.1, 0.065 + 0.5 * up + 0.2 * k, 0.2 * up - 0.12 * k], pL: 0.9 * up }), y: 0.42 * air, ry: 0.5, fx: k > 0.9 ? 1 : 0 }; },
  pushups(t) { const k = ease01(t / 0.55), a = 1.29 + 0.13 * S2((t - 0.6) * 6.5), z = (1.34 * Math.cos(a) + 0.05) / Math.sin(a), q = pose({ pel: [0, 0.95, 0], lean: 0, hR: [-0.27, 1.34, z], hL: [0.27, 1.34, z], eR: 0.9, eL: 0.9, fR: [-0.1, 0.09, 0.02], fL: [0.1, 0.09, 0.02], pR: 0.2, pL: 0.2, nod: -0.5 }); return { p: k < 1 ? mix(P.stand, q, k) : q, tip: a * k, y: 0.07 * k, x: -0.75 * k, z: -0.3 * k, ry: 1.1 }; },
  pirouette(t) { const k = ease01(t / 0.4), g = ease01((t % 3.2) / 0.4) * (1 - ease01(((t % 3.2) - 2.5) / 0.35)); return { p: pose({ pel: [0, 0.93 + 0.05 * g, 0], hR: [-0.34 + 0.24 * k, 1.1 + 0.88 * k, 0.12], hL: [0.34 - 0.24 * k, 1.1 + 0.88 * k, 0.12], eR: 1, eL: 1, fR: [-0.03 - 0.08 * (1 - g), 0.065 + 0.07 * g, 0], pR: 0.9 * g, fL: [0.12 - 0.06 * g, 0.065 + 0.45 * g, 0.03 + 0.08 * g], pL: 0.9 * g, tL: 0.8 * g, nod: -0.12 }), ry: TAU * 3 * ease01(((t % 3.2) - 0.25) / 2.4), fx: g > 0.9 ? 0.15 : 0 }; },
  drums(t) { const u = t * 5, a = Math.max(0, S2(u * 3.1416)), b = Math.max(0, -S2(u * 3.1416)), big = t % 1.6 > 1.2 ? S2(((t % 1.6) - 1.2) / 0.4 * 3.1416) : 0; return { p: pose({ pel: [0, 0.78, -0.08], lean: 0.3 - 0.18 * big, hR: [-0.2 - 0.26 * big, 1.02 + 0.24 * a + 0.72 * big, 0.42], hL: [0.2 + 0.26 * big, 1.02 + 0.24 * b + 0.72 * big, 0.42], eR: 0.6, eL: 0.6, fR: [-0.27, 0.065 + 0.05 * b, 0.12], fL: [0.27, 0.065, 0.12], nod: 0.25 * S2(u * 3.1416) - 0.3 * big }) }; },
  zombie(t) { const u = t * 1.5, a = S2(u * 3.1416), l = Math.max(0, a), r = Math.max(0, -a); return { p: pose({ pel: [0.06 * a, 0.9, 0], side: 0.16 * a, lean: 0.16, hR: [-0.24, 1.24 + 0.07 * a, 0.56], hL: [0.24, 1.22 - 0.07 * a, 0.56], eR: 0.3, eL: 0.3, fR: [-0.13, 0.065 + 0.08 * r, 0.14 * -a], fL: [0.13, 0.065 + 0.08 * l, 0.14 * a], head: 0.35, nod: 0.2 + 0.1 * a }), z: Math.min(1.2, t * 0.3), ry: 0.12 * a }; },
  lasso(t) { const c = t % 3.2, th = ease01((c - 1.9) / 0.25), pull = ease01((c - 2.3) / 0.3), a = t * 13, b = Math.abs(S2(t * 7)); return { p: pose({ pel: [0, 0.86 - 0.05 * b, -0.12 * pull], lean: 0.1 + 0.2 * th - 0.4 * pull, hR: [(-0.14 + 0.3 * Math.cos(a)) * (1 - th) - 0.1 * th, 1.98 - 0.5 * th - 0.4 * pull, (0.05 + 0.3 * S2(a)) * (1 - th) + (0.65 - 0.42 * pull) * th], hL: [0.24, 0.96 + 0.1 * pull, 0.08 + 0.26 * pull], eL: 0.8, fR: [-0.3, 0.065, 0], fL: [0.3, 0.065 + 0.03 * b, 0.05], nod: -0.1 }), y: 0.07 * b * (1 - th), ry: 0.2 }; },
  surf(t) { const a = S2(t * 2.6), b = S2(t * 5.2 + 1); return { p: pose({ pel: [0.07 * a, 0.72 + 0.04 * b, 0], side: 0.2 * a, lean: 0.2, hR: [-0.64, 1.32 - 0.22 * a, 0.12], hL: [0.64, 1.32 + 0.22 * a, 0.16], eR: 0.5, eL: 0.5, fR: [-0.38, 0.065, 0], fL: [0.4, 0.065, 0.02], head: 0.9, nod: 0 }), y: 0.05 + 0.04 * b, ry: -0.35 + 0.15 * a, tip: 0.05 * b }; },
};
export const danceAt = (id, t) => ({ x: 0, y: 0, z: 0, ry: 0, tip: 0, fx: 0, ...(DANCE[id] || DANCE.flex)(Math.max(0, t)) });
