import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {linkedGatherHeight} from '../dist/linked-gather.mjs';
import {createMovingPullup} from '../dist/moving-pullup.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {newGame,tick,STEP,ballAt} from '../dist/rules.mjs';
import {pilotRig} from './fixtures/pilot-rig.mjs';

test('linked pickup is monotonic from the bounce to release with matched segment velocities',()=>{
 const plan=createMovingPullup({vx:1,vz:-4}),impact=.11;
 const y=t=>linkedGatherHeight(t,impact,1.26/.172,plan,0);
 assert.equal(y(impact-.001),null);
 assert.ok(Math.abs(y(impact)-.123)<1e-10);
 const dt=1e-5;
 for(const at of [impact+.168,plan.takeoffAt])
  assert.ok(Math.abs((y(at+dt)-y(at))/dt-(y(at)-y(at-dt))/dt)<.005);
 for(let t=impact;t<plan.releaseAt-dt;t+=.0005)assert.ok(y(t+dt)>y(t));
});

test('linked guard on actual mesh in both directions: real floor bounce, one ball, and no last-frame hand switch',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa');
 for(const hz of [30,60,120])for(const side of [-1,1]){
  resetAthletePlayback(a);
  const g=beginGuardRep(newGame('drop',false,()=>.45),side,true);
  const p=g.players[0];let floor=Infinity,previous=null,maxRise=0,clip=null,airFrames=0;
  for(let i=0;i<500&&g.mode!=='over';i++){
   for(let k=0;k<120/hz;k++)tick(g,STEP,guardRepInput(g));
   const b=ballAt(g);
   poseAthlete(a,p,g,0,1/hz,ballAt);
   if(g.charge?.dribble.crossPlan){
    assert.equal(a.ballOverride,null,'presentation must not pull the dribble away from the physical path');
    floor=Math.min(floor,b.y);
    if(previous)maxRise=Math.max(maxRise,(b.y-previous.y)*hz);
    clip=a.hooper.current.getClip().name;
    assert.ok(clip.endsWith(side<0?'_l':'rk_jump'));
   }else if(clip&&p.action?.released&&p.jump>.15){
    assert.equal(a.hooper.current.getClip().name,clip,'maintain the shooting side into follow-through');
    airFrames++;
   }
   previous=b;
   for(const bone of a.hooper.st.lb)assert.ok(bone.getWorldPosition(new T.Vector3()).toArray().every(Number.isFinite));
  }
  assert.ok(g.score[0]===2&&airFrames>2);
  assert.ok(floor<.17, 'the ball must still hit the floor');
  assert.ok(maxRise<9,'vertical pickup exceeds calibrated path speed: '+maxRise);
 }
});
