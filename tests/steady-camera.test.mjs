// Round 17: broadcast camera contract — fixed distance/pitch (no zoom), slow damped pan, no snap on a turnover,
// gentle lead in the direction of play.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {steadyCamera,STEADY,PITCH_DEG} from '../dist/steady-camera.mjs';
const run=(frames,s,step)=>{const out=[];for(let i=0;i<frames;i++){const g=step(i);s=steadyCamera(s,g,g.ball,1/60);out.push({look:{...s.look},eye:{...s.eye}});}return [s,out];};
const G=(team,x,z,vz)=>({team,handler:team?5:0,players:Object.assign([],{[team?5:0]:{x,z,vz}}),ball:{x,y:1,z},match:{}});
test('pitch is inside the 22-28 deg broadcast band and distance never changes',()=>{
 assert.ok(PITCH_DEG>=22&&PITCH_DEG<=28,'pitch '+PITCH_DEG);
 const [,o]=run(600,null,i=>G(0,Math.sin(i/40)*4,7-i*.02,-1.2));
 for(const f of o){const d=Math.hypot(f.eye.x-f.look.x,f.eye.y-f.look.y,f.eye.z-f.look.z);assert.ok(Math.abs(d-STEADY.dist)<1e-9);
  const p=Math.atan2(f.eye.y-f.look.y,Math.hypot(f.eye.x-f.look.x,f.eye.z-f.look.z))*180/Math.PI;assert.ok(Math.abs(p-PITCH_DEG)<1e-6);}
});
test('possession change: no snap, smooth pan (bounded speed and acceleration)',()=>{
 let [s]=run(240,null,()=>G(0,0,1.5,0));const z0=s.look.z;
 const [,o]=run(240,s,()=>G(1,0,1.5,0)); // turnover at the same spot: frame eases toward the other rim
 let prev=z0,pv=0,maxV=0,maxA=0;
 for(const f of o){const v=(f.look.z-prev)*60;maxV=Math.max(maxV,Math.abs(v));maxA=Math.max(maxA,Math.abs(v-pv)*60);prev=f.look.z;pv=v;}
 assert.ok(maxV<=STEADY.maxPan+1e-6,'pan speed '+maxV);
 assert.ok(maxA<12,'pan accel '+maxA);
 assert.ok(o.at(-1).look.z>z0+1,'the frame leans toward the new attacking rim');
});
test('fast break: pan follows with a gentle lead, never faster than the cap',()=>{
 let [s]=run(120,null,()=>G(1,0,0,0));
 const [,o]=run(150,s,i=>G(1,0,i*7/60,7));
 for(let i=1;i<o.length;i++){assert.ok(Math.abs(o[i].look.z-o[i-1].look.z)*60<=STEADY.maxPan+1e-6);
  const lag=i*7/60-o[i].look.z;assert.ok(lag<6,'ball stays well inside the frame (lag '+lag.toFixed(2)+' m at '+i+')');}
 const [,o2]=run(240,null,i=>G(1,0,2+i*1.5/60,1.5)); // slow push: the aim settles ahead of the handler
 assert.ok(o2.at(-1).look.z>2+239*1.5/60-STEADY.deadZ,'lead in the direction of play');
});
test('half-court set: small dribble moves inside the dead zone keep the lens still',()=>{
 let [s]=run(300,null,()=>G(0,1,-1,0));const z0=s.look.z;
 const [,o]=run(300,s,i=>G(0,1+Math.sin(i/20)*.4,-1+Math.sin(i/30)*.5,0));
 assert.ok(Math.max(...o.map(f=>Math.abs(f.look.z-z0)))<.05);
});
