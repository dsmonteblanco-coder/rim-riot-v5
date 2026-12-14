import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courtMovement,courtWrist} from '../dist/court-movement.mjs';

const advance=(state,overrides={})=>courtMovement(state,
 {dt:1/120,vx:0,vz:4.62,face:0,step:.04,left:true,guard:0,on:false,footLead:.49,support:.29,...overrides});
test('Mercer transfers weight toward the support shoe while the opposite arm drives',()=>{
 for(const mirrored of [-1,1]){
  let m=null;
  for(let i=0;i<72;i++)m=advance(m,{support:mirrored*.29,footLead:mirrored*.49,left:mirrored>0});
  assert.ok(m.weight*mirrored>.035);
  assert.ok(m.weight*mirrored<.080);
  assert.ok(courtWrist(m,-mirrored,false).z>.15);
  assert.ok(courtWrist(m,mirrored,false).z<-.10);
 }
});
test('braking adds knee-load compression then releases it without a pop',()=>{
 for(const hz of [30,60,120]){
  let m=null,old=null,max=0;
  const dt=1/hz;
  for(let i=0;i<hz;i++){
   const age=i*dt,vz=4.62*Math.max(0,1-Math.max(0,age-.24)/.22);
   const input={dt,vz,step:.18,left:true,support:.25};
   m=advance(m,input);old=advance(old,{...input,support:null});
   assert.ok(m.hipY<=old.hipY+.00001);
   max=Math.max(max,m.compression);
  }
  assert.ok(max>.013&&max<.034);
  assert.ok(Math.abs(m.compression)<.001);
  assert.equal(old.weight,0);assert.equal(old.armLead,null);
 }
});
