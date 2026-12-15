import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STEP,RIM,FAR_RIM,startMatch,newGame,shootingDown,shootingUp,tick,stealBall,ballAt} from '../dist/rules.mjs';
import {touchLayout} from '../dist/touch-layout.mjs';
const none={x:0,z:0,boost:false};
function openJumper(miss=false){
 const g=startMatch(newGame('drop',miss,()=>.74));
 Object.assign(g.players[0],{x:0,z:-2.9});
 shootingDown(g,'jumper');
 return g;
}
function until(g,done,span=12,input=()=>none){
 for(let k=0;k<span/STEP&&!done(g);k++){
  if(g.charge?.i===0&&g.charge.t>=g.charge.look.target)shootingUp(g);
  tick(g,STEP,input(g));assert.notEqual(g.mode,'over');
 }
 assert.ok(done(g),JSON.stringify({events:g.events,mode:g.mode,score:g.score}));
}
test('make, inbound, fast break, opposite hoop and return possession happen in one scrimmage',()=>{
 const g=openJumper();
 until(g,g=>g.mode==='match defense');
 assert.deepEqual(g.score,[2,0]);
 assert.equal(touchLayout(g.team,g.mode).primary,'BLOCK');
 let far=false;
 // Round 14: the CPU now runs a set action (ball screen etc.) before it scores, so allow 16 s.
 until(g,g=>g.mode==='live'&&g.team===0&&g.score[1]>=2,16,g=>{
  if(g.mode==='shot'&&g.flight.far&&g.flight.end.z===FAR_RIM.z)far=true;
  return {x:-.14,z:1,boost:true};
 });
 assert.equal(far,true);assert.equal(g.score[0],2);assert.ok([2,3].includes(g.score[1]));assert.equal(g.match.changes,2);
 assert.ok(g.players[g.user].z>7);
 assert.equal(touchLayout(g.team,g.mode).primary,'SHOOT');
});
test('a shot miss enters live rebound and an actual catch changes possession without repositioning',()=>{
 const g=openJumper(true);
 until(g,g=>g.mode==='rebound');
 assert.ok(g.events.includes('live miss'));assert.deepEqual(g.score,[0,0]);
 // Put an AI defender within reach of the live falling ball for a reproducible contested-board case.
 const b=g.loose;b.x=.35;b.z=RIM.z+.3;b.y=1.87;b.vy=-.7;b.reboundAge=.06;
 Object.assign(g.players[6],{x:b.x,z:b.z});
 until(g,g=>g.mode==='match defense',.5);
 assert.ok(g.events.includes('defensive rebound'));assert.equal(g.handler,6);
 assert.ok(Math.abs(g.players[6].z-b.z)<.65);
});
test('a steal at midcourt changes the attack direction without teleporting the ball or handler',()=>{
 const g=openJumper();
 until(g,g=>g.mode==='match defense');
 const b=g.players[g.handler],u=g.players[g.user];
 Object.assign(u,{x:b.x+.36,z:b.z,vx:0,vz:0});
 const last=ballAt(g);
 assert.ok(stealBall(g));
 tick(g,STEP);
 assert.equal(g.mode,'live');assert.equal(g.team,0);assert.equal(g.user,g.handler);
 const ball=ballAt(g);
 assert.ok(Math.hypot(last.x-ball.x,last.y-ball.y,last.z-ball.z)<.10);
});

test('phone playtest: a made basket cannot send the ball to a player stranded at the other rim',()=>{
 const g=openJumper();
 until(g,g=>g.mode==='match defense');
 // Match the clip: stay at the wrong end while Forge runs and scores.
 Object.assign(g.players[g.user],{x:0,z:RIM.z,vx:0,vz:0});
 until(g,g=>g.match.inbound?.team===0,12);
 const a=g.match.inbound, oldUser=g.user;
 assert.ok(a.spot.z>FAR_RIM.z+1.35);
 assert.notEqual(a.passer,a.to);
 assert.notEqual(a.to,oldUser);
 assert.ok(g.players[oldUser].z<FAR_RIM.z-12);
 until(g,g=>a.release!==null,5);
 const from=g.players[a.passer],recv=g.players[a.to];
 assert.ok(Math.hypot(from.x-a.spot.x,from.z-a.spot.z)<.2);
 assert.ok(Math.hypot(a.release.x-from.x,a.release.z-from.z)<.4);
 assert.ok(Math.hypot(a.release.x-recv.x,a.release.z-recv.z)<6);
 until(g,g=>g.mode==='live',1);
 assert.equal(g.user,a.to);
 assert.ok(g.players[g.user].z>FAR_RIM.z-4);
});

test('CPU transition puts two teammates wide and separates its runner from its trailer',()=>{
 const g=openJumper();
 until(g,g=>g.mode==='match defense');
 until(g,g=>g.players[g.handler].z>8,8);
 const b=g.players[g.handler];
 const [a,c,r,t]=g.match.lanes.map(i=>g.players[i]);
 assert.ok(a.x>4.5&&c.x< -4.5,JSON.stringify([a.x,c.x]));
 assert.ok(r.z>t.z+4,JSON.stringify([r.z,t.z]));
 const marked=g.match.marks;
 assert.equal(new Set(Object.values(marked)).size,5);
 tick(g,STEP);
 assert.equal(g.match.marks,marked);
});
