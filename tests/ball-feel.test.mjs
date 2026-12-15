// Round 16: ball physics feel checks (substepping, energy loss, rim roll, realistic shot arcs).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stepBall,launchBall,HOOP,BALL_RADIUS} from '../dist/ball-physics.mjs';
test('no tunneling through floor or glass at 10 fps',()=>{
 let b={x:3,y:4,z:2,vx:0,vy:-12,vz:0,wx:0,wy:0,wz:0,falls:0};
 for(let i=0;i<60;i++){stepBall(b,.1);assert.ok(b.y>=BALL_RADIUS-.005,'below floor '+b.y);}
 b={x:0,y:3.4,z:-3,vx:0,vy:0,vz:-14,falls:0};
 for(let i=0;i<10;i++){stepBall(b,.1);assert.ok(b.z>-5.65+BALL_RADIUS-.01,'through glass '+b.z);}
});
test('each floor bounce loses energy (realistic ~0.76 restitution)',()=>{
 const b={x:3,y:3,z:2,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,falls:0};const peaks=[];let up=false,last=b.y;
 for(let i=0;i<1200;i++){stepBall(b,1/120);if(b.vy<0&&up)peaks.push(last);up=b.vy>0;last=b.y;}
 assert.ok(peaks.length>=3);
 for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1]);
 const ratio=(peaks[0]-BALL_RADIUS)/(3-BALL_RADIUS);
 assert.ok(ratio>.5&&ratio<.66,'first rebound height ratio '+ratio);
});
test('a soft ball can roll around the rim before dropping',()=>{
 const b={x:0,y:HOOP.y+.019+BALL_RADIUS+.01,z:HOOP.z+.229,vx:1.2,vy:-.2,vz:-.05,wx:0,wy:0,wz:0,falls:0};
 let rim=0,a=0;
 for(let i=0;i<240;i++){if(stepBall(b,1/120).rim)rim++;const d=Math.hypot(b.x,b.z-HOOP.z);
  if(Math.abs(b.y-HOOP.y)<.25&&Math.abs(d-.229)<.2)a=Math.max(a,Math.abs(Math.atan2(b.x,b.z-HOOP.z)));}
 assert.ok(rim>=6,'rim contacts '+rim);assert.ok(a*57.3>25,'rolled '+a*57.3+' deg');
});
test('mid-range jumpers leave at a 45-55 degree arc around 7 m/s with backspin',()=>{
 const b=launchBall({x:0,y:2.3,z:HOOP.z+4.5},HOOP,.59+4.5*.049);
 const h=Math.hypot(b.vx,b.vz),ang=Math.atan2(b.vy,h)*180/Math.PI,sp=Math.hypot(h,b.vy);
 assert.ok(ang>45&&ang<55,'angle '+ang);assert.ok(sp>6.3&&sp<8,'speed '+sp);
 assert.ok(Math.hypot(b.wx,b.wz)>10);
});
