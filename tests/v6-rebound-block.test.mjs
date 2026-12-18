import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {COURT_MIRROR} from '../dist/ball-physics.mjs';
import {newGame,startMatch,tick,STEP,blockShot,ballAt} from '../dist/rules.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';

function game(){
 const g=startMatch(newGame('drop',false,()=>.41));g.match.tip=null;g.motionV6=true;return g;
}
test('a real 5-on-5 Block redirects mirror approaches without adding the same sideline kick',()=>{
 const shots=[-1,1].map(side=>{
  const g=game();
  Object.assign(g,{team:1,user:0,handler:5,mode:'shot',clock:12});
  Object.assign(g.players[0],{x:side*.46,z:11.15,vx:0,vz:0});
  assert.ok(blockShot(g));g.players[0].jump=.28;g.players[0].vy=0;
  const b={x:0,y:2.34,z:11,vx:side*.50,vz:4.2,vy:3,t:.1,far:true};
  g.flight={i:5,t:.1,far:true,look:{value:2},body:b};
  tick(g,STEP);
  assert.ok(g.events.includes('block'));assert.equal(b.lastTouch,0);
  assert.ok(b.vy< -1&&b.vz<4.2);assert.ok(Math.abs(b.vx)<1);
  return b;
 });
 assert.ok(Math.abs(shots[0].vx+shots[1].vx)<1e-8);
 assert.ok(Math.abs(shots[0].vz-shots[1].vz)<1e-8);
 assert.ok(Math.abs(shots[0].wx-shots[1].wx)<1e-8);
 assert.ok(Math.abs(shots[0].wy+shots[1].wy)<1e-8);
});
function scoopGame({x=0,z=-4,px=0,pz=-4.87,face=Math.PI,hand=1,far=false}={}){
 const g=game();Object.assign(g,{team:0,user:0,handler:0,mode:'rebound',clock:24});
 Object.assign(g.players[0],{x:px,z:pz,vx:0,vz:0,jump:0,face,hand});
 for(let i=1;i<10;i++)Object.assign(g.players[i],{x:3.5+i%3,z:1.5+i,vx:0,vz:0,jump:0});
 g.loose={x,y:.12,z,vx:0,vy:0,vz:0,shooter:0,far,reboundAge:1.2,falls:2,resetClock:true,t:0};
 return g;
}
const corner=(hand,far)=>({
 x:hand*7.51,z:far?COURT_MIRROR+6.57:-6.57,px:hand*6.81,pz:far?COURT_MIRROR+5.87:-5.87,face:hand*-Math.PI/2,far,hand
});
test('slow caroms require a real turn and a step; both mirrored corners remain playable',()=>{
 for(const setup of [undefined,corner(1,false),corner(-1,true)]){
  const g=scoopGame(setup),p=g.players[0],ball=g.loose;
  for(let k=0;k<12;k++){tick(g,STEP);assert.equal(g.loose,ball,'instant pickup');}
  for(let k=0;k<120&&g.loose;k++)tick(g,STEP);
  const c=p.controlCatch;
  assert.ok(c&&g.handler===0&&c.kind==='floor scoop');
  assert.ok(Math.hypot(c.dx,c.dz)<.451,'the player still grabbed the ball from outside arm reach');
  assert.ok(Math.sin(p.face)*c.dx+Math.cos(p.face)*c.dz>.16,'the player grabbed it behind his back');
  assert.ok(!p.apron&&!g.events.includes('out of bounds'),'pickup is still within court');
  assert.deepEqual(ballAt(g),c.ball,'same ball at physical catch');
 }
 const out=scoopGame({...corner(1,false),x:7.57});
 tick(out,STEP);
 assert.equal(out.mode,'inbound');assert.equal(out.team,1);
});

test('the shipping rig stoops into contact and carries the shared ball without overriding it',async()=>{
 const {a,poseAthlete}=await pilotRig();
 for(const [hand,far,hz] of [[1,false,30],[-1,true,60],[-1,false,120]]){
  resetAthletePlayback(a);const g=scoopGame(corner(hand,far));
  let previous,firstGrip,upperGap=0,lift=0,priorY=.12,stepUp=0,feet=0;
  for(let k=0;k<1.10*hz;k++){
   for(let i=0;i<120/hz;i++){previous=captureFrame(g,ballAt(g));tick(g,STEP);}
   const sample=presentFrame(g,ballAt(g),previous,.5),p=sample.g.players[0],b=sample.ball;
   poseAthlete(a,p,sample.g,0,1/hz,()=>b);
   const c=p.controlCatch;
   if(!c)continue;
   assert.equal(a.ballOverride,null,'no visible snap from the ball to the rig during floor pickup');
   const distances=a.hooper.st.armRig.sides.map(S=>S.mid.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3(b.x,b.y,b.z)));
   const gap=Math.min(...distances);
   if(firstGrip===undefined)firstGrip=gap;
   if(c.age>.115&&c.age<.32){upperGap=Math.max(upperGap,gap);lift++;}
   stepUp=Math.max(stepUp,b.y-priorY);priorY=b.y;
   feet+=Number(a.hooper.st.legs.some(l=>l.ft.b.getWorldPosition(new T.Vector3()).y<.23));
  }
  assert.ok(firstGrip<.29&&upperGap<.195&&lift>5&&feet>5,JSON.stringify({hand,far,hz,firstGrip,upperGap,lift,feet}));
  assert.ok(stepUp*hz<5.9,'basketball jumped unnaturally on the first lift');
 }
});
