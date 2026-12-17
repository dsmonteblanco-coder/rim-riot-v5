import test from 'node:test';
import assert from 'node:assert/strict';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {newGame,startMatch,tick,STEP,ballAt,cancelShot,shootingDown,releaseShootInput,dribbleMove} from '../dist/rules.mjs';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function interrupt(g){
 const p=g.players[g.handler],pivot=p.pivotFake,events=g.events.slice();
 let a=ballAt(g);
 assert.ok(cancelShot(g,g.charge));
 assert.ok(dist(a,ballAt(g))<1e-9);
 assert.deepEqual(g.events,events);
 assert.equal(p.pivotFake,pivot);
 for(let k=0;k<42;k++){
  tick(g,STEP,{x:0,z:0,boost:false});
  const b=ballAt(g);
  assert.ok(dist(a,b)<.10,'resume step '+k+' jumped '+dist(a,b));
  a=b;
 }
 assert.equal(p.controlCatch,null);assert.equal(g.mode,'live');
 assert.ok(!g.flight&&!g.charge);
}
test('interrupting either pull-up preserves the ball from crossover through lift',()=>{
 for(const side of [-1,1])for(const age of [.10,.20,.30,.40,.50]){
  const g=beginGuardRep(newGame('drop',false,()=>.45),side);
  for(let k=0;k<250&&!(g.charge?.t>=age);k++)tick(g,STEP,guardRepInput(g));
  assert.ok(g.charge?.pull);
  interrupt(g);
 }
});
test('interrupting a second gather keeps the original pivot without a new dribble',()=>{
 const g=startMatch(newGame('drop',false,()=>.45));
 shootingDown(g,'jumper');
 for(let k=0;k<8;k++)tick(g,STEP);
 assert.ok(releaseShootInput(g,.07));
 for(let k=0;k<52;k++)tick(g,STEP);
 shootingDown(g,'jumper');
 for(let k=0;k<40;k++)tick(g,STEP);
 interrupt(g);
 assert.ok(g.players[g.handler].pivotFake);
 assert.equal(dribbleMove(g),false);
});
