// Round 18: anatomical arm limits for the Mixamo hooper rig (and a per-bone angular-rate filter).
// The arm layers (gait swing, guard / hand-up poses, ball-hand IK) used to aim the upper arm and the forearm with
// minimal rotations, so the elbow bent in whatever plane the humerus happened to be twisted to: forearms bent
// backward or sideways and flipped when the pole changed. Here the elbow is a hinge (Mixamo: ForeArm local +Z on
// the left arm, -Z on the right = flexion), the humerus is twisted so that hinge plane contains the forearm, and
// every twist is clamped to a human range measured on the shipped clips (idle/walk ±40°, plus margin).
import * as T from './vendor/three.module.min.js';
const D = Math.PI / 180;
export const ARM_LIM = { tA: [-75 * D, 75 * D], tF: [-80 * D, 80 * D], tH: [-45 * D, 45 * D], hSwing: 70 * D, flex: [0, 150 * D], back: -.9 };
const _a = new T.Vector3(), _b = new T.Vector3(), _c = new T.Vector3(), _n = new T.Vector3(), _p = new T.Vector3(), _u = new T.Vector3(), _f = new T.Vector3();
const _q = new T.Quaternion(), _q2 = new T.Quaternion(), _tw = new T.Quaternion(), _d = new T.Quaternion();
export function armInit(S, l0) { // S = { sg: +1 left / -1 right, sh: Arm, el: ForeArm, hd: Hand }; l0(bone) = bind local quaternion
  const mid = S.hd.children.find(o => /Middle1$/.test(o.name));
  S.lim = { lA: l0(S.sh).clone(), lF: l0(S.el).clone(), lH: l0(S.hd).clone(), hL: new T.Vector3(0, 0, S.sg).applyQuaternion(l0(S.el)),
    axA: S.el.position.clone().normalize(), axF: S.hd.position.clone().normalize(), axH: (mid ? mid.position.clone() : new T.Vector3(0, 1, 0)).normalize() };
  return S.lim;
}
// twist angle of d (relative to bind) about ax, and the twist quaternion in tw
function twist(d, ax, tw) {
  const p = d.x * ax.x + d.y * ax.y + d.z * ax.z; tw.set(ax.x * p, ax.y * p, ax.z * p, d.w);
  const l = tw.length(); if (l < 1e-9) { tw.identity(); return 0; } tw.x /= l; tw.y /= l; tw.z /= l; tw.w /= l;
  let a = 2 * Math.atan2(tw.x * ax.x + tw.y * ax.y + tw.z * ax.z, tw.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a;
}
export function twistOf(bone, l0, ax) { _d.copy(l0).invert().multiply(bone.quaternion); return twist(_d, ax, _tw); }
function clampTwist(bone, l0, ax, lo, hi) {
  _d.copy(l0).invert().multiply(bone.quaternion); const a = twist(_d, ax, _tw), c = Math.max(lo, Math.min(hi, a)); if (c === a) return 0;
  _q.copy(_d).multiply(_tw.invert()); // swing
  bone.quaternion.copy(l0).multiply(_q).multiply(_q2.setFromAxisAngle(ax, c)); bone.updateMatrixWorld(true); return 1;
}
function rotWorld(bone, axis, ang) { // rotate bone by ang about a world axis through its origin
  if (Math.abs(ang) < 1e-6) return; bone.parent.getWorldQuaternion(_q2); _q.setFromAxisAngle(axis, ang);
  bone.quaternion.premultiply(_q2.clone().invert().multiply(_q).multiply(_q2)); bone.updateMatrixWorld(true);
}
function aimDirW(bone, child, dir) {
  bone.getWorldPosition(_a); child.getWorldPosition(_b); _c.subVectors(_b, _a).normalize();
  _q.setFromUnitVectors(_c, dir); bone.parent.getWorldQuaternion(_q2);
  bone.quaternion.premultiply(_q2).premultiply(_q).premultiply(_q2.invert()); bone.updateMatrixWorld(true);
}
function frame(S) { // U = upper-arm dir, n = hinge axis (world), p = flexion direction (n x U)
  S.sh.getWorldPosition(_a); S.el.getWorldPosition(_b); _u.subVectors(_b, _a).normalize();
  _n.copy(S.lim.hL).applyQuaternion(S.sh.getWorldQuaternion(_q2)); _n.addScaledVector(_u, -_n.dot(_u)).normalize(); _p.crossVectors(_n, _u);
}
// Twist the humerus (about its own axis) so the elbow hinge plane contains forearm direction F (world, unit).
export function alignHinge(S, F, w = 1) {
  if (!S.lim) return; frame(S);
  _f.copy(F).addScaledVector(_u, -F.dot(_u)); const fl = _f.length(); if (fl < .08) return; _f.multiplyScalar(1 / fl);
  const sm = Math.min(1, (fl - .08) / .27); w *= sm * sm * (3 - 2 * sm); // near-straight arm: the bend plane is undefined, keep the twist
  const phi = Math.atan2(_c.crossVectors(_p, _f).dot(_u), _p.dot(_f));
  rotWorld(S.sh, _u.clone(), phi * w);
  clampTwist(S.sh, S.lim.lA, S.lim.axA, ARM_LIM.tA[0], ARM_LIM.tA[1]);
}
// Final limits: humeral twist, shoulder extension, elbow hinge (no hyperextension, no sideways bend), forearm and
// wrist twist, wrist swing. chestF = the torso's forward (world, unit). Returns the number of corrections.
export function limitArm(S, chestF) {
  if (!S.lim) return 0; const L = S.lim; let k = 0;
  if (chestF) { frame(S); const c = _u.dot(chestF); if (c < ARM_LIM.back) { const ax = _c.crossVectors(_u, chestF); if (ax.lengthSq() > 1e-8) { ax.normalize(); rotWorld(S.sh, ax.clone(), Math.acos(c) - Math.acos(ARM_LIM.back)); k++; } } }
  k += clampTwist(S.sh, L.lA, L.axA, ARM_LIM.tA[0], ARM_LIM.tA[1]); // after the shoulder swing (it can add twist)
  frame(S); S.el.getWorldPosition(_a); S.hd.getWorldPosition(_b); _f.subVectors(_b, _a).normalize();
  const off = _f.dot(_n), th = Math.atan2(_f.dot(_p), _f.dot(_u)), tc = Math.max(ARM_LIM.flex[0], Math.min(ARM_LIM.flex[1], th));
  if (Math.abs(off) > .035 || tc !== th) { _c.copy(_u).multiplyScalar(Math.cos(tc)).addScaledVector(_p, Math.sin(tc)).normalize(); aimDirW(S.el, S.hd, _c.clone()); k++; }
  k += clampTwist(S.el, L.lF, L.axF, ARM_LIM.tF[0], ARM_LIM.tF[1]);
  k += clampTwist(S.hd, L.lH, L.axH, ARM_LIM.tH[0], ARM_LIM.tH[1]);
  _d.copy(L.lH).invert().multiply(S.hd.quaternion); twist(_d, L.axH, _tw); _q.copy(_d).multiply(_tw.clone().invert());
  const sa = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
  if (sa > ARM_LIM.hSwing) { _q2.identity().slerp(_q, ARM_LIM.hSwing / sa); S.hd.quaternion.copy(L.lH).multiply(_q2).multiply(_tw); S.hd.updateMatrixWorld(true); k++; }
  return k;
}
// Measurements (tests / QA): elbow flexion and off-plane bend (rad), humerus / forearm / wrist twist (rad).
export function armState(S, chestF) {
  frame(S); const L = S.lim; S.el.getWorldPosition(_a); S.hd.getWorldPosition(_b); _f.subVectors(_b, _a).normalize();
  return { flex: Math.atan2(_f.dot(_p), _f.dot(_u)), off: Math.asin(Math.max(-1, Math.min(1, _f.dot(_n)))), tA: twistOf(S.sh, L.lA, L.axA), tF: twistOf(S.el, L.lF, L.axF), tH: twistOf(S.hd, L.lH, L.axH), back: chestF ? _u.dot(chestF) : 0 };
}
// Per-bone angular-rate limit on local rotations: no bone may turn faster than maxRate (rad/s) from its last
// rendered pose, so a clip switch, a pole flip or a layer turning on can never pop in one frame.
export function rateLimit(bones, prev, dt, maxRate, store = true) {
  const m = maxRate * Math.max(dt, 1 / 240); let k = 0;
  for (let i = 0; i < bones.length; i++) {
    const q = bones[i].quaternion, p = prev[i];
    if (!p) { prev[i] = q.clone(); continue; }
    const a = 2 * Math.acos(Math.min(1, Math.abs(q.dot(p))));
    if (a > m) { q.slerp(_q.copy(p), 1 - m / a); k++; }
    if (store) p.copy(q);
  }
  return k;
}
export function storePose(bones, prev) { for (let i = 0; i < bones.length; i++) (prev[i] ??= bones[i].quaternion.clone()).copy(bones[i].quaternion); }
