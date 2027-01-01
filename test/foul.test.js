import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateHit, resolvePlay, wallDist } from '../shared/physics.js';
import { MAPS } from '../shared/data.js';
import { DEFAULT_SETTINGS, WEATHER, parkFor } from '../shared/parks.js';

const ang = (p) => Math.abs(Math.atan2(p[0], -p[2])) * 57.2958;
test('a ball that comes down outside the lines is never a hit, and nothing leaves through the stands', () => {
  let fouls = 0, caught = 0, fair = 0; const maps = Object.keys(MAPS), sky = Object.keys(WEATHER);
  for (let i = 0; i < 16000; i++) {
    const map = parkFor({ ...DEFAULT_SETTINGS, map: maps[i % maps.length], weather: sky[i % sky.length] }), near = i % 2, hit = { ev: 18 + Math.random() * 32, la: -15 + Math.random() * 65, phi: near ? (i % 4 < 2 ? 1 : -1) * (38 + Math.random() * 7) : -45 + Math.random() * 90 };
    const sim = simulateHit(hit, map), p = resolvePlay(sim, map, 5, false, [false, false, false], 0, Math.random), land = sim.bounceAt >= 0 ? sim.pts[sim.bounceAt] : null;
    if (land && !sim.over && ang(land) > 46) assert.ok(sim.foul, 'landed foul');
    if (sim.foul) { assert.ok(!p.bases, JSON.stringify([map.fence, hit, { ...sim, pts: sim.pts.length, w: sim.pts[sim.wallAt], b: sim.pts[sim.bounceAt] }, p])); assert.ok(p.foul || p.result === 'OUT'); p.foul ? fouls++ : caught++; } else { fair++; assert.ok(!p.foul); }
    if (!sim.over) for (const q of sim.pts) assert.ok(Math.hypot(q[0], q[2]) <= wallDist(map, Math.atan2(q[0], -q[2])) + 0.5, 'went through the wall');
    if (sim.hr) assert.ok(ang(sim.pts[sim.wallAt]) < 45.5);
  }
  assert.ok(fouls > 300 && caught > 20 && fair > 9000, `${fouls} ${caught} ${fair}`);
});
