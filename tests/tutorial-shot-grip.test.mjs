import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../dist/vendor/three.module.min.js';
import {gripTargets} from '../dist/tutorial-shot-grip.mjs';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {newGame,tick,STEP,ballAt,gatherEntry} from '../dist/rules.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';

test('hands approach different sides and the guide peels before release',()=>{
 const b=new Vector3(0,1.65,0);
 for(const side of [-1,1]){
  const pickup=gripTargets(b,0,side,0,.19);
  assert.equal(pickup.shootWeight,0);
  assert.equal(pickup.guideWeight,0);
  const held=gripTargets(b,0,side,1,.60);
  assert.ok(held.shoot.y<b.y&&held.shoot.z<b.z&&held.shoot.x*side>0);
  assert.ok(held.guide.x*side<-.12);
  const release=gripTargets(b,0,side,1,1);
  assert.equal(release.guideWeight,0);
  assert.equal(release.shootWeight,1);
 }
});

test('on the actual rig, shooting knuckles stay at the ball through the rise in both mirrors',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa&motion=tutorial');
 const bones=a.hooper.bones;
 for(const hz of [30,60,120])for(const side of [-1,1]){
  resetAthletePlayback(a);
  const g=beginGuardRep(newGame('drop',false,()=>.45),side,true),dt=1/hz;
  const wrist=bones.find(b=>b.name==='mixamorig'+(side<0?'Left':'Right')+'HandMiddle1');
  let held=0;
  for(let i=0;i<500&&g.mode!=='over';i++){
   let prior=null;
   for(let j=0;j<120/hz;j++){prior=captureFrame(g,ballAt(g),prior);tick(g,STEP,guardRepInput(g));}
   const s=presentFrame(g,ballAt(g),prior,.85),p=s.g.players[0];
   poseAthlete(a,p,s.g,0,dt,()=>s.ball);
   if(p.jump<.10||!s.g.charge||gatherEntry(s.g.charge)<.98)continue;
   const b=new Vector3(s.ball.x,s.ball.y,s.ball.z),d=wrist.getWorldPosition(new Vector3()).distanceTo(b);
   assert.ok(d>.075&&d<.17,`shooting brace at ${g.time} / ${hz} / ${side}: ${d}`);
   assert.equal(a.ballOverride,null);
   held++;
  }
  assert.ok(held>=3&&g.score[0]===2);
 }
});
