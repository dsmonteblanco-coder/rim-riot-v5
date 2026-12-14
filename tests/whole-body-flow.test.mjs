import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
import {newGame,ballAt,startMatch,tick,STEP,shootingDown,releaseShootInput} from '../dist/rules.mjs';
import {bodyFlow,sharedRelease} from '../dist/pose-flow.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';

function rig(previousFlow){
 const group=()=>new T.Group(),limbs=[];
 return {hero:true,previousFlow,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:.986,height:1.087},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(i,l){limbs[i]=l;}},limbs};
}
test('Mercer sprint no longer flips the elbow across a smooth wrist path',()=>{
 for(const hz of [30,60,120]){
  const a=rig(false),old=rig(true),g=startMatch(newGame());
  g.team=1;g.handler=5;const p=g.players[0];Object.assign(p,{hand:1,face:Math.PI,gait:'run',vx:0,vz:-5.45});
  const max=[0,0],last=[];
  for(let k=0;k<3*hz;k++){
   p.z-=5.45/hz;g.time+=1/hz;
   for(const [index,body] of [a,old].entries()){
    poseAthlete(body,p,g,0,1/hz,ballAt);
    const next=body.limbs.map(x=>x.elbow.clone());
    if(k>.5*hz)for(let j=0;j<2;j++)max[index]=Math.max(max[index],next[j].distanceTo(last[index][j]));
    last[index]=next;
   }
  }
  assert.ok(max[1]>.21&&max[0]<Math.min(7.25/hz,.56*max[1]),JSON.stringify({hz,max}));
 }
});
test('a moving tap hands the upper body into a fake without a palm flip',()=>{
 const g=startMatch(newGame('drop',false,()=>.38)),p=g.players[0],a=rig(false);
 Object.assign(g,{mode:'live',handler:0,user:0});g.match.tip=null;
 Object.assign(p,{x:0,z:-1.7,face:Math.PI,vz:-4});
 const update=()=>{for(let i=0;i<2;i++)tick(g,STEP);poseAthlete(a,p,g,0,1/60,ballAt);};
 poseAthlete(a,p,g,0,1/60,ballAt);
 shootingDown(g,'jumper');
 for(let i=0;i<5;i++)update();
 const old=a.arms.map(x=>({w:x.hand.position.clone(),q:x.hand.quaternion.clone()}));
 const rx=a.chest.rotation.x;
 assert.ok(releaseShootInput(g,.09,g.charge));
 update();
 for(let i=0;i<2;i++){
  assert.ok(old[i].q.angleTo(a.arms[i].hand.quaternion)<.47);
  assert.ok(old[i].w.distanceTo(a.arms[i].hand.position)<.12);
 }
 assert.ok(Math.abs(a.chest.rotation.x-rx)<.074);
 assert.ok(p.pivotFake);assert.equal(g.flight,null);
});
test('upper-body transition is rate-limited and converges without changing shot timing',()=>{
 const goal=[.2,.14,.1,0,.4,.27,0,0,0,0,0,0];
 let state=bodyFlow(null,goal.map(()=>0),0);
 state=bodyFlow(state,goal,1/60);
 assert.ok(state.value[4]<=4.4/60);
 for(let i=0;i<30;i++)state=bodyFlow(state,goal,1/60);
 assert.ok(state.value.every((v,i)=>Math.abs(v-goal[i])<1e-4));
 assert.equal(sharedRelease(.55,.32,0),.32);
 assert.equal(sharedRelease(.55,.32,.12),.55);
});
test('high-refresh renderer interpolates action age without changing ownership or the action instance',()=>{
 const p={x:0,z:0,face:0,jump:0,action:{kind:'jumper',age:.20,released:false}};
 const g={time:1,mode:'live',handler:0,players:[p]},ball={x:0,y:1,z:0},a=captureFrame(g,ball);
 g.time=1.02;p.action.age=.22;
 const shown=presentFrame(g,ball,a,.5).g;
 assert.ok(Math.abs(shown.players[0].action.age-.21)<1e-9);
 assert.equal(shown.players[0].action.sourceAction,p.action);assert.equal(p.action.age,.22);
 assert.equal(shown.time,1.01);
});

test('near-floor descent does not mark the feet planted before contact',()=>{
 const p={x:0,z:0,jump:.09,face:0,vx:0,vz:0,follow:0,guard:0,steal:0,hand:1,gait:'idle'};
 const a=rig(false),g={players:[p],team:0,handler:-1,time:0};
 poseAthlete(a,p,g,0,1/60,ballAt);
 assert.ok(a.feet.air);
 p.jump=.018;g.time+=1/60;poseAthlete(a,p,g,0,1/60,ballAt);
 assert.ok(a.feet.air);
 p.jump=0;g.time+=1/60;poseAthlete(a,p,g,0,1/60,ballAt);
 assert.equal(a.feet.air,false);
 assert.ok(a.feet.land>0&&a.feet.feet.some(f=>f.mode==='plant'));
});

test('a grounded player can return to the run pose while the rules still retain shot history',()=>{
 for(const hz of [30,60,120]){
  const a=rig(false),g=startMatch(newGame()),p=g.players[0];
  g.mode='shot';g.flight={};g.handler=0;
  Object.assign(p,{face:0,x:0,z:0,vx:0,vz:4.62,gait:'run',jump:0,action:{kind:'jumper',released:true,age:.49,releaseTime:.60}});
  const old=p.action;
  for(let i=0;i<Math.round(.30*hz);i++){
   p.z+=p.vz/hz;p.action.age+=1/hz;
   poseAthlete(a,p,g,0,1/hz,()=>({x:0,y:1,z:1}));
  }
  assert.ok(a.moveBody>.84&&a.chest.rotation.x>.23,{hz,blend:a.moveBody});
  assert.equal(p.action,old);assert.equal(g.mode,'shot');
  assert.ok(a.feet.feet.some(f=>f.mode==='plant'||f.mode==='toe'));
  p.vz=0;p.gait='idle';
  for(let i=0;i<Math.round(.095*hz);i++){
   p.action.age+=1/hz;
   poseAthlete(a,p,g,0,1/hz,()=>({x:0,y:1,z:1}));
  }
  assert.ok(a.moveBody>.88,'stopping reactivated the old release pose');
  assert.equal(a.recoveredShot,old);
 }
});
