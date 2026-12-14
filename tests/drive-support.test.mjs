import test from 'node:test';
import assert from 'node:assert/strict';
import {athleticSteer,athleticFeet} from '../dist/athletic-motion.mjs';
import {makeFeet} from '../dist/footwork.mjs';

function run(hz,speed,cutAt,direction){
 const state=makeFeet(0,0,0),p={x:0,z:0,vx:0,vz:0,jump:0,face:0,gait:'idle'};
 let toe=0,peak=0,span=0,free=0;
 for(let j=0;j<2.5*hz;j++){
  for(let k=0;k<120/hz;k++){
   const t=j/hz+k/120;
   const x=t<cutAt?0:speed*Math.sin(direction);
   const z=t<cutAt?speed:direction===0?0:speed*Math.cos(direction);
   athleticSteer(p,x,z,1/120,null,false);
   p.x+=p.vx/120;p.z+=p.vz/120;
  }
  const before=state.feet.map(f=>({...f}));
  athleticFeet(state,p,1/hz);
  if(j/hz<cutAt){
   if(state.feet.some(f=>f.mode==='toe'))toe++;
   if(state.feet.every(f=>f.y>.005))free++;
  }
  peak=Math.max(peak,state.pop);
  for(const [i,f] of state.feet.entries())if(f.mode==='plant'){
   const c=Math.cos(p.face),s=Math.sin(p.face),x=f.x-p.x,z=f.z-p.z;
   span=Math.max(span,Math.hypot(x*c-z*s-(i?.13:-.13),x*s+z*c));
   if(before[i].mode==='plant'){
    assert.equal(f.x,before[i].x);
    assert.equal(f.z,before[i].z);
   }
  }
 }
 return {toe,peak,span,free,state};
}
test('both ball-handler speeds have push-off, heel recovery, then a planted stop',()=>{
 for(const hz of [30,60,120])for(const speed of [3.77,4.62]){
  const {toe,peak,state,free}=run(hz,speed,1.65,0);
  assert.ok(toe>=3&&free>=2,hz+' Hz at '+speed+' m/s '+JSON.stringify({toe,free}));
  assert.ok(peak>.002&&peak<=.01201);
  assert.ok(state.feet.every(f=>f.mode==='plant'&&f.y===0));
  assert.equal(state.pop,0);
 }
});
test('a hard cut or full reversal releases the old support before extending the leg beyond reach',()=>{
 for(const hz of [30,60,120])for(const direction of [Math.PI/2,Math.PI*.75,Math.PI]){
  for(let k=0;k<8;k++){
   const {span}=run(hz,4.62,1+k/30,direction);
   assert.ok(span<.78,hz+' Hz at '+direction+' radians: '+span);
  }
 }
});
