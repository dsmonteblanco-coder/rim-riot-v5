import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stepBall,launchBall,HOOP,BALL_RADIUS} from '../dist/ball-physics.mjs';
const ball=o=>({x:0,y:1,z:0,vx:0,vy:0,vz:0,t:0,scored:false,falls:0,...o});
test('a ball dropped on the front of the rim bounces like leather, not a superball',()=>{
 const b=ball({x:0,y:HOOP.y+1,z:HOOP.z+.229+.015,vz:.05});let hit=null,peak=-1;
 for(let i=0;i<600;i++){const e=stepBall(b,1/120);if(e.rim&&hit===null)hit=b.y;if(hit!==null)peak=Math.max(peak,b.y);if(hit!==null&&b.vy<0&&peak>b.y+.05)break;}
 assert.ok(hit!==null,'rim contact');assert.ok(peak-hit<.45,'rebound '+(peak-hit));
});
test('backspin from the shot checks the ball up on its bounce; a spinless ball skids on',()=>{
 const shot=launchBall({x:0,y:2.4,z:3},{x:0,y:.2,z:0},.8);
 assert.ok(Math.hypot(shot.wx,shot.wz)>10,'release spin');
 // top of the ball turns back toward the shooter: w x (R up) points against travel
 const top={x:(shot.wy*0-shot.wz*BALL_RADIUS),z:(shot.wx*BALL_RADIUS-shot.wy*0)};
 assert.ok(top.x*shot.vx+top.z*shot.vz<0,'backspin sense');
 const a=ball({y:.6,vz:-3,vy:-3,wx:shot.wx,wz:shot.wz}),b=ball({y:.6,vz:-3,vy:-3});
 for(let i=0;i<40;i++){stepBall(a,1/240);stepBall(b,1/240);}
 assert.ok(Math.abs(a.vz)<Math.abs(b.vz)-.3,JSON.stringify({spin:a.vz,flat:b.vz}));
});
test('a ball off the glass loses energy and keeps falling toward the rim',()=>{
 const b=ball({x:.2,y:3.6,z:HOOP.z-.1,vz:-3,vy:.5});let board=false;
 for(let i=0;i<120&&!board;i++)board=stepBall(b,1/240).board;
 assert.ok(board);assert.ok(b.vz>0&&b.vz<2.1,'bank speed '+b.vz);
});
