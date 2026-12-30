// Not a pass/fail test: prints how each world plays, for tuning. Run: node test/balance.mjs
import { MAPS } from '../shared/data.js';
import { resolveSwing, simulateHit, resolvePlay, gauss } from '../shared/physics.js';
const N = 6000, r = Math.random;
console.log('map'.padEnd(12), 'miss foul | HR%  3B%  2B%  1B%  out | BABIP  avg-dist-HR');
for (const [id, map] of Object.entries(MAPS)) {
  const c = { miss: 0, foul: 0 }; let ip = 0, far = 0;
  for (let i = 0; i < N; i++) {
    const pitch = { T: 0.68, mph: 90, target: [0, 0.85] };
    const h = resolveSwing({ pitch, t: 0.59 + gauss(r) * 0.045, x: gauss(r) * 0.11, y: 0.85 + gauss(r) * 0.1, power: false, stats: { contact: 6, power: 6, speed: 5, eye: 5 }, bats: 'R' }, r);
    if (!h.contact) { c.miss++; continue; } if (h.foul) { c.foul++; continue; }
    ip++; const s = simulateHit(h, map), p = resolvePlay(s, map, 5, false, [0, 0, 0], 0, r); c[p.result] = (c[p.result] || 0) + 1;
    if (s.hr) far += Math.hypot(s.pts.at(-1)[0], s.pts.at(-1)[2]);
  }
  const f = (k) => (((c[k] || 0) / ip) * 100).toFixed(1).padStart(4);
  console.log(id.padEnd(12), (c.miss / N).toFixed(2), (c.foul / N).toFixed(2), '|', f('HR'), f('3B'), f('2B'), f('1B'), f('OUT'), '|', ((ip - c.OUT - (c.HR || 0)) / (ip - (c.HR || 0))).toFixed(3), (far / (c.HR || 1)).toFixed(0));
}
