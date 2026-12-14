import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dribbleCycle,sampleBounce,updateBounce,steerGuard,bodyContact,pickUp} from '../dist/feel-physics.mjs';
import {newGame,STEP,tick,ballAt,shootingDown} from '../dist/rules.mjs';
test('dribble impacts the floor at ball radius and rebounds with lower speed',()=>{
 const d=dribbleCycle(.77),a=sampleBounce(d.down-1e-6,d),b=sampleBounce(d.down+1e-6,d);
 assert.ok(Math.abs(a.y-.123)<.00002&&Math.abs(b.y-.123)<.00002);
 assert.ok(a.vy<0&&b.vy>0&&b.vy<Math.abs(a.vy));assert.ok(b.grip<.05);
 const peak=sampleBounce(d.len-1e-5,d);assert.ok(Math.abs(peak.y-.77)<.00002&&peak.grip>.9);
 const p={vx:4.6,vz:0};updateBounce(p,0);assert.ok(p.bounce.cycle.height<.75);
});
test('shot gather begins exactly at the live ball position',()=>{
 const g=newGame('drop',false,()=>.4);
 for(let i=0;i<37;i++)tick(g,STEP);
 const loose=ballAt(g);shootingDown(g);assert.deepEqual(ballAt(g),loose);
 const a=pickUp(loose,{x:.5,y:1.2,z:-4},.5);assert.ok(a.y>loose.y);
});
test('a full reversal cannot flip the guard velocity in one tick',()=>{
 const p={vx:4,vz:0};steerGuard(p,-4,0,1/60);
 assert.ok(p.vx>3.75&&p.vx<4);assert.equal(p.vz,0);
});
test('defender contact removes closing speed without killing a side-step',()=>{
 const p={vx:4,vz:3},d={vx:0,vz:0};bodyContact(p,d,1,0,1/60);
 assert.ok(p.vx<4);assert.equal(p.vz,3);assert.equal(d.vz,0);assert.ok(d.vx>0);
 const v=p.vx;bodyContact(p,d,-1,0,1/60);assert.equal(p.vx,v);
});
