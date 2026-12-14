import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,shootingDown,tick,STEP,RIM} from '../dist/rules.mjs';

test('an overheld jumper or layup releases late on the same jump, not after landing',()=>{
 for(const [kind,range,speed] of [['jumper',5,0],['layup',1.90,3]]){
  const g=startMatch(newGame('drop',true,()=>.43)),p=g.players[0];
  Object.assign(g,{mode:'live',handler:0,user:0,team:0});g.match.tip=null;
  Object.assign(p,{x:0,z:RIM.z+range,face:Math.PI,vx:0,vz:-speed});
  shootingDown(g,kind==='jumper'?'jumper':'auto');
  assert.equal(g.charge.look.kind,kind);
  let lifts=0,was=false;
  for(let i=0;i<150&&!g.flight;i++){
   tick(g,STEP);
   const air=p.jump>.025;
   if(air&&!was)lifts++;was=air;
  }
  assert.equal(lifts,1);
  assert.ok(g.flight&&!g.flight.green&&p.jump>.10);
 }
});

test('a defensive block out of bounds returns the ball and remaining clock to the shooting team',()=>{
 for(const blocked of [false,true]){
  const g=startMatch(newGame());g.match.tip=null;
  Object.assign(g,{team:1,user:0,handler:5,mode:'shot',clock:9.5});
  Object.assign(g.players[0],{x:7,z:11,jump:blocked?.29:0,vy:0,guard:blocked?.40:0});
  g.flight={i:5,t:.25,far:true,look:{value:2},body:{x:7.49,y:2.25,z:11,vx:5,vz:0,vy:1,t:.25,far:true}};
  for(let i=0;i<360&&g.mode!=='inbound';i++)tick(g,STEP);
  assert.equal(g.events.includes('block'),blocked);
  assert.ok(g.events.includes('out of bounds'));
  assert.equal(g.mode,'inbound');assert.equal(g.team,blocked?1:0);
  assert.ok(blocked?g.clock<=9.5&&g.clock>8:g.clock===24);
 }
});

test('retained shot clock survives the inbound catch rather than refilling to 24',()=>{
 const g=startMatch(newGame());g.match.tip=null;
 Object.assign(g,{team:1,user:0,handler:5,mode:'shot',clock:8.75});
 Object.assign(g.players[0],{x:7,z:11,jump:.29,vy:0,guard:.40});
 g.flight={i:5,t:.25,far:true,look:{value:2},body:{x:7.49,y:2.25,z:11,vx:5,vz:0,vy:1,t:.25,far:true}};
 for(let i=0;i<900&&!g.events.includes('inbound caught');i++)tick(g,STEP);
 assert.ok(g.events.includes('inbound caught'));
 assert.equal(g.team,1);
 assert.ok(g.clock<=8.75&&g.clock>8,'remaining clock: '+g.clock);
});
