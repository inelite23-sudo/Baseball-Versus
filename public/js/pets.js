// The crowd: kittens, puppies and friends, each built from a few simple shapes joined into one mesh so thousands stay cheap to draw.
import * as THREE from 'three';

// [geometry, position, scale, rotation, colour, fixed]; fixed parts keep their colour, the rest are tinted by each animal's fur
function join(parts) {
  const pos = [], nor = [], col = [], fix = [], idx = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), n = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color();
  for (const [g, p, s = [1, 1, 1], r = [0, 0, 0], tint = 1, fixed = null] of parts) {
    m.compose(new THREE.Vector3(...p), q.setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)); n.getNormalMatrix(m); const base = pos.length / 3; if (fixed) c.set(fixed); else c.setScalar(tint);
    for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(n).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); fix.push(fixed ? 1 : 0); }
    for (const i of g.index.array) idx.push(base + i);
  }
  const out = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['fix', fix, 1]]) out.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); out.setIndex(idx); return out;
}
const LITE = matchMedia('(pointer: coarse)').matches ? 0.75 : 1; // phones get slightly simpler animals
const ball = (a = 8, b = 6) => new THREE.SphereGeometry(1, Math.max(4, Math.round(a * LITE)), Math.max(3, Math.round(b * LITE))), cone = new THREE.ConeGeometry(1, 1, 4), rod = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
const both = (f) => [-1, 1].flatMap(f), DARK = '#15101a', PINK = '#ff8fa8';
// origin at the seat, facing +z, about 1.2 m tall
const kitten = (scarf) => join([
  [ball(), [0, 0.3, 0], [0.25, 0.34, 0.22]], [ball(6, 5), [0, 0.3, 0.09], [0.16, 0.24, 0.16], [0, 0, 0], 1.6], [ball(10, 8), [0, 0.8, 0.03], [0.31, 0.27, 0.26]],
  ...both((s) => [[cone, [s * 0.19, 1.08, 0.02], [0.12, 0.24, 0.07], [0, 0.78, -s * 0.22]], [cone, [s * 0.185, 1.06, 0.06], [0.07, 0.16, 0.04], [0, 0.78, -s * 0.22], 1, PINK], [ball(6, 5), [s * 0.12, 0.83, 0.255], [0.07, 0.08, 0.035], [0, 0, 0], 1, '#b6f05a'], [ball(5, 4), [s * 0.12, 0.83, 0.285], [0.03, 0.065, 0.02], [0, 0, 0], 1, DARK], [ball(5, 4), [s * 0.055, 0.7, 0.265], [0.07, 0.055, 0.05], [0, 0, 0], 1.7], [ball(5, 4), [s * 0.15, 0.36, 0.2], [0.075, 0.075, 0.09], [0, 0, 0], 1.6]]),
  [ball(4, 3), [0, 0.745, 0.315], [0.035, 0.025, 0.02], [0, 0, 0], 1, PINK], [ball(8, 4), [0, 0.57, 0.02], [0.225, 0.055, 0.2], [0, 0, 0], 1, scarf],
  [rod, [0.27, 0.32, -0.12], [0.045, 0.42, 0.045], [0, 0, -0.35]], [ball(5, 4), [0.36, 0.55, -0.12], [0.055, 0.1, 0.055], [0, 0, 0.2]],
]);
const puppy = (scarf) => join([
  [ball(), [0, 0.3, 0], [0.28, 0.35, 0.24]], [ball(6, 5), [0, 0.32, 0.1], [0.17, 0.25, 0.17], [0, 0, 0], 1.6], [ball(10, 8), [0, 0.81, 0.02], [0.28, 0.28, 0.26]],
  ...both((s) => [[ball(6, 5), [s * 0.3, 0.77, 0.02], [0.075, 0.23, 0.13], [0, 0, s * 0.28], 0.5], [ball(6, 5), [s * 0.11, 0.87, 0.235], [0.05, 0.06, 0.04], [0, 0, 0], 1, DARK], [ball(4, 3), [s * 0.11 + 0.016, 0.89, 0.27], [0.016, 0.018, 0.012], [0, 0, 0], 1, '#ffffff'], [ball(5, 4), [s * 0.16, 0.36, 0.22], [0.085, 0.08, 0.1], [0, 0, 0], 1.6]]),
  [ball(7, 5), [0, 0.73, 0.27], [0.14, 0.105, 0.14], [0, 0, 0], 1.7], [ball(5, 4), [0, 0.785, 0.395], [0.055, 0.042, 0.035], [0, 0, 0], 1, DARK], [ball(5, 4), [0, 0.62, 0.36], [0.045, 0.07, 0.022], [0.3, 0, 0], 1, PINK],
  [ball(8, 4), [0, 0.57, 0.02], [0.24, 0.06, 0.21], [0, 0, 0], 1, scarf], [cone, [0, 0.45, 0.23], [0.13, 0.2, 0.03], [3.0, 0, 0], 1, scarf], [ball(5, 4), [-0.27, 0.42, -0.14], [0.06, 0.17, 0.06], [0, 0, 0.6]],
]);
const WHITE = '#ffffff', box = new THREE.BoxGeometry(1, 1, 1), O = [0, 0, 0], eyes = (x, y, z, w = 0.05, h = 0.06) => both((s) => [[ball(6, 5), [s * x, y, z], [w, h, 0.035], O, 1, DARK], [ball(4, 3), [s * x + 0.014, y + 0.02, z + 0.033], [0.014, 0.016, 0.01], O, 1, WHITE]]);
// people wear the tint as their shirt, so skin and hair come in a few fixed sets
const person = (skin, hair, long, cap) => (scarf) => join([
  [ball(8, 6), [0, 0.3, 0], [0.25, 0.36, 0.18]], [ball(6, 4), [0, 0.05, 0.12], [0.24, 0.12, 0.24], O, 1, '#2c3550'], [ball(10, 8), [0, 0.85, 0.02], [0.2, 0.23, 0.21], O, 1, skin], [ball(4, 3), [0, 0.83, 0.225], [0.035, 0.04, 0.035], O, 1, skin],
  ...both((s) => [[ball(5, 4), [s * 0.29, 0.42, 0.06], [0.075, 0.2, 0.08], [-0.5, 0, s * 0.35]], [ball(5, 4), [s * 0.3, 0.3, 0.2], [0.06, 0.06, 0.06], O, 1, skin], [ball(4, 3), [s * 0.08, 0.88, 0.2], [0.026, 0.034, 0.02], O, 1, DARK]]), [ball(5, 3), [0, 0.745, 0.195], [0.06, 0.018, 0.02], O, 1, '#a8433c'],
  ...(cap ? [[ball(8, 5), [0, 0.95, 0], [0.225, 0.17, 0.225], O, 1, scarf], [box, [0, 0.95, 0.27], [0.27, 0.025, 0.2], [0.12, 0, 0], 1, scarf], [ball(6, 4), [0, 0.86, -0.06], [0.215, 0.17, 0.18], O, 1, hair]] : [[ball(8, 5), [0, 0.95, -0.03], [0.225, 0.17, 0.22], O, 1, hair]]), ...(long ? [[ball(6, 5), [0, 0.76, -0.1], [0.23, 0.27, 0.13], O, 1, hair]] : []),
]);
const bunny = (scarf) => join([
  [ball(), [0, 0.27, 0], [0.25, 0.31, 0.22]], [ball(9, 7), [0, 0.27, 0.1], [0.16, 0.22, 0.16], O, 1.6], [ball(10, 8), [0, 0.71, 0.03], [0.26, 0.25, 0.24]],
  ...both((s) => [[ball(6, 6), [s * 0.12, 1.1, -0.01], [0.075, 0.28, 0.05], [0, 0, -s * 0.16]], [ball(5, 5), [s * 0.12, 1.1, 0.03], [0.042, 0.21, 0.03], [0, 0, -s * 0.16], 1, PINK], [ball(5, 4), [s * 0.055, 0.64, 0.24], [0.07, 0.055, 0.05], O, 1.7], [ball(5, 4), [s * 0.14, 0.05, 0.2], [0.09, 0.06, 0.16], O, 1.4], [ball(5, 4), [s * 0.15, 0.34, 0.2], [0.065, 0.065, 0.08], O, 1.5]]), ...eyes(0.13, 0.76, 0.21),
  [ball(4, 3), [0, 0.68, 0.285], [0.035, 0.025, 0.02], O, 1, PINK], [box, [0, 0.585, 0.255], [0.07, 0.07, 0.02], O, 1, WHITE], [ball(8, 4), [0, 0.5, 0.02], [0.215, 0.05, 0.19], O, 1, scarf],
]);
const penguin = (scarf) => join([
  [ball(9, 8), [0, 0.42, 0], [0.28, 0.45, 0.25]], [ball(10, 8), [0, 0.38, 0.085], [0.21, 0.37, 0.21], O, 1, '#f6f4ee'], [ball(10, 8), [0, 0.92, 0.01], [0.22, 0.21, 0.21]], ...both((s) => [[ball(6, 5), [s * 0.085, 0.93, 0.12], [0.095, 0.11, 0.1], O, 1, '#f6f4ee'], [ball(5, 5), [s * 0.29, 0.46, 0], [0.05, 0.27, 0.12], [0, 0, s * 0.35]], [ball(5, 4), [s * 0.12, 0.03, 0.18], [0.1, 0.04, 0.15], O, 1, '#ff9b2e']]), ...eyes(0.08, 0.95, 0.205, 0.032, 0.04),
  [cone, [0, 0.875, 0.27], [0.075, 0.16, 0.05], [1.57, 0, 0], 1, '#ff9b2e'], [ball(8, 4), [0, 0.74, 0.01], [0.225, 0.06, 0.21], O, 1, scarf], [box, [0.12, 0.6, 0.23], [0.09, 0.24, 0.03], [-0.1, 0, 0.12], 1, scarf],
]);
const panda = (scarf) => join([
  [ball(), [0, 0.32, 0], [0.31, 0.36, 0.27]], [ball(10, 8), [0, 0.84, 0.02], [0.32, 0.28, 0.27]], ...both((s) => [[ball(6, 5), [s * 0.23, 1.07, -0.01], [0.1, 0.1, 0.06], O, 1, DARK], [ball(6, 5), [s * 0.13, 0.86, 0.235], [0.08, 0.095, 0.045], [0, 0, s * 0.5], 1, DARK], [ball(4, 3), [s * 0.12, 0.88, 0.278], [0.024, 0.026, 0.015], O, 1, WHITE], [ball(6, 5), [s * 0.27, 0.42, 0.12], [0.1, 0.2, 0.11], [-0.7, 0, s * 0.3], 1, DARK], [ball(6, 5), [s * 0.18, 0.07, 0.22], [0.12, 0.11, 0.15], O, 1, DARK]]),
  [ball(6, 5), [0, 0.76, 0.25], [0.11, 0.08, 0.08], O, 1.2], [ball(5, 4), [0, 0.795, 0.32], [0.045, 0.03, 0.025], O, 1, DARK], [ball(8, 4), [0, 0.6, 0.02], [0.25, 0.055, 0.22], O, 1, scarf], [rod, [0.22, 0.56, 0.27], [0.028, 0.5, 0.028], [0, 0, -0.5], 1, '#6fb04a'],
]);
const frog = (scarf) => join([
  [ball(), [0, 0.26, 0], [0.29, 0.3, 0.25]], [ball(10, 8), [0, 0.25, 0.1], [0.2, 0.22, 0.2], O, 1, '#eef0b8'], [ball(10, 7), [0, 0.68, 0.03], [0.34, 0.2, 0.27]], [ball(8, 4), [0, 0.63, 0.12], [0.28, 0.025, 0.205], O, 1, '#a8433c'],
  ...both((s) => [[ball(7, 6), [s * 0.18, 0.88, 0.08], [0.11, 0.12, 0.11]], [ball(6, 5), [s * 0.18, 0.89, 0.15], [0.08, 0.09, 0.06], O, 1, '#fff6c8'], [ball(5, 4), [s * 0.18, 0.89, 0.2], [0.05, 0.03, 0.02], O, 1, DARK], [ball(6, 5), [s * 0.3, 0.14, 0.08], [0.12, 0.13, 0.24]], [ball(5, 4), [s * 0.18, 0.08, 0.27], [0.1, 0.035, 0.1], O, 1.3]]), [ball(8, 4), [0, 0.48, 0.02], [0.26, 0.05, 0.22], O, 1, scarf],
]);
const dino = (scarf) => join([
  [ball(), [0, 0.32, 0], [0.27, 0.38, 0.25]], [ball(10, 8), [0, 0.31, 0.12], [0.17, 0.3, 0.17], O, 1, '#f2e6b0'], [ball(9, 7), [0, 0.88, 0], [0.23, 0.22, 0.24]], [ball(8, 6), [0, 0.82, 0.22], [0.18, 0.13, 0.2]], ...eyes(0.15, 0.95, 0.15, 0.045, 0.055),
  ...both((s) => [[ball(4, 3), [s * 0.06, 0.88, 0.4], [0.02, 0.018, 0.02], O, 1, DARK], [cone, [s * 0.1, 0.71, 0.34], [0.03, 0.07, 0.03], [3.14, 0, 0], 1, WHITE], [ball(5, 4), [s * 0.2, 0.48, 0.22], [0.05, 0.05, 0.12], [0.4, 0, 0]], [ball(5, 4), [s * 0.17, 0.05, 0.16], [0.12, 0.08, 0.19], O, 0.85]]),
  ...[[1.12, 0.02, 0.1], [1.04, -0.16, 0.6], [0.84, -0.25, 1.2], [0.5, -0.26, 1.4], [0.28, -0.27, 1.6]].map(([y, z, r]) => [cone, [0, y, z], [0.055, 0.17, 0.12], [-r, 0, 0], 1, scarf]), [ball(6, 4), [0.2, 0.12, -0.24], [0.1, 0.09, 0.26], [0, -0.7, 0]],
]);
const robot = (scarf) => join([
  [box, [0, 0.33, 0], [0.44, 0.5, 0.32]], [box, [0, 0.36, 0.17], [0.27, 0.22, 0.02], O, 1, '#1b2030'], [ball(5, 4), [-0.06, 0.4, 0.18], [0.03, 0.03, 0.02], O, 1, '#ff5436'], [ball(5, 4), [0.06, 0.4, 0.18], [0.03, 0.03, 0.02], O, 1, '#6fe08c'], [rod, [0, 0.62, 0], [0.09, 0.12, 0.09], O, 0.6], [box, [0, 0.86, 0], [0.5, 0.36, 0.36]], [box, [0, 0.88, 0.185], [0.4, 0.2, 0.02], O, 1, '#10141f'],
  ...both((s) => [[ball(6, 5), [s * 0.1, 0.89, 0.2], [0.05, 0.055, 0.02], O, 1, '#7fe3ff'], [ball(6, 4), [s * 0.28, 0.86, 0], [0.05, 0.09, 0.09], O, 0.6], [rod, [s * 0.29, 0.36, 0.06], [0.05, 0.36, 0.05], [-0.5, 0, s * 0.2], 0.7], [ball(5, 4), [s * 0.32, 0.18, 0.16], [0.075, 0.075, 0.075], O, 1, scarf], [box, [s * 0.13, 0.04, 0.12], [0.16, 0.1, 0.26], O, 0.6]]), [rod, [0, 1.12, 0], [0.02, 0.18, 0.02], O, 0.6], [ball(6, 5), [0, 1.22, 0], [0.055, 0.055, 0.055], O, 1, scarf],
]);
const alien = (scarf) => join([
  [ball(), [0, 0.27, 0], [0.19, 0.32, 0.17]], [ball(11, 9), [0, 0.87, 0.02], [0.33, 0.3, 0.27]], [ball(7, 5), [0, 0.68, 0.08], [0.16, 0.12, 0.16]], ...both((s) => [[ball(8, 6), [s * 0.14, 0.83, 0.23], [0.105, 0.075, 0.05], [0, 0, s * 0.45], 1, '#0c0a18'], [ball(4, 3), [s * 0.16, 0.86, 0.277], [0.026, 0.02, 0.012], O, 1, WHITE], [rod, [s * 0.15, 1.18, 0], [0.015, 0.22, 0.015], [0, 0, -s * 0.35], 0.8], [ball(6, 5), [s * 0.19, 1.29, 0], [0.05, 0.05, 0.05], O, 1, '#ffe27a'], [ball(5, 4), [s * 0.22, 0.36, 0.08], [0.045, 0.22, 0.05], [-0.5, 0, s * 0.4]]]), [ball(5, 3), [0, 0.655, 0.235], [0.045, 0.014, 0.012], O, 1, DARK], [ball(8, 4), [0, 0.53, 0.02], [0.15, 0.05, 0.14], O, 1, scarf],
]);
const SHIRT = ['#c8402e', '#24508e', '#f2ead8', '#d9a441', '#3f8f5a', '#6b3a8a', '#2b2f3a', '#e07aa0', '#4fa8c8'], people = [person('#f1c9a5', '#5a3a22', false, true), person('#8d5a3a', '#1c1512', false, false), person('#c98f62', '#2a1a12', true, false), person('#5f3b26', '#15100e', true, true), person('#f4d6b8', '#c9853a', true, false), person('#dba878', '#8c8c92', false, true)].map((f) => [f, SHIRT]);
const kits = [kitten, ['#e08a3c', '#8d8f9c', '#3a3640', '#ead9bd', '#c9a27c', '#f2efe9', '#6d5a50']], pups = [puppy, ['#d9a050', '#8a5632', '#f0e6d4', '#4a3a34', '#b5793f', '#c9c2bb', '#e6bd7c']];
// each crowd is a list of [figure, tints]; everyone in the stands is one of them
export const CROWD = {
  both: [kits, pups], kittens: [kits], puppies: [pups], people,
  bunnies: [[bunny, ['#f4f0ea', '#b9a08a', '#8a7466', '#d8c4a8', '#a9a7b0', '#5c4c44']]], penguins: [[penguin, ['#20242f', '#2c3444', '#3a4c6a', '#191a20']]], pandas: [[panda, ['#ffffff', '#f4efe4', '#ece6da']]],
  frogs: [[frog, ['#5fae3c', '#8cc83e', '#3f8f5a', '#c9b83a', '#3fa8a0', '#e0683a']]], dinos: [[dino, ['#5fae4a', '#3f9fa8', '#a06ad0', '#e07a4a', '#d9b53a', '#d9628a']]], robots: [[robot, ['#c9ced8', '#8f9bb0', '#e0b04a', '#d9684a', '#5f9fd0', '#eef0f4']]], aliens: [[alien, ['#7ddc6a', '#58c8b0', '#a88af0', '#c8e05a', '#8fb0ff']]],
};
CROWD.zoo = [kits, pups, people[0], people[1], people[2], ...['bunnies', 'penguins', 'pandas', 'frogs', 'dinos', 'robots', 'aliens'].flatMap((k) => CROWD[k])];
// a tint for each fan, and a hop whose height follows the cheering
export function petMaterial(cheer, tt) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.cheer = cheer; s.uniforms.tt = tt;
    s.vertexShader = 'uniform float cheer,tt;attribute float fix;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=mix(min(vColor.rgb,vec3(1.)),color.rgb,fix);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat pz=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7,sw=sin(tt*(1.6+fract(pz*.7))+pz*2.)*(.06+cheer*.12);transformed.x+=sw*transformed.y;transformed.y+=abs(sin(tt*(5.+fract(pz)*3.)+pz))*cheer*.55;');
  };
  return m;
}
