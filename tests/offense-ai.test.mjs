import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,tick,STEP} from '../dist/rules.mjs';
test('the CPU offense runs freelance actions: ball screens, hand-offs, give-and-go and swings',()=>{
 const seen=new Set();
 for(let seed=1;seed<=10;seed++){
  let s=seed*99991;const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const g=startMatch(newGame('drop',false,rng),{seconds:240});
  for(let i=0;i<240*120&&g.mode!=='over';i++){tick(g,STEP,{x:0,z:0,boost:false});for(const e of g.events.slice(-4))seen.add(e);}
 }
 for(const e of ['play pnr','screen set 1','hand-off','give and go','swing'])assert.ok(seen.has(e),e);
 assert.ok(seen.has('roll pass')||seen.has('pop pass'),'screen read');
});
