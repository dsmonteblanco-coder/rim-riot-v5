import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {RIM,FAR_RIM,STEP,newGame,startMatch,passTeammate,assessFoul,shootingDown,shootingUp,tick,dist} from '../dist/rules.mjs';
import {assignFreeThrowLane,foulLine} from '../dist/free-throw-lane.mjs';
const input={x:0,z:0,boost:false};
function until(g,fn,sec=8){
 for(let n=0;n<sec/STEP&&!fn();n++)tick(g,STEP,input);
 assert.ok(fn(),[g.mode,...g.events.slice(-5)].join(' '));
}
test('every player gets a unique free-throw slot at both ends; the four off-lane players stay high',()=>{
 const g=startMatch(newGame());
 for(const [team,rim] of [[0,RIM],[1,FAR_RIM]]){
  const f={team,rim,shooter:team*5+3,dir:team?1:-1};
  const slots=assignFreeThrowLane(g.players,f),lanes=Object.entries(slots);
  assert.equal(lanes.length,9);
  assert.equal(new Set(lanes.map(([,s])=>s.x+','+s.z)).size,9);
  const inLane=lanes.filter(([,s])=>s.lane);
  assert.equal(inLane.length,5);
  assert.equal(inLane.filter(([i])=>Math.floor(i/5)===team).length,2);
  for(const [,s] of lanes.filter(([,s])=>!s.lane)){
   assert.ok(s.depth>4.72);assert.ok(dist(s,rim)>6.65);
  }
 }
});
test('iPhone playtest regression: Hart catches, draws two shots and gets a stable lane before live play resumes',()=>{
 const g=startMatch(newGame('drop',false,()=>.14),{seconds:180});
 until(g,()=>g.mode==='live');
 for(let i=5;i<10;i++)g.players[i].z=11+i*.21;
 Object.assign(g.players[0],{x:2.9,z:2,vx:0,vz:0});
 Object.assign(g.players[3],{x:1.9,z:-3.6,vx:0,vz:0});
 assert.ok(passTeammate(g,3));until(g,()=>g.mode==='live');assert.equal(g.user,3);
 shootingDown(g,'finish');assert.ok(assessFoul(g,5,3,'shooting',2));g.forceMiss=true;
 until(g,()=>g.mode==='free throw',8);
 const f=g.match.freeThrows,time=g.period.left,slots=f.slots;
 assert.equal(f.shooter,3);assert.equal(f.total,2);
 for(let i=0;i<112;i++)tick(g,STEP,input);
 assert.ok(dist(g.players[3],foulLine(f))<.15);
 assert.equal(g.period.left,time);
 for(const [i,p] of Object.entries(slots))assert.ok(dist(p,g.players[i])<.32,i);
 for(let i=0;i<2;i++){
  shootingDown(g);until(g,()=>g.charge.t>=.64);shootingUp(g);
  until(g,()=>g.mode===(i?'inbound':'free throw'));
 }
 assert.equal(g.score[0],2);assert.equal(g.period.left,time);
 assert.equal(g.match.inbound.spot.z,-6.73);
 until(g,()=>g.mode==='match defense');
 assert.equal(g.team,1);
});
test('no center-court notifications are mounted; normal HUD and timing meter stay in the game',()=>{
 const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 const js=fs.readFileSync(new URL('../dist/game.js',import.meta.url),'utf8');
 assert.doesNotMatch(html,/id="call(?:Main|Sub)?"/);
 assert.doesNotMatch(js,/\$\('call(?:Main|Sub)?'\)/);
 assert.match(html,/id="gameClock"/);assert.match(html,/id="meter"/);
});
