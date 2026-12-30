// Procedural athletes: a small skeleton of points (hands, feet, hips) with limbs solved between them.
// Figures face +z. Poses are written for right-handers; left-handers are mirrored.
import * as THREE from 'three';
import { WINDUP, SWING_LEAD } from '/shared/physics.js';

const V = (a) => new THREE.Vector3(...a);
const smooth = (k) => k * k * (3 - 2 * k);
const POSES = {
  stand: { pel: [0, 0.95, 0], lean: 0.05, yaw: 0, hR: [-0.34, 0.95, 0.08], hL: [0.34, 0.95, 0.08], fR: [-0.14, 0.08, 0], fL: [0.14, 0.08, 0], bat: [0, -1, 0.2] },
  ready: { pel: [0, 0.74, -0.08], lean: 0.6, yaw: 0, hR: [-0.24, 0.62, 0.52], hL: [0.24, 0.6, 0.55], fR: [-0.36, 0.08, 0], fL: [0.36, 0.08, 0.05], bat: [0, -1, 0] },
  crouch: { pel: [0, 0.42, -0.1], lean: 0.25, yaw: 0, hR: [-0.3, 0.45, 0.1], hL: [0.06, 0.82, 0.52], fR: [-0.3, 0.08, 0.05], fL: [0.3, 0.08, 0.05], bat: [0, -1, 0] },
  set: { pel: [0, 0.94, 0], lean: 0.05, yaw: -0.5, hR: [-0.03, 1.28, 0.28], hL: [0.06, 1.3, 0.32], fR: [-0.12, 0.08, -0.02], fL: [0.14, 0.08, 0.06], bat: [0, -1, 0] },
  lift: { pel: [0, 0.96, -0.03], lean: -0.1, yaw: -1.2, hR: [-0.1, 1.42, 0.24], hL: [0.02, 1.44, 0.3], fR: [-0.05, 0.08, -0.05], fL: [0.08, 0.66, 0.34], bat: [0, -1, 0] },
  cock: { pel: [0, 0.8, 0.55], lean: 0, yaw: -1.0, hR: [-0.5, 1.72, 0.02], hL: [0.18, 1.35, 1.1], fR: [-0.05, 0.12, -0.1], fL: [0.08, 0.08, 1.25], bat: [0, -1, 0] },
  release: { pel: [0, 0.78, 0.86], lean: 0.42, yaw: 0.35, hR: [-0.45, 1.82, 1.4], hL: [0.3, 1.1, 0.95], fR: [-0.1, 0.22, 0.05], fL: [0.08, 0.08, 1.28], bat: [0, -1, 0] },
  follow: { pel: [0, 0.78, 1.0], lean: 0.95, yaw: 0.9, hR: [0.4, 0.62, 1.45], hL: [0.32, 1.0, 0.75], fR: [-0.3, 0.42, 0.55], fL: [0.08, 0.08, 1.28], bat: [0, -1, 0] },
  bat0: { pel: [-0.06, 0.82, 0], lean: 0.16, yaw: -0.3, hR: [-0.32, 1.38, 0.2], hL: [-0.25, 1.32, 0.24], fR: [-0.36, 0.08, 0], fL: [0.36, 0.08, 0.02], bat: [-0.32, 0.88, -0.22], head: 0.95 },
  batLoad: { pel: [-0.13, 0.81, 0], lean: 0.14, yaw: -0.55, hR: [-0.42, 1.44, 0.14], hL: [-0.35, 1.38, 0.18], fR: [-0.36, 0.08, 0], fL: [0.3, 0.2, 0.04], bat: [-0.15, 0.9, -0.38], head: 1.2 },
  batHit: { pel: [0.06, 0.8, 0.02], lean: 0.2, yaw: 0.75, hR: [0.04, 1.0, 0.45], hL: [0.12, 0.98, 0.42], fR: [-0.36, 0.12, 0.06], fL: [0.4, 0.08, 0.02], bat: [0.05, -0.12, 1], head: 0.2 },
  batThru: { pel: [0.08, 0.82, 0.02], lean: 0.08, yaw: 1.25, hR: [0.36, 1.25, 0.34], hL: [0.4, 1.22, 0.26], fR: [-0.32, 0.16, 0.1], fL: [0.4, 0.08, 0.02], bat: [1, 0.25, 0.25], head: 0.1 },
  batEnd: { pel: [0.08, 0.84, 0], lean: -0.05, yaw: 1.55, hR: [0.3, 1.5, 0.02], hL: [0.32, 1.44, -0.04], fR: [-0.28, 0.18, 0.12], fL: [0.4, 0.08, 0.02], bat: [-0.1, 0.25, -0.95], head: -0.1 },
  cheer: { pel: [0, 0.98, 0], lean: -0.1, yaw: 0, hR: [-0.38, 2.05, 0.05], hL: [0.38, 2.05, 0.05], fR: [-0.18, 0.08, 0], fL: [0.18, 0.08, 0], bat: [0, 1, 0] },
  sad: { pel: [0, 0.92, 0], lean: 0.4, yaw: 0, hR: [-0.25, 0.75, 0.35], hL: [0.25, 0.75, 0.35], fR: [-0.14, 0.08, 0], fL: [0.14, 0.08, 0], bat: [0, -1, 0.2] },
  grab: { pel: [0, 0.8, 0], lean: 0.2, yaw: 0.2, hR: [-0.3, 1.0, 0.3], hL: [0.25, 1.55, 0.45], fR: [-0.25, 0.08, -0.1], fL: [0.25, 0.08, 0.2], bat: [0, -1, 0] },
};
function mix(A, B, k) {
  const o = {}; for (const f in A) { const a = A[f], b = B[f] ?? a; o[f] = Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k; }
  if (o.head === undefined && B.head !== undefined) o.head = B.head * k;
  return o;
}
function keyed(keys, t) {
  if (t <= keys[0][0]) return POSES[keys[0][1]];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [a, pa] = keys[i - 1], [b, pb] = keys[i]; return mix(POSES[pa], POSES[pb], smooth((t - a) / (b - a))); }
  return POSES[keys[keys.length - 1][1]];
}
export const poseAt = (n) => POSES[n];
export const throwPose = (t) => (t > -0.22 && t < 0.12
  ? (() => { const k = (t + 0.22) / 0.34; return t < 0 ? mix(POSES.cock, POSES.release, Math.pow((t + 0.22) / 0.22, 1.7)) : mix(POSES.release, POSES.follow, k > 0 ? t / 0.12 : 0); })()
  : keyed([[-WINDUP, 'set'], [-0.72, 'lift'], [-0.22, 'cock'], [0.12, 'follow'], [0.35, 'follow'], [0.8, 'ready']], t));
export function swingPose(t, aim) { // t: seconds since the click; aim: barrel target in the figure's (unmirrored) space
  const hit = { ...POSES.batHit, bat: V(aim).sub(V([0.08, 1.0, 0.45])).normalize().toArray() };
  if (t < SWING_LEAD) return mix(POSES.batLoad, hit, Math.pow(t / SWING_LEAD, 1.3));
  if (t < 0.17) return mix(hit, POSES.batThru, (t - SWING_LEAD) / (0.17 - SWING_LEAD));
  if (t < 0.34) return mix(POSES.batThru, POSES.batEnd, smooth((t - 0.17) / 0.17));
  return POSES.batEnd;
}
export function runPose(ph, k = 1) {
  const s = Math.sin(ph), c = Math.cos(ph), up = (v) => Math.max(0, v);
  return { pel: [0, 0.88 + Math.abs(c) * 0.05, 0], lean: 0.34 * k, yaw: s * 0.25, hR: [-0.27, 1.12 + s * 0.12, 0.12 + s * 0.38], hL: [0.27, 1.12 - s * 0.12, 0.12 - s * 0.38], fR: [-0.1, 0.1 + up(c) * 0.42, -s * 0.52], fL: [0.1, 0.1 + up(-c) * 0.42, s * 0.52], bat: [0, -1, 0] };
}

const G = {
  limb: new THREE.CylinderGeometry(1, 0.82, 1, 12), ball: new THREE.SphereGeometry(1, 16, 12), cap: new THREE.SphereGeometry(1, 22, 12, 0, 6.2832, 0, 1.62),
  torso: new THREE.LatheGeometry([[0, -0.3], [0.17, -0.3], [0.185, -0.12], [0.225, 0.08], [0.245, 0.2], [0.2, 0.285], [0.08, 0.325], [0, 0.33]].map((p) => new THREE.Vector2(...p)), 20),
  hips: new THREE.SphereGeometry(0.195, 16, 10), foot: new THREE.BoxGeometry(0.125, 0.1, 0.29).translate(0, -0.03, 0.06), brim: new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20, 1, false, -1.25, 2.5),
  bat: new THREE.LatheGeometry([[0, -0.08], [0.028, -0.08], [0.03, -0.06], [0.016, -0.03], [0.015, 0.3], [0.03, 0.55], [0.038, 0.72], [0.037, 0.84], [0.025, 0.875], [0, 0.88]].map((p) => new THREE.Vector2(...p)), 16),
};
const std = (o) => new THREE.MeshStandardMaterial(o);

export class Figure {
  constructor(look, { mirror = false, bat = false, glove = false, scale = 1, number = true } = {}) {
    this.root = new THREE.Group(); this.rig = new THREE.Group(); this.root.add(this.rig); this.root.scale.setScalar(scale);
    this.mirror = mirror; this.rig.scale.x = mirror ? -1 : 1;
    const glow = new THREE.Color(look.glow), hot = new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(2.1) });
    const skin = { human: () => std({ color: look.skin, roughness: 0.65 }), android: () => std({ color: '#aab4c0', roughness: 0.28, metalness: 0.75 }), crystal: () => std({ color: look.skin, roughness: 0.12, metalness: 0.15, flatShading: true, emissive: look.skin, emissiveIntensity: 0.35 }), void: () => std({ color: '#17122a', roughness: 0.5, emissive: glow, emissiveIntensity: 0.12 }) }[look.body]();
    const shirt = std({ color: look.primary, roughness: 0.75 }), pants = std({ color: look.secondary, roughness: 0.8 }), shoe = std({ color: '#1c1a24', roughness: 0.5 }), hat = std({ color: look.primary, roughness: 0.32, metalness: 0.15 }), trim = std({ color: look.secondary, roughness: 0.4 });
    this.mats = [skin, shirt, pants, shoe, hat, trim, hot];
    const add = (g, m, p = this.rig) => { const x = new THREE.Mesh(g, m); x.castShadow = true; p.add(x); return x; };
    this.torso = new THREE.Group(); this.rig.add(this.torso); const tb = add(G.torso, shirt, this.torso); tb.scale.z = 0.72;
    const belt = add(new THREE.TorusGeometry(0.172, 0.016, 6, 24), hot, this.torso); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.74; belt.position.y = -0.27; belt.castShadow = false;
    if (number) for (const f of [-1, 1]) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.font = '900 104px "Big Shoulders Display", Impact'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.strokeStyle = 'rgba(10,8,20,.55)'; x.strokeText(look.number, 64, 70); x.fillStyle = look.secondary; x.fillText(look.number, 64, 70);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }); this.mats.push(m);
      const sz = f < 0 ? 0.26 : 0.15, n = add(new THREE.PlaneGeometry(sz, sz), m, this.torso); n.castShadow = false; n.position.set(f < 0 ? 0 : 0.08, 0.06, f * 0.178); if (f < 0) n.rotation.y = Math.PI; n.rotation.x = f < 0 ? -0.09 : -0.12; if (mirror) n.scale.x = -1; if (mirror) m.side = THREE.DoubleSide;
    }
    this.hips = add(G.hips, pants); this.hips.scale.set(1, 0.85, 0.8);
    this.head = new THREE.Group(); this.rig.add(this.head); const hd = add(G.ball, skin, this.head); hd.scale.set(0.135, 0.165, 0.15); const nk = add(G.limb, skin, this.head); nk.scale.set(0.06, 0.16, 0.06); nk.position.y = -0.17;
    const eyeM = look.body === 'human' ? std({ color: '#15121c', roughness: 0.3 }) : hot; for (const s of [-1, 1]) { const e = add(G.ball, eyeM, this.head); e.scale.set(0.02, look.body === 'human' ? 0.026 : 0.017, 0.012); e.position.set(s * 0.052, 0.0, 0.142); e.castShadow = false; }
    this.mats.push(eyeM);
    const cap = add(G.cap, hat, this.head); cap.scale.set(0.152, 0.15, 0.168); cap.position.y = 0.045;
    if (look.helmet !== 'visor') { const b = add(G.brim, trim, this.head); b.position.set(0, 0.05, 0.085); b.scale.set(0.8, 1, 1); b.rotation.x = 0.12; }
    if (look.helmet === 'visor') { const v = add(new THREE.SphereGeometry(0.168, 20, 8, 0.35, 2.45, 1.22, 0.62), new THREE.MeshStandardMaterial({ color: '#0d0b18', emissive: glow, emissiveIntensity: 0.65, roughness: 0.1, metalness: 0.6, side: THREE.DoubleSide }), this.head); v.position.y = 0.0; }
    if (look.helmet === 'horns') for (const s of [-1, 1]) { const h = add(new THREE.ConeGeometry(0.036, 0.24, 10), trim, this.head); h.position.set(s * 0.15, 0.2, 0.01); h.rotation.z = -s * 0.55; }
    if (look.helmet === 'halo') { const h = add(new THREE.TorusGeometry(0.17, 0.013, 8, 36), hot, this.head); h.position.y = 0.3; h.rotation.x = Math.PI / 2 - 0.15; h.castShadow = false; }
    if (look.helmet === 'fin') { const f = add(new THREE.CylinderGeometry(0.2, 0.2, 0.024, 24, 1, false, 0, Math.PI), hot, this.head); f.rotation.set(0, Math.PI / 2, 0); f.rotation.order = 'YXZ'; f.rotation.set(Math.PI / 2, Math.PI / 2, 0); f.position.set(0, 0.06, -0.02); f.castShadow = false; }
    const limb = (m, r) => { const x = add(G.limb, m); x.userData.r = r; return x; }, joint = (m, r) => { const x = add(G.ball, m); x.scale.setScalar(r); return x; };
    this.L = {}; for (const s of ['R', 'L']) this.L[s] = { ua: limb(shirt, 0.066), fa: limb(skin, 0.05), sh: joint(shirt, 0.083), el: joint(look.body === 'android' ? hot : skin, 0.05), ha: joint(skin, 0.058), th: limb(pants, 0.09), sn: limb(pants, 0.066), kn: joint(pants, 0.074), ft: add(G.foot, shoe) };
    if (glove) {
      const lm = std({ color: '#7a4426', roughness: 0.8 }), g = new THREE.Group(); this.mats.push(lm); this.L.L.ha.add(g); g.position.set(0, 0.5, 0.35); g.rotation.x = -0.25;
      const palm = add(G.ball, lm, g); palm.scale.set(1.75, 1.7, 0.85);
      for (let i = 0; i < 4; i++) { const f = add(new THREE.CapsuleGeometry(0.46, 1.5, 4, 8), lm, g); f.position.set((i - 1.5) * 0.78, 1.75 - Math.abs(i - 1.5) * 0.18, 0.12); f.rotation.z = -(i - 1.5) * 0.13; }
      const th = add(new THREE.CapsuleGeometry(0.5, 1.2, 4, 8), lm, g); th.position.set(-1.75, 0.55, 0.2); th.rotation.z = 0.75;
    }
    if (bat) {
      const m = { ash: std({ color: '#d9ab6a', roughness: 0.45 }), neon: new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(1.7) }), obsidian: std({ color: '#0f0d17', roughness: 0.12, metalness: 0.6 }), plasma: std({ color: '#2a2440', emissive: glow, emissiveIntensity: 1.1, roughness: 0.3 }) }[look.bat];
      this.bat = add(G.bat, m); this.mats.push(m); this.bat.scale.setScalar(1.02);
    }
    this.breath = Math.random() * 6; this.apply(POSES.stand);
  }
  apply(p, t = 0) {
    this.last = p; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.lean, p.yaw, 0, 'YXZ')), pel = V(p.pel); pel.y += Math.sin(t * 2.1 + this.breath) * 0.008;
    const up = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q).add(pel);
    this.torso.position.copy(up(0, 0.36, 0)); this.torso.quaternion.copy(q); this.hips.position.copy(pel); this.hips.rotation.set(0, p.yaw * 0.5, 0);
    this.head.position.copy(up(0, 0.86, 0.03)); this.head.rotation.set(p.lean * 0.25, p.head ?? p.yaw * 0.25, 0);
    const hy = p.yaw * 0.5, ch = Math.cos(hy), sh = Math.sin(hy);
    for (const [s, k] of [['R', -1], ['L', 1]]) {
      const L = this.L[s], a = up(k * 0.225, 0.55, 0), h = V(p['h' + s]), e = this.ik(a, h, 0.31, 0.31, new THREE.Vector3(k * 0.7, -0.8, -0.35).applyQuaternion(q));
      L.sh.position.copy(a); L.el.position.copy(e); L.ha.position.copy(h); this.span(L.ua, a, e); this.span(L.fa, e, h);
      const hp = new THREE.Vector3(k * 0.1 * ch, -0.04, -k * 0.1 * sh).add(pel), f = V(p['f' + s]), kn = this.ik(hp, f, 0.47, 0.46, new THREE.Vector3(k * 0.25 + sh, 0.1, ch));
      L.kn.position.copy(kn); L.ft.position.copy(f); L.ft.rotation.set(Math.max(0, (f.y - 0.1) * 1.2), s === 'L' && p.pel[2] > 0.3 ? 0 : hy * 0.6, 0); this.span(L.th, hp, kn); this.span(L.sn, kn, f);
    }
    if (this.bat) { this.bat.position.copy(this.L.R.ha.position).lerp(this.L.L.ha.position, 0.5); this.bat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(p.bat).normalize()); }
  }
  ik(a, b, l1, l2, pole) { // two-bone solve; also pulls b back within reach
    const d = b.clone().sub(a); let n = d.length(); const max = l1 + l2 - 0.004; if (n > max) { b.copy(a).addScaledVector(d, max / n); d.copy(b).sub(a); n = max; } d.divideScalar(n || 1);
    const x = (l1 * l1 - l2 * l2 + n * n) / (2 * n || 1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); pole.addScaledVector(d, -pole.dot(d)).normalize();
    return a.clone().addScaledVector(d, x).addScaledVector(pole, h);
  }
  span(m, a, b) { const d = b.clone().sub(a), n = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(m.userData.r, n, m.userData.r); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.divideScalar(n || 1)); }
  handWorld(s, out) { return this.L[s].ha.getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); this.mats.forEach((m) => { m.map?.dispose(); m.dispose(); }); }
}
