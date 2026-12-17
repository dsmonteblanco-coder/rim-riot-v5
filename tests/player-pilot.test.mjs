import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from '../dist/vendor/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
import {clone} from '../dist/vendor/addons/utils/SkeletonUtils.js';
import {applyPilotShell,pilotVertex} from '../dist/player-pilot.mjs';
test('the pilot taper leaves upper extremities and the shorts seam alone',()=>{
 for(const sign of [-1,1]){
  assert.deepEqual(pilotVertex('RR_Body',sign*.7,.49,.12),[sign*.7,.49,.12]);
  assert.deepEqual(pilotVertex('RR_Shorts',sign*.22,-.02,.09),[sign*.22,-.02,.09]);
  assert.ok(Math.abs(pilotVertex('RR_Jersey',sign*.25,.45,.1)[0])>.25);
  assert.ok(Math.abs(pilotVertex('RR_Jersey',sign*.25,.16,.1)[0])<.25);
 }
});
test('one pilot shell changes only the three intended meshes and preserves real rig bindings',async()=>{
 const contents=await readFile(new URL('../dist/assets/v2/hooper.glb',import.meta.url));
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 loader.register(()=>({name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(null)}));
 const g=await loader.parseAsync(contents.buffer.slice(contents.byteOffset,contents.byteOffset+contents.byteLength),'');
 const m=clone(g.scene),other=clone(g.scene);
 assert.deepEqual(applyPilotShell(m).sort(),['RR_Body','RR_Jersey','RR_Shorts']);
 assert.deepEqual(applyPilotShell(m),[]);
 for(const part of ['RR_Body','RR_Jersey','RR_Shorts']){
  const p=m.getObjectByName(part),old=g.scene.getObjectByName(part);
  assert.notEqual(p.geometry,old.geometry);
  assert.equal(other.getObjectByName(part).geometry,old.geometry);
  assert.deepEqual(p.skeleton.boneInverses,old.skeleton.boneInverses);
  for(const k of ['skinIndex','skinWeight','uv'])assert.deepEqual(p.geometry.getAttribute(k),old.geometry.getAttribute(k));
  const P=p.geometry.getAttribute('position'),N=p.geometry.getAttribute('normal');
  assert.equal(P.count,old.geometry.getAttribute('position').count);
  assert.ok(P.array.every(Number.isFinite));assert.ok(N.array.every(Number.isFinite));
  for(let i=0;i<N.count;i++)assert.ok(Math.abs(Math.hypot(N.getX(i),N.getY(i),N.getZ(i))-1)<.0001);
 }
 assert.equal(m.getObjectByName('RR_Shoes_L').geometry,g.scene.getObjectByName('RR_Shoes_L').geometry);
});
