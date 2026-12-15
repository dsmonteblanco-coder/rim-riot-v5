import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,tick,STEP,callScreen,passTo,readShot,shootingDown,shootingUp,ballAt} from '../dist/rules.mjs';
const run=(g,s)=>{for(let i=0;i<Math.round(s/STEP);i++)tick(g,STEP);};
const open=(coverage,forceMiss=false,rng=()=>.5)=>{const g=newGame(coverage,forceMiss,rng);callScreen(g);run(g,2.05);return g;};
const shoot=g=>{shootingDown(g);assert.ok(g.charge);run(g,g.charge.look.target);const b=ballAt(g);shootingUp(g);assert.deepEqual(b,ballAt(g));};
test('five per team; screen makes contact and opens the drop pull-up',()=>{
 const g=open('drop');assert.equal(g.players.length,10);
 assert.ok(g.events.includes('screen contact'));assert.ok(g.events.includes('roll'));
 assert.ok(readShot(g,0).contest<.23);shoot(g);run(g,1.5);assert.equal(g.score[0],2);
});
test('a showing big pressures the handler and leaves the roller',()=>{
 const g=open('show');assert.ok(readShot(g,0).contest>readShot(g,1).contest+.17);
 passTo(g,'roller');assert.equal(g.mode,'pass');run(g,.66);assert.equal(g.handler,1);assert.ok(g.events.includes('catch'));
 shoot(g);run(g,1.4);assert.equal(g.score[0],2);
});
test('corner help opens a real 3-point kick-out',()=>{
 const g=open('tag');assert.ok(readShot(g,2).contest<.08);
 passTo(g,'corner');run(g,.70);assert.equal(g.handler,2);
 assert.equal(readShot(g,2).value,3);
 shoot(g);run(g,1.4);assert.equal(g.score[0],3);
});
test('an offensive board extends the rep and resets the clock to 14',()=>{
 const g=open('tag',true,()=>.94);passTo(g,'corner');run(g,.70);shoot(g);for(let t=0;t<260&&g.mode==='shot';t++)tick(g,STEP);assert.equal(g.mode,'rebound');assert.ok(g.events.includes('rim collision'));
 for(let i=0;i<440&&g.mode==='rebound';i++)tick(g,STEP);
 assert.ok(g.events.includes('offensive rebound'));assert.equal(g.team,0);assert.equal(g.mode,'live');assert.equal(g.clock,14);assert.equal(g.score[0],0);
});
test('a deep miss can be secured by the defense and start transition',()=>{
 // round 18: regulation rim (0.2286 m) changes the carom; rng .015 is the deep long-board case
 const g=open('drop',true,()=>.015);run(g,.5);shoot(g);run(g,6.5);
 assert.ok(g.events.includes('defensive rebound'));assert.equal(g.team,1);assert.equal(g.last,'FORGE OUTLET');assert.equal(g.score[0],0);
});
test('running the shot clock out does not create a score',()=>{
 const g=newGame();run(g,25);assert.equal(g.last,'SHOT CLOCK');assert.equal(g.score[0],0);
});
test('a hard near-rim drive retimes dunk gather into a real rim crossing',()=>{
 const g=newGame('show',false,()=>.2);
 Object.assign(g.players[0],{x:0,z:-4.55,vz:-2.6,face:Math.PI});
 shootingDown(g);assert.equal(g.charge.look.kind,'dunk');
 run(g,g.charge.look.target);const at=ballAt(g);assert.ok(at.y>3.13);
 shootingUp(g);assert.deepEqual(ballAt(g),at);run(g,.49);assert.equal(g.score[0],2);
 assert.ok(g.flight.scoredAt<.42);
});
