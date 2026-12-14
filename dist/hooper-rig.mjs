// Round 3: Rim Riot v2 hooper rig (hooper.glb, jersey-fixed 93591f0e) driving v5 players.
// Keeps the v5 athlete as a fallback until the model loads (and if it fails).
import * as T from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from './vendor/addons/utils/SkeletonUtils.js';
import { applyMx2, applyBb } from './hooper-retarget.mjs';
import { createAthlete as createV5, poseAthlete as poseV5 } from './athlete.mjs';

const HAIR = ['RR_Hair_fade','RR_Hair_short','RR_Hair_crop','RR_Hair_buzz','RR_Hair_twists','RR_Hair_afro','RR_Hair_cornrows','RR_Hair_dreads','RR_Hair_bun','RR_Hair_fadebase'];
const HIDE = new Set(['RR_Hair_afro','RR_Hair_bun','RR_Hair_cornrows','RR_Hair_dreads','RR_Hair_twists','RR_Beard_full','RR_Beard_short']);
let lib = null;
export const hooperReady = (() => {
  if (/[?&]hooper=0/.test(location.search)) return Promise.resolve(null);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync('./assets/v2/hooper.glb').then(async g => {
    const clips = {}; for (const c of g.animations) clips[c.name] = c;
    lib = { scene: g.scene, clips };
    // Round 4: bake v2's Rohr (bb) and Mixamo (mx2) mocap onto this rig, as v2 does at load.
    const rl = new GLTFLoader(); rl.setMeshoptDecoder(MeshoptDecoder);
    await rl.loadAsync('./assets/v2/hooper_mx2.glb').then(x => applyMx2(g.scene, x, clips)).catch(e => console.warn('mx2 retarget', e));
    await rl.loadAsync('./assets/v2/hooper_bb.glb').then(y => applyBb(g.scene, y, clips)).catch(e => console.warn('bb retarget', e));
    return lib;
  }).catch(e => { console.warn('hooper load failed', e); return null; });
})();

// Team kits chosen on the menu. Defaults keep v5's Volt teal / Forge clay look.
export const kits = [
  { primary: '#1f7f86', secondary: '#e8f4f2', shorts: '#1f7f86', name: 'VOLT', abbr: 'VOLT' },
  { primary: '#b5503a', secondary: '#f3e6dc', shorts: '#b5503a', name: 'FORGE', abbr: 'FORGE' },
];
const listeners = [];
export function onKits(fn) { listeners.push(fn); }
export function setKits(a, b) { kits[0] = { ...kits[0], ...a }; kits[1] = { ...kits[1], ...b }; for (const fn of listeners) fn(); }

// Jersey: v2 keeps trim/number detail in vertex colours. Tint by scaling the
// texture-free vertex colour toward the kit primary instead of flattening it.
function recolor(o, part, kit) {
  const col = o.geometry.attributes.color; if (!col) { o.material.color = new T.Color(part === 'jersey' ? kit.primary : kit.shorts); return; }
  if (!o.geometry.userData.rrBase) { o.geometry = o.geometry.clone(); o.geometry.userData.rrBase = Float32Array.from(col.array); }
  const base = o.geometry.userData.rrBase, c = o.geometry.attributes.color;
  const target = new T.Color(part === 'jersey' ? kit.primary : kit.shorts);
  // base average of the dominant cloth
  let r = 0, g = 0, b = 0; const n = c.count;
  for (let k = 0; k < n; k++) { r += base[k*3]; g += base[k*3+1]; b += base[k*3+2]; }
  r /= n; g /= n; b /= n; const avg = Math.max(.05, (r + g + b) / 3);
  const st = c.itemSize || 3;
  for (let k = 0; k < n; k++) {
    const lum = (base[k*st] + base[k*st+1] + base[k*st+2]) / 3;
    if (part === 'jersey' && lum > avg * 1.9) { c.setXYZ(k, base[k*st], base[k*st+1], base[k*st+2]); continue; } // keep light trim / numbers
    const f = lum / avg;
    c.setXYZ(k, Math.min(1, target.r * f), Math.min(1, target.g * f), Math.min(1, target.b * f));
  }
  c.needsUpdate = true;
}
const dressed = [];
onKits(() => { for (const d of dressed) d.model.traverse(o => { if (o.isMesh && (o.name === 'RR_Jersey' || o.name === 'RR_Shorts')) recolor(o, o.name === 'RR_Jersey' ? 'jersey' : 'shorts', kits[d.team]); }); });

const m0t = o => o.material.transparent || /Hair|Lashes|Brows/.test(o.name);
function dressKit(model, team, i) {
  const kit = kits[team];
  model.traverse(o => {
    if (!o.isMesh) return;
    if (HIDE.has(o.name) || (o.name.startsWith('RR_Hair_') && o.name !== HAIR[[0,1,2,3,0][i % 5]])) { o.visible = false; return; }
    if (o.name === 'RR_Jersey') {
      o.material = o.material.clone(); o.material.roughness = .62;
      recolor(o, 'jersey', kit);
    } else if (o.name === 'RR_Shorts') {
      o.material = o.material.clone(); o.material.vertexColors = true;
      recolor(o, 'shorts', kit);
    }
    if (!m0t(o)) o.material.side = T.FrontSide; // round 4: opaque parts don't need DoubleSide
    o.frustumCulled = false;
    o.castShadow = false;
  });
}

export function createAthlete(scene, away, number) {
  const a = createV5(scene, away, number);
  a.hooper = null; a._index = counter++;
  const team = away ? 1 : 0;
  hooperReady.then(L => {
    if (!L) return;
    const model = cloneSkeleton(L.scene);
    const idx = a._index ?? 0;
    dressKit(model, team, idx); dressed.push({ model, team });
    a.root.add(model);
    // hide the v5 procedural body, keep the root, shadow and placement
    for (const c of a.root.children) if (c !== model) c.visible = false;
    if (a.skin?.mesh) a.skin.mesh.visible = false;
    const mixer = new T.AnimationMixer(model);
    const actions = {};
    for (const [n, c] of Object.entries(L.clips)) actions[n] = mixer.clipAction(c);
    const bones = []; model.traverse(o => { if (o.isBone) bones.push(o); });
    a.hooper = { model, mixer, actions, bones, current: null, team, oneShot: 0 }; 
    play(a.hooper, 'idle', .01);
  });
  return a;
}

function play(h, name, fade = .18, once = false) {
  const next = h.actions[name] || h.actions.idle; if (!next) return;
  if (h.current === next && !once) return;
  next.reset(); next.enabled = true;
  if (once) { next.setLoop(T.LoopOnce, 1); next.clampWhenFinished = true; } else next.setLoop(T.LoopRepeat, Infinity);
  if (h.current && h.current !== next) next.crossFadeFrom(h.current, fade, false);
  next.play(); h.current = next;
}

const mix = (a,b,t)=>a+(b-a)*t;
export function poseAthlete(a, p, g, i, dt, ballAt) {
  if (!a.hooper) poseV5(a, p, g, i, dt, ballAt);
  else {
    // Round 4: the v5 body is hidden under the hooper, so only do v5's placement
    // (smoothing, facing, jump, shadow) and skip its per-vertex body deformation.
    const teleport = a.drawX == null || Math.hypot(p.x - a.drawX, p.z - a.drawZ) > 1.3;
    const f = teleport ? 1 : 1 - Math.exp(-37 * dt);
    a.drawX = (a.drawX ?? p.x) + (p.x - (a.drawX ?? p.x)) * f; a.drawZ = (a.drawZ ?? p.z) + (p.z - (a.drawZ ?? p.z)) * f;
    const y0 = a.yaw ?? p.face; a.yaw = y0 + Math.atan2(Math.sin(p.face - y0), Math.cos(p.face - y0)) * f;
    a.root.position.set(a.drawX, p.jump, a.drawZ); a.root.rotation.y = a.yaw;
    if (a.shadow) { a.shadow.position.set(a.drawX, .012, a.drawZ); a.shadow.material.opacity = 1 / (1 + 1.5 * p.jump); }
  }
  const h = a.hooper; if (!h) return;
  for (const c of a.root.children) if (c !== h.model) c.visible = false;
  if (a.skin?.mesh) a.skin.mesh.visible = false;
  // v5 roots are scaled to body profiles; the hooper is already life size.
  h.model.scale.setScalar(1 / (a.root.scale.y || 1));
  const speed = Math.hypot(p.vx || 0, p.vz || 0);
  const team = i >= 5 ? 1 : 0;
  const onBall = g.handler === i && g.team === team && !g.pass && !g.flight && !g.loose;
  const act = p.action;
  let want = 'idle', once = false;
  const has = n => !!h.actions[n]; const CROSS_T = .34;
  const L = p.hand < 0 ? '_l' : '';
  let scrub = null;
  if (act && /jumper|pull-up|layup|dunk|free throw/.test(act.kind)) {
    const k = /dunk/.test(act.kind) ? 'dunk' : /layup/.test(act.kind) ? 'lay' : 'jump';
    want = has('bb_' + k + L) ? 'bb_' + k + L : has('bb_' + k) ? 'bb_' + k : 'jump';
    if (want !== 'jump') {
      // sync the mocap to v5's shot: release moment of the clip lands on v5's release.
      const ev = k === 'dunk' ? { rel: .88, start: 0 } : k === 'lay' ? { rel: 1.23, start: .2 } : { rel: .70, start: 0 };
      const rt = act.releaseTime > 0 ? act.releaseTime : .5;
      scrub = act.released ? ev.rel + (act.age - rt) : ev.start + Math.max(0, Math.min(1, act.age / rt)) * (ev.rel - ev.start);
    }
  }
  else if (p.jump > .08) want = 'jump';
  else if (p.cross > .02) {
    const xo = p.hand < 0 ? 'bb_xo' : 'bb_xo_l'; // v5 flips p.hand when the crossover starts
    if (has(xo)) { want = xo; scrub = Math.max(0, Math.min(1, 1 - p.cross / CROSS_T)) * h.actions[xo].getClip().duration; }
    else want = p.hand < 0 ? 'dribble_l' : 'dribble';
  }
  else if (g.team !== team && (p.guard > .05 || speed > .6) && speed < 3.4) want = 'slide_l';
  else if (speed > 4.6) want = 'sprint';
  else if (speed > 2.2) want = 'run';
  else if (speed > .35) want = onBall ? (p.hand < 0 && has('dribble_l') ? 'dribble_l' : 'dribble') : 'walk';
  else if (onBall) want = p.hand < 0 && has('dribble_l') ? 'dribble_l' : 'dribble';
  if (h.landT > 0) { h.landT -= dt; if (h.wasAir && p.jump <= .05) { want = 'land'; } }
  h.wasAir = p.jump > .08;
  play(h, want, .16);
  const cur = h.current;
  if (cur) {
    if (want === 'run' || want === 'sprint' || want === 'walk') cur.timeScale = Math.max(.7, Math.min(1.6, speed / (want === 'walk' ? 1.6 : want === 'run' ? 3.6 : 5.6)));
    else cur.timeScale = 1;
  }
  if (scrub != null && h.current) { h.current.time = Math.max(0, Math.min(scrub, h.current.getClip().duration)); h.mixer.update(0); }
  else h.mixer.update(Math.min(dt, .05));
  // bone-scale reset: clips never carry scale, but keep every bone at its bind scale.
  for (const b of h.bones) if (b.scale.x !== 1 || b.scale.y !== 1 || b.scale.z !== 1) b.scale.set(1, 1, 1);
  // v2 v4d4 fix: renormalize bone rotations so non-unit quaternions can't inflate limbs.
  for (const b of h.bones) b.quaternion.normalize();
}

export { setBenchmarkSkin } from './athlete.mjs';
// remember roster index for hair variety
const origCreate = createAthlete;
let counter = 0;
export function createAthleteIndexed(scene, away, number) { const a = origCreate(scene, away, number); return a; }
