import test from 'node:test';
import assert from 'node:assert/strict';
import {athleticFeet} from '../dist/athletic-motion.mjs';
import {makeFeet} from '../dist/footwork.mjs';
import {planFinish,finishSample,finishFeet} from '../dist/finish-flow.mjs';
import {startReplay,stepReplay} from '../dist/finish-replay.mjs';

const support=f=>f.mode==='plant'&&f.y===0||f.mode==='toe'&&f.pitch>0;
const advance=(feet,flow,t)=>{
 flow.age=t;
 flow.sample=finishSample(flow.plan,t);
 finishFeet(feet,flow,flow.sample);
};

test('swing-to-gather retains a support through both approach feet, both hands and both drive speeds',()=>{
 const dt=1/120;
 for(const kind of ['layup','dunk'])for(const hand of [-1,1])for(const vz of [3.77,4.62]){
  const lay=kind==='layup',lead=hand===1?1:0;
  const plan=planFinish({x:0,z:0,vx:0,vz,face:0,hand},{kind,target:lay?.51:.50},{x:0,z:lay?1.89:1});
  const phases=new Set();
  for(let n=81;n<141;n++){
   const feet=makeFeet(0,-n*dt*vz,0),flow={plan};
   for(let j=1;j<=n;j++)athleticFeet(feet,{x:0,z:(j-n)*dt*vz,face:0,vx:0,vz,jump:0,gait:'run'},dt);
   phases.add(feet.swing?.i);
   for(let k=1;k*dt<plan.liftAt;k++){
    const before=feet.feet.map(f=>({...f}));
    advance(feet,flow,k*dt);
    assert.ok(feet.feet.some(support),'both shoes off the floor before takeoff');
    for(let i=0;i<2;i++){
     const a=before[i],b=feet.feet[i];
     if(a.mode==='plant'&&b.mode==='plant'){
      assert.equal(a.x,b.x);assert.equal(a.z,b.z);
     }
     assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<11*dt,'foot swept too quickly');
     assert.ok(Math.abs(b.z-flow.sample.z)<.80,'foot stranded behind the drive');
    }
    if(plan.liftAt-k*dt<.04){
     assert.ok(support(feet.feet[1-lead]));
     assert.equal(support(feet.feet[lead]),!lay);
    }
   }
   advance(feet,flow,plan.liftAt);
   assert.ok(lay?feet.feet[lead].y>.10:feet.feet.every(support));
  }
  assert.ok(phases.has(0)&&phases.has(1));
 }
});

test('actual finish replay catches the drift in a handed stance, then holds both anchors',()=>{
 for(const hz of [30,60,120])for(const kind of ['layup','dunk'])for(const hand of [-1,1]){
  const rep=startReplay(kind),p=rep.state.players[0],feet=makeFeet(p.x,p.z,p.face);
  p.hand=hand;
  let landing,frames=0;
  for(let k=0;k<2*hz;k++){
   stepReplay(rep,1/hz);
   const flow=p.finishFlow;
   if(!flow){
    if(landing)continue;
    athleticFeet(feet,{...p,gait:'run'},1/hz);
    continue;
   }
   finishFeet(feet,flow,p);
   if(!flow.sample.landed)continue;
   const loc=feet.feet.map(f=>[f.x,f.z]);
   assert.ok(feet.feet.every(support));
   if(!landing){
    landing=loc;
    const s=flow.plan,dx=loc[1][0]-loc[0][0],dz=loc[1][1]-loc[0][1];
    const width=dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw);
    const stagger=hand*(dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw));
    assert.ok(kind==='layup'?width>.29&&width<.34&&stagger>.16:width>.37&&stagger>.06);
    const stop=finishSample(s,s.endAt);
    assert.ok(Math.hypot((loc[0][0]+loc[1][0])/2-s.x-stop.x,
     (loc[0][1]+loc[1][1])/2-s.z-stop.z)<.07);
   }
   assert.deepEqual(loc,landing);assert.equal(feet.next,hand===1?0:1);frames++;
  }
  assert.ok(frames>=Math.floor(.18*hz),'landing was not observed through recovery');
  assert.equal(rep.state.score[0],2);
 }
});
