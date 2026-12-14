import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createAthlete,poseAthlete} from '../dist/athlete.mjs';
import {ballAt,dribbleMove,newGame,RIM,shootingDown,shootingUp,startMatch,STEP,tick} from '../dist/rules.mjs';

function mercer(){
 const prev=globalThis.document,gradient={addColorStop(){}};
 const ctx={createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillRect(){},fillText(){}};
 try{
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  const a=createAthlete(new T.Scene(),false,'03');
  for(const arm of a.arms){
   const update=arm.update;
   arm.update=(shoulder,elbow,wrist)=>{
    arm.elbow=elbow;
    update(shoulder,elbow,wrist);
   };
  }
  return a;
 }finally{globalThis.document=prev;}
}
function measure(hz,kind,speed,range,delay,hand){
 const a=mercer(),g=startMatch(newGame('drop',false,()=>.8)),p=g.players[0];
 g.drill={};
 Object.assign(p,{x:0,z:RIM.z+range+speed*.6,vx:0,vz:-speed,face:Math.PI,gait:speed?'run':'idle',hand});
 const input={x:0,z:-speed/4.62,boost:true};
 let prev,wrist=0,elbow=0,rotation=0;
 for(let i=0;i<Math.ceil(1.65*hz);i++){
  if(i===Math.round(.6*hz))assert.ok(dribbleMove(g));
  if(i===Math.round((.6+delay)*hz)){
   shootingDown(g);assert.equal(g.charge.look.kind,kind);
  }
  for(let k=0;k<120/hz;k++){
   if(g.charge?.t>=g.charge?.look.target)shootingUp(g);
   tick(g,STEP,input);
  }
  poseAthlete(a,p,g,0,1/hz,ballAt);
  const next=a.arms.map(arm=>({wrist:arm.hand.position.clone(),elbow:arm.elbow,rotation:arm.hand.quaternion.clone()}));
  if(prev&&p.action){
   for(const [j,v] of next.entries()){
    wrist=Math.max(wrist,prev[j].wrist.distanceTo(v.wrist));
    elbow=Math.max(elbow,prev[j].elbow.distanceTo(v.elbow));
    rotation=Math.max(rotation,prev[j].rotation.angleTo(v.rotation));
   }
  }
  prev=next;
 }
 assert.ok(g.events.includes('shot'));
 return {wrist,elbow,rotation};
}
test('crossover to shot reaches from the previous hand pose instead of snapping arms or palms',()=>{
 for(const hz of [30,60,120])for(const hand of [-1,1]){
  for(const [kind,speed,range,delay] of [['pull-up',4,4,0],['jumper',0,4,0],['layup',2,1.8,.3]]){
   const m=measure(hz,kind,speed,range,delay,hand);
   assert.ok(m.wrist*hz<8,kind+' '+m.wrist);
   assert.ok(m.rotation*hz<28.01,kind+' '+m.rotation);
  }
 }
});
test('the guide elbow clears the chest as the scoring hand rises for a dunk',()=>{
 for(const hz of [30,60,120])for(const hand of [-1,1]){
  const m=measure(hz,'dunk',3.3,1,.1,hand);
  assert.ok(m.elbow*hz<10,'elbow speed '+m.elbow*hz);
  assert.ok(m.wrist*hz<8,'wrist speed '+m.wrist*hz);
 }
});
