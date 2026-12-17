import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,tick,assessFoul,cancelShot,shootingDown,shootingUp,ballAt,RIM,STEP} from '../dist/rules.mjs';
import {awardedThrows,bookFoul,showShotMeter,newFoulLedger} from '../dist/foul-rules.mjs';
import {noteFieldGoal,noteFieldMiss} from '../dist/on-fire.mjs';

function until(g,done,n=8){for(let i=0;i<n/STEP&&!done();i++)tick(g,STEP,{x:0,z:0,boost:false});assert.ok(done(),[g.mode,...g.events.slice(-6)].join(' '));}
function game(side=0){
 const g=startMatch(newGame('drop',false,()=>side?.78:.12),{seconds:180});
 until(g,()=>g.mode===(side?'match defense':'live'));
 g.period.left=92;
 return g;
}
test('reach-in side-out preserves the held team and the shot clock; a penalty reach awards 2',()=>{
 const g=game();g.clock=18;
 assert.ok(assessFoul(g,6,0,'reach'));assert.equal(g.mode,'inbound');assert.equal(g.match.inbound.restart,18);
 assert.equal(g.fouls.personal[6],1);assert.equal(g.fouls.team[1],1);
 until(g,()=>g.mode==='live');assert.ok(g.clock>17.98);
 assert.ok(assessFoul(g,7,g.handler,'reach'));assert.equal(g.mode,'free throw setup');
 assert.equal(g.match.freeThrows.total,2);
});
function ready(g){until(g,()=>g.mode==='free throw');}
function good(g){
 shootingDown(g);assert.ok(showShotMeter(g.charge));
 until(g,()=>g.charge.t>=g.charge.look.target,2);
 shootingUp(g);assert.equal(g.mode,'free throw flight');
}
test('missed three earns three free throws; each score is one and the clock stays stopped',()=>{
 const g=game();
 Object.assign(g.players[0],{x:0,z:RIM.z+7.3});
 shootingDown(g,'jumper');
 assert.ok(assessFoul(g,6,0,'shooting',3));
 const atWhistle=g.period.left;
 g.forceMiss=true;
 until(g,()=>g.mode==='free throw setup');
 assert.equal(g.match.freeThrows.total,3);
 assert.equal(g.period.left,atWhistle,'quarter clock must stop on whistle, not on free-throw setup');
 const left=g.period.left;
 ready(g);good(g);ready(g);assert.equal(g.score[0],1);assert.equal(g.period.left,left);
 good(g);ready(g);assert.equal(g.score[0],2);
 good(g);until(g,()=>g.mode==='inbound');assert.equal(g.score[0],3);
 assert.equal(g.team,1);assert.equal(g.match.inbound.spot.z,-6.73);
});
test('made field goal earns and-one; final free-throw miss that touches rim becomes a live rebound',()=>{
 const g=game();const p=g.players[0];
 Object.assign(p,{x:0,z:RIM.z+3.1,vx:0,vz:0});
 for(let i=5;i<10;i++)g.players[i].z=7;
 shootingDown(g,'jumper');assert.ok(assessFoul(g,5,0,'shooting',2));
 const atWhistle=g.period.left;
 until(g,()=>g.charge?.t>=g.charge?.look.target);shootingUp(g);
 ready(g);assert.equal(g.score[0],2);assert.equal(g.match.freeThrows.left,1);
 assert.equal(g.period.left,atWhistle);
 g.rng=()=>.99;
 shootingDown(g);shootingUp(g);
 until(g,()=>g.mode==='rebound'||g.mode==='inbound');
 assert.equal(g.score[0],2);assert.ok(g.events.includes('free throw missed'));
 if(g.mode==='rebound')assert.equal(g.match.deadRebound,true);
});
test('interrupting a whistled gather awards the free throws without a stuck clock',()=>{
 const g=game();
 shootingDown(g,'jumper');
 assert.ok(g.charge);assert.ok(assessFoul(g,5,0,'shooting',2));
 const atWhistle=g.period.left;
 tick(g,STEP);
 assert.ok(cancelShot(g));assert.equal(g.match.pendingFoul,null);
 assert.equal(g.match.freeThrows.total,2);
 ready(g);assert.equal(g.period.left,atWhistle);
});
test('away free throws run without player input and then return to live possession',()=>{
 const g=game(1);
 g.fouls.team[0]=4;
 assert.ok(assessFoul(g,0,g.handler,'reach'));assert.equal(g.match.freeThrows.team,1);
 until(g,()=>g.mode==='inbound'||g.mode==='rebound',20);
 assert.ok(g.events.filter(x=>x==='free throw release').length===2);
});
test('finish meter only displays for jumpers and free throws',()=>{
 for(const kind of ['dunk','layup'])assert.equal(showShotMeter({look:{kind}}),false);
 for(const kind of ['jumper','pull-up','free throw'])assert.equal(showShotMeter({look:{kind}}),true);
});
test('bonus counts and penalty values include shooting fouls and single and-ones',()=>{
 const ledger=newFoulLedger(),c={n:1,left:160};
 for(let i=0;i<4;i++)assert.equal(bookFoul(ledger,5,0,'reach',c).penalty,false);
 const fifth=bookFoul(ledger,5,0,'reach',c);
 assert.equal(awardedThrows(fifth,false,2),2);
 assert.equal(awardedThrows({kind:'shooting',penalty:true},true,3),1);
 assert.equal(awardedThrows({kind:'shooting'},false,3),3);
});
test('v4 On Fire triggers on the same player’s third straight basket, not twice or for split scorers',()=>{
 const g=game();assert.equal(noteFieldGoal(g,0),false);assert.equal(noteFieldGoal(g,1),false);
 assert.equal(noteFieldGoal(g,0),false);assert.equal(noteFieldGoal(g,0),true);
 assert.equal(g.match.fire.i,0);assert.equal(noteFieldGoal(g,0),false);
 noteFieldMiss(g,0);assert.equal(g.players[0].onFire,false);
 noteFieldGoal(g,0);noteFieldGoal(g,0);noteFieldGoal(g,5);
 assert.equal(noteFieldGoal(g,0),false);assert.equal(g.match.fire.count,1);
});
