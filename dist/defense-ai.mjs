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
  let c = d > 8.4 ? 1.25 : d > 7.3 ? lerp(.82, 1.25, (d - 7.3) / 1.1) : d > 4.4 ? .82 : lerp(.66, .82, clip((d - 1.8) / 2.6, 0, 1));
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
    const k = u < 1.5 ? Math.sin(Math.PI * u / 1.5) ** 2 : 0;
    const rx = rim.x - spot.x, rz = rim.z - spot.z, n = Math.hypot(rx, rz) || 1;
    return { x: spot.x + rx / n * 1.5 * k, z: spot.z + rz / n * 1.5 * k };
  }
  if (s.kind === 'relocate') {
    const arrive=clip(u/1.28,0,1),reset=clip((s.until-time)/.96,0,1);
    const k=arrive*arrive*(3-2*arrive)*reset*reset*(3-2*reset);
    const rx = rim.x - spot.x, rz = rim.z - spot.z, n = Math.hypot(rx, rz) || 1;
    // slide along the arc (perpendicular to the rim direction)
    return { x: clip(spot.x + (-rz / n) * 1.4 * s.side * k, -6.6, 6.6), z: spot.z + (rx / n) * 1.4 * s.side * k };
  }
  return spot;
}

// Round 16: transition defense. While the ball is still far from the rim we defend (after a make, a miss or a
// turnover), off-ball defenders take a spot at least 3 m goal-side of the ball and anyone who is upcourt of that
// spot sprints straight back (NBA teams are back in ~2-3 s) instead of jogging to his man. Once the ball crosses
// into the half court the normal man spots take over and the stance layer sets them.
export function getBack(p, dest, ball, rimZ, onBall) {
  const dir = Math.sign(rimZ - ball.z) || 1, far = Math.abs(rimZ - ball.z) > 11.5;
  let d = dest;
  if (far && !onBall) { const minZ = ball.z + dir * 3; if ((d.z - minZ) * dir < 0) d = { ...d, x: d.x * .7, z: minZ }; }
  const behind = (d.z - p.z) * dir, beat = (p.z - ball.z) * dir < .6;
  // Sprint only in transition (ball beyond ~10 m or the defender beaten up the floor); in the half court the
  // normal seek/stance keeps control so set actions (hand-offs, screens) still read correctly.
  const transition = Math.abs(rimZ - ball.z) > 10 || (p.z - ball.z) * dir < -.4;
  if (!transition) return { dest: d, sprint: false };
  // the on-ball defender sprints only while recovering (more than ~2.5 m off the ball); inside that the normal
  // seek + slide keeps him in front, so a real cut can still win the shoulder.
  const away = Math.hypot(p.x - ball.x, p.z - ball.z) > 2.5;
  return { dest: d, sprint: (!onBall && behind > 1.5) || (far && beat && !onBall) || (onBall && away && behind > 1.2) };
}

// Assign help slots before any player moves. Live teammate coordinates
// are avoidance obstacles, not the destination to guard: chasing spots
// already occupied by moving teammates caused two helpers to trade sides.
export function spaceDefense(entries, players, far, dt){
  const prioritized=entries.slice().sort((a,b)=>a.priority-b.priority||a.i-b.i);
  const reserved=[];
  for(const e of prioritized){
    const p=players[e.i],dest=e.aim;
    if(e.priority===0||e.transition){
      p.slotOffset=null;reserved.push({...dest,core:true});continue;
    }
    let x=clip(dest.x,-6.84,6.84),z=clip(dest.z,-5.79,far+5.79);
    const seed=p.slotOffset;
    for(let k=0;k<5;k++)for(const q of reserved){
      const min=q.core&&e.priority===1?1.21:1.87;
      const dx=x-q.x,dz=z-q.z,d=Math.hypot(dx,dz);
      if(d>=min)continue;
      const sign=Math.sign(seed?.x||p.x-dest.x)||((e.i%2)?1:-1);
      // Near a shared target, commit to a side before it can flicker.
      const bias=sign*.25*(1-clip(d/.72,0,1))**2;
      const nx=dx+bias,nz=dz,span=Math.hypot(nx,nz)||1;
      x=clip(q.x+nx/span*min,-6.84,6.84);z=clip(q.z+nz/span*min,-5.79,far+5.79);
    }
    reserved.push({x,z,core:false});
    const blend=1-Math.exp(-11*dt);
    const sx=lerp(seed?.x??0,x-dest.x,blend),sz=lerp(seed?.z??0,z-dest.z,blend);
    p.slotOffset={x:sx,z:sz};
    e.aim={...dest,x:clip(dest.x+sx,-6.84,6.84),z:clip(dest.z+sz,-5.79,far+5.79)};
  }
}

// Off-ball, split vision between the ball and matchup. Keep the
// matchup's bearing when the ball is behind that shoulder.
export function guardLook(p, mark, ball){
  const a=Math.atan2(mark.x-p.x,mark.z-p.z),b=Math.atan2(ball.x-p.x,ball.z-p.z);
  const delta=Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const turn=clip(delta,-.84,.84)*.51*clip((Math.PI-Math.abs(delta))/.65,0,1);
  return {x:p.x+Math.sin(a+turn)*Math.max(.50,Math.hypot(mark.x-p.x,mark.z-p.z)),
          z:p.z+Math.cos(a+turn)*Math.max(.50,Math.hypot(mark.x-p.x,mark.z-p.z))};
}
