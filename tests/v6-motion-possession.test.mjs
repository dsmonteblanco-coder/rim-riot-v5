import {Vector3} from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
import {beginMotionPossession,motionPossessionInput} from '../dist/motion-possession.mjs';
import {newGame,tick,STEP,ballAt,gatherEntry} from '../dist/rules.mjs';
test('live contact, same release, planted shoes and shooting-hand contact at 30/60/120 Hz',async()=>{
const {a,poseAthlete}=await pilotRig('?qa');
const baseline=new Map();
for(const enabled of [false,true])for(const hz of [30,60,120])for(const side of [-1,1]){
 resetAthletePlayback(a);
 const g=beginMotionPossession(newGame('drop',false,()=>.45),side);g.motionV6=enabled;
 const p=g.players[0],wrist=a.hooper.bones.find(b=>b.name==='mixamorig'+(side<0?'Left':'Right')+'HandMiddle1');
 let contact=0,near=0,drawSnap=0,oldBall=null,lowest=9,peakHand=0,closest=9,launch,plant=0,guideClear=9;const phases={};
 for(let f=0;f<500&&g.mode!=='over';f++){
  let prior;
  for(let i=0;i<120/hz;i++){
   prior=captureFrame(g,ballAt(g),prior);tick(g,STEP,motionPossessionInput(g));launch??=g.flight?.start;
  }
  const s=presentFrame(g,ballAt(g),prior,.85);
  poseAthlete(a,s.g.players[0],s.g,0,1/hz,()=>s.ball);
  const b=a.ballOverride?.clone()??new Vector3(s.ball.x,s.ball.y,s.ball.z);
  const c=s.g.charge;
  if(c){
   const gap=wrist.getWorldPosition(new Vector3()).distanceTo(b);
   lowest=Math.min(lowest,b.y);
   if(oldBall)drawSnap=Math.max(drawSnap,b.distanceTo(oldBall));
   if(p.jump>.10&&gatherEntry(c)>.95){near++;peakHand=Math.max(peakHand,gap);closest=Math.min(closest,gap);}
   const pa=a.hooper.pullSupport?.anchor;
   if(pa&&s.g.players[0].moveShot?.age<.33)pa.forEach((v,i)=>{
    if(v&&s.g.players[0].moveShot.age>(i===(p.hand>0?1:0)?.139:.257)+.055)
     plant=Math.max(plant,v.distanceTo(a.hooper.st.armRig.feet[i+2].getWorldPosition(new Vector3())));
   });
  }
  if(enabled&&p.action?.released&&p.action.age>=.06&&p.action.age<=.14&&p.jump>.1){
   const others=a.hooper.st.armRig.sides;
   const guide=others.find(o=>o.sg===side).mid.getWorldPosition(new Vector3());
   const main=others.find(o=>o.sg===-side).mid.getWorldPosition(new Vector3());
   guideClear=Math.min(guideClear,guide.sub(main).dot(new Vector3(Math.cos(a.yaw)*side,0,-Math.sin(a.yaw)*side)));
  }
  oldBall=b;
  phases[g.motionRep.phase]=(phases[g.motionRep.phase]??0)+1;
 }
 const key=side+':'+hz;
 assert.equal(g.last,'POSSESSION COMPLETE');
 assert.ok(g.motionRep.contact>.25&&g.motionRep.firstStep>.2);
 assert.ok(g.events.includes('make')&&g.score[0]===3);
 assert.ok(phases['PLANT']>0&&phases['CROSSOVER']>0&&phases['LAND']>0);
 assert.ok(near>=4);
 if(!enabled)baseline.set(key,{launch,drawSnap});
 else{
   const old=baseline.get(key);
   assert.ok(drawSnap<old.drawSnap*.60, 'rendered ball still jumps at the gather');
   assert.ok(peakHand<.16&&closest>.075,'shooting knuckles miss or go through the ball');
   assert.ok(plant<.03,'plant slipped: '+plant);
   assert.ok(guideClear>.085&&guideClear<9,'guide hand crossed the shooting hand after release: '+guideClear);
   assert.ok(Math.hypot(launch.x-old.launch.x,launch.y-old.launch.y,launch.z-old.launch.z)<1e-9);
 }

}
});
