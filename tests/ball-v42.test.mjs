import test from 'node:test';
import assert from 'node:assert/strict';
import {CATCH_TIME,CARRY_TIME,receiveBall,controlBall} from '../dist/ball-control.mjs';
import {reboundRoles,reboundDestination} from '../dist/rebound-spacing.mjs';
const step=1/120;
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const receiver={x:0,z:0,jump:0,face:0,hand:1,vx:0,vy:0,vz:0};
test('a receiver turning as control begins does not swing the ball around their torso',()=>{
 const b={x:.50,y:1.13,z:.34}, carry={x:.29,y:1.0,z:.34};
 const capture=receiveBall(receiver,b,{x:6,y:-1,z:0});
 assert.deepEqual(controlBall(receiver,capture,carry),b);
 capture.age=step;
 const moved=controlBall({...receiver,face:Math.PI,hand:-1},capture,carry);
 assert.ok(d(moved,b)<.06,`first 120 Hz step moved ${d(moved,b).toFixed(3)} m`);
 capture.age=CATCH_TIME;
 assert.ok(d(controlBall(receiver,capture,carry),carry)<1e-9);
});
test('a live hand choice cannot snap a catch halfway through its settle period',()=>{
 const b={x:.22,y:1.10,z:.38};
 const capture=receiveBall(receiver,b);
 capture.age=CARRY_TIME*.7;
 const before=controlBall(receiver,capture,b);
 const after=controlBall({...receiver,hand:-1},capture,b);
 assert.ok(d(before,after)<.015,`swapping live hand moved ${d(before,after).toFixed(3)} m`);
});
test('a long carom updates the true target but does not jerk both rebound paths sideways in one tick',()=>{
 const rim={x:0,z:-5.25},players=Array.from({length:10},(_,i)=>({x:(i%5-2)*.62,z:-3+i*.27}));
 const point={x:.2,z:-3.85};
 const a=reboundRoles(null,players,point,1,0,0);
 const ai=a.groups[0][0],from=reboundDestination(a,players[ai],ai,point,rim);
 const q={x:2.68,z:-2.70},b=reboundRoles(a,players,q,1+step,0,0);
 assert.deepEqual(b.point,q);
 const bi=b.groups[0][0],to=reboundDestination(b,players[bi],bi,q,rim);
 assert.ok(Math.hypot(to.x-from.x,to.z-from.z)<.12);
 assert.deepEqual(reboundRoles(b,players,q,2.2,0,0).pursuit,q);
});
