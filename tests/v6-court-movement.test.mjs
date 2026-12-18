import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {ballAt,newGame,startMatch,STEP,tick} from '../dist/rules.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {solvePlayerContacts,supportRadius} from '../dist/player-contact.mjs';
import {COURT_MIRROR} from '../dist/ball-physics.mjs';

test('a settled 5-on-5 perimeter possession has distinct help lanes without idle chest collisions',()=>{
 const g=startMatch(newGame('drop',false,()=>.49));g.motionV6=true;
 const spots=[[0,1.8],[-5.55,-2.7],[5.55,-2.7],[0,-3.8],[-2.5,2.1],
  [0,1],[-1,-.4],[0,-1],[.8,-1.8],[1.1,-.7]];
 for(const [i,p] of g.players.entries())Object.assign(p,{x:spots[i][0],z:spots[i][1],vx:0,vz:0,face:i<5?Math.PI:0});
 let defenderGap=Infinity,contacts=0;
 for(let j=0;j<7*120;j++){
  tick(g,STEP);assert.equal(g.mode,'live');
  if(j<3*120)continue;
  for(let i=5;i<10;i++){
   const a=g.players[i];
   for(let k=i+1;k<10;k++){const b=g.players[k];defenderGap=Math.min(defenderGap,Math.hypot(a.x-b.x,a.z-b.z));}
   for(let k=0;k<5;k++){const b=g.players[k];if(Math.hypot(a.x-b.x,a.z-b.z)<.57)contacts++;}
  }
 }
 assert.ok(defenderGap>2.1,defenderGap);assert.equal(contacts,0);
 assert.ok(Math.hypot(g.players[0].x,g.players[0].z-1.8)<.015,'an idle defender bumped the user');
});

test('a dense baseline pile clears without wall clipping or a synthetic velocity kick',()=>{
 for(const side of [-1,1])for(const end of [-1,1]){
  const players=Array.from({length:8},(_,i)=>({x:side*(7.04-.018*(i%2)),z:end<0?-6.1+.018*i:COURT_MIRROR+6.1-.018*i,
   vx:0,vz:0,face:0,jersey:i,braced:i>=5,jump:0}));
  const overlap=()=>{
   let max=0;
   for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){
    const a=players[i],b=players[j],d=Math.hypot(b.x-a.x,b.z-a.z),x=(b.x-a.x)/d,z=(b.z-a.z)/d;
    max=Math.max(max,supportRadius(a,x,z)+supportRadius(b,x,z)-d);
   }
   return max;
  };
  solvePlayerContacts(players,STEP,COURT_MIRROR,0);
  assert.ok(overlap()<.14,overlap());
  for(let j=0;j<7;j++)solvePlayerContacts(players,STEP,COURT_MIRROR,0);
  assert.ok(overlap()<.024,overlap());
  for(const p of players){
   assert.equal(p.vx,0);assert.equal(p.vz,0);
   assert.ok(Math.abs(p.x)<=7.04&&p.z>=-6.1&&p.z<=COURT_MIRROR+6.1);
  }
 }
});

test('the live skinned athlete closes out forward, shuffles on support and settles into a real stance',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa');
 const bones=a.hooper.bones;
 const ankles=['Left','Right'].map(n=>bones.find(b=>b.name==='mixamorig'+n+'Foot'));
 for(const hz of [30,60,120])for(const side of [-1,1]){
  const g=startMatch(newGame('drop',false,()=>.49));g.motionV6=true;g.mode='match defense';g.team=1;g.handler=5;
  const p=g.players[0];Object.assign(p,{x:0,z:0,face:0,gait:'close'});
  resetAthletePlayback(a);
  let supportDrift=0,maxLift=0,prior=null,seenClose=false,seenSlide=false;
  for(let j=0;j<3*hz;j++){
   const t=j/hz;
   p.gait=t<.75?'close':t<1.65?'slide':'stance';
   p.vz=t<.75?1.66:0;p.vx=t>=.75&&t<1.65?2.30*side:0;
   p.x+=p.vx/hz;p.z+=p.vz/hz;g.time+=1/hz;
   poseAthlete(a,p,g,0,1/hz,ballAt);
   const ft=a.hooper.courtFeet,points=ankles.map(b=>b.getWorldPosition(new T.Vector3()));
   if(t>.18&&t<.71){assert.ok(!/strafe|slide/.test(a.hooper.qa.clip));seenClose=true;}
   if(t>1.15&&t<1.55){assert.match(a.hooper.qa.clip,/strafe|slide/);seenSlide=true;}
   if((t>.31&&t<.69)||(t>1.1&&t<1.55)||t>2.4){
    for(let k=0;k<2;k++){
     const f=ft.feet[1-k],m=points[k];
     maxLift=Math.max(maxLift,m.y);
     if(f.mode==='plant'&&prior?.[k]?.mode==='plant'&&prior[k].x===f.x&&prior[k].z===f.z)
      supportDrift=Math.max(supportDrift,Math.hypot(m.x-prior[k].p.x,m.z-prior[k].p.z));
    }
   }
   if(t>2.45){
    assert.equal(a.hooper.qa.clip,'rk_def');assert.equal(a.hooper.qa.armMode,'guard');
    assert.ok(points[0].x-points[1].x>.49,'balanced base');assert.ok(points.every(m=>m.y<.18));
   }
   prior=points.map((point,k)=>({...ft.feet[1-k],p:point}));
  }
  assert.ok(seenClose&&seenSlide);
  assert.ok(maxLift<.32&&supportDrift<.09,JSON.stringify({hz,side,maxLift,supportDrift}));
 }
});

test('a real skinned sprint plants near the floor without thigh-height swing on three refresh rates',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa');
 const names=['mixamorigLeftFoot','mixamorigRightFoot'];
 const bones=names.map(n=>a.hooper.bones.find(b=>b.name===n));
 for(const hz of [30,60,120]){
  const g=startMatch(newGame('drop',false,()=>.49));g.motionV6=true;
  const p=g.players[1];Object.assign(p,{x:0,z:0,face:0,gait:'run',vx:0,vz:5.36});
  resetAthletePlayback(a);
  let peak=0,supports=0,drift=0,prior=null;
  for(let j=0;j<2.25*hz;j++){
   p.z+=p.vz/hz;g.time+=1/hz;
   poseAthlete(a,p,g,1,1/hz,ballAt);
   const ft=a.hooper.courtFeet;
   const pts=bones.map(b=>b.getWorldPosition(new T.Vector3()));
   if(j/hz>.5){
    assert.match(a.hooper.qa.clip,/sprint/);
    peak=Math.max(peak,...pts.map(pt=>pt.y));
    for(let k=0;k<2;k++){
     const f=ft.feet[1-k];
     if(f.mode==='plant'&&prior?.[k]?.mode==='plant'&&f.x===prior[k].x&&f.z===prior[k].z){
      drift=Math.max(drift,Math.hypot(pts[k].x-prior[k].p.x,pts[k].z-prior[k].p.z));supports++;
     }
    }
   }
   prior=pts.map((point,k)=>({...ft.feet[1-k],p:point}));
  }
  assert.ok(supports>hz&&peak<.53&&drift<.10,JSON.stringify({hz,peak,drift,supports}));
 }
});

test('live running retains hip rhythm without a shoe snap on the swing-to-plant seam',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa');
 const find=n=>a.hooper.bones.find(b=>b.name==='mixamorig'+n);
 const ankles=[find('LeftFoot'),find('RightFoot')],hip=find('Hips');
 for(const hz of [30,60,120]){
  const g=startMatch(newGame('drop',false,()=>.49));g.motionV6=true;
  const p=g.players[4];Object.assign(p,{x:0,z:0,face:0,gait:'run'});
  resetAthletePlayback(a);
  let prior=null,hipPrior=null,maxFootSpeed=0,maxHipSpeed=0,contacts=0;
  for(let j=0;j<2.75*hz;j++){
   const time=j/hz;
   p.vz=4.67*Math.min(1,time/.4);p.vx=Math.sin(time*2)*.50;
   p.x+=p.vx/hz;p.z+=p.vz/hz;g.time+=1/hz;
   poseAthlete(a,p,g,4,1/hz,ballAt);
   const points=ankles.map(b=>b.getWorldPosition(new T.Vector3())),y=hip.getWorldPosition(new T.Vector3()).y;
   if(time>.47&&prior){
    for(let k=0;k<2;k++)maxFootSpeed=Math.max(maxFootSpeed,points[k].distanceTo(prior[k])*hz);
    maxHipSpeed=Math.max(maxHipSpeed,Math.abs(y-hipPrior)*hz);
    contacts+=a.hooper.courtFeet.feet.some(f=>f.mode==='plant');
   }
   prior=points;hipPrior=y;
  }
  assert.ok(contacts>hz/2, 'expected regular contact during live running');
  assert.ok(maxFootSpeed<15.4&&maxHipSpeed>.40&&maxHipSpeed<1.8,JSON.stringify({hz,maxFootSpeed,maxHipSpeed}));
 }
});
