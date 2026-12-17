import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,tick,STEP} from '../dist/rules.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {skinnedShotAction} from '../dist/shot-recovery.mjs';

test('both live guard reps leave the visual shooting action on the first grounded stride',()=>{
 for(const side of [-1,1]){
  const g=beginGuardRep(newGame('drop',false,()=>.45),side),p=g.players[0],visual={};
  let heldAir=0,stepping=0;
  for(let k=0;k<450&&g.mode!=='over';k++){
   tick(g,STEP,guardRepInput(g));
   const speed=Math.hypot(p.vx,p.vz),take=skinnedShotAction(visual,p,speed);
   if(p.action?.released&&(p.jump>.012||p.moveShot)){
    assert.equal(take,p.action);heldAir++;
   }
   if(p.action?.released&&!p.moveShot&&!p.finishFlow&&p.jump<.012&&speed>.95){
    assert.equal(take,null);assert.equal(visual.recoveredShot,p.action);
    assert.equal(g.mode,'shot','visual transition does not force rules out of shot');
    stepping++;
   }
  }
  assert.ok(heldAir>=30&&stepping>=35);
  assert.equal(g.score[0],2);
 }
});

test('visual latch survives frame copies and stopping, but not the start of a new shot',()=>{
 const visual={},released={kind:'layup',age:.62,released:true};
 const p={jump:0,vy:0,action:{...released,sourceAction:released}};
 assert.equal(skinnedShotAction(visual,p,3),null);
 p.action={...released,sourceAction:released,age:.67};
 assert.equal(skinnedShotAction(visual,p,0),null,'do not return to the old pose on slowdown');
 assert.equal(skinnedShotAction(visual,p,0,true),p.action,'reset discards the prior visual latch');
 p.action={kind:'dunk',age:0,released:false};
 assert.equal(skinnedShotAction(visual,p,3),p.action);
 p.action={kind:'dunk',age:.01,released:true};
 assert.equal(skinnedShotAction(visual,p,3),p.action,'initial release stays active');
 p.action.age=.30;p.vy=1;
 assert.equal(skinnedShotAction(visual,p,3),p.action,'do not retire the upward release');
 p.vy=0;p.hang=.20;
 assert.equal(skinnedShotAction(visual,p,3),p.action,'respect active rim hang');
 p.hang=0;p.finishFlow={};
 assert.equal(skinnedShotAction(visual,p,3),p.action,'retain planted finish recovery until the solver hands back control');
});
