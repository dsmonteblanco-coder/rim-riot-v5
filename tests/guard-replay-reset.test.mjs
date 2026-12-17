import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {newGame,tick,STEP,ballAt} from '../dist/rules.mjs';
import {presentFrame,captureFrame} from '../dist/frame-flow.mjs';

test('ten in-place Mercer guard replays reset the exact same rig and joint trail',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa&view=guard&player=pilot&rebuild=1');
 const h=a.hooper, limbs=['Left','Right'].map(s=>['Arm','ForeArm','Hand'].map(b=>h.bones.find(n=>n.name==='mixamorig'+s+b)));
 const sample=b=>b.getWorldPosition(new T.Vector3());
 const run=()=>{
  resetAthletePlayback(a);
  const g=beginGuardRep(newGame('drop',false,()=>.45)),frames=[];
  let crossed=0,center=0;
  while(g.mode!=='over'){
   let prior;
   for(let k=0;k<2;k++){prior=captureFrame(g,ballAt(g));tick(g,STEP,guardRepInput(g));}
   const {g:p,ball}=presentFrame(g,ballAt(g),prior,.57);
   poseAthlete(a,p.players[0],p,0,1/60,()=>ball);
   frames.push(h.bones.map(sample));
   if(['SPRINT','PLANT','RECOVER'].includes(g.drill.stage)){
    const [L,R]=limbs.map(s=>s.map(sample)),axis=L[0].clone().sub(R[0]).normalize(),mid=L[0].clone().add(R[0]).multiplyScalar(.5);
    if(L[2].clone().sub(R[2]).dot(axis)<-.015)crossed++;
    if(L[1].clone().sub(mid).dot(axis)<-.02||R[1].clone().sub(mid).dot(axis)>.02)center++;
   }
  }
  return {frames,crossed,center};
 };
 const first=run(),deviations=[];
 for(let n=2;n<=10;n++){
  const x=run();assert.equal(x.frames.length,first.frames.length);
  let peak=0,at=0,joint='';
  for(let k=0;k<x.frames.length;k++)for(let i=0;i<h.bones.length;i++){
   const d=x.frames[k][i].distanceTo(first.frames[k][i]);
   if(d>peak){peak=d;at=k;joint=h.bones[i].name;}
  }
  deviations.push({n,peak,at,joint,crossed:x.crossed,center:x.center});
 }
 assert.equal(first.crossed,0);assert.equal(first.center,0);
 assert.ok(deviations.every(d=>d.peak<1e-5),'replay inherited previous presentation state');
});
