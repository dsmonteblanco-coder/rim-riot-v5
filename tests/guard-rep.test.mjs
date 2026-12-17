import {test} from 'node:test';
import assert from 'node:assert/strict';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {newGame,tick,STEP,ballAt,gatherEntry} from '../dist/rules.mjs';
import {cradleBlend} from '../dist/ball-presentation.mjs';

test('both guard reps sprint, plant, bounce a crossover, pull up and recover without position jumps',()=>{
 for(const side of [-1,1]){
  const g=beginGuardRep(newGame('drop',false,()=>.45),side),p=g.players[0];
  const phases=new Set();let peak=0,ground=Infinity,early=0,handoff=0,lastWeight=0;
  for(let n=0;n<500&&g.mode!=='over';n++){
   const old={x:p.x,z:p.z},input=guardRepInput(g);
   phases.add(g.drill.stage);tick(g,STEP,input);
   peak=Math.max(peak,Math.hypot(p.vx,p.vz));
   assert.ok(Math.hypot(old.x-p.x,old.z-p.z)<.051);
   if(g.charge?.dribble.crossPlan){
    const w=cradleBlend(true,gatherEntry(g.charge));
    assert.ok(w>=lastWeight);
    if(w===0){early++;ground=Math.min(ground,ballAt(g).y);}
    if(w>0&&w<1)handoff++;
    lastWeight=w;
   }
  }
  assert.equal(g.mode,'over');assert.equal(g.score[0],2);assert.equal(p.hand,-side);
  assert.ok(peak>4);assert.ok(ground<.19&&early>4&&handoff>8);assert.equal(lastWeight,1);
  assert.deepEqual(g.events.slice(0,6),['quick stop','crossover','moving pull-up','gather','shot','make']);
  for(const key of ['SPRINT','PLANT','CROSSOVER','CROSS INTO GATHER','RISE','RELEASE','LAND','RECOVER'])assert.ok(phases.has(key),key);
 }
 assert.equal(cradleBlend(false,0),1);
});
