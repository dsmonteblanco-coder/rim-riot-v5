import {test} from 'node:test';
import assert from 'node:assert/strict';
import {athleticSteer,athleticFeet} from '../dist/athletic-motion.mjs';
import {makeFeet} from '../dist/footwork.mjs';
function measure(deg,dir,previousCut){
 const a=deg*Math.PI/180,dt=1/120;
 const p={x:0,z:0,face:0,vx:0,vz:0,gait:'idle',jump:0,previousCut};
 const f=makeFeet(0,0,0);let min=4,near=0,wide=0,plantErr=0; 
 for(let j=0;j<270;j++){
  const change=j>=120;
  const last=f.feet.map(o=>({...o}));
  athleticSteer(p,change?dir*Math.sin(a)*4.62:0,change?Math.cos(a)*4.62:4.62,dt,null);
  p.x+=p.vx*dt;p.z+=p.vz*dt;
  athleticFeet(f,p,dt);
  if(j>=120&&j<200){
   const [l,r]=f.feet,d=Math.hypot(l.x-r.x,l.z-r.z);
   min=Math.min(d,min);
   if(d<.18)near++;
   wide=Math.max(wide,Math.hypot(l.x-p.x,l.z-p.z),Math.hypot(r.x-p.x,r.z-p.z));
   for(const [i,o] of f.feet.entries())if(o.mode==='plant'&&last[i].mode==='plant')plantErr=Math.max(plantErr,Math.hypot(o.x-last[i].x,o.z-last[i].z));
  }
 }
 return {min,near,wide,plantErr,x:p.x,z:p.z};
}

test('running cuts separate shoes without sliding support or changing movement inputs',()=>{
 for(const deg of [50,80,105,135,165])for(const dir of [-1,1]){
  const old=measure(deg,dir,true),now=measure(deg,dir,false);
  assert.equal(now.plantErr,0);
  assert.equal(now.x,old.x);assert.equal(now.z,old.z);
  assert.ok(now.min>.16&&now.wide<.84,JSON.stringify({deg,dir,old,now}));
  if(deg===165&&dir===-1&&old.min<.03)assert.ok(now.near<old.near); // round 20a: the 165 deg reversal no longer spins, so the old crossed-feet case may not occur
 }
});
