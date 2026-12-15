// Round 18: shot clip timing and the hand-to-sim release hand-off.
// shotScrub: clip time for a shot/layup/dunk action. Before release the clip runs from ev.start to the release frame
// ev.rel over the expected release time and holds there. After release it continues FORWARD from the pose that was
// on screen (never jumps back; the old formula rewound by the charge time), catching up to ev.rel at 3x if the
// release was early, then plays in real time. hold = the ball is still in the hands (the clip has not reached ev.rel).
export function shotScrub(st, act, ev, dt) {
  const rt = act.releaseTime > 0 ? act.releaseTime : .5;
  if (!act.released) { const s = ev.start + Math.max(0, Math.min(1, act.age / rt)) * (ev.rel - ev.start); st.s = s; st.act = null; st.hold = true; return s; }
  if (st.act !== act) { st.act = act; st.s0 = st.s ?? ev.rel; }
  const s0 = Math.min(st.s0, ev.rel), tReach = (ev.rel - s0) / 3;
  const s = act.age < tReach ? s0 + act.age * 3 : ev.rel + (act.age - tReach);
  st.s = s; st.hold = s < ev.rel - 1e-6; return s;
}
// Where the ball is drawn in the shooter's hands (hooper-rig writes it every frame); rules launch the shot from it
// so the ball leaves exactly from the hand, not from the simulation's simplified hand point.
export const RELEASE = { pos: null, i: -1, time: -1 };
export function releaseStart(g, i, simStart) {
  const r = RELEASE; if (!r.pos || r.i !== i || Math.abs(r.time - g.time) > .12) return simStart;
  const d = Math.hypot(r.pos.x - simStart.x, r.pos.y - simStart.y, r.pos.z - simStart.z);
  return d < .8 ? { x: r.pos.x, y: r.pos.y, z: r.pos.z } : simStart;
}
