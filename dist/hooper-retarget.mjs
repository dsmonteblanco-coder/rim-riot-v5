// Round 4: v2's load-time mocap retarget, copied from Rim Riot v2 builds/game-v4f.js
// (applyMx2 lines 3485-3585, armClampClip 3586-3636, applyBb 3638-3794). THREE -> T.
import * as T from './vendor/three.module.min.js';
// dribble is a world-space mirror. Hips: XZ stripped (in place), height mapped by leg-length ratio.
// Round 7: MX2 was never initialised, so applyMx2 threw and the Mixamo dribble never loaded.
export const MX2 = { on: false, loco: false, drib: null, info: null };
export const BB = { on: false, drib: null, xo: null, shot: null, info: null };
function applyMx2(rig, mx, clips) {
  // T imported
  rig.updateMatrixWorld(true); mx.scene.updateMatrixWorld(true);
  const A = {}, S = {};
  rig.traverse(o => { if (/^mixamorig/.test(o.name)) A[o.name] = o; });
  mx.scene.traverse(o => { if (/^mixamorig/.test(o.name)) S[o.name] = o; });
  const names = Object.keys(A).filter(n => S[n]);
  if (names.length < 20 || !A.mixamorigHips || !S.mixamorigHips) throw new Error('mx2 rig mismatch ' + names.length);
  const wq = o => o.getWorldQuaternion(new T.Quaternion()), wp = o => o.getWorldPosition(new T.Vector3());
  const WA = {}, WT = {};
  for (const n of names) { WA[n] = wq(A[n]); WT[n] = wq(S[n]); }
  const WAroot = wq(A.mixamorigHips.parent);
  const legLen = M => ['mixamorigLeftLeg', 'mixamorigLeftFoot'].reduce((a, k) => a + (M[k] ? M[k].position.length() * M[k].parent.getWorldScale(new T.Vector3()).y : 0), 0);
  const kL = legLen(A) / Math.max(0.1, legLen(S));
  const hA = wp(A.mixamorigHips), hT = wp(S.mixamorigHips);
  const partner = n => n.indexOf('Left') !== -1 ? n.replace('Left', 'Right') : (n.indexOf('Right') !== -1 ? n.replace('Right', 'Left') : n);
  const mixer = new T.AnimationMixer(mx.scene);
  const mirQ = q => new T.Quaternion(q.x, -q.y, -q.z, q.w);
  const bake = (clip, name, mirror, keep) => {
    const act = mixer.clipAction(clip); act.reset(); act.setEffectiveWeight(1); act.play();
    const n0 = clip.tracks.find(t => /Hips\.quaternion$/.test(t.name));
    const times = n0 ? Array.from(n0.times) : [0];
    const outQ = {}, outP = [];
    for (const n of names) outQ[n] = [];
    const G = {}, Gm = {};
    let handY = [];
    for (const t of times) {
      mixer.setTime(t); mx.scene.updateMatrixWorld(true);
      for (const n of names) G[n] = wq(S[n]).multiply(WT[n].clone().invert()); // body-part delta from bind
      for (const n of names) {
        const src = mirror ? partner(n) : n;
        const d = mirror ? mirQ(G[src] || G[n]) : G[n];
        Gm[n] = d.clone().multiply(WA[n]); // target world orientation
      }
      for (const n of names) {
        const par = A[n].parent, pn = par && par.name;
        const PW = (pn && Gm[pn]) ? Gm[pn] : WAroot;
        const L = PW.clone().invert().multiply(Gm[n]);
        outQ[n].push(L.x, L.y, L.z, L.w);
      }
      const hp = wp(S.mixamorigHips);
      const y = hA.y + (hp.y - hT.y) * kL;
      const v = A.mixamorigHips.parent.worldToLocal(new T.Vector3(hA.x, y, hA.z));
      outP.push(v.x, v.y, v.z);
      const rh = S[mirror ? 'mixamorigLeftHand' : 'mixamorigRightHand'];
      if (rh) handY.push(wp(rh).y);
    }
    act.stop(); mixer.uncacheAction(clip);
    const tr = [];
    for (const n of names) if (!keep || keep(n)) tr.push(new T.QuaternionKeyframeTrack(n + '.quaternion', times, outQ[n]));
    if (!keep || keep('mixamorigHips')) tr.push(new T.VectorKeyframeTrack('mixamorigHips.position', times, outP));
    const c = new T.AnimationClip(name, times[times.length - 1], tr);
    c._handY = handY; c._times = times;
    return c;
  };
  const src = {}; for (const c of mx.animations) src[c.name] = c;
  if (!src.mx_run || !src.mx_sprint || !src.mx_dribble) throw new Error('mx2 clips missing');
  const UP = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
  const newRun = bake(src.mx_run, 'run'), newSprint = bake(src.mx_sprint, 'sprint');
  const dR = bake(src.mx_dribble, 'dribble_upper', false, n => UP.test(n));
  const dL = bake(src.mx_dribble, 'dribble_l_upper', true, n => UP.test(n));
  // Stationary dribble = mocap upper body over the idle's first-frame legs (the Mixamo dribble squats at ~90° knee;
  // David wants the handler upright — v3q). Held legs = no loop pop; posePlayer adds the slight athletic bend.
  const legHold = (name, upper) => {
    const tr = upper.tracks.slice();
    if (clips.idle) for (const t of clips.idle.tracks) {
      if (UP.test(t.name.split('.')[0])) continue;
      if (!/\.(quaternion|position)$/.test(t.name)) continue;
      const k = t.getValueSize(), v0 = Array.from(t.values.slice(0, k));
      const Ctor = /quaternion$/.test(t.name) ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
      tr.push(new Ctor(t.name, [0, upper.duration], v0.concat(v0)));
    }
    return new T.AnimationClip(name, upper.duration, tr);
  };
  // Hand-lowest frames → bounce sync (first contact + period) for the ball/hand phase lock.
  const hy = dR._handY, ts = dR._times, mins = [];
  for (let i = 1; i < hy.length - 1; i++) if (hy[i] <= hy[i - 1] && hy[i] < hy[i + 1]) mins.push(ts[i]);
  const per = mins.length >= 2 ? (mins[mins.length - 1] - mins[0]) / (mins.length - 1) : 0.7;
  MX2.drib = { t0: mins.length ? mins[0] : 11 / 30, per };
  clips.run_old = clips.run; clips.sprint_old = clips.sprint; clips.dribble_old = clips.dribble; clips.dribble_l_old = clips.dribble_l;
  // Mixamo 'Running Forward Quickly' / 'Standard Sprint' run at ~60° knee, hips ~73% of standing (hip/H .39-.45 in game
  // vs .56) = the crouch David rejected. Default keeps the v3r run legs; ?mxrun=1 swaps them in for A/B.
  MX2.loco = typeof location !== 'undefined' && /[?&]mxrun=1/.test(location.search);
  if (MX2.loco) { clips.run = newRun; clips.sprint = newSprint; }
  clips.dribble_upper = dR; clips.dribble_l_upper = dL;
  clips.dribble = legHold('dribble', dR); clips.dribble_l = legHold('dribble_l', dL);
  const LOWER_RE = /(Hips|UpLeg|Leg|Foot|Toe)(\.|$)/;
  if (MX2.loco) for (const n of ['run', 'sprint']) clips[n + '_lower'] = new T.AnimationClip(n + '_lower', clips[n].duration, clips[n].tracks.filter(t => LOWER_RE.test(t.name)));
  MX2.on = true; MX2.info = { kL: +kL.toFixed(3), bones: names.length, drib: MX2.drib, run: +newRun.duration.toFixed(3), sprint: +newSprint.duration.toFixed(3), loco: MX2.loco };
  if (typeof window !== 'undefined') window.__mx2 = MX2.info;
}
// v3t: Anderson Rohr 'Mocap Pack 09: Basketball' (Rokoko skeleton, bones renamed to mixamorig* in Blender, trimmed to
// a 2-bounce right-hand loop + one R→L crossover). Retarget is world-space like applyMx2 but rest-corrected: the Rokoko
// bind is a T-pose and ours an A-pose, so each bone's delta is applied after a swing C that maps our rest bone direction
// onto the source's (plus a yaw R0 aligning the two hips). Upper body only — legs stay on our upright clips (v3q/v3r).
// v3v: anatomical arm clamp on baked local tracks (root cause of the warped arms: the source hands carry 60–130° of roll
// and 80–100° of wrist bend vs our bind, and our rig has no twist bones → candy-wrapper at the wrist / folded hands).
// Per frame: hand roll moves into the forearm (pronation lives there), forearm roll ≤ ±75°, hand roll ≤ ±20°,
// wrist bend ≤ 50°, elbow flex 0–150° (no hyperextension). Hand world direction is kept where the limits allow.
const ARMLIM = { foreTw: 75, handTw: 20, wrist: 50, elbow: 150 };
function armClampClip(clip, A) {
  const D = Math.PI / 180, st = { n: 0, hT: 0, wr: 0, fT: 0 };
  const tr = {}; for (const t of clip.tracks) tr[t.name] = t;
  const axisOf = b => { const c = b.children.find(o => /^mixamorig/.test(o.name)); return c && c.position.lengthSq() > 1e-10 ? c.position.clone().normalize() : new T.Vector3(0, 1, 0); };
  const split = (q, ax) => { // q = swing·twist about ax
    const p = new T.Vector3(q.x, q.y, q.z), d = ax.dot(p);
    const tw = new T.Quaternion(ax.x * d, ax.y * d, ax.z * d, q.w); if (tw.lengthSq() < 1e-12) tw.identity(); else tw.normalize();
    const sw = q.clone().multiply(tw.clone().invert());
    let a = 2 * Math.atan2(Math.sqrt(tw.x * tw.x + tw.y * tw.y + tw.z * tw.z), tw.w); if (a > Math.PI) a -= 2 * Math.PI;
    if (tw.x * ax.x + tw.y * ax.y + tw.z * ax.z < 0) a = -a;
    return { sw, a };
  };
  const angOf = q => 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  for (const S of ['Left', 'Right']) {
    const nF = 'mixamorig' + S + 'ForeArm', nH = 'mixamorig' + S + 'Hand';
    const tF = tr[nF + '.quaternion'], tH = tr[nH + '.quaternion'];
    if (!tF || !tH || !A[nF] || !A[nH] || tF.times.length !== tH.times.length) continue;
    const bF = A[nF].quaternion.clone(), bH = A[nH].quaternion.clone(), bFi = bF.clone().invert(), bHi = bH.clone().invert();
    const axF = axisOf(A[nF]), axH = axisOf(A[nH]);
    const axHinF = axH.clone().applyQuaternion(bH), sgn = Math.sign(axHinF.dot(axF)) || 1;
    const vF = tF.values, vH = tH.values, qF = new T.Quaternion(), qH = new T.Quaternion();
    for (let i = 0; i < vF.length; i += 4) {
      qF.fromArray(vF, i); qH.fromArray(vH, i);
      // 1) hand roll → forearm roll (about the forearm axis), forearm roll clamped
      const h0 = split(bHi.clone().multiply(qH), axH);
      const f0 = split(bFi.clone().multiply(qF), axF);
      const soft = (x, L) => L * Math.tanh(x / L); // soft limits (no velocity kink at the limit)
      const want = f0.a + sgn * h0.a, fa = soft(want, ARMLIM.foreTw * D);
      const R = new T.Quaternion().setFromAxisAngle(axF, fa - f0.a);
      // elbow flex ≤ 150°: scale the forearm swing
      let fsw = f0.sw.clone(); const fsa = angOf(fsw);
      if (fsa > ARMLIM.elbow * D) fsw = new T.Quaternion().slerp(fsw, (ARMLIM.elbow * D) / fsa);
      const qF2 = bF.clone().multiply(fsw).multiply(new T.Quaternion().setFromAxisAngle(axF, fa));
      // keep the hand's world orientation: qF·qH = qF2·qH2
      const qH2 = qF2.clone().invert().multiply(qF).multiply(qH);
      const h1 = split(bHi.clone().multiply(qH2), axH);
      const ha = soft(h1.a, ARMLIM.handTw * D);
      let hsw = h1.sw; const hsa = angOf(hsw);
      if (hsa > 1e-4) { hsw = new T.Quaternion().slerp(hsw, soft(hsa, ARMLIM.wrist * D) / hsa); if (hsa > ARMLIM.wrist * D) st.wr++; }
      if (Math.abs(h0.a) > ARMLIM.handTw * D) st.hT++; if (Math.abs(want) > ARMLIM.foreTw * D) st.fT++;
      const qH3 = bH.clone().multiply(hsw).multiply(new T.Quaternion().setFromAxisAngle(axH, ha));
      if (qF2.dot(qF) < 0) qF2.set(-qF2.x, -qF2.y, -qF2.z, -qF2.w); if (qH3.dot(qH) < 0) qH3.set(-qH3.x, -qH3.y, -qH3.z, -qH3.w);
      qF2.toArray(vF, i); qH3.toArray(vH, i); st.n++;
      void R;
    }
    // re-hemisphere for smooth slerp
    for (const v of [vF, vH]) for (let i = 4; i < v.length; i += 4) if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0) for (let k = 0; k < 4; k++) v[i + k] = -v[i + k];
  }
  return st;
}
// Round 15: the rest-corrected world-space bake is shared (Rohr bb clips and Quaternius UAL clips).
function baker(rig, bb) {
  rig.updateMatrixWorld(true); bb.scene.updateMatrixWorld(true);
  const A = {}, S = {};
  rig.traverse(o => { if (/^mixamorig/.test(o.name)) A[o.name] = o; });
  bb.scene.traverse(o => { if (/^mixamorig/.test(o.name)) S[o.name] = o; });
  const names = Object.keys(A).filter(n => S[n]);
  if (names.length < 20 || !A.mixamorigHips || !S.mixamorigHips) throw new Error('bb rig mismatch ' + names.length);
  const wq = o => o.getWorldQuaternion(new T.Quaternion()), wp = o => o.getWorldPosition(new T.Vector3());
  const WA = {}, WS = {};
  for (const n of names) { WA[n] = wq(A[n]); WS[n] = wq(S[n]); }
  const WAroot = wq(A.mixamorigHips.parent);
  const hv = M => { const v = wp(M.mixamorigLeftUpLeg).sub(wp(M.mixamorigRightUpLeg)); v.y = 0; return v.normalize(); };
  const R0 = new T.Quaternion().setFromUnitVectors(hv(S), hv(A)), R0i = R0.clone().invert();
  const C = {};
  // v3u: prefer the centre-line child (Hips→Spine, Spine2→Neck). The first child was a shoulder/upleg, so the rest swing
  // C for the trunk came from a sideways bone = a bogus chest rotation (the hunch).
  const childOf = n => { const cs = A[n].children.filter(o => S[o.name] && names.indexOf(o.name) !== -1); const c = cs.find(o => !/Left|Right/.test(o.name)) || cs[0]; return c ? c.name : null; };
  for (const n of names) { // parents first (traverse order)
    const c = childOf(n);
    if (c) {
      const dA = wp(A[c]).sub(wp(A[n])), dS = wp(S[c]).sub(wp(S[n])).applyQuaternion(R0);
      C[n] = (dA.lengthSq() > 1e-10 && dS.lengthSq() > 1e-10) ? new T.Quaternion().setFromUnitVectors(dA.normalize(), dS.normalize()) : new T.Quaternion();
    } else { const pn = A[n].parent && A[n].parent.name; C[n] = (pn && C[pn]) ? C[pn].clone() : new T.Quaternion(); }
  }
  const partner = n => n.indexOf('Left') !== -1 ? n.replace('Left', 'Right') : (n.indexOf('Right') !== -1 ? n.replace('Right', 'Left') : n);
  const mirQ = q => new T.Quaternion(q.x, -q.y, -q.z, q.w);
  const UP = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
  const mixer = new T.AnimationMixer(bb.scene);
  // v3u posture: a constant back-rotation of the trunk (motion kept), spread up the spine (rig X = lateral axis);
  // descendants ride along so the arms stay chest-relative.
  const SPF = { mixamorigSpine: 0.5, mixamorigSpine1: 0.8 };
  const isUnder = (n, anc) => { for (let o = A[n]; o; o = o.parent) if (o.name === anc) return true; return false; };
  const kL = (() => { const L = M => ['mixamorigLeftLeg', 'mixamorigLeftFoot'].reduce((a, k) => a + (M[k] ? M[k].position.length() * M[k].parent.getWorldScale(new T.Vector3()).y : 0), 0); return L(A) / Math.max(0.1, L(S)); })();
  const hA = wp(A.mixamorigHips); let stand = null;
  const bake = (clip, name, mirror, loopFix, chestT, headT, full, yawAt) => {
    const act = mixer.clipAction(clip); act.reset(); act.setEffectiveWeight(1); act.play();
    const n0 = clip.tracks.find(t => /Hips\.quaternion$/.test(t.name));
    const times = n0 ? Array.from(n0.times) : [0];
    const keep = full ? names.slice() : names.filter(n => UP.test(n));
    const outQ = {}; for (const n of keep) outQ[n] = [];
    const G = {}, frames = [], hipY = [], footY = [];
    for (const t of times) {
      mixer.setTime(t); bb.scene.updateMatrixWorld(true);
      for (const n of names) G[n] = R0.clone().multiply(wq(S[n])).multiply(WS[n].clone().invert()).multiply(R0i);
      const Gm = {};
      for (const n of names) {
        const d = mirror ? mirQ(G[partner(n)] || G[n]) : G[n];
        const c = mirror ? mirQ(C[partner(n)] || C[n]) : C[n];
        Gm[n] = d.clone().multiply(c).multiply(WA[n]);
      }
      frames.push(Gm); hipY.push(wp(S.mixamorigHips).y);
      footY.push(Math.min(...['mixamorigLeftFoot', 'mixamorigRightFoot', 'mixamorigLeftToeBase', 'mixamorigRightToeBase'].filter(k => S[k]).map(k => wp(S[k]).y)));
    }
    if (full && false) { // v3v: off — the takes are now baked onto the dribble armature in Blender (v3u's 180° hips offset is gone)
      // v3u: these takes carry a constant hips offset vs the bind (~180° about Z) → cancel the hips delta at the
      // first (standing) frame, then the heading at release below. Every bone gets the same world pre-rotation.
      const Q0 = frames[0].mixamorigHips.clone().multiply(WA.mixamorigHips.clone().invert()).invert();
      for (const Gm of frames) for (const n of names) Gm[n].premultiply(Q0);
    }
    if (full && yawAt != null) { // remove the actor's heading every frame (curved layup approach; the game owns facing)
      const Y = new T.Vector3(0, 1, 0), WAhi = WA.mixamorigHips.clone().invert();
      let prev = null; const yaws = [];
      for (const Gm of frames) {
        const fv = new T.Vector3(0, 0, 1).applyQuaternion(WAhi).applyQuaternion(Gm.mixamorigHips);
        let yaw = Math.atan2(fv.x, fv.z);
        if (prev != null) { while (yaw - prev > Math.PI) yaw -= 2 * Math.PI; while (yaw - prev < -Math.PI) yaw += 2 * Math.PI; }
        prev = yaw; yaws.push(yaw);
      }
      // Round 16: yawAt 'mean' removes only the take's average heading, so the natural pelvis swivel of a
      // locomotion cycle survives (per-frame removal froze the hips).
      const mean = yaws.reduce((a, b) => a + b, 0) / Math.max(1, yaws.length);
      frames.forEach((Gm, k) => { const Ry = new T.Quaternion().setFromAxisAngle(Y, -(yawAt === 'mean' ? mean : yaws[k])); for (const n of names) Gm[n].premultiply(Ry); });
    }
    // chestT = back-rotation of the upper trunk (rad), calibrated in game: hips→neck pitch drops ~0.55° per degree.
    const cP = chestT ? -chestT : 0, hP = 0;
    const X = new T.Vector3(1, 0, 0);
    const fr = {}; for (const n of names) {
      let f = SPF[n] != null ? SPF[n] : (isUnder(n, 'mixamorigSpine2') ? 1 : 0);
      let h = n === 'mixamorigHead' ? 1 : (n === 'mixamorigNeck' ? 0.5 : 0);
      fr[n] = (f || h) ? new T.Quaternion().setFromAxisAngle(X, -(cP * f + hP * h)) : null;
    }
    for (const Gm of frames) {
      if (cP || hP) for (const n of names) if (fr[n]) Gm[n].premultiply(fr[n]);
      for (const n of keep) {
        const pn = A[n].parent && A[n].parent.name;
        const L = ((pn && Gm[pn]) ? Gm[pn] : WAroot).clone().invert().multiply(Gm[n]);
        outQ[n].push(L.x, L.y, L.z, L.w);
      }
    }
    (BB.post || (BB.post = {}))[name] = { chestFixDeg: +(cP * 57.3).toFixed(1) };
    act.stop(); mixer.uncacheAction(clip);
    let posTr = null;
    if (full) { // v3v: hips height = source hips-above-lowest-foot, scaled by the standing hip ratio. Grounded frames keep the
      // feet on the floor (the gather crouch comes from the take); airborne frames add only leg tuck — the game owns the arc.
      if (stand == null) { stand = Math.max(0.3, hipY[0] - footY[0]); BB.stand ??= stand; }
      const kH = hA.y / stand, pv = [];
      for (let i = 0; i < times.length; i++) {
        const dy = Math.min(0.02, (hipY[i] - footY[i]) - stand) * kH;
        const v = A.mixamorigHips.parent.worldToLocal(new T.Vector3(hA.x, hA.y + dy, hA.z)); pv.push(v.x, v.y, v.z);
      }
      posTr = new T.VectorKeyframeTrack('mixamorigHips.position', times, pv);
    }
    const tr = [], q0 = new T.Quaternion(), q1 = new T.Quaternion(), e = new T.Quaternion(), I = new T.Quaternion(), q = new T.Quaternion();
    const Tn = times[times.length - 1] || 1;
    for (const n of keep) {
      const v = outQ[n];
      for (let i = 4; i < v.length; i += 4) if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0) for (let k = 0; k < 4; k++) v[i + k] = -v[i + k];
      if (loopFix) { // spread the loop-seam error over the clip: q'(t) = q(t)·slerp(I, q(T)⁻¹q(0), t/T)
        q0.fromArray(v, 0); q1.fromArray(v, v.length - 4); e.copy(q1).invert().multiply(q0);
        for (let i = 0; i < times.length; i++) { q.fromArray(v, i * 4).multiply(I.identity().slerp(e, times[i] / Tn)); q.toArray(v, i * 4); }
      }
      tr.push(new T.QuaternionKeyframeTrack(n + '.quaternion', times, v));
    }
    if (posTr) tr.push(posTr);
    return new T.AnimationClip(name, Tn, tr);
  };
  bake.A = A; bake.names = names;
  return bake;
}
function applyBb(rig, bb, clips) {
  const bake = baker(rig, bb), A = bake.A, names = bake.names, UP = /(Spine|Neck|Head|Shoulder|Arm|Hand)/;
  const src = {}; for (const c of bb.animations) src[c.name] = c;
  if (!src.bb_drib || !src.bb_xo) throw new Error('bb clips missing');
  const CH = 40 / 57.3, HD = 0, CHX = 35 / 57.3; // v3u: Rohr upper body leans ~30° at the chest on our rig → back to ~12° (athletic), head rides up with it
  const dR = bake(src.bb_drib, 'dribble_upper', false, true, CH, HD), dL = bake(src.bb_drib, 'dribble_l_upper', true, true, CH, HD);
  const legHold = (name, upper) => {
    const tr = upper.tracks.slice();
    if (clips.idle) for (const t of clips.idle.tracks) {
      if (UP.test(t.name.split('.')[0]) || !/\.(quaternion|position)$/.test(t.name)) continue;
      const k = t.getValueSize(), v0 = Array.from(t.values.slice(0, k));
      const Ctor = /quaternion$/.test(t.name) ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
      tr.push(new Ctor(t.name, [0, upper.duration], v0.concat(v0)));
    }
    return new T.AnimationClip(name, upper.duration, tr);
  };
  clips.dribble_upper = dR; clips.dribble_l_upper = dL;
  clips.dribble = legHold('dribble', dR); clips.dribble_l = legHold('dribble_l', dL);
  clips.bb_xo = bake(src.bb_xo, 'bb_xo', false, false, CHX, HD);   // right hand → left hand
  clips.bb_xo_l = bake(src.bb_xo, 'bb_xo_l', true, false, CHX, HD); // left hand → right hand
  // v3u: Rohr jump shot (18 @5.70 s) + layup (16 @4.15 s), full body in place; events measured in Blender (tools/rohr_shot2.py)
  if (src.bb_jump && src.bb_lay) {
    clips.bb_jump = bake(src.bb_jump, 'bb_jump', false, false, null, null, true, 0.70);
    clips.bb_jump_l = bake(src.bb_jump, 'bb_jump_l', true, false, null, null, true, 0.70);
    clips.bb_lay = bake(src.bb_lay, 'bb_lay', false, false, null, null, true, 1.23);
    clips.bb_lay_l = bake(src.bb_lay, 'bb_lay_l', true, false, null, null, true, 1.23);
    if (src.bb_dunk) { // v3v: Rohr Slam Dunk 01 (1.70–3.20 s): dip .47, takeoff .67, hand at the rim .88, touchdown 1.20
      clips.bb_dunk = bake(src.bb_dunk, 'bb_dunk', false, false, null, null, true, 0.88);
      clips.bb_dunk_l = bake(src.bb_dunk, 'bb_dunk_l', true, false, null, null, true, 0.88);
      BB.dunk = { start: 0.0, take: 0.67, rim: 0.88, hold: 0.96, land: 1.20, dur: clips.bb_dunk.duration };
    }
    BB.shot = { jump: { start: 0.0, take: 0.47, rel: 0.70, land: 0.95, dur: clips.bb_jump.duration },
                lay: { start: 0.20, take: 0.88, rel: 1.23, land: 1.33, dur: clips.bb_lay.duration } };
  }
  // hand-lowest (= release) times measured in Blender on the source clip (tools: /tmp/rohr_export.py, NOTES v3t)
  BB.drib = { contacts: [0, 0.9, dR.duration] };
  BB.xo = { release: 0.2, catch: 0.5833, lrel: 1.1167, dur: clips.bb_xo.duration };
  // v3v: anatomical clamp on every arm clip we own (Rohr + Mixamo mx2 + the older mc_* set)
  const AC = {}; if (!/[?&]armfix=0/.test(typeof location !== 'undefined' ? location.search : '')) for (const k of Object.keys(clips)) if (clips[k] && clips[k].tracks && /^(bb_|mc_|dribble|run|sprint|walk|jog|idle|shoot|dunk|layup)/.test(k)) { const r = armClampClip(clips[k], A); if (r.n) AC[k] = r; }
  BB.armClamp = AC;
  BB.on = true; BB.info = { post: BB.post, armClamp: AC, bones: names.length, drib: +dR.duration.toFixed(3), xo: +clips.bb_xo.duration.toFixed(3) };
  if (typeof window !== 'undefined') window.__bb = BB.info;
}
// Dribble clip time for a ball phase: the hand's release (clip hand-minimum) lands on ph = hold (ball leaves the hand).
// Round 15: Quaternius Universal Animation Library (CC0) locomotion, renamed to mixamorig bones offline
// (tools/ual_pack.py) and baked here full body, in place (heading removed), loops seam-fixed.
export const UAL = { on: false };
function applyUal(rig, ual, clips) {
  const bake = baker(rig, ual), src = {}; for (const c of ual.animations) src[c.name] = c;
  for (const [n, loop] of [['ual_idle', true], ['ual_jog', true], ['ual_sprint', true], ['ual_walk', true], ['ual_jump_start', false], ['ual_jump_land', false]])
    if (src[n]) { clips[n] = bake(src[n], n, false, loop, null, null, true, 0); if (!/[?&]armfix=0/.test(location.search)) armClampClip(clips[n], bake.A); }
  UAL.on = !!clips.ual_jog;
}
// Round 16: generic mocap pack. Any GLB whose bones use mixamorig names (CMU BVH via tools/cmu_to_glb.py, or a
// Mixamo FBX re-exported to GLB) is rest-corrected and baked onto the hooper rig here: full body, loop seam spread,
// average heading removed (the game owns facing), arms clamped to human limits. opts[name].mirror adds name+'_m'.
export const MOCAP = { on: false, clips: [] };
function applyMocap(rig, gltf, clips, opts = {}, fileName = null) {
  const bake = baker(rig, gltf);
  // a single-take file is named after the file (Blender's glTF export calls it 'Animation')
  if (fileName && gltf.animations.length === 1) gltf.animations[0].name = fileName;
  // Round 16: stride matching from the take's real travel: opts.meta[name] = { speed (m/s, actor units), leg (actor
  // thigh+shin) } written by tools/cmu_to_glb.py; scaled by our leg length = ground speed at timeScale 1.
  const AB = bake.A, wp = o => o.getWorldPosition(new T.Vector3());
  const leg = wp(AB.mixamorigLeftUpLeg).distanceTo(wp(AB.mixamorigLeftLeg)) + wp(AB.mixamorigLeftLeg).distanceTo(wp(AB.mixamorigLeftFoot));
  for (const c of gltf.animations) { const m = opts.meta?.[c.name]; if (m?.speed && m.leg) (MOCAP.speed ??= {})[c.name] = m.speed * leg / m.leg; }
  for (const c of gltf.animations) {
    const o = opts[c.name] || {};
    const k = bake(c, c.name, false, o.loop !== false, null, null, true, 'mean'); armClampClip(k, bake.A); clips[c.name] = k; MOCAP.clips.push(c.name);
    if (o.mirror) { const m = bake(c, c.name + '_m', true, o.loop !== false, null, null, true, 'mean'); armClampClip(m, bake.A); clips[m.name] = m; MOCAP.clips.push(m.name); if (MOCAP.speed?.[c.name]) MOCAP.speed[m.name] = MOCAP.speed[c.name]; }
  }
  MOCAP.on = MOCAP.clips.length > 0;
}
// Round 17: the hooper skeleton now has the Mixamo standard rest (tools/rerig_mixamo.py), so a Mixamo clip plays
// natively: bone rotations are copied as-is. Only the Hips rotation is re-expressed under our armature node, and the
// Hips translation keeps just the vertical bob, scaled by pelvis height (the game owns travel).
function nativeMocap(rig, gltf, clips, opts = {}, fileName = null) {
  const A = {}, S = {}; rig.traverse(o => { if (/^mixamorig/.test(o.name)) A[o.name] = o; }); gltf.scene.traverse(o => { if (/^mixamorig/.test(o.name)) S[o.name] = o; });
  if (!A.mixamorigHips || !S.mixamorigHips) throw new Error('native mocap: no hips');
  rig.updateMatrixWorld(true); gltf.scene.updateMatrixWorld(true);
  const Ph = A.mixamorigHips.parent.getWorldQuaternion(new T.Quaternion()), Px = S.mixamorigHips.parent.getWorldQuaternion(new T.Quaternion());
  const fix = Ph.clone().invert().multiply(Px), q = new T.Quaternion();
  const hA = A.mixamorigHips.getWorldPosition(new T.Vector3()), hS = S.mixamorigHips.getWorldPosition(new T.Vector3()), k = hA.y / Math.max(.3, hS.y);
  const PxM = S.mixamorigHips.parent.matrixWorld, v = new T.Vector3();
  const AB = A, wp = o => o.getWorldPosition(new T.Vector3());
  const leg = wp(AB.mixamorigLeftUpLeg).distanceTo(wp(AB.mixamorigLeftLeg)) + wp(AB.mixamorigLeftLeg).distanceTo(wp(AB.mixamorigLeftFoot));
  for (const c of gltf.animations) {
    const name = (fileName && gltf.animations.length === 1) ? fileName : c.name, tr = [];
    for (const t of c.tracks) {
      const [node, prop] = t.name.split('.'); if (!A[node]) continue;
      if (prop === 'quaternion') {
        if (node !== 'mixamorigHips') { tr.push(t.clone()); continue; }
        const vals = t.values.slice(); for (let i = 0; i < vals.length; i += 4) q.fromArray(vals, i).premultiply(fix).toArray(vals, i);
        tr.push(new T.QuaternionKeyframeTrack(t.name, Array.from(t.times), Array.from(vals)));
      } else if (prop === 'position' && node === 'mixamorigHips') {
        const pv = [];
        for (let i = 0; i < t.values.length; i += 3) { v.fromArray(t.values, i).applyMatrix4(PxM); const dy = (v.y - hS.y) * k;
          const L = A.mixamorigHips.parent.worldToLocal(new T.Vector3(hA.x, hA.y + Math.min(.03, dy), hA.z)); pv.push(L.x, L.y, L.z); }
        tr.push(new T.VectorKeyframeTrack(t.name, Array.from(t.times), pv));
      }
    }
    clips[name] = new T.AnimationClip(name, c.duration, tr); MOCAP.clips.push(name);
    const m = opts.meta?.[name]; if (m?.speed && m.leg) (MOCAP.speed ??= {})[name] = m.speed * leg / m.leg;
  }
  MOCAP.on = MOCAP.clips.length > 0; MOCAP.native = true;
}
export { applyMx2, applyBb, applyUal, applyMocap, nativeMocap, armClampClip };
