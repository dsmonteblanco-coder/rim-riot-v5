import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {visiblePose,startPoseBlend,stepPose,resetAthletePlayback} from '../dist/pose-playback.mjs';

function rig(){
 const node=new T.Object3D(),mixer=new T.AnimationMixer(node);
 const action=(name,x,end=x)=>mixer.clipAction(new T.AnimationClip(name,.9,[
  new T.NumberKeyframeTrack('.position[x]',[0,.9],[x,end]),
 ]));
 return {node,mixer,action,current:null,poseBlend:null};
}
function to(r,next,seconds=.22){
 const from=visiblePose(r.current,r.poseBlend);
 if(!(from.get(next)>0))next.reset();
 next.play();r.current=next;
 if(from.size)r.poseBlend=startPoseBlend(next,from,seconds);
}
test('scrub samples exact start and endpoint without wrapping even as mixer time advances',()=>{
 const r=rig(),release=r.action('driven',0,1);to(r,release);
 for(const [dt,scrub,want] of [[1/30,0,0],[1/60,.895,.895/.9],[1/60,.9,1],[1/30,.98,1]]){
  const prev=r.mixer.time;
  stepPose(r,dt,scrub);
  assert.ok(Math.abs(r.node.position.x-want)<1e-6);
  assert.ok(r.mixer.time>prev);
 }
});
test('crossover interrupted by shot preserves the whole in-progress mix, then completes',()=>{
 const r=rig(),run=r.action('run',0),cross=r.action('cross',1),shot=r.action('shot',2);
 to(r,run);stepPose(r,0);
 to(r,cross);stepPose(r,.04,.04);
 const before=r.node.position.x;
 assert.ok(before>.18&&before<.19);
 to(r,shot);stepPose(r,0,0);
 assert.ok(Math.abs(r.node.position.x-before)<1e-6,'same-clock pose jumped');
 for(let k=0;k<20;k++){
  const p=r.node.position.x;stepPose(r,1/60,k/60);
  assert.ok(r.node.position.x>=p-1e-6&&r.node.position.x-p<.15);
 }
 assert.ok(!run.isRunning()&&!cross.isScheduled());
 assert.equal(r.node.position.x,2);assert.equal(r.poseBlend,null);
});
test('driven action releases into walking and its free-running clock advances through fade',()=>{
 const r=rig(),shot=r.action('shot',0,1),walk=r.action('walk',1,2);
 to(r,shot);stepPose(r,.04,.35);
 to(r,walk);
 for(let i=0;i<8;i++)stepPose(r,1/30);
 assert.ok(walk.isRunning());assert.ok(walk.time>.24);assert.equal(r.poseBlend,null);
 assert.ok(Math.abs(r.node.position.x-(1+walk.time/.9))<1e-6);
});

test('a real replay cut starts clean, not in the last finish or its fade',()=>{
 const r=rig();
 const dunk=r.action('dunk',0,2),run=r.action('run',.3,.8);
 r.actions={dunk,run};
 to(r,dunk);stepPose(r,.04,.89);to(r,run);stepPose(r,.04);
 assert.ok(r.node.position.x>1);
 const athlete={hooper:r,drawX:2,drawZ:1,yaw:2,ballOverride:{}};
 Object.assign(r,{shot:{hold:true},fl:[{lock:{x:2,z:1}}],hangW:.9});
 resetAthletePlayback(athlete);
 assert.equal(r.current,null);assert.equal(r.shot,null);assert.equal(r.fl,null);
 assert.equal(r.hangW,0);assert.equal(athlete.ballOverride,null);
 assert.ok(!dunk.isScheduled()&&!run.isScheduled());
 to(r,run);stepPose(r,0,0);
 assert.ok(Math.abs(r.node.position.x-.3)<1e-6);assert.equal(r.poseBlend,null);
});
