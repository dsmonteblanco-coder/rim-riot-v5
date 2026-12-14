import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {athleticSteer} from '../dist/athletic-motion.mjs';
import {poseAthlete} from '../dist/athlete.mjs';
import {ballAt,newGame,startMatch} from '../dist/rules.mjs';

// Record the solved joints rather than the animation's intended targets:
// a clamped leg may otherwise look planted in state while floating on screen.
function sample(hz,seconds,move,inspect){
 const group=()=>new T.Group(),limbs=[];
 const a={hero:true,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:.986,height:1.087},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(i,l){limbs[i]=l;}}};
 const g=startMatch(newGame()),p=g.players[0];g.team=1;g.handler=5;
 Object.assign(p,{x:0,z:0,face:0,vx:0,vz:0,gait:'stance'});
 for(let j=0;j<hz*seconds;j++){
  for(let k=0;k<120/hz;k++){
   move(p,j/hz);p.x+=p.vx/120;p.z+=p.vz/120;g.time+=1/120;
  }
  poseAthlete(a,p,g,0,1/hz,ballAt);
  inspect(a,limbs,j/hz);
 }
}
test('both slide directions keep a grounded support during a sustained drive',()=>{
 for(const hz of [30,60,120])for(const sign of [-1,1]){
  sample(hz,3,p=>Object.assign(p,{gait:'slide',vx:sign*2.44}),(a,legs)=>{
   assert.ok(legs[1].heel.x-legs[0].heel.x>.19);
   for(const [k,f] of a.feet.feet.entries()){
    assert.ok(Math.abs(f.x-a.drawX)<.62);
    if(f.mode==='plant')assert.ok(legs[k].heel.y<.094);
   }
  });
 }
});
test('defender recovers a balanced wide stance after reversing a slide',()=>{
 for(const hz of [30,60,120]){
  sample(hz,5,(p,t)=>athleticSteer(p,t<1.5?2.44:t<3?-2.44:0,0,1/120,{x:p.x,z:1},true),(a,legs,t)=>{
   for(const [k,f] of a.feet.feet.entries()){
    if(f.mode==='plant')assert.ok(legs[k].heel.y<.102);
   }
   if(t>4.5){
    assert.ok(a.feet.feet.every(f=>f.mode==='plant'));
    assert.ok(legs[1].heel.x-legs[0].heel.x>.52);
    assert.ok(legs[1].wrist.x-legs[0].wrist.x>1);
    assert.ok(a.hip<.84&&a.chest.rotation.x>.15);
   }
  });
 }
});
test('running arm drive follows the opposite foot through contact',()=>{
 for(const hz of [30,60,120])for(const vz of [3.77,4.8]){
  let arm=0,leg=0,product=0;
  sample(hz,2,p=>Object.assign(p,{gait:'run',vz}),(a,[l,r],t)=>{
   if(t<.5)return;
   const wrist=l.wrist.z-r.wrist.z,foot=r.heel.z-l.heel.z;
   arm+=wrist*wrist;leg+=foot*foot;product+=wrist*foot;
  });
  assert.ok(product/Math.sqrt(arm*leg)>.91);
 }
});
