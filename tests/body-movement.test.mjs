import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
import {ballAt,newGame} from '../dist/rules.mjs';
import {startMovementPreview,stepMovementPreview} from '../dist/movement-preview.mjs';
const group=()=>new T.Group();
function makeRig(){
 const limbs=[];
 return {hero:true,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:1,height:1.087},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(i,l){limbs[i]=l;}},limbs};
}
function sample(hz,mode){
 const gait=startMovementPreview(),current=makeRig(),prior=makeRig(),g=newGame();
 g.team=mode==='defense'?1:0;g.handler=mode==='dribble'?0:-1;
 let torso=0,step=0,leanBraking=0,arm=0;const stages=new Set();
 for(let k=0;k<4*hz;k++){
  const {player,stage}=stepMovementPreview(gait,1/hz,mode);
  stages.add(stage);
  const p={...player};g.time=gait.age;g.players=[p];
  const older={...p,legacyMotion:true};
  poseAthlete(current,p,g,0,1/hz,ballAt);
  poseAthlete(prior,older,{...g,players:[older]},0,1/hz,ballAt);
  assert.ok(current.limbs.every(l=>[l.wrist,l.heel,l.knee].every(j=>[j.x,j.y,j.z].every(Number.isFinite))));
  assert.equal(current.drawX,prior.drawX);assert.equal(current.drawZ,prior.drawZ);
  if(k<hz*.56)continue;
  torso=Math.max(torso,Math.abs(current.chest.rotation.x-prior.chest.rotation.x));
  step=Math.max(step,Math.abs(current.pelvisMesh.rotation.y-prior.pelvisMesh.rotation.y));
  arm=Math.max(arm,...current.limbs.map((l,j)=>l.wrist.distanceTo(prior.limbs[j].wrist)));
  if(stage.includes('BRAKE'))leanBraking=Math.max(leanBraking,Math.abs(current.hip-prior.hip));
 }
 return {torso,step,arm,leanBraking,stages};
}
test('same playable sprint, brake and cut path has a measurably different whole-body pose',()=>{
 for(const hz of [30,60,120])for(const mode of ['run','dribble']){
  const x=sample(hz,mode);
  assert.ok(x.torso>.10,'torso differential: '+x.torso);
  assert.ok(x.step>.05,'pelvis differential: '+x.step);
  assert.ok(x.arm>.12,'arm differential: '+x.arm);
  assert.ok(x.leanBraking>.025,'braking load: '+x.leanBraking);
  assert.ok(x.stages.has('DROP HIPS · BRAKE')&&x.stages.has('PUSH OUT OF THE CUT'));
 }
});
test('defensive preview uses the same wide-stance layer and visibly changes the arm path',()=>{
 const x=sample(60,'defense');
 assert.ok(x.stages.has('PLANT · SLIDE LEFT'));
 assert.ok(x.arm>.11&&x.arm<.44,'arm differential: '+x.arm);
});
