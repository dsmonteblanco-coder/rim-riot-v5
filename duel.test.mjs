import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame, STEP, tick, shootingDown, shootingUp, moveAction, ballAt, readShot} from './rules.mjs';
const still={x:0,z:0,boost:false};
const sec=(g,t,d=still)=>{for(let i=0;i<Math.round(t/STEP);i++)tick(g,STEP,d);};
function green(g){shootingDown(g);assert.ok(g.charge);sec(g,g.charge.look.target);const a=ballAt(g);shootingUp(g);assert.deepEqual(ballAt(g),a);sec(g,1.35);}
test('release keeps the ball position, scores, and gives CPU possession',()=>{
 const g=newGame(false,()=>.5);green(g);assert.ok(g.score[0]>=2);sec(g,.85);assert.equal(g.team,1);
 shootingDown(g);assert.ok(g.players[0].guard>0);
});
test('practice is repeatable and dribbles near floor height',()=>{
 const g=newGame(true,()=>.5);sec(g,.25);assert.ok(ballAt(g).y<.2);
 green(g);sec(g,1.4);assert.equal(g.team,0);
});
test('sprint, cross and deceleration respond without instantaneous teleports',()=>{
 const g=newGame(true,()=>.5), p=g.players[0];const x=p.x;moveAction(g);assert.equal(p.hand,-1);
 sec(g,.5,{x:1,z:0,boost:true});assert.ok(p.x>x+1&&p.x<x+3);assert.ok(p.stamina<1);
 sec(g,.5);assert.ok(Math.abs(p.vx)<.1);
});
test('full duel progresses through to an end state',()=>{
 const g=newGame(false,()=>.45);
 for(let j=0;j<36000&&g.mode!=='over';j++){
   if(g.team===0&&g.mode==='live'&&!g.charge&&g.players[0].jump<.01)shootingDown(g);
   if(g.charge?.i===0&&g.charge.t>=g.charge.look.target)shootingUp(g);
   tick(g,STEP,still);
 }
 assert.equal(g.mode,'over');assert.ok(g.score[g.winner]>=11);
});
test('pressure narrows timing window',()=>{
 const g=newGame(false,()=>.5);const contested=readShot(g,0);
 g.players[1].x=6;assert.ok(readShot(g,0).width>contested.width);
});
