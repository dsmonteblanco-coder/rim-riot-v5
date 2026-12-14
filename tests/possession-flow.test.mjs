import assert from 'node:assert/strict';
import {test} from 'node:test';
import {RIM,STEP,ballAt,driveFinish,dribbleMove,newGame,tick} from '../dist/rules.mjs';
import {beginChain,chainInput} from '../dist/chain-benchmark.mjs';
const gap=(a,b)=>Math.hypot(a.x-b.x,(a.y??0)-(b.y??0),a.z-b.z);
test('one continuous live-rules rep crosses, buffers the gather, scores, lands and moves again',()=>{
 const g=beginChain(newGame('drop',false,()=>.45)),beats=new Set();
 let prev=ballAt(g),max=0,moveStart=null,moveEnd=null;
 for(let i=0;i<650&&g.mode!=='over';i++){
  const input=chainInput(g);
  beats.add(g.drill.stage);const p=g.players[0];
  if(g.drill.stage==='MOVE AGAIN'){moveStart??={x:p.x,z:p.z};moveEnd={x:p.x,z:p.z};}
  tick(g,STEP,input);
  const ball=ballAt(g);max=Math.max(max,gap(prev,ball));prev=ball;
 }
 assert.deepEqual([...beats],['DRIVE','CROSSOVER','FINISH QUEUED','GATHER','RELEASE','LAND','MOVE AGAIN']);
 assert.deepEqual(g.events,['crossover','finish buffered','gather','buffered finish gathered','shot','make','end']);
 assert.equal(g.score[0],2);
 assert.ok(max<.105,'ball advanced too far in one tick: '+max);
 assert.ok(gap(moveStart,moveEnd)>.45,'the next player input was not honored after landing');
});
test('crossover does not impulse the player or teleport the ball at button-down',()=>{
 const g=beginChain(newGame());const p=g.players[0];
 for(let i=0;i<42;i++)tick(g,STEP,{x:.2,z:-1,boost:true});
 const b=ballAt(g),v={x:p.vx,z:p.vz};
 assert.ok(dribbleMove(g));
 assert.ok(gap(ballAt(g),b)<1e-9);
 assert.deepEqual({x:p.vx,z:p.vz},v);
});
test('finish is not queued while retreating or far away',()=>{
 const g=newGame(),p=g.players[0];
 Object.assign(p,{x:0,z:RIM.z+2.75,vz:2.8});
 assert.equal(driveFinish(g),false);
 assert.equal(g.finishIntent,undefined);
});

test('shoot pressed during a crossover keeps the floor bounce before the gathering hand closes',async()=>{
 const {shootingDown,gatherEntry}=await import('../dist/rules.mjs');
 for(const hand of [-1,1]){
  const g=beginChain(newGame('drop',false,()=>.45)),p=g.players[0];p.hand=hand;
  for(let i=0;i<37;i++)tick(g,STEP,{x:0,z:-1,boost:true});
  assert.ok(dribbleMove(g));
  for(let i=0;i<3;i++)tick(g,STEP,{x:0,z:-1,boost:true});
  const b=ballAt(g);shootingDown(g,'jumper');
  assert.equal(gap(ballAt(g),b),0);
  let floor=false,max=0,prior=b;
  for(let i=0;i<39;i++){
   tick(g,STEP);
   const next=ballAt(g);max=Math.max(max,gap(next,prior));prior=next;
   if(next.y<.17){floor=true;assert.ok(gatherEntry(g.charge)<.055);}
  }
  assert.ok(floor);assert.equal(gatherEntry(g.charge),1);
  assert.ok(max<.105, 'ball jump '+max);
 }
});
