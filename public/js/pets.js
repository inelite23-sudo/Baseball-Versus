// The crowd: kittens and puppies, each built from a few simple shapes joined into one mesh so thousands stay cheap to draw.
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
const ball = (a = 8, b = 6) => new THREE.SphereGeometry(1, a, b), cone = new THREE.ConeGeometry(1, 1, 4), rod = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
const both = (f) => [-1, 1].flatMap(f), DARK = '#15101a', PINK = '#ff8fa8';
// origin at the seat, facing +z, about 1.2 m tall
export const kitten = (scarf) => join([
  [ball(), [0, 0.3, 0], [0.25, 0.34, 0.22]], [ball(6, 5), [0, 0.3, 0.09], [0.16, 0.24, 0.16], [0, 0, 0], 1.6], [ball(10, 8), [0, 0.8, 0.03], [0.31, 0.27, 0.26]],
  ...both((s) => [[cone, [s * 0.19, 1.08, 0.02], [0.12, 0.24, 0.07], [0, 0.78, -s * 0.22]], [cone, [s * 0.185, 1.06, 0.06], [0.07, 0.16, 0.04], [0, 0.78, -s * 0.22], 1, PINK], [ball(6, 5), [s * 0.12, 0.83, 0.255], [0.07, 0.08, 0.035], [0, 0, 0], 1, '#b6f05a'], [ball(5, 4), [s * 0.12, 0.83, 0.285], [0.03, 0.065, 0.02], [0, 0, 0], 1, DARK], [ball(5, 4), [s * 0.055, 0.7, 0.265], [0.07, 0.055, 0.05], [0, 0, 0], 1.7], [ball(5, 4), [s * 0.15, 0.36, 0.2], [0.075, 0.075, 0.09], [0, 0, 0], 1.6]]),
  [ball(4, 3), [0, 0.745, 0.315], [0.035, 0.025, 0.02], [0, 0, 0], 1, PINK], [ball(8, 4), [0, 0.57, 0.02], [0.225, 0.055, 0.2], [0, 0, 0], 1, scarf],
  [rod, [0.27, 0.32, -0.12], [0.045, 0.42, 0.045], [0, 0, -0.35]], [ball(5, 4), [0.36, 0.55, -0.12], [0.055, 0.1, 0.055], [0, 0, 0.2]],
]);
export const puppy = (scarf) => join([
  [ball(), [0, 0.3, 0], [0.28, 0.35, 0.24]], [ball(6, 5), [0, 0.32, 0.1], [0.17, 0.25, 0.17], [0, 0, 0], 1.6], [ball(10, 8), [0, 0.81, 0.02], [0.28, 0.28, 0.26]],
  ...both((s) => [[ball(6, 5), [s * 0.3, 0.77, 0.02], [0.075, 0.23, 0.13], [0, 0, s * 0.28], 0.5], [ball(6, 5), [s * 0.11, 0.87, 0.235], [0.05, 0.06, 0.04], [0, 0, 0], 1, DARK], [ball(4, 3), [s * 0.11 + 0.016, 0.89, 0.27], [0.016, 0.018, 0.012], [0, 0, 0], 1, '#ffffff'], [ball(5, 4), [s * 0.16, 0.36, 0.22], [0.085, 0.08, 0.1], [0, 0, 0], 1.6]]),
  [ball(7, 5), [0, 0.73, 0.27], [0.14, 0.105, 0.14], [0, 0, 0], 1.7], [ball(5, 4), [0, 0.785, 0.395], [0.055, 0.042, 0.035], [0, 0, 0], 1, DARK], [ball(5, 4), [0, 0.62, 0.36], [0.045, 0.07, 0.022], [0.3, 0, 0], 1, PINK],
  [ball(8, 4), [0, 0.57, 0.02], [0.24, 0.06, 0.21], [0, 0, 0], 1, scarf], [cone, [0, 0.45, 0.23], [0.13, 0.2, 0.03], [3.0, 0, 0], 1, scarf], [ball(5, 4), [-0.27, 0.42, -0.14], [0.06, 0.17, 0.06], [0, 0, 0.6]],
]);
export const KITTEN_FUR = ['#e08a3c', '#8d8f9c', '#3a3640', '#ead9bd', '#c9a27c', '#f2efe9', '#6d5a50'], PUPPY_FUR = ['#d9a050', '#8a5632', '#f0e6d4', '#4a3a34', '#b5793f', '#c9c2bb', '#e6bd7c'];
// fur tint per animal, and a hop whose height follows the cheering
export function petMaterial(cheer, tt) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.cheer = cheer; s.uniforms.tt = tt;
    s.vertexShader = 'uniform float cheer,tt;attribute float fix;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=mix(min(vColor.rgb,vec3(1.)),color.rgb,fix);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat pz=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7,sw=sin(tt*(1.6+fract(pz*.7))+pz*2.)*(.06+cheer*.12);transformed.x+=sw*transformed.y;transformed.y+=abs(sin(tt*(5.+fract(pz)*3.)+pz))*cheer*.55;');
  };
  return m;
}
