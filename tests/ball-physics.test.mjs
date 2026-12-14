import {test} from 'node:test';
import assert from 'node:assert/strict';
import {launchBall,stepBall,HOOP,BALL_RADIUS} from '../dist/ball-physics.mjs';
const start={x:1.18,y:2.17,z:-.5};
test('a centred descending jump shot scores once',()=>{
 const b=launchBall(start,HOOP,.95);let scores=0;
 for(let i=0;i<260;i++)scores+=Number(stepBall(b,1/120).score);
 assert.equal(scores,1);
});
test('wide shot hits solid rim and continues from contact, not a new arc',()=>{
 const b=launchBall(start,{...HOOP,x:.28,z:HOOP.z+.13},.95);
 let hit=false,cnt=0;
 for(let i=0;i<240;i++){
  const before={...b},e=stepBall(b,1/120);
  hit ||= e.rim;cnt+=Number(e.score);
  assert.ok(Math.hypot(b.x-before.x,b.y-before.y,b.z-before.z)<.18);
 }
 assert.ok(hit);assert.equal(cnt,0);
});
test('glass has a finite collision face and reverses forward velocity',()=>{
 const b={x:.55,y:3.65,z:-5.44,vx:0,vy:0,vz:-5,t:0};
 let hit=false;for(let i=0;i<9;i++)hit ||= stepBall(b,1/120).board;
 assert.ok(hit);assert.ok(b.vz>0);
});
test('floor bounces and never lets the ball sink',()=>{
 const b={x:4,y:1,z:0,vx:2,vy:-3,vz:1,t:0};let hit=false;
 for(let i=0;i<160;i++){const e=stepBall(b,1/120);hit ||= e.floor;assert.ok(b.y>=BALL_RADIUS);}
 assert.ok(hit);assert.ok(b.vx<2);
});
