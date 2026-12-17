import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {ballAt,newGame,STEP,tick} from '../dist/rules.mjs';
import {presentFrame,captureFrame} from '../dist/frame-flow.mjs';
import {GUARD_TAKE_BEATS,guardCaptureTime,fitGuardCapture,chooseGuardCapture} from '../dist/guard-capture.mjs';

test('invalid candidate landmarks reject and valid landmarks have monotone, continuous time',()=>{
 const test={fromHand:-1,markers:{cross:0,bounce:.3,gather:.72,lift:1.12,release:1.6,land:1.9,end:2.3}};
 assert.equal(fitGuardCapture(test,2),null);
 const fit=fitGuardCapture(test,2.4);
 for(const [n,t] of Object.entries(GUARD_TAKE_BEATS))assert.ok(Math.abs(guardCaptureTime(fit,t)-test.markers[n])<1e-8);
 let old=0;
 for(let k=0;k<1000;k++){
  const t=guardCaptureTime(fit,k/900);assert.ok(t>=old);old=t;
 }
 const g=beginGuardRep(newGame(),1);g.drill.crossAt=1;g.time=1.3;
 assert.ok(chooseGuardCapture(g,0,fit).clip.endsWith('_m'));
 assert.equal(chooseGuardCapture(g,1,fit),null);
 g.drill.manual=true;
 assert.equal(chooseGuardCapture(g,0,fit),null);
});

test('both capture mirrors stay on the game pilot, preserve shots and follow the baseline floor bounce',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa&player=pilot&take=cmu');
 const fit=a.hooper.guardFit;
 assert.ok(fit,'camera opt-in could not load game-specific retarget');
 const named=a.hooper.bones.filter(x=>/mixamorig(Left|Right)(.*(Hand|Arm|Leg|Foot))$/.test(x.name));
 const wrists=named.filter(x=>/Hand$/.test(x.name));
 for(const hz of [30,60,120])for(const side of [-1,1]){
  function run(candidate){
   a.hooper.guardFit=candidate?fit:null;
   a.drawX=null;
   const g=beginGuardRep(newGame('drop',false,()=>.45),side),raw=[];
   let floor=Infinity,first=null,frames=0,clip,peak=0,last=0,old=null,oldStep=null,staticChecked=false;
   for(let k=0;k<600&&g.mode!=='over';k++){
    let prior;
    for(let j=0;j<120/hz;j++){prior=captureFrame(g,ballAt(g));tick(g,STEP,guardRepInput(g));}
    const {g:p,ball}=presentFrame(g,ballAt(g),prior,.57);
    poseAthlete(a,p.players[0],p,0,1/hz,()=>ball);
    raw.push([ballAt(g),...g.score]);
    const on=a.hooper.qa.capture;
    if(on){
     assert.ok(on.time>=last);last=on.time;frames++;clip??=on.name;
     assert.equal(on.name,clip);
     if(!staticChecked&&on.weight>.9){
      for(let n=0;n<2;n++)poseAthlete(a,p.players[0],p,0,0,()=>ball);
      const snapshot=a.hooper.captureClean.map(([b])=>b.quaternion.clone());
      for(let n=0;n<12;n++)poseAthlete(a,p.players[0],p,0,0,()=>ball);
      assert.ok(snapshot.length>0);
      a.hooper.captureClean.forEach(([b],i)=>assert.ok(b.quaternion.angleTo(snapshot[i])<1e-6,'static overlay compounded'));
      staticChecked=true;
     }
    }
    const hands=wrists.map(w=>w.getWorldPosition(new T.Vector3()));
    const step=old?.map((o,i)=>hands[i].clone().sub(o));
    if(oldStep&&step&&g.time>.985&&g.time<1.9)peak=Math.max(peak,...step.map((s,i)=>s.distanceTo(oldStep[i])));
    old=hands;oldStep=step;
    if(g.drill.stage==='CROSS INTO GATHER'){
     floor=Math.min(floor,ball.y);
     if(!first&&a.ballOverride)first=g.time;
    }
    for(const b of named){
     assert.ok(b.scale.equals(new T.Vector3(1,1,1)),'the capture must not resize limb bones');
     assert.ok(Math.abs(1-b.quaternion.length())<1e-6,'non-unit local bone rotation');
    }
   }
   return {raw,frames,floor,first,peak,clip};
  }
  const base=run(false),take=run(true);
  assert.ok(take.frames>hz*.70);
  assert.equal(base.frames,0);
  assert.equal(take.clip.endsWith('_m'),fit.fromHand!==side);
  assert.deepEqual(take.raw,base.raw);
  assert.ok(take.floor<.18&&take.first===base.first);
  console.log('guard capture',hz,side,'wrist displacement change baseline/candidate',base.peak.toFixed(3),take.peak.toFixed(3));
  assert.ok(take.peak<base.peak*1.30+.01);
 }
});
