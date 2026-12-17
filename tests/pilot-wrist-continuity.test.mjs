import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {newGame,tick,STEP,ballAt} from '../dist/rules.mjs';
import {presentFrame,captureFrame} from '../dist/frame-flow.mjs';

import {pilotRig} from './fixtures/pilot-rig.mjs';

test('shipped pilot wrists retain continuity through both mirrored guard rep handoffs',async()=>{
 const {a,poseAthlete}=await pilotRig();
 const wrists=['Left','Right'].map(side=>a.hooper.bones.find(b=>b.name==='mixamorig'+side+'Hand'));
 for(const side of [-1,1]){
  const g=beginGuardRep(newGame('drop',false,()=>.45),side);
  let old=null,oldMove=null,cross=0,land=0,bounce=Infinity,pickUp=false;
  const clips=new Set();
  for(let k=0;k<350&&g.mode!=='over';k++){
   let prior;
   for(let sub=0;sub<2;sub++){prior=captureFrame(g,ballAt(g));tick(g,STEP,guardRepInput(g));}
   const shown=presentFrame(g,ballAt(g),prior,.57);
   poseAthlete(a,shown.g.players[0],shown.g,0,1/60,()=>shown.ball);
   clips.add(a.hooper.qa.clip);
   const hands=wrists.map(w=>w.getWorldPosition(new T.Vector3()));
   const d=old?hands.map((h,i)=>h.clone().sub(old[i])):null;
   if(oldMove&&d){
    const snap=Math.max(...d.map((m,i)=>m.distanceTo(oldMove[i])));
    if(g.time>=.985&&g.time<1.16)cross=Math.max(cross,snap);
    if(g.time>=2.15&&g.time<2.34)land=Math.max(land,snap);
   }
   if(g.drill.stage==='CROSS INTO GATHER'){
    bounce=Math.min(bounce,shown.ball.y);
    if(!pickUp&&a.ballOverride){
     assert.ok(bounce<.18,'the palm must not override the ball before the floor bounce');
     pickUp=true;
    }
   }
   old=hands;oldMove=d;
  }
  assert.ok(cross>0&&cross<.18,`side ${side} crossover wrist displacement change ${cross}`);
  assert.ok(land>0&&land<.185,`side ${side} recovery wrist displacement change ${land}`);
  assert.ok(pickUp&&[...clips].some(c=>c?.startsWith('rk_xo'))&&[...clips].some(c=>c?.startsWith('rk_jump')));
  assert.equal(g.score[0],2);
 }
});
