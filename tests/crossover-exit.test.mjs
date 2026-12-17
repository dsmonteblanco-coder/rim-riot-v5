import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,ballAt,dribbleMove,dribbleSample,tick,STEP} from '../dist/rules.mjs';
import {dribbleCycle} from '../dist/feel-physics.mjs';

test('both hands receive the ball at the end of a crossover before the next push',()=>{
 for(const hand of [-1,1])for(const speed of [0,4.55])for(let phase=0;phase<72;phase++){
  const g=startMatch(newGame('drop',false,()=>.5));
  while(g.mode==='tip')tick(g,STEP);
  g.mode='live';g.team=0;g.user=g.handler=0;
  const p=g.players[0],cycle=dribbleCycle(speed?.73:1.01);
  p.controlCatch=null;p.vx=0;p.vz=-speed;p.hand=hand;
  p.bounce={cycle,time:phase*cycle.len/72,impacts:0};
  const input={x:0,z:speed?-1:0,boost:!!speed};
  assert.ok(dribbleMove(g));
  let prior=null,lowest=1,steps=0;
  while(p.cross>0){
   prior=ballAt(g);
   lowest=Math.min(lowest,prior.y);
   tick(g,STEP,input);
   assert.ok(++steps<48);
  }
  const atCatch=ballAt(g),grip=dribbleSample(p,g.time).grip,where=`hand ${hand}, speed ${speed}, phase ${phase}`;
  assert.ok(lowest<.16,`crossover still reaches the floor: ${where}`);
  assert.ok(atCatch.y>.66,`second bounce swallowed the receiving hand: ${where}, height=${atCatch.y}`);
  assert.ok(grip>.92,`receiver must have the ball in hand: ${where}, grip=${grip}`);
  assert.ok(Math.abs(atCatch.y-prior.y)<.05,`handoff height must be continuous: ${where}`);
 }
});
