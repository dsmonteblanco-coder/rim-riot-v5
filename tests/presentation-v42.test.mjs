import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {batchArena} from '../dist/arena-batches.mjs';
import {broadcastFov,cameraEye} from '../dist/broadcast-camera.mjs';
import {floorSheen} from '../dist/arena-finish.mjs';

test('broadcast framing transitions smoothly near square without rotating the rails',()=>{
 assert.equal(broadcastFov(.46),75);assert.equal(broadcastFov(2.17),49);
 for(let a=.78;a<1.16;a+=.001) {
  assert.ok(broadcastFov(a)>=broadcastFov(a+.001));
  assert.ok(broadcastFov(a)-broadcastFov(a+.001)<.13);
 }
 const headings=[6,10,16].map((dist,i)=>{
  const look={x:i,y:i*.4,z:12-i*4}, eye=cameraEye({look,dist});
  return Math.atan2(eye.z-look.z,eye.x-look.x);
 });
 assert.ok(headings.every(x=>Math.abs(x-headings[0])<1e-10));
});
test('arena lighting follows both mirrored floor instances without sampling a reflection texture',()=>{
 const m=new T.MeshStandardMaterial();floorSheen(m);
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <opaque_fragment>'};
 m.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/arenaFloorXZ=vec2\(position.x,-position.y\)/);
 assert.doesNotMatch(shader.vertexShader,/modelMatrix/);
 assert.match(shader.fragmentShader,/sideline/);
 assert.doesNotMatch(shader.fragmentShader,/texture2D|sampler|pow\(|exp\(/);
});
test('identical LED meshes with independently constructed materials batch while layer, tint and shadow differ',()=>{
 const geometry=new T.BoxGeometry(2,.1,.1), root=new T.Group(), m=(color)=>new T.Mesh(geometry,new T.MeshBasicMaterial({color}));
 const first=m(0xdef3ff),second=m(0xdef3ff),different=m(0xfeba87),layered=m(0xdef3ff),shadow=m(0xdef3ff);
 second.position.x=4;layered.layers.set(2);shadow.castShadow=true;
 for(const o of [first,second,different,layered,shadow])root.add(o);
 assert.deepEqual(batchArena(T,root),{source:2,draws:1});
 const batch=root.children.find(x=>x.isInstancedMesh);
 assert.equal(batch.count,2);
 assert.deepEqual(root.children.filter(x=>!x.isInstancedMesh),[different,layered,shadow]);
 const matrix=new T.Matrix4();batch.getMatrixAt(1,matrix);
 assert.equal(matrix.elements[12],4);
});
