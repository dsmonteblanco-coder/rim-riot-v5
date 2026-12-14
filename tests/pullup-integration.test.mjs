import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,STEP,tick,shootingDown,shootingUp,ballAt,quickStop} from '../dist/rules.mjs';
import {beginDrill,drillInput} from '../dist/drive-benchmark.mjs';
const run=(g,s,fn)=>{for(let i=0;i<Math.round(s/STEP);i++){tick(g,STEP);fn?.();}};
test('pick-up stays continuous while both feet are braking, and release carries horizontal velocity',()=>{
 const g=newGame('drop',false,()=>.45),p=g.players[0];
 beginDrill(g,true);p.x=-1.22;p.z=.60;p.vx=2.1;p.vz=-3.4;
 const ball=ballAt(g);shootingDown(g);assert.deepEqual(ballAt(g),ball);
 const plan=g.charge.pull.plan;
 run(g,.15);assert.ok(p.moveShot.sample.gather>.20&&p.moveShot.sample.secondPlant<.8);
 assert.ok(p.jump<.01);
 run(g,plan.releaseAt-.15);const releaseX=p.x,releaseZ=p.z,shot=ballAt(g);
 assert.ok(p.jump>.23&&Math.hypot(p.vx,p.vz)>.08);
 shootingUp(g);assert.deepEqual(shot,ballAt(g));
 run(g,.33);assert.ok(Math.hypot(p.x-releaseX,p.z-releaseZ)>.045);assert.ok(p.jump<.06);
});
test('quick button release waits for takeoff rather than flickering into a floor shot',()=>{
 const g=newGame('drop',false,()=>.45),p=g.players[0];
 beginDrill(g,true);p.vz=-3.2;shootingDown(g);shootingUp(g);
 assert.equal(g.mode,'live');run(g,.44);assert.equal(g.mode,'shot');assert.ok(p.jump>0);
});
test('comparison keeps previous stop and makes the same rep without the moving shot',()=>{
 const g=newGame('drop',false,()=>.45);beginDrill(g,false,true);
 for(let i=0;i<650&&g.mode!=='over';i++)tick(g,STEP,drillInput(g,{}, {brake:quickStop,down:shootingDown,up:shootingUp}));
 assert.ok(g.events.includes('make'));assert.ok(!g.events.includes('moving pull-up'));
});
test('ball reads are safe when the model preview intentionally has no handler',()=>{
 const g=newGame();g.handler=-1;
 assert.deepEqual(ballAt(g),{x:0,y:.123,z:0});
});
