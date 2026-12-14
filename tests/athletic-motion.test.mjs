import {test} from 'node:test';
import assert from 'node:assert/strict';
import {athleticFeet,closeoutSpeed,gaitIntent} from '../dist/athletic-motion.mjs';
import {makeFeet} from '../dist/footwork.mjs';
import {ballAt,newGame,startMatch,tick,STEP} from '../dist/rules.mjs';
import {poseAthlete} from '../dist/athlete.mjs';
import * as T from '../dist/vendor/three.module.min.js';

const dt=1/60;
function rig(){
 const group=()=>new T.Group();
 return {hero:true,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:.986,height:1.087},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(){}}};
}
test('sprint recovers a trailing heel, and cadence agrees at 30 and 60 Hz',()=>{
 const results=[30,60,120].map(hz=>{
  const feet=makeFeet(0,0,0);let toe=0,peak=0;
  for(let i=1;i<=hz*3;i++){
   const prev=feet.feet.map(f=>({...f}));
   athleticFeet(feet,{x:0,z:i*5.68/hz,vx:0,vz:5.68,face:0,gait:'run',jump:0},1/hz);
   if(feet.feet.some(f=>f.mode==='toe'))toe++;
   for(let k=0;k<2;k++){
    const f=feet.feet[k];peak=Math.max(peak,f.y);
    if(f.mode==='plant'&&prev[k].mode==='plant')assert.equal(f.z,prev[k].z);
   }
  }
  assert.ok(toe>=3&&peak>.095);
  return feet.steps;
 });
 assert.ok(results.every(n=>n>=12&&n<=16),results.join(', '));
 assert.ok(Math.max(...results)-Math.min(...results)<=1,results.join(', '));
});
test('the actual athlete keeps the feet on their own side through a defensive reversal',()=>{
 const a=rig(),g=startMatch(newGame()),p=g.players[0];
 g.team=1;g.handler=5;p.x=p.z=p.face=0;p.gait='slide';
 for(let i=0;i<216;i++){
  p.vx=i<68?2.44:i<138?-2.38:0;p.x+=dt*p.vx;
  poseAthlete(a,p,g,0,dt,ballAt);
  assert.ok(a.legs[1].boot.position.x-a.legs[0].boot.position.x>.13,'crossed at '+i);
 }
 assert.ok(a.feet.feet.every(f=>f.mode==='plant'));
});
test('holding sprint into the sideline does not run in place',()=>{
 const a=rig(),g=startMatch(newGame());const p=g.players[0];
 Object.assign(p,{x:6.9,z:5,face:Math.PI*.5});let first;
 for(let i=0;i<130;i++){
  tick(g,STEP,{x:1,z:0,boost:true});tick(g,STEP,{x:1,z:0,boost:true});
  poseAthlete(a,p,g,0,dt,ballAt);if(i===75)first=a.feet.steps;
 }
 assert.equal(p.x,7.04);assert.equal(p.vx,0);assert.equal(a.feet.steps,first);
 assert.ok(a.feet.feet.every(f=>f.y===0));
});
test('defensive approach changes from run to chop steps, slide or backpedal by distance and direction',()=>{
 const p={x:0,z:0},near={x:0,z:1.05},far={x:0,z:4.1};
 assert.equal(gaitIntent(closeoutSpeed(p,far,0,1,5.3),1,true),'run');
 assert.equal(gaitIntent(closeoutSpeed(p,near,0,1,5.3),1,true,'close'),'close');
 assert.equal(gaitIntent(closeoutSpeed(p,near,1,0,5.3),0,true,'close'),'slide');
 assert.equal(gaitIntent(closeoutSpeed(p,near,0,-1,5.3),-1,true,'close'),'back');
});
