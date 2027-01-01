// Renders the park, the athletes and the ball. It only draws; the server decides what happens.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { parkFor } from '/shared/parks.js';
import { ballSkin } from './scenery.js';
import { smoothPass, skyLight } from './polish.js';
import { SKINS, BODIES, PITCHES, HITTER_TYPES, statsFor, facing, roster, OUTFITS } from '/shared/data.js';
import { BASES, WINDUP, SWING_LEAD,  MOUND_Z, pitchPos, simulateHit, fielderSpots, homeToFirst } from '/shared/physics.js';
import { buildMap } from './maps.js';
import { Figure, RIM, shapesFor } from './figure.js';
import { bodyGeo, headGeo, fistGeo, shoeGeo, gloveGeo } from './body.js';
import { AT, P as POSE, throwAt, STANCE_POSE, loadAt, swingAt, runAt, pumpAt, punchAt, F, jabAt, hookAt, hurtAt, dizzyAt, beanedAt, danceAt } from './motion.js';
import { sfx, crowd, setCrowd } from './audio.js';

const M1 = new THREE.Matrix4(), v3 = (a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TRAIL = 26, THROW = 0.42; // THROW: seconds from glove to release
const FIREWORKS = ['#ffcf5a', '#ff5a7a', '#5ae0ff', '#a87aff', '#7affa0'];

export class Engine {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.cam = new THREE.PerspectiveCamera(42, 1, 0.1, 4000); this.eye = new THREE.Vector3(0, 9, 26); this.look = new THREE.Vector3(0, 6, -40); this.fov = 48; this.shake = 0;
    this.composer = new EffectComposer(this.r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.pass = new RenderPass(new THREE.Scene(), this.cam); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 1.0);
    this.composer.addPass(this.pass); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass()); this.composer.addPass((this.smooth = smoothPass()));
    this.eyeV = new THREE.Vector3(); this.lookV = new THREE.Vector3(); this.fovV = 0; this.scale = 1; this.pace = { n: 0, sum: 0, base: 0, wait: 2 }; this.frus = new THREE.Frustum(); this.ballR = new THREE.Sphere();
    this.time = 0; this.mode = 'menu'; this.field = []; this.runners = []; this.actors = new THREE.Group();
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.037, 20, 14), ballSkin('classic')); this.ballKind = 'classic'; this.ballSize = 1; this.ball.castShadow = true;
    this.trail = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }), TRAIL); this.trail.frustumCulled = false; this.trailCol = new THREE.Color(); this.hist = [];
    this.sparks = this.makeSparks(1400); this.actors.add(this.ball, this.trail, this.sparks.pts); this.ball.visible = false;
    this.phone = matchMedia('(pointer: coarse)').matches; this.setQuality(localStorage.getItem('bv-quality') || (this.phone ? 'medium' : 'high')); addEventListener('resize', () => this.resize()); [() => bodyGeo(false), () => headGeo(false), fistGeo, shoeGeo, gloveGeo, () => bodyGeo(true), () => headGeo(true)].forEach((g, i) => setTimeout(g, 600 + i * 350)); // shape the athletes while the menu is up
  }
  setQuality(q) { this.quality = q; localStorage.setItem('bv-quality', q); this.bloom.enabled = this.smooth.enabled = q !== 'low'; this.scale = 1; Object.assign(this.pace, { n: 0, sum: 0, wait: 2, stop: false, tried: false }); if (this.sky) this.people().forEach((f) => this.dress(f)); this.r.shadowMap.enabled = q !== 'low'; this.map?.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); this.resize(); }
  resize() { const w = innerWidth || 1280, h = innerHeight || 720, p = Math.min(devicePixelRatio || 1, (this.phone ? { low: 1, medium: 1.6, high: 2 } : { low: 0.75, medium: 1, high: 1.5 })[this.quality]) * this.scale; this.r.setPixelRatio(p); this.r.setSize(w, h, false); this.composer.setPixelRatio(p); this.composer.setSize(w, h); this.smooth.uniforms.px.value.set(1 / (w * p), 1 / (h * p)); this.cam.aspect = w / h; if (this.shift) this.setShift(...this.shift); this.cam.updateProjectionMatrix(); }
  // slides the picture over (fractions of the window) so a menu panel does not cover the middle of it
  setShift(x = 0, y = 0) { const w = innerWidth, h = innerHeight; this.shift = [x, y]; if (x || y) this.cam.setViewOffset(w, h, -x * w, -y * h, w, h); else this.cam.clearViewOffset(); }
  // While a picture is being drawn, everything uses the moment the screen asked for it, so movement is evenly spaced.
  now() { return this.tick ?? performance.now() / 1000; }

  // s: a match's settings. Returns true if the park had to be rebuilt.
  setPark(s) {
    if ((s.ball || 'classic') !== this.ballKind) { this.ballKind = s.ball || 'classic'; const m = this.ball.material; this.ball.material = ballSkin(this.ballKind); m.map?.dispose(); m.dispose(); }
    this.ballSize = parkFor(s).size; this.foggy = s.weather === 'fog'; setCrowd(s.crowd || s.custom?.crowd, s.fill);
    const key = JSON.stringify([s.map, s.weather || 'clear', s.time || 'day', s.crowd, s.fill, s.map === 'custom' && s.custom, s.map === 'custom' || parkFor(s).wind]); if (this.key === key) return false; this.key = key; const old = this.map;
    this.map = buildMap(s, () => { sfx.thunder(); }); this.map.scene.add(this.actors); this.pass.scene = this.map.scene; old?.dispose(); this.lightUp(); if (this.names) this.map.park.drawBoard(this.names, this.state); return true;
  }
  setMode(m, snap) { if (this.shift?.some(Boolean) && m !== 'tour' && m !== 'locker') this.setShift(); for (const cut of ['emote', 'steal']) if ((m === cut) !== (this.mode === cut)) this.snap = true; this.mode = m; if (snap) this.snap = true; }
  // the pitcher shows off after a strikeout, and the infield joins in
  gloat(id) { if (!this.pitcher) return; this.emote = { id, t: this.now() }; this.moodT = null; this.pitcher.root.position.set(0, 0.24, MOUND_Z); this.pitcher.snap(POSE.stand); this.setMode('emote'); crowd(0.8); this.map.park.cheer(1.6); sfx.dance(); }

  // Shape the players while everyone is still in the lobby, a piece at a time, so the match starts without a hitch.
  prepare(profile) {
    this.ready ??= new Set(); this.todo ??= []; const first = (k) => !this.ready.has(k) && this.ready.add(k);
    for (const { look } of [...roster(profile).bats, ...roster(profile).arms]) { // the captain's own shapes are needed whatever happens, the rest follow in batting order
      const s = OUTFITS[look.outfit].shape; if (first(['paint', look.outfit].join())) this.todo.push(() => this.warm(look)); if (first([look.body, s, look.tail].join())) this.todo.push(...shapesFor(look, true), ...shapesFor(look, false));
    }
    this.busy ??= setInterval(() => { if (this.batter && this.mode !== 'tour') return; const f = this.todo.shift(); if (f) f(); else { clearInterval(this.busy); this.busy = null; } }, 130);
  }
  cool() { this.warmed?.forEach((f) => f.dispose()); this.warmed = this.ready = null; this.todo = []; } // back at the menu: let go of everything that was kept ready
  warm(look) { // let the graphics card get the paint ready in the background
    const ump = { ...look, body: 'human', outfit: 'jersey', helmet: 'cap', tail: 'none' }, f = [new Figure({ ...look, label: '' }, { bat: true, fine: this.quality !== 'low' }), ...(this.warmed ? [] : [new Figure({ ...look, label: '' }, { glove: true, gear: true }), new Figure(ump, { gear: true })])], g = new THREE.Group(); f.forEach((x) => { this.dress(x); g.add(x.root); });
    const old = this.r.getRenderTarget(); this.r.setRenderTarget(this.composer.renderTarget1); this.r.compileAsync(g, this.cam, this.map.scene).catch(() => {}); this.r.setRenderTarget(old); (this.warmed ??= []).push(...f);
  }

  // ---- cast ----
  clearCast() { for (const f of [this.pitcher, this.batter, this.catcher, this.ump, this.show, ...this.field, ...this.runners]) f?.dispose(); this.pitcher = this.batter = this.catcher = this.ump = this.show = null; this.lostBat?.removeFromParent(); this.lostBat = null; this.moodT = null; this.field = []; this.runners = []; this.ball.visible = false; this.trail.count = 0; this.p = this.play = null; this.fight = this.emote = null; this.bean = 0; this.enc = null; }
  put(f, x, y, z, ry = 0) { this.dress(f); f.root.position.set(x, y, z); f.root.rotation.y = ry; this.actors.add(f.root); return f; }
  // teams: both captains with their batting orders and bullpens. players: the pitcher and the batter right now, by seat.
  setCast(teams, state) {
    this.clearCast(); this.state = state; this.teams = teams; this.names = teams.map((p) => p.club || p.name); const put = (...a) => this.put(...a), hi = this.quality !== 'low', tag = (p) => ({ ...p.look, label: p.name });
    this.takeTurn(state);
    const mates = roster(teams[state.pitcher]).bats.filter((q) => !q.captain), spots = fielderSpots(this.map.map);
    this.catcher = put(new Figure(tag(mates[0]), { mirror: mates[0].look.throws === 'L', glove: true, gear: true, fine: hi && !this.phone }), 0, 0, 1.75, Math.PI);
    this.ump = put(new Figure({ body: 'human', helmet: 'cap', bat: 'ash', skin: SKINS[1], primary: '#20242e', secondary: '#4a5060', pants: '#5a606c', glow: '#8a90a0', number: 8, label: '' }, { gear: true }), 0.34, 0, 2.75, Math.PI);
    this.spots = spots; this.field = spots.slice(2).map((q, i) => { const f = put(new Figure(tag(mates[i + 1]), { mirror: mates[i + 1].look.throws === 'L', glove: true }), q.x, 0, q.z); f.root.lookAt(0, 0, 0); f.home = q; return f; });
    this.placeRunners(state.bases); this.map.park.drawBoard(this.names, state);
  }
  // Bring the right pitcher and batter out. Only somebody new gets built; everyone else carries on. True when a new face has come out.
  takeTurn(state) {
    const p = state.pitcher, b = 1 - p, [arm, up] = [state.arm[p], state.up[b]], hi = this.quality !== 'low', tag = (q) => ({ ...q.look, label: q.name }), newP = !this.pitcher || this.pitcher.id !== arm, newB = !this.batter || this.batter.id !== up;
    this.players = facing(this.teams, state); const P = this.players[p], B = this.players[b];
    if (newP) { this.pitcher?.dispose(); this.pHand = P.look.throws; this.slot = P.pitcher.slot; this.pitcher = this.put(new Figure(tag(P), { mirror: this.pHand === 'L', glove: true, fine: hi, scale: 1.02 }), 0, 0.24, MOUND_Z); this.pitcher.id = arm; }
    if (newB) { this.batter?.dispose(); this.bSide = B.look.bats === 'L' ? 1 : -1; this.stance = B.hitter.stance; this.swingKind = B.hitter.swing; this.dance = B.look.dance; this.batter = this.put(new Figure(tag(B), { mirror: B.look.bats === 'L', bat: true, fine: hi, scale: 1.02 }), this.bSide * 0.95, 0, 0, -this.bSide * Math.PI / 2); this.batter.id = up; }
    this.speed = statsFor(HITTER_TYPES, B.hitter, B.look.build).speed; this.lineUp(state, up); return newP || newB;
  }
  // runners[0] is the batter once he runs, 1 to 3 stand on the bases. Empty bases hold the next batters, so they are ready in time.
  lineUp(state, up) {
    const order = roster(this.teams[1 - state.pitcher]).bats, want = [up, ...state.on], pool = [...this.runners], taken = new Set(want.filter((v) => v != null)), out = [];
    const get = (id) => { const i = pool.findIndex((f) => f.id === id); if (i >= 0) return pool.splice(i, 1)[0]; const q = order[id], f = this.put(new Figure({ ...q.look, label: q.name }, { helmet: true }), 0, 0, 0); f.root.visible = false; f.id = id; return f; };
    want.forEach((id, i) => { if (id != null) out[i] = get(id); });
    want.forEach((id, i) => { if (id != null) return; const j = pool.findIndex((f) => !taken.has(f.id)); if (j >= 0) { out[i] = pool.splice(j, 1)[0]; return; } let k = up; do k = (k + 1) % order.length; while (taken.has(k)); taken.add(k); out[i] = get(k); });
    pool.forEach((f) => f.dispose()); this.runners = out;
  }
  setState(s) { this.state = s; this.map.park.drawBoard(this.names, s); }
  placeRunners(b) { this.runners.forEach((f, i) => { f.run = f.go = null; f.tip(); f.root.visible = i > 0 && b[i - 1]; if (i > 0) { const a = BASES[i], c = BASES[(i + 1) % 4], k = 0.09; f.root.position.set(a[0] + (c[0] - a[0]) * k, 0, a[1] + (c[1] - a[1]) * k); f.root.lookAt(0, 0, MOUND_Z); } }); }
  showcase(look, role, label, slot, how = {}) { // locker room preview
    this.clearCast(); const L = role === 'pitcher'; this.show = new Figure({ ...look, label }, { mirror: L ? look.throws === 'L' : look.bats === 'L', bat: role === 'hitter', glove: L, helmet: !L, fine: true }); this.show.role = role; this.show.slot = slot; this.show.how = how; this.show.root.position.set(0, 0.25, MOUND_Z); this.dress(this.show); this.actors.add(this.show.root); this.showT = this.now();
  }

  // ---- pitch / swing / result ----
  resetPitch(state) { const fresh = !!state && !!this.batter && this.takeTurn(state), flow = !fresh && this.p && !this.emote && !this.play && !this.fight && !this.bean && this.batter?.root.visible; this.theft = null; this.stroll = flow ? this.now() : 0; this.fight = this.emote = null; this.bean = 0; this.enc = null; if (this.pitcher) { this.pitcher.root.position.set(0, 0.24, MOUND_Z); this.pitcher.root.rotation.set(0, 0, 0); this.pitcher.tip(); this.batter.tip(); this.batter.hold(true); this.batter.root.position.set(this.bSide * 0.95, 0, 0); this.batter.root.rotation.set(0, -this.bSide * Math.PI / 2, 0); this.catcher.root.position.set(0, 0, 1.75); this.catcher.root.rotation.set(0, Math.PI, 0); this.ump.root.position.set(0.34, 0, 2.75); this.ump.root.rotation.set(0, Math.PI, 0); } this.p = null; this.play = null; this.sw = null; this.hist = []; this.ball.visible = false; this.trail.count = 0; if (this.batter) { this.batter.root.visible = true; if (!flow) { this.batter.snap(STANCE_POSE[this.stance] || STANCE_POSE.even); this.pitcher.snap(POSE.lookIn); } } this.field.forEach((f) => { f.root.position.set(f.home.x, 0, f.home.z); f.root.lookAt(0, 0, 0); f.job = null; }); this.moodT = null; if (this.lostBat) { this.lostBat.removeFromParent(); this.lostBat = null; } if (this.batter?.bat) this.batter.bat.visible = true; if (state) { this.setState(state); this.placeRunners(state.bases); } }
  startPitch(m, batting) { const p = m.pitch; this.p = { ...p, t0: this.now() + WINDUP + m.hold, read: m.read, batting, slow: m.sigH === 'sharpshooter', warp: m.sigH === 'comet' }; this.theft = null; if (m.go && this.runners[m.go]?.root.visible) this.runners[m.go].go = { from: m.go, q: 0.09, t0: this.p.t0 - 0.3 }; this.sw = null; this.play = null; this.hist = []; this.whooshed = false; this.caught = false; }
  pitchT() { return this.p ? this.now() - this.p.t0 : -9; }
  doSwing(t, x, y, power) { this.sw = { t, x, y, power }; sfx.swing(); }
  result(m) {
    if (m.swing && !this.sw) this.doSwing(m.swing.t, m.swing.x, m.swing.y, m.swing.power);
    this.res = m; if (m.steal) this.steal(m.steal); else if (!m.play) this.runners.forEach((f) => { if (f.go) f.go.back = true; }); if (!m.hit) { if (m.kind === 'hbp') { this.bean = this.p.t0 + this.p.T; this.walkMoves = m.moves; } if (m.moves && !m.offer) this.sendRunners(m.moves, null); return; }
    if (m.speed) this.speed = m.speed;
    const contact = m.swing.t + SWING_LEAD, t = Math.max(contact, this.pitchT()), from = pitchPos(this.p, Math.min(contact, this.p.T + 0.03));
    this.play = { m, at: this.p.t0 + t, sim: simulateHit(m.hit, this.map.map), from, begun: false, col: m.play?.result === 'HR' ? '#ffcf5a' : '#fff2d8' };
  }
  // a runner goes with the pitch: the catcher throws to the base
  steal({ from, safe }) {
    const now = this.now(), grab = this.p.t0 + this.p.T + 0.04, arr = grab + (from === 1 ? 1.75 : 1.5), th = this.theft = { from, safe, base: from + 1, cover: from === 1 ? 4 : 5, grab, set: now, rel: arr - (from === 1 ? 0.98 : 0.78), cut: grab + 0.25, arr };
    const f = this.runners[from]; if (f.go) f.go.end = th.arr + (safe ? -0.16 : 0.2), f.go.out = !safe; return th.arr - now;
  }
  // the pitcher throws to a base before the pitch. Returns seconds until the umpire has seen it
  pickoff({ from, out, wild }) {
    const now = this.now(), rel = now + 0.55, arr = rel + (from === 1 ? 0.55 : 0.75); this.theft = { from, pick: true, safe: !out, wild, base: from, cover: from === 1 ? 2 : 4, grab: now, set: now, rel, cut: now + 0.4, arr };
    const f = this.runners[from]; f.go = { from, q: 0.09, t0: now, pick: true, out, wild, end: arr + (out ? 0.16 : -0.12) }; return arr - now;
  }
  stepGo(f, now, t, dt) {
    const g = f.go, A = BASES[g.from], B = BASES[g.from + 1], was = g.q; let low = 0;
    if (now < g.t0) return f.ease(POSE.lead, t, dt, 6);
    if (g.pick) { // caught leaning, or diving back
      const u = clamp((now - g.t0) / (g.end - g.t0), 0, 1); if (g.wild && now > g.end + 0.55) g.q = Math.min(1, g.q + dt * 0.36); else { g.q = g.out ? 0.09 + 0.12 * Math.sin(Math.min(1, u * 1.25) * Math.PI) - 0.055 * u : 0.09 * (1 - u * u); low = clamp((u - 0.68) * 5, 0, 1) * clamp((g.end + 0.9 - now) * 3, 0, 1); }
    } else if (g.back) g.q = Math.max(0.04, g.q - dt * 0.24);
    else if (g.end) { g.q = Math.min(1, g.q + (now < g.end ? ((1 - g.q) * dt) / Math.max(dt, g.end - now) : 1)); low = clamp((now - g.end + 0.42) * 5, 0, 1) * clamp((g.end + 0.9 - now) * 3, 0, 1); }
    else g.q = Math.min(0.6, g.q + dt * Math.min(0.33, (now - g.t0) * 0.5));
    const o = f.root.position, mv = Math.abs(g.q - was) * 27.4, dir = g.q < was ? -1 : 1; o.set(A[0] + (B[0] - A[0]) * g.q, 0, A[1] + (B[1] - A[1]) * g.q); f.gaze = null;
    if (mv > 1e-3) { const w = Math.atan2((B[0] - A[0]) * dir, (B[1] - A[1]) * dir); let d = w - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.root.rotation.set(0, f.root.rotation.y + d * Math.min(1, dt * 14), 0); }
    f.ph = (f.ph || 0) + mv / 3.1; f.tip(-1.05 * low, 0.1 * low); // the slide
    if (low > 0.3 && mv > 0.02 && Math.random() < 0.5) this.burst([o.x, 0.15, o.z], 5, 1.3, ['#c98d54', '#e8c79a'], 0.6);
    f.ease(low > 0.2 ? POSE.lead : mv > 0.02 ? runAt(f.ph, 1) : g.end || g.back ? POSE.hips : POSE.lead, t, dt, mv > 0.02 ? 24 : 8);
  }
  begin() {
    const { m } = this.play; this.play.begun = true; const hard = clamp((m.hit.ev - 25) / 25, 0, 1); sfx.crack(0.4 + hard * 0.6); this.shake = 0.05 + hard * 0.22; this.hist = [];
    this.burst(this.play.from, 40 + hard * 90, 3 + hard * 9, [this.players[1 - this.state0.pitcher].look.glow, '#fff', '#ffcf7a'], 0.6);
    if (m.kind !== 'play') return; this.setMode('play'); const pl = m.play; crowd(pl.result === 'HR' ? 1 : pl.bases ? 0.5 : 0.25); this.map.park.cheer(pl.result === 'HR' ? 2.2 : pl.bases ? 1.1 : 0.5);
    this.sendRunners(m.moves, pl); if (pl.who >= 2) { const f = this.field[pl.who - 2]; f.job = { x: pl.at[0], z: pl.at[2], t: pl.time }; }
    if (pl.throwTo && pl.arrive && !pl.self && pl.cover !== 1) { const b = BASES[pl.throwTo], c = pl.cover ? this.field[pl.cover - 2] : this.field.filter((f, i) => i + 2 !== pl.who).sort((p, q) => Math.hypot(p.home.x - b[0], p.home.z - b[1]) - Math.hypot(q.home.x - b[0], q.home.z - b[1]))[0]; c.job = { x: b[0], z: b[1], t: Math.min(pl.arrive - 0.15, 2.2), cover: true, end: pl.arrive + 0.5 }; }
    if (pl.relay) { const b = BASES[pl.relay.to], from = BASES[pl.throwTo % 4]; this.field[pl.relay.cover - 2].job = { x: b[0], z: b[1], t: Math.min(pl.relay.arrive - 0.15, 2.4), cover: true, end: pl.relay.arrive + 0.5, look: from }; }
  }
  // ---- charging the mound ----
  startBrawl(intro) { // seats keep their figures: the pitcher and the hitter
    if (!this.pitcher) return; this.fight = { t0: this.now(), intro: intro / 1000, m: [null, null], block: [0, 0], stun: [0, 0], out: null }; this.p = null; this.play = null; this.setMode('brawl'); this.snap = true; this.batter.root.visible = true; crowd(0.8); this.map.park.cheer(2);
    this.crew = [...this.field, this.catcher, this.ump].map((f, i, a) => { const k = i / (a.length - 1), ang = Math.PI * (0.62 + 0.76 * k); f.from = [f.root.position.x, f.root.position.z]; f.spot = [Math.cos(ang) * 4.3, -17.5 + Math.sin(ang) * 4.6]; f.root.visible = true; return f; });
  }
  fightMove(m) { // what the server says happened
    const w = this.fight, now = this.now(); if (!w) return; const s = m.seat;
    if (m.act === 'bell') { w.bell = now; sfx.bell(); crowd(0.8); } if (m.act === 'jab' || m.act === 'hook') { w.m[s] = { a: m.act, t: now }; w.block[s] = 0; sfx.swing(); } if (m.act === 'block') w.block[s] = now + m.hold / 1000; if (m.act === 'drop') w.block[s] = 0;
    if (m.act === 'blocked') { w.stun[s] = now + m.stun / 1000; w.m[s] = null; sfx.mitt(); } if (m.act === 'hit') { w.m[s] = { a: 'hurt', t: now }; w.block[s] = 0; const big = m.by === 'hook'; sfx.punch(big); this.shake = big ? 0.2 : 0.07; const f = s === this.state.pitcher ? this.pitcher : this.batter, o = f.root.position; this.burst([o.x + 0.1, 1.95, o.z], big ? 46 : 16, big ? 4 : 2.2, ['#ffd23d', '#fff', '#ff9b3d'], 0.5); if (big) crowd(0.6); }
  }
  endBrawl(winner) { const w = this.fight; if (!w) return; w.out = { winner, t: this.now() }; sfx.bell(); crowd(1); this.map.park.cheer(2); }
  stepFight(now, t, dt) {
    const w = this.fight, P = this.pitcher, B = this.batter, T = now - w.t0, seatP = this.state.pitcher, zP = -18.05, zB = -17.0, ease3 = (k) => k * k * (3 - 2 * k); this.ball.visible = false; this.trail.count = 0; const dur = Math.max(0.01, w.intro);
    const go = w.intro ? clamp((T - 0.55) / (dur - 0.9), 0, 1) : 1, bx = this.bSide * 0.95 * (1 - go), bz = zB * go, o = B.root.position, moved = Math.hypot(bx - o.x, bz - o.z); // the hitter throws the bat down and marches out
    if ((T > 0.35 || !w.intro) && !B.free) { this.dropBat(); B.hold(false); } o.set(bx, 0.24 * clamp((-bz - 15.4) / 1.4, 0, 1), bz); const face = go < 1 ? Math.atan2(-bx || 1e-6, zB - bz) : Math.PI; let d = face - B.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); B.root.rotation.set(0, B.root.rotation.y + d * Math.min(1, dt * 9), 0);
    P.root.position.set(0, 0.24, MOUND_Z + (zP - MOUND_Z) * Math.min(1, T)); P.root.rotation.set(0, 0, 0); const head = (f) => v3([f.root.position.x, f.root.position.y + 1.68 * f.scale, f.root.position.z]);
    const act = (f, seat, foe) => {
      f.gaze = head(foe); const m = w.m[seat], q = m ? now - m.t : 9, k = w.out, s = k ? now - k.t : 0;
      if (k) {
        if (k.winner === seat) { f.tip(); const D = danceAt(seat === seatP ? 'flex' : this.dance, s - 0.7); f.gaze = null; if (s > 0.7) { f.root.position.y = 0.24 + D.y; f.root.rotation.set(0, -Math.PI / -2 + D.ry * 0.5, 0); f.tip(D.tip, 0); return f.ease(D.p, t, dt, 18); } return f.ease(F.guard, t, dt, 9); }
        if (k.winner < 0) return f.ease(POSE.hips, t, dt, 5);
        const g = Math.min(1, s / 0.62), fall = g * g; f.gaze = null; f.tip(-1.5 * fall + (g === 1 ? 0 : 0), 0.13 * fall + (g < 1 ? Math.sin(g * 3.14) * 0.16 : 0)); if (g === 1 && !k.thud) { k.thud = 1; sfx.mitt(); this.shake = 0.16; this.burst([0, 0.4, f.root.position.z], 60, 2.4, ['#c98d54', '#e8c79a'], 0.8); }
        if (g === 1 && Math.random() < 0.12) { const h = f.root.position, a = t * 5; this.burst([h.x + Math.cos(a) * 0.3, 0.85, h.z + (foe === P ? 1.7 : -1.7) + Math.sin(a) * 0.3], 2, 0.3, ['#ffd23d'], 0.5); } return f.ease(F.ko, t, dt, 9); // out cold, seeing stars
      }
      if (now < w.stun[seat]) return f.play(dizzyAt(t), t, dt, 'dizzy'); if (m?.a === 'hurt' && q < 0.5) return f.play(hurtAt(q), t, dt, m.t); if (m?.a === 'jab' && q < 0.4) return f.play(jabAt(q), t, dt, m.t); if (m?.a === 'hook' && q < 0.98) return f.play(hookAt(q), t, dt, m.t);
      const g = Float32Array.from(now < w.block[seat] ? F.block : F.guard), bob = Math.sin(t * 7 + seat * 2); g[AT.pel + 1] += bob * 0.016; g[AT.pel] += Math.sin(t * 3.4 + seat) * 0.03; g[AT.hR + 1] += bob * 0.02; g[AT.hL + 1] -= bob * 0.02; f.ease(g, t, dt, 16);
    };
    if (go < 1) { B.ph = (B.ph || 0) + moved / 2.1; B.gaze = head(P); if (T < 0.5) B.ease(POSE.arms, t, dt, 9); else B.ease(runAt(B.ph, 0.8), t, dt, 20); P.gaze = head(B); P.ease(T < 1.4 ? POSE.hips : F.guard, t, dt, 6); } else { act(B, 1 - seatP, P); act(P, seatP, B); }
    if (!w.out) this.stepBat(dt); this.crew.forEach((f, i) => { // both benches come to watch
      const k = w.intro ? clamp((T - 0.4 - i * 0.05) / (dur + 0.6), 0, 1) : 1, q = ease3(k), a = f.root.position, nx = f.from[0] + (f.spot[0] - f.from[0]) * q, nz = f.from[1] + (f.spot[1] - f.from[1]) * q, mv = Math.hypot(nx - a.x, nz - a.z); a.set(nx, 0, nz); f.ph = (f.ph || i * 0.3) + mv / 2.6; f.gaze = head(i % 2 ? P : B);
      const want = mv > 0.004 ? Math.atan2(f.spot[0] - f.from[0], f.spot[1] - f.from[1]) : Math.atan2(-nx, -17.5 - nz); let y = want - f.root.rotation.y; y = Math.atan2(Math.sin(y), Math.cos(y)); f.root.rotation.set(0, f.root.rotation.y + y * Math.min(1, dt * 9), 0);
      const cheer = w.out ? w.out.winner === seatP && f !== this.ump : Math.sin(t * 2 + i * 1.7) > 0.45 && w.bell; f.ease(mv > 0.004 ? runAt(f.ph, 0.9) : f === this.ump ? (w.out ? punchAt((now - w.out.t) % 1.4) : POSE.hips) : cheer ? POSE.arms : [POSE.hips, POSE.wait, POSE.stand][i % 3], t + i, dt, mv > 0.004 ? 24 : 8);
    });
    this.runners.forEach((f, i) => f.root.visible && f.ease(POSE.hips, t + i, dt, 4));
  }
  // after a homer: the hitter trots home, then dances at the plate
  stepEncore(now, t, dt, h) {
    const E = (this.enc ??= { t: now }), T = now - E.t, R = this.runners, from = this.play.m.moves.map((m) => m[0]), third = BASES[3], fans = R.filter((f, i) => i && from.includes(i)), me = R[0]; fans.forEach((f, i) => { const s = [-1.7, 1.7, -3.2][i]; f.root.visible = true; f.root.position.set(s, 0, 0.7 + Math.abs(s) * 0.1); f.root.rotation.set(0, Math.PI - s * 0.12, 0); f.gaze = null; });
    me.root.visible = true; const k = clamp(T / 2.1, 0, 1), o = me.root.position;
    if (k < 1) { const q = 0.62 + 0.38 * k, nx = third[0] * (1 - q), nz = third[1] * (1 - q), mv = Math.hypot(nx - o.x, nz - o.z); o.set(nx, 0, nz); me.root.rotation.set(0, Math.atan2(-third[0], -third[1]), 0); me.ph = (me.ph || 0) + (mv < 3 ? mv / 2.0 : 0); me.gaze = null; const p = runAt(me.ph, 0.55); if (T > 0.5) { p[AT.hR] = -0.3; p[AT.hR + 1] = 1.98; p[AT.hR + 2] = 0.1; } me.ease(p, t, dt, 22); fans.forEach((f, i) => f.ease(POSE.arms, t + i, dt, 8)); return; }
    if (!E.home) { E.home = now; crowd(1); this.map.park.cheer(2.4); sfx.dance?.(); } const s = now - E.home, D = danceAt(this.dance, s);
    [me, ...fans].forEach((f, i) => { const g = i ? danceAt(this.dance, s - 0.12 * i) : D, bx = i ? [-1.7, 1.7, -3.2][i - 1] : 0, bz = i ? 0.9 : -0.5; f.gaze = null; f.root.position.set(bx + (i ? 0 : g.x), g.y, bz - g.z * (i ? 0.5 : 1)); f.root.rotation.set(0, Math.PI + g.ry, 0); f.tip(g.tip); f.ease(g.p, t, dt, 26); });
    if (D.fx && Math.random() < D.fx * 0.6) this.burst([o.x, Math.max(0.1, D.y), o.z], Math.ceil(D.fx * 9), 2.2, ['#ff7a1a', '#ffd23d', '#fff'], 0.6); if (Math.random() < 0.07) this.burst([(Math.random() - 0.5) * 9, 5 + Math.random() * 3, -1 + Math.random() * 3], 26, 2.4, FIREWORKS, 1.3);
  }
  // body language once a result is announced
  react(m) { const now = this.now(), good = m.play?.bases || m.kind === 'walk' || m.kind === 'hbp', done = m.k || m.kind === 'play'; this.moodT = { t: now, k: m.k, hr: m.play?.result === 'HR', call: m.kind === 'strike' || m.kind === 'miss', pitcher: done ? (good ? 'down' : 'up') : null }; }
  sendRunners(moves, pl) {
    const h1 = homeToFirst(this.speed) * (this.p?.warp ? 0.8 : 1), t0 = this.now(); let bat = false;
    for (const [from, to] of moves) {
      const f = this.runners[from], go = f.go; f.go = null; if (from === 0) bat = true;
      if (to === from) { if (go) f.go = { ...go, back: true }; continue; } const out = to < 0, end = out ? from + 1 : to; if (out && from === 0 && pl && !pl.ground) { bat = false; continue; }
      const tag = from && pl?.tags?.[from], by = !out ? 0 : (from === 0 && pl?.relay ? pl.relay.arrive : pl?.arrive) ?? 9, wait = tag ? pl.time + 0.1 : from ? 0.05 : pl ? 0.42 : 0.3;
      let per = tag ? tag - 0.1 : pl ? (pl.result === 'HR' ? h1 * 0.5 : h1 * 0.93) : 1.6; if (out && pl && !tag) per = Math.max(per, by - wait + 0.12); // someone who is out never looks safe
      const gone = go && !tag && pl?.off !== from ? Math.min(0.7, go.q + 0.12) : 0; if (gone && out) per /= 1 - gone; // already on his way with the pitch
      f.run = { from, to: end, born: t0, t0: t0 + (gone ? 0 : wait) - gone * per, per, out, tag: !!tag, off: pl?.off === from ? by : 0, lead: go ? go.q : from ? 0.09 : 0, end: out ? by + 0.3 : 0 }; f.root.visible = true;
    }
    if (bat) this.hideBat = t0 + (pl ? 0.42 : 0.3);
  }

  // ---- particles ----
  makeSparks(n) {
    const pos = new Float32Array(n * 3).fill(-999), col = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 color;varying vec3 c;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(90./-m.z,2.,26.);}', fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c*2.2,smoothstep(.5,.05,d)*min(1.,max(c.r,max(c.g,c.b))*3.));}' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; return { pts, pos, col, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), base: new Float32Array(n * 3), i: 0, n };
  }
  burst(p, count, speed, colors, life = 1) {
    const s = this.sparks; s.until = Math.max(s.until || 0, this.time + life * 1.3); const c = colors.map((x) => new THREE.Color(x)); for (let k = 0; k < count; k++) { const i = s.i = (s.i + 1) % s.n, a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), v = speed * (0.35 + Math.random() * 0.65); s.pos.set(p, i * 3); s.vel.set([Math.cos(a) * q * v, u * v, Math.sin(a) * q * v], i * 3); s.life[i] = s.max[i] = life * (0.5 + Math.random() * 0.7); c[k % c.length].toArray(s.base, i * 3); }
  }
  stepSparks(dt) {
    const s = this.sparks; if (!(s.until > this.time - 0.2)) { s.pts.visible = false; return; } s.pts.visible = true; for (let i = 0; i < s.n; i++) { if (s.life[i] <= 0) continue; s.life[i] -= dt; const j = i * 3, k = Math.max(0, s.life[i] / s.max[i]); s.vel[j + 1] -= 5 * dt; for (let a = 0; a < 3; a++) { s.vel[j + a] *= 1 - 0.9 * dt; s.pos[j + a] += s.vel[j + a] * dt; s.col[j + a] = s.base[j + a] * k; } if (s.life[i] <= 0) s.pos[j + 1] = -999; }
    s.pts.geometry.attributes.position.needsUpdate = s.pts.geometry.attributes.color.needsUpdate = true;
  }

  // ---- frame ----
  frame(realDt) {
    const dt = Math.min(realDt, 0.05), t = (this.time += dt), now = this.now(); if (!this.map) return;
    this.map.update(t, dt); this.map.air?.haze(this.mode === 'bat' || this.mode === 'pitch');  this.stepSparks(dt); this.state0 = this.state; if (this.pitcher) this.stepGame(now, t, dt); if (this.show) this.stepShow(now, t, dt);
    this.stepCamera(now, t, dt); this.aimShadow(); this.spare(); this.composer.render(dt);
  }
  people() { return [this.pitcher, this.batter, this.catcher, this.ump, this.show, ...this.field, ...this.runners].filter(Boolean); }
  // soft light from this park's own sky, for skin, helmets and cloth
  lightUp() { const L = this.map.scene.userData.sky; if (!L) return; this.sky?.dispose(); this.sky = skyLight(this.r, L); RIM.value = L.rim; this.sun = L.lamp; if (this.phone) L.lamp.shadow.mapSize.set(1024, 1024); this.people().forEach((f) => this.dress(f)); }
  dress(f) { const on = this.sky && this.quality !== 'low'; for (const m of f.mats) if (m.isMeshStandardMaterial) { m.envMap = on ? this.sky.texture : null; m.envMapIntensity = 0.55; } }
  // Shadows are drawn only around what the camera is looking at, which makes them much sharper.
  aimShadow() {
    const d = this.sun; if (!d || !this.r.shadowMap.enabled) return; const m = this.mode, c = d.shadow.camera, wide = ['play', 'tour', 'menu'].includes(m), near = m === 'steal' ? [0, -24, 24] : m === 'locker' ? [0, MOUND_Z, 4] : m === 'brawl' ? [0, -17.5, 8] : [0, -8.5, 13], a = m === 'play' ? this.ball.position : null, [x, z, r] = wide ? [a ? clamp(a.x * 0.5, -30, 30) : 0, a ? clamp(a.z * 0.5, -50, 0) - 8 : -14, a ? 30 : 32] : near;
    const px = a ? 16 : (r * 2) / d.shadow.mapSize.x * 24, X = Math.round(x / px) * px, Z = Math.round(z / px) * px; if (d.target.position.x !== X || d.target.position.z !== Z || c.right !== r) { (d.home ??= d.position.clone().sub(d.target.position)); d.target.position.set(X, 0, Z); d.position.set(X, 0, Z).add(d.home); c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); d.shadow.normalBias = r > 20 ? 0.03 : 0.018; }
  }
  // Nobody is posed or drawn while they are out of the picture.
  spare() { this.cam.updateMatrixWorld(); this.frus.setFromProjectionMatrix(M1.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)); for (const f of this.people()) { const o = f.root.position; this.ballR.center.set(o.x, o.y + 1, o.z); this.ballR.radius = 5; const out = !this.frus.intersectsSphere(this.ballR); f.away = out && this.mode !== 'brawl' && f !== this.pitcher; f.rig.visible = !out; } }
  // Keeps the game smooth on any device: if pictures come too slowly, draw them a little smaller. realMs: time since the last picture.
  steady(realMs, calm) {
    const q = this.pace; if (realMs > 200 || document.hidden) { q.n = q.sum = 0; return; } q.sum += realMs; if (++q.n < 45) return; const avg = q.sum / q.n; q.n = q.sum = 0; if (q.wait-- > 0) return;
    if (q.tried) { q.tried = false; if (avg > q.base * 0.93) { this.scale = q.prev; q.stop = true; if (calm) this.resize(); return; } } // smaller did not help (a battery saver, for example), so go back
    if (!q.stop && calm && avg > 19.5 && this.scale > 0.6) { q.prev = this.scale; q.base = avg; q.tried = true; q.wait = 1; this.scale = Math.max(0.6, this.scale - 0.14); this.resize(); }
  }
  stepShow(now, t, dt) {
    if (this.show.role === 'dance') { const s = this.show, D = danceAt(s.dance, now - this.showT); s.root.position.set(D.x, 0.25 + D.y * 0.55, MOUND_Z + D.z * 0.6); s.root.rotation.y = 0.35 + D.ry; s.tip(D.tip); return s.ease(D.p, t, dt, 26); }
    const s = this.show, c = (now - this.showT) % (s.role === 'hitter' ? 4.2 : 6); s.root.rotation.y = 0.3 + Math.sin(t * 0.35) * 0.45 + (s.role === 'pitcher' ? 0 : s.mirror ? 0.9 : -0.9);
    if (s.role === 'pitcher') { const q = c - 3 - WINDUP; c > 3 && q < 1.3 ? s.play(throwAt(q, s.slot), t, dt, 'throw') : s.ease(c < 1 || c > 5 ? POSE.stand : POSE.set, t, dt, 4); }
    else { const q = c - 2.2, h = s.how; q > 0 && q < 1.3 ? s.play(swingAt(q, [0, 0.85, 1], h.swing), t, dt, 'swing') : q > -0.75 && q <= 0 ? s.ease(loadAt((q + 0.75) / 0.7, h.stance), t, dt, 22) : s.ease(this.waggle(t, h.stance), t, dt, 5); }
  }
  waggle(t, id = this.stance) { const p = Float32Array.from(STANCE_POSE[id] || STANCE_POSE.even), a = Math.sin(t * 2.6), b = Math.cos(t * 2.6); p[AT.bat] += a * 0.09; p[AT.bat + 2] += b * 0.1; p[AT.hR + 1] += a * 0.012; p[AT.hL + 1] += a * 0.012; p[AT.pel] += Math.sin(t * 1.3) * 0.018; return p; }
  stepGame(now, t, dt) {
    if (this.fight) return this.stepFight(now, t, dt);
    const p = this.p, pt = this.pitchT(), pos = this.ball.position, mood = this.moodT, mt = mood ? now - mood.t : 0, live = p && pt > 0 && pt < p.T + 0.2, eyes = pos.clone(); let show = false;
    const th = this.theft; if (th && !th.seen && now > th.cut) { th.seen = true; this.setMode('steal'); }
    const plate = v3([0, 1.1, 0]), mound = v3([0, 1.7, MOUND_Z]), hitting = this.play?.begun, watch = live || hitting ? eyes : null;
    // pitcher
    const E = this.emote, D = E && danceAt(E.id, now - E.t);
    this.pitcher.gaze = E ? null : pt < -0.75 || !p ? plate : hitting ? eyes : pt > -0.5 ? plate : null;
    if (E) { const f = this.pitcher, o = f.root.position; o.set(D.x, 0.24 + D.y, MOUND_Z + D.z); f.root.rotation.set(0, D.ry, 0); f.tip(D.tip); f.ease(D.p, t, dt, 26); if (D.fx && Math.random() < D.fx * 0.6) this.burst([o.x, o.y + 0.1, o.z], Math.ceil(D.fx * 9), 2.2, ['#ff7a1a', '#ffd23d', '#fff'], 0.6); if (Math.random() < 0.05) this.burst([(Math.random() - 0.5) * 7, 4 + Math.random() * 2, MOUND_Z - 3], 26, 2.4, FIREWORKS, 1.2); }
    else if (th?.pick) { const f = this.pitcher, o = f.root.position, b = BASES[th.base], want = Math.atan2(b[0] - o.x, b[1] - o.z), q = now - th.rel; let d = want - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.root.rotation.set(0, f.root.rotation.y + d * Math.min(1, dt * 12), 0); f.gaze = v3([b[0], 1.2, b[1]]); q < 0.9 ? f.play(this.rooted(throwAt(Math.max(-0.45, q), this.slot)), t, dt, 'throw') : f.ease(POSE.hips, t, dt, 6); }
    else if (p && pt < 0.9) this.pitcher.play(throwAt(pt, this.slot), t, dt, 'throw');
    else if (mood?.pitcher === 'up' && mt < 1.4 && mt >= 0) this.pitcher.ease(this.along(pumpAt(mt), 1.1), t, dt, 16);
    else if (!p && now - this.stroll < 0.95) { const k = (now - this.stroll) / 0.95, q = this.along(runAt(-1.15 * k * k * (3 - 2 * k) - 0.1, 0.22), 1.1 * (1 - k * k * (3 - 2 * k))); q[AT.yaw] -= 0.3 * k; q[AT.hip] -= 0.5 * k; this.pitcher.ease(q, t, dt, 15); } // walks back to the rubber
    else this.pitcher.ease(p ? this.along(mood?.pitcher === 'down' ? POSE.hips : POSE.stand, 1.1) : POSE.lookIn, t, dt, 5);
    // hitter
    const st = this.sw ? pt - this.sw.t : -1, B = this.batter; B.gaze = this.sw && st > 0 && !hitting ? null : watch || (B.root.visible ? mound : null);
    if (this.bean && now > this.bean) { B.play(beanedAt(now - this.bean), t, dt, 'bean'); B.gaze = now - this.bean > 0.7 ? mound : null; }
    else if (this.sw && st >= 0) B.play(swingAt(st, [0, this.sw.y / B.scale, (this.sw.x * -this.bSide + 0.95) / B.scale], this.swingKind), t, dt, 'swing');
    else if (p && pt > -0.3 && pt < p.T + 0.12) B.ease(loadAt(clamp((pt + 0.3) / (p.T * 0.5 + 0.3), 0, 1), this.stance), t, dt, 22);
    else B.ease(p && pt > p.T ? POSE.after : this.waggle(t), t, dt, 6);
    if (mood?.k && mt > 0.5) B.ease(POSE.slump, t, dt, 5);
    if (this.hideBat && now > this.hideBat) { this.hideBat = 0; this.dropBat(); B.root.visible = false; this.bean = 0; } this.stepBat(dt);
    // catcher and umpire
    const C = this.catcher, back = this.mode !== 'bat'; C.root.visible = this.ump.root.visible = back;
    if (back) {
      const q = Float32Array.from(POSE.crouch), reach = p && pt > 0 ? clamp(pt / (p.T * 0.85), 0, 1) : 0; if (p) { q[AT.hL] += (-p.target[0] - q[AT.hL]) * reach; q[AT.hL + 1] += (Math.max(0.18, p.target[1] - 0.04) - q[AT.hL + 1]) * reach; q[AT.pel] = -p.target[0] * 0.35 * reach; }
      if (th && !th.pick && now > th.rel - 0.5) { const b = BASES[th.base], o = C.root.position, w = Math.atan2(b[0] - o.x, b[1] - o.z); let d = w - C.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); C.root.rotation.set(0, C.root.rotation.y + d * Math.min(1, dt * 14), 0); C.gaze = v3([b[0], 1.2, b[1]]); const k = now - th.rel; k < 0.9 ? C.play(this.rooted(throwAt(Math.max(-0.4, k))), t, dt, 'throw') : C.ease(POSE.stand, t, dt, 6); }
      else C.gaze = watch || mound, C.ease(hitting && now - this.play.at > 0.3 ? POSE.stand : q, t, dt, reach ? 20 : 6);
      this.ump.gaze = watch || mound; this.ump.ease(mood?.call && mt < 1.1 ? punchAt(mt) : hitting ? POSE.stand : POSE.ump, t, dt, mood?.call ? 18 : 7);
    }
    // ball
    if (th && now >= th.grab) { // a throw to a base
      show = true; const b = BASES[th.base], who = th.pick ? this.pitcher : C, f = this.field[th.cover - 2]; if (!th.pick && !this.caught) { this.caught = true; sfx.mitt(); } this.trail.count = 0; this.ball.scale.setScalar(1.5 * this.ballSize ** 0.7); this.ball.material.opacity = 1; this.ball.rotation.x -= dt * 13;
      if (now < th.rel) who.handWorld('R', pos);
      else { const A = (th.a ??= who.handWorld('R', v3([0, 0, 0])).toArray()), k = (now - th.rel) / (th.arr - th.rel), E = [b[0], th.safe ? 1.1 : 0.7, b[1]]; if (k < 1) { this.ball.position.set(...A.map((a, i) => a + (E[i] - a) * k + (i === 1 ? Math.sin(k * Math.PI) * 0.8 : 0))); this.drawTrail(pos, new THREE.Color('#fff2d8'), 0.05); } else if (th.wild) { const s = now - th.arr, r = Math.min(s, 1.6) * 7, L = Math.hypot(E[0] - A[0], E[2] - A[2]); pos.set(E[0] + ((E[0] - A[0]) / L) * r, 0.06 + Math.abs(Math.cos(s * 6)) * Math.max(0, 1 - s), E[2] + ((E[2] - A[2]) / L) * r); } else { f.handWorld('L', pos); if (!th.thud) { th.thud = 1; sfx.mitt(); } } }
    } else if (this.play && now >= this.play.at) {
      if (!this.play.begun) this.begin(); const P = this.play, pl = P.m.play, h = now - P.at, i = h / P.sim.DT, last = P.sim.pts.length - 1; show = true;
      const at = (k) => { const a = P.sim.pts[Math.min(last, Math.floor(k))], b = P.sim.pts[Math.min(last, Math.floor(k) + 1)], f = k % 1, w = Math.max(0, 1 - k / 12); return [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * f + (P.from[q] - P.sim.pts[0][q]) * w); };
      if (pl && pl.by && h > pl.time) {
        const who = pl.who >= 2 ? this.field[pl.who - 2] : pl.who === 0 ? this.pitcher : C, go = this.letGo(pl), b = pl.throwTo && !pl.self && BASES[pl.throwTo % 4], R = pl.relay, rgo = R && pl.arrive + THROW;
        if (R && h > pl.arrive) { // the second throw of a double play
          const c = pl.cover >= 2 ? this.field[pl.cover - 2] : C, z = BASES[R.to]; if (!P.turn) { P.turn = 1; sfx.mitt(); }
          if (h < rgo) c.handWorld(h > rgo - 0.3 ? 'R' : 'L', pos); else { if (!P.rel2) P.rel2 = c.handWorld('R', v3([0, 0, 0])).toArray(); const k = clamp((h - rgo) / Math.max(0.2, R.arrive - rgo), 0, 1), A = P.rel2; pos.set(A[0] + (z[0] - A[0]) * k, A[1] + (1.35 - A[1]) * k + Math.sin(k * Math.PI) * 0.9, A[2] + (z[1] - A[2]) * k); if (k >= 1 && !P.thud2) { P.thud2 = 1; sfx.mitt(); } }
        } else if (b && h > go) { if (!P.rel) P.rel = who.handWorld('R', v3([0, 0, 0])).toArray(); const k = clamp((h - go) / Math.max(0.2, pl.arrive - go), 0, 1), D = Math.hypot(b[0] - pl.at[0], b[1] - pl.at[2]); pos.set(P.rel[0] + (b[0] - P.rel[0]) * k, P.rel[1] + (1.35 - P.rel[1]) * k + Math.sin(k * Math.PI) * D * 0.045, P.rel[2] + (b[1] - P.rel[2]) * k); if (k >= 1 && !P.thud) { P.thud = 1; sfx.mitt(); } }
        else if (pl.error && h < pl.time + 1.3) { const s = h - pl.time, e = this.dropSpot(pl), k = Math.min(1, s / 0.9), y0 = Math.max(0.3, pl.at[1]); pos.set(pl.at[0] + (e[0] - pl.at[0]) * k, Math.max(0.06, s < 0.45 ? y0 + 1.2 * s - 9 * s * s * (y0 > 1 ? 1 : 0.6) : 0.06 + Math.abs(Math.sin((s - 0.45) * 7)) * 0.25 * (1 - k)), pl.at[2] + (e[1] - pl.at[2]) * k); if (!P.grab) { P.grab = 1; sfx.mitt(); } }
        else { who.handWorld(b && h > go - 0.3 ? 'R' : 'L', pos); if (!P.grab) { P.grab = 1; sfx.mitt(); } }
      } else pos.set(...at(i));
      if (pl?.result === 'HR' && h > pl.time * 0.72) { P.fw = P.fw || 0; if (now > P.fw) { P.fw = now + 0.22; const F = this.map.map.fence, a = (Math.random() - 0.5) * 1.3; this.burst([Math.sin(a) * F, 28 + Math.random() * 34, -Math.cos(a) * F], 110, 22, [FIREWORKS[Math.floor(Math.random() * 5)], '#fff'], 1.7); } }
      this.drawTrail(pos, new THREE.Color(P.col), (0.05 + clamp(-pos.z / 100, 0, 1) * 0.28) * Math.min(1, this.cam.fov / 40)); this.ball.rotation.x -= dt * 13; this.ball.scale.setScalar(this.ballSize ** 0.7 * (1 + clamp((-pos.z - 5) / 25, 0, 5) * Math.min(1, this.cam.fov / 40) ** 1.5 * (pl && h > pl.time ? 0.25 : 1))); this.ball.material.opacity = 1;
    } else if (p && pt < p.T + 0.13) {
      show = true; this.ball.scale.setScalar(1.15 * this.ballSize); this.ball.rotation.x -= dt * 19; let op = 1;
      if (pt < 0) { this.pitcher.handWorld('R', pos); this.trail.count = 0; show = pt > -0.5; }
      else {
        if (!this.whooshed) { this.whooshed = true; sfx.whoosh(p.mph); if (p.fire) this.shake = 0.06; }
        const held = this.sw && !this.res ? Math.min(pt, p.T + 0.02) : pt; if (pt < 0.02 || !p.off) { const a = this.pitcher.handWorld('R', v3([0, 0, 0])); p.off = [0, 1, 2].map((i) => clamp(a.getComponent(i) - p.rel[i], -0.6, 0.6)); } pos.set(...pitchPos(p, held)); const k = pt / p.T, near = Math.max(0, 1 - k * 5); pos.x += p.off[0] * near; pos.y += p.off[1] * near; pos.z += p.off[2] * near;
        if (this.foggy) op = p.batting ? clamp((k - 0.3) * 5, 0.05, 1) : 1; if (p.ghost) op = clamp(Math.abs(k - 0.5) * 9 - 1.2, p.batting ? 0 : 0.18, 1);
        const known = k > p.read || !p.batting; this.trailCol.set(p.fire ? '#ff6a1a' : known ? PITCHES[p.type].color : '#ffffff'); this.pitchTrail(p, held, op, p.fire ? 2.2 : 1);
        if ((p.fire || this.ballKind === 'fire') && Math.random() < 0.7) this.burst(pos.toArray(), 3, 1.2, ['#ff7a1a', '#ffd23d'], 0.35);
      } this.ball.material.opacity = op;
    } else if (p && !this.caught && pt >= p.T + 0.13) { this.caught = true; this.trail.count = 0; if (this.res?.kind === 'hbp') { sfx.punch(true); this.shake = 0.12; this.burst([p.target[0], p.target[1], 0], 26, 2.4, ['#fff', '#ffd23d'], 0.4); } else if (!this.res?.hit) sfx.mitt(); }
    else if (this.play === null) this.trail.count = 0;
    this.ball.visible = show;
    // fielders
    const hit = hitting && this.play.m.kind === 'play', h = hit ? now - this.play.at : 0, pl = this.play?.m.play;
    this.field.forEach((f, i) => {
      const o = f.root.position, px = o.x, pz = o.z, j = hit && f.job, main = j && !j.cover; let tx = f.home.x, tz = f.home.z, pose = E ? POSE.arms : p && pt > -0.6 ? POSE.ready : i % 3 === 1 ? POSE.wait : POSE.stand, rate = 7, face = null;
      f.gaze = watch || (p ? mound : plate);
      if (j) { const k = clamp((h - 0.25) / Math.max(0.3, j.t - 0.25), 0, 1), e = k < 0.12 ? (k * k) / 0.24 : k - 0.06 * (1 - k) / 0.88; tx += (j.x - tx) * e; tz += (j.z - tz) * e; }
      if (main && pl.self && h > pl.time) { const b = BASES[pl.throwTo], k = clamp((h - pl.time) / Math.max(0.3, pl.arrive - pl.time), 0, 1); tx += (b[0] - tx) * k; tz += (b[1] - tz) * k; }
      if (main && pl.error && h > pl.time + 0.45) { const e = this.dropSpot(pl), k = clamp((h - pl.time - 0.45) / 0.8, 0, 1); tx += (e[0] - tx) * k; tz += (e[1] - tz) * k; }
      const near = th && i + 2 === th.cover ? clamp((now - th.set) / (th.arr - 0.12 - th.set), 0, 1) : 0; if (near) { const b = BASES[th.base], n = BASES[th.from + 1], s = (th.pick ? -1 : 1) * 0.022; tx += (b[0] + (n[0] - BASES[th.from][0]) * s - tx) * near; tz += (b[1] + (n[1] - BASES[th.from][1]) * s - tz) * near; } // just beside the bag, so the runner has room
      if (!j && hit && h > 0.4) { const k = Math.min(1, (h - 0.4) / 3) * 0.1; tx += (pos.x - tx) * k; tz += (pos.z - tz) * k; }
      o.set(tx, 0, tz); const moved = Math.hypot(tx - px, tz - pz), speed = Math.min(9, moved / Math.max(dt, 1e-3)); f.vel = (f.vel || 0) + (speed - (f.vel || 0)) * Math.min(1, dt * 10); if (moved < 3) f.ph = (f.ph || i * 0.3) + moved / (1.1 + f.vel * 0.29);
      if (f.vel > 0.9 && (hit || near)) { pose = runAt(f.ph, clamp(f.vel / 6.5, 0.25, 1)); rate = 24; face = near ? BASES[th.base] : j ? [j.x, j.z] : [pos.x, pos.z]; }
      if (near > 0.93) { pose = now < th.arr + 0.1 ? POSE.stretch : now < th.arr + 0.9 && !th.wild ? POSE.scoop : POSE.stand; rate = 14; face = th.pick ? [0, MOUND_Z] : [0, 0]; }
      if (main) {
        const left = pl.time - h, high = pl.at[1] > 1.55; if (left < 0.28 && left > -0.12) { pose = pl.ground || pl.at[1] < 0.5 ? POSE.scoop : high ? POSE.high : POSE.chest; rate = 16; face = [this.play.from[0], this.play.from[2]]; }
        if (left <= -0.12 && pl.throwTo && !pl.self) { const b = BASES[pl.throwTo % 4], q = h - this.letGo(pl); if (q < 0.9) { f.play(this.rooted(throwAt(Math.max(-0.3, q))), t, dt, 'throw'); face = [b[0], b[1]]; pose = null; } }
        else if (pl.error && left <= -0.12 && left > -1.5) { pose = left > -0.45 ? POSE.stand : POSE.scoop; rate = 12; }
        else if (pl.error && left <= -1.5) { pose = POSE.stand; face = [0, -19]; }
        else if (left <= -0.12) pose = pl.bases ? POSE.stand : POSE.arms;
      } else if (j && h > j.t - 0.1) {
        pose = h < j.end ? POSE.stretch : POSE.stand; rate = 9; face = j.look || [pl.at[0], pl.at[2]];
        if (pl.relay && i + 2 === pl.cover && h > pl.arrive) { const q = h - pl.arrive - THROW; face = BASES[pl.relay.to]; if (q < 0.9) { f.play(this.rooted(throwAt(Math.max(-0.3, q))), t, dt, 'throw'); pose = null; } else pose = POSE.stand; }
      }
      if (!hit && !near) face = [0, 0]; else if (!face) face = [pos.x, pos.z]; const want = Math.atan2(face[0] - tx, face[1] - tz); let d = want - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.root.rotation.set(0, f.root.rotation.y + d * Math.min(1, dt * 11), 0);
      if (pose) f.ease(pose, t + i, dt, rate);
    });
    // runners
    if (hit && pl.result === 'HR' && h > pl.time + 0.4) return this.stepEncore(now, t, dt, h);
    this.runners.forEach((f, i) => {
      if (!f.root.visible) return; if (f.go) return this.stepGo(f, now, t, dt); const r = f.run; f.gaze = watch && !r ? watch : r ? null : mound; if (!r) return f.ease(p ? POSE.lead : POSE.wait, t + i, dt, 6);
      if (r.tag && now < r.t0) { const b = BASES[r.from], w = Math.min(1, dt * 3), o = f.root.position; o.x += (b[0] - o.x) * w; o.z += (b[1] - o.z) * w; return f.ease(POSE.lead, t + i, dt, 6); } // back on the bag, waiting for the catch
      if (r.off) { const b = BASES[r.from], c = BASES[(r.from + 1) % 4], u = Math.min(1, (now - r.t0) / (r.off + 0.1)), k = r.lead * (1 - u) + (r.lead > 0.1 ? 0.05 : 0.13) * Math.sin(Math.PI * u), o = f.root.position, px = o.x, pz = o.z; o.set(b[0] + (c[0] - b[0]) * k, 0, b[1] + (c[1] - b[1]) * k); const m = Math.hypot(o.x - px, o.z - pz); if (m > 1e-4) f.root.rotation.set(0, Math.atan2(o.x - px, o.z - pz), 0); f.ph = (f.ph || 0) + m / 2; f.ease(u < 1 ? runAt(f.ph, 0.8) : POSE.hips, t, dt, 20); if (now - this.play.at > r.end) f.root.visible = false; return; } // caught too far off the bag
      const raw = Math.max(0, now - r.t0) / r.per, len = r.to - r.from, k = raw < 0.3 ? (raw * raw) / 0.6 : raw - 0.15 + 0.15 * clamp((raw - 0.3) / Math.max(0.2, len - 0.3), 0, 1), q = Math.min(r.to, r.from + Math.max(r.tag ? 0 : r.lead, k)), a = Math.floor(Math.min(q, r.to - 1e-4)), A = BASES[a % 4], Bn = BASES[(a + 1) % 4], u = q - a, o = f.root.position, px = o.x, pz = o.z;
      // rounding a base bows the path outward, the way runners really turn
      const nx = -(Bn[1] - A[1]) / 27.4, nz = (Bn[0] - A[0]) / 27.4, bow = len > 1 ? -Math.sin(u * Math.PI) * 1.7 * clamp((now - r.born) * 1.4, 0, 1) : 0; o.set(A[0] + (Bn[0] - A[0]) * u + nx * bow, 0, A[1] + (Bn[1] - A[1]) * u + nz * bow);
      const moved = Math.hypot(o.x - px, o.z - pz), done = q >= r.to; if (moved > 1e-4 && moved < 3) { const w = Math.atan2(o.x - px, o.z - pz); let d = w - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.root.rotation.set(0, f.root.rotation.y + d * Math.min(1, dt * (raw < 0.1 ? 30 : 12)), 0); }
      if (this.p?.warp && !done && i === 0 && Math.random() < 0.6) this.burst([o.x, 0.8, o.z], 4, 1.5, [this.players[1 - this.state.pitcher].look.glow], 0.5);
      const v = moved / Math.max(dt, 1e-3), walk = !this.play; f.ph = (f.ph || 0) + (moved < 3 ? moved / (walk ? 1.7 : 1.3 + Math.min(v, 9) * 0.27) : 0);
      done ? f.ease(r.to >= 4 ? POSE.arms : POSE.hips, t, dt, 7) : f.ease(runAt(f.ph, walk || mood?.hr ? 0.5 : 1), t, dt, 28); if ((r.out && this.play && now - this.play.at > r.end) || (done && r.to >= 4 && now - r.t0 > r.per * (r.to - r.from) + 1.4)) f.root.visible = false;
    });
  }
  dropSpot(pl) { const a = pl.who * 2.4 + pl.at[0]; return [pl.at[0] + Math.sin(a) * 2, pl.at[2] + 1 + Math.cos(a) * 0.8]; } // where a dropped ball rolls to
  along(pose, z) { const p = Float32Array.from(pose); for (const k of ['pel', 'hR', 'hL', 'fR', 'fL']) p[AT[k] + 2] += z; return p; } // the pitcher ends up a stride in front of the rubber
  letGo(pl) { const b = pl.throwTo && BASES[pl.throwTo % 4]; return pl.tags ? Math.max(pl.time + THROW, pl.arrive - Math.hypot(b[0] - pl.at[0], b[1] - pl.at[2]) / 30) : pl.time + THROW; } // when the fielder's throw leaves his hand: on a deep fly he has to stop and turn first
  rooted(p) { const q = Float32Array.from(p), z = q[AT.pel + 2]; for (const k of ['pel', 'hR', 'hL', 'fR', 'fL']) q[AT[k] + 2] -= z; return q; }
  dropBat() { const b = this.batter.bat; if (!b) return; const m = new THREE.Mesh(b.geometry, b.material); b.getWorldPosition(m.position); b.getWorldQuaternion(m.quaternion); m.scale.setScalar(1.02); m.castShadow = true; this.actors.add(m); this.lostBat = m; this.batV = v3([this.bSide * 1.1, 1.1, 0.5]); this.batW = v3([Math.random() * 2 - 1, 0.6, this.bSide]).normalize(); }
  stepBat(dt) { const m = this.lostBat; if (!m || !this.batV) return; this.batV.y -= 9 * dt; m.position.addScaledVector(this.batV, dt); m.rotateOnWorldAxis(this.batW, dt * 5); if (m.position.y < 0.05) { m.position.y = 0.04; this.batV = null; const d = v3([0, 1, 0]).applyQuaternion(m.quaternion); d.y = 0; m.quaternion.setFromUnitVectors(v3([0, 1, 0]), d.lengthSq() > 1e-3 ? d.normalize() : v3([1, 0, 0])); } }
  pitchTrail(p, t, op, size) { const M = new THREE.Matrix4(), q = [0, 0, 0]; let n = 0; for (let i = 1; i <= TRAIL; i++) { const s = t - i * 0.009; if (s < 0) break; pitchPos(p, s, q); const r = 0.034 * size * Math.min(1.6, this.ballSize) * (1 - i / TRAIL) * (p.ghost || this.foggy ? op : 1); M.makeScale(r, r, r).setPosition(q[0], q[1], q[2]); this.trail.setMatrixAt(n, M); this.trail.setColorAt(n, this.trailCol); n++; } this.flush(n); }
  drawTrail(pos, col, size) { this.hist.unshift(pos.clone()); if (this.hist.length > TRAIL) this.hist.pop(); const M = new THREE.Matrix4(); this.hist.forEach((h, i) => { const r = size * (1 - i / TRAIL); M.makeScale(r, r, r).setPosition(h); this.trail.setMatrixAt(i, M); this.trail.setColorAt(i, col); }); this.flush(this.hist.length); }
  flush(n) { this.trail.count = n; this.trail.instanceMatrix.needsUpdate = true; if (this.trail.instanceColor) this.trail.instanceColor.needsUpdate = true; }

  stepCamera(now, t, dt) {
    let e, l, f, k = 3.2; const F = this.map.map.fence, b = this.ball.position, up = this.cam.aspect < 0.9, low = !up && innerHeight < 520; // a phone held upright, or sideways
    switch (this.mode) {
      case 'bat': e = [-this.bSide * 0.12, 1.42, 4.1]; l = [0, 1.32, -17]; f = up ? 50 : low ? 29 : 36; k = 5; if (low) l[1] = 0.95; break;
      case 'pitch': if (this.p) { e = [1.75, 3.0, -26.5]; l = [0, up ? 0 : 1.35, 0]; f = up ? 19 : low ? 17 : 21; k = 7; } else { e = [0.7, 2.35, -20.4]; l = [0, up ? 0.75 : 0.95, 0]; f = up ? 11 : low ? 9.5 : 13.5; k = 4.5; } break;
      case 'play': {
        e = [b.x * 0.3, 8 + b.y * 0.12, 15 + b.z * 0.5]; l = [b.x, b.y * 0.85 + 0.5, b.z]; f = 44; k = 4.2; const pl = this.play?.m.play, h = this.play ? now - this.play.at : 0;
        if (pl?.result === 'HR' && this.enc?.home) { const s = now - this.enc.home; e = [Math.sin(s * 0.35) * 2.4, 1.75, -6.4]; l = [0, 1.05 + this.runners[0].root.position.y * 0.45, 0]; f = 32; k = 4; }
        else if (pl?.result === 'HR' && h > pl.time + 0.4) { const r = this.runners.find((q) => q.run?.from === 0 && q.root.visible); if (r) { if (!this.enc?.cut) { (this.enc ??= { t: now }).cut = 1; this.snap = true; } const o = r.root.position, m = Math.hypot(o.x, o.z + 19.4) || 1; e = [o.x * (1 - 6.5 / m), 1.9, (o.z + 19.4) * (1 - 6.5 / m) - 19.4]; l = [o.x, 1.15, o.z]; f = 34; k = 5; } } // trot round the bases with the hitter
        else if (pl?.tags && h > pl.time + 0.3) { const x = pl.at[0] * 0.12; e = [x, 13, 15]; l = [x, 0, -19]; f = 52; k = 3.4; } // runners tagging up: pull back so everyone on the bases is in the picture
        else if (pl?.by && h > pl.time - 1.1) { const c = h < this.letGo(pl) ? pl.at : b.toArray(), y = Math.max(1, c[1] * 0.8), d = Math.hypot(e[0] - c[0], 5 - y, e[2] - c[2]); e[1] = 5; l = [c[0], y, c[2]]; f = clamp((2 * Math.atan(3.1 / d) * 180) / Math.PI, 7, 44); k = 6; } // push in on the fielder
        break;
      }
      case 'brawl': { const w = this.fight, T = w ? now - w.t0 : 9, z = this.batter ? this.batter.root.position.z : -17.5; if (w?.intro && T < w.intro - 0.5) { e = [5.2, 1.7, z + 3.4]; l = [0, 1.3, z - 1.5]; f = 40; k = 6; } else { e = w?.out ? [4.4, 2.3, -16.6] : [4.3, 1.75, -17.5]; l = [0, w?.out ? 0.95 : 1.28, -17.5]; f = 34; k = 3.4; } break; }
      case 'steal': { const T = this.theft, far = T?.base === 2; [e, l, f] = !T ? [[0, 6, 4], [0, 1, -30], 40] : far ? [[3.2, 3, -21], [1.6, 0.9, -38.4], 21] : T.base === 1 ? [[3, 2.9, -9.5], [18.6, 0.9, -20], 24] : [[-3.5, 3, -8.5], [-18.6, 0.9, -20.4], 25]; k = 3; break; }
      case 'emote': e = [0.9, 1.6, MOUND_Z + 6.2]; l = [0, 1.12 + Math.max(0, this.pitcher ? this.pitcher.root.position.y - 0.24 : 0) * 0.5, MOUND_Z]; f = 26; k = 5; break;
      case 'locker': if (up || low) { e = [0, 1.55, MOUND_Z + 4.6]; l = [0, up ? 1.36 : 1.24, MOUND_Z]; f = 36; k = 6; break; } e = [-0.55, 1.4, MOUND_Z + 4.1]; l = [-0.6, 1.17, MOUND_Z]; f = 36; k = 6; break;
      case 'tour': { const a = t * 0.1; const big = (this.map.theme.decks ?? 1) > 1; e = big ? [Math.sin(a) * 15, 6.4 + Math.sin(t * 0.2) * 1.2, 9 + Math.cos(a) * 5] : [Math.sin(a) * 24, 9 + Math.sin(t * 0.2) * 3, 12 + Math.cos(a) * 9]; l = [Math.sin(a) * -20, 14, -F]; f = 56; k = 1.6; break; }
      default: { const a = Math.sin(t * 0.07) * 0.55; e = [Math.sin(a) * 30, 7.5, 6 + Math.cos(a) * 8]; l = [-Math.sin(a) * 60, 21, -F]; f = 58; k = 2; }
    }
    if (this.cam.aspect < 1.4 && !(up && (this.mode === 'bat' || this.mode === 'pitch'))) f *= (1.4 / this.cam.aspect) ** 0.7; // keep framing on narrow windows
    if (this.snap) { this.eye.set(...e); this.look.set(...l); this.fov = f; this.eyeV.set(0, 0, 0); this.lookV.set(0, 0, 0); this.fovV = 0; this.snap = false; }
    else { const w = k * 2, q = Math.exp(-w * dt), go = (o, vel, to) => { for (const [i, a] of [[0, 'x'], [1, 'y'], [2, 'z']]) { const d = o[a] - to[i], m = (vel[a] + w * d) * dt; o[a] = to[i] + (d + m) * q; vel[a] = (vel[a] - w * m) * q; } }; go(this.eye, this.eyeV, e); go(this.look, this.lookV, l); const d = this.fov - f, m = (this.fovV + w * d) * dt; this.fov = f + (d + m) * q; this.fovV = (this.fovV - w * m) * q; }
    this.shake *= Math.exp(-7 * dt);
    this.cam.position.copy(this.eye); const s = this.shake; if (s > 0.002) this.cam.position.add(v3([(Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 0])); this.cam.lookAt(this.look);
    const fv = this.fov; if (Math.abs(this.cam.fov - fv) > 1e-3) { this.cam.fov = fv; this.cam.updateProjectionMatrix(); }
  }
  // screen <-> strike zone plane (z = 0)
  toScreen(x, y, z = 0) { const v = new THREE.Vector3(x, y, z).project(this.cam); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }
  toPlate(sx, sy) { const v = new THREE.Vector3((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position), k = -this.cam.position.z / v.z; return [this.cam.position.x + v.x * k, this.cam.position.y + v.y * k]; }
}
