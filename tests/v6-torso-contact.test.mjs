import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {beginMotionPossession,motionPossessionInput} from '../dist/motion-possession.mjs';
import {newGame,STEP,tick,ballAt} from '../dist/rules.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';

function endDistance(a,b,c){
 const x=c.x-b.x,z=c.z-b.z,k=Math.max(0,Math.min(1,((a.x-b.x)*x+(a.z-b.z)*z)/Math.max(1e-8,x*x+z*z)));
 return Math.hypot(a.x-b.x-x*k,a.z-b.z-z*k);
}
function segmentDistance(a,b,c,d){
 const ux=b.x-a.x,uz=b.z-a.z,vx=d.x-c.x,vz=d.z-c.z,sx=c.x-a.x,sz=c.z-a.z,det=ux*vz-uz*vx;
 const p=(sx*vz-sz*vx)/det,q=(sx*uz-sz*ux)/det;
 if(p>=0&&p<=1&&q>=0&&q<=1)return 0;
 return Math.min(endDistance(a,c,d),endDistance(b,c,d),endDistance(c,a,b),endDistance(d,a,b));
}
test('mirrored live contact keeps both rendered chest envelopes apart through the drive',async()=>{
 const {createAthlete,poseAthlete}=await pilotRig('?qa');
 const actors=[createAthlete(new T.Scene(),false,3),createAthlete(new T.Scene(),true,24)];
 await new Promise(resolve=>setImmediate(resolve));
 const marks=actors.map(a=>['Spine2','LeftArm','RightArm'].map(n=>a.hooper.bones.find(b=>b.name==='mixamorig'+n)));
 for(const hz of [30,60,120])for(const side of [-1,1]){
  const g=beginMotionPossession(newGame('drop',false,()=>.45),side);g.motionV6=true;
  for(const a of actors)resetAthletePlayback(a);
  let min=1,closeFrames=0,contact=0;
  for(let j=0;j<1.54*hz;j++){
   let prior;
   for(let k=0;k<120/hz;k++){
    const input=motionPossessionInput(g);
    prior=captureFrame(g,ballAt(g),prior);tick(g,STEP,input);
   }
   const frame=presentFrame(g,ballAt(g),prior,.5);
   const b=state=>state===frame.g?frame.ball:ballAt(state);
   for(const [k,id] of [0,5].entries())poseAthlete(actors[k],frame.g.players[id],frame.g,id,1/hz,b);
   contact=Math.max(contact,g.players[0].contact?.load??0);
   // Sample the actual skinned shoulder bases, trimming outer deltoids
   // to isolate torso interference from legal shoulder-to-arm contact.
   const [a,d]=marks.map(bs=>{
    const [sp,l,r]=bs.map(o=>o.getWorldPosition(new T.Vector3()));
    return [l.lerp(sp,.14),r.lerp(sp,.14),sp];
   });
   if(Math.abs(a[2].y-d[2].y)>.25)continue;
   const gap=segmentDistance(a[0],a[1],d[0],d[1]);
   min=Math.min(min,gap);if(gap<.20)closeFrames++;
  }
  assert.ok(contact>.25&&min>.163&&closeFrames/hz<.085,JSON.stringify({side,hz,min,contact,closeFrames}));
 }
});
