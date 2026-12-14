import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ballAt,cancelShot,newGame,startMatch,STEP,tick,RIM} from '../dist/rules.mjs';
const setup=()=>startMatch(newGame('drop',false,()=>.84));
const placeAll=g=>g.players.forEach((p,i)=>Object.assign(p,{x:3+(i%4),z:7+i*.6,vx:0,vz:0}));
const body=(x,y,z)=>({x,y,z,t:0,vx:0,vy:-1,vz:0,falls:0});
function airShot(g,x,y,z){
 g.mode='shot';
 g.flight={i:0,t:.64,dur:.8,body:body(x,y,z),look:{value:2},scored:false,far:false};
}
test('an expired shot clock cancels a CPU gather before the ball can be released',()=>{
 const g=setup();
 Object.assign(g,{mode:'match defense',team:1,handler:5,clock:STEP/2,charge:{i:5,t:.529,look:{kind:'layup',target:.53,value:2}}});
 tick(g,STEP);
 assert.equal(g.mode,'inbound');assert.equal(g.team,0);assert.equal(g.flight,null);
 assert.ok(g.events.includes('shot clock violation'));assert.ok(!g.events.includes('forge shot'));
});
test('a shot already in the air can score when its clock expires',()=>{
 const g=setup();placeAll(g);
 airShot(g,0,3.32,RIM.z);g.clock=.005;
 for(let k=0;k<220&&!g.score[0];k++)tick(g,STEP);
 assert.equal(g.score[0],2);assert.ok(!g.events.includes('shot clock violation'));
});
test('an airball at zero is a violation, not a live offensive board',()=>{
 const g=setup();placeAll(g);
 airShot(g,1.8,2.755,RIM.z+.7);g.clock=.005;
 tick(g,STEP);
 assert.equal(g.mode,'inbound');assert.equal(g.team,1);assert.ok(g.events.includes('shot clock violation'));
});
test('an offensive airball pickup preserves the clock; a rimmed miss resets it',()=>{
 for(const rim of [false,true]){
  const g=setup();placeAll(g);
  g.clock=6;airShot(g,2.2,1.66,-1);g.flight.rim=rim;
  Object.assign(g.players[0],{x:2.3,z:-.95});
  tick(g,STEP);assert.equal(g.mode,'rebound');
  for(let k=0;k<22&&g.mode==='rebound';k++)tick(g,STEP);
  assert.equal(g.mode,'live');assert.equal(g.handler,0);
  assert.ok(rim?g.clock===14:g.clock<6&&g.clock>5.5);
 }
});
test('canceling a stale touch cannot erase another player’s active shot',()=>{
 const g=setup(),old={i:0};
 const active={i:5};g.charge=active;
 g.players[5].action={kind:'layup'};
 assert.equal(cancelShot(g,old),false);assert.strictEqual(g.charge,active);
 assert.ok(g.players[5].action);
 assert.equal(cancelShot(g,active),true);assert.equal(g.charge,null);
 assert.ok(Number.isFinite(ballAt(g).x));
});
test('defender does not trigger an automatic reach through the dribbler on every crossover',()=>{
 const g=setup();placeAll(g);g.fouls={team:[0,0],late:[0,0],personal:Array(10).fill(0)};
 const h=g.players[0],d=g.players[5];
 Object.assign(h,{x:0,z:-2,vx:0,vz:0,face:Math.PI,hand:1,cross:.19});
 Object.assign(d,{x:.56,z:-2.08,vx:0,vz:0,face:-Math.PI/2});
 // The ball is on the other side of the body. Swinging at the torso should
 // not be hard-wired to a player's use of Dribble Move.
 tick(g,STEP);
 assert.equal(d.steal,0);assert.equal(g.fouls.team[1],0);
});
