import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
import {newGame,startMatch,ballAt} from '../dist/rules.mjs';
import {PROFILES} from '../dist/roster-faces.mjs';
import {pushOffHeight,sprintRecovery,straightRun} from '../dist/sprint-stride.mjs';
const group=()=>new T.Group();
function runner(hero,profile){
 const limbs=[];
 return {hero,profile,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  shadow:{position:new T.Vector3(),material:{}},limbs,
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(i,l){limbs[i]=l;}}};
}
function measure(number,index,side,speed,hz,previousRun){
 const hero=number==='03',profile=hero?{...PROFILES['03'],width:.986,height:1.087}:PROFILES[number];
 const actor=runner(hero,profile),g=startMatch(newGame()),p=g.players[index];
 Object.assign(g,{mode:'live',handler:speed<5?index:(side?0:5),team:side});g.match.tip=null;
 const direction=side?1:-1;
 Object.assign(p,{face:side?0:Math.PI,gait:'run',vz:speed*direction,vx:0,previousRun});
 let knee=0,n=0,worstElbow=0,last,plantedGap=0;
 for(let i=0;i<3*hz;i++){
  p.z+=p.vz/hz;g.time+=1/hz;
  poseAthlete(actor,p,g,index,1/hz,ballAt);
  if(i>hz*.65){
   knee+=(actor.limbs[1].knee.x-actor.limbs[0].knee.x)*profile.width;n++;
   for(let j=0;j<2;j++){
    worstElbow=Math.max(worstElbow,actor.limbs[j].elbow.distanceTo(last[j]));
    const shoe=actor.feet.feet[j];
    if(shoe.mode==='plant'){
     const heel=actor.limbs[j].heel;
     plantedGap=Math.max(plantedGap,Math.abs(heel.y-.086));
    }
   }
  }
  last=actor.limbs.map(l=>l.elbow.clone());
 }
 return {knee:knee/n,worstElbow,plantedGap};
}
test('knees track the running lane across player builds, without lifting planted shoes',()=>{
 for(const [number,index,side] of [['03',0,0],['34',1,0],['24',5,1],['55',6,1]]){
  for(const hz of [30,60,120])for(const speed of [4.62,5.45]){
   const old=measure(number,index,side,speed,hz,true),now=measure(number,index,side,speed,hz,false);
   assert.ok(now.knee<old.knee*.88&&now.knee>.17,JSON.stringify({number,speed,hz,old,now}));
   assert.ok(now.plantedGap<.001,JSON.stringify({number,speed,hz,now}));
   if(!['03'].includes(number)&&speed>5&&hz===60)assert.ok(now.worstElbow<.22,JSON.stringify({number,now}));
  }
 }
});
test('sprint recovery peaks early, toes are grounded, and cuts and shuffles retain their own gait',()=>{
 const mid=sprintRecovery(.35,1,false);
 assert.ok(mid.rise>.14&&mid.retract>.10);
 assert.ok(sprintRecovery(.77,1,false).rise<mid.rise*.3);
 assert.deepEqual(sprintRecovery(1,1,false),{rise:0,retract:0,roll:0});
 assert.equal(straightRun(5,1.6,0,0),0);
 assert.equal(straightRun(5,0,1,0),0);
 assert.equal(pushOffHeight(0),0);
 assert.ok(Math.abs(.08+pushOffHeight(.50)-.08*Math.cos(.50)-.16*Math.sin(.50))<1e-9);
});

test('steady runners keep the ribs ahead of the hips even after acceleration has stopped',()=>{
 for(const [number,index] of [['03',0],['34',1]]){
  const hero=number==='03',g=startMatch(newGame()),p=g.players[index];
  g.handler=5;g.team=0;const profile=PROFILES[number];
  const current=runner(hero,profile),old=runner(hero,profile);
  for(let i=0;i<120;i++){
   Object.assign(p,{gait:'run',face:0,x:0,z:i*5.1/60,vx:0,vz:5.1});
   g.time=i/60;
   poseAthlete(current,p,g,index,1/60,ballAt);
   poseAthlete(old,{...p,previousRunHinge:true},g,index,1/60,ballAt);
  }
  assert.ok(current.chest.rotation.x-old.chest.rotation.x>.084);
  assert.ok(current.chest.position.z-old.chest.position.z>.040);
  assert.ok(old.hip-current.hip>.030);
  assert.ok(current.head.rotation.x<old.head.rotation.x-.05);
 }
});
