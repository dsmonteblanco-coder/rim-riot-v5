import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGuard,tickGuard,demoInput} from '../dist/rebuild/core.mjs';
import {solvePose,GUARD_RIG as R} from '../dist/rebuild/pose.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,`${a} ≠ ${b}`);
function take(side) {
 let pose,state=createGuard({side});const out=[];
 for(let i=0;i<520&&!state.done;i++){
  tickGuard(state,demoInput(state));pose=solvePose(state,pose);
  out.push({pose,phase:state.phase,owner:state.ball.owner,hand:state.body.hand,
    plant:state.plant?.side,ball:{...state.ball},time:state.time});
 }
 assert.equal(state.done,true);
 return out;
}
test('both directions replay deterministically and preserve anatomical segment lengths through every phase',()=>{
 for(const side of [1,-1]){
  const frames=take(side);assert.deepEqual(frames,take(side));
  const phases=new Set(frames.map(f=>f.phase));
  for(const phase of ['drive','plant','crossover','gather','jump','release','land','recovery'])assert.ok(phases.has(phase));
  for(const {pose:p} of frames)for(let i=0;i<2;i++){
   near(distance(p.shoulders[i],p.elbows[i]),R.humerus);near(distance(p.elbows[i],p.wrists[i]),R.forearm);
   near(distance(p.hips[i],p.knees[i]),R.thigh);near(distance(p.knees[i],p.ankles[i]),R.shin);
  }
 }
});
test('weight stays on the loaded ground contact during plant, crossover and gather',()=>{
 for(const side of [1,-1]){
  const f=take(side);
  for(let j=1;j<f.length;j++){
   const cur=f[j],last=f[j-1],p=cur.pose;
   if(['plant','crossover','gather'].includes(cur.phase))assert.equal(p.plant[cur.plant===1?0:1],true);
   for(let i=0;i<2;i++)if(p.plant[i]){
    near(p.ankles[i].y,R.ankleFloor);
    if(last.pose.plant[i])assert.ok(distance(p.ankles[i],last.pose.ankles[i])<.000001);
   }
   if(['jump','release'].includes(cur.phase))assert.deepEqual(p.plant,[false,false]);
   if(cur.phase==='land'&&last.phase!=='land'){
    for(let k=0;k<2;k++)assert.ok(distance(p.ankles[k],last.pose.ankles[k])<.040);
   }
  }
 }
});
test('palms stay separated and track only the hand(s) that own the ball',()=>{
 for(const side of [1,-1]){
  const f=take(side);
  const owners=new Set(f.filter(r=>r.pose.contacts.some(Boolean)).map(r=>r.owner));
  for(const name of ['dribble','twoHands','shootingHand'])assert.ok(owners.has(name));
  for(const r of f){
   if(r.owner==='loose'||r.owner==='flight')assert.deepEqual(r.pose.contacts,[false,false]);
   if(r.owner==='shootingHand')assert.equal(r.pose.contacts[r.hand===1?1:0],false);
   assert.ok(distance(r.pose.wrists[0],r.pose.wrists[1])>.18);
  }
  for(let i=1;i<f.length;i++){
   for(let k=0;k<2;k++)assert.ok(distance(f[i].pose.wrists[k],f[i-1].pose.wrists[k])<.062);
   assert.ok(Math.abs(f[i].pose.pelvis.y-f[i-1].pose.pelvis.y)<.041);
  }
 }
});
test('left and right choreography mirror across court center without changing timing',()=>{
 const a=take(1),b=take(-1);assert.equal(a.length,b.length);
 for(let k=0;k<a.length;k++){
  const p=a[k].pose,q=b[k].pose;assert.equal(a[k].time,b[k].time);
  near(p.pelvis.x,-q.pelvis.x);near(p.pelvis.z,q.pelvis.z);
  for(let i=0;i<2;i++){
   near(p.wrists[i].x,-q.wrists[1-i].x);near(p.wrists[i].y,q.wrists[1-i].y);
   near(p.ankles[i].z,q.ankles[1-i].z);
  }
 }
});
