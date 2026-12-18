import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {beginFinishPractice} from '../dist/finish-practice.mjs';
import {newGame,tick,STEP,ballAt,gatherEntry,shootingDown,shootingUp,dribbleMove,driveFinish} from '../dist/rules.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
import {Vector3 as V} from '../dist/vendor/three.module.min.js';
const vec=b=>new V(b.x,b.y,b.z);
const input=(x=0,z=0,boost=false)=>({x,z,boost});

test('angled sprint into quick cross, between-legs or dunk shows a continuous wrist on both sides',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa');
 for(const kind of ['cross','btl','dunk'])for(const hand of [-1,1])for(const hz of [30,60,120]){
  const g=beginFinishPractice(newGame('drop',false,()=>.45),hand);g.motionV6=true;resetAthletePlayback(a);
  const p=g.players[0],dunk=kind==='dunk',tag=kind+'/'+hand+'/'+hz;
  Object.assign(p,{x:dunk?hand*.9:-hand*.73,z:dunk?-3.68:1.0,face:Math.PI,hand});
  for(let i=1;i<10;i++)Object.assign(g.players[i],{x:(i<5?-1:1)*(5.5+(i%3)*.30),z:2+(i%5)*1.1});
  let crossed=false,shot=false,released=false,prior,last,flight;
  let dribble=0,gather=0,holds=0,floor=9;
  for(let f=0;f<2.3*hz&&g.score[0]===0;f++){
   if(!dunk&&!crossed&&g.time>.53)crossed=dribbleMove(g,kind);
   if(!shot&&g.time>(dunk?.30:.58)){
    if(dunk)shot=driveFinish(g);else{shootingDown(g,'jumper');shot=!!g.charge;}
   }
   if(g.charge&&!released&&g.charge.t>=g.charge.look.target-.0001){shootingUp(g);released=!g.charge;}
   const pad=dunk?input(-hand*.55,-.83,true):!shot?input((crossed?-hand:hand)*.86,-.5,true):input();
   for(let j=0;j<120/hz;j++){
    prior=captureFrame(g,ballAt(g),prior);tick(g,STEP,pad);
    if(crossed&&(!g.charge||gatherEntry(g.charge)<.08)&&!g.flight)floor=Math.min(floor,ballAt(g).y);
    if(g.flight&&!flight){
     flight=g.flight;
     assert.ok(vec(flight.start).distanceTo(vec(prior.ball))<(dunk?.13:.04),'physics jumped at release '+tag);
     if(dunk)assert.ok(flight.dunk&&flight.body.vy<-1.5,'dunk did not descend through the rim '+tag);
    }
   }
   const s=presentFrame(g,ballAt(g),prior,.72),c=s.g.charge,b=vec(s.ball);
   poseAthlete(a,s.g.players[0],s.g,0,1/hz,()=>s.ball);
   const arms=a.hooper.st.armRig.sides;
   const wrists=arms.map(S=>S.mid.getWorldPosition(new V()));
   const relative=wrists.map((w,i)=>w.clone().sub(arms[i].sh.getWorldPosition(new V())));
   if(f>=6&&last){
    const speed=Math.max(...relative.map((w,i)=>w.distanceTo(last[i])))*hz;
    if(!crossed&&!shot)dribble=Math.max(dribble,speed);
    if(c)gather=Math.max(gather,speed);
   }
   if(c&&gatherEntry(c)>.95){
    const gap=wrists[arms.findIndex(S=>S.sg===p.hand)].distanceTo(b);
    assert.ok(gap>.068&&gap<.183,'shot grip left the ball '+tag+' '+gap);
    assert.equal(a.ballOverride,null,'only the gameplay path places the ball');
    holds++;
   }
   last=relative;
  }
  assert.ok(dribble<10,'off-axis running wrist flipped '+tag+' '+dribble);
  assert.ok(gather<16,'dunk or shot gather snapped '+tag+' '+gather);
  assert.ok(holds>=5,'not enough live held-ball frames '+tag);
  if(!dunk)assert.ok(floor<.151&&crossed,'cut into a shot skipped the floor bounce '+tag);
  assert.equal(flight?.look.kind,dunk?'dunk':'pull-up');
  assert.equal(g.score[0],2);
 }
});
