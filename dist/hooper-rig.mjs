import {catchDuration,SCOOP_RISE} from './ball-control.mjs';
import {finishGripTargets,gripTargets,meetBallSurface,solveGrip} from './tutorial-shot-grip.mjs';
// Round 3: Rim Riot v2 hooper rig (hooper.glb, jersey-fixed 93591f0e) driving v5 players.
// Keeps the v5 athlete as a fallback until the model loads (and if it fails).
import * as T from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from './vendor/addons/utils/SkeletonUtils.js';
import { applyMx2, applyBb, applyUal, applyMocap, nativeMocap, MOCAP } from './hooper-retarget.mjs';
import { createAthlete as createV5, poseAthlete as poseV5 } from './athlete.mjs';
import { armInit, alignHinge, limitArm, rateLimit, storePose } from './arm-limits.mjs';
import { prepJersey, prepShorts, kitMaterial, setKitColors } from './kit-look.mjs';
import { shotScrub } from './shot-timing.mjs';
import {visiblePose, startPoseBlend, stepPose, rememberAthleteBind} from './pose-playback.mjs';
import {skinnedShotAction} from './shot-recovery.mjs';
import {GUARD_TAKE, GUARD_REBUILD, guardRebuildClips, fitGuardCapture, chooseGuardCapture, guardCaptureEnvelope, readGuardTrack} from './guard-capture.mjs';
import { usesSprintClip } from './sprint-stride.mjs';
import {athleticFeet,poseStyle} from './athletic-motion.mjs';
import {makeFeet} from './footwork.mjs';
import {applyPilotShell,stabilizeMercerTrims} from './player-pilot.mjs';
import { COURT_MIRROR } from './ball-physics.mjs';
import { gatherBounce,gatherEntry,dribbleSample } from './rules.mjs';
import { cradleBlend } from './ball-presentation.mjs';
import { BALL_PATHS } from './ball-paths.mjs';
import { RK_YAW, faceForward } from './rk-facing.mjs';
// Round 19: asset version so phones never mix a cached rig / clip from an older build with new code.
export const AV = '?v=r21';
const KITLOOK = typeof location === 'undefined' || !/[?&]kitlook=0/.test(location.search);

const HAIR = ['RR_Hair_fade','RR_Hair_short','RR_Hair_crop','RR_Hair_buzz','RR_Hair_twists','RR_Hair_afro','RR_Hair_cornrows','RR_Hair_dreads','RR_Hair_bun','RR_Hair_fadebase'];
const HIDE = new Set(['RR_Hair_afro','RR_Hair_bun','RR_Hair_cornrows','RR_Hair_dreads','RR_Hair_twists','RR_Beard_full','RR_Beard_short']);
let lib = null;

for (const [n, bp] of Object.entries(BALL_PATHS)) { const y = RK_YAW[n] || 0, c = Math.cos(-y), sn = Math.sin(-y); if (!y || bp.rot) continue; bp.rot = true; for (let i = 0; i < bp.p.length; i += 3) { const x = bp.p[i], z = bp.p[i + 2]; bp.p[i] = x * c + z * sn; bp.p[i + 2] = -x * sn + z * c; } }
export const hooperReady = (() => {
  if (/[?&]hooper=0/.test(location.search)) return Promise.resolve(null);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync('./assets/v2/hooper.glb' + AV).then(async g => {
    const clips = {}; for (const c of g.animations) clips[c.name] = c;
    // Round 19: iPhone Safari (ANGLE on Metal) drew the players in their bind pose: the rig's quantized skin attributes
    // (8-bit joint indices, normalized 8/16-bit positions, 3-wide 8-bit colours) are expanded to plain floats once at load.
    if (!/[?&]dequant=0/.test(location.search)) g.scene.traverse(o => { if (!o.isMesh) return; for (const [k, a] of Object.entries(o.geometry.attributes)) {
      if (a.isInterleavedBufferAttribute || (a.array instanceof Float32Array && !a.normalized)) continue;
      const n = a.count, sz = a.itemSize, f = new Float32Array(n * sz);
      for (let i = 0; i < n; i++) for (let c = 0; c < sz; c++) f[i * sz + c] = a.getComponent ? a.getComponent(i, c) : [a.getX, a.getY, a.getZ, a.getW][c].call(a, i);
      o.geometry.setAttribute(k, new T.BufferAttribute(f, sz)); } });
    lib = { scene: g.scene, clips };
    // Round 4: bake v2's Rohr (bb) and Mixamo (mx2) mocap onto this rig, as v2 does at load.
    const rl = new GLTFLoader(); rl.setMeshoptDecoder(MeshoptDecoder);
    await rl.loadAsync('./assets/v2/hooper_mx2.glb' + AV).then(x => applyMx2(g.scene, x, clips)).catch(e => console.warn('mx2 retarget', e));
    await rl.loadAsync('./assets/v2/hooper_bb.glb' + AV).then(y => applyBb(g.scene, y, clips)).catch(e => console.warn('bb retarget', e));
    // Round 15: Quaternius UAL (CC0) jog / sprint / walk for gait variety across the ten players.
    if (/[?&]ual=(1|all)/.test(location.search)) await rl.loadAsync('./assets/v2/hooper_ual.glb' + AV).then(y => applyUal(g.scene, y, clips)).catch(e => console.warn('ual retarget', e));
    // Round 17: Mixamo locomotion (jog, run, sprint, left/right strafes) baked through the generic applyMocap path
    // (tools/mixamo_to_glb.py). Replaces round 16's CMU cycles, whose retarget crouched/twisted. ?mocap=0 = off.
    if (!/[?&]mocap=0/.test(location.search)) {
      const meta = await fetch('./assets/v2/mocap/manifest.json' + AV).then(r => r.json()).catch(() => ({}));
      for (const n of MIXCLIPS)
        await rl.loadAsync('./assets/v2/mocap/' + n + '.glb' + AV).then(y => (/[?&]mixbake=1/.test(location.search) ? applyMocap : nativeMocap)(g.scene, y, clips, { meta }, n)).catch(e => console.warn('mocap', n, e));
    }
    // Stage 1: Rohr / Rokoko basketball mocap (tools/rohr_to_glb.py + tools/slice_glb.mjs), Mixamo-standard rest, played natively. ?rk=0 = off.
    if (!/[?&]rk=0/.test(location.search)) {
      await Promise.all(RKCLIPS.map(n => rl.loadAsync('./assets/v2/mocap/rk/' + n + '.glb' + AV).then(y => { nativeMocap(g.scene, y, clips, {}, n); if (clips[n]) faceForward(g.scene, clips[n], RK_YAW[n] || 0); }).catch(e => console.warn('rk', n, e))));
    }
    // This public build contains only calibrated rotations for the game
    // skeleton, not CMU source files or a replacement skin/pose root.
    if(new URLSearchParams(location.search).get('take')==='cmu') try {
      const data=await fetch('./assets/v2/mocap/'+GUARD_TAKE+'.json'+AV).then(r=>r.json());
      const guardFit=fitGuardCapture(data,data.duration);
      const known=new Set();g.scene.traverse(o=>{if(o.isBone)known.add(o.name);});
      const candidates=readGuardTrack(data,known);
      if(!guardFit||!candidates)throw new Error('invalid guard capture export');
      lib.guardFit=guardFit;lib.guardTracks=candidates;
    } catch(e) { console.warn('CMU guard motion unavailable; using baseline',e); }
    const guardParams=new URLSearchParams(location.search);
    if(guardParams.get('rebuild')==='1'&&guardParams.get('view')==='guard')try{
      const data=await fetch('./assets/v2/mocap/'+GUARD_REBUILD+'.json'+AV).then(r=>r.json());
      const fit=fitGuardCapture(data,data.duration);
      const known=new Set();g.scene.traverse(o=>{if(o.isBone)known.add(o.name);});
      const rebuilt=guardRebuildClips(data,known);
      if(!fit||!rebuilt)throw new Error('invalid full-body guard capture');
      Object.assign(clips,rebuilt);lib.guardRebuildFit=fit;
    }catch(e){console.warn('Full-body guard capture unavailable; using baseline',e);}
    // Round 7: keep only rotations (+ Hips.position) so the athletic bone proportions below are not overwritten.
    for (const c of Object.values(clips)) c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'mixamorigHips.position');
    measureGait(g.scene, clips);
    return lib;
  }).catch(e => { console.warn('hooper load failed', e); return null; });
})();

// Team kits chosen on the menu. Defaults keep v5's Volt teal / Forge clay look.
export const kits = [ // [0] home, [1] away, [2] referee (round 18)
  { primary: '#1f7f86', secondary: '#e8f4f2', shorts: '#1f7f86', name: 'VOLT', abbr: 'VOLT' },
  { primary: '#b5503a', secondary: '#f3e6dc', shorts: '#b5503a', name: 'FORGE', abbr: 'FORGE' },
  { primary: '#8e9298', secondary: '#141414', shorts: '#141414', trim: '#141414', edge: '#141414', name: '', word: '' },
];
const listeners = [];
export function onKits(fn) { listeners.push(fn); }
export function setKits(a, b) { kits[0] = { ...kits[0], ...a }; kits[1] = { ...kits[1], ...b }; for (const fn of listeners) fn(); }

// Jersey: v2 keeps trim/number detail in vertex colours. Tint by scaling the
// texture-free vertex colour toward the kit primary instead of flattening it.
const OWN = new WeakMap();
function recolor(o, part, kit) {
  const col = o.geometry.attributes.color; if (!col) { o.material.color = new T.Color(part === 'jersey' ? kit.primary : kit.shorts); return; }
  // Round 11: the team-colour bug. Clones share one geometry, and BufferGeometry.clone() copies userData, so after the
  // first player every jersey/shorts was the SAME buffer and the last team painted wins. Own the buffer per mesh.
  if (OWN.get(o) !== o.geometry) { const base = o.geometry.userData.rrBase || Float32Array.from(col.array); o.geometry = o.geometry.clone(); o.geometry.userData.rrBase = base; OWN.set(o, o.geometry); }
  const base = o.geometry.userData.rrBase, c = o.geometry.attributes.color;
  const target = new T.Color(part === 'jersey' ? kit.primary : kit.shorts);
  // base average of the dominant cloth
  let r = 0, g = 0, b = 0; const n = c.count;
  const st = c.itemSize || 3;
  for (let k = 0; k < n; k++) { r += base[k*st]; g += base[k*st+1]; b += base[k*st+2]; }
  r /= n; g /= n; b /= n; const avg = Math.max(.05, (r + g + b) / 3);
  o.material.color?.set?.(0xffffff); // round 11: the GLB shorts material is blue, which multiplied every kit into near-black
  for (let k = 0; k < n; k++) {
    const lum = (base[k*st] + base[k*st+1] + base[k*st+2]) / 3;
    if (part === 'jersey' && lum > avg * 1.9) { c.setXYZ(k, base[k*st], base[k*st+1], base[k*st+2]); continue; } // keep light trim / numbers
    const f = .55 + .45 * Math.min(1.6, lum / avg); // round 11: keep folds, but the kit colour dominates
    c.setXYZ(k, Math.min(1, target.r * f), Math.min(1, target.g * f), Math.min(1, target.b * f));
  }
  c.needsUpdate = true;
}
const dressed = []; if (typeof window !== "undefined") window.__rrDressed = dressed;
onKits(() => { if (KITLOOK) { for (const t of [0, 1]) { setKitColors(t, 'jersey', kits[t]); setKitColors(t, 'shorts', kits[t]); } return; } for (const d of dressed) d.model.traverse(o => { if (o.isMesh && (o.name === 'RR_Jersey' || o.name === 'RR_Shorts')) recolor(o, o.name === 'RR_Jersey' ? 'jersey' : 'shorts', kits[d.team]); }); });

const m0t = o => o.material.transparent || /Hair|Lashes|Brows/.test(o.name);
function dressKit(model, team, i) {
  const kit = kits[team];
  model.traverse(o => {
    if (!o.isMesh) return;
    const pr = profile(i);
    if (o.name.startsWith('RR_Beard_')) { o.visible = false; return; } // beards are a texture layer (meshes read as a collar)
    if (o.name.startsWith('RR_Hair_')) { if (!pr.hair.includes(o.name)) { o.visible = false; return; } o.material = hairMat(o.material, pr); }
    if (o.name === 'RR_Body') o.material = bodyMat(o.material, pr);
    if (KITLOOK && (o.name === 'RR_Jersey' || o.name === 'RR_Shorts')) { // round 18: pro-cut kit (kit-look.mjs)
      const part = o.name === 'RR_Jersey' ? 'jersey' : 'shorts';
      try { part === 'jersey' ? prepJersey(o) : prepShorts(o); o.material = kitMaterial(team, part, kit, o.material); } catch (e) { console.warn('kitlook', e); }
    } else if (o.name === 'RR_Jersey') {
      o.material = o.material.clone(); o.material.roughness = .62;
      recolor(o, 'jersey', kit);
    } else if (o.name === 'RR_Shorts') {
      o.material = o.material.clone(); o.material.vertexColors = true;
      recolor(o, 'shorts', kit);
    }
    if (!m0t(o)) o.material.side = T.FrontSide; // round 4: opaque parts don't need DoubleSide
    if (ENV.tex && o.material.isMeshStandardMaterial) { o.material.envMap = ENV.tex; o.material.needsUpdate = true; }
    o.frustumCulled = false;
    o.castShadow = false;
  });
}


// Round 19: GPU skinning self-test. On the owner's iPhone every hooper stayed in its bind (A) pose while the clips ran:
// the bones moved but the GPU skinning did not. Render one rig twice (bind pose / limbs swung) into a tiny target and
// compare silhouettes. No difference = skinning broken on this GPU: fall back to the v5 CPU-deformed bodies.
let SKIN_BAD = false;
export function skinSelfTest(renderer) {
  try {
    if (!lib || !renderer) return null;
    if (/[?&]skintest=fail/.test(location.search)) { SKIN_BAD = true; return false; }
    const m = cloneSkeleton(lib.scene), sc = new T.Scene(); sc.add(m); sc.overrideMaterial = new T.MeshBasicMaterial({ color: 0xffffff });
    const cam = new T.OrthographicCamera(-1.2, 1.2, 2.3, -.1, -10, 10); cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0);
    const rt = new T.WebGLRenderTarget(48, 48), px = () => { const b = new Uint8Array(48 * 48 * 4); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, 48, 48, b); renderer.setRenderTarget(null); return b; };
    m.updateMatrixWorld(true); const a0 = px();
    const swing = (n, ax, ang) => { const o = m.getObjectByName(n); if (o) o.quaternion.multiply(new T.Quaternion().setFromAxisAngle(ax, ang)); };
    swing('mixamorigLeftArm', new T.Vector3(1, 0, 0), 1.4); swing('mixamorigRightArm', new T.Vector3(1, 0, 0), -1.4); swing('mixamorigLeftUpLeg', new T.Vector3(0, 0, 1), .9); swing('mixamorigRightUpLeg', new T.Vector3(0, 0, 1), -.9);
    m.updateMatrixWorld(true); const a1 = px();
    let diff = 0, lit = 0, lit1 = 0; for (let i = 0; i < a0.length; i += 4) { const p0 = a0[i] > 128, p1 = a1[i] > 128; if (p0) lit++; if (p1) lit1++; if (p0 !== p1) diff++; }
    rt.dispose(); sc.overrideMaterial.dispose();
    const ok = lit < 20 || lit1 < 20 || diff > 12; // nothing drawn (headless / no readback) counts as unknown = keep the rig
    if (typeof window !== 'undefined') window.__rrSkin = { ok, diff, lit, lit1 };
    if (!ok) { SKIN_BAD = true; console.warn('hooper skinning unavailable on this GPU: simplified players', diff, lit); }
    return ok;
  } catch (e) { console.warn('hooper skin test', e); return null; }
}
function skinFallback(a) {
  const h = a.hooper; if (!h) return; h.model.visible = false; h.model.parent?.remove(h.model);
  for (const [c, v] of a._v5vis || []) c.visible = v; if (a.skin?.mesh) a.skin.mesh.visible = true; a.hooper = null;
}

// Retain the skeleton, weights and court scale. Prepare one reusable geometry
// per mesh, not ten copies of the same sculpt at asset load.
const rosterFitMeshes=new Map();
const rosterFitQuery=new URLSearchParams(location.search);
const applyRosterFit=(model)=>{
 if(!rosterFitMeshes.size){
  applyPilotShell(model,{search:'?rebuild=1&fit=balanced',mercer:true});
  model.traverse(o=>{if(o.userData.pilotShell==='rebuild')rosterFitMeshes.set(o.name,o.geometry);});
 }else model.traverse(o=>{
  const geo=rosterFitMeshes.get(o.name);
  if(o.isSkinnedMesh&&geo){o.geometry=geo;o.userData.pilotShell='rebuild';}
 });
};

export function createAthlete(scene, away, number, teamOverride) {
  const a = createV5(scene, away, number);
  a.hooper = null; a._index = counter++;
  const team = teamOverride ?? (away ? 1 : 0);
  hooperReady.then(L => {
    if (!L) return;
    const model = cloneSkeleton(L.scene);
    const idx = a._index ?? 0;
    const variant=idx===0&&(rosterFitQuery.has('rebuild')||rosterFitQuery.has('player'));
    const fitRoster=team!==2&&rosterFitQuery.get('body')!=='classic'&&!variant;
    if(fitRoster)applyRosterFit(model);
    else if (idx===0) applyPilotShell(model,{search:location.search,mercer:true});
    dressKit(model, team, idx);
    if(idx===0||fitRoster)stabilizeMercerTrims(model);
    const rec = { model, team }; dressed.push(rec);
    a.root.add(model);
    // hide the v5 procedural body, keep the root, shadow and placement
    a._v5vis = a.root.children.filter(c => c !== model).map(c => [c, c.visible]);
    for (const c of a.root.children) if (c !== model) c.visible = false;
    if (a.skin?.mesh) a.skin.mesh.visible = false;
    const mixer = new T.AnimationMixer(model);
    const actions = {};
    for (const [n, c] of Object.entries(L.clips)) actions[n] = mixer.clipAction(c);
    const bones = []; model.traverse(o => { if (o.isBone) bones.push(o); });
    a.hooper = { model, mixer, actions, bones, guardFit:L.guardFit, guardTracks:L.guardTracks, guardRebuildFit:L.guardRebuildFit, clearanceFit:idx===0&&new URLSearchParams(location.search).get('rebuild')==='1', current: null, team, oneShot: 0 }; rec.h = a.hooper;
    athleticBuild(a.hooper);
    rememberAthleteBind(a.hooper);
    play(a.hooper, 'idle', .01);
    try { numberPatches(a.hooper, number, team, scene); } catch (e) { console.warn('numbers', e); }
  });
  return a;
}

// Round 12: jersey numbers. One small alpha-tested plane on the chest and one on the back, parented to the upper
// spine bone so they ride the torso. Colour follows the kit (light number on a dark kit, dark on a light kit).
const numTex = new Map();
function numberTexture(num, light, team) {
  const k = team != null ? kits[team] : null, fill = k ? (k.trim || k.secondary || (light ? '#ffffff' : '#141414')) : (light ? '#ffffff' : '#141414');
  const edge = k ? (k.edge || (light ? '#f3f3f3' : '#111111')) : (light ? '#1a1a1a' : '#ffffff'), outer = k ? k.primary : edge;
  const key = num + (light ? 'L' : 'D') + fill + edge + outer; if (numTex.has(key)) return numTex.get(key);
  // Round 18: pro block numerals (condensed, two-colour outline), 128 px
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const s = String(num);
  x.font = '900 ' + (s.length > 1 ? 92 : 104) + 'px Impact, "Arial Black", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'miter';
  x.save(); x.translate(64, 68); x.scale(s.length > 1 ? .86 : 1, 1.08);
  x.lineWidth = 16; x.strokeStyle = outer; x.strokeText(s, 0, 0); x.lineWidth = 8; x.strokeStyle = edge; x.strokeText(s, 0, 0); x.fillStyle = fill; x.fillText(s, 0, 0); x.restore();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; numTex.set(key, t); return t;
}
const lumHex = h => { const c = new T.Color(h); return c.r * .3 + c.g * .59 + c.b * .11; };
function numberPatches(h, number, team, root) {
  if (!number || typeof document === 'undefined') return;
  const spine = h.bones.find(o => o.name === 'mixamorigSpine2'); if (!spine) return;
  const mats = []; h.nums = [];
  const addedDepth=h.model.getObjectByName('RR_Jersey')?.userData.pilotShell==='rebuild' ? .032 : 0;
  for (const [side, depth, size, dy] of KITLOOK ? [[1, .122, .12, -.085], [-1, .118, .2, .0]] : [[1, .118, .15, -.02], [-1, .112, .22, .02]]) {
    const m = new T.MeshBasicMaterial({ map: numberTexture(number, lumHex(kits[team].primary) < .45, KITLOOK ? team : null), alphaTest: .5, polygonOffset: true, polygonOffsetFactor: -2 });
    const q = new T.Mesh(new T.PlaneGeometry(size, size), m); q.frustumCulled = false; q.name = 'RR_Number'; q.visible = false;
    root.add(q); h.nums.push({ q, side, depth:depth+addedDepth, dy }); mats.push(m);
  }
  h.numSpine = spine; h.numMats = mats; h.numKey = number;
}
// world-space follow (attach() to the cm-scaled mixamo bone drifted): chest point + facing, once per frame
const _nv = new T.Vector3(), _nf = new T.Vector3();
function placeNumbers(h, a) {
  if (!h.nums) return;
  const yaw = a.yaw ?? 0; _nf.set(Math.sin(yaw), 0, Math.cos(yaw)); h.numSpine.getWorldPosition(_nv);
  const parent = h.nums[0].q.parent; if (parent) parent.worldToLocal(_nv);
  for (const n of h.nums) {
    n.q.visible = h.model.visible !== false && a.root.visible !== false;
    n.q.position.copy(_nv).addScaledVector(_nf, n.side * n.depth); n.q.position.y += n.dy;
    n.q.rotation.set(0, yaw + (n.side > 0 ? 0 : Math.PI), 0);
  }
}
onKits(() => { for (const d of dressed) { const h = d.h; if (h?.numMats) for (const m of h.numMats) { m.map = numberTexture(h.numKey, lumHex(kits[d.team].primary) < .45, KITLOOK ? d.team : null); m.needsUpdate = true; } } });

function play(h, name, fade = .18, once = false) {
  const next = h.actions[name] || h.actions.idle; if (!next) return;
  if (h.current === next && !once) return;
  const LOCO = /^(ual_|cmu_|mx_)?(walk|run|sprint|jog|back|side|side_m|strafe_l|strafe_r)$/, prev = h.current;
  const from=visiblePose(prev,h.poseBlend), returning=(from.get(next)??0)>0;
  if(!returning)next.reset();
  next.enabled = true;
  // Round 10a: walk/run/sprint swap at the same point of the stride (normalized phase), so feet don't pop.
  // Round 16: phase sync on the measured left-foot lift-off of each cycle (not raw normalized time), so the
  // same foot is in the air before and after the switch whatever clip family it comes from.
  if (!returning && !once && prev && LOCO.test(name) && LOCO.test(prev.getClip().name)) { const pn = prev.getClip().name, d0 = prev.getClip().duration || 1, ph = ((prev.time % d0 + d0) % d0) / d0 - (GPH[pn] || 0) + (GPH[name] || 0); next.time = (ph - Math.floor(ph)) * next.getClip().duration; }
  if (once) { next.setLoop(T.LoopOnce, 1); next.clampWhenFinished = true; } else next.setLoop(T.LoopRepeat, Infinity);
  // Round 16: inertialization between locomotion/idle states: switch at once, then decay the pose offset
  // (old pose - new pose) to zero over ~0.24 s. No two-clip average, so no mushy mid-blend poses or foot slide.
  const INL = /^(idle|(ual_|cmu_|mx_)?(walk|run|sprint|jog|back|side|side_m|strafe_l|strafe_r)|slide_[lr])$/;
  if (INERT && !once && prev && prev !== next && h.st && INL.test(name) && INL.test(prev.getClip().name)) {
    for(const a of from.keys()) if(a!==next)a.stop();
    next.setEffectiveWeight(1);h.poseBlend=null;
    h.inert = { t: 0, T: Math.max(.2, fade * .8), off: null };
  } else if (prev && prev !== next) {
    // The visible pose includes any live inertial offset, not just mixer
    // clip weights. Let the old offset finish decaying across this blend.
    h.poseBlend=startPoseBlend(next,from,fade);
  }
  next.play(); h.current = next;
}

const mix = (a,b,t)=>a+(b-a)*t;
export function poseAthlete(a, p, g, i, dt, ballAt) {
  let resetRecovery=false;
  if (SKIN_BAD && a.hooper) skinFallback(a);
  if (!a.hooper) poseV5(a, p, g, i, dt, ballAt);
  else {
    // Round 4: the v5 body is hidden under the hooper, so only do v5's placement
    // (smoothing, facing, jump, shadow) and skip its per-vertex body deformation.
    const teleport = a.drawX == null || Math.hypot(p.x - a.drawX, p.z - a.drawZ) > 1.3;
    resetRecovery=teleport;
    const f = teleport ? 1 : 1 - Math.exp(-37 * dt);
    a.drawX = (a.drawX ?? p.x) + (p.x - (a.drawX ?? p.x)) * f; a.drawZ = (a.drawZ ?? p.z) + (p.z - (a.drawZ ?? p.z)) * f;
    const y0 = a.yaw ?? p.face, dy = Math.atan2(Math.sin(p.face - y0), Math.cos(p.face - y0));
    // Round 8: body turns at a human rate (~0.07 s time constant, max 12 rad/s) instead of snapping at 37/s.
    // Round 18: critically damped yaw (spring w = 18/s, max 10 rad/s): turns ease in and out, no one-frame snap
    if (teleport || SNAPYAW) { a.yaw = teleport ? p.face : y0 + cl(dy * (1 - Math.exp(-14 * dt)), -12 * dt, 12 * dt); a.yawV = 0; }
    else { const w = 18, hdt = Math.min(dt, .05); a.yawV = cl((a.yawV || 0) + (w * w * dy - 2 * w * (a.yawV || 0)) * hdt, -7.5, 7.5); a.yaw = y0 + a.yawV * hdt; }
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
  const act = skinnedShotAction(h,p,speed,resetRecovery);
  const recovering=!!h.recoveredShot;
  const liveFootwork=!!(g.motionV6&&g.match&&!p.apron&&
    ['live','match defense','team pass','rebound'].includes(g.mode));
  const guardGait=liveFootwork&&g.team!==team&&['stance','close','slide','back'].includes(p.gait)?p.gait:null;
  if(liveFootwork){h.back=0;h.sliding=0;}
  let want = 'idle', once = false;
  const has = n => !!h.actions[n]; const CROSS_T = .34;
  const shotSource=act?.sourceAction??act;
  if(!act||h.crossPullSource!==shotSource&&(!p.moveShot||p.moveShot.plan!==h.crossPullPlan)){
    h.crossPullSource=h.crossPullPlan=null;
  }
  const charge=g.charge?.i===i?g.charge:null;
  if(shotSource&&charge?.linkedGather)
    h.crossPullPlan=p.moveShot?.plan;
  if(h.crossPullPlan&&p.moveShot?.plan===h.crossPullPlan)h.crossPullSource=shotSource;
  // The gameplay sign is a local X direction. Native takes use anatomical
  // names; positive court-local X is the left shoulder on this rig.
  const linkedPull=!!h.crossPullSource;
  const linkedFinish=!!act?.motionHand&&/layup|dunk/.test(act.kind);
  const linkedJumper=!!charge?.linkedJumper||!!act?.motionRelease;
  const L = (linkedPull||linkedFinish||linkedJumper ? (act?.motionHand??p.hand) > 0 : p.hand < 0) ? '_l' : '';
  let scrub = null;
  const rebuild=chooseGuardCapture(g,i,h.guardRebuildFit);
  const guardTake=rebuild?null:chooseGuardCapture(g,i,h.guardFit);
  if(rebuild){
    want=rebuild.clip.replace(GUARD_TAKE,GUARD_REBUILD);scrub=rebuild.time;
    // Retimed to simulation release, not a second motion or ball clock.
    h.shot??={};h.shot.s=scrub;h.shot.hold=!!act&&!act.released;
  }else if (act && /jumper|pull-up|layup|dunk|free throw/.test(act.kind)) {
    const k = /dunk/.test(act.kind) ? 'dunk' : /layup/.test(act.kind) ? 'lay' : 'jump';
    // Stage 1: Rohr mocap shots. Jumpers from 3-point range use the three-point take; free throws the FT take (knee dip).
    const rk = k !== 'jump' ? 'rk_' + k : /free throw/.test(act.kind) ? 'rk_ft' : Math.hypot(p.x, p.z - ((p.z > COURT_MIRROR / 2) ? COURT_MIRROR + 5.25 : -5.25)) >= 6.75 ? 'rk_three' : 'rk_jump';
    const rkN = has(rk + L) ? rk + L : has(rk) ? rk : null;
    want = rkN || (has('bb_' + k + L) ? 'bb_' + k + L : has('bb_' + k) ? 'bb_' + k : 'jump');
    if (rkN) scrub = shotScrub(h.shot ??= {}, act, RK_EV[rk], dt);
    else if (want !== 'jump') {
      // sync the mocap to v5's shot: release moment of the clip lands on v5's release.
      const ev = k === 'dunk' ? { rel: .88, start: 0 } : k === 'lay' ? { rel: 1.23, start: .2 } : { rel: .70, start: 0 };
      scrub = shotScrub(h.shot ??= {}, act, ev, dt); // round 18: forward-only, ball leaves at the clip's release frame
    }
  }  else if (p.tipReach || p.tipCrouch) want = 'idle'; // round 19: jump ball = straight vertical jump, legs together (no splayed jump clip)
  else if (p.jump > .08 && g.team !== team && has('rk_block')) { want = 'rk_block'; scrub = Math.min(h.actions.rk_block.getClip().duration, Math.max(0, p.vy != null ? .66 - p.vy / 9.81 : .3)); } // Stage 1: Rohr shot block; clip apex ~.66 s
  else if (p.jump > .08) want = 'jump';
  else if (p.passPose && !act && has('rk_pass')) { want = p.hand < 0 && has('rk_pass_l') ? 'rk_pass_l' : 'rk_pass'; scrub = Math.min(h.actions[want].getClip().duration, p.passPose.age * (h.actions[want].getClip().duration / .46)); } // Stage 1: Rohr chest pass
  else if (p.cross > .02) {
    // v5 flips p.hand when the crossover starts, so the hand it came from is -p.hand.
    const from = p.hand < 0 ? 1 : -1, dir = from > 0 ? 'rl' : 'lr';
    const kind = p.crossKind || p.move?.kind || 'cross';
    // Stage 1: Rohr mocap per crossover variety (front crossover, behind the back, between the legs); hesi / spin / step-back use the front take.
    const rk = kind === 'btb' ? 'rk_btb_' + dir : kind === 'btl' ? 'rk_btl_' + dir : 'rk_xo_' + dir;
    const xo = has(rk) ? rk : p.hand < 0 ? 'bb_xo' : 'bb_xo_l';
    if (has(xo)) { want = xo; scrub = Math.max(0, Math.min(1, 1 - p.cross / (p.crossDur || CROSS_T))) * h.actions[xo].getClip().duration; }
    else want = p.hand < 0 ? 'dribble_l' : 'dribble';
  }
  else if(guardGait){
    if(guardGait==='stance')want=has('rk_def')?'rk_def':'idle';
    else if(guardGait==='close')want=speed>2.03?'run':'walk';
    else if(guardGait==='back'){want=speed>2.45?'run':'walk';h.back=1;h.backV=speed;}
    else{
      const y=a.yaw??p.face,side=p.vx*Math.cos(y)-p.vz*Math.sin(y);
      if(Math.abs(side)>.25)h.slideR=(side>0)===((GDIR.slide_r??-1)>0);
      want=h.slideR&&has('slide_r')?'slide_r':'slide_l';
      h.sliding=1;h.slideV=Math.abs(side);
    }
  }
  else if (!liveFootwork&&g.team !== team && (p.guard > .05 || speed > .6) && speed < 3.4) {
    // Round 6: shuffle toward the side we are travelling (v2's rule: velS >= 0 -> slide_r), with hysteresis.
    const sy0 = Math.sin(a.yaw ?? p.face), cy0 = Math.cos(a.yaw ?? p.face);
    const vr0 = (p.vx || 0) * cy0 - (p.vz || 0) * sy0;
    const vf0 = (p.vx || 0) * sy0 + (p.vz || 0) * cy0;
    // Round 10a: retreating straight back = backpedal (locomotion clip played in reverse), lateral = slide.
    h.back = vf0 < -.6 && -vf0 > Math.abs(vr0) * 1.2 ? 1 : h.back && vf0 < -.3 && -vf0 > Math.abs(vr0) * .8 ? 1 : 0;
    if (h.back) { want = speed > 2.6 ? 'run' : 'walk'; h.backV = -vf0; }
    else if (speed < .45 && p.guard > .05 && has('rk_def')) { want = 'rk_def'; h.sliding = 0; } // Stage 1: Rohr defensive stance when set and not moving
    else {
    // Round 21: pick the slide whose cycle really travels our way (GDIR, measured at load: slide_r travels model -x),
    // the old vr0 > 0 rule played it backwards, so the feet swept with the body (2x skating).
    if (Math.abs(vr0) > .25) h.slideR = (vr0 > 0) === ((GDIR.slide_r ?? -1) > 0);
    want = h.slideR && has('slide_r') ? 'slide_r' : 'slide_l';
    h.sliding = 1; h.slideV = Math.abs(vr0);
    }
  }
  // Round 11: gait thresholds with hysteresis (no flicker between clips) and a jog band so walk never plays at 2x.
  else if (usesSprintClip(speed, h.gait, p.sprintIntent)) want = 'sprint';
  else if (speed > (h.gait === 'run' || h.gait === 'sprint' ? 1.45 : 1.9)) want = 'run';
  else if (speed > (h.gait === 'idle' ? .45 : .25)) want = onBall && speed < (h.gait === 'walk' ? .55 : .75) ? dribClip(has, p) : 'walk'; // round 19: a moving dribbler walks (the Rohr dribble is a standing take: legs slid)
  else if (onBall) want = dribClip(has, p);
  // Round 20a: offense retreats too. Moving against the hips (a reversal held by the sim) = backpedal / retreat dribble
  // (reversed locomotion) instead of the body spinning round.
  if (g.team === team) {
    if (!act && (want === 'run' || want === 'walk')) {
      const sy0 = Math.sin(a.yaw ?? p.face), cy0 = Math.cos(a.yaw ?? p.face), vr0 = (p.vx || 0) * cy0 - (p.vz || 0) * sy0, vf0 = (p.vx || 0) * sy0 + (p.vz || 0) * cy0;
      h.back = vf0 < -.5 && -vf0 > Math.abs(vr0) * 1.1 ? 1 : h.back && vf0 < -.25 && -vf0 > Math.abs(vr0) * .8 ? 1 : 0;
      if (h.back) { want = speed > 2.6 ? 'run' : 'walk'; h.backV = -vf0; }
    } else h.back = 0;
  }
  // Round 15: step-turns. Turning on the spot plays a short stepping cycle instead of a turret rotation.
  { const y = a.yaw ?? p.face; let dy = y - (h.pyaw ?? y); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); h.pyaw = y;
    h.turn = (h.turn || 0) + ((dt > 0 ? dy / dt : 0) - (h.turn || 0)) * (1 - Math.exp(-10 * dt)); }
  h.stepTurn = want === 'idle' && Math.abs(h.turn) > 1.5 && has('walk');
  if (h.stepTurn) want = 'walk';
  // Round 7: touchdown starts a 0.32 s knee-bend absorb (the old landT path never fired).
  if (h.wasAir && p.jump <= .05) h.landT = .32;
  if (h.landT > 0) h.landT -= dt;
  h.wasAir = p.jump > .08;
  const sliding = want === 'slide_l' || want === 'slide_r';
  const loco = w => w === 'walk' || w === 'run' || w === 'sprint';
  // longer, eased fades between locomotion states and into/out of a stop (was a flat .16 s pop)
  // Round 15: about half the players run on the UAL mocap cycles (different stride, arm carriage and bounce).
  const useUal = (UALALL || (i * 7 + 3) % 10 < 5) && !h.back && !h.stepTurn && UALMAP[want] && has(UALMAP[want]);
  // Round 17: Mixamo cycles drive jog/run/sprint and the defensive slides (strafes). Backpedal keeps the
  // reversed native run/walk (no Mixamo backpedal take). A clip listed in MIXBAD falls back to the native gait.
  let mo = null;
  const ok = n => has(n) && !MIXBAD.has(n);
  if (!useUal && !h.stepTurn && !h.back) {
    if ((want === 'slide_r' || want === 'slide_l') && ok('mx_strafe_l') && ok('mx_strafe_r')) { const r = GDIR.mx_strafe_r === (GDIR.slide_r ?? -1) ? 'mx_strafe_r' : 'mx_strafe_l'; mo = want === 'slide_r' ? r : (r === 'mx_strafe_r' ? 'mx_strafe_l' : 'mx_strafe_r'); }
    else if (want === 'run' && ok('mx_jog')) { h.mxFast = ok('mx_run') && speed > (h.mxFast ? 3.2 : 3.6); mo = h.mxFast ? 'mx_run' : 'mx_jog'; }
    else if (want === 'sprint' && ok('mx_sprint')) mo = 'mx_sprint';
  }
  const clipW = useUal ? UALMAP[want] : mo || want;
  const leavingShot=recovering&&/^(bb_|rk_)(jump|three|lay|dunk|ft)/.test(h.current?.getClip().name||'');
  const leavingRebuild=h.current?.getClip().name.startsWith(GUARD_REBUILD)&&!rebuild;
  play(h, clipW, rebuild ? .14 : leavingRebuild ? .19 : leavingShot ? .14 : isMocapClip(clipW) && /slide|strafe|rk_def/.test(h.current?.getClip().name || '') ? .4 : /^rk_(xo|btb|btl)/.test(clipW) || /^rk_(xo|btb|btl)/.test(h.current?.getClip().name || '') ? .22 : isMocapClip(clipW) ? .26 : clipW.startsWith('bb_') && !clipW.startsWith('bb_xo') ? .3 : loco(want) && loco(h.gait) ? .3 : (want === 'idle' && loco(h.gait)) || (loco(want) && h.gait === 'idle') ? .34 : .2);
  h.gait = loco(want) || want === 'idle' ? want : 'other';
  const cur = h.current;
  if (cur) {
    // Round 8: playback = ground speed / the clip's own foot speed (measured at load), so planted feet don't skate.
    const v0 = GAIT[clipW] ?? GAIT[want];
    if (h.back && (want === 'run' || want === 'walk')) cur.timeScale = -cl(h.backV / v0 * 1.15, .25, 2.2);
    else if (h.stepTurn) cur.timeScale = cl(Math.abs(h.turn) * .4, .6, 1.3);
    else if (want === 'run' || want === 'sprint' || want === 'walk') cur.timeScale = cl(speed / v0 * (h.var?.cad ?? 1), .22, 1.8); // round 21: slow walks no longer skate (min .4 -> .22) // round 17: v0 of a mixamo clip = its own foot speed (in-place takes) // round 11: wider match range = less foot skate
    else if (/^rk_drib/.test(want)) cur.timeScale = 1.45; // round 21: the Rohr take bounces every 0.9 s; NBA live dribble ~0.55-0.65 s
    else cur.timeScale = sliding ? cl(Math.max(h.slideV, speed * .85) / v0, .35, 2.2) : 1; // round 21: diagonal slides sweep at the full ground speed
  }
  // three's mixer skips writing a bone whose track value did not change, so undo last frame's layers first
  // Round 16: restore the clean clip pose (s.lc, before inertialization) — the mixer skips bones whose value it
  // already wrote, so restoring an offset pose would compound the inertialization offset frame after frame.
  if (h.st) { const s = h.st, src = s.lc || s.lq; for (let k = 0; k < s.lb.length; k++) s.lb[k].quaternion.copy(src[k]); s.hips.position.copy(s.hc || s.hp); }
  // Restore candidate-only joints too: Three can skip reapplying an
  // unchanged sample after the last frame's presentation correction.
  if(h.guardTracks&&!h.guardJoints){
    h.guardJoints=new Map(h.bones.map(b=>[b.name,b]));
    const managed=new Set(h.st?.lb??[]);
    h.captureClean=h.guardTracks[GUARD_TAKE].map(([name])=>h.guardJoints.get(name))
      .filter(b=>!managed.has(b)).map(b=>[b,b.quaternion.clone()]);
  }
  for(const [b,q] of h.captureClean??[])b.quaternion.copy(q);
  // Fade time and authored pose time are independent clocks.
  stepPose(h,dt,scrub);
  for(const [b,q] of h.captureClean??[])q.copy(b.quaternion);
  if (h.st) { const s = h.st; s.lc ??= s.lb.map(b => b.quaternion.clone()); s.hc ??= s.hips.position.clone(); for (let k = 0; k < s.lb.length; k++) s.lc[k].copy(s.lb[k].quaternion); s.hc.copy(s.hips.position); }
  if (h.inert && h.st) inertialize(h, dt);
  const guardWeight=guardTake ? applyGuardReference(h,guardTake,g.time-g.drill.crossAt) : 0;
  if (/strafe/.test(h.current?.getClip().name || '')) trunkLimit(h, .24); // round 17: the Mixamo strafe walk sways ~25 deg; cap the side bend
  if (h.st) { const s = h.st; for (let k = 0; k < s.lb.length; k++) s.lq[k].copy(s.lb[k].quaternion); s.hp.copy(s.hips.position); }
  if(!rebuild)followThrough(h, act, want, dt);
  let bend = 0; // target knee-bend (rad at the hip) for the athletic stance layer
  if (p.tipCrouch && p.jump <= .05) bend = .5; // round 18: centers square up in a crouch for the jump ball
  else if (!act && p.jump <= .05 && !(p.cross > .02)) {
    if (guardGait) bend = guardGait==='stance'?.30:guardGait==='close'?.31:guardGait==='back'?.34:.32;
    else if (sliding) bend = .4; // low slide stance
    else if (want === 'dribble' || want === 'dribble_l' || g.motionV6&&/^rk_drib/.test(want)) bend = .36;
    else if (g.team !== team && (p.guard > .05 || p.handUp)) bend = .5;
    else if (want === 'idle') bend = .12;
    else if (loco(want)) bend = .05 + .08 * cl((speed - 1.5) / 4, 0, 1); // round 15: knees and hips sink with speed
  }
  else if (!act && p.jump > .001 && p.jump < .14 && (p.vy || 0) > 0) bend = .42 * (1 - p.jump / .14); // round 15: push-off from a gathered crouch
  stance(h, rebuild?0:bend, dt);
  // life() adds posture to this frame's root. A driven capture must
  // start from a fresh root too, rather than adding to yesterday's tilt.
  if(rebuild)h.model.rotation.set(0,0,0);
  else lean(h, a, p, g, dt, speed, sliding, !!act || p.jump > .05 || p.cross > .02 || /^(bb_|rk_)/.test(h.current?.getClip().name || ''));
  life(h, a, p, g, i, dt, speed, want, act, ballAt);
  const armMode = rebuild ? '' : p.tipReach ? 'tip' : !act && p.jump > .05 && g.team !== team ? 'contest' : !act && p.handUp && g.team !== team && p.jump <= .05 && !h.back && (!liveFootwork||speed<1.45) ? 'handup' : act || p.jump > .05 || p.cross > .02 || onBall ? '' : (want === 'walk' || want === 'run' || want === 'sprint') ? want : (sliding || guardGait==='stance' || (g.team !== team && p.guard > .05)) ? 'guard' : want === 'idle' ? 'idle' : '';
  if (QAON) h.qa = { act: act?.kind || '', want, clip: h.current?.getClip()?.name ?? null, armMode, onBall, cross: (p.cross || 0) > .02, jump: +(p.jump || 0).toFixed(2), handUp: !!p.handUp, guard: (p.guard || 0) > .05, def: g.team !== team, pass: g.pass ? (g.pass.from === i ? 'from' : g.pass.to === i ? 'to' : '') : '', mode: g.mode, tip: !!g.match?.tip };
  const plantedGame=liveFootwork&&FOOTLOCK&&!rebuild&&!act&&!p.jump&&!p.moveShot&&!p.finishFlow&&!(p.cross>.02);
  const scoop=p.controlCatch?.kind==='floor scoop'?p.controlCatch:null;
  const reachScoop=plantedGame&&(!!scoop||g.mode==='rebound'&&p.scoopPrep>.005);
  const scoopLoad=reachScoop?(scoop?1-ss(.04,SCOOP_RISE,scoop.age):ss(0,1,p.scoopPrep)):0;
  if(plantedGame)livePelvis(h,a,dt,speed,guardGait);
  if(scoopLoad>.001)scoopBody(h,a,scoopLoad);
  armsAndFeet(h, a, p, dt, armMode,plantedGame);
  if (p.tipReach && typeof ballAt === 'function' && h.st?.armRig) tipContact(h, a, p, g, ballAt, dt); // round 19: reaching hand meets the toss
  // Keep the low planted shoe through the beginning of a moving shot.
  // Let the capture take over as soon as the actual takeoff starts.
  const groundedPull = !linkedPull && !!p.moveShot && p.moveShot.age < p.moveShot.plan.takeoffAt;
  const captureSupport=!!rebuild&&p.jump<.012&&(p.vy??0)<=.10;
  if(!plantedGame)h.courtFeet=h.groundHip=null;
  if(!plantedGame)footLock(h, a, p, dt, captureSupport||!act && !(p.jump > .05) && !p.moveShot && !p.finishFlow && !/^(bb_|rk_(?!drib))/.test(h.current?.getClip().name || ''), groundedPull); // standing dribble also locks feet
  kneeLimit(h); // round 17: hinge limit, no hyperextended knees after blending/inertialization
  // Round 18: arm joint limits on every pose; then no bone turns faster than RATE_MAX from the last shown pose
  // (clip switches, layer on/off, IK release can't pop), limits again, then the ball-hand IK (itself limited).
  const AR = h.st?.armRig;
  const liveDribbling=g.motionV6&&['live','match defense'].includes(g.mode)&&onBall&&!act&&!p.controlCatch&&!p.pivotFake;
  if (AR) for (const S of AR.sides) if (S.lim) limitArm(S, S.chestF);
  ballContact(h, a, p, g, i, team, act, ballAt, dt);
  rimHang(h, a, p, act, dt);
  if (h.st && !NORATE && h.st.rl) {
    // The hand solve above is already constrained. Clamping it again
    // after the final blend can cause an elbow-plane flip in one frame.
    if((h.moveHandGrace>0||linkedPull||linkedJumper||liveDribbling||h.pullRecover>0)&&AR) {
      rateLimit(h.st.lb,h.st.rl,dt,h.rateMax||RATE_MAX,false);
      const arm=AR.sides.flatMap(S=>[S.sh,S.el,S.hd]),prev=arm.map(b=>h.st.rl[h.st.lb.indexOf(b)]);
      // Dampen the short, rapid wrist/elbow reversals that can survive
      // a speed cap when the reach and clip disagree about the next pose.
      const k=1-Math.exp(-Math.min(dt,.05)/.029);
      arm.forEach((b,i)=>{if(prev[i])b.quaternion.copy(prev[i].clone().slerp(b.quaternion,k));});
      rateLimit(arm,prev,dt,10,false);
    } else {
      rateLimit(h.st.lb,h.st.rl,dt,h.rateMax||RATE_MAX,false);
      if(AR)for(const S of AR.sides)if(S.lim)limitArm(S,S.chestF);
    }
    if(a.ballOverride&&a.ballFix){h.model.updateMatrixWorld(true);a.ballFix();}
  }
  if(plantedGame) groundLiveFeet(h,a,p,dt,guardGait??(speed>.55?'run':'idle'));
  if(reachScoop&&AR&&typeof ballAt==='function')scoopHands(h,AR,p,ballAt(g),a.yaw,scoop);
  if((linkedPull||linkedFinish||linkedJumper)&&charge&&AR&&typeof ballAt==='function'&&!rebuild&&tutorialGripEnabled(g)){
    const b=ballAt(g);
    if(b){
      const yaw=linkedJumper&&!linkedPull?p.face:a.yaw;
      const grip=(linkedFinish?finishGripTargets:gripTargets)(new T.Vector3(b.x,b.y,b.z),yaw,p.hand,gatherEntry(charge),charge.t/charge.look.target,charge.look.kind);
      const lead=AR.sides.find(S=>S.sg===p.hand);
      if(g.motionV6&&g.match){
        const spatial=new T.Vector3(b.x,b.y,b.z),entry=gatherEntry(charge);
        const n=ss(.42,.92,charge.t/charge.look.target);
        const roll=linkedFinish&&charge.look.kind==='dunk';
        const forced=new T.Vector3(Math.sin(yaw)*(.82-.45*n),roll?.53-.62*n:.50+.40*n,Math.cos(yaw)*(.82-.45*n));
        const sample=gatherBounce(charge);
        const incoming=p.cross>.001||charge.dribble?.crossPlan&&charge.t<charge.dribble.cross;
        for(const S of AR.sides){
          const primary=S===lead;
          const pre=dribbleGripTarget(S,p,spatial,a.yaw,a.root.position,sample,!!incoming);
          const caught=primary?grip.shootWeight:(grip.guideWeight+(grip.guidePeel??0));
          const outgoing=pre.gain*(1-ss(0,.82,entry));
          const sum=outgoing+caught;
          if(sum<.002)continue;
          const blend=caught/sum;
          const hand=pre.knuckle.lerp(primary?grip.shoot:grip.guide,blend);
          const pole=pre.pole.lerp(primary?grip.shootPole:grip.guidePole,blend);
          const direction=primary&&!linkedFinish?pre.wrist.lerp(forced,blend):null;
          // Hand the last part of the blend to the authored shot and
          // exact contact constraint; the wrist never plays catch-up
          // after the ball is already held.
          solveGrip(S,hand,pole,Math.min(1,sum),true,direction,dt);
          const seat=ss(.53,.96,entry);
          if(seat>.0001&&linkedFinish){
            if(primary)meetBallSurface(S,spatial,grip.shoot,grip.shootPole,seat*caught);
            else solveGrip(S,grip.guide,grip.guidePole,seat*caught);
          }else if(seat>.0001&&linkedPull&&primary)
            solveGrip(S,grip.shoot,grip.shootPole,seat*caught);
        }
      }else{
        if(linkedFinish)meetBallSurface(lead,new T.Vector3(b.x,b.y,b.z),grip.shoot,grip.shootPole,grip.shootWeight);
        else solveGrip(lead,grip.shoot,grip.shootPole,grip.shootWeight);
        solveGrip(AR.sides.find(S=>S.sg!==p.hand),grip.guide,grip.guidePole,grip.guideWeight+(grip.guidePeel??0));
      }
    }
  }
  // Keep the guide hand in its own shoulder lane after the ball has left.
  // Fade this one-sided constraint before the landing-to-run handoff.
  if((linkedPull||linkedJumper)&&act?.released&&AR&&!rebuild&&tutorialGripEnabled(g)){
    const shooting=AR.sides.find(S=>S.sg===p.hand),guiding=AR.sides.find(S=>S.sg!==p.hand);
    if(act.motionRelease&&act.age<.16&&shooting?.mid){
      const mark=act.motionRelease,yaw=mark.yaw,ball=new T.Vector3(mark.ball.x,mark.ball.y,mark.ball.z);
      const grip=gripTargets(ball,yaw,p.hand,1,1);
      // Finish through the spot the shot actually left, then let the
      // authored wrist fold/arm lower take over rather than chasing flight.
      const n=ss(0,.085,act.age);
      grip.shoot.add(new T.Vector3(Math.sin(yaw)*.096,.044,Math.cos(yaw)*.096).multiplyScalar(n));
      solveGrip(shooting,grip.shoot,grip.shootPole,1-ss(.022,.16,act.age),true,new T.Vector3(Math.sin(yaw)*(.37+.47*n),.90-.91*n,Math.cos(yaw)*(.37+.47*n)));
    }
    if(shooting?.mid&&guiding?.mid){
      const side=new T.Vector3(Math.cos(a.yaw)*guiding.sg,0,-Math.sin(a.yaw)*guiding.sg);
      const actual=guiding.mid.getWorldPosition(new T.Vector3());
      const gap=actual.clone().sub(shooting.mid.getWorldPosition(new T.Vector3())).dot(side);
      const shift=cl(.205-gap,0,.34);
      const target=actual.clone().addScaledVector(side,shift);
      target.y-=shift*.45;
      solveGrip(guiding,target,side.clone().add(new T.Vector3(0,-.67,0)),.97*(1-ss(.12,.34,act.age))*ss(.006,.045,act.age));
    }
  }
  if(liveDribbling&&AR&&typeof ballAt==='function')
    dribbleContact(AR,p,ballAt(g),a.yaw,a.root.position,dribbleSample(p,g.time),dt);
  // Apply the toe pivot after bone-rate limits; otherwise they unplant it.
  if(rebuild)fitGuardPlant(h,g.time-g.drill.crossAt,captureSupport);
  else h.rebuildPlant=null;
  h.pullRecover=linkedPull?.34:Math.max(0,(h.pullRecover??0)-dt);
  if(linkedPull&&!rebuild&&p.moveShot)fitPullupSupport(h,p.moveShot,p.hand);
  else h.pullSupport=null;
  if(AR&&g.motionV6&&g.match)for(const S of AR.sides){
    if((onBall||act)&&S.mid)S.gripTravel=S.mid.getWorldPosition(new T.Vector3()).sub(S.sh.getWorldPosition(new T.Vector3()));
    else S.gripTravel=S.gripPlane=null;
  }
  a.ballFix = null;
  if (h.st) storePose(h.st.lb, h.st.rl ??= []);
  if (QAON && h.qa) { // round 18 QA: shot clip time, ball-in-hands flag and the drawn ball's gap to the nearest palm
    h.qa.scrub = h.shot?.s ?? null; h.qa.hold = !!(act && h.shot?.hold); h.qa.ballGap = null;
    const A2 = h.st?.armRig; if (a.ballOverride && A2) { h.model.updateMatrixWorld(true); let m = 9; for (const S of A2.sides) { const pc = S.hd.getWorldPosition(new T.Vector3()).add(palmOffset(S)); m = Math.min(m, pc.distanceTo(a.ballOverride)); } h.qa.ballGap = +(m - BR).toFixed(3); h.qa.ball = [a.ballOverride.x, a.ballOverride.y, a.ballOverride.z]; }
    h.qa.hang = +(h.hangW || 0).toFixed(2);
    h.qa.rebuild = rebuild ? {name:clipW,time:rebuild.time,weight:h.current.getEffectiveWeight()} : null;
    h.qa.capture = guardWeight > 0 ? {name:guardTake.clip,time:guardTake.time,weight:guardWeight} : null;
    h.model.userData.motionQA = h.qa;
  }
  placeNumbers(h, a);
  // bone-scale reset: clips never carry scale, but keep every bone at its bind scale.
  for (const b of h.bones) if (b.scale.x !== 1 || b.scale.y !== 1 || b.scale.z !== 1) b.scale.set(1, 1, 1);
  // v2 v4d4 fix: renormalize bone rotations so non-unit quaternions can't inflate limbs.
  for (const b of h.bones) b.quaternion.normalize();
}

// Keep live locomotion feet, sim-owned root and the existing ball IK.
// One continuous upper-body sample feeds both mirrored sides.
function applyGuardReference(h,take,elapsed){
 const amount=guardCaptureEnvelope(elapsed);
 if(!amount)return 0;
 const q=new T.Quaternion();
 for(const [name,sample] of h.guardTracks[take.clip]){
  const b=h.guardJoints.get(name);
  const scale=/Spine|Neck|Head/.test(name)?.28:.58;
  q.fromArray(sample.evaluate(take.time)).normalize();
  b.quaternion.slerp(q,amount*scale);
 }
 return amount;
}

export { setBenchmarkSkin } from './athlete.mjs';
// remember roster index for hair variety
const origCreate = createAthlete;
let counter = 0;
export function createAthleteIndexed(scene, away, number) { const a = origCreate(scene, away, number); return a; }

// Round 6: athletic movement layer. Small model-root tilt plus a spine bend on top of whatever clip is
// playing: forward lean scaled by speed, lean into accel/brakes/turns, a short plant on stops and
// reversals, and a low shuffle stance for defensive slides. No assets, a few multiplies per player.
const _q = new T.Quaternion(), _q2 = new T.Quaternion();
const cl = (x, lo, hi) => x < lo ? lo : x > hi ? hi : x;
const ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function lean(h, a, p, g, dt, speed, sliding, busy) {
  if (!(dt > 0)) return;
  let f = h.fx;
  if (!f) {
    // spine bones and their pitch (model X) / roll (model Z) axes in the parent's frame, taken once
    f = h.fx = { px: p.vx || 0, pz: p.vz || 0, ax: 0, az: 0, pitch: 0, roll: 0, crouch: 0, plant: 0, hx: 0, hz: 0, hs: 0, sp: [] };
    h.model.updateMatrixWorld(true);
    const mq = h.model.getWorldQuaternion(_q2).invert();
    for (const n of ['mixamorigSpine1', 'mixamorigSpine2']) {
      const b = h.bones.find(o => o.name === n); if (!b || !b.parent) continue;
      const pq = b.parent.getWorldQuaternion(_q).premultiply(mq).invert();
      f.sp.push({ b, x: new T.Vector3(1, 0, 0).applyQuaternion(pq), z: new T.Vector3(0, 0, 1).applyQuaternion(pq) });
    }
  }
  const vx = p.vx || 0, vz = p.vz || 0, yaw = a.yaw ?? p.face, sy = Math.sin(yaw), cy = Math.cos(yaw);
  const k = 1 - Math.exp(-12 * dt);
  f.ax += (cl((vx - f.px) / dt, -16, 16) - f.ax) * k; f.az += (cl((vz - f.pz) / dt, -16, 16) - f.az) * k;
  const vf = vx * sy + vz * cy, vr = vx * cy - vz * sy, af = f.ax * sy + f.az * cy, ar = f.ax * cy - f.az * sy;
  f.plant *= Math.exp(-dt / .22);
  // plant: a quick stop or a reversal at speed
  if (speed > 1 && f.hs > 2.6 && (vx * f.hx + vz * f.hz) / speed < -.2) f.plant = 1;
  else if (speed < .8 && f.hs > 3.2) f.plant = Math.max(f.plant, .8);
  if (speed > 2.2) { f.hx = vx / speed; f.hz = vz / speed; }
  f.hs += (speed - f.hs) * (speed > f.hs ? 1 : 1 - Math.exp(-5 * dt)); // fast attack, slow release
  f.px = vx; f.pz = vz;
  let pitch = 0, roll = 0, crouch = 0;
  if (!busy) {
    pitch = cl(.05 * Math.max(0, vf - 2), 0, .22) + cl(.011 * af, -.14, .1);
    roll = cl(.011 * ar * cl(speed / 4, .3, 1), -.14, .14);
    crouch = f.plant * .16;
    if (sliding) { crouch += .12; pitch = -.03; roll = cl(.025 * vr, -.07, .07); }
  }
  const k2 = 1 - Math.exp(-(busy ? 20 : 13) * dt);
  f.pitch += (pitch - f.pitch) * k2; f.roll += (roll - f.roll) * k2; f.crouch += (crouch - f.crouch) * k2;
  // 55% of the tilt on the root, the rest bends the spine (pitch forward = +X, roll toward +X = -Z)
  h.model.userData.fx = f; h.model.userData.slide = sliding ? (h.slideR ? 'R' : 'L') : '';
  h.model.rotation.set(f.pitch * .55, 0, -f.roll * .55);
  const bp = f.pitch * .45 + f.crouch, br = f.roll * .45;
  // Round 10a: shoulders counter-rotate against the hips with the stride (twist about the spine axis).
  const tw = busy || sliding ? 0 : cl((h.gph || 0) * cl(speed / 5, 0, 1) * .3, -.12, .12);
  f.tw = (f.tw || 0) + (tw - (f.tw || 0)) * (1 - Math.exp(-18 * dt));
  if (f.tw > .003 || f.tw < -.003) for (const s of f.sp) { s.y ??= new T.Vector3().crossVectors(s.z, s.x).normalize(); _q.setFromAxisAngle(s.y, f.tw * .5); s.b.quaternion.premultiply(_q); }
  if (bp > .004 || bp < -.004 || br > .004 || br < -.004) for (const s of f.sp) {
    _q.setFromAxisAngle(s.x, bp * .5); s.b.quaternion.premultiply(_q);
    if (br) { _q.setFromAxisAngle(s.z, -br * .5); s.b.quaternion.premultiply(_q); }
  }
}

// Round 15: life layer. Per-player gait variation (arm carriage, cadence, lean), head tracking the ball,
// idle breathing and weight shift. Bones touched here are restored every frame with the other layered bones.
const _lqa = new T.Quaternion(), _lqb = new T.Quaternion(), _lqc = new T.Quaternion(), _lv1 = new T.Vector3(), LUP = new T.Vector3(0, 1, 0), _lax = new T.Vector3();
function rotWorld(b, axis, ang) {
  if (!b || !b.parent || !(Math.abs(ang) > 1e-4)) return;
  b.parent.getWorldQuaternion(_lqa); _lqb.copy(_lqa).multiply(b.quaternion);
  _lqc.setFromAxisAngle(axis, ang); _lqb.premultiply(_lqc); b.quaternion.copy(_lqa.invert().multiply(_lqb));
}
function life(h, a, p, g, i, dt, speed, want, act, ballAt) {
  if (!(dt > 0) || /[?&]life=0/.test(location.search)) return;
  const v = h.var ??= (() => { const r = n => { const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    return { arm: .82 + .36 * r(1), cad: .94 + .12 * r(6), lean: (r(2) - .5) * .07, breath: 3.1 + 1.5 * r(3), ph: 6.283 * r(4), sway: 3 + 2.2 * r(5), hy: 0, hp: 0 }; })();
  const by = n => h.bones.find(o => o.name === n);
  h.nk ??= by('mixamorigNeck'); h.hdb ??= by('mixamorigHead'); h.sp2 ??= by('mixamorigSpine2');
  const yaw = a.yaw ?? p.face, t = g.time ?? 0;
  // per-player carriage: some run more upright, some lean in
  h.model.rotation.x += v.lean * cl(speed / 4, 0, 1);
  // idle life: breathing in the chest and a slow weight shift from foot to foot
  const still = speed < .45 && !act && !(p.jump > .05);
  v.idle = (v.idle || 0) + ((still ? 1 : 0) - (v.idle || 0)) * (1 - Math.exp(-3 * dt));
  if (v.idle > .02) {
    _lax.set(Math.cos(yaw), 0, -Math.sin(yaw));
    rotWorld(h.sp2, _lax, -.035 * v.idle * Math.sin(t * 6.283 / v.breath + v.ph));
    h.model.rotation.z += .022 * v.idle * Math.sin(t * 6.283 / v.sway + v.ph * 1.7);
  }
  // head tracks the ball (shooters and the dribbler keep their eyes up/on the rim: the clip owns the head then)
  const holder = holderOf(g), b = typeof ballAt === 'function' ? ballAt(g) : null;
  let ty = 0, tp = 0;
  if (b && !act && holder !== i && h.hdb) {
    h.hdb.getWorldPosition(_lv1);
    const dx = b.x - _lv1.x, dz = b.z - _lv1.z;
    let rel = Math.atan2(dx, dz) - yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const fade = cl((2.4 - Math.abs(rel)) / .5, 0, 1); // ball behind: turn the body, not the neck
    ty = cl(rel, -1.15, 1.15) * fade; tp = cl(Math.atan2(b.y - _lv1.y, Math.hypot(dx, dz)), -.45, .4) * fade;
  }
  const k = 1 - Math.exp(-7 * dt);
  v.hy += (ty - v.hy) * k; v.hp += (tp - v.hp) * k;
  if (Math.abs(v.hy) > .003 || Math.abs(v.hp) > .003) {
    rotWorld(h.nk, LUP, v.hy * .4); rotWorld(h.hdb, LUP, v.hy * .6);
    _lax.set(Math.cos(yaw + v.hy), 0, -Math.sin(yaw + v.hy));
    rotWorld(h.nk, _lax, -v.hp * .35); rotWorld(h.hdb, _lax, -v.hp * .65);
  }
}

export function hooperDebug() { return dressed.map(d => d.model.userData); }

// Round 7: athlete refinement. (1) Build: longer shins/thighs and forearms, wider shoulders via bone rest
// offsets (skin stretches smoothly, no new assets, no extra draw cost); feet stay on the floor.
// (2) Athletic stance: hip/knee/ankle bend layered on the clips: low dribble, defensive stance, landing absorb.
// (3) Shooting follow-through held ~0.45 s after release (arms freeze at the release+0.1 s pose, then fade).
const BUILD = { mixamorigLeftLeg: 1.06, mixamorigRightLeg: 1.06, mixamorigLeftFoot: 1.07, mixamorigRightFoot: 1.07,
  mixamorigLeftArm: 1.18, mixamorigRightArm: 1.18, mixamorigLeftForeArm: 1.04, mixamorigRightForeArm: 1.04, mixamorigLeftHand: 1.04, mixamorigRightHand: 1.04 };
const ARMS = ['Shoulder', 'Arm', 'ForeArm', 'Hand'].flatMap(n => ['mixamorigRight' + n, 'mixamorigLeft' + n]);
function athleticBuild(h) {
  const by = n => h.bones.find(o => o.name === n);
  const m = h.model; m.updateMatrixWorld(true);
  const mInv = m.matrixWorld.clone().invert();
  const mp = b => b.getWorldPosition(new T.Vector3()).applyMatrix4(mInv);
  const legLen = s => mp(by('mixamorig' + s + 'UpLeg')).distanceTo(mp(by('mixamorig' + s + 'Leg'))) + mp(by('mixamorig' + s + 'Leg')).distanceTo(mp(by('mixamorig' + s + 'Foot')));
  const hips = by('mixamorigHips'); if (!hips || !by('mixamorigLeftFoot')) return;
  const L0 = legLen('Left');
  if (!/[?&]build=0/.test(location.search)) for (const [n, k] of Object.entries(BUILD)) { const b = by(n); if (b) b.position.multiplyScalar(k); }
  m.updateMatrixWorld(true);
  const L1 = legLen('Left');
  // model-space down expressed in the hips' parent frame (not normalised: includes armature scale)
  const pm = mInv.clone().multiply(hips.parent.matrixWorld).invert();
  const n3 = new T.Matrix3().setFromMatrix4(pm);
  const down = new T.Vector3(0, -1, 0).applyMatrix3(n3);
  // pitch axis (model X) in each leg bone's parent frame, from the bind pose
  const ax = n => { const b = by(n); if (!b) return null; const q = b.parent.getWorldQuaternion(new T.Quaternion()).premultiply(m.getWorldQuaternion(new T.Quaternion()).invert()).invert(); return { b, x: new T.Vector3(1, 0, 0).applyQuaternion(q) }; };
  const legs = ['Left', 'Right'].map(s => ({ up: ax('mixamorig' + s + 'UpLeg'), kn: ax('mixamorig' + s + 'Leg'), ft: ax('mixamorig' + s + 'Foot') }));
  const arms = ARMS.map(by).filter(Boolean);
  const lb = [...new Set([...legs.flatMap(l => [l.up?.b, l.kn?.b, l.ft?.b]), by('mixamorigSpine1'), by('mixamorigSpine2'), by('mixamorigNeck'), by('mixamorigHead'), ...arms, hips].filter(Boolean))]; // round 18: + hips rotation (restored, inertialized, rate-limited like the rest)
  for(const l of legs)if(l.ft){
    l.floorY=l.ft.b.getWorldPosition(new T.Vector3()).y-m.getWorldPosition(new T.Vector3()).y;
    l.neutralFoot=l.ft.b.getWorldQuaternion(new T.Quaternion()).premultiply(m.getWorldQuaternion(new T.Quaternion()).invert());
  }
  h.st = { hips, hipBindY:hips.getWorldPosition(new T.Vector3()).y-m.getWorldPosition(new T.Vector3()).y, hp: hips.position.clone(), down, lift: L1 - L0, L: L1, legs, bend: 0, arms, lb, lq: lb.map(b => b.quaternion.clone()), lq0: lb.map(b => b.quaternion.clone()) };
}
const ARMLIM0 = typeof location !== 'undefined' && /[?&]armlim=0/.test(location.search);
const NORATE = typeof location !== 'undefined' && /[?&]rate=0/.test(location.search);
const RATE_MAX = 22; // rad/s (~1260 deg/s): above any arm swing / stride in the clips, below a pop
const SNAPYAW = typeof location !== 'undefined' && /[?&]yaw=0/.test(location.search);
const QAON = typeof location !== 'undefined' && /[?&]qa\b/.test(location.search);
const NOSTANCE = /[?&]stance=0/.test(location.search);
// Round 17: knee joint limit. Twist of the knee's local rotation (vs bind) about its hinge axis (model X in the
// thigh frame; +angle = flexion, as in stance()); a reversed bend past 2 deg is rotated back to straight.
const _kd = new T.Quaternion();
// Round 17: trunk roll limit (model Z): rotates Spine1 so the Spine1->Neck line leans at most mx rad sideways.
const _tv = new T.Vector3(), _tw = new T.Vector3(), _tq = new T.Quaternion(), _tq2 = new T.Quaternion(), _tm = new T.Matrix4();
function trunkLimit(h, mx) {
  const s = h.st; if (!s) return;
  s.tb ??= { sp: h.bones.find(o => o.name === 'mixamorigSpine1'), nk: h.bones.find(o => o.name === 'mixamorigNeck') };
  const sp = s.tb.sp, nk = s.tb.nk; if (!sp || !nk) return;
  h.model.updateMatrixWorld(true); _tm.copy(h.model.matrixWorld).invert();
  sp.getWorldPosition(_tv).applyMatrix4(_tm); nk.getWorldPosition(_tw).applyMatrix4(_tm); _tw.sub(_tv);
  const roll = Math.atan2(_tw.x, _tw.y), ex = roll - Math.max(-mx, Math.min(mx, roll)); if (Math.abs(ex) < 1e-3) return;
  // model Z in Spine1's parent frame; +angle about +Z turns +Y toward -X, so rotate by +ex to remove the excess
  sp.parent.getWorldQuaternion(_tq).premultiply(h.model.getWorldQuaternion(_tq2).invert()).invert();
  _tv.set(0, 0, 1).applyQuaternion(_tq); _tq.setFromAxisAngle(_tv, ex); sp.quaternion.premultiply(_tq);
}
function kneeLimit(h) {
  const s = h.st; if (!s || /[?&]kneelim=0/.test(location.search)) return;
  for (const l of s.legs) {
    const k = l.kn; if (!k) continue;
    k.r ??= s.lq0?.[s.lb.indexOf(k.b)] || k.b.quaternion.clone();
    _kd.copy(k.r).invert().premultiply(k.b.quaternion); // q * inv(rest): rotation in the parent frame
    const th = 2 * Math.atan2(_kd.x * k.x.x + _kd.y * k.x.y + _kd.z * k.x.z, _kd.w);
    if (th < -.035) { _kd.setFromAxisAngle(k.x, -th); k.b.quaternion.premultiply(_kd); }
  }
}
function stance(h, target, dt) {
  const s = h.st; if (!s || NOSTANCE) return;
  // landing absorb: quick dip (~80 ms) then ease back up over the rest of 0.32 s
  if (h.landT > 0) { const u = 1 - h.landT / .32; target = Math.max(target, .5 * (u < .25 ? u / .25 : 1 - (u - .25) / .75) * (/^(bb_|rk_)/.test(h.current?.getClip().name || '') ? .6 : 1)); }
  s.bend += (target - s.bend) * (1 - Math.exp(-(h.landT > 0 ? 40 : 9) * dt));
  s.hips.position.addScaledVector(s.down, -s.lift); // longer legs: raise the hips so the feet stay on the floor
  const a = s.bend; if (a < .004) return;
  for (const l of s.legs) {
    if (l.up) { _q.setFromAxisAngle(l.up.x, -a); l.up.b.quaternion.premultiply(_q); }
    if (l.kn) { _q.setFromAxisAngle(l.kn.x, 2 * a); l.kn.b.quaternion.premultiply(_q); }
    if (l.ft) { _q.setFromAxisAngle(l.ft.x, -a); l.ft.b.quaternion.premultiply(_q); }
  }
  s.hips.position.addScaledVector(s.down, s.L * (1 - Math.cos(a)));
  // hinge the chest forward a little so the weight stays over the feet
  if (h.fx) for (const sp of h.fx.sp) { _q.setFromAxisAngle(sp.x, a * .28); sp.b.quaternion.premultiply(_q); }
}
function followThrough(h, act, want, dt) {
  const s = h.st; if (!s) return;
  if (!act || !/jumper|pull-up|free throw/.test(act.kind) || !/^(bb_|rk_)/.test(want)) { if (s.ft) s.ft.w = Math.max(0, s.ft.w - 7.2 * dt); if (!s.ft || s.ft.w <= 0) { s.ft = null; return; } }
  else {
    const since = act.released ? act.age - (act.releaseTime > 0 ? act.releaseTime : .5) : -1;
    if (since < .1) { if (s.ft && since < 0) s.ft = null; return; }
    if (!s.ft) s.ft = { q: s.arms.map(b => b.quaternion.clone()), w: 1, act };
    s.ft.w = since < .45 ? 1 : Math.max(0, 1 - (since - .45) / .2);
  }
  const f = s.ft; for (let k = 0; k < s.arms.length; k++) s.arms[k].quaternion.slerp(f.q[k], f.w);
}

// Round 8: crossed-arm fix + grounded feet.
// The source idle, slide and run clips fold the forearms across the chest (hands 30-37 cm past the
// body midline). For idle, walk/run/sprint and defense the arms are now posed procedurally on top of
// the clip: relaxed hang at rest, ready hands on defense, and a gait-synced swing (each arm opposite its
// leg) that never crosses the midline. Then the lowest foot is pinned to the floor while grounded
// (removes the floating run and the slide's two-feet-off-the-floor hop).
// Round 16: inertialization (see play()). Offsets are taken against last frame's clip pose (s.lq, before layers).
const INERT = typeof location === 'undefined' || !/[?&]inert=0/.test(location.search);
const _iq = new T.Quaternion(), _iI = new T.Quaternion();
function inertialize(h, dt) {
  const s = h.st, I = h.inert;
  if (!I.off) { I.off = s.lb.map((b, k) => s.lq[k].clone().multiply(_iq.copy(b.quaternion).invert())); I.hp = s.hp.clone().sub(s.hips.position); return applyInert(h, s, I, 1); }
  I.t += Math.min(dt, .05); const u = Math.min(1, I.t / I.T), w = 1 - u * u * (3 - 2 * u);
  if (w <= 0) { h.inert = null; return; }
  applyInert(h, s, I, w);
}
function applyInert(h, s, I, w) {
  for (let k = 0; k < s.lb.length; k++) { _iq.copy(_iI.identity()).slerp(I.off[k], w); s.lb[k].quaternion.premultiply(_iq); }
  s.hips.position.addScaledVector(I.hp, w);
}
const GPH = {}; // round 16: normalized time of the left foot's lift-off in each locomotion cycle (phase sync)
// Round 21: ground speeds measured from each clip's stance foot (round20/clipspeed.mjs); the old guesses made jog/sprint skate.
const GAIT = { walk: 1.64, run: 3.13, sprint: 3.59, slide_l: 2.0, slide_r: 2.0, ual_walk: 1.0, ual_jog: 3.0, ual_sprint: 4.3, mx_jog: 1.68, mx_run: 2.98, mx_sprint: 3.91, mx_strafe_l: 1.92, mx_strafe_r: 1.92 };
const MIXCLIPS = ['mx_jog', 'mx_run', 'mx_sprint', 'mx_strafe_l', 'mx_strafe_r'];
// release frame (clip seconds) of each Rohr shot segment, measured from the shooting-hand peak
const isMocapClip = n => /^bb_/.test(n || '') && !/^bb_xo/.test(n || '') || /^rk_/.test(n || '') && !/^rk_(drib|def)/.test(n || '');
const dribClip = (has, p) => p.hand < 0 ? (has('rk_drib_l') ? 'rk_drib_l' : 'dribble_l') : (has('rk_drib_r') ? 'rk_drib_r' : 'dribble');
const RK_EV = { rk_lay: { rel: 1.27, start: 0 }, rk_dunk: { rel: .88, start: 0 }, rk_jump: { rel: 1.12, start: 0 }, rk_three: { rel: 1.55, start: 0 }, rk_ft: { rel: 2.15, start: 0 } };
const RKCLIPS = ['rk_drib_r', 'rk_drib_l', 'rk_xo_rl', 'rk_xo_lr', 'rk_xo2_lr', 'rk_xo2_rl', 'rk_btb_lr', 'rk_btb_rl', 'rk_btl_lr', 'rk_btl_rl', 'rk_def', 'rk_block', 'rk_block_l', 'rk_block2', 'rk_pass', 'rk_pass_l', 'rk_btbpass', 'rk_lay', 'rk_lay_l', 'rk_dunk', 'rk_dunk_l', 'rk_jump', 'rk_jump_l', 'rk_three', 'rk_three_l', 'rk_ft', 'rk_ft_l'];
const MIXBAD = new Set((typeof location !== 'undefined' && (location.search.match(/[?&]mixoff=([\w,]+)/) || [])[1] || '').split(',').filter(Boolean)); // QA / fallback switch
const GDIR = {}; // round 16: travel sign along the model's local x for lateral cycles (+1 = moves to +x)
const UALMAP = { walk: 'ual_walk', run: 'ual_jog', sprint: 'ual_sprint' };
const UALALL = typeof location !== 'undefined' && /[?&]ual=all/.test(location.search);
function measureGait(scene, clips) {
  try {
    const m = scene, mixer = new T.AnimationMixer(m), B = {}; m.traverse(o => { if (o.isBone) B[o.name] = o; });
    const W = o => o.getWorldPosition(new T.Vector3());
    for (const n of Object.keys(GAIT)) {
      const c = clips[n]; if (!c) continue; const act = mixer.clipAction(c); act.play();
      const N = 80, fr = [];
      for (let k = 0; k <= N; k++) { mixer.setTime(c.duration * k / N); m.updateMatrixWorld(true); fr.push([W(B.mixamorigLeftFoot), W(B.mixamorigRightFoot)]); }
      let lo = 9; for (const f of fr) lo = Math.min(lo, f[0].y, f[1].y);
      let sum = 0, cnt = 0, sx = 0; const lat = /slide|side|strafe/.test(n);
      // phase: first frame where the left foot leaves the ground after a grounded frame
      for (let k = 1; k <= N; k++) if (fr[k - 1][0].y < lo + .035 && fr[k][0].y >= lo + .035) { GPH[n] = k / N; break; }
      for (let k = 1; k <= N; k++) for (let j = 0; j < 2; j++) { const a = fr[k - 1][j], b = fr[k][j]; if (b.y < lo + .03 && a.y < lo + .03) { sum += Math.abs(lat ? b.x - a.x : b.z - a.z) / (c.duration / N); sx += b.x - a.x; cnt++; } }
      if (lat) GDIR[n] = sx > 0 ? -1 : 1; // planted feet sweep opposite to travel
      if (cnt > 4 && sum / cnt > .3) GAIT[n] = sum / cnt;
      act.stop(); mixer.uncacheAction(c);
    }
    m.updateMatrixWorld(true);
  } catch (e) { console.warn('gait measure', e); }
  // Round 15: the in-place UAL cycles under-read on this foot-contact probe; keep their playback in a sane band.
  for (const [n, lo] of [['ual_walk', .9], ['ual_jog', 2.6], ['ual_sprint', 4.0]]) if (!(GAIT[n] >= lo)) GAIT[n] = lo;
  // Round 16: mocap cycles use the take's real root travel (scaled to our legs) instead of the foot probe.
  for (const [n, v] of Object.entries(MOCAP.speed || {})) if (v > .3 && GAIT[n] != null) GAIT[n] = v;
  if (typeof window !== 'undefined') { window.__gait = { ...GAIT }; window.__gph = { ...GPH }; window.__gdir = { ...GDIR }; }
}
const _v = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _q3 = new T.Quaternion(), _q4 = new T.Quaternion(), _qa = new T.Quaternion();
const nv = (x, y, z) => new T.Vector3(x, y, z).normalize();
function aim(bone, from, to, dir, w) {
  // rotate bone (in world) so (to - from) points along dir, by weight w
  const c = _v.subVectors(to.getWorldPosition(_v2), from.getWorldPosition(_v3)).normalize();
  _q3.setFromUnitVectors(c, dir); if (w < 1) _q3.slerp(_qa.identity(), 1 - w);
  bone.parent.getWorldQuaternion(_q4);
  bone.quaternion.premultiply(_q4).premultiply(_q3).premultiply(_q4.invert());
  bone.updateMatrixWorld(true);
}
function armsAndFeet(h, a, p, dt, mode,groundSolved=false) {
  const s = h.st; if (!s) return;
  let A = s.armRig;
  if (!A) {
    const by = n => h.bones.find(o => o.name === 'mixamorig' + n);
    A = s.armRig = { sides: [['Left', 1], ['Right', -1]].map(([n, sg]) => ({ sg, sh: by(n + 'Arm'), el: by(n + 'ForeArm'), hd: by(n + 'Hand'), hip: by((sg > 0 ? 'Right' : 'Left') + 'UpLeg'), kn: by((sg > 0 ? 'Right' : 'Left') + 'Leg'), up: new T.Vector3(0, -1, 0), fo: new T.Vector3(0, -1, 0) })),
      feet: ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map(by), w: 0, gy: 0, fb: null, chestF: new T.Vector3(0, 0, 1) };
    // Round 18: hinge/twist limits from the bind pose (s.lq0 = bind local rotations)
    for (const S of A.sides) if (S.sh && S.el && S.hd && !ARMLIM0) { armInit(S, b => { const k = s.lb.indexOf(b); return k >= 0 ? s.lq0[k] : b.quaternion; }); S.chestF = A.chestF; }
  }
  A.chestF.set(Math.sin(a.yaw ?? 0), 0, Math.cos(a.yaw ?? 0));
  h.model.position.y = 0; h.model.updateMatrixWorld(true);
  if (!A.fb) { const iy = 1 / (a.root.scale.y || 1); A.fb = A.feet.map(f => f ? f.getWorldPosition(_v).y - a.root.position.y : 0); A.lo0 = Math.min(...A.fb); }
  const k = 1 - Math.exp(-(mode === 'idle' || mode === 'guard' || mode === 'handup' ? 12 : 30) * dt);
  // Recover with the clip first; do not layer a full gait arm swing over the last release frame.
  const recoveryArmWeight=h.recoveredShot&&h.poseBlend ? cl(h.poseBlend.age/h.poseBlend.seconds,0,1)**2 : 1;
  A.w += ((mode ? recoveryArmWeight : 0) - A.w) * (1 - Math.exp(-10 * dt));
  if (A.w > .01 && !/[?&]arms=0/.test(location.search)) {
    const yaw = a.yaw ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw); // world forward / model +X
    const amp = ({ walk: .32, run: .6, sprint: .8 }[mode] || 0) * (h.var?.arm ?? 1), flex = { walk: .22, run: .85, sprint: 1.0 }[mode] || 0; // round 11: less elbow (forearms read as 'zombie' at 90°)
    // gait phase: how far the right thigh is ahead of the left (antisymmetric, so the arms always counter-swing)
    let ph = 0;
    if (amp) { const t0 = A.sides[0], t1 = A.sides[1]; const fwd = S => S.hip && S.kn ? (_v.subVectors(S.kn.getWorldPosition(_v2), S.hip.getWorldPosition(_v3)), (_v.x * fx + _v.z * fz) / Math.max(.1, _v.length())) : 0; ph = cl((fwd(t0) - fwd(t1)) / .7, -1, 1); h.gph = ph * amp; }
    for (const S of A.sides) {
      if (!S.sh || !S.el || !S.hd) continue;
      const sg = S.sg; let U, F;
      if (mode === 'tip') { if (sg < 0) { U = nv(-.04, 1, .1); F = nv(-.02, 1, .14); } else { U = nv(.12, -1, .04); F = nv(.06, -.96, .2); } } // round 19: tip = right arm straight up, left arm down
      else if (mode === 'contest') { U = nv(.22 * sg, 1, .12); F = nv(.12 * sg, 1, .2); } // round 9c: contest = both arms up, apart (no crossing into the head)
      else if (mode === 'handup') { // Round 10a: on-ball, one hand high to the shot, the other low to the dribble
        if (sg > 0) { U = nv(.2, .85, .45); F = nv(.08, .95, .25); } else { U = nv(-.5, -.78, .32); F = nv(-.28, .05, .95); } }
      else if (mode === 'guard') { U = nv(.34 * sg, -.9, .2); F = nv(.3 * sg, -.25, .92); } // round 11: hands active at the hips, not an A-pose
      else if (amp) {
        const t = amp * ph * sg - .06; // left arm (sg 1) goes forward with the right leg; slight backward rest
        U = nv(.14 * sg, -Math.cos(t), Math.sin(t)); F = nv(.03 * sg, -Math.cos(t + flex), Math.sin(t + flex));
      } else {
        // A neutral hand should rest outside the fitted shorts rather
        // than cutting through their side panel. Live ball poses use IK.
        const fit=h.clearanceFit&&mode==='idle';
        U = nv((fit?.27:.10) * sg, -1, .02);
        F = nv((fit?.24:.05) * sg, -.95, .25);
      }
      if (mode) { S.up.lerp(U, k).normalize(); S.fo.lerp(F, k).normalize(); }
      // model frame (+X = left side, +Z = forward) -> world
      const toW = v => new T.Vector3(v.x * lx + v.z * fx, v.y, v.x * lz + v.z * fz).normalize();
      aim(S.sh, S.sh, S.el, toW(S.up), A.w);
      const Fw = toW(S.fo); alignHinge(S, Fw, A.w); // round 18: bend the elbow in its hinge plane (humerus twisted to it)
      aim(S.el, S.el, S.hd, Fw, A.w);
    }
  }
  if(groundSolved){A.gy=0;return;}
  // pin the lowest foot to the floor while grounded (world floor y = 0; the root carries p.jump)
  let lo = 9; for (let i = 0; i < 4; i++) if (A.feet[i]) lo = Math.min(lo, A.feet[i].getWorldPosition(_v).y - a.root.position.y - A.fb[i] + A.lo0);
  const tgt = p.jump <= .05 && !/[?&]ground=0/.test(location.search) ? A.lo0 - lo : 0;
  A.gy += (tgt - A.gy) * (1 - Math.exp(-25 * dt));
  h.model.position.y = A.gy / (a.root.scale.y || 1) / (h.model.scale.y || 1) * (h.model.scale.y || 1);
}

// Round 9: original, deterministic player looks. Skin = CC0 MakeHuman/MPFB skin maps (colour, normal, roughness)
// from Rim Riot v2 in 4 base tones x tint = 8 tones across the real pro range; hair styles from hooper.glb's
// MPFB hair meshes; beards as v2's stubble layer on the skin shader; cheap subsurface-ish warm wrap.
const TONES = [ // [texture, tint]  light -> deep
  ['light', [1, 1, 1]], ['tan', [1, 1, 1]], ['tan', [.9, .86, .83]], ['mid', [1.08, 1.06, 1.05]],
  ['mid', [.9, .87, .85]], ['dark', [1.12, 1.08, 1.06]], ['dark', [.9, .87, .86]], ['dark', [.7, .68, .68]] ];
const TONE_W = [1, 1, 1, 2, 2, 2, 2, 2]; // weighted toward the deeper tones, like a pro roster
const HAIRS = { hightop: ['RR_Hair_afro'], fade: ['RR_Hair_fadebase'], bald: [], buzz: ['RR_Hair_buzz'], fade0: ['RR_Hair_fade'], crop: ['RR_Hair_crop'], short: ['RR_Hair_short'],
  twists: ['RR_Hair_twists'], afro: ['RR_Hair_afro'], braids: ['RR_Hair_cornrows'], locs: ['RR_Hair_dreads'], fadebase: ['RR_Hair_fadebase'] };
const HAIR_COLS = ['#141110', '#1b1512', '#231a14', '#3a2a1e', '#5a3f28', '#8a6a44'];
const hash = n => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const pick = (w, u) => { const t = w.reduce((a, b) => a + b, 0); let x = u * t; for (let k = 0; k < w.length; k++) if ((x -= w[k]) < 0) return k; return w.length - 1; };
const FORCE = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export function profile(i) {
  const skin = FORCE.has('tone') ? +FORCE.get('tone') : pick(TONE_W, hash(i * 3 + 11));
  const deep = skin >= 3;
  // Only the hair meshes that read as men's athletic cuts at close range (round 9 close-ups): the twists, cornrows
  // and dreads meshes in hooper.glb render as a side-swept bob / long bob / neck collar, so they stay unused.
  const styles = deep ? ['fade', 'bald', 'short', 'hightop', 'crop'] : ['short', 'crop', 'fade', 'bald'];
  const sw = deep ? [3, 1.6, 2, 1.6, .8] : [3, 2, 2, 1];
  let style = styles[pick(sw, hash(i * 5 + 3))];
  if (FORCE.has('hairs')) style = FORCE.get('hairs').split(',')[i % FORCE.get('hairs').split(',').length];
  const hc = deep ? HAIR_COLS[pick([3, 3, 2, 1, 0, 0], hash(i * 7 + 1))] : HAIR_COLS[pick([1, 1, 2, 2, 2, 1], hash(i * 7 + 1))];
  const beard = ['none', 'stubble', 'stubble', 'short', 'full', 'none'][Math.floor(hash(i * 13 + 5) * 6)];
  return { skin, style, hair: HAIRS[style] || [], hairCol: hc, beard };
}
let SKIN = null, STUB = null;
const texLoader = new T.TextureLoader();
function tex(url, srgb) { const t = texLoader.load(url); t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 4; return t; }
function skinTex(name) {
  SKIN ??= {}; STUB ??= tex('./assets/v2/hooper_stubble.png', false);
  const u = './assets/v2/hooper_skin_' + name;
  return SKIN[name] ??= { map: tex(u + '.jpg', true), n: tex(u + '_n.jpg', false), r: LITE ? null : tex(u + '_r.jpg', false) }; // round 12: phone keeps the skin normal map
}
const bodyCache = new Map(), hairCache = new Map();
// iPhone / touch: colour map only (normal + roughness maps cost fps in the throttled phone test)
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches && FORCE.get('lite') !== '0' || FORCE.get('lite') === '1';
const LOOKS = !FORCE.has('looks') || FORCE.get('looks') !== '0';
function bodyMat(base, pr) {
  if (!LOOKS) return base;
  const key = pr.skin + pr.beard + pr.hairCol;
  if (bodyCache.has(key)) return bodyCache.get(key);
  const [tn, mul] = TONES[pr.skin], t = skinTex(tn);
  const m = new T.MeshStandardMaterial({ map: t.map, normalMap: t.n, roughnessMap: LITE ? null : t.r, normalScale: new T.Vector2(.8, .8), color: new T.Color(...mul), roughness: 1, metalness: 0, envMapIntensity: .55 });
  const bk = { none: 0, stubble: .6, short: .95, full: 1 }[pr.beard] || 0;
  const u = { uStubble: { value: STUB }, uBeardK: { value: bk }, uBeardCol: { value: new T.Color(pr.hairCol).multiplyScalar(.55) } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uStubble; uniform float uBeardK; uniform vec3 uBeardCol;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n if (uBeardK > 0.0) { float stb = texture2D(uStubble, vMapUv).a; float bk = clamp(stb * (0.6 + uBeardK * 0.9), 0.0, 1.0) * uBeardK;\n diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb, uBeardCol + diffuseColor.rgb * 0.25), bk * 0.92); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.42, 0.8, clamp(roughnessFactor, 0.0, 1.0));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(0.06, 0.026, 0.018);');
  };
  m.customProgramCacheKey = () => 'rr9skin';
  bodyCache.set(key, m); return m;
}
function hairMat(base, pr) {
  if (!LOOKS) return base;
  const key = base.name + pr.hairCol;
  if (hairCache.has(key)) return hairCache.get(key);
  const m = base.clone(); m.color = new T.Color(pr.hairCol).multiplyScalar(m.map ? 2.2 : 1); m.roughness = .62; m.envMapIntensity = .4;
  if (m.transparent) { m.alphaTest = .35; m.transparent = false; m.depthWrite = true; m.side = LITE ? T.FrontSide : T.DoubleSide; } // cutout: no sorting artefacts, cheaper
  hairCache.set(key, m); return m;
}

// Round 9: environment reflections on the players only (scene.mjs passes the arena env; null = fallback off).
const ENV = { tex: null };
export function setPlayerEnv(tex) {
  if (ENV.tex === tex) return; ENV.tex = tex;
  for (const d of dressed) d.model.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial) { o.material.envMap = tex; o.material.needsUpdate = true; } });
}

// Round 9c: ball <-> hand contact. The sim places the ball at fixed offsets from the player; the hooper's hands are
// elsewhere. Now (visual only): holds, catches, rebounds and inbounds drive both arms to the ball with 2-bone IK;
// dribbles move the ball hand to the top of the ball and keep the ball outside the legs; during shot clips the ball is
// pinned to the hands until release. a.ballOverride gives scene.mjs the ball position to draw this frame.
const BR = .12, _s = new T.Vector3(), _e = new T.Vector3(), _h = new T.Vector3(), _t = new T.Vector3(), _p = new T.Vector3(), _d = new T.Vector3();
function holderOf(g) {
  if (g.flight || g.loose || g.match?.tip) return -1;
  const ft = g.match?.freeThrows; if (ft) return ft.flight ? -1 : ft.shooter;
  const ib = g.match?.inbound; if (ib) return ib.release ? -1 : ib.passer;
  if (g.pass) return -1; return g.handler ?? -1;
}
function tipContact(h, a, p, g, ballAt, dt) {
  const A = h.st.armRig, S = A.sides.find(x => x.sg < 0); if (!S?.hd) return;
  const b0 = ballAt(g); if (!b0) return; h.model.updateMatrixWorld(true);
  const ball = new T.Vector3(b0.x, b0.y, b0.z), palm = S.hd.getWorldPosition(new T.Vector3()).add(palmOffset(S));
  const d = palm.distanceTo(ball) - BR, w = cl(1 - (d - .25) / .5, 0, 1);
  h.tipW = (h.tipW || 0) + (w - (h.tipW || 0)) * (1 - Math.exp(-18 * dt));
  if (QAON && h.qa) h.qa.tipGap = +d.toFixed(3);
  if (h.tipW < .02) return;
  const goal = ball.clone().add(new T.Vector3(0, -(BR + .01), 0)).sub(palmOffset(S));
  const yaw = a.yaw ?? 0; ikArm(S, goal, new T.Vector3(-Math.cos(yaw), -.2, Math.sin(yaw)).normalize(), h.tipW);
  if (QAON && h.qa) { h.model.updateMatrixWorld(true); h.qa.tipGapIK = +(S.hd.getWorldPosition(new T.Vector3()).add(palmOffset(S)).distanceTo(ball) - BR).toFixed(3); }
}
function ikArm(S, target, pole, w) {
  // two-bone IK: shoulder S.sh, elbow S.el, hand S.hd (palm offset ignored: target is the wrist goal)
  S.sh.getWorldPosition(_s); S.el.getWorldPosition(_e); S.hd.getWorldPosition(_h);
  const L1 = _s.distanceTo(_e), L2 = _e.distanceTo(_h);
  _d.subVectors(target, _s); const dist = cl(_d.length(), .05, (L1 + L2) * .999); _d.normalize();
  const ca = cl((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  const elbow = _t.copy(_s).addScaledVector(_d, L1 * ca).addScaledVector(_p, L1 * Math.sqrt(1 - ca * ca));
  aim(S.sh, S.sh, S.el, _e.subVectors(elbow, _s).normalize().clone(), w);
  S.el.getWorldPosition(_e);
  const Fd = _h.subVectors(target, _e).normalize().clone();
  alignHinge(S, Fd, w); aim(S.el, S.el, S.hd, Fd, w); // round 18: hinge-correct IK
  if (S.lim) limitArm(S, S.chestF);
}
// Round 16: foot locking. A foot that reaches the floor in the clip is pinned to that world spot (two-bone leg IK,
// foot orientation kept) until the clip lifts it or the lock would stretch the leg; lock/unlock are blended, so
// planted feet stop skating when the clip's stride and the ground speed disagree.
const FOOTLOCK = typeof location === 'undefined' || !/[?&]footlock=0/.test(location.search);
const _flq = new T.Quaternion(), _flt = new T.Vector3(), _flk = new T.Vector3(), _flh = new T.Vector3();
function footLock(h, a, p, dt, on, carryPlant = false) {
  const s = h.st; if (!s || !FOOTLOCK || !(dt > 0)) return;
  const F = h.fl ??= [{ lock: null, w: 0, min: 9 }, { lock: null, w: 0, min: 9 }];
  // cheap exit while airborne / in a shot clip with both feet released (no skeleton matrix work at all)
  if (!on && !carryPlant && F[0].w < .02 && F[1].w < .02) { F[0].lock = F[1].lock = null; F[0].prev = F[1].prev = null; F[0].w = F[1].w = 0; return; }
  // (getWorldPosition updates each bone's ancestor chain itself; no full-model updateMatrixWorld needed)
  const ry = a.root.position.y, yaw = a.yaw ?? p.face;
  for (let k = 0; k < 2; k++) {
    const l = s.legs[k], f = F[k]; if (!l.up || !l.kn || !l.ft) continue;
    const pos = l.ft.b.getWorldPosition(new T.Vector3()), hgt = pos.y - ry;
    f.min = Math.min(f.min + dt * .03, hgt);
    const sp = f.prev ? Math.hypot(pos.x - f.prev.x, pos.z - f.prev.z) / dt : 0; f.prev = { x: pos.x, z: pos.z };
    const trackContact = hgt < f.min + .03 && sp < 3.6;
    // A previously established anchor may survive a clip blend even when
    // its animated horizontal speed spikes. Never pin a lifted shoe.
    const contact = (on || carryPlant) && (trackContact || carryPlant && !!f.lock && hgt < f.min + .045); // round 21: lock skating feet too (was < 1.4 m/s)
    if (contact && !f.lock) f.lock = { x: pos.x, z: pos.z };
    if (f.lock) { const dx = pos.x - f.lock.x, dz = pos.z - f.lock.z; if (!contact || dx * dx + dz * dz > .12) f.lock = null; }
    if (f.lock) f.goal = { x: f.lock.x, z: f.lock.z };
    f.w += ((f.lock ? 1 : 0) - f.w) * (1 - Math.exp(-(f.lock ? 35 : 16) * dt));
    if (f.w < .02 || !f.goal) continue;
    l.ft.b.getWorldQuaternion(_flq); const keep = _flq.clone();
    l.up.b.getWorldPosition(_flh); l.kn.b.getWorldPosition(_flk);
    const pole = _flk.clone().sub(_flh.clone().add(pos).multiplyScalar(.5));
    if (pole.lengthSq() < 1e-5) pole.set(Math.sin(yaw), 0, Math.cos(yaw)); pole.normalize();
    ikArm({ sh: l.up.b, el: l.kn.b, hd: l.ft.b }, _flt.set(f.goal.x, pos.y, f.goal.z), pole, f.w);
    l.ft.b.parent.getWorldQuaternion(_flq); l.ft.b.quaternion.copy(_flq.invert().multiply(keep)); l.ft.b.updateMatrixWorld(true);
  }
  if (typeof window !== 'undefined' && window.__rrFoot) { const q = window.__rrFoot; q.n++; q.locked += (F[0].lock ? 1 : 0) + (F[1].lock ? 1 : 0); }
}
// A baked run root rises with the take's own heels. Give the live hip
// enough knee flex to reach the game-space supports at full stride.
function livePelvis(h,a,dt,speed,guard){
 const s=h.st;if(!s)return;
 h.model.position.y=0;
 const y=s.hips.getWorldPosition(_flh).y-a.root.position.y;
 const low=guard?.18:.063+ss(.65,4.9,speed)*.137;
 const base=s.hipBindY-low;
 // Keep the authored rise and fall for running. An almost level
 // pelvis made the skinned strides look detached from the upper body.
 const target=base+cl((y-base)*(guard?.22:.52),guard?-.028:-.059,guard?.032:.074);
 const blend=1-Math.exp(-23*dt);
 h.groundHip=h.groundHip==null?y+(target-y)*blend:h.groundHip+(target-h.groundHip)*blend;
 s.hips.position.addScaledVector(s.down,cl(y-h.groundHip,-.24,.37));
}
// Game-space touchdown and toe-off anchor the Mixamo/CMU mocap to
// actual ground travel. The clip keeps the shoulders and timing accents;
// its baked stride length no longer dictates where the live boots land.
function groundLiveFeet(h,a,p,dt,gait){
 const s=h.st;if(!s||!(dt>0))return;
 const yaw=a.yaw??p.face,x=a.drawX,z=a.drawZ;
 const prior=h.courtFeet;
 const reset=!prior||Math.hypot(prior.x-x,prior.z-z)>1.3;
 const feet=reset?makeFeet(x,z,yaw):prior;
 const simSpeed=Math.hypot(p.vx,p.vz),realSpeed=Math.hypot(feet.x-x,feet.z-z)/dt;
 const progress=simSpeed>.18?cl(realSpeed/simSpeed,.0,1.24):0;
 h.courtFeet=athleticFeet(feet,{x,z,face:yaw,vx:p.vx*progress,vz:p.vz*progress,gait,
  motionLoad:p.motionLoad,jump:0,guardStride:true,groundedClip:true},dt);
 h.fl=null;
 const load=poseStyle(gait,simSpeed,p.motionLoad),guard=load.guard;
 // Screening ankles move with the pose only while unweighted. Blend
 // from the capture on entry, not every time a shoe changes support.
 const weight=h.courtFeet.layer=reset?1-Math.exp(-20*dt):1-(1-(feet.layer??0))*Math.exp(-20*dt);
 const rY=a.root.position.y,sin=Math.sin(yaw),cos=Math.cos(yaw);
 const fwd=new T.Vector3(sin,0,cos);
 for(let k=0;k<2;k++){
  const l=s.legs[k],shoe=h.courtFeet.feet[1-k],side=k===0?1:-1;
  if(!l.up||!l.kn||!l.ft)continue;
  const foot=l.ft.b;
  const cycle=h.courtFeet.swing;
  const readSwing=shoe.mode==='swing'&&cycle?.athletic&&cycle.gait==='run';
  const phase=readSwing?cl(cycle.t/cycle.dur,0,1):0;
  const recover=readSwing?ss(.0,.27,phase)*(1-ss(.31,.70,phase))*load.takeoff*.060:0;
  const y=rY+cl(l.floorY??.14,.100,.17)+shoe.y+recover;
  const lead=shoe.toeLead??0;
  const goal=new T.Vector3(shoe.x+Math.sin(shoe.yaw)*lead,y,shoe.z+Math.cos(shoe.yaw)*lead);
  const targets=h.courtFeet.visibleTargets??=[];
  if(!guard&&targets[k]){
   const last=targets[k],motion=goal.clone().sub(last);
   // Keep one target through touchdown rather than snapping from a
   // rate-limited swing to an unrestricted planted solve.
   const fast=ss(4.72,5.32,simSpeed);
   goal.copy(last).add(motion.clampLength(0,(8+.63*simSpeed+2.7*fast)*dt));
  }
  (targets[k]??=new T.Vector3()).copy(goal);
  const pole=fwd.clone().add(new T.Vector3(cos,0,-sin).multiplyScalar(side*(guard?.28:.10))).normalize();
  const orient=foot.getWorldQuaternion(new T.Quaternion());
  ikArm({sh:l.up.b,el:l.kn.b,hd:foot},goal,pole,weight);
  if(weight>.98&&foot.getWorldPosition(_flt).distanceToSquared(goal)>2.5e-5){
   ikArm({sh:l.up.b,el:l.kn.b,hd:foot},goal,pole,.96);
  }
  if(!guard&&s.rl){
   const lower=[l.up.b,l.kn.b],prior=lower.map(b=>s.rl[s.lb.indexOf(b)]);
   // Rate limit throughout the step, including the first planted frame.
   rateLimit(lower,prior,dt,11.8+.88*simSpeed+2.8*ss(4.72,5.32,simSpeed),false);
  }
  // Keep mocap shoe orientation while swinging, but don't render a
  // planted ankle in its airborne/source roll pose.
  if(l.neutralFoot) {
   const footQ=new T.Quaternion().setFromEuler(new T.Euler(shoe.pitch,shoe.yaw,0,'YXZ')).multiply(l.neutralFoot);
   const mocap=shoe.mode==='swing'?Math.sin(Math.PI*phase)**2*.33:0;
   orient.slerp(footQ,weight*(1-mocap));
  }
  foot.quaternion.copy(foot.parent.getWorldQuaternion(_flq).invert().multiply(orient));
 }
}
// Round 18: after a dunk the hand that threw it down grabs the front of the rim while the dunker hangs (p.hang),
// then lets go on the way down (weight eases out over ~0.2 s).
// The capture controls the leg pose; lock its actual lowest toe during
// the game-authored gather support. Keep the shoe facing from the take.
function fitGuardPlant(h,elapsed,grounded){
 const s=h.st;
 if(!s||elapsed<.205||elapsed>.53){h.rebuildPlant=null;return;}
 const feet=s.armRig.feet;
 if(!h.rebuildPlant){
  if(!grounded)return;
  const ys=[feet[2].getWorldPosition(new T.Vector3()),feet[3].getWorldPosition(new T.Vector3())];
  const i=ys[0].y<=ys[1].y?0:1;
  h.rebuildPlant={i,point:ys[i]};
 }
 const {i,point}=h.rebuildPlant,l=s.legs[i],foot=l.ft.b;
 const now=feet[i+2].getWorldPosition(new T.Vector3()),ankle=foot.getWorldPosition(new T.Vector3());
 const goal=ankle.clone().add(new T.Vector3(point.x-now.x,(point.y-now.y)*(1-ss(.442,.476,elapsed)),point.z-now.z));
 const orient=foot.getWorldQuaternion(new T.Quaternion());
 const knee=l.kn.b.getWorldPosition(new T.Vector3()),hip=l.up.b.getWorldPosition(new T.Vector3());
 const pole=knee.sub(hip.clone().add(ankle).multiplyScalar(.5)).normalize();
 const w=ss(.208,.252,elapsed)*(1-ss(.455,.53,elapsed));
 const leg={sh:l.up.b,el:l.kn.b,hd:foot};
 ikArm(leg,goal,pole,w);
 // Correct residual from the actor's nonuniform parent scale while the
 // contact is fully planted; keep the original knee pole and shoe heading.
 if(w>.98&&foot.getWorldPosition(new T.Vector3()).distanceToSquared(goal)>4e-6)ikArm(leg,goal,pole,1);
 foot.quaternion.copy(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(orient));
}
// Use the simulation's two gather contacts and landing as the floor
// contract. The mocap still drives the knees/toe-off and the airborne pose.
function fitPullupSupport(h,move,hand){
 const s=h.st, feet=s?.armRig?.feet;
 if(!feet)return;
 const {plan,age}=move;
 const f=h.pullSupport?.plan===plan?h.pullSupport:(h.pullSupport={plan,anchor:[null,null],land:[null,null]});
 const landing=age>=plan.landAt;
 const lift=age>=plan.takeoffAt&&!landing;
 if(lift)return;
 const first=hand>0?1:0;
 for(let i=0;i<2;i++){
   const l=s.legs[i],toe=feet[i+2],foot=l.ft?.b;
   if(!toe||!foot)continue;
   const at=i===first?plan.firstPlantAt:plan.plantAt;
   if(!landing&&age<at)continue;
   const bucket=landing?f.land:f.anchor;
   const now=toe.getWorldPosition(new T.Vector3());
   const pt=bucket[i]??=(now.clone());
   const w=landing?.89*ss(plan.landAt,plan.landAt+.044,age)*(1-ss(plan.endAt-.05,plan.endAt,age)):
     .96*ss(at,at+.055,age)*(1-ss(plan.takeoffAt-.052,plan.takeoffAt,age));
   if(w<.01)continue;
   const ankle=foot.getWorldPosition(new T.Vector3());
   const goal=ankle.clone().add(pt.clone().sub(now).clampLength(0,.24));
   const orient=foot.getWorldQuaternion(new T.Quaternion());
   const hip=l.up.b.getWorldPosition(new T.Vector3());
   const pole=l.kn.b.getWorldPosition(new T.Vector3()).sub(hip.add(ankle).multiplyScalar(.5)).normalize();
   ikArm({sh:l.up.b,el:l.kn.b,hd:foot},goal,pole,w);
   foot.quaternion.copy(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(orient));
 }
}
function rimHang(h, a, p, act, dt) {
  const A = h.st?.armRig; if (!A) return;
  const on = act?.kind === 'dunk' && act.released && !h.shot?.hold && p.jump > .2 && (p.hang > 0 || act.age < .55);
  h.hangW = (h.hangW || 0) + ((on ? (p.hang > 0 ? 1 : Math.max(0, 1 - (act.age - .35) / .2)) : 0) - (h.hangW || 0)) * (1 - Math.exp(-18 * dt));
  if (h.hangW < .02) return;
  const far = (a.drawZ ?? 0) > COURT_MIRROR / 2, rz = far ? COURT_MIRROR + 5.25 : -5.25, dx = (a.drawX ?? 0), dz = (a.drawZ ?? 0) - rz, l = Math.hypot(dx, dz) || 1;
  h.model.updateMatrixWorld(true);
  const S = A.sides.find(S=>S.sg===act?.motionHand)??(A.sides[0].hd.getWorldPosition(_v).y > A.sides[1].hd.getWorldPosition(_v2).y ? A.sides[0] : A.sides[1]);
  S.mid ??= h.bones.find(o => o.name === 'mixamorig' + (S.sg > 0 ? 'Left' : 'Right') + 'HandMiddle1');
  const tgt = new T.Vector3(dx / l * .22, 3.05 + .03, rz + dz / l * .22).sub(palmOffset(S));
  const yaw = a.yaw ?? 0; ikArm(S, tgt, new T.Vector3(S.sg * Math.cos(yaw), .2, -S.sg * Math.sin(yaw)).normalize(), h.hangW);
}
function palmOffset(S) { // wrist -> palm centre (toward the middle knuckle), world
  const m = S.mid || S.hd; return m.getWorldPosition(new T.Vector3()).sub(S.hd.getWorldPosition(new T.Vector3())).multiplyScalar(.7);
}
const QA_GAP = typeof location !== 'undefined' && /[?&]qagap=1/.test(location.search);
// A moving possession has one ball clock. Match the wrists to that ball
// instead of retargeting the rendered ball to different hands at clip boundaries.
function movingBallHands(h,A,p,ball,yaw,drawY,charge,dt){
 const lateral=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
 const forward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
 const u=charge?gatherEntry(charge):0;
 const localSide=ball.clone().sub(h.model.getWorldPosition(new T.Vector3())).dot(lateral);
 const receive=p.hand;
 const pole=sg=>lateral.clone().multiplyScalar(sg*.96).addScaledVector(forward,-.24).add(new T.Vector3(0,-.53,0)).normalize();
 const pickup=ss(drawY+.36,drawY+.66,ball.y), switchSide=ss(-.12,.12,localSide);
 const close=ss(.18,.76,u);
 for(const S of A.sides){
   // Lightly follow the ball on the way down, firm contact when it
   // returns to the receiving side. The guide hand stays on its own side.
   const sideWeight=S.sg>0?switchSide:1-switchSide;
   const primary=S.sg===receive;
   const gain=pickup*(.15+.75*sideWeight)*(primary?1:1-close);
   const peel=charge?ss(.62,.94,charge.t/charge.look.target):0;
   const targetWeight=primary?mix(gain,.94,close):mix(gain,.68*(1-peel),close);
   S.moveW=(S.moveW??0)+(targetWeight-(S.moveW??0))*(1-Math.exp(-28*dt));
   const contact=ball.clone();
   contact.y=Math.max(drawY+.49,ball.y+mix(BR+.007,primary?-.065:.016,close));
   contact.addScaledVector(lateral,S.sg*mix(.016,primary?.073:BR+.004,close));
   contact.addScaledVector(forward,mix(0,primary?-.057:0,close));
   if(S.moveW>.008)ikArm(S,contact.sub(palmOffset(S)),pole(S.sg),S.moveW);
 }
}

// One dribble reach, in the player's own lane, after clip blending.
// Follow the rising/pushing end of the bounce but leave the ball entirely
// free near the floor. During a hand change neither arm chases the center.
function dribbleGripTarget(S,p,ball,yaw,root,sample,isCross){
 const side=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),forward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
 const local=(ball.x-root.x)*side.x+(ball.z-root.z)*side.z;
 const transfer=isCross?ss(-.11,.11,local):p.hand>0?1:0;
 const owns=S.sg>0?transfer:1-transfer;
 const weight=ss(.12,.88,sample.grip)*ss(.39,.67,ball.y-root.y);
 const ready=root.clone().addScaledVector(side,S.sg*.31).addScaledVector(forward,.262);
 ready.y+=1.026;
 const knuckle=ball.clone().addScaledVector(side,S.sg*.012).addScaledVector(forward,-.026);
 knuckle.y+=BR+.002;
 knuckle.lerp(ready,1-weight);
 const pole=side.clone().multiplyScalar(S.sg*.92).addScaledVector(forward,-.09).add(new T.Vector3(0,-.59,0));
 const gain=owns*(.59+.41*weight);
 const wrist=forward.clone().add(new T.Vector3(0,-.26-.20*weight,0));
 return {knuckle,pole,gain,wrist};
}
function dribbleContact(A,p,b,yaw,root,sample,dt){
 if(!b)return;
 const ball=new T.Vector3(b.x,b.y,b.z);
 for(const S of A.sides){
  const grip=dribbleGripTarget(S,p,ball,yaw,root,sample,p.cross>.001);
  if(grip.gain>.005)solveGrip(S,grip.knuckle,grip.pole,grip.gain,true,grip.wrist,dt);
  else if(S.gripTravel&&S.mid){
   // Keep the passive arm's authored counter-swing, except the isolated
   // jog/run/sprint clip changes where its wrist can flip across the chest.
   const shoulder=S.sh.getWorldPosition(new T.Vector3());
   const target=S.mid.getWorldPosition(new T.Vector3());
   const from=S.gripTravel.clone().add(shoulder),delta=target.sub(from);
   const max=9.2*dt;
   if(delta.lengthSq()>max*max){
    const elbow=S.el.getWorldPosition(new T.Vector3());
    const mid=shoulder.clone().add(S.hd.getWorldPosition(new T.Vector3())).multiplyScalar(.5);
    solveGrip(S,from.addScaledVector(delta,max/delta.length()),elbow.sub(mid),1,true,null,dt);
   }
  }
 }
}

// A slow pickup starts with a real stoop, with groundLiveFeet re-solving
// both shoes under the lowered hips; the free ball never chases a rendered hand.
function scoopBody(h,a,w){
 const s=h.st;if(!s)return;
 const yaw=a.yaw??0,axis=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
 s.hips.position.addScaledVector(s.down,.57*w);
 s.scoopSpine??=[h.bones.find(o=>o.name==='mixamorigSpine1'),h.bones.find(o=>o.name==='mixamorigSpine2')];
 for(let i=0;i<s.scoopSpine.length;i++){
  const bone=s.scoopSpine[i];if(!bone)continue;
  const local=axis.clone().applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert());
  bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(local,w*(i===0?.83:.46)));
  bone.updateMatrixWorld(true);
 }
}
function scoopHands(h,A,p,position,yaw,capture){
 if(!position)return;
 const side=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),front=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
 const b=new T.Vector3(position.x,position.y,position.z);
 const prepared=capture?1:ss(.12,.96,p.scoopPrep);
 const exit=capture?ss(SCOOP_RISE,catchDuration(capture),capture.age):0;
 for(const S of A.sides){
  S.mid??=h.bones.find(o=>o.name==='mixamorig'+(S.sg>0?'Left':'Right')+'HandMiddle1');
  if(!S.mid)continue;
  const lead=S.sg===(capture?.hand??p.hand),goal=b.clone();
  goal.addScaledVector(side,S.sg*mix(.091,lead?.012:.095,exit));
  goal.y+=mix(.075,lead?BR+.002:.075,exit);
  const pole=side.clone().multiplyScalar(S.sg*.89).addScaledVector(front,-.32).add(new T.Vector3(0,-.60,0));
  const wrist=front.clone().add(new T.Vector3(0,-.64+.14*exit,0));
  solveGrip(S,goal,pole,prepared*(lead?1:1-exit),true,wrist);
 }
}

// The shot state selects the motion pipeline. Rendering never changes ball flight.
function tutorialGripEnabled(g){
 return !!g.motionV6||(g.drill?.guardRep&&new URLSearchParams(location.search).get('motion')==='tutorial');
}

function ballContact(h, a, p, g, i, team, act, ballAt, dt) {
  a.ballOverride = null;
  const A = h.st?.armRig; if (!A || typeof ballAt !== 'function' || /[?&]ballhand=0/.test(location.search)) return;
  h.moveHandGrace=Math.max(0,(h.moveHandGrace??0)-dt);
  const holder = holderOf(g);
  if(g.motionV6&&(p.controlCatch?.kind==='floor scoop'||g.mode==='rebound'&&p.scoopPrep>.005))return;
  const recv = (g.pass && g.pass.to === i) || (g.loose && p.jump > .02) || (g.loose && !g.flight);
  if (holder !== i && !recv && !(act?.released && h.shot?.hold)) { h.reachW = 0; for (const S of A.sides) S.ikw = 0; return; }
  const b0 = ballAt(g); if (!b0) return;
  const ball = new T.Vector3(b0.x, b0.y, b0.z);
  h.model.updateMatrixWorld(true);
  for (const S of A.sides) S.mid ??= h.bones.find(o => o.name === 'mixamorig' + (S.sg > 0 ? 'Left' : 'Right') + 'HandMiddle1');
  const yaw = a.yaw ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
  const rx = a.root.position.x, ry = a.root.position.y, rz = a.root.position.z;
  const side = (ball.x - rx) * lx + (ball.z - rz) * lz, front = (ball.x - rx) * fx + (ball.z - rz) * fz;
  const clipName = h.current?.getClip().name || '';
  const charge=g.charge?.i===i?g.charge:null;
  if(charge?.linkedFinish||charge?.linkedJumper||g.motionV6&&['live','match defense'].includes(g.mode)&&holder===i&&!act&&!p.controlCatch&&!p.pivotFake)return; // the post-blend one-/two-arm solve follows the fixed-step path
  const crossoverPull=!!charge?.linkedGather;
  const liveStride=holder===i&&!act;
  const movingPose=!!charge?.linkedGather||((g.drill?.linkedMotion||g.motionV6&&g.mode==='live'&&!p.controlCatch&&!p.pivotFake)&&liveStride);
  if(movingPose&&!clipName.startsWith(GUARD_REBUILD)){
    h.moveHandGrace=.28;
    if(!crossoverPull||!tutorialGripEnabled(g))
      movingBallHands(h,A,p,ball,yaw,ry,crossoverPull?charge:null,dt);
    return;
  }
  for(const S of A.sides)S.moveW=0;
  const holdShot = act && (/^(bb_|rk_)/.test(clipName)||clipName.startsWith(GUARD_REBUILD)) && (!act.released || (h.shot?.hold && /jumper|pull-up|layup|dunk|free throw/.test(act.kind)));
  if ((holder === i || (act?.released && h.shot?.hold)) && holdShot && clipName !== 'bb_xo' && clipName !== 'bb_xo_l') {
    // shot / layup / dunk: ball sits on the hands until release.
    // Round 18: blended (not switched) between the two-hand cradle and the higher shooting hand, so the ball never
    // pops when the hands come apart or the higher hand changes.
    const place = () => {
      const pL = A.sides[0].mid.getWorldPosition(new T.Vector3()), pR = A.sides[1].mid.getWorldPosition(new T.Vector3());
      const two = pL.clone().add(pR).multiplyScalar(.5).add(new T.Vector3(fx, .6, fz).multiplyScalar(.07));
      const one = S => { const m = S === A.sides[0] ? pL : pR; return m.clone().add(m.clone().sub(S.el.getWorldPosition(new T.Vector3())).normalize().multiplyScalar(BR * .85)); };
      // Round 21: a sticky shooting hand (the clip's side; the other hand only when clearly higher). The old height
      // blend parked the ball halfway between two separated hands (0.3-0.5 m off) in the dunk/layup swing.
      const dom = clipName.startsWith(GUARD_REBUILD) ? (p.hand<0?1:0) : /_l$/.test(clipName) ? 1 : 0, dy = pL.y - pR.y; if (h.cradleClip !== clipName) { h.cradle = dom; h.cradleClip = clipName; }
      if (h.cradle === dom ? (dom ? -dy : dy) > .18 : (dom ? dy : -dy) > .05) h.cradle = 1 - h.cradle;
      const wl = h.cradle, hi = one(A.sides[0]).multiplyScalar(wl).add(one(A.sides[1]).multiplyScalar(1 - wl));
      return two.lerp(hi, ss(.24, .4, pL.distanceTo(pR)));
    };
    const c = g.charge?.i === i ? g.charge : null;
    const crossing = !!(c?.dribble?.crossPlan && !c.dribble.held);
    const weight = cradleBlend(crossing, crossing ? gatherEntry(c) : 1);
    if (crossing && weight < 1) {
      // Don't drop the crossover correction at the frame the shot clip
      // starts. Blend the active reach out while its receiving palm closes.
      for (const S of A.sides) if (S.ikw > .015 && S.lastT) {
        const top=new T.Vector3(ball.x,cl(ball.y+BR+.02,ry+.50,ry+1.12),ball.z).sub(palmOffset(S));
        S.ikw*=Math.exp(-dt/.075);
        ikArm(S,top,S.pl||new T.Vector3(S.sg*lx,-.6,S.sg*lz).normalize(),S.ikw*(1-weight));
      }
    }
    if (weight === 0) return; // do not lift the ball before its floor contact
    if(clipName.startsWith(GUARD_REBUILD)&&crossing&&weight>.92){
      // The raw guide wrist can cross all the way past the shooting wrist
      // in the retargeted cradle. Move only the guide arm toward its side;
      // don't touch the earlier intentional hand change or the release.
      const shoot=A.sides[p.hand<0?0:1],guide=A.sides[p.hand<0?1:0];
      const lateral=new T.Vector3(lx*guide.sg,0,lz*guide.sg);
      const active=shoot.hd.getWorldPosition(new T.Vector3());
      const free=guide.hd.getWorldPosition(new T.Vector3());
      const wrong=.10-free.clone().sub(active).dot(lateral);
      if(wrong>0){
        const start=ss(.92,1,weight);
        const stop=1-ss(c.look.target-.10,c.look.target-.015,c.t);
        const outside=lateral.clone().multiplyScalar(Math.min(wrong,.31));
        const pole=lateral.clone().multiplyScalar(.82).add(new T.Vector3(-.18*fx,-.55,-.18*fz)).normalize();
        ikArm(guide,free.add(outside),pole,start*stop);
      }
    }
    const from = ball.clone();
    const joined = () => weight >= 1 ? place() : from.clone().lerp(place(), weight);
    a.ballOverride = joined(); a.ballFix = () => a.ballOverride.copy(joined());
    return;
  }
  const bp = BALL_PATHS[clipName];
  if (holder === i && !act && bp && !(p.cross > .001) && !p.move && h.current) {
    // Stage 1: animation-driven dribble. Held frames: ball under the clip's palm. Free frames: the baked bounce path, in the model frame.
    let t = h.current.time; const n = bp.h.length; if (bp.loop) t = ((t % (n * bp.dt)) + n * bp.dt) % (n * bp.dt);
    const f = t / bp.dt, k = Math.floor(f) % n, k2 = bp.loop ? (k + 1) % n : Math.min(n - 1, k + 1), u = f - Math.floor(f), P = bp.p;
    const loc = new T.Vector3(P[k*3]*(1-u)+P[k2*3]*u, P[k*3+1]*(1-u)+P[k2*3+1]*u, P[k*3+2]*(1-u)+P[k2*3+2]*u);
    h.model.localToWorld(loc);
    const S = clipName.endsWith('_l') ? A.sides[0] : A.sides[1];
    for (const O of A.sides) O.ikw = 0;
    const palmNow = () => S.hd.getWorldPosition(new T.Vector3()).add(palmOffset(S)).add(new T.Vector3(0, -(BR + .012), 0));
    // Round 21: the Rohr take swings the hand up to ~1.6 m between bounces (looks detached). Free frames: IK the
    // dribble hand down to waist height just above the ball, so it rides the ball up and meets it at the top.
    if (bp.h[k] !== '1') {
      h.model.updateMatrixWorld(true); const hw = S.hd.getWorldPosition(new T.Vector3()), sg = S === A.sides[0] ? 1 : -1;
      const top = (h.dribTop ?? hw.y), ty = Math.min(hw.y, Math.max(loc.y + BR + .1, top - .08));
      const tgt = new T.Vector3(hw.x + (loc.x - hw.x) * .6, ty, hw.z + (loc.z - hw.z) * .6);
      if (hw.distanceTo(tgt) > .02) ikArm(S, tgt, new T.Vector3(.75 * sg * lx - .3 * fx, -.6, .75 * sg * lz - .3 * fz).normalize(), 1);
    } else { h.model.updateMatrixWorld(true); h.dribTop = S.hd.getWorldPosition(new T.Vector3()).y; }
    if (bp.h[k] === '1') loc.copy(palmNow()); else if (bp.h[k2] === '1') loc.lerp(palmNow(), u); // held until the release sample
    a.ballOverride = loc;
    a.ballFix = () => { if (bp.h[k] === '1' && bp.h[k2] === '1') a.ballOverride.copy(palmNow()); };
    return;
  }
  const pole = sg => new T.Vector3(.75 * sg * lx - .3 * fx, -.6, .75 * sg * lz - .3 * fz).normalize();
  const moving = p.cross > .001 || !!p.move;
  if (holder === i && !act && (ball.y < ry + .82 || moving && ball.y < ry + 1.05)) {
    // dribble: keep the ball outside the hip/thigh, hand meets the top of the ball.
    // Round 15: during a dribble move the sim's ball path (between the legs, behind the back, spin) is kept as is,
    // so the ball no longer snaps across the midline; the owning hand follows it the whole way.
    if (h.dsg == null || side * h.dsg < -.06) h.dsg = side >= 0 ? 1 : -1; // round 18: 6 cm hysteresis, no hand flicker
    const sg = h.dsg, S = sg > 0 ? A.sides[0] : A.sides[1];
    if (!moving) {
      const sd = sg * cl(Math.abs(side), .27, .4), fr = cl(front, .1, .3); // round 11: ball at the hip, not floating in front
      ball.set(rx + lx * sd + fx * fr, ball.y, rz + lz * sd + fz * fr);
    }
    const top = _t.set(ball.x, cl(ball.y + BR + .02, ry + .5, ry + 1.12), ball.z).clone().sub(palmOffset(S));
    const behind = front < -.05;
    const pw = behind ? new T.Vector3(sg * lx + .4 * fx, -.5, sg * lz + .4 * fz).normalize() : pole(sg);
    S.pl = S.pl ? S.pl.lerp(pw, 1 - Math.exp(-14 * dt)).normalize() : pw; // round 18: the elbow pole eases (no flip)
    S.ikw = Math.min(1, (S.ikw || 0) + dt / .06); S.lastT = top.clone();
    for (const O of A.sides) if (O !== S) { if (O.ikw > .02 && O.lastT) { O.ikw *= Math.exp(-dt / .07); ikArm(O, O.lastT, O.pl || pole(O.sg), O.ikw); } else O.ikw = 0; }
    ikArm(S, top, S.pl, S.ikw);
    // Round 15: in the upper part of the bounce the ball is carried by the palm (hand bone + palm offset), so the
    // hand and ball never show a gap at the push / receive, whatever the arm's reach is on that frame.
    h.model.updateMatrixWorld(true);
    const palm = S.hd.getWorldPosition(new T.Vector3()).add(palmOffset(S));
    const wC = cl((ball.y - ry - .42) / .24, 0, 1), wS = wC * wC * (3 - 2 * wC);
    const ball0 = ball.clone();
    if (wS > 0) ball.lerp(_p.copy(palm).add(_d.set(0, -(BR + .012), 0)), wS);
    a.ballOverride = ball;
    if (wS > 0) a.ballFix = () => { const pm = S.hd.getWorldPosition(new T.Vector3()).add(palmOffset(S)); a.ballOverride.copy(ball0).lerp(pm.add(new T.Vector3(0, -(BR + .012), 0)), wS); };
    if (QA_GAP) { // QA: palm-to-ball surface gap whenever the ball should be in the hand (upper part of the bounce)
      if (ball.y > ry + .62) { const gp = Math.max(0, palm.distanceTo(ball) - BR - .03); const q = (window.__rrGap ??= { n: 0, max: 0, sum: 0, over: 0 }); q.n++; q.sum += gp; q.max = Math.max(q.max, gp); if (gp > .06) q.over++; (window.__rrGapLog ??= []).push([+(ball.y - ry).toFixed(2), +(palm.y - ry).toFixed(2), +gp.toFixed(3), +side.toFixed(2), +front.toFixed(2), moving ? 1 : 0, +(palm.x-ball.x).toFixed(2), +(palm.z-ball.z).toFixed(2)]); if (window.__rrGapLog.length > 400) window.__rrGapLog.shift(); }
    }
    return;
  }
  // hold / catch / rebound / inbound / free-throw setup: both palms on the sides of the ball
  const d = ball.distanceTo(_t.set(rx, ry + 1.2, rz));
  const w = holder === i ? 1 : cl((1.7 - d) / 1.1, 0, 1);
  h.reachW = (h.reachW || 0) + (w - (h.reachW || 0)) * (1 - Math.exp(-14 * dt));
  if (h.reachW < .02) return;
  for (const S of A.sides) {
    const goal = ball.clone().add(new T.Vector3(lx, 0, lz).multiplyScalar(S.sg * (BR + .015))).sub(palmOffset(S));
    ikArm(S, goal, pole(S.sg), h.reachW);
  }
  if (holder === i) { const mid2 = () => A.sides[0].mid.getWorldPosition(new T.Vector3()).add(A.sides[1].mid.getWorldPosition(new T.Vector3())).multiplyScalar(.5); a.ballOverride = mid2(); a.ballFix = () => a.ballOverride.copy(mid2()); }
}
