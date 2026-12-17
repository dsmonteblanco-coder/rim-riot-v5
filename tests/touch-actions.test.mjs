import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startDefense,stealBall,blockShot,driveFinish,dribbleMove,shootingDown,tick,STEP} from '../dist/rules.mjs';
test('drive finish rejects range and auto-releases an in-range layup',()=>{
 const g=newGame('drop',false,()=>.45);
 assert.equal(driveFinish(g),false);
 g.players[0].x=0;g.players[0].z=-3.96;
 assert.equal(driveFinish(g),true);assert.equal(g.charge.look.kind,'layup');
 for(let i=0;i<90;i++)tick(g,STEP);
 assert.ok(g.events.includes('shot'));
});
test('dribble move switches hands with cooldown',()=>{
 const g=newGame(),p=g.players[0],h=p.hand;
 assert.equal(dribbleMove(g),true);assert.equal(p.hand,-h);
 assert.equal(dribbleMove(g),false);
 for(let i=0;i<45;i++)tick(g,STEP);
 assert.equal(dribbleMove(g),true);assert.equal(p.hand,h);
});
test('steal requires reach distance and returns possession to the user',()=>{
 const g=newGame();startDefense(g);
 assert.equal(dribbleMove(g),false);assert.equal(stealBall(g),true);
 Object.assign(g.players[0],{x:g.players[5].x+.25,z:g.players[5].z});
 tick(g,STEP);assert.equal(g.team,0);assert.equal(g.mode,'live');
 assert.ok(g.events.includes('steal'));
});
test('a correctly timed block physically redirects Forge shot',()=>{
 const g=newGame();startDefense(g);
 for(let i=0;i<310&&!g.events.includes('block');i++){
  if(g.defendAge>1.53&&g.defendAge<1.6){
   Object.assign(g.players[0],{x:g.players[5].x+.12,z:g.players[5].z-.36,vx:0,vz:0});blockShot(g);
  }
  tick(g,STEP);
 }
 assert.ok(g.events.includes('forge shot'));
 assert.ok(g.events.includes('block'));
 assert.equal(g.flight.blocked,true);
 assert.ok(g.flight.body.vy<0);
});

test('the dedicated jumper input stays a jumper from close range',()=>{
 const g=newGame();g.players[0].z=-4.26;g.players[0].vz=-2.8;
 shootingDown(g,'jumper');assert.equal(g.charge.look.kind,'jumper');
});

test('fast open approach selects a dunk without changing the Shoot button behavior',()=>{
 const g=newGame('drop',false,()=>.45);
 Object.assign(g.players[0],{x:0,z:-4.80,vz:-3.4});
 for(let i=5;i<10;i++)Object.assign(g.players[i],{x:5,z:2});
 assert.equal(driveFinish(g),true);
 assert.equal(g.charge.look.kind,'dunk');
 for(let i=0;i<85;i++)tick(g,STEP);
 assert.ok(g.events.includes('shot'));
});

test('discrete thumb buttons act on press, never twice, and preserve keyboard access',async()=>{
 const {bindPressAction}=await import('../dist/press-action.mjs');
 const button=new EventTarget();let count=0,live=true;
 bindPressAction(button,()=>live,()=>count++);
 function send(type,key,value){
  const e=new Event(type,{cancelable:true});
  Object.defineProperty(e,key,{value});
  button.dispatchEvent(e);return e;
 }
 assert.ok(send('pointerdown','button',0).defaultPrevented);
 assert.equal(count,1);
 send('click','detail',1);assert.equal(count,1);
 send('pointerdown','button',2);assert.equal(count,1);
 send('click','detail',0);assert.equal(count,2);
 button.disabled=true;send('pointerdown','button',0);assert.equal(count,2);
 button.disabled=false;live=false;send('click','detail',0);assert.equal(count,2);
});

test('a crossover pressed right after a live catch queues and executes exactly once',async()=>{
 const {startMatch,ballAt,passTeammate}=await import('../dist/rules.mjs');
 const g=startMatch(newGame('drop',false,()=>.40));g.match.tip=null;
 Object.assign(g,{mode:'live',handler:0,team:0,user:0});
 assert.ok(passTeammate(g,1));
 for(let i=0;i<100&&g.mode==='team pass';i++)tick(g,STEP);
 assert.equal(g.handler,1);
 const p=g.players[1],hand=p.hand;
 assert.ok(p.controlCatch);
 assert.ok(dribbleMove(g));
 assert.equal(p.hand,hand);
 for(let i=0;i<90;i++)tick(g,STEP,{x:0,z:-.55,boost:false});
 assert.equal(g.events.filter(x=>x==='crossover').length,1);
 assert.equal(p.hand,-hand);
 assert.ok(Number.isFinite(ballAt(g).y));
});

test('buffered left/right dribble gestures after a catch retain their spin direction', async()=>{
 const {startMatch,passTeammate}=await import('../dist/rules.mjs');
 for(const dir of [-1,1]){
  const g=startMatch(newGame('drop',false,()=>.40));g.match.tip=null;
  Object.assign(g,{mode:'live',handler:0,team:0,user:0});
  assert.ok(passTeammate(g,1));
  for(let i=0;i<100&&g.mode==='team pass';i++)tick(g,STEP);
  assert.equal(g.handler,1);
  const p=g.players[1];assert.ok(p.controlCatch);
  p.hand=dir; // make the normal default opposite to the chosen direction
  assert.ok(dribbleMove(g,'spin',dir));
  assert.ok(!p.move);
  for(let i=0;i<60&&!p.move;i++)tick(g,STEP);
  assert.equal(p.move?.kind,'spin');assert.equal(p.move.dir,dir);
  assert.equal(g.events.filter(event=>event==='move spin').length,1);
 }
});

test('crossover preserves the incoming position and sends the ball to the floor between hands',async()=>{
 const {ballAt,dribbleSample,CROSS_TIME}=await import('../dist/rules.mjs');
 for(const warmup of [0,9,19,31,49])for(const hand of [-1,1]){
  const g=newGame(),p=g.players[0];p.hand=hand;
  for(let i=0;i<warmup;i++)tick(g,STEP,{x:0,z:-.75});
  const before=ballAt(g);
  assert.ok(dribbleMove(g));
  const now=ballAt(g);assert.ok(Math.hypot(now.x-before.x,now.y-before.y,now.z-before.z)<1e-9);
  const hit=dribbleSample({...p,cross:CROSS_TIME-.148},g.time);
  assert.ok(hit.y<.124);assert.ok(hit.grip<.01);
  for(let i=0;i<45;i++)tick(g,STEP);
  assert.equal(p.hand,-hand);
 }
});

test('a swipe keeps its first finger and cannot fire after rotation or lost capture',async()=>{
 const {bindSwipeAction}=await import('../dist/press-action.mjs');
 const z=new EventTarget();z.classList=new Set();z.classList.remove=z.classList.delete.bind(z.classList);
 let now=0;const moves=[];const cancel=bindSwipeAction(z,()=>true,(...args)=>moves.push(args),()=>now);
 const send=(type,id,x)=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries({pointerId:id,button:0,clientX:x,clientY:0}))Object.defineProperty(e,k,{value:v});z.dispatchEvent(e);};
 send('pointerdown',1,0);send('pointerdown',2,5);send('pointerup',2,100);assert.deepEqual(moves,[]);
 now=100;send('pointerup',1,50);assert.equal(moves[0][0],50);
 send('pointerdown',3,0);cancel();send('pointerup',3,50);assert.equal(moves.length,1);
 send('pointerdown',4,0);send('lostpointercapture',4,0);send('pointerup',4,50);assert.equal(moves.length,1);
 send('pointerdown',5,0);send('pointerup',5,0);assert.equal(moves[1][2],Infinity);
 now+=200;send('pointerdown',6,0);send('pointerup',6,0);assert.equal(moves[2][2],200);
});
