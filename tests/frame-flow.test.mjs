import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameDelta,presentFrame,captureFrame,observeFrame,makeBudget} from '../dist/frame-flow.mjs';
import {ringVertex} from '../dist/limb-surface.mjs';
import {batchArena} from '../dist/arena-batches.mjs';
import * as T from '../dist/vendor/three.module.min.js';
test('a late frame advances the shared clock without an unbounded catch-up',()=>{
 assert.equal(frameDelta(1000,1090),.09);
 assert.equal(frameDelta(1000,1400),.112);
 assert.equal(frameDelta(0,1000),0);
});
test('render interpolation synchronizes ball and actor and takes the short way around yaw',()=>{
 const old={mode:'live',handler:0,time:0,players:[{x:0,z:0,face:3.13,jump:0}]};
 const p=captureFrame(old,{x:0,y:1,z:0});
 const g={...old,players:[{x:.16,z:.09,face:-3.13,jump:.02}]};
 const b=presentFrame(g,{x:.16,y:.8,z:.09},p,.5);
 assert.equal(b.g.players[0].x,.08);assert.equal(b.ball.x,.08);
 assert.ok(Math.abs(b.g.players[0].face-Math.PI)<1e-8);
 assert.equal(g.players[0].x,.16);
 assert.equal(presentFrame({...g,mode:'rebound'},{x:.16,y:.8,z:.09},p,.5).ball.x,.16);
});
test('resolution reacts to sustained slowness, not a single spike',()=>{
 const b=makeBudget();observeFrame(b,110);
 for(let i=0;i<62;i++)observeFrame(b,16);
 assert.equal(b.level,0);
 for(let i=0;i<40;i++)observeFrame(b,44);
 assert.equal(b.level,1);
 for(let i=0;i<720;i++)observeFrame(b,16);
 assert.equal(b.level,0);
});
test('arena batching preserves geometry, material and transform while leaving glass independent',()=>{
 const root=new T.Group(),geo=new T.BoxGeometry(),mat=new T.MeshStandardMaterial();
 for(let i=0;i<6;i++){const mesh=new T.Mesh(geo,mat);mesh.position.x=i;root.add(mesh);}
 const glass=new T.Mesh(geo,new T.MeshStandardMaterial({transparent:true}));root.add(glass);
 assert.deepEqual(batchArena(T,root),{source:6,draws:1});
 assert.equal(root.children.length,2);assert.ok(root.children.includes(glass));
 const instance=root.children.find(x=>x.isInstancedMesh),last=new T.Matrix4();instance.getMatrixAt(5,last);
 assert.equal(last.elements[12],5);assert.equal(instance.material,mat);
});
test('analytic limb normals are outward, normalized and agree on the UV seam',()=>{
 const b=()=>new T.BufferAttribute(new Float32Array(6),3);
 const pos=b(),n=b(),o=new T.Vector3(),u=new T.Vector3(1,0,0),w=new T.Vector3(0,0,1),t=new T.Vector3(0,1,0);
 ringVertex(pos,n,0,o,u,w,t,0,1,.06,.04,.15,.13);
 ringVertex(pos,n,1,o,u,w,t,Math.sin(2*Math.PI),Math.cos(2*Math.PI),.06,.04,.15,.13);
 const a=new T.Vector3().fromBufferAttribute(n,0),z=new T.Vector3().fromBufferAttribute(n,1);
 assert.ok(a.z<-.98&&a.y<0&&Math.abs(a.length()-1)<1e-6&&a.distanceTo(z)<1e-6);
});
