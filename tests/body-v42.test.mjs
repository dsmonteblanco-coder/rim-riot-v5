import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
import {shoeSupport,courtMovement} from '../dist/court-movement.mjs';
import {newGame,startMatch,ballAt} from '../dist/rules.mjs';

const rig=()=>{
 const node=()=>new T.Group();
 return {hero:false,root:node(),head:node(),pelvisMesh:node(),chest:node(),
  profile:{width:1,height:1},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:node(),short(){},update(){}})),arms:[0,1].map(()=>({delt:node(),hand:node(),update(){}}))};
};

test('center of pressure follows both planted shoes, yields to the advancing shoe at toe-off, and ignores swings',()=>{
 const feet=[{x:-.27,z:-.35,mode:'toe',pitch:0},{x:.24,z:.12,mode:'plant'}];
 const start=shoeSupport(feet,0,0,0);
 feet[0].pitch=.38;
 const push=shoeSupport(feet,0,0,0);
 assert.ok(push.side-start.side>.10&&push.depth-start.depth>.09);
 feet[0].mode='swing';feet[0].x=100;feet[0].z=-100;
 assert.deepEqual(shoeSupport(feet,0,0,0),{side:.24,depth:.12,contact:1});
 feet[1].mode='swing';
 assert.deepEqual(shoeSupport(feet,0,0,0),{side:0,depth:0,contact:0});
});

test('full-roster body takes load during run and cut without altering grounded shoe locations',()=>{
 for(const hz of [30,60,120]){
  const dt=1/hz,max=Array(10).fill(0),maxSway=[0,0],lastSway=Array(10);
  const g=startMatch(newGame());
  g.team=1;g.handler=-1;
  const bodies=g.players.map(()=>[rig(),rig()]);
  g.players.forEach((p,i)=>Object.assign(p,{x:(i%5-2)*2,z:i<5?-2:2,vx:0,vz:4.42+(i%5)*.205,face:0,gait:'run',hand:i%2?1:-1}));
  for(let k=0;k<Math.round(1.30*hz);k++){
   const age=k*dt;
   g.time=age;
   for(const [i,p] of g.players.entries()){
    if(age>.50&&age<.78){const turn=(i%2?1:-1)*1.35*(age-.50)/.28,speed=4.42+(i%5)*.205;p.vx=speed*Math.sin(turn);p.vz=speed*Math.cos(turn);p.face=turn*.84;p.motionLoad=.65;}
    if(age>.78){p.vx*=Math.exp(-9*dt);p.vz*=Math.exp(-9*dt);p.motionLoad*=Math.exp(-9*dt);}
    p.x+=p.vx*dt;p.z+=p.vz*dt;
    const [modern,old]=bodies[i];
    poseAthlete(modern,p,g,i,dt,ballAt);
    poseAthlete(old,{...p,previousWeightTransfer:true},g,i,dt,ballAt);
    max[i]=Math.max(max[i],Math.abs(modern.locomotion.weight));
    assert.equal(old.locomotion.weight,0);
    assert.ok(modern.feet.feet.every((f,k)=>f.x===old.feet.feet[k].x&&f.z===old.feet.feet[k].z&&f.y===old.feet.feet[k].y));
    const probs=[modern,old].map(a=>a.chest.position.x);
    if(lastSway[i])for(let j=0;j<2;j++)maxSway[j]=Math.max(maxSway[j],Math.abs(probs[j]-lastSway[i][j]));
    lastSway[i]=probs;
   }
  }
  assert.ok(max.every(n=>n>.013&&n<.11),JSON.stringify({hz,max,maxSway}));
  assert.ok(maxSway[0]<2.1/hz,JSON.stringify({hz,max,maxSway}));
  if(process.env.BODY_V42_REPORT)console.log(JSON.stringify({hz,minRosterSupport:Math.min(...max),maxRosterSupport:Math.max(...max),baselineSupport:0,peakChestDelta:maxSway}));
 }
});

test('fore-aft support carries no brake bias at steady sprint and settles without a one-frame jump',()=>{
 for(const hz of [30,60,120]){
  let state;const dt=1/hz;let peak=0,delta=0;
  for(let i=0;i<hz;i++){
   const vz=4.62*Math.max(0,1-Math.max(0,i*dt-.28)/.20),prev=state?.balance??0;
   state=courtMovement(state,{dt,vx:0,vz,face:0,step:.28,left:true,guard:0,on:false,footLead:.53,
    support:.25,supportDepth:.34,supportContact:1});
   if(i*dt<.27)assert.equal(state.balance,0);
   peak=Math.max(peak,state.balance);delta=Math.max(delta,Math.abs(state.balance-prev));
  }
  assert.ok(peak>.019&&peak<.052);assert.ok(delta<.42/hz);assert.ok(state.balance<.0025);
 }
});
