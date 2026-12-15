import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moveProfile,onBallCushion,defSpot,boxOutSpot} from '../dist/defense-ai.mjs';
import {athleticSteer} from '../dist/athletic-motion.mjs';
import {RIM} from '../dist/rules.mjs';
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('on-ball defender sits between the handler and the rim at a range-aware cushion',()=>{
 const h={x:1,z:RIM.z+6.6},s=defSpot(h,h,RIM,true,20);
 assert.equal(s.kind,'ball');
 assert.ok(Math.abs(d(h,s)+d(s,RIM)-d(h,RIM))<1e-6,'on the man-rim line');
 assert.ok(d(s,RIM)<d(h,RIM));
 assert.ok(onBallCushion(9.5)>onBallCushion(6.5)+.4,'sag off a handler outside range');
 assert.ok(onBallCushion(6.5,3)<onBallCushion(6.5,20),'tighter late in the shot clock');
 assert.ok(onBallCushion(2.5)<onBallCushion(6.5),'tighter near the rim');
});
test('one pass away denies the lane; weak side sags into help',()=>{
 const ball={x:0,z:RIM.z+7},wing={x:4.5,z:RIM.z+5.5},weak={x:-6.5,z:RIM.z+1.5};
 const deny=defSpot(wing,ball,RIM,false),help=defSpot(weak,ball,RIM,false);
 assert.equal(deny.kind,'deny');assert.equal(help.kind,'help');
 assert.ok(d(deny,ball)<d(wing,ball),'deny is toward the ball');
 assert.ok(d(help,weak)>1.5&&d(help,weak)<=4.01,'help sags off but stays within reach');
 assert.ok(d(help,RIM)<d(weak,RIM));
 const b=boxOutSpot(wing,RIM);assert.ok(d(b,RIM)<d(wing,RIM)&&Math.abs(d(b,wing)-.62)<1e-6);
});
test('guards are quicker, bigs heavier',()=>{
 const guard=moveProfile(2),big=moveProfile(6);
 assert.ok(guard.accel>big.accel+.25&&guard.quick>big.quick+.2&&guard.top>big.top);
});
test('CPU momentum: no instant top speed, and a hard cut brakes before turning',()=>{
 const p={x:0,z:0,vx:0,vz:0,face:0,full:true,prof:moveProfile(0)},dt=1/120;
 athleticSteer(p,0,6,dt,null,false);
 assert.ok(Math.hypot(p.vx,p.vz)<.2,'one frame cannot reach full speed');
 for(let i=0;i<120;i++)athleticSteer(p,0,6,dt,null,false);
 const top=Math.hypot(p.vx,p.vz);assert.ok(top>4.5&&top<6.6,'reaches a realistic speed in ~1s '+top);
 for(let i=0;i<12;i++)athleticSteer(p,6,0,dt,null,false);
 assert.ok(Math.hypot(p.vx,p.vz)<top-.4,'speed drops into the plant');
 assert.ok(p.vz>1,'momentum still carries forward through the cut');
});
