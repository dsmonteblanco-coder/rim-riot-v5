import test from 'node:test';
import assert from 'node:assert/strict';
import {createMovingPullup as plan,sampleMovingPullup as at} from '../dist/moving-pullup.mjs';
const close=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e, a+' != '+b);
const state=plan({vx:3,vz:-5});
test('pickup overlaps both steps; release on ascent',()=>{
 const s=state,a=at(s,s.firstPlantAt),b=at(s,s.plantAt);
 assert.equal(a.firstPlant,1);assert.ok(a.secondPlant>0&&a.secondPlant<1);
 assert.ok(a.gather>0&&a.gather<b.gather&&b.gather<1);
 close(b.plant,1);assert.ok(b.load>.95);
 close(at(s,s.takeoffAt).gather,1);
 assert.ok(at(s,s.releaseAt).vy>0&&at(s,s.releaseAt).released);
 assert.ok(!at(s,s.releaseAt-1e-4).released&&at(s,s.endAt).done);
});
test('continuous trajectory and measured derivatives at boundaries',()=>{
 const s=state,h=1e-6;
 for(const t of [.091,s.firstPlantAt,s.plantAt,s.takeoffAt,.435,s.releaseAt,.65,.865,s.landAt,s.endAt]){
  const l=at(s,t-h),r=at(s,t+h),m=at(s,t);
  for(const k in m)if(typeof m[k]==='number')close(l[k],r[k],.001);
  for(const [p,v] of [['x','vx'],['z','vz'],['lift','vy']])close((r[p]-l[p])/(2*h),m[v],.0002);
 }
});
test('finite, bounded and monotone even for overspeed and stationary input',()=>{
 for(const vx of [0,2,5,8,800,NaN,Infinity]){
  const s=plan({vx,vz:-vx}),b=at(s,s.plantAt);
  let prev=0;
  for(let i=-1;i<145;i++){
   const m=at(s,i/120),d=Math.hypot(m.x,m.z);
   for(const v of Object.values(m))if(typeof v==='number')assert.ok(Number.isFinite(v));
   assert.ok(d>=prev-1e-9&&d<=.95&&m.lift>=0&&m.lift<=.331);
   assert.ok(d-Math.hypot(b.x,b.z)<=.2);prev=d;
  }
  assert.deepEqual(at(s,1.6),at(s,s.endAt));close(at(s,s.endAt).vx,0);
 }
});
test('reflection preserves direction; no in-air steering',()=>{
 const m=plan({vx:-3,vz:-5});
 for(let i=0;i<125;i++){
  const a=at(state,i/120),b=at(m,i/120);
  close(a.x,-b.x);close(a.z,b.z);close(a.vx,-b.vx);close(a.lift,b.lift);
  if(i>=48&&i<108)close(a.vx,at(state,.4).vx);
 }
});
