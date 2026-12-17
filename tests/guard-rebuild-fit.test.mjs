import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {ballAt,newGame,STEP,tick} from '../dist/rules.mjs';
import {presentFrame,captureFrame} from '../dist/frame-flow.mjs';

test('both full body mirrors stay on the game pilot, preserve shots and follow the baseline floor bounce',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa&view=guard&player=pilot&rebuild=1');
 const fit=a.hooper.guardRebuildFit;
 assert.ok(fit,'camera opt-in could not load game-specific retarget');
 const named=a.hooper.bones.filter(x=>/mixamorig(Left|Right)(.*(Hand|Arm|Leg|Foot))$/.test(x.name));
 const forearms=['Left','Right'].map(s=>a.hooper.bones.find(b=>b.name==='mixamorig'+s+'ForeArm'));
 const wrists=named.filter(x=>/Hand$/.test(x.name));
 for(const hz of [30,60,120])for(const side of [-1,1]){
  function run(candidate){
   a.hooper.guardRebuildFit=candidate?fit:null;
   a.drawX=null;
   const g=beginGuardRep(newGame('drop',false,()=>.45),side),raw=[];
   let floor=Infinity,first=null,frames=0,clip,peak=0,last=0,old=null,oldStep=null,toe=9,gap=0,slip=0,anchor=null,releaseChecked=false,flight=false,sMax=0,sPrev=null,clearance=Infinity;
   for(let k=0;k<600&&g.mode!=='over';k++){
    let prior;
    for(let j=0;j<120/hz;j++){prior=captureFrame(g,ballAt(g));tick(g,STEP,guardRepInput(g));}
    const {g:p,ball}=presentFrame(g,ballAt(g),prior,.57);
    poseAthlete(a,p.players[0],p,0,1/hz,()=>ball);
    raw.push([ballAt(g),...g.score]);
    const on=a.hooper.qa.rebuild;
    if(on){
     assert.ok(on.time>=last);last=on.time;frames++;clip??=on.name;
     assert.equal(on.name,clip);
     if(!releaseChecked&&g.mode==='shot'){
      assert.ok(Math.abs(on.time-fit.points[4])<.10,'retimed release is late');
      assert.equal(a.hooper.qa.hold,false);
      assert.equal(a.ballOverride,null,'capture cannot hold a ball after release');
      releaseChecked=true;
     }
     if(g.players[0].jump>.08&&on.weight>.97)flight=true;
    }
    const feet=['Left','Right'].map(s=>a.hooper.bones.find(b=>b.name==='mixamorig'+s+'ToeBase').getWorldPosition(new T.Vector3()));
    if(a.hooper.rebuildPlant){
     const {i}=a.hooper.rebuildPlant,w=feet[i];
     const ds=sPrev?.i===i?Math.hypot(w.x-sPrev.w.x,w.z-sPrev.w.z):0;
     if(g.time-g.drill.crossAt<.443)sMax=Math.max(sMax,ds);
     sPrev={i,w};
    }else sPrev=null;
    if(g.time>1.24&&g.time<1.44){toe=Math.min(toe,...feet.map(b=>b.y)); if(anchor){const deltas=feet.map((b,i)=>b.clone().sub(anchor[i]));slip=Math.max(slip,Math.min(...deltas.map(d=>d.length())));}anchor=feet;}
    if(g.time>1.34&&g.time<1.65)gap=Math.max(gap,a.hooper.qa.ballGap??0);
    const hands=wrists.map(w=>w.getWorldPosition(new T.Vector3()));
    if(g.drill.stage==='PLANT & GATHER'){
     const elbows=forearms.map(b=>b.getWorldPosition(new T.Vector3()));
     // Forearm centerline distance, not wrist order: a legitimate two-hand
     // cradle can bring the palms close, but the arms should not intersect.
     for(let i=0;i<=16;i++)for(let j=0;j<=16;j++){
      const l=elbows[0].clone().lerp(hands[0],i/16),r=elbows[1].clone().lerp(hands[1],j/16);
      clearance=Math.min(clearance,l.distanceTo(r));
     }
    }
    const step=old?.map((o,i)=>hands[i].clone().sub(o));
    if(oldStep&&step&&g.time>.985&&g.time<1.9){const m=Math.max(...step.map((s,i)=>s.distanceTo(oldStep[i])));peak=Math.max(peak,m);}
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
   return {raw,frames,floor,first,peak,clip,toe,gap,slip,releaseChecked,flight,sMax,clearance};
  }
  const base=run(false),take=run(true);
  assert.ok(take.frames>hz*.70);
  assert.equal(base.frames,0);
  assert.equal(take.clip.endsWith('_m'),fit.fromHand!==side);
  assert.deepEqual(take.raw,base.raw);
  assert.ok(take.floor<.18&&take.first===base.first);
  assert.ok(take.releaseChecked&&take.flight);
  assert.ok(take.peak<=base.peak+.006,'capture worsened the worst wrist jolt at '+hz+' Hz');
  assert.ok(take.toe>.13,'the planted shoe folded into the floor');
  assert.ok(take.gap<.015&&take.gap<base.gap,'cradle drifted off the receiving palm');
  assert.ok(take.clearance>.025,'gather forearms intersected');
  assert.ok(take.sMax>0&&take.sMax<=.016,'the planted toe slid before lift: '+[hz,side,take.sMax,take.slip]);
  assert.ok(take.slip<.018,'grounded gather shoe displacement exceeded the limit');
 }
});
