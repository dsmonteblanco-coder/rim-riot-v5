import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspectContainer,inspectClip} from '../tools/inspect-guard-assets.mjs';

const file=p=>fileURLToPath(new URL('../'+p,import.meta.url));
const guard=file('dist/assets/v2/hooper.glb');
const cli=(...args)=>spawnSync(process.execPath,[file('tools/inspect-guard-assets.mjs'),...args],
 {cwd:file('tests/'),encoding:'utf8'});

test('shipped guard decodes and retargets the complete default pack without modifying the GLB',async()=>{
 const original=await readFile(guard),result=cli('--json');
 assert.equal(result.status,0,result.stderr);
 const {container,rig,embedded,runtime,edit}=JSON.parse(result.stdout);
 assert.deepEqual(await readFile(guard),original);
 assert.ok(container.required.includes('EXT_meshopt_compression'));
 assert.equal(container.compressedViews,118);
 assert.equal(rig.parts.length,22);
 assert.equal(rig.joints.length,65);
 for(const side of ['Left','Right'])for(const part of ['Foot','HandMiddle1'])
  assert.ok(rig.joints.includes('mixamorig'+side+part));
 assert.equal(embedded.length,11);
 assert.ok(embedded.every(t=>t.rotations===65&&t.hips&&t.seconds>0));
 const clips=Object.fromEntries(runtime.map(c=>[c.key,c]));
 assert.equal(runtime.length,57);
 for(const prefix of ['mx_','rk_'])assert.equal(runtime.filter(c=>c.key.startsWith(prefix)).length,prefix==='mx_'?5:27);
 for(const name of ['mx_sprint','rk_xo_lr','rk_jump','rk_dunk_l','rk_lay','bb_jump_l']){
  assert.equal(clips[name].rotations,52);
  assert.ok(clips[name].hips);
 }
 assert.match(edit,/Blender 4\.3\.2.*uncompressed/);
});

test('rejects an animation-only candidate rather than reporting a playable skinned guard',()=>{
 const r=cli('--json',file('dist/assets/v2/mocap/mx_run.glb'));
 assert.equal(r.status,1);
 assert.match(JSON.parse(r.stderr).error,/Missing skinned mesh: RR_Body/);
});

test('preflight rejects truncated containers and bad meshopt view lengths before decoding',async()=>{
 const bytes=await readFile(guard);
 assert.throws(()=>inspectContainer(bytes.subarray(0,-4)),/length mismatch/);
 // Change one count in the in-memory JSON chunk without moving the BIN chunk.
 const end=20+bytes.readUInt32LE(12),j=JSON.parse(bytes.toString('utf8',20,end));
 const view=j.bufferViews.find(v=>v.extensions?.EXT_meshopt_compression);
 const old=String(view.byteLength);
 view.byteLength=Number(old.slice(0,-1)+(old.endsWith('0')?'1':'0'));
 const json=Buffer.from(JSON.stringify(j));
 assert.ok(json.length<=end-20);
 bytes.fill(32,20,end);json.copy(bytes,20);
 assert.throws(()=>inspectContainer(bytes),/Invalid meshopt layout/);
});

test('catch unbound bones, broken timing, bad quaternions and missing root motion',()=>{
 const keys=['Hips','Spine','LeftFoot','RightFoot','LeftHand','RightHand'].map(x=>'mixamorig'+x);
 const bones=new Set(keys);
 const clip={name:'candidate',duration:1,tracks:keys.map(k=>({
  name:k+'.quaternion',times:[0,1],values:[0,0,0,1,0,0,0,1]
 }))};
 assert.throws(()=>inspectClip(clip,bones),/missing hip translation/);
 clip.tracks.push({name:'mixamorigHips.position',times:[0,1],values:[0,1,0,0,1,0]});
 assert.equal(inspectClip(clip,bones).rotations,6);
 assert.throws(()=>inspectClip(clip,new Set(keys.slice(1))),/unbound track/);
 clip.tracks[0].times[1]=0;
 assert.throws(()=>inspectClip(clip,bones),/invalid time sequence/);
 clip.tracks[0].times[1]=1;
 clip.tracks[1].values[3]=0;
 assert.throws(()=>inspectClip(clip,bones),/invalid quaternion/);
});
