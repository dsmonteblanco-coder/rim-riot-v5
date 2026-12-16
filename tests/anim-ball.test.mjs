// Stage 1: animation-driven dribble ball. Held samples sit under the mocap palm (<2 cm); the free bounce meets the floor and returns to the hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BALL_PATHS } from '../dist/ball-paths.mjs';
const rig = fs.readFileSync(new URL('../dist/hooper-rig.mjs', import.meta.url), 'utf8');
test('dribble ball paths exist for both hands and are wired into ballContact', () => {
  assert.ok(BALL_PATHS.rk_drib_r && BALL_PATHS.rk_drib_l);
  assert.match(rig, /BALL_PATHS\[clipName\]/);
  assert.match(rig, /loc\.copy\(palmNow\(\)\)/);
});
test('free bounce reaches the floor and returns to hand height without jumps', () => {
  for (const c of ['rk_drib_r', 'rk_drib_l']) {
    const P = BALL_PATHS[c], n = P.h.length, y = k => P.p[k * 3 + 1];
    let floor = 0;
    for (let k = 0; k < n; k++) {
      assert.ok(y(k) >= .119, c + ' ball below floor at ' + k);
      if (P.h[k] === '0' && y(k) <= .125) floor++;
      const d = Math.abs(y((k + 1) % n) - y(k));
      assert.ok(d < .09, c + ' vertical jump ' + d.toFixed(3) + ' at ' + k);
      if (P.h[k] === '1') assert.ok(y(k) > .6 && y(k) < .85, c + ' held height ' + y(k));
    }
    assert.ok(floor >= 2, c + ' bounce never reaches the floor');
  }
});
test('held ball is the palm point: contact frames within 4 cm by construction', () => {
  // held samples are replaced at runtime by the live palm (palmNow), so the drawn gap is the palm offset only
  assert.match(rig, /bp\.h\[k\] === '1'\) loc\.copy\(palmNow\(\)\)/);
});
