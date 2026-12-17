import test from 'node:test';
import assert from 'node:assert/strict';
import {BALL_RADIUS,GRAVITY,RIM,STEP,createGuard,tickGuard,demoInput} from '../dist/rebuild/core.mjs';

const rep=side=>{
 const g=createGuard({side}),frames=[];
 for(let i=0;i<600&&!g.done;i++){
  tickGuard(g,demoInput(g));
  frames.push(structuredClone(g));
 }
 assert.ok(g.done&&g.success);
 return {g,frames};
};
test('two mirrored side reps use one physical event/ownership sequence and obey fixed steps',()=>{
 const a=rep(-1),b=rep(1);
 assert.deepEqual(a.g.events,['drive','plant','crossover','bounce','gather','jump','release','land','recovery','step','rim','done']);
 assert.deepEqual(a.g.events,b.g.events);assert.deepEqual(a.g.eventTimes,b.g.eventTimes);
 assert.equal(a.frames.length,b.frames.length);assert.equal(a.g.points,2);assert.equal(b.g.points,2);
 const owners=new Map();
 for(const [i,f] of a.frames.entries()){
  const m=b.frames[i];
  assert.ok(Math.abs(f.time-(i+1)*STEP)<1e-10);
  for(const k of ['body','ball']){
   assert.ok(Math.abs(f[k].x+m[k].x)<1e-10);
   assert.ok(Math.abs(f[k].z-m[k].z)<1e-10);
   assert.ok(Math.abs(f[k].y-m[k].y)<1e-10);
  }
  assert.ok(Math.abs(f.feet.left.x+m.feet.right.x)<1e-10);
  assert.ok(Math.abs(f.feet.left.z-m.feet.right.z)<1e-10);
  assert.ok(Math.abs(f.feet.left.y-m.feet.right.y)<1e-10);
  assert.ok(f.ball.y>=BALL_RADIUS-1e-9);
  if(['plant','crossover','gather'].includes(f.phase)){
   assert.equal(f.body.y,0);
   assert.deepEqual(f.feet[f.side<0?'left':'right'],f.plant.point);
  }
  if(!owners.has(f.phase))owners.set(f.phase,f.ball.owner);
 }
 assert.equal(owners.get('drive'),'dribble');
 assert.equal(owners.get('crossover'),'loose');
 assert.equal(owners.get('gather'),'twoHands');
 assert.equal(owners.get('release'),'flight');
 const hits=a.frames.findIndex(f=>f.eventTimes.bounce!=null);
 assert.ok(a.frames[hits-1].ball.vy<0&&a.frames[hits+1].ball.vy>0);
 assert.ok(a.frames[hits].ball.y<.17);
 assert.ok(a.g.eventTimes.gather>a.g.eventTimes.bounce);
});
test('jump, launch, landing and first recovery step have no render dependency',()=>{
 const {g,frames}=rep(1);
 const shot=frames.find(f=>f.phase==='release');
 const before=frames.find(f=>f.tick===shot.tick-1);
 assert.ok(shot.body.y>.36&&shot.body.y<.50);
 assert.ok(shot.ball.y>2.3&&shot.ball.y<2.7);
 assert.ok(Math.hypot(shot.ball.x-before.ball.x,shot.ball.y-before.ball.y,shot.ball.z-before.ball.z)<.066);
 const flight=frames.find(f=>f.tick===shot.tick+10);
 const dt=10*STEP;
 assert.ok(Math.abs(flight.ball.y-(shot.ball.y+shot.ball.vy*dt-.5*GRAVITY*dt*dt))<1e-9);
 const rim=frames.find(f=>f.points===2);
 assert.ok(Math.hypot(rim.ball.x-RIM.x,rim.ball.z-RIM.z)<.05);
 assert.ok(g.eventTimes.release<g.eventTimes.land&&g.eventTimes.land<g.eventTimes.step);
});
test('manual input queues one shot and requires a fresh edge; repeated runs remain identical',()=>{
 const g=createGuard();
 for(let i=0;i<240;i++)tickGuard(g,{...demoInput(g),shoot:false});
 assert.equal(g.phase,'gather');assert.equal(g.ball.owner,'twoHands');
 assert.equal(g.eventTimes.release,undefined);
 for(let i=0;i<180;i++)tickGuard(g,{x:0,z:.4,shoot:true,crossover:true});
 assert.equal(g.events.filter(x=>x==='release').length,1);
 assert.ok(g.done&&g.success);
 for(const side of [-1,1])assert.deepEqual(rep(side),rep(side));
});

test('seeded stick variation does not depend on left/right ordering or sample history',()=>{
 for(const seed of [6,15,122]){
  const L=createGuard({side:-1}),R=createGuard({side:1});
  let rng=seed;
  const draw=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/2**32-.5);
  for(let i=0;i<420&&!L.done&&!R.done;i++){
   const input=demoInput(L),x=input.x+draw()*.18,z=input.z+draw()*.14;
   tickGuard(L,{...input,x,z});tickGuard(R,{...input,x:-x,z});
   assert.equal(L.phase,R.phase);
   assert.equal(L.ball.owner,R.ball.owner);
   assert.ok(Math.abs(L.body.x+R.body.x)<1e-10);
   assert.ok(Math.abs(L.ball.z-R.ball.z)<1e-10);
  }
  assert.ok(L.done&&R.done);
  assert.deepEqual(L.eventTimes,R.eventTimes);
 }
});
