// Round 10a: team defense positioning + per-player movement profiles.
// Pure functions (no THREE) so tests can check them directly.
const clip = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Body mass by jersey slot (same table as player-contact.mjs): heavier = bigger, slower to start and stop.
const MASS = [1.0, 1.17, .95, 1.01, .98, 1.01, 1.23, .99, 1.03, .96];
export function moveProfile(i) {
  const heavy = clip(((MASS[i] ?? 1) - .95) / .28, 0, 1);
  const rate = (((i * 37) % 7) - 3) * .012; // small deterministic rating spread
  return { top: 1.05 - .12 * heavy + rate, accel: 1.16 - .38 * heavy + rate, quick: 1.14 - .34 * heavy + rate, heavy };
}

// On-ball cushion: tight inside the arc, sag outside shooting range, tighter late in the shot clock.
export function onBallCushion(handlerToRim, clock = 24) {
  const d = handlerToRim;
  let c = d > 8.4 ? 1.55 : d > 7.3 ? lerp(.95, 1.55, (d - 7.3) / 1.1) : d > 4.4 ? .95 : lerp(.72, .95, clip((d - 1.8) / 2.6, 0, 1));
  if (clock < 6) c -= .18 * (1 - clock / 6);
  return Math.max(.6, c);
}

// Where a defender should stand. onBall: on the handler-rim line at the cushion. Off-ball: ball-you-man.
// One pass away on the ball side = deny the lane; weak side = sag to the help line near the paint.
export function defSpot(mark, ball, rim, onBall, clock = 24) {
  const rx = rim.x - mark.x, rz = rim.z - mark.z, rn = Math.hypot(rx, rz) || 1;
  if (onBall) { const c = Math.min(onBallCushion(rn, clock), rn * .6); return { x: mark.x + rx / rn * c, z: mark.z + rz / rn * c, kind: 'ball' }; }
  const bx = ball.x - mark.x, bz = ball.z - mark.z, bn = Math.hypot(bx, bz) || 1;
  const weak = Math.abs(ball.x) > 1.4 && Math.sign(mark.x) !== Math.sign(ball.x) && Math.abs(mark.x) > .9;
  if (!weak && bn < 6.4) {
    // deny: one step into the passing lane, a little toward the rim
    return { x: mark.x + bx / bn * .95 + rx / rn * .35, z: mark.z + bz / bn * .95 + rz / rn * .35, kind: 'deny' };
  }
  // help: a point on the man-ball line pulled toward the rim, never more than 4 m from the man (recoverable)
  const t = clip(.3 + (bn - 6) * .04, .3, .55);
  let x = lerp(lerp(mark.x, ball.x, t), rim.x, .32), z = lerp(lerp(mark.z, ball.z, t), rim.z, .32);
  const ox = x - mark.x, oz = z - mark.z, on = Math.hypot(ox, oz);
  if (on > 4) { x = mark.x + ox / on * 4; z = mark.z + oz / on * 4; }
  return { x, z, kind: 'help' };
}

// Box out: between the man and the rim, close to him.
export function boxOutSpot(mark, rim) {
  const rx = rim.x - mark.x, rz = rim.z - mark.z, n = Math.hypot(rx, rz) || 1;
  return { x: mark.x + rx / n * .62, z: mark.z + rz / n * .62 };
}

// Off-ball offense with purpose: every few seconds a player v-cuts, relocates along the arc, or holds.
export function offBallMove(state, i, spot, rim, time) {
  let s = state[i];
  if (!s || time >= s.until) {
    const r = Math.abs(Math.sin(i * 12.9898 + Math.floor(time / 3.1) * 78.233)) % 1;
    const kind = r < .38 ? 'vcut' : r < .78 ? 'relocate' : 'hold';
    const side = Math.sin(i * 3.7 + time) >= 0 ? 1 : -1;
    s = state[i] = { kind, start: time, until: time + 2.6 + r * 2.2, side };
  }
  const u = time - s.start;
  if (s.kind === 'vcut') {
    // sell 1.5 m toward the rim, then pop back out to the spot
    const k = u < .75 ? u / .75 : u < 1.5 ? 1 - (u - .75) / .75 : 0;
    const rx = rim.x - spot.x, rz = rim.z - spot.z, n = Math.hypot(rx, rz) || 1;
    return { x: spot.x + rx / n * 1.5 * k, z: spot.z + rz / n * 1.5 * k };
  }
  if (s.kind === 'relocate') {
    const k = Math.min(1, u / 1.1);
    const rx = rim.x - spot.x, rz = rim.z - spot.z, n = Math.hypot(rx, rz) || 1;
    // slide along the arc (perpendicular to the rim direction)
    return { x: clip(spot.x + (-rz / n) * 1.4 * s.side * k, -6.6, 6.6), z: spot.z + (rx / n) * 1.4 * s.side * k };
  }
  return spot;
}
