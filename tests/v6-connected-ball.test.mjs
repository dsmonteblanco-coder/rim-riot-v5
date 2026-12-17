import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
import {beginFinishPractice} from '../dist/finish-practice.mjs';
import {liveDribbleCycle,sampleBounce} from '../dist/feel-physics.mjs';
import {newGame,tick,STEP,ballAt,gatherEntry,dribbleSample,shootingDown,shootingUp} from '../dist/rules.mjs';

const controls=(x=0,boost=false)=>({x,z:0,boost});
const pos=b=>new Vector3(b.x,b.y,b.z);
function possession(hand){
 const g=beginFinishPractice(newGame('drop',false,()=>.45),hand);
 g.motionV6=true;
 Object.assign(g.players[0],{x:0,z:-1.85,face:Math.PI,hand});
 for(let i=1;i<10;i++)Object.assign(g.players[i],{x:(i<5?-1:1)*(5.5+(i%3)*.30),z:2+(i%5)*1.1});
 return g;
}

test('a palm push commits speed continuously; only floor impact jumps the velocity',()=>{
 for(const h of [.86,.94,1.04]){
  const c=liveDribbleCycle(h),at=t=>sampleBounce(t,c);
  for(const t of [c.stroke,c.len]) {
   const a=at(t-1e-6),b=at(t+1e-6);
   assert.ok(Math.abs(a.y-b.y)<.00003);
   assert.ok(Math.abs(a.vy-b.vy)<.0001);
  }
  const drop=at(c.down-1e-6),rise=at(c.down+1e-6);
  assert.ok(drop.y<.12302&&rise.y<.12302);
  assert.ok(Math.abs(rise.vy/(-drop.vy)-.78)<.00005);
  assert.ok(drop.grip<.001&&rise.grip<.001);
  assert.ok(at(c.len-.01).grip>.99&&at(.01).grip>.99);
 }
});

test('a Shoot press after an ordinary push does not erase the airborne bounce',()=>{
 const g=possession(1),p=g.players[0],cycle=liveDribbleCycle(1.04);
 p.bounce={time:.114,cycle,impacts:0};
 assert.ok(dribbleSample(p,g.time).grip<.54);
 shootingDown(g,'jumper');
 assert.ok(g.charge?.linkedJumper&&g.charge.dribble.pickupDelay>.01);
 const floorAt=g.charge.dribble.pickupDelay;
 while(g.charge.t+STEP<floorAt){
  assert.equal(gatherEntry(g.charge),0);
  tick(g,STEP,controls());
 }
 assert.ok(ballAt(g).y<.172);
});

test('live idle, run, and sprint dribbles and ordinary jumpers share one ball clock at 30/60/120 Hz',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa');
 for(const mode of ['stand','moving','sprint'])for(const hand of [-1,1])for(const hz of [30,60,120]){
  resetAthletePlayback(a);
  const g=possession(hand),p=g.players[0],id=mode+'/'+hand+'/'+hz;
  let sprintFrames=0,prev,old,started=false,released=false,shown=0,releaseGap=Infinity,shotSamples=0,lastRiseGap=0,held=0,lowest=9,topSpeed=0,speed=0;
  for(let f=0;f<3*hz&&g.score[0]===0;f++){
   if(!started&&g.time>1.12){shootingDown(g,'jumper');started=!!g.charge;}
   if(!released&&g.charge&&g.charge.t>=g.charge.look.target-1e-7){shootingUp(g);released=!g.charge;}
   const input=mode==='stand'||started?controls():controls(hand*(mode==='sprint'?1:.86),mode==='sprint');
   for(let j=0;j<120/hz;j++){prev=captureFrame(g,ballAt(g),prev);tick(g,STEP,input);}
   const shownFrame=presentFrame(g,ballAt(g),prev,.83);
   const pg=shownFrame.g,c=pg.charge,b=pos(shownFrame.ball);
   poseAthlete(a,pg.players[0],pg,0,1/hz,()=>shownFrame.ball);
   const arm=a.hooper.st.armRig.sides.find(S=>S.sg===hand),k=arm.mid.getWorldPosition(new Vector3());
   const local=k.clone().sub(a.root.position);
   if(g.time>.30&&!started&&g.mode==='live'){
    topSpeed=Math.max(topSpeed,Math.hypot(p.vx,p.vz));
    if(p.sprintIntent&&a.hooper.gait==='sprint')sprintFrames++;
    assert.equal(a.ballOverride,null,'no render-only dribble path');
    lowest=Math.min(lowest,b.y);
    if(old)speed=Math.max(speed,local.distanceTo(old.local)*hz);
    if(dribbleSample(p,g.time).grip>.93){
     held++;
     const d=k.distanceTo(b);
     assert.ok(d>.06&&d<.22,'held dribble gap '+d+' '+id);
    }
   }
   if(c&&gatherEntry(c)>.94){
    assert.equal(a.ballOverride,null,'no render-only jumper path');
    const d=k.distanceTo(b);
    assert.ok(d<.23&&d>.06,'jumper cradle '+d+' '+id);
    if(p.jump>.11){
     shotSamples++;
     lastRiseGap=Math.max(lastRiseGap,d);
    }
   }
   if(g.flight&&old?.charge){
    assert.equal(g.flight.motionLinked,true);
    releaseGap=old.ball.distanceTo(pos(g.flight.start));
   }
   old={local,charge:!!c,ball:a.ballOverride?.clone()??b};
   shown++;
  }
  assert.ok(shown>.85*hz&&held>=2&&lowest<.23,'real bounce '+id);
  if(mode==='sprint')assert.ok(topSpeed>4.2&&sprintFrames>=3,'Sprint never engaged '+id+' '+topSpeed);
  assert.ok(speed<9.0,'wrist discontinuity '+speed+' '+id);
  assert.ok(shotSamples>=3&&lastRiseGap<.195,'rise lost grip '+lastRiseGap+' '+id);
  assert.ok(releaseGap<.04,'release jumped '+releaseGap+' '+id);
  assert.ok(g.score[0]>=2,'jumper no longer scores '+id);
 }
});
