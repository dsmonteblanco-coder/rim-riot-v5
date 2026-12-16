import * as T from './vendor/three.module.min.js';
// Round 19: the Rohr takes face -Z (the Mixamo clips face +Z), so dribblers, shooters and passers played backwards.
// Each clip is turned about the vertical so the body faces +Z at its key frame (release / apex / mean). Measured offline
// from the hip line (rim-riot-notes/round19/face2.mjs), radians.
export const RK_YAW = {"rk_drib_r": -3.107, "rk_drib_l": 3.096, "rk_xo_rl": -2.995, "rk_xo_lr": 2.984, "rk_xo2_lr": -2.941, "rk_xo2_rl": 2.93, "rk_btb_lr": -2.883, "rk_btb_rl": 2.873, "rk_btl_lr": -2.785, "rk_btl_rl": 2.774, "rk_def": 0.314, "rk_block": 1.183, "rk_block_l": -1.193, "rk_block2": -2.182, "rk_pass": 2.494, "rk_pass_l": -2.505, "rk_btbpass": -2.789, "rk_lay": 1.741, "rk_lay_l": -1.752, "rk_dunk": 1.917, "rk_dunk_l": -1.928, "rk_jump": -3.1, "rk_jump_l": 3.089, "rk_three": 3.062, "rk_three_l": -3.073, "rk_ft": 3.037, "rk_ft_l": -3.048};
const _fq = new T.Quaternion(), _fp = new T.Quaternion(), _fpi = new T.Quaternion(), _fv = new T.Vector3();
export function faceForward(root, clip, yaw) {
  if (!yaw) return;
  const hips = root.getObjectByName('mixamorigHips'); if (!hips) return;
  root.updateMatrixWorld(true); hips.parent.getWorldQuaternion(_fp); _fpi.copy(_fp).invert();
  const R = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -yaw), C = _fpi.clone().multiply(R).multiply(_fp);
  for (const t of clip.tracks) {
    if (t.name === 'mixamorigHips.quaternion') for (let i = 0; i < t.values.length; i += 4) { _fq.fromArray(t.values, i).premultiply(C).toArray(t.values, i); }
    else if (t.name === 'mixamorigHips.position') for (let i = 0; i < t.values.length; i += 3) { _fv.fromArray(t.values, i).applyQuaternion(C).toArray(t.values, i); }
  }
  clip.userData = { ...(clip.userData || {}), yawFix: yaw };
}
