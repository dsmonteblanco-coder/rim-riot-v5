import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startMatch,ballAt,newGame,resumePeriod,shootingDown,shootingUp,tick,RIM,STEP} from '../dist/rules.mjs';
import {clockLabel} from '../dist/game-clock.mjs';
const input={x:0,z:0,boost:false};
function until(g,done,sec=4){for(let i=0;i<sec/STEP&&!done();i++)tick(g,STEP,input);assert.ok(done(),[g.mode,...g.events.slice(-7)].join(','));}
test('opening tip is visible and starts the game clock only when the tip is won',()=>{
 const g=startMatch(newGame('drop',false,()=>.25),{seconds:180});
 assert.equal(g.mode,'tip');
 // round 18: the referee sets, then tosses the ball straight up; it must clear the jumpers' reach
 let top=0;for(let i=0;i<1.9/STEP;i++){tick(g,STEP,input);top=Math.max(top,ballAt(g).y);}
 assert.equal(g.period.left,180);assert.ok(top>2.85) // round 19: toss apex lowered to the jumpers' reach (2.94 m);
 until(g,()=>g.mode==='live');
 assert.equal(g.period.left,180);assert.equal(g.period.opening,0);
 tick(g,STEP,input);assert.ok(g.period.left<180&&g.clock<24);
});
test('a shot released before the horn can count; a gather still in the hands cannot',()=>{
 const g=startMatch(newGame('drop',false,()=>0),{seconds:180});
 until(g,()=>g.mode==='live');
 Object.assign(g.players[0],{x:0,z:RIM.z+2.9,vx:0,vz:0});
 for(let i=5;i<10;i++)g.players[i].z=8;
 shootingDown(g,'jumper');until(g,()=>g.charge.t>=g.charge.look.target);
 shootingUp(g);assert.ok(g.flight);
 g.period.left=.003;
 tick(g,STEP,input);assert.equal(g.period.horn,true);assert.equal(g.mode,'shot');assert.equal(g.period.left,0);
 until(g,()=>g.mode==='period break',3);
 assert.deepEqual(g.score,[2,0]);
 const h=startMatch(newGame('drop',false,()=>0),{seconds:180});until(h,()=>h.mode==='live');
 shootingDown(h,'jumper');h.period.left=.003;tick(h,STEP,input);
 assert.equal(h.mode,'period break');assert.equal(h.charge,null);assert.deepEqual(h.score,[0,0]);
});
test('period breaks preserve the score and restart by endline inbound with time stopped',()=>{
 const g=startMatch(newGame('drop',false,()=>.25),{seconds:180});until(g,()=>g.mode==='live');
 g.score=[7,4];g.period.left=.001;tick(g,STEP,input);
 assert.equal(g.last,'END OF Q1');assert.ok(resumePeriod(g));
 assert.equal(g.mode,'inbound');assert.equal(g.period.n,2);assert.equal(g.team,1);
 assert.ok(g.match.inbound.spot.z<-6.50);
 until(g,()=>g.mode==='match defense');
 assert.equal(g.period.left,180);assert.deepEqual(g.score,[7,4]);
 g.period.left=.001;tick(g,STEP,input);assert.equal(g.last,'HALFTIME');
 assert.ok(resumePeriod(g));assert.equal(g.period.n,3);assert.equal(g.team,1);
});
test('a tie goes to overtime, then a winning score produces a final instead of another inbound',()=>{
 const g=startMatch(newGame('drop',false,()=>.77),{seconds:720});
 until(g,()=>g.mode==='match defense');
 g.period.n=4;g.period.left=.0005;g.score=[68,68];tick(g,STEP);
 assert.equal(g.last,'OVERTIME');assert.ok(resumePeriod(g));assert.equal(g.period.n,5);
 assert.equal(g.period.left,300);assert.equal(g.mode,'tip');
 until(g,()=>g.mode==='match defense');
 g.period.left=.0005;g.score[1]=70;tick(g,STEP);
 assert.equal(g.mode,'over');assert.equal(g.last,'FINAL · 68–70');
 assert.equal(resumePeriod(g),false);
});
test('clock labels show minutes, tenths and a settled zero',()=>{
 assert.equal(clockLabel(180),'3:00');assert.equal(clockLabel(7.21),'07.3');assert.equal(clockLabel(0),'00.0');
});

test('tap-to-switch changes only the controlled defender, not the ball or clock',async()=>{
 const {switchDefender}=await import('../dist/rules.mjs');
 const g=startMatch(newGame('drop',false,()=>.77),{seconds:180});
 until(g,()=>g.mode==='match defense');
 const old=ballAt(g),clock=g.period.left,holder=g.handler;
 assert.equal(switchDefender(g,8),false);
 assert.ok(switchDefender(g,3));assert.equal(g.user,3);
 assert.equal(g.handler,holder);assert.equal(g.period.left,clock);assert.deepEqual(ballAt(g),old);
});

test('all ten players face the center toss from their opening positions',()=>{
 for(const random of [.25,.75]){
  const g=startMatch(newGame('drop',false,()=>random),{seconds:180});
  const center={x:0,z:ballAt(g).z}; // round 18: the toss goes up at the center spot (the referee holds it just off it)
  for(const p of g.players){
   const dx=center.x-p.x,dz=center.z-p.z;
   const facing=(dx*Math.sin(p.face)+dz*Math.cos(p.face))/Math.hypot(dx,dz);
   assert.ok(facing>.99999,'tip participant faced away: '+p.jersey);
  }
  const start=g.players.map(p=>p.face);
  until(g,()=>g.mode!=='tip');
  assert.ok(g.players.some((p,i)=>i!==1&&i!==6&&Math.abs(Math.sin(p.face-start[i]))>.25));
  assert.equal(g.period.opening,random<.5?0:1);
  assert.equal(g.period.left,180);
 }
});
