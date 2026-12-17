import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,tick,STEP,ballAt} from '../dist/rules.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {startReplay,stepReplay} from '../dist/finish-replay.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
import {usesSprintClip} from '../dist/sprint-stride.mjs';

test('both Lane reps enter the sprint clip band without reaching the generic sprint gate',()=>{
 for(const side of [-1,1]){
  const g=beginGuardRep(newGame('drop',false,()=>.45),side),p=g.players[0];
  let gait='idle',sprinting=0,peak=0;
  for(let k=0;k<180;k++){
   const input=guardRepInput(g);
   tick(g,STEP,input);
   if(g.charge)break;
   const speed=Math.hypot(p.vx,p.vz);peak=Math.max(peak,speed);
   gait=usesSprintClip(speed,gait,p.sprintIntent)?'sprint':'run';
   if(gait==='sprint'&&p.sprintIntent)sprinting++;
  }
  assert.ok(peak<4.8&&sprinting>=18,{peak,sprinting});
 }
 assert.ok(!usesSprintClip(4.58,'run',false),'regular run is unchanged');
 assert.ok(!usesSprintClip(3.7,'sprint',true),'held sprint does not skip the acceleration band');
 assert.ok(usesSprintClip(4.1,'sprint',true),'hold the gait through a small speed dip');
});
test('dunk launch and hang are identical with slow, fast or no presentation sampling',()=>{
 const run=hz=>{
  const rep=startReplay('dunk'),g=rep.state;
  for(let k=0;k<360;k++){
   const previous=captureFrame(g,ballAt(g)),before=ballAt(g);
   stepReplay(rep,STEP);
   if(g.flight){
    assert.deepEqual(g.flight.start,before);
    assert.equal(g.flight.dur,.24);
    assert.equal(g.players[0].hang,.30);
    return [g.flight.start,g.flight.body,g.players[0].hang];
   }
   if(hz&&k%(120/hz)===0)presentFrame(g,ballAt(g),previous,.50);
  }
  assert.fail('dunk never launched');
 };
 for(const hz of [30,60,120])assert.deepEqual(run(hz),run(0));
});
