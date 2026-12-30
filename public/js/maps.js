// The ballpark itself and six other worlds; scenery.js has the rest. Everything is generated in code: no image or model files.
import * as THREE from 'three';
import { FILLS, parkFor, PATTERNS } from '/shared/parks.js';
import { SCENES, addWeather } from './scenery.js';
import { fenceAt, BASES } from '/shared/physics.js';
import { CROWD, petMaterial } from './pets.js';

export const C = (h) => new THREE.Color(h);
export const TAU = Math.PI * 2;
let seed = 7; export const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export const rr = (a, b) => a + rnd() * (b - a);

export const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 stars(vec3 d,float dens){vec3 c=vec3(0);for(int k=0;k<2;k++){float s=k==0?90.:170.;vec3 p=d*s,i=floor(p),f=fract(p)-.5;float h=h31(i+float(k)*31.);
 if(h>1.-dens){vec3 o=(vec3(h31(i+3.),h31(i+5.),h31(i+9.))-.5)*.5;float b=smoothstep(.16,0.,length(f-o));c+=b*mix(vec3(1.,.8,.6),vec3(.6,.8,1.),h31(i+12.))*(k==0?2.2:1.);}}return c;}
`;

export function shader(frag, uniforms = {}, opts = {}, vert) {
  const misty = opts.fog !== false && frag.includes('void main(){'), add = opts.blending === THREE.AdditiveBlending; delete opts.fog; // weather can thicken the air around these too
  if (misty) frag = 'uniform float fD;uniform vec3 fC;' + frag.replace('void main(){', 'void paint(){') + `\nvoid main(){paint();float fd=length(vW-cameraPosition)*fD,ff=1.-exp(-fd*fd);gl_FragColor.rgb=${add ? 'gl_FragColor.rgb*(1.-ff)' : 'mix(gl_FragColor.rgb,fC,ff)'};}`;
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, ...(misty && { fD: { value: 0 }, fC: { value: C('#000000') } }), ...uniforms },
    vertexShader: vert || 'varying vec3 vP;varying vec3 vN;varying vec2 vUv;varying vec3 vW;void main(){vP=position;vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform float t;varying vec3 vP;varying vec3 vN;varying vec2 vUv;varying vec3 vW;' + NOISE + frag, ...opts,
  });
}

// ---------- the ballpark itself ----------
export function loopRadius(map, th) { // wall distance in every direction; th = 0 is centre field
  const a = Math.abs(th), q = Math.PI / 4;
  if (a <= q) return fenceAt(map, th);
  const s = Math.min(1, (a - q) / (Math.PI * 0.42)), k = s * s * (3 - 2 * s);
  return fenceAt(map, q * Math.sign(th)) * (1 - k) + 17 * k;
}
function ribbon(map, r0, y0, r1, y1, from = -Math.PI, to = Math.PI, n = 180) {
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= n; i++) {
    const th = from + ((to - from) * i) / n, R = loopRadius(map, th), s = Math.sin(th), c = -Math.cos(th);
    pos.push(s * (R + r0), y0, c * (R + r0), s * (R + r1), y1, c * (R + r1)); uv.push(i / n, 0, i / n, 1);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function groundMaterial(map, th) {
  const m = new THREE.MeshStandardMaterial({ roughness: th.rough ?? 0.95, metalness: th.metal ?? 0, side: THREE.DoubleSide });
  const u = { gA: { value: C(th.grass[0]) }, gB: { value: C(th.grass[1]) }, dA: { value: C(th.dirt[0]) }, dB: { value: C(th.dirt[1]) }, ln: { value: C(th.line) }, gl: { value: th.glow ?? 0 }, vein: { value: C(th.vein || '#000000') }, fence: { value: map.fence }, skew: { value: map.skew || 0 }, pat: { value: th.pattern ?? 0 }, t: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP;uniform vec3 gA,gB,dA,dB,ln,vein;uniform float gl,fence,skew,t;uniform int pat;${NOISE}
      vec3 emi=vec3(0);
      float box(vec2 p,vec2 c,vec2 h,float w){vec2 d=abs(p-c)-h;float o=max(d.x,d.y);return smoothstep(w,w*.6,abs(o));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p=vWP.xz;float r=length(p),ph=atan(p.x,-p.y);float a=(p.x-p.y)*.70711,b=(-p.x-p.y)*.70711;
      float px=fwidth(r)+.004;float F=fence*(.86+.14*cos(2.*ph))*(1.+skew*sin(ph));
      float fine=n3(vec3(p*7.,1.))*.5+n3(vec3(p*28.,2.))*.5,big=fbm(vec3(p*.09,3.));
      float st=0.;
      if(pat==0)st=smoothstep(-.06,.06,sin((p.x+p.y)*.52));
      else if(pat==1)st=abs(smoothstep(-.06,.06,sin(p.x*.5))-smoothstep(-.06,.06,sin(p.y*.5)));
      else if(pat==2)st=smoothstep(-.08,.08,sin(r*.62));
      else st=smoothstep(.35,.65,big);
      vec3 grass=mix(gA,gB,st)*(.74+.5*fine)*(.8+.45*big);
      vec3 dirt=mix(dA,dB,big)*(.78+.45*fine);
      float mound=length(p-vec2(0.,-18.4));
      float inf=step(-2.2,a)*step(-2.2,b)*smoothstep(29.3+.15,29.3-.15,length(p-vec2(0.,-18.4)));
      float sq=smoothstep(0.,.12,min(min(a-1.6,b-1.6),min(25.8-a,25.8-b)));
      float cut=min(min(length(vec2(a-27.4,b)),length(vec2(a,b-27.4))),length(vec2(a-27.4,b-27.4)));
      sq*=smoothstep(3.6,3.75,cut);
      float d=inf*(1.-sq);
      d=max(d,smoothstep(4.1,3.95,r));d=max(d,smoothstep(2.75,2.6,mound));
      d=max(d,smoothstep(F-4.6,F-4.4,r)*step(abs(ph),.82));
      vec3 col=mix(grass,dirt,d);
      float w=.055+px*.5;
      float L=max(smoothstep(w,w*.5,abs(a))*step(1.4,b),smoothstep(w,w*.5,abs(b))*step(1.4,a))*step(r,F);
      if(r<4.)L=max(L,max(box(p,vec2(-.95,0.),vec2(.55,.95),.04),box(p,vec2(.95,0.),vec2(.55,.95),.04)));
      col=mix(col,ln*(.85+.2*fine),L);
      emi=ln*L*gl;
      if(dot(vein,vec3(1.))>.01){float v=1.-abs(2.*fbm(vec3(p*.07,t*.02))-1.);float e=smoothstep(.965,.995,v)*(1.-d*.8);emi+=vein*e*(.6+.4*sin(t*1.3+r*.1));}
      diffuseColor.rgb=col;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emi;');
  };
  return m;
}

function buildPark(map, th, scene, tick) {
  const g = new THREE.Group(); scene.add(g);
  // ground with a rim, so floating parks have a real edge
  const n = 200, pos = [0, 0, 0], idx = [];
  for (let i = 0; i <= n; i++) { const a = -Math.PI + (TAU * i) / n, R = loopRadius(map, a) + (Math.abs(a) < 0.82 ? 9 : 20); pos.push(Math.sin(a) * R, 0, -Math.cos(a) * R); if (i < n) idx.push(0, i + 2, i + 1); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
  if (gg.attributes.normal.getY(0) < 0) { idx.reverse(); gg.setIndex(idx); gg.computeVertexNormals(); }
  const gm = groundMaterial(map, th), ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; g.add(ground);
  tick.push((t) => { gm.userData.u.t.value = t; });
  // mound
  const mound = new THREE.Mesh(new THREE.SphereGeometry(2.7, 40, 10, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: C(th.dirt[0]).lerp(C(th.dirt[1]), 0.4), roughness: 1 }));
  mound.scale.y = 0.095; mound.position.set(0, 0, -18.4); mound.receiveShadow = true; g.add(mound);
  const white = new THREE.MeshStandardMaterial({ color: '#fff', emissive: C(th.line), emissiveIntensity: 0.12 + (th.glow || 0) * 0.12, roughness: 0.6 });
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.05, 0.15), white); rubber.position.set(0, 0.27, -18.4); g.add(rubber);
  for (const [x, z] of BASES.slice(1)) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.7), white); b.rotation.y = Math.PI / 4; b.position.set(x, 0.06, z); g.add(b); }
  const ps = new THREE.Shape(); ps.moveTo(-0.22, 0); ps.lineTo(0.22, 0); ps.lineTo(0.22, 0.22); ps.lineTo(0, 0.44); ps.lineTo(-0.22, 0.22); ps.closePath();
  const plate = new THREE.Mesh(new THREE.ShapeGeometry(ps), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.18, side: THREE.DoubleSide })); plate.rotation.x = Math.PI / 2; plate.position.y = 0.015; g.add(plate);
  // wall
  const wm = new THREE.MeshStandardMaterial({ color: C(th.wall), roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide });
  const trim = new THREE.MeshBasicMaterial({ color: C(th.trim).multiplyScalar(th.trimPower ?? 2.2), side: THREE.DoubleSide });
  const Q = 0.79; g.add(new THREE.Mesh(ribbon(map, 0, 0, 0, map.wall, -Q, Q, 90), wm), new THREE.Mesh(ribbon(map, -0.02, map.wall, 0.35, map.wall + 0.02, -Q, Q, 90), trim), new THREE.Mesh(ribbon(map, -0.03, map.wall - 0.22, -0.03, map.wall, -Q, Q, 90), trim));
  for (const s of [-1, 1]) { // seating down both lines and behind home
    const a = s < 0 ? -Math.PI : Q, b = s < 0 ? -Q : Math.PI;
    g.add(new THREE.Mesh(ribbon(map, 0, 0, 0, 1.3, a, b, 90), wm), new THREE.Mesh(ribbon(map, -0.03, 1.2, 0.2, 1.32, a, b, 90), trim));
    // foul pole
    const F = fenceAt(map, (s * Math.PI) / 4), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 16, 8), trim); pole.position.set(s * F * 0.7071, 8, -F * 0.7071); g.add(pole);
  }
  // batter's eye: a dark board in dead centre so the ball is always readable against bright skies
  const eyeZ = -fenceAt(map, 0) - 2.5, eyeH = Math.max(9.5, map.wall + 3), bye = new THREE.Mesh(new THREE.BoxGeometry(17, eyeH, 0.6), new THREE.MeshStandardMaterial({ color: '#0d0b16', roughness: 1 })), rim = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.16, 0.7), trim); bye.position.set(0, eyeH / 2, eyeZ); rim.position.set(0, eyeH, eyeZ); g.add(bye, rim);
  const decks = th.decks ?? 1, rows = decks ? 8 : 4, seat = new THREE.MeshStandardMaterial({ color: C(th.stand), roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide }), spots = [];
  for (let r = 0; r < rows; r++) for (const s of [-1, 1]) {
    const a = s < 0 ? -Math.PI : 0.92, b = s < 0 ? -0.92 : Math.PI, y = 1.3 + r * 0.85, d = 0.2 + r * 1.35;
    g.add(new THREE.Mesh(ribbon(map, d, y, d + 1.35, y, a, b, 70), seat), new THREE.Mesh(ribbon(map, d + 1.35, y, d + 1.35, y + 0.85, a, b, 70), seat));
    let ang = Math.abs(a) < Math.abs(b) ? a : b; const end = s * Math.PI;
    while (Math.abs(ang) < Math.PI) { const R = loopRadius(map, ang) + d + 0.7; if (rnd() < th.fill) spots.push([Math.sin(ang) * R, y + 0.42, -Math.cos(ang) * R, ang]); ang += (s * rr(0.75, 1.15)) / R; if (Math.abs(ang) > Math.abs(end)) break; }
  }
  const cheer = { value: 0.15 }, tt = { value: 0 }, fur = petMaterial(cheer, tt), cast = CROWD[th.crowd], kinds = spots.map(() => Math.floor(rnd() * cast.length)), lights = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.34, 2, 5), new THREE.MeshBasicMaterial(), spots.length); let nl = 0;
  lights.material.onBeforeCompile = (s) => { s.uniforms.cheer = cheer; s.uniforms.tt = tt; s.vertexShader = 'uniform float cheer,tt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat pz=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7;transformed.y+=abs(sin(tt*(5.+fract(pz)*3.)+pz))*cheer*.55;'); };
  const M = new THREE.Matrix4(), gc = th.fanLights.map((h) => C(h).multiplyScalar(2)), part = (s) => (s[3] < 0 ? 0 : 3) + (Math.abs(s[3]) > 2.3 ? 2 : Math.abs(s[3]) > 1.4 ? 1 : 0), pets = cast.flatMap(([make], k) => { const g = make(th.fans[k % th.fans.length]); return [0, 1, 2, 3, 4, 5].map((q) => new THREE.InstancedMesh(g, fur, spots.filter((s, i) => kinds[i] === k && part(s) === q).length)); }), at = pets.map(() => 0); // six sections of the stands, so the ones behind the camera are skipped
  spots.forEach((s, i) => {
    const k = kinds[i], w = k * 6 + part(s), n = at[w]++, z = rr(0.88, 1.12), coat = cast[k][1]; M.makeRotationY(Math.atan2(-s[0], -14 - s[2]) + rr(-0.25, 0.25)).scale(new THREE.Vector3(z, z, z)).setPosition(s[0], s[1] - 0.42, s[2]); pets[w].setMatrixAt(n, M); pets[w].setColorAt(n, C(coat[Math.floor(rnd() * coat.length)]).multiplyScalar(rr(0.85, 1.05)));
    if (rnd() < 0.16) { M.makeRotationZ(rr(-0.5, 0.5)).setPosition(s[0] + Math.cos(s[3]) * 0.4, s[1] + 0.5, s[2] + Math.sin(s[3]) * 0.4); lights.setMatrixAt(nl, M); lights.setColorAt(nl++, gc[Math.floor(rnd() * gc.length)]); }
  });
  lights.count = nl; if (spots.length) g.add(...pets.filter((p) => p.count), lights);
  tick.push((t, dt) => { tt.value = t; cheer.value += (0.12 - cheer.value) * Math.min(1, dt * 0.5); });
  if (decks > 1) upperDeck(map, th, g, wm, trim, seat, cheer, tt);
  if (th.real || map.custom) extras(map, th, g, wm, trim);
  numbers(map, g); const flag = pennant(map, th, g, tick);
  // light towers
  const lamp = new THREE.MeshBasicMaterial({ color: C(th.lamp).multiplyScalar(3) }), mast = new THREE.MeshStandardMaterial({ color: C(th.wall), metalness: 0.6, roughness: 0.4 });
  for (const a of [-2.2, -1.5, -0.95, 0.95, 1.5, 2.2]) {
    const R = loopRadius(map, a) + (decks > 1 ? 23 : 15), x = Math.sin(a) * R, z = -Math.cos(a) * R, h = decks > 1 ? 33 : 26, tw = new THREE.Group(); tw.position.set(x, 0, z); tw.lookAt(0, 0, -15);
    const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.7, h, 6), mast); m1.position.y = h / 2; tw.add(m1);
    for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), lamp); l.position.set(((i % 4) - 1.5) * 1.25, h + Math.floor(i / 4) * 1.2, 0.3); tw.add(l); }
    g.add(tw);
  }
  // scoreboard
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 384; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sa = -0.42, sR = fenceAt(map, sa) + 9, board = new THREE.Group(); board.position.set(Math.sin(sa) * sR, map.wall + 9.5, -Math.cos(sa) * sR); board.lookAt(0, 5, 0);
  board.add(new THREE.Mesh(new THREE.BoxGeometry(33, 13, 0.8), mast)); const scr = new THREE.Mesh(new THREE.PlaneGeometry(31.6, 11.8), new THREE.MeshBasicMaterial({ map: tex })); scr.position.z = 0.42; board.add(scr);
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 16, 6), mast); leg.position.set(s * 12, -9, -0.6); board.add(leg); }
  g.add(board);
  const drawBoard = (names, st) => {
    const c = cv.getContext('2d'); c.fillStyle = '#0b0a12'; c.fillRect(0, 0, 1024, 384); c.fillStyle = th.trim; c.fillRect(0, 0, 1024, 8);
    c.textBaseline = 'middle'; c.font = '700 44px "Big Shoulders Display"'; c.fillStyle = th.trim; c.fillText(map.name.toUpperCase(), 36, 52);
    c.font = '900 104px "Big Shoulders Display"'; c.fillStyle = '#f6ecd8';
    [1, 0].forEach((i, k) => { const y = 158 + k * 130; c.textAlign = 'left'; c.fillText((names?.[i] || (i ? 'AWAY' : 'HOME')).toUpperCase().slice(0, 12), 36, y, 720); c.textAlign = 'right'; c.fillText(String(st?.score[i] ?? 0), 985, y); }); c.textAlign = 'left'; tex.needsUpdate = true;
  };
  drawBoard();
  return { group: g, cheer: (v) => { cheer.value = Math.max(cheer.value, v); }, drawBoard };
}

// a second level with a roof; its fans are far away, so simple round ones will do
function upperDeck(map, th, g, wm, trim, seat, cheer, tt) {
  const spots = [], y0 = 11.2, d0 = 8.6, rows = 7, roof = new THREE.MeshStandardMaterial({ color: C(th.wall).lerp(C('#ffffff'), 0.12), roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const a = s < 0 ? -Math.PI : 1.12, b = s < 0 ? -1.12 : Math.PI, R = (r0, y, r1, y1, m) => g.add(new THREE.Mesh(ribbon(map, r0, y, r1, y1, a, b, 70), m)), top = y0 + rows, back = d0 + rows * 1.3;
    R(d0, y0 - 1.6, d0, y0 + 0.9, wm); R(d0 - 0.03, y0 + 0.7, d0 - 0.03, y0 + 0.9, trim); R(d0, y0 - 1.6, back, y0 - 1.6, wm); R(back, 0, back, top + 6, wm); R(d0 + 2.4, top + 7.4, back + 0.6, top + 5.4, roof); R(d0 + 2.4, top + 7, d0 + 2.4, top + 7.5, trim);
    for (let r = 0; r < rows; r++) { const y = y0 + r, d = d0 + r * 1.3; R(d, y, d + 1.3, y, seat); R(d + 1.3, y, d + 1.3, y + 1, seat); for (let q = s * 1.14; Math.abs(q) < Math.PI; q += (s * rr(0.85, 1.25)) / (loopRadius(map, q) + d)) if (rnd() < th.fill) { const k = loopRadius(map, q) + d + 0.7; spots.push([Math.sin(q) * k, y + 0.45, -Math.cos(q) * k]); } }
    for (let q = s * 1.2; Math.abs(q) < Math.PI; q += s * 0.19) { const k = loopRadius(map, q) + d0 + 3, m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, rows + 5, 6), wm); m.position.set(Math.sin(q) * k, y0 + (rows + 5) / 2 + 1.6, -Math.cos(q) * k); g.add(m); }
  }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 }), im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.27, 0.42, 2, 6), mat, spots.length), M = new THREE.Matrix4(), cols = [...CROWD[th.crowd].flatMap((k) => k[1]), ...th.fans.slice(0, 2)]; if (!spots.length) return;
  mat.onBeforeCompile = (q) => { q.uniforms.cheer = cheer; q.uniforms.tt = tt; q.vertexShader = 'uniform float cheer,tt;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat pz=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7;transformed.y+=abs(sin(tt*(5.+fract(pz)*3.)+pz))*cheer*.55;'); };
  spots.forEach((p, i) => { im.setMatrixAt(i, M.makeTranslation(...p)); im.setColorAt(i, C(cols[Math.floor(rnd() * cols.length)])); }); g.add(im);
}
// dugouts, a backstop net and on-deck circles
function extras(map, th, g, wm, trim) {
  const dark = new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 1 }), wood = new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: 0.9 });
  for (const s of [-1, 1]) { const a = s * 1.95, R = loopRadius(map, a) - 0.9, d = new THREE.Group(), add = (w, h, z, m, x, y, k) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, z), m); b.position.set(x, y, k); d.add(b); }; d.position.set(Math.sin(a) * R, 0, -Math.cos(a) * R); d.lookAt(0, 0, -12);
    add(13, 0.22, 2.8, wm, 0, 2.35, 0); add(13, 0.12, 0.12, trim, 0, 2.42, 1.42); add(13, 2.2, 0.1, dark, 0, 1.1, -0.9); add(12, 0.12, 0.5, wood, 0, 0.5, -0.5); for (const x of [-6.4, -2.1, 2.1, 6.4]) add(0.12, 2.3, 0.12, wm, x, 1.15, 1.3); for (const x of [-6.45, 6.45]) add(0.12, 2.3, 2.2, wm, x, 1.15, 0); g.add(d);
    const od = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), new THREE.MeshStandardMaterial({ color: C(th.wall), roughness: 1 })); od.rotation.x = -Math.PI / 2; od.position.set(s * 9.5, 0.03, 4.5); g.add(od); }
  const net = new THREE.MeshBasicMaterial({ color: '#c8ccd4', transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false }); for (const [a, b] of [[-Math.PI, -2.55], [2.55, Math.PI]]) g.add(new THREE.Mesh(ribbon(map, 0, 1.3, 0.4, 9, a, b, 24), net));
}
// distances painted on the wall, in feet
function numbers(map, g) {
  for (const a of [-0.74, -0.36, 0.36, 0.74]) { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const c = cv.getContext('2d'); c.font = '900 62px "Big Shoulders Display",Impact,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(String(Math.round(fenceAt(map, a) * 3.281)), 64, 36);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const h = Math.min(2.6, map.wall * 0.62), m = new THREE.Mesh(new THREE.PlaneGeometry(h * 2, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85 })), R = fenceAt(map, a) - 0.95; m.position.set(Math.sin(a) * R, map.wall * 0.46, -Math.cos(a) * R); m.lookAt(0, map.wall * 0.46, 0); g.add(m); }
}
// a flag in centre that shows which way the wind blows
function pennant(map, th, g, tick) {
  const [wx, wz] = map.wind, v = Math.hypot(wx, wz), P = new THREE.Group(), z = -fenceAt(map, 0) - 3.4, top = Math.max(9.5, map.wall + 3) + 9, pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, top, 6), new THREE.MeshStandardMaterial({ color: '#dfe3ea', metalness: 0.6, roughness: 0.4 })); pole.position.y = top / 2; P.add(pole);
  const geo = new THREE.PlaneGeometry(6, 3.2, 16, 1).translate(3, 0, 0), mat = new THREE.MeshStandardMaterial({ color: C(th.trim), emissive: C(th.trim), emissiveIntensity: 0.25, side: THREE.DoubleSide, roughness: 0.9 }), u = { value: 0 };
  mat.onBeforeCompile = (s) => { s.uniforms.ft = u; s.vertexShader = 'uniform float ft;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.z+=sin(position.x*1.3-ft*${(3 + v * 2.2).toFixed(1)})*position.x*.09;transformed.y-=position.x*position.x*${Math.max(0, 0.075 - v * 0.05).toFixed(3)};transformed.x*=${Math.min(1, 0.55 + v * 0.3).toFixed(2)};`); };
  const f = new THREE.Mesh(geo, mat); f.position.y = top - 1.7; f.rotation.y = v > 0.05 ? Math.atan2(-wz, wx) : 0.4; P.add(f); P.position.set(11, 0, z); g.add(P); tick.push((t) => { u.value = t; }); return P;
}

// ---------- scenery helpers ----------
export const sky = (scene, frag, u) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 32), shader('void main(){vec3 d=normalize(vP);vec3 col=vec3(0);' + frag + 'gl_FragColor=vec4(col,1.);}', u, { side: THREE.BackSide, depthWrite: false, fog: false })); m.renderOrder = -10; scene.add(m); return m; };
export const animate = (tick, ...ms) => tick.push((t) => ms.forEach((m) => { m.uniforms.t.value = t; }));
export function drift(scene, tick, { n = 500, size = [240, 60, 240], center = [0, 28, -50], vel = [0, 1, 0], color = '#fff', px = 60, sway = 1, power = 1 }) {
  const p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = rnd() * size[k]; s[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, sz: { value: new THREE.Vector3(...size) }, ce: { value: new THREE.Vector3(...center) }, ve: { value: new THREE.Vector3(...vel) }, col: { value: C(color).multiplyScalar(power) }, px: { value: px }, sw: { value: sway } },
    vertexShader: 'attribute float s;uniform float t,px,sw;uniform vec3 sz,ce,ve;varying float a;void main(){vec3 p=mod(position+ve*t*(.5+s),sz)-sz*.5+ce;p.x+=sin(t*.7+s*40.)*sw;p.z+=cos(t*.6+s*70.)*sw;vec4 m=viewMatrix*vec4(p,1.);a=.35+.65*abs(sin(t*(1.+s*2.)+s*50.));gl_Position=projectionMatrix*m;gl_PointSize=clamp(px*(.4+s)/-m.z,1.,14.);}',
    fragmentShader: 'uniform vec3 col;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(col,smoothstep(.5,.0,d)*a);}' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); animate(tick, m);
}
export function terrain(scene, map, mat, height, r1 = 750, inner = 6) { // rolling land outside the park
  const A = 160, R = 46, pos = [], idx = [];
  for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) {
    const a = (i / A) * TAU, th = ((a + Math.PI) % TAU) - Math.PI, r0 = loopRadius(map, th) + (Math.abs(th) < 0.82 ? inner : 17), k = j / R, r = r0 + (r1 - r0) * k * k;
    const x = Math.sin(a) * r, z = -Math.cos(a) * r; pos.push(x, height(x, z, r - r0) - 0.15, z);
    if (i < A && j < R) { const q = i * (R + 1) + j; idx.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(R >> 1) < 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, mat); scene.add(m); return m;
}
export const vnoise = (() => { const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }; const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }; return (x, y) => n(x, y) * 0.55 + n(x * 2.1, y * 2.1) * 0.28 + n(x * 4.3, y * 4.3) * 0.17; })();
export function underside(scene, map, color, depth = 60) { // the rock a floating park sits on
  const A = 72, rings = 7, pos = [], idx = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= A; i++) { const a = -Math.PI + (TAU * i) / A, R = (loopRadius(map, a) + (Math.abs(a) < 0.82 ? 9 : 20)), k = j / rings, s = (1 - k * k * 0.9) * (j ? 0.86 + 0.28 * vnoise(i * 0.7 + 9, j * 1.3) : 1); pos.push(Math.sin(a) * R * s, -k * depth - (j ? vnoise(i * 0.5, j) * 9 : 0.02), -Math.cos(a) * R * s); if (j < rings && i < A) { const q = j * (A + 1) + i; idx.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true, side: THREE.DoubleSide })));
}
export function planet(scene, tick, { pos, r, frag, sun = [0.6, 0.5, 0.5], rim = '#88bbff', spin = 0.004, u = {} }) {
  const m = shader(`uniform vec3 sun,rim;void main(){vec3 n=normalize(vN),q=normalize(vP);float ca=cos(t*${spin.toFixed(4)}),sa=sin(t*${spin.toFixed(4)});q.xz=mat2(ca,-sa,sa,ca)*q.xz;vec3 col=vec3(1);${frag}
    float l=smoothstep(-.15,.75,dot(n,normalize(sun)));vec3 v=normalize(cameraPosition-vW);float f=pow(1.-max(dot(n,v),0.),3.);col=col*(l*1.25+.015)+rim*f*(l*1.4+.05);gl_FragColor=vec4(col,1.);}`, { sun: { value: new THREE.Vector3(...sun) }, rim: { value: C(rim) }, ...u }, { fog: false });
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), m); s.position.set(...pos); scene.add(s); animate(tick, m); return s;
}
export function lights(scene, { hemi, ground, hi = 1, sun, si = 2.5, dir = [40, 60, 20], fill, fi = 0.6 }) {
  scene.add(new THREE.HemisphereLight(hemi, ground, hi));
  const d = new THREE.DirectionalLight(sun, si); d.position.set(...dir); d.target.position.set(0, 0, -14); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); const c = d.shadow.camera; c.left = -32; c.right = 32; c.top = 32; c.bottom = -32; c.far = 180; d.shadow.bias = -0.0006; d.shadow.normalBias = 0.03;
  scene.add(d, d.target); scene.userData.sky = { hemi, ground, sun, dir, lamp: d, rim: 0.1 + 0.05 * Math.min(3.4, si) };
  // floodlight on home plate so faces are never lost in the dark
  const f = new THREE.DirectionalLight(fill || '#fff', fi); f.position.set(-10, 18, 24); f.target.position.set(0, 1, -10); scene.add(f, f.target);
  const b = new THREE.DirectionalLight(fill || '#fff', fi); b.position.set(12, 16, -50); b.target.position.set(0, 1, 0); scene.add(b, b.target);
}
export function rocks(scene, tick, { n, color, area, size, emissive = '#000', spin = true, geo }) {
  const m = new THREE.InstancedMesh(geo || new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, emissive, emissiveIntensity: 1 }), n), d = [], o = new THREE.Object3D();
  for (let i = 0; i < n; i++) d.push({ p: area(i), s: rr(...size), r: [rr(0, 6), rr(0, 6)], v: rr(-0.12, 0.12), q: [rr(0.7, 1.3), rr(0.6, 1.1)] });
  const place = (t) => { d.forEach((k, i) => { o.position.set(k.p[0], k.p[1] + Math.sin(t * 0.3 + i) * (spin ? 1.2 : 0), k.p[2]); o.rotation.set(k.r[0] + t * k.v, k.r[1] + t * k.v * 0.7, 0); o.scale.set(k.s * k.q[0], k.s * k.q[1], k.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; };
  place(0); m.frustumCulled = false; scene.add(m); if (spin) tick.push(place); return m;
}
export const ringArea = (r0, r1, y0, y1, a0 = 0, a1 = TAU) => () => { const a = rr(a0, a1), r = rr(r0, r1); return [Math.sin(a) * r, rr(y0, y1), -Math.cos(a) * r]; };

// ---------- the six worlds ----------
const WORLDS = {
  tranquility: {
    th: { grass: ['#8a8c96', '#74767f'], dirt: ['#4c4b52', '#5e5a5f'], line: '#dff6ff', glow: 1.3, pattern: 2, wall: '#2c3140', trim: '#7fe3ff', stand: '#4a4e5c', lamp: '#eaf6ff', fans: ['#d9dee8', '#5e88c9', '#e0a84f', '#444a5a'], fanLights: ['#7fe3ff', '#ffffff', '#ffb14f'] },
    build(s, map, tick) {
      const k = sky(s, 'col=stars(d,.06);float b=exp(-pow(dot(d,normalize(vec3(.35,.75,.3)))*2.6,2.));float n=fbm(d*5.);col+=b*vec3(.035,.035,.075)*(n*1.8)+b*stars(d.zxy,.12)*.5;');
      animate(tick, k.material);
      lights(s, { hemi: '#8fa9d8', ground: '#3a3a44', hi: 0.7, sun: '#fff4e0', si: 3.4, dir: [-46, 42, 30], fill: '#bcd4ff', fi: 0.55 });
      planet(s, tick, { pos: [130, 330, -1020], r: 175, sun: [-0.75, 0.35, 0.55], rim: '#5fb0ff', spin: 0.01, frag: `float c=fbm(q*2.4+3.);float land=smoothstep(.5,.54,c);vec3 sea=mix(vec3(.01,.06,.22),vec3(.02,.2,.42),fbm(q*6.));vec3 g=mix(vec3(.07,.2,.05),vec3(.42,.32,.16),smoothstep(.4,.62,fbm(q*7.+1.)));col=mix(sea,g,land);col=mix(col,vec3(.9),smoothstep(.8,.9,abs(q.y)+fbm(q*8.)*.12));float cl=smoothstep(.5,.72,fbm(vec3(q.x*3.,q.y*6.,q.z*3.)+fbm(q*4.+t*.01)*1.3));col=mix(col,vec3(1.),cl*.9);` });
      const craters = Array.from({ length: 26 }, () => { const a = rr(0, TAU), r = rr(210, 620); return [Math.sin(a) * r, -Math.cos(a) * r, rr(18, 62)]; });
      terrain(s, map, new THREE.MeshStandardMaterial({ color: '#8d8c92', roughness: 1 }), (x, z, d) => { let h = (vnoise(x * 0.012, z * 0.012) - 0.35) * Math.min(1, d / 60) * 34 + Math.max(0, d - 220) * 0.17 * vnoise(x * 0.006 + 5, z * 0.006); for (const c of craters) { const q = Math.hypot(x - c[0], z - c[1]) / c[2]; if (q < 1.5) h += q < 1 ? (q * q - 1) * c[2] * 0.26 + c[2] * 0.1 : (1.5 - q) * c[2] * 0.2; } return h * Math.min(1, d / 25); });
      rocks(s, tick, { n: 160, color: '#77767c', area: () => { const [x, , z] = ringArea(map.fence + 25, 330, 0, 0)(); return [x, 1, z]; }, size: [0.6, 3.6], spin: false });
      // glass habitats and a rocket that launches now and then
      for (const [x, z, r] of [[-150, -190, 26], [-105, -225, 17], [-190, -160, 15], [70, -250, 20], [175, -170, 24], [215, -120, 14]]) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, TAU, 0, Math.PI / 2), shader('void main(){vec3 v=normalize(cameraPosition-vW);float f=pow(1.-abs(dot(normalize(vN),v)),2.);float gr=step(.94,fract(vUv.x*16.))+step(.92,fract(vUv.y*6.));vec3 in_=mix(vec3(1.,.55,.16),vec3(.2,.9,.45),smoothstep(.3,.7,n3(vP*.35)));gl_FragColor=vec4(in_*(1.-vUv.y)*0.+in_*.55*smoothstep(1.,.45,vUv.y+.1)*.6+vec3(.4,.8,1.)*(f*.9+gr*.25),.35+f*.6);}', {}, { transparent: true })); dome.position.set(x, 3, z); s.add(dome);
      }
      const rk = new THREE.Group(), wh = new THREE.MeshStandardMaterial({ color: '#f1ece0', roughness: 0.4 }), rd = new THREE.MeshStandardMaterial({ color: '#e0492f', roughness: 0.5 });
      const prof = [[0, 26], [1.2, 23], [2.4, 18], [3, 11], [2.7, 4], [1.8, 0]].map(([a, b]) => new THREE.Vector2(a, b)); rk.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 20), wh)); const nose = new THREE.Mesh(new THREE.ConeGeometry(1.8, 6, 20), rd); nose.position.y = 24.5; rk.add(nose);
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 4.5), rd); const a = (i * TAU) / 3; f.position.set(Math.sin(a) * 3.4, 2, Math.cos(a) * 3.4); f.rotation.y = a; rk.add(f); }
      const flame = new THREE.Mesh(new THREE.ConeGeometry(1.7, 16, 14, 1, true), new THREE.MeshBasicMaterial({ color: C('#ffb255').multiplyScalar(3), transparent: true, opacity: 0.8 })); flame.rotation.x = Math.PI; flame.position.y = -8; rk.add(flame); rk.position.set(118, 4, -215); s.add(rk);
      tick.push((t) => { const c = (t + 26) % 60, y = c > 34 ? Math.pow(c - 34, 2.2) * 1.1 : 0; rk.position.y = 4 + y; rk.visible = y < 900; flame.visible = c > 32; flame.scale.y = 0.8 + Math.sin(t * 40) * 0.2; });
      drift(s, tick, { n: 200, color: '#cfe8ff', vel: [0.4, 0.15, 0.2], px: 30, power: 0.5 });
    },
  },
  ringside: {
    th: { grass: ['#1f7a6c', '#17645c'], dirt: ['#b98a56', '#9c6f42'], line: '#fff3d4', glow: 0.6, pattern: 0, wall: '#3a2a3c', trim: '#ffc46b', stand: '#5a3d4c', lamp: '#fff0cf', fans: ['#e9c27c', '#c9684e', '#efe3c8', '#5f4a72'], fanLights: ['#ffc46b', '#ff7a4f', '#fff'] },
    build(s, map, tick) {
      const k = sky(s, 'col=stars(d,.05);float n=fbm(d*2.6+vec3(0.,t*.004,0.));float m=fbm(d*4.+n*2.);col+=vec3(.32,.12,.10)*smoothstep(.42,.85,n)*.8+vec3(.10,.08,.26)*smoothstep(.4,.8,m)*.7+vec3(.02,.012,.03);');
      animate(tick, k.material);
      lights(s, { hemi: '#ffd9a8', ground: '#4b3550', hi: 0.95, sun: '#ffe2b0', si: 3.1, dir: [48, 44, 22], fill: '#ffe9cf', fi: 0.5 });
      const sun = [0.85, 0.3, 0.45], P = planet(s, tick, { pos: [-230, 250, -980], r: 330, sun, rim: '#ffd9a0', spin: 0.006, frag: 'float w=fbm(vec3(q.x*3.,q.y*9.,q.z*3.))*.10;float b=q.y+w;float s1=n3(vec3(3.,b*16.,1.)),s2=n3(vec3(8.,b*42.,2.));col=mix(vec3(.60,.36,.15),vec3(.33,.14,.05),smoothstep(.25,.75,s1));col=mix(col,vec3(.80,.60,.36),s2*.42);float st=length(vec2((q.x-.3)*1.6,(q.y+.32)*4.));col=mix(col,vec3(.9,.42,.22),smoothstep(.32,.2,st)*step(0.,q.z));' });
      const ring = new THREE.Mesh(new THREE.RingGeometry(410, 860, 160, 1), shader('void main(){float r=(length(vP.xy)-410.)/450.;float b=n3(vec3(r*60.,1.,1.))*.5+n3(vec3(r*190.,4.,1.))*.5;float a=smoothstep(0.,.05,r)*smoothstep(1.,.93,r)*(.25+.85*b);a*=1.-.92*smoothstep(.012,.0,abs(r-.62)-.018);vec3 c=mix(vec3(.42,.24,.12),vec3(.78,.60,.40),b);vec2 p=normalize(vP.xy);float sh=smoothstep(.0,.18,abs(p.y+.35*p.x)+step(0.,p.x)*2.);gl_FragColor=vec4(c*(.15+.75*sh),a*.92);}', {}, { side: THREE.DoubleSide, transparent: true, depthWrite: false }));
      ring.position.copy(P.position); ring.rotation.set(-1.32, 0.3, 0); s.add(ring);
      planet(s, tick, { pos: [520, 190, -900], r: 42, sun, rim: '#dfe8ff', frag: 'float c=fbm(q*5.);col=mix(vec3(.55,.6,.68),vec3(.95),c)*(1.-.5*smoothstep(.02,.0,abs(fbm(q*3.)-.5)));' });
      planet(s, tick, { pos: [330, 420, -1000], r: 22, sun, rim: '#ffb27a', frag: 'col=mix(vec3(.8,.45,.2),vec3(.95,.7,.4),fbm(q*4.));' });
      underside(s, map, '#5c4654', 70);
      const belt = (n, y, size, a, b) => rocks(s, tick, { n, color: '#a58668', area: ringArea(a, b, y - 14, y + 14), size });
      belt(340, -34, [1, 7], 170, 460); belt(70, 38, [1, 5], 190, 400); belt(420, -60, [2, 12], 420, 900);
      // orbiting station
      const st = new THREE.Group(), sm = new THREE.MeshStandardMaterial({ color: '#d8cbb6', metalness: 0.5, roughness: 0.4 }), lm = new THREE.MeshBasicMaterial({ color: C('#ffcf80').multiplyScalar(2.5) });
      st.add(new THREE.Mesh(new THREE.TorusGeometry(34, 3, 10, 60), sm), new THREE.Mesh(new THREE.TorusGeometry(34, 0.5, 6, 90), lm)); st.children[1].position.z = 3; const hub = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 22, 16), sm); hub.rotation.x = Math.PI / 2; st.add(hub);
      for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 68, 8), sm); b.rotation.z = (i * Math.PI) / 3; st.add(b); } st.position.set(190, 95, -330); st.rotation.y = -0.6; s.add(st); tick.push((t) => { st.rotation.z = t * 0.08; });
      drift(s, tick, { n: 700, color: '#ffe0b0', vel: [6, 0, 1], px: 45, size: [320, 90, 320], power: 0.8 });
    },
  },
  abyss: {
    th: { grass: ['#0f5f66', '#0b4a57'], dirt: ['#c7a97a', '#a78a68'], line: '#c8fff4', glow: 1.6, vein: '#18e0c0', pattern: 3, wall: '#12304a', trim: '#35f5d0', stand: '#1b4058', lamp: '#b8fff0', fans: ['#2f8fa8', '#d46a9a', '#e8b060', '#4a58b0'], fanLights: ['#35f5d0', '#ff7ac8', '#8ab4ff'] },
    build(s, map, tick) {
      s.fog = new THREE.FogExp2('#04304a', 0.0042);
      const k = sky(s, 'float y=d.y;col=mix(vec3(.004,.035,.075),vec3(.01,.20,.30),smoothstep(-.1,.55,y));col=mix(col,vec3(.12,.62,.68),pow(max(y,0.),2.4));float c=pow(1.-abs(2.*n3(vec3(d.xz/(abs(y)+.25)*5.,t*.35))-1.),6.);col+=c*vec3(.25,.75,.7)*smoothstep(.35,1.,y)*.8;float a=atan(d.x,d.z);float ray=pow(n3(vec3(a*9.,1.,t*.12)),3.)*smoothstep(-.05,.5,y)*smoothstep(1.,.3,y);col+=ray*vec3(.12,.5,.55);');
      animate(tick, k.material);
      lights(s, { hemi: '#6fe0e8', ground: '#0b2a44', hi: 1.15, sun: '#c4fff4', si: 2.1, dir: [16, 70, 6], fill: '#a8f0ff', fi: 0.55 });
      terrain(s, map, new THREE.MeshStandardMaterial({ color: '#1f5f70', roughness: 1 }), (x, z, d) => (vnoise(x * 0.02, z * 0.02) * 26 + Math.max(0, d - 90) * 0.34 * vnoise(x * 0.011 + 3, z * 0.011)) * Math.min(1, d / 50), 520);
      const cols = ['#ff5f8f', '#ff9a4a', '#a86bff', '#35d6c0', '#ffd24a'];
      cols.forEach((c) => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.7 }); for (let i = 0; i < 13; i++) { const [x, , z] = ringArea(map.fence + 13, map.fence + 75, 0, 0, -1.2, 1.2)(), h = rr(4, 15), cl = new THREE.Group(); for (let j = 0; j < 5; j++) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(rr(0.35, 1), h * rr(0.5, 1), 4, 8), m); b.position.set(rr(-2, 2), h * 0.35, rr(-2, 2)); b.rotation.set(rr(-0.5, 0.5), 0, rr(-0.5, 0.5)); cl.add(b); } cl.position.set(x, 1 + vnoise(x * 0.02, z * 0.02) * 10, z); g.add(cl); } s.add(g); });
      // kelp forest
      const kg = new THREE.PlaneGeometry(2.4, 60, 1, 24); kg.translate(0, 30, 0); const kn = 150, km = new THREE.MeshStandardMaterial({ color: '#2f8a5a', emissive: '#0c4a3a', side: THREE.DoubleSide, roughness: 0.9 }), ku = { value: 0 };
      km.onBeforeCompile = (q) => { q.uniforms.kt = ku; q.vertexShader = 'uniform float kt;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat kp=instanceMatrix[3].x;transformed.x+=sin(position.y*.16+kt*.9+kp)*position.y*.055;transformed.z+=cos(position.y*.12+kt*.7+kp)*position.y*.04;transformed.x*=1.;'); };
      const kelp = new THREE.InstancedMesh(kg, km, kn), o = new THREE.Object3D(); for (let i = 0; i < kn; i++) { const [x, , z] = ringArea(map.fence + 35, 260, 0, 0)(); o.position.set(x, 0, z); o.rotation.y = rr(0, 6); o.scale.setScalar(rr(0.5, 1.4)); o.updateMatrix(); kelp.setMatrixAt(i, o.matrix); } kelp.frustumCulled = false; s.add(kelp); tick.push((t) => { ku.value = t; });
      // jellyfish
      const bell = new THREE.SphereGeometry(1, 24, 14, 0, TAU, 0, Math.PI * 0.56), jc = ['#ff7ac8', '#7ac8ff', '#b48aff', '#5affd0'].map(C);
      for (let i = 0; i < 20; i++) {
        const c = jc[i % 4], mat = shader('uniform vec3 c;void main(){vec3 v=normalize(cameraPosition-vW);float f=1.-abs(dot(normalize(vN),v));float s=.5+.5*sin(vUv.x*75.);gl_FragColor=vec4(c*(.35+f*2.+s*.35*vUv.y),.22+f*.7);}', { c: { value: c } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        const j = new THREE.Group(), b = new THREE.Mesh(bell, mat); j.add(b); const tg = new THREE.PlaneGeometry(0.09, 3.6, 1, 10); tg.translate(0, -1.8, 0); const tm = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
        for (let q = 0; q < 9; q++) { const l = new THREE.Mesh(tg, tm); const a = (q * TAU) / 9; l.position.set(Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62); l.rotation.y = a; j.add(l); }
        const a = rr(-1.1, 1.1), R = rr(map.fence * 0.95, 230), S = rr(3, 11), y = rr(22, 85); j.position.set(Math.sin(a) * R, y, -Math.cos(a) * R); j.scale.setScalar(S); s.add(j); const ph = rr(0, 6);
        tick.push((t) => { const p = Math.sin(t * 1.4 + ph); b.scale.set(1 - p * 0.12, 1 + p * 0.16, 1 - p * 0.12); j.position.y = y + Math.sin(t * 0.25 + ph) * 7 + p * 0.6; j.rotation.z = Math.sin(t * 0.3 + ph) * 0.18; mat.uniforms.t.value = t; });
      }
      // a whale the size of the stadium
      const w = new THREE.Group(), wm = new THREE.MeshStandardMaterial({ color: '#2b5f86', roughness: 0.7, emissive: '#06202e' }), body = new THREE.SphereGeometry(1, 40, 24), bp = body.attributes.position;
      for (let i = 0; i < bp.count; i++) { const z = bp.getZ(i), k2 = z < 0 ? Math.pow(1 + z, 0.75) * 0.95 + 0.05 : 1; bp.setX(i, bp.getX(i) * k2); bp.setY(i, bp.getY(i) * k2 * (bp.getY(i) < 0 ? 0.85 : 1)); } body.computeVertexNormals(); const bm = new THREE.Mesh(body, wm); bm.scale.set(12, 11, 42); w.add(bm);
      const fin = (x, y, z, sx, sz, rz, ry) => { const f = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), wm); f.scale.set(sx, 0.9, sz); f.position.set(x, y, z); f.rotation.set(0, ry, rz); w.add(f); return f; }; const tl = fin(-8, 0, -46, 11, 4.5, 0.1, 0.45), trr = fin(8, 0, -46, 11, 4.5, -0.1, -0.45), fl = fin(-16, -5, 12, 13, 4, 0.45, 0.4), fr = fin(16, -5, 12, 13, 4, -0.45, -0.4);
      const spots = new THREE.MeshBasicMaterial({ color: C('#4affe0').multiplyScalar(2) }); for (let i = 0; i < 44; i++) for (const q of [-1, 1]) { const z = rr(-0.8, 0.85), rad = z < 0 ? Math.pow(1 + z, 0.75) * Math.sqrt(1 - z * z) : Math.sqrt(1 - z * z), a = rr(-0.3, 0.5), sp = new THREE.Mesh(new THREE.SphereGeometry(rr(0.2, 0.5), 6, 5), spots); sp.position.set(q * Math.cos(a) * rad * 12.05, Math.sin(a) * rad * 11.05, z * 42); w.add(sp); }
      s.add(w); tick.push((t) => { const a = t * 0.035 - 0.5, R = 215; w.position.set(Math.sin(a) * R, 78 + Math.sin(t * 0.15) * 9, -Math.cos(a) * R - 30); w.rotation.y = -a + Math.PI / 2 ; w.rotation.z = Math.sin(t * 0.2) * 0.08; const f = Math.sin(t * 0.9) * 0.22; tl.rotation.x = trr.rotation.x = f; fl.rotation.z = 0.45 + f * 0.6; fr.rotation.z = -0.45 - f * 0.6; });
      drift(s, tick, { n: 600, color: '#a8fff0', vel: [0, 2.2, 0], px: 70, size: [220, 80, 220], power: 0.6 });
    },
  },
  forge: {
    th: { grass: ['#4b3b40', '#3a2e35'], dirt: ['#8d5236', '#6f3c2a'], line: '#ffe2b8', glow: 1.0, vein: '#ff5a14', pattern: 1, wall: '#2a1c20', trim: '#ff7a2a', stand: '#4b2f30', lamp: '#ffdcae', fans: ['#c8503a', '#e39a3c', '#3a2a33', '#8e4a5a'], fanLights: ['#ff8a2a', '#ffd23d', '#ff4a2a'] },
    build(s, map, tick) {
      s.fog = new THREE.FogExp2('#5a1c12', 0.0011);
      const k = sky(s, 'float y=d.y;col=mix(vec3(.95,.30,.06),vec3(.20,.045,.045),smoothstep(-.05,.24,y));col=mix(col,vec3(.035,.012,.03),smoothstep(.2,.8,y));vec3 q=vec3(d.xz/(abs(y)+.22)*1.5,t*.02);float n=fbm(q+fbm(q*1.7+t*.015)*1.4);float cl=smoothstep(.45,.8,n)*smoothstep(-.02,.12,y);col=mix(col,vec3(.07,.02,.025),cl*.88);col+=vec3(1.,.28,.05)*cl*smoothstep(.3,0.,y)*.55;float f=pow(max(0.,sin(t*.7)*sin(t*1.9+1.)*sin(t*.23)),14.);col+=f*vec3(.7,.5,1.)*smoothstep(.55,.8,n);');
      animate(tick, k.material);
      lights(s, { hemi: '#ffb78a', ground: '#7a2a16', hi: 1.15, sun: '#ffd2a0', si: 2.7, dir: [-40, 50, 26], fill: '#ffd9b8', fi: 0.6 });
      const lava = shader('void main(){vec2 p=vW.xz*.018;float n=fbm(vec3(p,t*.05));float m=fbm(vec3(p*2.4+n*2.6,t*.08));float c=pow(1.-abs(2.*m-1.),4.);vec3 col=mix(vec3(.09,.018,.012),vec3(2.6,.62,.06),c);col+=vec3(3.,1.7,.4)*pow(c,7.);float d=length(vW.xz);col=mix(col,vec3(.95,.30,.06),smoothstep(350.,1300.,d));gl_FragColor=vec4(col,1.);}', {}, { side: THREE.DoubleSide });
      const sea = new THREE.Mesh(new THREE.CircleGeometry(1500, 64), lava); sea.rotation.x = -Math.PI / 2; sea.position.y = -11; s.add(sea); animate(tick, lava); underside(s, map, '#38262a', 26);
      const rock = shader('uniform float H;void main(){vec3 n=normalize(vN);float h=vP.y/H+.5;float a=atan(vP.x,vP.z);float v=fbm(vec3(a*5.,h*2.5-t*.05,2.));float riv=smoothstep(.055,.0,abs(v-.5))*smoothstep(.05,.9,h);vec3 col=mix(vec3(.07,.03,.035),vec3(.17,.07,.06),fbm(vP*.06))*(.5+.8*max(0.,dot(n,normalize(vec3(-.5,.6,.5)))));col+=vec3(3.,.7,.08)*riv;col+=vec3(2.2,.6,.1)*smoothstep(.93,1.,h);float d=length(vW.xz);col=mix(col,vec3(.55,.14,.05),smoothstep(250.,1300.,d)*.6);gl_FragColor=vec4(col,1.);}', { H: { value: 1 } }, { side: THREE.DoubleSide });
      const volc = [[-330, -620, 330, 300], [250, -760, 380, 360], [610, -420, 250, 220], [-700, -260, 280, 240], [-30, -1050, 330, 420], [420, 520, 330, 260], [-430, 480, 300, 240]].map(([x, z, r, h]) => { const g = new THREE.CylinderGeometry(r * 0.13, r, h, 48, 18, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h + 0.5, q = 1 - 0.34 * Math.sin(Math.PI * y) + (vnoise(p.getX(i) * 0.03 + 50, p.getZ(i) * 0.03 + y * 3) - 0.5) * 0.3 * (1 - y * 0.6); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); } g.computeVertexNormals(); const m = rock.clone(); m.uniforms.H.value = h; const v = new THREE.Mesh(g, m); v.position.set(x, h / 2 - 12, z); s.add(v); animate(tick, m); return [x, h - 14, z]; });
      // eruptions
      const N = 700, seedA = new Float32Array(N * 4), org = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const v = volc[i % 3]; org.set(v, i * 3); seedA.set([rnd(), rnd(), rnd(), i % 3], i * 4); } const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(org, 3)); eg.setAttribute('sd', new THREE.BufferAttribute(seedA, 4));
      const em = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'attribute vec4 sd;uniform float t;varying float a;void main(){float l=fract(t*.13+sd.x+sd.w*.33);float on=.45+.55*sin(t*.21+sd.w*2.1);float T=l*9.;vec3 v=vec3((sd.y-.5)*46.,62.+sd.z*52.,(sd.x*7.-floor(sd.x*7.)-.5)*46.)*(.55+.6*on);vec3 p=position+v*T-vec3(0,8.6*T*T,0);a=(1.-l)*step(-20.,p.y);vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(3800./-m.z*(.4+sd.y),1.5,9.);}', fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(3.2,1.,.2)*a,smoothstep(.5,.1,d)*a);}' });
      const er = new THREE.Points(eg, em); er.frustumCulled = false; s.add(er); animate(tick, em);
      rocks(s, tick, { n: 90, color: '#33222a', area: ringArea(map.fence + 30, 300, -10, -6, -1.6, 1.6), size: [4, 15], spin: false, geo: new THREE.ConeGeometry(0.6, 3.2, 5) });
      drift(s, tick, { n: 900, color: '#ff8a3a', vel: [2, 6, -1], px: 70, size: [240, 80, 240], power: 2.2, sway: 2 });
    },
  },
  skyhold: {
    th: { grass: ['#5da83c', '#4a9234'], dirt: ['#c98f5c', '#b1774a'], line: '#ffffff', glow: 0.15, pattern: 0, wall: '#d8c9b0', trim: '#ffd98a', trimPower: 1.2, stand: '#e4d6be', lamp: '#fff2d0', fans: ['#e0607a', '#f2b84a', '#5a8fd8', '#f6eee0', '#7ab86a'], fanLights: ['#fff'] },
    build(s, map, tick) {
      s.fog = new THREE.FogExp2('#d98a78', 0.0005);
      const sunD = 'normalize(vec3(-.42,.20,-.88))';
      const k = sky(s, `float y=d.y;col=mix(vec3(.95,.34,.13),vec3(.62,.20,.27),smoothstep(0.,.17,y));col=mix(col,vec3(.10,.13,.42),smoothstep(.12,.46,y));col=mix(col,vec3(.05,.08,.28),smoothstep(.45,1.,y));col=mix(col,vec3(.85,.45,.36),smoothstep(0.,-.3,y));float s=max(dot(d,${sunD}),0.);col+=vec3(1.,.55,.2)*pow(s,9.)*.22+vec3(1.9,1.2,.55)*smoothstep(.9972,.9979,s)+vec3(1.,.6,.25)*pow(s,160.)*.3;float s2=dot(d,normalize(vec3(-.18,.13,-.97)));col+=vec3(1.5,.6,.4)*smoothstep(.99955,.9997,s2);vec3 q=vec3(d.xz/(abs(y)+.16)*1.1,t*.008);float n=fbm(q+fbm(q*2.)*.8);float cl=smoothstep(.5,.85,n)*smoothstep(.0,.14,y);col=mix(col,mix(vec3(.85,.36,.30),vec3(1.,.62,.36),pow(s,3.)),cl*.62);col+=stars(d,.03)*smoothstep(.45,.9,y)*.5;`);
      animate(tick, k.material);
      lights(s, { hemi: '#ffd9d0', ground: '#7a8a5a', hi: 1.15, sun: '#ffd0a0', si: 3.0, dir: [-34, 40, -34], fill: '#fff0e0', fi: 0.95 });
      planet(s, tick, { pos: [560, 480, -1000], r: 150, sun: [-0.8, -0.1, 0.35], rim: '#ffc4b0', frag: 'col=mix(vec3(.30,.20,.38),vec3(.52,.36,.44),fbm(q*3.));col*=.8+.3*n3(q*14.);' });
      const cloud = shader('void main(){vec2 p=vW.xz*.0065;float n=fbm(vec3(p+t*.006,t*.01));float m=fbm(vec3(p*2.7+n*1.5,1.));float h=n*.6+m*.4;vec3 col=mix(vec3(.30,.14,.27),vec3(.85,.45,.32),smoothstep(.3,.66,h));col+=vec3(.25,.12,.04)*smoothstep(.55,.8,m);float d=length(vW.xz);col=mix(col,vec3(.95,.36,.15),smoothstep(300.,1500.,d));gl_FragColor=vec4(col,smoothstep(.16,.42,h+smoothstep(200.,700.,d)*.4));}', {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const cs = new THREE.Mesh(new THREE.CircleGeometry(1700, 64), cloud); cs.rotation.x = -Math.PI / 2; cs.position.y = -55; s.add(cs); animate(tick, cloud); underside(s, map, '#8a705c', 62);
      const rock = new THREE.MeshStandardMaterial({ color: '#8f7462', roughness: 1, flatShading: true }), grass = new THREE.MeshStandardMaterial({ color: '#69ad45', roughness: 1, flatShading: true }), leaf = [['#e88fae'], ['#4f9a4a'], ['#f0b45c']].map(([c]) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true })), trunk = new THREE.MeshStandardMaterial({ color: '#6b4a38' }), stone = new THREE.MeshStandardMaterial({ color: '#efe2cc', roughness: 0.7 });
      const fall = shader('void main(){float n=n3(vec3(vUv.x*14.,vUv.y*9.+t*3.2,1.))*.6+n3(vec3(vUv.x*40.,vUv.y*22.+t*6.,2.))*.4;float e=smoothstep(0.,.18,vUv.x)*smoothstep(1.,.82,vUv.x);gl_FragColor=vec4(mix(vec3(.55,.75,.95),vec3(1.25,1.15,1.1),n),e*smoothstep(0.,.5,vUv.y)*(.45+n*.55));}', {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); animate(tick, fall);
      const isle = (x, y, z, r, extra) => {
        const g = new THREE.Group(), cg = new THREE.ConeGeometry(r, r * 1.7, 14, 6), p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const q = 0.8 + 0.42 * vnoise(p.getX(i) * 0.2 + x, p.getY(i) * 0.2 + z); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); } cg.computeVertexNormals(); const c = new THREE.Mesh(cg, rock); c.rotation.x = Math.PI; c.position.y = -r * 0.85; g.add(c);
        const top = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 16, 8, 0, TAU, 0, Math.PI / 2), grass); top.scale.y = 0.2; top.position.y = -0.4; g.add(top);
        for (let i = 0; i < 9; i++) { const a = rr(0, TAU), q = rr(0.1, 0.75) * r, h = r * rr(0.16, 0.34), tr = new THREE.Group(), tk = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.07, h * 0.1, h, 5), trunk); tk.position.y = h / 2; const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.55, 1), leaf[i % 3]); lf.position.y = h * 1.15; lf.scale.y = 0.8; tr.add(tk, lf); tr.position.set(Math.sin(a) * q, r * 0.13, Math.cos(a) * q); g.add(tr); }
        const wf = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.32, r * 3.4), fall); wf.position.set(r * 0.15, -r * 1.66, r * 0.99); g.add(wf);
        if (extra) for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8, cl = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.035, r * 0.04, r * 0.55, 10), stone); cl.position.set(Math.sin(a) * r * 0.36, r * 0.45, Math.cos(a) * r * 0.36); g.add(cl); if (!i) { const roof = new THREE.Mesh(new THREE.SphereGeometry(r * 0.44, 24, 12, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.7, roughness: 0.3 })); roof.scale.y = 0.62; roof.position.y = r * 0.72; g.add(roof); } }
        g.position.set(x, y, z); s.add(g); const ph = rr(0, 6); tick.push((t) => { g.position.y = y + Math.sin(t * 0.35 + ph) * 1.6; });
      };
      isle(-128, 26, -235, 30, true); isle(95, 44, -255, 25); isle(205, 18, -190, 32, true); isle(-215, 60, -160, 20); isle(20, 74, -380, 30); isle(-260, 8, -330, 44); isle(300, 90, -330, 34, true); isle(-90, 105, -430, 20); isle(170, 10, 150, 30); isle(-180, 34, 120, 30, true);
      // sky whales' cousins: two airships
      for (let i = 0; i < 2; i++) { const a = new THREE.Group(), e = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: i ? '#e8d4a8' : '#c8503f', roughness: 0.6 })); e.scale.set(6, 6, 17); const gd = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2, 8), trunk); gd.position.y = -7; const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9, 5), stone), f2 = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 5), stone); f1.position.z = f2.position.z = -15; a.add(e, gd, f1, f2); s.add(a); tick.push((t) => { const q = t * 0.02 + i * 2.6 - 0.6; a.position.set(Math.sin(q) * (210 + i * 60), 62 + i * 30, -Math.cos(q) * (210 + i * 60)); a.rotation.y = -q + Math.PI / 2; }); }
      drift(s, tick, { n: 380, color: '#ffc2d0', vel: [3, -1.2, 1], px: 75, size: [180, 50, 180], center: [0, 22, -40], sway: 2.5, power: 0.8 });
    },
  },
  horizon: {
    th: { grass: ['#3c3570', '#2f2a5e'], dirt: ['#7a6a8e', '#61527a'], line: '#ffe9c4', glow: 1.3, vein: '#6a4aff', pattern: 2, wall: '#1e1a36', trim: '#ffb347', stand: '#383058', lamp: '#ffeed0', fans: ['#7a68c8', '#e0a060', '#c8c0e8', '#4a3f7a'], fanLights: ['#ffb347', '#a88aff', '#fff'] },
    build(s, map, tick) {
      const k = sky(s, 'vec3 h=normalize(vec3(0.,.23,-1.));float a=acos(clamp(dot(d,h),-1.,1.));vec3 ax=normalize(cross(h,d));float w=.09/(a+.02);vec3 dd=normalize(d-h*w*.9);float an=atan(dot(d,vec3(0,1,0))-h.y,d.x);col=stars(dd,.07);float n=fbm(vec3(cos(an+w*3.)*2.,sin(an+w*3.)*2.,a*3.-t*.01));col+=vec3(.20,.09,.42)*smoothstep(.42,.8,n)*.9+vec3(.42,.12,.22)*smoothstep(.55,.9,fbm(dd*3.4))*.6+vec3(.008,.005,.02);');
      animate(tick, k.material);
      lights(s, { hemi: '#a99cf0', ground: '#3a2a50', hi: 1.05, sun: '#ffd9a0', si: 2.9, dir: [14, 52, -46], fill: '#e2d8ff', fi: 0.85 });
      const bh = shader(`void main(){vec2 p=(vUv-.5)*2.;float ca=cos(-.16),sa=sin(-.16);p=mat2(ca,-sa,sa,ca)*p;float r=length(p),R=.17;vec3 col=vec3(0);float al=0.;
        float an=atan(p.y,p.x);float dop=1.-.62*p.x/max(r,.2);
        float hr=(r-R)/.16;float halo=exp(-hr*3.2)*step(0.,hr);float sw=fbm(vec3(cos(an)*3.,sin(an)*3.,r*18.-t*.35));halo*=.45+1.1*sw;
        col+=mix(vec3(1.,.30,.05),vec3(1.,.72,.40),exp(-hr*2.))*halo*.95*dop;
        col+=vec3(1.,.93,.82)*exp(-pow((r-R*1.05)/.006,2.))*1.7;
        al=max(smoothstep(R*1.03,R,r),clamp(halo*1.6,0.,1.));
        vec2 q=vec2(p.x,p.y/.105);float rd=length(q);float da=atan(q.y,q.x);float sp=da+t*.5/pow(max(rd,.2),1.5);
        float n=fbm(vec3(cos(sp)*2.4,sin(sp)*2.4,rd*13.));float band=smoothstep(.24,.33,rd)*smoothstep(.98,.5,rd);
        float front=(p.y<0.||r>R)?1.:0.;vec3 dc=mix(vec3(1.,.80,.52),vec3(.85,.20,.03),smoothstep(.26,.8,rd));
        float di=band*(.35+1.5*n)*front;col=mix(col,dc*(.35+.95*n)*(1.-.6*p.x),clamp(di,0.,1.));al=max(al,clamp(di*1.2,0.,1.));
        float glow=exp(-r*4.6)*.16;col+=vec3(1.,.45,.16)*glow*step(R,r);al=max(al,glow*step(R,r));
        gl_FragColor=vec4(col,al*smoothstep(1.,.85,r));}`, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(1700, 1700), bh); hole.position.set(0, 262, -1150); hole.lookAt(0, 5, 0); s.add(hole); animate(tick, bh);
      underside(s, map, '#3a3158', 70);
      // wreckage of older worlds, spiralling in
      const N = 420, im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#6a5c86', roughness: 0.9, flatShading: true }), N), o = new THREE.Object3D(), D = Array.from({ length: N }, () => [rr(0, TAU), rnd(), rr(1, 7), rr(-1, 1)]);
      tick.push((t) => { D.forEach(([a, l, z, h], i) => { const q = (l + t * 0.006) % 1, R = 90 + (1 - q) * 420, A = a + q * 6; o.position.set(Math.cos(A) * R, 40 + q * 170 + h * 34 * (1 - q) + Math.sin(A) * R * 0.22, -260 - q * 560 + Math.sin(A) * R * 0.3); o.rotation.set(t * 0.1 * h + a, t * 0.13 + i, 0); o.scale.setScalar(z * (1.1 - q)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.instanceMatrix.needsUpdate = true; }); im.frustumCulled = false; s.add(im);
      // broken monoliths ring the park
      const mono = new THREE.MeshStandardMaterial({ color: '#2a2448', roughness: 0.35, metalness: 0.5 }), rune = new THREE.MeshBasicMaterial({ color: C('#a07aff').multiplyScalar(2.2) });
      for (let i = 0; i < 16; i++) { const a = -1.5 + (i / 15) * 3 + rr(-0.05, 0.05); if (Math.abs(a) < 0.2) continue; const R = map.fence + rr(28, 80), h = rr(18, 52), g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(h * 0.18, h, h * 0.1), mono); g.add(b); for (let q = 0; q < 4; q++) { const l = new THREE.Mesh(new THREE.BoxGeometry(h * rr(0.03, 0.12), h * 0.012, 0.1), rune); l.position.set(rr(-0.02, 0.02) * h, h * (q * 0.17 - 0.26), h * 0.052); g.add(l); } const y = rr(0, 26); g.position.set(Math.sin(a) * R, y, -Math.cos(a) * R); g.lookAt(0, y, 0); g.rotateZ(rr(-0.3, 0.3)); s.add(g); tick.push((t) => { g.position.y = y + Math.sin(t * 0.4 + i) * 2; }); }
      drift(s, tick, { n: 600, color: '#ffce8a', vel: [0, 1.5, -9], px: 50, size: [260, 90, 300], power: 1 });
    },
  },
};

const shade = (h, k) => '#' + C(h).multiplyScalar(k).getHexString();
// s: a match's settings (map, custom, time, weather). boom: called when lightning strikes
export function buildMap(s, boom) {
  const map = parkFor(s), id = map.scene, W = WORLDS[id] || SCENES[id], c = map.custom, scene = new THREE.Scene(), tick = [], time = map.real || c ? s.time || 'day' : 'day'; seed = 7 + id.length * 131;
  const th = c ? { ...W.th, grass: [c.grass, shade(c.grass, 0.72)], dirt: [c.dirt, shade(c.dirt, 0.78)], pattern: PATTERNS[c.pattern].id, wall: c.paint, trim: c.trim, trimPower: W.th.trimPower ?? 1.5, stand: shade(c.paint, 1.25), decks: { small: 0, classic: 1, grand: 2 }[c.stands], fanLights: [c.trim, '#ffffff'] } : { ...W.th };
  th.crowd = Object.hasOwn(CROWD, s.crowd ?? '') ? s.crowd : c?.crowd || 'both'; th.fill = (FILLS[s.fill] || FILLS.normal).k;
  scene.background = C('#020208'); W.build(scene, map, tick, { time });
  const park = buildPark(map, th, scene, tick), air = addWeather(scene, tick, s.weather, time === 'night' || !(W.th.real || id === 'skyhold'), boom);
  return { map, theme: th, scene, park, air, update(t, dt) { for (const f of tick) f(t, dt); },
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } if (o.isInstancedMesh) o.dispose(); if (o.shadow?.map) o.shadow.map.dispose(); }); } };
}
