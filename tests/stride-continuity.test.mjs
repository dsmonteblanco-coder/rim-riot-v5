import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
function rig(){
 const group=()=>new T.Group(),limbs=[];
 return {hero:true,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:.986,height:1.087},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(i,l){limbs[i]=l;}},limbs};
}
import {athleticSteer} from '../dist/athletic-motion.mjs';
import {ballAt,newGame,startMatch,STEP} from '../dist/rules.mjs';
function continuity(hz,turn){
 const g=startMatch(newGame()),p=g.players[0],a=rig();
 g.handler=5;g.team=1;
 Object.assign(p,{face:0,vx:0,vz:0,x:0,z:0,gait:'run'});
 let prev=null,knee=0,hip=0,foot=0,lift=0,hand=0,min=Infinity,max=0;
 for(let i=0;i<2*hz;i++){
  const slide=turn&&i>=hz;
  for(let k=0;k<120/hz;k++){
   athleticSteer(p,slide?2.3:0,slide?0:turn?4.6:5.8,STEP,turn?{x:p.x,z:p.z+1}:null,turn);
   p.x+=p.vx*STEP;p.z+=p.vz*STEP;g.time+=STEP;
  }
  poseAthlete(a,p,g,0,1/hz,ballAt);
  if(i>hz*(turn?1:.55)&&i<hz*(turn?1.45:2)){
   min=Math.min(min,a.hip);max=Math.max(max,a.hip);
   for(let j=0;j<2;j++){
    const l=a.limbs[j],f=a.feet.feet[j];
    knee=Math.max(knee,l.knee.distanceTo(prev[j].knee));
    hand=Math.max(hand,l.wrist.distanceTo(prev[j].wrist));
    hip=Math.max(hip,Math.abs(l.pelvis.y-prev[j].pelvis.y));
    if(f.mode==='plant'){
     foot=Math.max(foot,a.drawZ-f.z);
     lift=Math.max(lift,l.heel.y-.086);
    }
   }
  }
  prev=a.limbs.slice();
 }
 return {knee,hip,foot,lift,hand,bob:max-min};
}

test('running projects from touchdown and keeps planted heels close to the court',()=>{
 for(const hz of [30,60,120]){
  const {foot,lift,knee,hip,bob}=continuity(hz,false);
  assert.ok(foot<.52,'trailing support '+foot);
  assert.ok(lift<.018,'planted heel height '+lift);
  assert.ok(knee*hz<13,'knee snap '+knee);
  assert.ok(hip*hz<1.3&&bob<.058,'pelvis bounce '+bob);
 }
});
test('run into closeout blends reach without switching arm poses in one frame',()=>{
 for(const hz of [30,60,120]){
  const {hand,knee}=continuity(hz,true);
  assert.ok(hand*hz<3.5,'wrist jump '+hand);
  assert.ok(knee*hz<12.6,'knee jump '+knee);
 }
});
