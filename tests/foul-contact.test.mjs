import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyContactFoul as call} from '../dist/foul-contact.mjs';
import {solvePlayerContacts} from '../dist/player-contact.mjs';

const player=(x,z,face,extra)=>({x,z,face,vx:0,vz:0,jump:0,guard:0,steal:0,...extra});
const gather={kind:'layup',age:.34,released:false};
const make=(defender={},shooter={},shot=gather)=>({
 defender:player(0,.5,Math.PI,defender),shooter:player(0,0,0,shooter),shot,rangeToRim:1.32
});

test('a drive into established position, a vertical block and a retreat are legal',()=>{
 const set=make({guard:.2},{vz:4});
 assert.equal(call({...set,contact:1}),null);
 assert.equal(call(make({jump:.18,guard:.21},{jump:.19,vz:1})),null);
 assert.equal(call({...make({vz:.6},{vz:2}),contact:1}),null);
 assert.equal(call(make({x:.54,z:0,face:-Math.PI/2,vz:4})),null);
});
test('an angled bump survives the actual solver and mirrors at the other basket',()=>{
 for(const sign of [-1,1]){
  const ctx=make({x:sign*.53,z:0,face:-sign*Math.PI/2,vx:-sign*3,jersey:6},{jersey:0,face:sign>0?0:Math.PI});
  solvePlayerContacts([ctx.shooter,ctx.defender],1/120,13.98,0);
  ctx.contact=ctx.shooter.contact.load;
  assert.ok(ctx.contact>.15);
  const saved=structuredClone(ctx);
  assert.equal(call(ctx),'shooting');
  assert.equal(call(ctx),'shooting');
  assert.deepEqual(ctx,saved);
 }
});
test('only a nearby late lunge fouls the jumper, not a distant contest or a stale load',()=>{
 for(const kind of ['jumper','pull-up','layup','dunk']){
  const late=make({guard:.18,vz:-1.65},{jump:.13},{kind,age:.45,released:false});
  assert.equal(call(late),'shooting');
  assert.equal(call({...late,shot:{kind,age:.07,released:true}}),'shooting');
  assert.equal(call({...late,shot:{kind,age:.18,released:true}}),null);
  assert.equal(call({...late,shot:{kind,age:.02,released:false}}),null);
  assert.equal(call({...late,defender:{...late.defender,z:.92},contact:1}),null);
  assert.equal(call({...late,shooter:{...late.shooter,jump:.95},contact:1}),null);
 }
});
test('a swipe through the side penalizes the reach, not a clean poke, cooldown or loose ball action',()=>{
 const swipe=make({x:.72,z:0,face:-Math.PI/2,steal:.45},{},null);
 assert.equal(call(swipe),'reach');
 assert.equal(call({...swipe,shot:gather}),'shooting');
 assert.equal(call({...swipe,shot:{...gather,age:.045}}),'reach');
 assert.equal(call({...swipe,shot:{...gather,released:true,age:.06}}),null);
 assert.equal(call({...swipe,shot:{kind:'pass',age:.11}}),null);
 assert.equal(call(make({steal:.45,z:.68},{},null)),null);
 for(const patch of [{steal:.21},{x:.93},{face:Math.PI/2},{vx:1.1}]){
  assert.equal(call({...swipe,defender:{...swipe.defender,...patch}}),null);
 }
});
