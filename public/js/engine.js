// Renders the park, the athletes and the ball. It only draws; the server decides what happens.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MAPS, PITCHES, HITTER_TYPES, statsFor } from '/shared/data.js';
import { BASES, WINDUP, SWING_LEAD, MOUND_Z, pitchPos, simulateHit, fielderSpots, homeToFirst } from '/shared/physics.js';
import { buildMap } from './maps.js';
import { Figure, poseAt, throwPose, swingPose, runPose } from './figure.js';
import { sfx, crowd } from './audio.js';

const v3 = (a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TRAIL = 26;
const FIREWORKS = ['#ffcf5a', '#ff5a7a', '#5ae0ff', '#a87aff', '#7affa0'];

export class Engine {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.cam = new THREE.PerspectiveCamera(42, 1, 0.1, 4000); this.eye = new THREE.Vector3(0, 9, 26); this.look = new THREE.Vector3(0, 6, -40); this.fov = 48; this.shake = 0;
    this.composer = new EffectComposer(this.r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.pass = new RenderPass(new THREE.Scene(), this.cam); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.55, 0.92);
    this.composer.addPass(this.pass); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.time = 0; this.mode = 'menu'; this.field = []; this.runners = []; this.actors = new THREE.Group();
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.037, 20, 14), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.55, roughness: 0.5, transparent: true })); this.ball.castShadow = true;
    this.trail = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }), TRAIL); this.trail.frustumCulled = false; this.trailCol = new THREE.Color(); this.hist = [];
    this.sparks = this.makeSparks(1400); this.actors.add(this.ball, this.trail, this.sparks.pts); this.ball.visible = false;
    this.setQuality(localStorage.getItem('bv-quality') || 'high'); addEventListener('resize', () => this.resize());
  }
  setQuality(q) { this.quality = q; localStorage.setItem('bv-quality', q); this.bloom.enabled = q !== 'low'; this.r.shadowMap.enabled = q !== 'low'; this.map?.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); this.resize(); }
  resize() { const w = innerWidth || 1280, h = innerHeight || 720, p = Math.min(devicePixelRatio || 1, { low: 0.75, medium: 1, high: 1.5 }[this.quality]); this.r.setPixelRatio(p); this.r.setSize(w, h, false); this.composer.setPixelRatio(p); this.composer.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  now() { return performance.now() / 1000; }

  setMap(id) {
    if (this.map?.id === id) return; const old = this.map;
    this.map = buildMap(id); this.map.scene.add(this.actors); this.pass.scene = this.map.scene; old?.dispose(); if (this.names) this.map.park.drawBoard(this.names, this.state);
  }
  setMode(m, snap) { this.mode = m; if (snap) this.snap = true; }

  // ---- cast ----
  clearCast() { for (const f of [this.pitcher, this.batter, this.catcher, this.show, ...this.field, ...this.runners]) f?.dispose(); this.pitcher = this.batter = this.catcher = this.show = null; this.field = []; this.runners = []; this.ball.visible = false; this.trail.count = 0; this.p = this.play = null; }
  setCast(players, state) {
    this.clearCast(); this.state = state; this.players = players; this.names = players.map((p) => p.name); const P = players[state.pitcher], B = players[1 - state.pitcher], put = (f, x, y, z, ry = 0) => { f.root.position.set(x, y, z); f.root.rotation.y = ry; this.actors.add(f.root); return f; };
    this.pHand = P.look.throws; this.bSide = B.look.bats === 'L' ? 1 : -1; this.speed = statsFor(HITTER_TYPES, B.hitter).speed;
    this.pitcher = put(new Figure(P.look, { mirror: this.pHand === 'L', glove: true, scale: 1.02 }), 0, 0.24, MOUND_Z);
    this.batter = put(new Figure(B.look, { mirror: B.look.bats === 'L', bat: true, scale: 1.02 }), this.bSide * 0.95, 0, 0, -this.bSide * Math.PI / 2);
    const mate = { ...P.look }, spots = fielderSpots(MAPS[this.map.id]); this.catcher = put(new Figure({ ...mate, helmet: 'visor', number: 2 }, { glove: true }), 0, 0, 1.75, Math.PI);
    this.spots = spots; this.field = spots.slice(2).map((s, i) => { const f = put(new Figure({ ...mate, helmet: 'cap', body: mate.body, number: 3 + i }, { glove: true }), s.x, 0, s.z); f.root.lookAt(0, 0, 0); f.home = s; return f; });
    this.runners = [0, 1, 2, 3].map(() => { const f = put(new Figure(B.look, { number: true }), 0, 0, 0); f.root.visible = false; return f; }); this.placeRunners(state.bases); this.map.park.drawBoard(this.names, state);
  }
  setState(s) { this.state = s; this.map.park.drawBoard(this.names, s); }
  placeRunners(b) { this.runners.forEach((f, i) => { f.run = null; f.root.visible = i > 0 && b[i - 1]; if (i > 0) { const a = BASES[i], c = BASES[(i + 1) % 4], k = 0.09; f.root.position.set(a[0] + (c[0] - a[0]) * k, 0, a[1] + (c[1] - a[1]) * k); f.root.lookAt(0, 0, MOUND_Z); } }); }
  showcase(look, role) { // locker room preview
    this.clearCast(); const L = role === 'pitcher'; this.show = new Figure(look, { mirror: L ? look.throws === 'L' : look.bats === 'L', bat: !L, glove: L }); this.show.role = role; this.show.root.position.set(0, 0.25, MOUND_Z); this.actors.add(this.show.root); this.showT = this.now();
  }

  // ---- pitch / swing / result ----
  resetPitch(state) { this.p = null; this.play = null; this.sw = null; this.hist = []; this.ball.visible = false; this.trail.count = 0; this.batter && (this.batter.root.visible = true); this.field.forEach((f) => { f.root.position.set(f.home.x, 0, f.home.z); f.root.lookAt(0, 0, 0); f.job = null; }); this.mood = null; if (state) { this.setState(state); this.placeRunners(state.bases); } }
  startPitch(m, batting) { const p = m.pitch; this.p = { ...p, t0: this.now() + WINDUP + m.hold, read: m.read, batting, slow: m.sigH === 'sharpshooter', warp: m.sigH === 'comet' }; this.sw = null; this.play = null; this.hist = []; this.whooshed = false; this.caught = false; }
  pitchT() { return this.p ? this.now() - this.p.t0 : -9; }
  doSwing(t, x, y, power) { this.sw = { t, x, y, power }; sfx.swing(); }
  result(m) {
    if (m.swing && !this.sw) this.doSwing(m.swing.t, m.swing.x, m.swing.y, m.swing.power);
    this.res = m; if (!m.hit) { if (m.moves) this.sendRunners(m.moves, null); return; }
    const contact = m.swing.t + SWING_LEAD, t = Math.max(contact, this.pitchT()), from = pitchPos(this.p, Math.min(contact, this.p.T + 0.03));
    this.play = { m, at: this.p.t0 + t, sim: simulateHit(m.hit, MAPS[this.map.id]), from, begun: false, col: m.play?.result === 'HR' ? '#ffcf5a' : '#fff2d8' };
  }
  begin() {
    const { m } = this.play; this.play.begun = true; const hard = clamp((m.hit.ev - 25) / 25, 0, 1); sfx.crack(0.4 + hard * 0.6); this.shake = 0.05 + hard * 0.22; this.hist = [];
    this.burst(this.play.from, 40 + hard * 90, 3 + hard * 9, [this.players[1 - this.state0.pitcher].look.glow, '#fff', '#ffcf7a'], 0.6);
    if (m.kind !== 'play') return; this.setMode('play'); const pl = m.play; crowd(pl.result === 'HR' ? 1 : pl.bases ? 0.5 : 0.25); this.map.park.cheer(pl.result === 'HR' ? 2.2 : pl.bases ? 1.1 : 0.5);
    this.sendRunners(m.moves, pl); if (pl.who >= 2) { const f = this.field[pl.who - 2]; f.job = { x: pl.at[0], z: pl.at[2], t: pl.time }; }
    if (pl.throwTo && pl.arrive) { const b = BASES[pl.throwTo], c = this.field.filter((f, i) => i + 2 !== pl.who).sort((p, q) => Math.hypot(p.home.x - b[0], p.home.z - b[1]) - Math.hypot(q.home.x - b[0], q.home.z - b[1]))[0]; c.job = { x: b[0], z: b[1], t: Math.min(pl.arrive - 0.15, 2.2), cover: true }; }
  }
  sendRunners(moves, pl) {
    const h1 = homeToFirst(this.speed) * (this.p?.warp ? 0.62 : 1), t0 = this.now(); let bat = false;
    for (const [from, to] of moves) {
      const f = this.runners[from]; if (from === 0) bat = true;
      if (to === from) continue; const out = to < 0, end = out ? from + 1 : to; if (out && from === 0 && pl && !pl.ground) { bat = false; continue; }
      f.run = { from, to: end, t0: t0 + (from ? 0.05 : 0.3), per: pl ? (pl.result === 'HR' ? h1 * 0.5 : h1 * 0.93) : 1.6, out, end: out ? (pl?.arrive ?? 9) + 0.3 : 0 }; f.root.visible = true;
    }
    if (bat) this.hideBat = t0 + 0.34;
  }

  // ---- particles ----
  makeSparks(n) {
    const pos = new Float32Array(n * 3).fill(-999), col = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 color;varying vec3 c;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(90./-m.z,2.,26.);}', fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c*2.2,smoothstep(.5,.05,d)*min(1.,max(c.r,max(c.g,c.b))*3.));}' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; return { pts, pos, col, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), base: new Float32Array(n * 3), i: 0, n };
  }
  burst(p, count, speed, colors, life = 1) {
    const s = this.sparks, c = colors.map((x) => new THREE.Color(x)); for (let k = 0; k < count; k++) { const i = s.i = (s.i + 1) % s.n, a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), v = speed * (0.35 + Math.random() * 0.65); s.pos.set(p, i * 3); s.vel.set([Math.cos(a) * q * v, u * v, Math.sin(a) * q * v], i * 3); s.life[i] = s.max[i] = life * (0.5 + Math.random() * 0.7); c[k % c.length].toArray(s.base, i * 3); }
  }
  stepSparks(dt) {
    const s = this.sparks; for (let i = 0; i < s.n; i++) { if (s.life[i] <= 0) continue; s.life[i] -= dt; const j = i * 3, k = Math.max(0, s.life[i] / s.max[i]); s.vel[j + 1] -= 5 * dt; for (let a = 0; a < 3; a++) { s.vel[j + a] *= 1 - 0.9 * dt; s.pos[j + a] += s.vel[j + a] * dt; s.col[j + a] = s.base[j + a] * k; } if (s.life[i] <= 0) s.pos[j + 1] = -999; }
    s.pts.geometry.attributes.position.needsUpdate = s.pts.geometry.attributes.color.needsUpdate = true;
  }

  // ---- frame ----
  frame(realDt) {
    const dt = Math.min(realDt, 0.05), t = (this.time += dt), now = this.now(); if (!this.map) return;
    this.map.update(t, dt); this.stepSparks(dt); this.state0 = this.state; if (this.pitcher) this.stepGame(now, t, dt); if (this.show) this.stepShow(now, t);
    this.stepCamera(now, t, dt); this.composer.render(dt);
  }
  stepShow(now, t) { const s = this.show, c = (now - this.showT) % 5; s.root.rotation.y = 0.35 + Math.sin(t * 0.4) * 0.5 + (s.role === 'pitcher' ? 0 : (s.mirror ? 0.9 : -0.9)); s.apply(s.role === 'pitcher' ? (c > 3 ? throwPose(c - 3 - WINDUP) : poseAt('set')) : c > 3.6 && c < 4.6 ? swingPose(c - 3.6, [0, 0.8, 1]) : poseAt('bat0'), t); }
  stepGame(now, t, dt) {
    const p = this.p, pt = this.pitchT(), pos = this.ball.position; let show = false;
    this.pitcher.apply(p ? throwPose(pt) : this.mood?.pitcher || poseAt('set'), t);
    // batter
    const st = this.sw ? pt - this.sw.t : -1; let bp = this.mood?.batter || poseAt('bat0');
    if (this.sw && st >= 0) { const s = this.bSide, aim = [0, this.sw.y / 1.02, (this.sw.x * -s + 0.95) / 1.02]; bp = swingPose(st, aim); }
    else if (p && pt > -0.35) bp = poseAt('batLoad'); this.batPose = this.blend(this.batPose, bp, this.sw ? 1 : Math.min(1, dt * 9)); this.batter.apply(this.batPose, t);
    if (this.hideBat && now > this.hideBat) { this.batter.root.visible = false; this.hideBat = 0; }
    this.catcher.root.visible = this.mode !== 'bat'; this.catcher.apply(poseAt('crouch'), t);
    // ball
    if (this.play && now >= this.play.at) {
      if (!this.play.begun) this.begin(); const P = this.play, pl = P.m.play, h = now - P.at, i = h / P.sim.DT, last = P.sim.pts.length - 1; show = true;
      const at = (k) => { const a = P.sim.pts[Math.min(last, Math.floor(k))], b = P.sim.pts[Math.min(last, Math.floor(k) + 1)], f = k % 1, w = Math.max(0, 1 - k / 12); return [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * f + (P.from[q] - P.sim.pts[0][q]) * w); };
      if (pl && pl.by && h > pl.time) {
        const go = pl.time + 0.4, b = pl.throwTo && BASES[pl.throwTo]; if (b && h > go) { const k = clamp((h - go) / Math.max(0.2, pl.arrive - go), 0, 1), D = Math.hypot(b[0] - pl.at[0], b[1] - pl.at[2]); pos.set(pl.at[0] + (b[0] - pl.at[0]) * k, 1.4 + Math.sin(k * Math.PI) * D * 0.045, pl.at[2] + (b[1] - pl.at[2]) * k); if (k >= 1 && !P.thud) { P.thud = 1; sfx.mitt(); } }
        else { pos.set(pl.at[0], 1.3, pl.at[2]); if (!P.grab) { P.grab = 1; sfx.mitt(); } }
      } else pos.set(...at(i));
      if (pl?.result === 'HR' && h > pl.time * 0.72) { P.fw = P.fw || 0; if (now > P.fw) { P.fw = now + 0.22; const F = MAPS[this.map.id].fence, a = (Math.random() - 0.5) * 1.3; this.burst([Math.sin(a) * F, 28 + Math.random() * 34, -Math.cos(a) * F], 110, 22, [FIREWORKS[Math.floor(Math.random() * 5)], '#fff'], 1.7); } }
      this.drawTrail(pos, new THREE.Color(P.col), 0.05 + clamp(-pos.z / 100, 0, 1) * 0.28); this.ball.scale.setScalar(1 + clamp((-pos.z - 5) / 25, 0, 5)); this.ball.material.opacity = 1;
    } else if (p && pt < p.T + 0.13) {
      show = true; this.ball.scale.setScalar(1.15); let op = 1;
      if (pt < 0) { this.pitcher.handWorld('R', pos); this.trail.count = 0; if (pt < -0.05 && !p.batting) show = true; }
      else {
        if (!this.whooshed) { this.whooshed = true; sfx.whoosh(p.mph); if (p.fire) this.shake = 0.06; }
        const held = this.sw && !this.res ? Math.min(pt, p.T + 0.02) : pt; pos.set(...pitchPos(p, held)); const k = pt / p.T;
        if (p.ghost) op = clamp(Math.abs(k - 0.5) * 9 - 2, p.batting ? 0 : 0.18, 1);
        const known = k > p.read || !p.batting; this.trailCol.set(p.fire ? '#ff6a1a' : known ? PITCHES[p.type].color : '#ffffff'); this.pitchTrail(p, held, op, p.fire ? 2.2 : 1);
        if (p.fire && Math.random() < 0.7) this.burst(pos.toArray(), 3, 1.2, ['#ff7a1a', '#ffd23d'], 0.35);
      } this.ball.material.opacity = op;
    } else if (p && !this.caught && pt >= p.T + 0.13) { this.caught = true; this.trail.count = 0; if (!this.res?.hit) sfx.mitt(); }
    else if (this.play === null) this.trail.count = 0;
    this.ball.visible = show;
    // fielders
    const hit = this.play?.begun && this.play.m.kind === 'play', h = hit ? now - this.play.at : 0;
    this.field.forEach((f, i) => {
      const o = f.root.position; let tx = f.home.x, tz = f.home.z, go = 0, pose = p ? 'ready' : 'stand';
      if (hit && f.job) { const k = clamp((h - 0.25) / Math.max(0.3, f.job.t - 0.25), 0, 1); tx += (f.job.x - tx) * k; tz += (f.job.z - tz) * k; go = k > 0 && k < 1; if (k >= 1) pose = 'grab'; }
      else if (hit && h > 0.4) { const k = Math.min(1, (h - 0.4) / 3) * 0.12; tx += (pos.x - tx) * k; tz += (pos.z - tz) * k; go = h < 2; }
      o.set(tx, 0, tz); if (hit) f.root.lookAt(go && f.job ? f.job.x : pos.x, 0, go && f.job ? f.job.z : pos.z); f.apply(go ? runPose(t * 13 + i, 1) : poseAt(this.mood && !hit ? this.mood.field || pose : pose), t);
    });
    // runners
    this.runners.forEach((f, i) => {
      if (!f.root.visible) return; const r = f.run; if (!r) return f.apply(poseAt(p ? 'ready' : 'stand'), t);
      const k = Math.max(0, now - r.t0) / r.per, q = Math.min(r.to, r.from + k), a = Math.floor(Math.min(q, r.to - 1e-4)), A = BASES[a % 4], B = BASES[(a + 1) % 4], u = q - a; f.root.position.set(A[0] + (B[0] - A[0]) * u, 0, A[1] + (B[1] - A[1]) * u); f.root.lookAt(B[0], 0, B[1]);
      const done = q >= r.to; if (this.p?.warp && !done && i === 0 && Math.random() < 0.6) this.burst([f.root.position.x, 0.8, f.root.position.z], 4, 1.5, [this.players[1 - this.state.pitcher].look.glow], 0.5);
      f.apply(done ? poseAt(r.to >= 4 ? 'cheer' : 'stand') : runPose(t * 15 + i), t); if ((r.out && this.play && now - this.play.at > r.end) || (done && r.to >= 4 && now - r.t0 > r.per * (r.to - r.from) + 1)) f.root.visible = false;
    });
  }
  blend(a, b, k) { if (!a || k >= 1) return b; const o = {}; for (const f in b) o[f] = Array.isArray(b[f]) ? b[f].map((v, i) => a[f][i] + (v - a[f][i]) * k) : (a[f] ?? b[f]) + (b[f] - (a[f] ?? b[f])) * k; return o; }
  pitchTrail(p, t, op, size) { const M = new THREE.Matrix4(), q = [0, 0, 0]; let n = 0; for (let i = 1; i <= TRAIL; i++) { const s = t - i * 0.009; if (s < 0) break; pitchPos(p, s, q); const r = 0.034 * size * (1 - i / TRAIL) * (p.ghost ? op : 1); M.makeScale(r, r, r).setPosition(q[0], q[1], q[2]); this.trail.setMatrixAt(n, M); this.trail.setColorAt(n, this.trailCol); n++; } this.flush(n); }
  drawTrail(pos, col, size) { this.hist.unshift(pos.clone()); if (this.hist.length > TRAIL) this.hist.pop(); const M = new THREE.Matrix4(); this.hist.forEach((h, i) => { const r = size * (1 - i / TRAIL); M.makeScale(r, r, r).setPosition(h); this.trail.setMatrixAt(i, M); this.trail.setColorAt(i, col); }); this.flush(this.hist.length); }
  flush(n) { this.trail.count = n; this.trail.instanceMatrix.needsUpdate = true; if (this.trail.instanceColor) this.trail.instanceColor.needsUpdate = true; }

  stepCamera(now, t, dt) {
    let e, l, f, k = 3.2; const F = MAPS[this.map.id].fence, b = this.ball.position;
    switch (this.mode) {
      case 'bat': e = [-this.bSide * 0.12, 1.42, 4.1]; l = [0, 1.32, -17]; f = 36; k = 5; break;
      case 'pitch': if (this.p) { e = [1.75, 3.0, -26.5]; l = [0, 1.35, 0]; f = 21; k = 7; } else { e = [0.7, 2.35, -20.4]; l = [0, 0.95, 0]; f = 13.5; k = 4.5; } break;
      case 'play': e = [b.x * 0.3, 8 + b.y * 0.12, 15 + b.z * 0.5]; l = [b.x, b.y * 0.85 + 0.5, b.z]; f = 44; k = 4.2; break;
      case 'locker': e = [-0.55, 1.45, MOUND_Z + 4.6]; l = [-0.62, 1.2, MOUND_Z]; f = 36; k = 6; break;
      case 'tour': { const a = t * 0.1; e = [Math.sin(a) * 24, 9 + Math.sin(t * 0.2) * 3, 12 + Math.cos(a) * 9]; l = [Math.sin(a) * -20, 14, -F]; f = 56; k = 1.6; break; }
      default: { const a = Math.sin(t * 0.07) * 0.55; e = [Math.sin(a) * 30, 7.5, 6 + Math.cos(a) * 8]; l = [-Math.sin(a) * 60, 21, -F]; f = 58; k = 2; }
    }
    const g = this.snap ? 1 : 1 - Math.exp(-k * dt); this.snap = false; this.eye.lerp(v3(e), g); this.look.lerp(v3(l), g); this.fov += (f - this.fov) * g; this.shake *= Math.exp(-7 * dt);
    this.cam.position.copy(this.eye); const s = this.shake; if (s > 0.002) this.cam.position.add(v3([(Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0])); this.cam.lookAt(this.look);
    // keep framing on narrow windows
    const fv = this.cam.aspect < 1.4 ? this.fov * (1.4 / this.cam.aspect) ** 0.7 : this.fov; if (Math.abs(this.cam.fov - fv) > 1e-3) { this.cam.fov = fv; this.cam.updateProjectionMatrix(); }
  }
  // screen <-> strike zone plane (z = 0)
  toScreen(x, y, z = 0) { const v = new THREE.Vector3(x, y, z).project(this.cam); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }
  toPlate(sx, sy) { const v = new THREE.Vector3((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position), k = -this.cam.position.z / v.z; return [this.cam.position.x + v.x * k, this.cam.position.y + v.y * k]; }
}
