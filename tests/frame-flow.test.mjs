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

test('stable near 30 Hz keeps or recovers detail; irregular doubled gaps lower it',()=>{
 const stable=makeBudget();stable.level=1;
 for(let n=0;n<240;n++)observeFrame(stable,34.5);
 assert.equal(stable.level,0);
 for(const ms of [16.67,33.33]){
  const jitter=makeBudget();
  for(let n=0;n<180;n++)observeFrame(jitter,n%5===4?2*ms:ms);
  assert.ok(jitter.level>0);
 }
});

test('the ball, velocity, crossover, and gather advance on the same render clock',()=>{
 const plan={},p={x:0,z:0,jump:0,face:0,vx:4,vz:1,vy:0,cross:.24,crossPlan:plan};
 const charge={i:0,t:.10},g={mode:'live',handler:0,time:1,players:[p],charge};
 const last=captureFrame(g,{x:0,y:.2,z:0});
 Object.assign(p,{x:.03,z:.01,vx:3,vz:.5,cross:.23});
 g.time+=1/120;charge.t+=1/120;
 const s=presentFrame(g,{x:.04,y:.25,z:0},last,.5);
 assert.equal(s.g.players[0].vx,3.5);assert.equal(s.g.players[0].cross,.235);
 assert.equal(s.g.players[0].crossPlan,plan);assert.equal(s.g.players[0].x,.015);
 assert.ok(Math.abs(s.g.charge.t-(.1+1/240))<1e-12);assert.equal(s.ball.y,.225);
 assert.equal(p.cross,.23);assert.ok(Math.abs(charge.t-(.1+1/120))<1e-12);
 p.crossPlan={};p.cross=.33;
 assert.equal(presentFrame(g,{x:0,y:0,z:0},last,.5).g.players[0].cross,.33,'never blend the old crossover into a new one');
});

test('a finish preview advances between its 120-Hz updates at slower replay speeds',async()=>{
 const {startReplay,stepReplay}=await import('../dist/finish-replay.mjs');
 const {ballAt,STEP}=await import('../dist/rules.mjs');
 for(const kind of ['shot','layup','dunk']){
  const rep=startReplay(kind);let previous=-1,advancing=0,interpolated=0;
  for(let i=0;i<496;i++){
   const g=stepReplay(rep,STEP/4),s=presentFrame(g,ballAt(g),rep.previous,rep.carry/STEP);
   const t=s.g.time;
   if(rep.previous&&g.mode!=='over'){
    if(t>previous+1e-8)advancing++;
    if(t>rep.previous.time+1e-8&&t<g.time-1e-8)interpolated++;
   }
   previous=t;
  }
  assert.ok(advancing>400&&interpolated>310,kind+' '+advancing+' '+interpolated);
 }
});
