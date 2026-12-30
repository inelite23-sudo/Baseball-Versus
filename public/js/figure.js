// An athlete: one smooth skinned body, a sculpted head, hands, shoes and gear, posed by solving arms and legs.
import * as THREE from 'three';
import { bodyGeo, headGeo, fistGeo, shoeGeo, gloveGeo, REST, BONES, UPPER, FORE, THIGH, SHIN, HAND } from './body.js';
import { BUILDS } from '/shared/data.js';
import { AT, SIZE, P, mix } from './motion.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), std = (o) => new THREE.MeshStandardMaterial(o);
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
const KIND = { human: 0, android: 1, crystal: 2, void: 3 };
const NOISE = `float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 bump(vec3 n,float h,vec3 vp){vec3 dx=dFdx(vp),dy=dFdy(vp),r1=cross(dy,n),r2=cross(n,dx);float d=dot(dx,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(d)*n-g);}`;
// what skin is made of, by body type; expects vec3 col, float rough, metal and vec3 glo to be in scope
const SKIN = `if(kind==0){float q=nn(R*55.)*.5+nn(R*160.)*.5;col=skin*(.9+.16*q);rough=.52+.12*q;}
 else if(kind==1){float s=min(abs(fract(R.y*9.)-.5),abs(fract((abs(R.x)-R.y)*6.)-.5));float ln=smoothstep(.035,.015,s);col=mix(vec3(.25,.28,.33),vec3(.04),ln);rough=.3;metal=.85;glo+=glow*ln*.5;}
 else if(kind==2){float f=nn(floor(R*34.)+3.);col=skin*(.55+.7*f);rough=.1;glo+=skin*(.1+.3*f*f);}
 else{float f=nn(R*26.+vec3(0.,-tm*.6,0.));col=vec3(.018,.012,.04);rough=.35;glo+=glow*(.03+.55*smoothstep(.66,.86,f));}`;

function paint(mat, U, decl, code) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); if (U.girth) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 girth;').replace('#include <begin_vertex>', `#include <begin_vertex>
{float ax=abs(rest.x);float arm=smoothstep(.2,.3,ax);float tor=(1.-arm)*smoothstep(.86,1.,rest.y)*(1.-smoothstep(1.44,1.54,rest.y));float limb=(1.-tor)*(1.-smoothstep(1.46,1.53,rest.y)*(1.-arm))*smoothstep(.1,.3,rest.y);transformed+=normal*(girth.x*tor+girth.y*limb);transformed.z+=girth.z*tor*smoothstep(.2,.9,normal.z)*(1.-smoothstep(1.0,1.36,rest.y));}`); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest;varying vec3 vR;varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=rest;vRN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR;varying vec3 vRN;uniform vec3 skin,glow;uniform int kind;uniform float tm;${decl}\n${NOISE}`)
      .replace('#include <color_fragment>', `vec3 R=vR,RN=normalize(vRN),col=vec3(1),glo=vec3(0);float rough=.8,metal=0.,ht=0.;${code}\ndiffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bump(normal,ht,-vViewPosition);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glo;');
  };
  mat.customProgramCacheKey = () => decl + code.length; return mat;
}
const BODY = `float x=abs(R.x);vec2 ar=vec2(x-.19,R.y-1.475);float t=dot(ar,vec2(.7071,-.7071)),pp=length(vec3(ar-t*vec2(.7071,-.7071),R.z+.01));bool arm=t>.09&&pp<.12&&R.y>.98&&x>.2;
 float weave=nn(R*vec3(420.,420.,420.));float side=smoothstep(.93,.97,RN.x*sign(R.x));
 float nr=length(vec2(R.x,R.z+.02));if(R.y>1.525&&nr<.088){if(nr>.071||R.y<1.545){col=trim*.8;rough=.85;}else{${SKIN}}}
 else if(arm&&t>.218){${SKIN}if(kind==0){float el=smoothstep(.05,.0,abs(t-.29));ht=el*nn(R*90.)*.0012;}if(band>0.&&t>.47&&t<.51){col=trim;rough=.85;}}
 else if(R.y>=.985){
  col=shirt;float cuff=smoothstep(.186,.189,t)*step(.09,t);if(arm)col=mix(col,trim,cuff);
  float yoke=smoothstep(.004,.0025,abs(abs(R.x)-.012-.0))*step(0.,RN.z);if(!arm){col=mix(col,trim,yoke*step(R.y,1.55));
   if(RN.z>0.&&x<.0075){float b=fract((R.y-1.)*11.);col=mix(col,trim*1.05,smoothstep(.09,.06,abs(b-.5)));ht+=.0006*smoothstep(.09,.05,abs(b-.5));}
   float pipe=smoothstep(.007,.004,abs(RN.x*sign(R.x)-.86)*.22)*step(R.y,1.36);col=mix(col,trim,pipe);
   vec2 uv=vec2(.5+(RN.z<0.?-1.:1.)*flip*R.x/.34,(R.y-1.13)/.36);if(uv.y>0.&&uv.y<1.&&uv.x>0.&&uv.x<1.&&abs(RN.z)>.15){vec4 d=texture2D(deco,vec2(uv.x*.5+(RN.z<0.?0.:.5),uv.y));col=mix(col,d.rgb,d.a);ht+=d.a*.0006;}
   if(gear>.5&&RN.z>.1&&R.y<1.5&&x<.17){float g=abs(fract((R.y+R.x*R.x*2.)*13.)-.5);col=trim*.42*(.55+smoothstep(.06,.2,g)*.6);ht+=.012*smoothstep(.0,.3,g);rough=.45;}}
  float fold=nn(vec3(R.x*13.+R.y*9.,R.y*20.-R.x*7.,R.z*15.))*.6+nn(vec3(R.x*30.,R.y*38.,R.z*30.))*.4;float am=.0035+.010*smoothstep(1.2,1.0,R.y)+.006*smoothstep(.12,.0,abs(t));ht+=fold*am+weave*.00012;col*=.86+.24*fold;rough=.86;}
 else if(R.y>.945){col=vec3(.035,.025,.022);rough=.35;if(RN.z>.6&&x<.024){col=vec3(.75,.7,.6);metal=.9;rough=.25;}float lp=smoothstep(.007,.005,abs(x-.08));col=mix(col,pant*.8,lp);ht=.004*lp;glo+=glow*.9*smoothstep(.0022,.0012,abs(R.y-.947));}
 else if(R.y>.325){col=pant;col=mix(col,shirt,smoothstep(.0,.03,side-.35));float fold=nn(vec3(R.x*15.,R.y*22.+R.x*9.,R.z*17.))*.6+nn(vec3(R.x*34.,R.y*44.,R.z*34.))*.4;float am=.003+.009*smoothstep(.14,.0,abs(R.y-.48))+.009*smoothstep(.12,.0,abs(R.y-.88))+.008*smoothstep(.1,.0,abs(R.y-.35));ht=fold*am+weave*.0001;col*=.84+.26*fold;rough=.88;
  float dirt=smoothstep(.45,.75,nn(R*16.)*.6+.4*smoothstep(.12,.0,abs(R.y-.49)))*step(0.,RN.z);col=mix(col,vec3(.36,.22,.13),dirt*.35);}
 else{float s=step(.2,R.y)*step(R.y,.215)+step(.23,R.y)*step(R.y,.245);col=mix(shirt*.8,trim,s);ht=nn(vec3(atan(R.x-sign(R.x)*.11,R.z)*18.,R.y*30.,1.))*.0012;rough=.95;
  if(gear>.5&&RN.z>.0){col=trim*.42;rough=.4;ht+=.008*smoothstep(.0,.3,abs(fract(R.y*14.)-.5));}}`;
const HEAD = `float x=abs(R.x);${SKIN}
 if(kind==0){float br=smoothstep(.0062,.0035,abs(R.y-.0325+x*x*3.2-x*.12))*smoothstep(.053,.047,x)*smoothstep(.009,.014,x)*step(.05,R.z);float q=nn(R*vec3(300.,120.,300.));col=mix(col,hair,br*(.65+.35*q));
  float lip=smoothstep(.0125,.009,length(vec2(x*.42,(R.y+.0645))))*step(.07,R.z);col=mix(col,mix(col,vec3(.46,.13,.12),.55),lip);
  float hr=smoothstep(.0,.008,max(min(R.y+.055-.2*max(R.z+.03,0.)*4.,.012-R.z),R.y-.072+max(0.,R.z)*.0))*step(R.y,.2)*step(-.062,R.y);col=mix(col,hair*(.7+.6*q),hr);rough=mix(rough,.75,hr);ht+=q*hr*.0015;
  float bd=smoothstep(-.028,-.05,R.y)*smoothstep(-.115,-.095,R.y)*smoothstep(-.01,.03,R.z)*(1.-lip);bd=max(bd,smoothstep(.009,.004,abs(R.y+.047))*step(x,.026)*step(.07,R.z));col=mix(col,hair,bd*beard*(.55+.45*q));
  col=mix(col,col*vec3(1.12,.84,.8),smoothstep(.03,.0,length(vec2(x-.045,R.y+.022)))*.5);col*=1.-.35*smoothstep(.02,.008,length(vec2((x-.031)*.75,R.y-.009)))*step(.06,R.z);}
 if(kind==1&&R.z>.06&&abs(R.y+.0645)<.012&&x<.024)col=vec3(.02);`;

// ---- small shared pieces ----
const memo = {}; const once = (k, f) => (memo[k] ??= f());
const G = {
  shell: () => once('shell', () => new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, 0, 1.6)), lid: () => once('lid', () => new THREE.SphereGeometry(1, 20, 10, 0, 6.2832, 0, 1.25)), ball: () => once('ball', () => new THREE.SphereGeometry(1, 20, 14)),
  brim: () => once('brim', () => { const pos = [], idx = [], N = 24, M = 6; for (let s = 0; s < 2; s++) for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = (i / N) * 2 - 1, a = u * 1.2, v = j / M, ix = Math.sin(a) * 0.081, iz = Math.cos(a) * 0.096 - 0.012, z = iz + v * 0.074 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.2)), x = ix * (1 - 0.06 * v); pos.push(x, -0.16 * v * 0.074 - x * x * 1.7 * (0.3 + v * 0.7) - s * 0.0045, z); if (i < N && j < M) { const b = s * (N + 1) * (M + 1), q = b + i * (M + 1) + j; const t = [q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1]; idx.push(...(s ? t.reverse() : t)); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }),
  bat: () => once('bat', () => new THREE.LatheGeometry([[0, -0.075], [0.022, -0.075], [0.0255, -0.066], [0.0245, -0.055], [0.0145, -0.04], [0.0122, 0.0], [0.0128, 0.2], [0.0165, 0.33], [0.0235, 0.44], [0.0305, 0.54], [0.0335, 0.64], [0.0335, 0.74], [0.031, 0.775], [0.02, 0.79], [0, 0.786]].map((p) => new THREE.Vector2(...p)), 28)),
};
const HAIR = ['#1c1310', '#2f1d12', '#5a3a1e', '#0e0c0f', '#7a5a34', '#3b2a20'];
function decoTexture(look) { // name and number for the back, wordmark number for the chest
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const put = (s, X, Y, size, w) => { x.font = `900 ${size}px "Big Shoulders Display", Impact`; x.lineWidth = size * 0.09; x.strokeStyle = 'rgba(12,9,20,.9)'; x.strokeText(s, X, Y, w); x.fillStyle = look.secondary; x.fillText(s, X, Y, w); };
  if (look.label) put(look.label.toUpperCase(), 256, 92, 84, 400); put(String(look.number), 256, 300, 290); put(String(look.number), 668, 280, 112); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Figure {
  constructor(look, { mirror = false, bat = false, glove = false, scale = 1, fine = false, helmet = bat, gear = false } = {}) {
    this.root = new THREE.Group(); this.rig = new THREE.Group(); this.root.add(this.rig); const build = BUILDS[look.build] || BUILDS.balanced; scale *= build.height; this.scale = scale; this.root.scale.setScalar(scale); this.mirror = mirror; this.rig.scale.x = mirror ? -1 : 1; this.mats = []; this.own = [];
    const C = (h) => new THREE.Color(h), glow = C(look.glow), kind = KIND[look.body] ?? 0, seed = (look.number * 7 + 3) % 11, M = (m) => (this.mats.push(m), m); this.tm = { value: 0 };
    const U = { skin: { value: C(look.skin) }, glow: { value: glow }, kind: { value: kind }, tm: this.tm };
    const cloth = { ...U, shirt: { value: C(look.primary) }, trim: { value: C(look.secondary) }, pant: { value: C(look.pants || look.secondary).lerp(C('#ffffff'), 0.1) }, deco: { value: decoTexture(look) }, flip: { value: mirror ? -1 : 1 }, gear: { value: gear ? 1 : 0 }, band: { value: seed % 2 }, girth: { value: new THREE.Vector3(...build.girth) } }; this.deco = cloth.deco.value;
    const body = M(paint(std({}), cloth, 'uniform vec3 shirt,trim,pant;uniform sampler2D deco;uniform float flip,gear,band;', BODY));
    const face = { ...U, hair: { value: C(HAIR[seed % HAIR.length]) }, beard: { value: [0, 0.35, 0.9, 0.25, 0][seed % 5] } }, headM = M(paint(std({}), face, 'uniform vec3 hair;uniform float beard;', HEAD)), handM = M(paint(std({}), U, '', SKIN));
    const add = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    // skeleton: bones sit side by side and are placed directly each frame
    const R = REST, side = (v, s) => [v[0] * s, v[1], v[2]], at = { pelvis: R.pelvis, spine: R.spine, chest: R.chest, neck: R.neck }; for (const [H, s] of [['L', 1], ['R', -1]]) Object.assign(at, { ['ua' + H]: side(R.sh, s), ['el' + H]: side(R.el, s), ['fa' + H]: side(R.el, s), ['th' + H]: side(R.hip, s), ['kn' + H]: side(R.knee, s), ['sn' + H]: side(R.knee, s) });
    this.B = {}; const bones = BONES.map((k) => { const b = new THREE.Bone(); b.position.set(...at[k]); this.rig.add(b); return (this.B[k] = b); });
    const mesh = new THREE.SkinnedMesh(bodyGeo(fine), body); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.rig.add(mesh); mesh.bind(new THREE.Skeleton(bones, bones.map((b) => new THREE.Matrix4().makeTranslation(-b.position.x, -b.position.y, -b.position.z))), new THREE.Matrix4()); this.skel = mesh.skeleton;
    this.rq = {}; for (const [H, s] of [['L', 1], ['R', -1]]) { const y = V(-R.armDir[0] * s, -R.armDir[1], 0), z = V(0, 0, 1); this.rq['a' + H] = basis(V().crossVectors(y, z), y, z).invert(); for (const [n, a, b] of [['t', R.hip, R.knee], ['s', R.knee, R.ankle]]) { const d = V(...side(a, s)).sub(V(...side(b, s))).normalize(), zz = V(0, 0, 1).addScaledVector(d, -d.z).normalize(); this.rq[n + H] = basis(V().crossVectors(d, zz), d, zz).invert(); } }
    // head
    const h = (this.head = new THREE.Group()); this.rig.add(h); add(headGeo(fine), headM, h);
    const lidM = M(std({ color: C(look.skin).multiplyScalar(0.82), roughness: 0.6, side: THREE.DoubleSide })), hot = M(new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(1.7) })), white = M(std({ color: '#efe9e2', roughness: 0.12 })), iris = M(std({ color: ['#3a2414', '#2f5a78', '#3f6a3a', '#1f1510'][seed % 4], roughness: 0.1 })), dark = M(std({ color: '#050406', roughness: 0.08 }));
    for (const s of [-1, 1]) { const e = add(G.ball(), kind ? hot : white, h); e.castShadow = false; e.scale.setScalar(0.0118); e.position.set(s * 0.031, 0.0075, 0.0725); if (kind === 0) for (const [rx, sy] of [[-0.5, 1], [2.55, 1]]) { const l = add(G.lid(), lidM, h); l.castShadow = false; l.scale.setScalar(0.0129); l.position.copy(e.position); l.rotation.set(rx + (rx < 0 ? 0.75 : 0.45), 0, 0); } if (!kind) for (const [m, r, z] of [[iris, 0.0056, 0.0092], [dark, 0.0027, 0.0114]]) { const i = add(G.ball(), m, h); i.castShadow = false; i.scale.set(r, r, 0.003); i.position.set(s * 0.0305, 0.0073, 0.0725 + z); } }
    const hat = M(std({ color: look.primary, roughness: helmet || gear ? 0.3 : 1, metalness: 0 })), trim = M(std({ color: look.secondary, roughness: 0.6 })), brimM = M(std({ color: C(look.primary).multiplyScalar(0.6), roughness: helmet ? 0.2 : 0.8, side: THREE.DoubleSide })), k = helmet || gear ? 1.07 : 1.0;
    const crown = add(G.shell(), hat, h); crown.scale.set(0.082 * k, 0.092 * k, 0.103 * k); crown.position.set(0, 0.048, -0.012); crown.rotation.x = -0.1;
    if (!gear) { const b = add(G.brim(), brimM, h); b.scale.set(k, 1, k); b.position.set(0, 0.052, 0.001); const bt = add(G.ball(), trim, h); if (helmet) bt.visible = false; bt.scale.set(0.009, 0.005, 0.009); bt.position.set(0, 0.048 + 0.092 * k, -0.02); }
    if (helmet) for (const s of [-1, 1]) { const f = add(G.ball(), hat, h); f.scale.set(0.011, 0.05, 0.04); f.position.set(s * 0.08, 0.012, -0.012); }
    const badge = add(G.ball(), hot, h); badge.castShadow = false; badge.scale.set(0.016, 0.014, 0.004); badge.position.set(0, 0.092, 0.075 * k + 0.004);
    if (gear) { const cage = M(std({ color: '#20222a', metalness: 0.8, roughness: 0.35 })); for (const [y, r] of [[0.045, 0.1], [0.012, 0.104], [-0.03, 0.1], [-0.075, 0.085]]) { const g = new THREE.TorusGeometry(r, 0.0045, 6, 24, 2.7); this.own.push(g); const c = add(g, cage, h); c.rotation.set(Math.PI / 2, 0, 0.22); c.position.set(0, y, 0.022); c.scale.y = 1.16; } }
    const extra = (g, m) => { this.own.push(g); return add(g, m, h); };
    if (look.helmet === 'visor') { const v = extra(new THREE.SphereGeometry(1, 28, 10, 0.3, 2.54, 1.28, 0.46), M(std({ color: '#0b0914', emissive: glow, emissiveIntensity: 0.55, roughness: 0.05, metalness: 0.7, side: THREE.DoubleSide }))); v.scale.set(0.094, 0.1, 0.116); v.position.set(0, 0.008, -0.006); v.rotation.y = 0; }
    if (look.helmet === 'horns') for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(s * 0.07, 0.09, 0), V(s * 0.125, 0.125, 0.005), V(s * 0.145, 0.185, 0.02), V(s * 0.125, 0.235, 0.045)]), g = new THREE.TubeGeometry(c, 16, 0.017, 8), p = g.attributes.position; for (let i = 0; i <= 16; i++) { const q = c.getPointAt(i / 16), f = 1 - i / 17; for (let j = 0; j <= 8; j++) { const n = i * 9 + j; p.setXYZ(n, q.x + (p.getX(n) - q.x) * f, q.y + (p.getY(n) - q.y) * f, q.z + (p.getZ(n) - q.z) * f); } } g.computeVertexNormals(); extra(g, trim); }
    if (look.helmet === 'halo') { const o = extra(new THREE.TorusGeometry(0.105, 0.0065, 8, 48), hot); o.castShadow = false; o.position.set(0, 0.2, -0.015); o.rotation.x = Math.PI / 2 - 0.12; }
    if (look.helmet === 'fin') { const sh = new THREE.Shape(); sh.moveTo(0.085, 0.09); sh.quadraticCurveTo(0.05, 0.19, -0.07, 0.215); sh.quadraticCurveTo(-0.1, 0.14, -0.125, 0.05); sh.quadraticCurveTo(-0.02, 0.15, 0.085, 0.09); const f = extra(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }), hot); f.castShadow = false; f.rotation.y = -Math.PI / 2; f.position.x = 0.004; }
    // hands, shoes, gear
    this.hand = {}; this.foot = {}; const shoeM = M(std({ color: '#17151d', roughness: 0.32 }));
    for (const [H, s] of [['L', 1], ['R', -1]]) {
      const g = (this.hand[H] = new THREE.Group()); this.rig.add(g); if (H === 'L' && glove) { const lm = M(std({ color: ['#6b3a1e', '#8a5a30', '#3a241a', '#a5703c'][seed % 4], roughness: 0.62 })); const m = add(gloveGeo(), lm, g); m.position.y = 0.02; } else { const m = add(fistGeo(), handM, g); m.scale.set(s * 1.04, 1.04, 1.04); }
      const f = (this.foot[H] = new THREE.Group()); this.rig.add(f); add(shoeGeo(), shoeM, f); const st = add(G.ball(), hot, f); st.castShadow = false; st.scale.set(0.043, 0.0035, 0.08); st.position.set(0.002, -0.05, 0.04);
    }
    this.glove = glove; if (bat) { const m = M({ ash: () => std({ color: '#c99757', roughness: 0.38 }), neon: () => new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(1.5) }), obsidian: () => std({ color: '#0f0d17', roughness: 0.1, metalness: 0.6 }), plasma: () => std({ color: '#2a2440', emissive: glow, emissiveIntensity: 0.8, roughness: 0.25 }) }[look.bat]()); this.bat = add(G.bat(), m, this.rig); this.batM = m; }
    this.seed = seed * 1.7; this.gaze = null; this.hy = this.hn = 0; this.cur = null; this.apply(P.stand);
  }
  // bat: false leaves the hands empty. tip: lean the whole body over (falling, the worm).
  hold(bat) { this.free = !bat; if (this.bat) this.bat.visible = bat; }
  tip(rx = 0, y = 0, rz = 0) { this.rig.rotation.set(rx, 0, rz); this.rig.position.y = y; }
  // move toward a pose instead of snapping to it
  ease(p, t, dt, rate = 10) { this.cur = this.cur ? mix(this.cur, p, 1 - Math.exp(-rate * dt)) : Float32Array.from(p); this.apply(this.cur, t, dt); }
  play(p, t, dt) { this.cur = Float32Array.from(p); this.apply(p, t, dt); }
  apply(p, t = 0, dt = 0.016) {
    const armed = this.bat && !this.free; this.tm.value = t; const v = (k) => V(p[AT[k]], p[AT[k] + 1], p[AT[k] + 2]), g = (k) => p[AT[k]], E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), br = Math.sin(t * 1.9 + this.seed), sway = Math.sin(t * 0.7 + this.seed);
    const lean = g('lean') + br * 0.008, qP = E(lean * 0.4, g('hip'), -g('side') * 0.3), qC = E(lean, g('yaw') + sway * 0.012, -g('side')), qS = qP.clone().slerp(qC, 0.5), B = this.B, pel = v('pel'); pel.x += sway * 0.006; pel.y += br * 0.003;
    const on = (o, q, x, y, z) => V(x, y, z).applyQuaternion(q).add(o), set = (b, o, q) => { b.position.copy(o); b.quaternion.copy(q); };
    const spine = on(pel, qP, 0, 0.12, 0), chest = on(spine, qS, 0, 0.16, 0), neck = on(chest, qC, 0, 0.28, -0.015); set(B.pelvis, pel, qP); set(B.spine, spine, qS); set(B.chest, chest, qC);
    // head: follow the gaze target when there is one, within what a neck can do
    let yw = g('head') + g('yaw') * 0.3, nd = g('nod'); if (this.gaze) { this.root.updateWorldMatrix(true, false); this.rig.updateMatrixWorld(); const l = this.rig.worldToLocal(this.gaze.clone()).sub(neck); yw = Math.atan2(l.x, l.z); nd = -Math.atan2(l.y - 0.19, Math.hypot(l.x, l.z)); let r = yw - g('yaw'); r = Math.atan2(Math.sin(r), Math.cos(r)); yw = g('yaw') + clamp(r, -1.45, 1.45); nd = clamp(nd, -0.75, 0.6); }
    const f = this.cur0 ? 1 - Math.exp(-14 * dt) : 1; this.cur0 = true; this.hy += (yw - this.hy) * f; this.hn += (nd - this.hn) * f; const qH = E(this.hn, this.hy, 0), qN = qC.clone().slerp(qH, 0.45); set(B.neck, neck, qN); this.head.position.copy(on(neck, qN, 0, 0.1, 0.02).add(V(0, 0.09, 0).applyQuaternion(qH))); this.head.quaternion.copy(qH);
    const dir = armed && v('bat').normalize(), grip = armed && v('hR').add(v('hL')).multiplyScalar(0.5);
    for (const [H, s] of [['L', 1], ['R', -1]]) {
      // arm: the shoulder blade follows the hand a little, then two-bone solve to the wrist
      let hand = armed ? grip.clone().addScaledVector(dir, s < 0 ? 0.046 : -0.044) : v('h' + H), sh = on(chest, qC, s * 0.19, 0.225, -0.01); const to = hand.clone().sub(sh), far = to.length(); sh.addScaledVector(to.divideScalar(far || 1), clamp((far - 0.42) * 0.3, 0, 0.055)); if (hand.y > sh.y) sh.y += Math.min(0.045, (hand.y - sh.y) * 0.1);
      let wrist, Y; if (armed) { Y = sh.clone().sub(hand); Y.addScaledVector(dir, -Y.dot(dir)).normalize(); wrist = hand.clone().addScaledVector(Y, HAND); }
      const e = g('e' + H), pole = V(s * (0.35 + 0.65 * e), -0.85 * (1 - e) + 0.1 * e, armed && s > 0 ? 0.75 : -0.55).applyQuaternion(qC), tgt = wrist || hand, el = this.ik(sh, tgt, UPPER, FORE + (wrist ? 0 : HAND), pole), u = sh.clone().sub(el).normalize(), fd = el.clone().sub(tgt).normalize(), back = pole.clone().addScaledVector(u, -pole.dot(u)).normalize().negate(), X = V().crossVectors(u, back).normalize(), z2 = V().crossVectors(X, fd).normalize();
      const qU = basis(X, u, back), qF = basis(X, fd, z2), rU = qU.clone().multiply(this.rq['a' + H]), rF = qF.clone().multiply(this.rq['a' + H]); set(B['ua' + H], sh, rU); set(B['fa' + H], el, rF); set(B['el' + H], el, rU.clone().slerp(rF, 0.5));
      const hg = this.hand[H]; if (armed) { const hx = dir.clone().multiplyScalar(s); hg.position.copy(hand = tgt.clone().addScaledVector(Y, -HAND)); hg.quaternion.copy(basis(hx, Y, V().crossVectors(hx, Y))); if (s < 0) this.batAt = hand; }
      else if (H === 'L' && this.glove) { const y = fd.clone().negate(), z = V(0, 0.15, 1).applyQuaternion(qC); z.addScaledVector(y, -z.dot(y)).normalize(); hg.position.copy(tgt); hg.quaternion.copy(basis(V().crossVectors(y, z), y, z)); }
      else { hg.position.copy(tgt); hg.quaternion.copy(qF.clone().multiply(E(0, -s * 1.35, 0))); }
      // leg
      const hip = on(pel, qP, s * 0.095, -0.03, 0), ft = v('f' + H), ty = g('t' + H), kd = Math.sin(ty) * 0.6 + Math.sin(g('hip')) * 0.4 + s * 0.12, kn = this.ik(hip, ft, THIGH, SHIN, V(kd, 0.25, Math.max(0.05, Math.cos(ty) * 0.6 + Math.cos(g('hip')) * 0.4))), a = hip.clone().sub(kn).normalize(), b = kn.clone().sub(ft).normalize(), fw = V(kd, 0.25, Math.max(0.05, Math.cos(ty) * 0.6 + Math.cos(g('hip')) * 0.4)); fw.addScaledVector(a, -fw.dot(a)).normalize(); const x = V().crossVectors(a, fw).normalize(), zb = V().crossVectors(x, b).normalize();
      const rT = basis(x, a, fw).multiply(this.rq['t' + H]), rS = basis(x, b, zb).multiply(this.rq['s' + H]); set(B['th' + H], hip, rT); set(B['sn' + H], kn, rS); set(B['kn' + H], kn, rT.clone().slerp(rS, 0.5)); this.foot[H].position.copy(ft); this.foot[H].quaternion.copy(E(g('p' + H), ty, 0));
    }
    if (armed) { this.bat.position.copy(this.hand.L.position); this.bat.quaternion.setFromUnitVectors(V(0, 1, 0), dir); }
  }
  ik(a, b, l1, l2, pole) { // two-bone solve; also pulls b back within reach
    const d = b.clone().sub(a); let n = d.length(); const m = l1 + l2 - 0.003; if (n > m) { b.copy(a).addScaledVector(d, m / n); d.copy(b).sub(a); n = m; } d.divideScalar(n || 1); const x = (l1 * l1 - l2 * l2 + n * n) / (2 * n || 1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), q = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, x).addScaledVector(q, h);
  }
  handWorld(H, out) { return this.hand[H].getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); this.skel.dispose(); this.deco.dispose(); this.own.forEach((g) => g.dispose()); this.mats.forEach((m) => m.dispose()); }
}
