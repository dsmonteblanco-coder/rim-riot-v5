import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {beginFinishPractice} from '../dist/finish-practice.mjs';
import {RIM,STEP,newGame,driveFinish,dribbleSample,tick,ballAt,gatherEntry} from '../dist/rules.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';

test('5-on-5 Dunk button carries high and drops through the real rim; farther entries give layups',()=>{
 for(const hand of [-1,1])for(const d of [.62,.84,1.28,1.57,2.2]){
  const g=beginFinishPractice(newGame('drop',false,()=>.45),hand);g.motionV6=true;
  const p=g.players[0],yaw=Math.atan2(-hand*.49,-1);
  Object.assign(p,{x:-Math.sin(yaw)*d,z:RIM.z-Math.cos(yaw)*d,face:yaw,vx:d<.9?0:2.7*Math.sin(yaw),vz:d<.9?0:2.7*Math.cos(yaw)});
  assert.ok(driveFinish(g));
  assert.equal(g.charge.look.kind,d<1.6?'dunk':'layup');
  let shot,sampleBefore;
  for(let f=0;f<190&&!g.events.includes('make');f++){
   sampleBefore=ballAt(g);tick(g,STEP);
   if(g.flight&&!shot){
    shot=g.flight;
    assert.ok(Math.hypot(shot.start.x-sampleBefore.x,shot.start.y-sampleBefore.y,shot.start.z-sampleBefore.z)<.08,'release teleported the ball');
    if(d<1.6){
     assert.equal(shot.dunk,true);assert.ok(shot.body.vy<-1.5);
     assert.ok(shot.start.y>RIM.y+.14&&Math.hypot(shot.start.x,shot.start.z-RIM.z)<.12);
    }
   }
  }
  assert.equal(g.score[0],2);
  assert.equal(g.events.includes('dunk release'),d<1.6);
  if(d<1.6)assert.ok(shot.scoredAt<.12,'the ball floated above the basket');
 }
});

test('the owning hand meets the held dribble and the dunk in the same 5-on-5 rig',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa');
 for(const hand of [-1,1])for(const hz of [30,60,120]){
  const g=beginFinishPractice(newGame('drop',false,()=>.45),hand);g.motionV6=true;resetAthletePlayback(a);
  const p=g.players[0];let dribbles=0,finishes=0,triggered=false;
  for(let f=0;f<2.1*hz&&g.mode!=='inbound';f++){
   const t=g.time;
   if(t>.82&&!triggered){assert.ok(driveFinish(g));triggered=true;}
   for(let j=0;j<120/hz;j++)tick(g,STEP);
   poseAthlete(a,p,g,0,1/hz,ballAt);
   const b=ballAt(g),k=a.hooper.st.armRig?.sides?.find(S=>S.sg===hand)?.mid;
   const holding=g.mode==='live'&&!g.charge&&t>.16&&b.y>.65&&dribbleSample(p,g.time).grip>.93;
   const dunking=g.charge?.look.kind==='dunk'&&g.charge.t>.22&&gatherEntry(g.charge)>.98;
   if(!k||!holding&&!dunking)continue;
   const gap=k.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3(b.x,b.y,b.z));
   assert.ok(gap>.06&&gap<.19,`hand gap: ${gap} / ${hand} / ${hz} / ${g.time}`);
   assert.equal(a.ballOverride,null);
   if(holding)dribbles++;if(dunking)finishes++;
  }
  assert.ok(dribbles>=1&&finishes>=6&&g.events.includes('dunk release'),[hand,hz,dribbles,finishes,g.events]);
 }
});
