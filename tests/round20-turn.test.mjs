import test from 'node:test';
import assert from 'node:assert/strict';
import {athleticSteer} from '../dist/athletic-motion.mjs';
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Round 20a: a sharp joystick reversal must not spin the body round. Hips hold (backpedal/retreat) ~0.4 s,
// then open up at a capped rate; the yaw always takes the shortest way.
function run(ctl,deg,aim=null){
 const p={x:0,z:0,vx:0,vz:0,face:0,gait:'idle',motionLoad:0,ctl,prof:ctl?null:{accel:1,quick:1}};
 const dt=1/60;let maxRate=0,swing04=0;
 for(let i=0;i<120;i++)athleticSteer(p,0,4.2,dt,aim);
 const f0=p.face,a=deg*Math.PI/180;
 for(let i=0;i<150;i++){const prev=p.face;athleticSteer(p,4.2*Math.sin(a),4.2*Math.cos(a),dt,aim);
  maxRate=Math.max(maxRate,Math.abs(wrap(p.face-prev))/dt);if(i*dt<.4)swing04=Math.max(swing04,Math.abs(wrap(p.face-f0)));}
 return {maxRate:maxRate*57.3,swing04:swing04*57.3,end:Math.abs(wrap(p.face-a))*57.3};
}
test('joystick reversal: no spin, capped yaw rate, still turns round in the end',()=>{
 for(const ctl of [true,false])for(const deg of [180,-170,150]){
  const r=run(ctl,deg);
  assert.ok(r.maxRate<=8.6*57.3+1,'yaw rate '+r.maxRate.toFixed(0));
  assert.ok(r.swing04<25,'turned '+r.swing04.toFixed(0)+' deg in the first 0.4 s ('+deg+')');
  assert.ok(r.end<20,'ends facing the new way, off by '+r.end.toFixed(0));
 }
});
test('90 degree cut turns straight away (no hold) and shortest way',()=>{
 const r=run(true,90);assert.ok(r.swing04>45,'cut swing '+r.swing04.toFixed(0));assert.ok(r.end<10);
 const l=run(true,-100);assert.ok(l.end<10);
});
