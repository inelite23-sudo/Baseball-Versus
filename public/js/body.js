// Builds athlete geometry: anatomy is described as blended rounded shapes, then turned into one smooth
// skin and bound to a skeleton. Shapes are shared by every player; colours and details are per player.
import * as THREE from 'three';

const { min, max, abs, hypot, sqrt } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz); return k1 < 1e-6 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
// tapered capsule between A and B
const cap = (x, y, z, A, B, ra, rb) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h); };

// ---- rest skeleton (metres, facing +z, left side positive x) ----
export const UPPER = 0.29, FORE = 0.265, THIGH = 0.45, SHIN = 0.43, HAND = 0.075;
export const REST = (() => {
  const D = [0.7071, -0.7071, 0], sh = [0.19, 1.475, -0.01], el = sh.map((v, i) => v + D[i] * UPPER), wr = el.map((v, i) => v + D[i] * FORE);
  return { pelvis: [0, 0.97, 0], spine: [0, 1.09, 0], chest: [0, 1.25, 0], neck: [0, 1.53, -0.015], head: [0, 1.63, 0.005], sh, el, wr, hip: [0.095, 0.94, 0], knee: [0.105, 0.49, 0.005], ankle: [0.11, 0.06, -0.01], armDir: D };
})();
const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

function bodyDist(px, y, z) {
  const R = REST, x = hypot(px, 0.013); let d;
  // torso under a jersey
  d = ell(x, y, z, 0, 1.33, 0.0, 0.178, 0.215, 0.122);                       // rib cage
  d = smin(d, ell(x, y, z, 0.08, 1.375, 0.06, 0.092, 0.08, 0.056), 0.075);   // chest muscles
  d = smin(d, ell(x, y, z, 0.1, 1.33, -0.048, 0.085, 0.15, 0.07), 0.07);      // back
  d = smin(d, ell(x, y, z, 0, 1.12, 0.006, 0.166, 0.19, 0.119), 0.09);        // waist
  d = smin(d, cap(x, y, z, [0.02, 1.525, -0.03], [0.175, 1.485, -0.015], 0.052, 0.05), 0.055); // shoulders line
  d = smin(d, ell(x, y, z, 0.19, 1.466, -0.008, 0.062, 0.068, 0.064), 0.06);  // deltoid
  d = smax(d, -(y - 0.985), 0.012);                                           // jersey tucks in at the belt
  // trousers
  let p = ell(x, y, z, 0, 0.965, 0, 0.158, 0.1, 0.112);
  p = smin(p, ell(x, y, z, 0.072, 0.925, -0.052, 0.088, 0.1, 0.082), 0.05);
  p = smin(p, cap(x, y, z, [0.093, 0.9, 0.004], [0.104, 0.52, 0.01], 0.097, 0.069), 0.045);
  p = smin(p, ell(x, y, z, 0.103, 0.735, 0.024, 0.081, 0.19, 0.078), 0.06);
  p = smin(p, cap(x, y, z, [0.104, 0.52, 0.012], [0.11, 0.315, -0.012], 0.072, 0.065), 0.05);
  p = smin(p, ell(x, y, z, 0.108, 0.35, -0.014, 0.07, 0.05, 0.072), 0.03); // blousing below the knee
  d = smin(d, p, 0.012);
  // socks and calves
  let c = cap(x, y, z, [0.108, 0.4, -0.012], [0.11, 0.09, -0.012], 0.052, 0.037); c = smin(c, ell(x, y, z, 0.111, 0.31, -0.035, 0.05, 0.1, 0.05), 0.03); d = min(d, c);
  // sleeve, then bare arm
  const s1 = lerp3(R.sh, R.el, 0.74); d = smin(d, cap(x, y, z, R.sh, s1, 0.06, 0.063), 0.06);
  let a = cap(x, y, z, lerp3(R.sh, R.el, 0.3), R.el, 0.049, 0.04); a = smin(a, cap(x, y, z, R.el, lerp3(R.el, R.wr, 0.35), 0.043, 0.047), 0.03); a = smin(a, cap(x, y, z, lerp3(R.el, R.wr, 0.3), lerp3(R.el, R.wr, 1.08), 0.045, 0.029), 0.03); d = min(d, a);
  // neck
  d = smin(d, cap(x, y, z, [0, 1.5, -0.022], [0, 1.67, 0.0], 0.058, 0.054), 0.03);
  return d;
}

export const BONES = ['pelvis', 'spine', 'chest', 'neck', 'uaL', 'elL', 'faL', 'thL', 'knL', 'snL', 'uaR', 'elR', 'faR', 'thR', 'knR', 'snR'];
function weigh(px, y, z) { // four bone weights plus region info for the uniform shader
  const w = new Float32Array(BONES.length), R = REST, x = abs(px), D = R.armDir, o = px >= 0 ? 4 : 10, q = px >= 0 ? 10 : 4;
  const t = (x - R.sh[0]) * D[0] + (y - R.sh[1]) * D[1], perp = hypot(x - R.sh[0] - D[0] * t, y - R.sh[1] - D[1] * t, z - R.sh[2]);
  const arm = ss(-0.05, 0.075, t) * ss(0.17, 0.085, perp), leg = ss(R.hip[1] + 0.03, R.hip[1] - 0.13, y) * (1 - arm), rest = 1 - arm - leg;
  const joint = (v, at, r, A, H, B, m) => { const k = (v - at) / r; const h = max(0, 1 - abs(k)); const b = ss(-1, 1, k); w[H] += m * h * 0.7; w[A] += m * (1 - b) * (1 - h * 0.7); w[B] += m * b * (1 - h * 0.7); };
  if (arm > 0) joint(t, UPPER, 0.075, o, o + 1, o + 2, arm);
  if (leg > 0) { const s = ss(-0.035, 0.035, px >= 0 ? x : -x), side = px >= 0 ? s : 1 - s; joint(R.knee[1] - y, 0, 0.09, o + 3, o + 4, o + 5, leg * side); joint(R.knee[1] - y, 0, 0.09, q + 3, q + 4, q + 5, leg * (1 - side)); }
  const a = ss(1.0, 1.1, y), b = ss(1.13, 1.28, y), n = ss(1.52, 1.6, y) * ss(0.12, 0.07, x); w[0] += rest * (1 - a); w[1] += rest * a * (1 - b); w[2] += rest * a * b * (1 - n); w[3] += rest * a * b * n;
  const top = [...w.keys()].sort((i, j) => w[j] - w[i]).slice(0, 4), sum = top.reduce((s, i) => s + w[i], 0);
  const bare = perp < 0.09 && t > 0.15; // part: 0 torso, 1 arm, 2 leg, 3 neck
  return { i: top, w: top.map((i) => w[i] / sum), part: y > 1.545 && x < 0.075 ? 3 : bare || arm > 0.5 ? 1 : y < 0.985 ? 2 : 0, along: t / (UPPER + FORE) };
}

// ---- naive surface nets: turns a distance field into a smooth mesh ----
function skin(dist, lo, hi, h) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), [nx, ny, nz] = n, f = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => i + nx * (j + ny * k), pos = [], idx = [];
  // blocks far from the surface are filled with their centre value, which skips most of the work
  const B = 4, far = B * h * 1.5; for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = dist(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h), skip = abs(c) > far;
    for (let r = k; r < min(k + B, nz); r++) for (let q = j; q < min(j + B, ny); q++) for (let p = i; p < min(i + B, nx); p++) f[at(p, q, r)] = skip ? c : dist(lo[0] + p * h, lo[1] + q * h, lo[2] + r * h);
  }
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { v[c] = f[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, q = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + t * ((b & 1) - (a & 1)); y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); q++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / q) * h, lo[1] + (j + y / q) * h, lo[2] + (k + z / q) * h);
  }
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = f[at(i, j, k)] < 0;
    if (s !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const nor = new Float32Array(pos.length), e = h * 0.6;
  for (let r = 0; r < 2; r++) for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], q = h * 0.25, d = dist(x, y, z), a = dist(x + q, y, z) - dist(x - q, y, z), b = dist(x, y + q, z) - dist(x, y - q, z), c = dist(x, y, z + q) - dist(x, y, z - q), l = a * a + b * b + c * c; if (l < q * q * 0.4) continue; if (abs(x) < h) pos[i] = x * 0.9; const k = clamp((d * 2 * q) / l, -h / sqrt(l), h / sqrt(l)) * 0.9; if (abs(x) >= h) pos[i] -= a * k; pos[i + 1] -= b * k; pos[i + 2] -= c * k; } // settle each point onto the real surface
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], a = dist(x + e, y, z) - dist(x - e, y, z), b = dist(x, y + e, z) - dist(x, y - e, z), c = dist(x, y, z + e) - dist(x, y, z - e), l = hypot(a, b, c) || 1; nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('rest', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

const cache = {}; const once = (k, f) => (cache[k] ??= f());
export const bodyGeo = (fine) => once('body' + fine, () => {
  const g = skin(bodyDist, [-0.66, 0.05, -0.2], [0.66, 1.68, 0.2], fine ? 0.0115 : 0.0185), p = g.attributes.position, n = p.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4), P = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const r = weigh(p.getX(i), p.getY(i), p.getZ(i)); I.set(r.i, i * 4); W.set(r.w, i * 4); P[i * 2] = r.part; P[i * 2 + 1] = r.along; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setAttribute('part', new THREE.BufferAttribute(P, 2)); return g;
});

// Head: origin at the skull centre, face toward +z.
export const headGeo = (fine) => once('head' + fine, () => skin((px, y, z) => {
  const x = abs(px); let d = ell(x, y, z, 0, 0.032, -0.012, 0.079, 0.094, 0.097);              // skull
  d = smin(d, ell(x, y, z, 0, -0.042, 0.026, 0.062, 0.066, 0.064), 0.055);                       // jaw
  d = smin(d, ell(x, y, z, 0.041, -0.026, 0.052, 0.028, 0.025, 0.026), 0.04);                      // cheekbones
  d = smin(d, ell(x, y, z, 0.03, 0.033, 0.073, 0.03, 0.0085, 0.013), 0.026);                      // brow
  d = smin(d, ell(x, y, z, 0, -0.094, 0.062, 0.025, 0.018, 0.02), 0.035);                      // chin
  d = smax(d, -ell(x, y, z, 0.031, 0.008, 0.095, 0.0185, 0.0115, 0.017), 0.014);                 // eye sockets
  d = smin(d, cap(x, y, z, [0, 0.014, 0.083], [0, -0.026, 0.1], 0.007, 0.0112), 0.016);      // nose
  d = smin(d, ell(x, y, z, 0.0125, -0.032, 0.093, 0.0085, 0.0075, 0.01), 0.008);
  d = smin(d, ell(x, y, z, 0, -0.0585, 0.0865, 0.025, 0.0062, 0.0085), 0.009);                 // lips
  d = smin(d, ell(x, y, z, 0, -0.0705, 0.085, 0.0205, 0.0068, 0.0085), 0.009);
  d = smax(d, -ell(x, y, z, 0, -0.0645, 0.097, 0.024, 0.0014, 0.006), 0.003);
  let e = ell(x, y, z, 0.081, -0.004, -0.01, 0.011, 0.028, 0.0175); e = smax(e, -ell(x, y, z, 0.093, -0.002, -0.004, 0.008, 0.02, 0.011), 0.006); d = smin(d, e, 0.012); // ears
  return smin(d, cap(x, y, z, [0, -0.06, -0.02], [0, -0.15, -0.03], 0.055, 0.056), 0.03);
}, [-0.105, -0.15, -0.125], [0.105, 0.14, 0.135], fine ? 0.0042 : 0.0085));

// Hand curled around a handle that runs along x through the origin. Forearm arrives from +y.
export const fistGeo = () => once('fist', () => skin((x, y, z) => {
  let d = ell(x, y, z, 0, 0.036, -0.024, 0.041, 0.044, 0.018);
  for (let i = 0; i < 4; i++) { const c = (i - 1.5) * 0.0205, r = 0.0106 - abs(i - 1.2) * 0.0007; let f = cap(x, y, z, [c, 0.006, -0.03], [c, -0.026, -0.018], r, r); f = smin(f, cap(x, y, z, [c, -0.026, -0.018], [c, -0.026, 0.014], r, r * 0.95), 0.006); f = smin(f, cap(x, y, z, [c, -0.026, 0.014], [c, 0.0, 0.026], r * 0.95, r * 0.88), 0.006); d = smin(d, f, 0.006); }
  let t = cap(x, y, z, [0.036, 0.05, -0.012], [0.041, 0.018, 0.016], 0.013, 0.0115); t = smin(t, cap(x, y, z, [0.041, 0.018, 0.016], [0.018, -0.004, 0.033], 0.011, 0.009), 0.006); d = smin(d, t, 0.01);
  return smin(d, cap(x, y, z, [0, 0.06, -0.018], [0, 0.1, -0.012], 0.03, 0.028), 0.02);
}, [-0.06, -0.045, -0.05], [0.066, 0.11, 0.05], 0.0045));

export const shoeGeo = () => once('shoe', () => skin((x, y, z) => { // origin at the ankle
  let d = cap(x, y, z, [0, -0.028, -0.04], [0.004, -0.036, 0.13], 0.04, 0.03); d = smin(d, ell(x, y, z, 0.004, -0.03, 0.115, 0.047, 0.034, 0.07), 0.03); d = smin(d, cap(x, y, z, [0, 0.03, -0.012], [0, -0.01, 0.03], 0.047, 0.042), 0.04);
  return smax(d, -(y + 0.058), 0.006);
}, [-0.07, -0.075, -0.1], [0.07, 0.09, 0.21], 0.0085));

export const gloveGeo = () => once('glove', () => skin((x, y, z) => { // palm faces +z, fingers up, thumb toward -x
  let d = ell(x, y, z, 0, 0.02, 0, 0.085, 0.085, 0.034);
  for (let i = 0; i < 4; i++) { const c = 0.082 - i * 0.041; d = smin(d, cap(x, y, z, [c * 0.8, 0.05, -0.002], [c * 1.12, 0.17 - abs(i - 1.6) * 0.014, 0.045], 0.029, 0.021), 0.016); }
  d = smin(d, cap(x, y, z, [-0.055, 0.0, 0.004], [-0.118, 0.105, 0.052], 0.032, 0.022), 0.02);
  d = smin(d, cap(x, y, z, [-0.07, 0.085, 0.032], [-0.045, 0.135, 0.04], 0.018, 0.018), 0.02); d = smin(d, cap(x, y, z, [0, -0.03, -0.004], [0, -0.075, -0.004], 0.055, 0.044), 0.03);
  return smax(d, -ell(x, y, z, 0.0, 0.055, 0.062, 0.062, 0.068, 0.044), 0.02);
}, [-0.16, -0.13, -0.05], [0.13, 0.21, 0.09], 0.0085));
