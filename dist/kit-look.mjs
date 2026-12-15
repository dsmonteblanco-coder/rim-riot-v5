// Round 18: pro-cut uniforms on the hooper jersey/shorts meshes, all procedural (no new image assets).
// Jersey: sleeveless with contrast piping on the neck scoop and both armholes (distance along the cloth to each open
// edge), an original arched wordmark across the chest, a faint knit mesh. Shorts: lengthened to just above the knee
// and loosened (baggy), waistband, contrast side panels and hem piping. Colours come from the team kit uniforms, so
// one material per team and part (4 total). Geometry work runs once per source mesh at load.
import * as T from './vendor/three.module.min.js';
const prepped = new WeakMap();
function bindPos(o) { // vertex positions + bone bind positions in a canonical frame: origin hips, +Y up, +X left, +Z forward
  const g = o.geometry, P = g.attributes.position, out = new Float32Array(P.count * 3), v = new T.Vector3();
  const sk = o.skeleton, raw = {}; sk.bones.forEach((b, k) => { raw[b.name] = new T.Vector3().setFromMatrixPosition(new T.Matrix4().copy(sk.boneInverses[k]).invert()); });
  const hip = raw.mixamorigHips, up = raw.mixamorigHead.clone().sub(hip).normalize(), l = raw.mixamorigLeftArm.clone().sub(raw.mixamorigRightArm);
  l.addScaledVector(up, -l.dot(up)).normalize(); const f = new T.Vector3().crossVectors(l, up);
  const C = new T.Matrix4().makeBasis(l, up, f).transpose().multiply(new T.Matrix4().makeTranslation(-hip.x, -hip.y, -hip.z));
  const full = C.clone().multiply(o.bindMatrix), bones = {};
  for (const n in raw) bones[n] = raw[n].clone().applyMatrix4(C);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(full); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
  return { out, bones, full };
}
// welded vertex ids (glTF splits vertices on normals/colours), open-edge loops and along-surface distance to them
function topology(g, X) {
  const n = X.length / 3, key = new Map(), id = new Int32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { const k = Math.round(X[i * 3] * 2e3) + ',' + Math.round(X[i * 3 + 1] * 2e3) + ',' + Math.round(X[i * 3 + 2] * 2e3); let j = key.get(k); if (j == null) { j = m++; key.set(k, j); } id[i] = j; }
  const idx = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i), ec = new Map(), adj = Array.from({ length: m }, () => new Map());
  const pos = new Float32Array(m * 3); for (let i = 0; i < n; i++) pos.set(X.subarray(i * 3, i * 3 + 3), id[i] * 3);
  const L = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  const fn = [], e1 = new T.Vector3(), e2 = new T.Vector3(), P3 = k => new T.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  for (let t = 0; t < idx.length; t += 3) { const A = id[idx[t]], Bv = id[idx[t + 1]], Cv = id[idx[t + 2]]; fn.push(e1.subVectors(P3(Bv), P3(A)).cross(e2.subVectors(P3(Cv), P3(A))).normalize().clone());
   for (const [a0, b0] of [[0, 1], [1, 2], [2, 0]]) {
    const a = id[idx[t + a0]], b = id[idx[t + b0]]; if (a === b) continue; const k = a < b ? a + '_' + b : b + '_' + a; const e = ec.get(k); if (e) e.push(t / 3); else ec.set(k, [t / 3]); const l = L(a, b); adj[a].set(b, l); adj[b].set(a, l); } }
  const par = Int32Array.from({ length: m }, (_, i) => i), f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, onB = new Uint8Array(m);
  for (const [k, c] of ec) if (c.length === 1 || (c.length === 2 && fn[c[0]].dot(fn[c[1]]) < -.35)) { /* open edge, or the fold where a double-sided shell turns back */ const [a, b] = k.split('_').map(Number); onB[a] = onB[b] = 1; par[f(a)] = f(b); }
  const loops = new Map(); for (let v = 0; v < m; v++) if (onB[v]) { const r = f(v); if (!loops.has(r)) loops.set(r, []); loops.get(r).push(v); }
  const info = [...loops.values()].filter(l => l.length > 6).map(vs => { let x = 0, y = 0, z = 0, ax = 0; for (const v of vs) { x += pos[v * 3]; y += pos[v * 3 + 1]; z += pos[v * 3 + 2]; ax += Math.abs(pos[v * 3]); } const c = vs.length; return { vs, x: x / c, y: y / c, z: z / c, ax: ax / c }; });
  const dist = srcs => { // multi-source Dijkstra (binary heap-free: small meshes, bucketed by sorting a frontier)
    const d = new Float32Array(m).fill(1e9), q = []; for (const v of srcs) { d[v] = 0; q.push(v); }
    const H = [...q]; let head = 0; // simple label-correcting queue (SPFA); meshes are a few thousand vertices
    while (head < H.length) { const a = H[head++]; for (const [b, l] of adj[a]) if (d[a] + l < d[b] - 1e-7) { d[b] = d[a] + l; H.push(b); } if (H.length > 4e6) break; }
    return d;
  };
  return { id, pos, info, dist, m };
}
function wordTex(text, fill, line, edge) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
  const s = String(text || '').toUpperCase().slice(0, 12), n = s.length || 1;
  let fs = Math.min(150, 1700 / n); x.font = 'italic 900 ' + fs + 'px "Arial Black", Impact, "Helvetica Neue", sans-serif';
  const w = x.measureText(s).width, scale = Math.min(1, 900 / w); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  // arched (NBA-style road/home script arch): each glyph on a shallow circle
  const R = 1500, total = w * scale; let a0 = -total / 2;
  for (const ch of s) {
    const cw = x.measureText(ch).width * scale, mid = a0 + cw / 2, th = mid / R;
    x.save(); x.translate(512 + Math.sin(th) * R, 150 + R - Math.cos(th) * R - 20); x.rotate(th); x.scale(scale, 1);
    x.lineWidth = 22; x.strokeStyle = edge; x.strokeText(ch, 0, 0); x.lineWidth = 11; x.strokeStyle = line; x.strokeText(ch, 0, 0); x.fillStyle = fill; x.fillText(ch, 0, 0); x.restore();
    a0 += cw;
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t;
}
export function prepJersey(o) {
  const g = o.geometry; if (prepped.has(g)) return; const { out: X, bones } = bindPos(o), top = topology(g, X), n = X.length / 3;
  const sp = bones.mixamorigSpine2 || bones.mixamorigSpine1, sp1 = bones.mixamorigSpine1 || sp, H = (bones.mixamorigHead?.y ?? sp.y + .5) - (bones.mixamorigHips?.y ?? sp.y - .5);
  const loops = top.info.sort((a, b) => b.y - a.y), neck = loops.filter(l => l.ax < .12 * H / .7 && l.y > sp1.y), arms = loops.filter(l => l.ax >= .12 * H / .7 && l.y > sp1.y - .05);
  const dN = top.dist(neck.flatMap(l => l.vs)), dA = top.dist(arms.flatMap(l => l.vs));
  const A = new Float32Array(n * 4), pip = .018 * H / .72;
  let xmax = 0; for (let i = 0; i < n; i++) xmax = Math.max(xmax, Math.abs(X[i * 3]));
  const u = H / .72, wy = sp.y + .065 * u, ww = .36 * u, wh = .085 * u; // wordmark band above the front number
  for (let i = 0; i < n; i++) {
    const v = top.id[i], d = Math.min(dN[v], dA[v]);
    A[i * 4] = d / pip; // < 1 = piping (neck scoop / armholes)
    A[i * 4 + 1] = 9; // no side panel on the jersey
    const front = X[i * 3 + 2] > (sp.z ?? 0) - .02;
    A[i * 4 + 2] = front ? (X[i * 3] / ww) + .5 : -1; A[i * 4 + 3] = front ? (X[i * 3 + 1] - wy) / wh + .5 : -1;
  }
  g.setAttribute('kitA', new T.BufferAttribute(A, 4)); prepped.set(g, { neck: neck.length, arms: arms.length, loops: loops.map(l => [l.vs.length, +l.y.toFixed(3), +l.ax.toFixed(3)]), H: +H.toFixed(3), sp1: +sp1.y.toFixed(3), m: top.m }); g.userData.kit = prepped.get(g);
  return prepped.get(g);
}
export function prepShorts(o) {
  const g = o.geometry; if (prepped.has(g)) return; const { out: X, bones, full } = bindPos(o), n = X.length / 3;
  const kL = bones.mixamorigLeftLeg, kR = bones.mixamorigRightLeg, hL = bones.mixamorigLeftUpLeg, hR = bones.mixamorigRightUpLeg; if (!kL || !hL) return;
  let ymin = 1e9, ymax = -1e9; for (let i = 0; i < n; i++) { ymin = Math.min(ymin, X[i * 3 + 1]); ymax = Math.max(ymax, X[i * 3 + 1]); }
  const H = hL.distanceTo(kL), hemT = kL.y + .1 * H, crotch = hL.y - .12 * H, ext = Math.max(0, ymin - hemT);
  // lengthen (to just above the knee) and loosen the legs, in bind space, then back to the mesh's own space
  const inv = full.clone().invert(), P = g.attributes.position, NP = new Float32Array(n * 3), v = new T.Vector3();
  const A = new Float32Array(n * 4), Y0 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2]; Y0[i] = y;
    const left = x > 0, hj = left ? hL : hR, kj = left ? kL : kR;
    const u = Math.min(1, Math.max(0, (crotch - y) / Math.max(.01, crotch - ymin))); // 0 at the crotch -> 1 at the old hem
    if (u > 0) {
      y -= ext * u;
      const t = Math.min(1, Math.max(0, (hj.y - y) / Math.max(.01, hj.y - kj.y))), cx = hj.x + (kj.x - hj.x) * t, cz = hj.z + (kj.z - hj.z) * t;
      const k = 1 + .16 * u; x = cx + (x - cx) * k; z = cz + (z - cz) * k;
    }
    X[i * 3] = x; X[i * 3 + 1] = y; X[i * 3 + 2] = z;
    v.set(x, y, z).applyMatrix4(inv); NP[i * 3] = v.x; NP[i * 3 + 1] = v.y; NP[i * 3 + 2] = v.z;
  }
  g.setAttribute('position', new T.BufferAttribute(NP, 3)); g.computeBoundingSphere();
  const ymin2 = ymin - ext, band = .085 * H;
  for (let i = 0; i < n; i++) {
    const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], left = x > 0, hj = left ? hL : hR;
    const hem = (y - ymin2) / (.06 * H); // 0..1 above the hem: piping stripe
    const waist = (ymax - y) / band; // < 1 = waistband
    const ang = Math.atan2(z - hj.z, Math.abs(x - hj.x) * (left ? 1 : 1)) ; // 0 = outer side of the thigh
    const side = Math.abs(x) > Math.abs(hj.x) ? Math.abs(ang) / .42 : 9; // < 1 = side panel
    A[i * 4] = waist < 1 ? 0 : (hem > .35 && hem < .75 ? .5 : 9); A[i * 4 + 1] = y < crotch + .05 * H ? side : 9; A[i * 4 + 2] = -1; A[i * 4 + 3] = waist;
  }
  g.setAttribute('kitA', new T.BufferAttribute(A, 4)); prepped.set(g, { ext: +ext.toFixed(3) }); g.userData.kit = prepped.get(g); return prepped.get(g);
}
const mats = new Map();
export function kitMaterial(team, part, kit, base) {
  const key = team + part; let m = mats.get(key); if (m) return m;
  m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .66, metalness: 0, side: T.FrontSide });
  if (base?.normalMap) m.normalMap = base.normalMap;
  const U = m.userData.u = { uPri: { value: new T.Color() }, uTrim: { value: new T.Color() }, uEdge: { value: new T.Color() }, uWord: { value: null }, uHasWord: { value: 0 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec4 kitA;\nvarying vec4 vKit;\nvarying vec3 vKP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = kitA; vKP = position;');
    sh.fragmentShader = 'uniform vec3 uPri, uTrim, uEdge; uniform sampler2D uWord; uniform float uHasWord;\nvarying vec4 vKit;\nvarying vec3 vKP;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', [
      'vec3 kc = uPri;',
      'float aa = fwidth(vKit.x) + 1e-3;',
      'kc = mix(kc, uTrim, 1.0 - smoothstep(1.0 - aa, 1.0 + aa, vKit.x));',                 // piping / waistband / hem stripe
      'kc = mix(kc, uEdge, (1.0 - smoothstep(.45 - aa, .45 + aa, vKit.x)) * step(.001, vKit.x));', // thin inner edge on the piping
      'float sa = fwidth(vKit.y) + 1e-3; kc = mix(kc, uTrim, 1.0 - smoothstep(1.0 - sa, 1.0 + sa, vKit.y));', // side panels
      'if (uHasWord > .5 && vKit.z >= 0.0 && vKit.z <= 1.0 && vKit.w >= 0.0 && vKit.w <= 1.0) { vec4 wt = texture2D(uWord, vec2(vKit.z, vKit.w)); kc = mix(kc, wt.rgb, wt.a); }',
      'float mesh = sin(vKP.x * 900.0) * sin(vKP.y * 900.0) * sin(vKP.z * 900.0 + 1.3);', // faint knit
      'float kfw = fwidth(vKP.x * 900.0) + fwidth(vKP.y * 900.0);',
      'kc *= 1.0 - .035 * smoothstep(.2, .9, mesh) * (1.0 - smoothstep(.5, 2.0, kfw));',
      'vec4 diffuseColor = vec4( kc * diffuse, opacity );'].join('\n'));
  };
  m.customProgramCacheKey = () => 'kitlook';
  mats.set(key, m); setKitColors(team, part, kit); return m;
}
const lum = c => c.r * .3 + c.g * .59 + c.b * .11;
export function setKitColors(team, part, kit) {
  const m = mats.get(team + part); if (!m) return; const U = m.userData.u;
  U.uPri.value.set(part === 'jersey' ? kit.primary : kit.shorts || kit.primary);
  U.uTrim.value.set(kit.trim || kit.secondary || (lum(new T.Color(kit.primary)) > .5 ? '#111111' : '#f3f3f3'));
  U.uEdge.value.set(kit.edge || (lum(new T.Color(kit.primary)) > .5 ? '#111111' : '#f3f3f3'));
  if (part === 'jersey' && typeof document !== 'undefined') { const w = kit.word || kit.name || ''; if (m.userData.w !== w + kit.primary + kit.trim) { m.userData.w = w + kit.primary + kit.trim; U.uWord.value?.dispose?.(); U.uWord.value = wordTex(w, '#' + U.uTrim.value.getHexString(), '#' + U.uEdge.value.getHexString(), '#' + U.uPri.value.getHexString()); U.uHasWord.value = w ? 1 : 0; } }
}
export function kitInfo(g) { return prepped.get(g); }
