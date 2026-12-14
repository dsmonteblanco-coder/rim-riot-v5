import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,tick,shootingDown,releaseShootInput,passBest,STEP} from '../dist/rules.mjs';
import {makeFeet} from '../dist/footwork.mjs';
import {posePivotFeet,pivotPlan,pivotStep} from '../dist/pivot-foot.mjs';
import {hideMeterForTap} from '../dist/pump-fake.mjs';
const turn=(n,x,z)=>{for(let i=0;i<120;i++)n({x,z,boost:true});};
test('the fake has no live shot meter, and a sustained hold still reveals it',()=>{
 const c={t:.08,freeThrow:false},held={at:100,charge:c};
 assert.equal(hideMeterForTap({},c,held,100),true);
 assert.equal(hideMeterForTap({},c,held,264),true);
 assert.equal(hideMeterForTap({},c,held,266),false);
 assert.equal(hideMeterForTap({}, {...c,freeThrow:true},held,110),false);
 assert.equal(hideMeterForTap(null,c,held,110),false);
});
test('aiming while picked up moves the player only around the fixed pivot shoe',()=>{
 const p={x:0,z:3,face:0,hand:1},a=pivotPlan(p);
 const initial={...p},feet=makeFeet(p.x,p.z,p.face);
 turn(({x,z})=>{
  pivotStep(p,a,x,z,STEP);posePivotFeet(feet,a,p,STEP);
  const f=feet.feet[0];assert.equal(f.mode,'plant');assert.equal(f.y,0);
  assert.deepEqual([f.x,f.z],[a.x,a.z]);
 },1,0);
 assert.ok(p.face>1.3);assert.ok(Math.hypot(p.x-initial.x,p.z-initial.z)<.26);
 const prior={...p};turn(({x,z})=>pivotStep(p,a,x,z,STEP),0,0);
 assert.deepEqual([p.x,p.z,p.face],[prior.x,prior.z,prior.face]);
});
test('clip regression: quick fake, left stick turns Mercer, then Pass works without restarting the dribble',()=>{
 const g=startMatch(newGame('drop',false,()=>.97)),p=g.players[0];
 Object.assign(p,{x:0,z:1.78,face:Math.PI,vx:0,vz:0});
 for(let i=5;i<10;i++)Object.assign(g.players[i],{x:6,z:8+i*.2});
 shootingDown(g,'jumper');assert.ok(releaseShootInput(g,.083,g.charge));
 for(let i=0;i<30;i++)tick(g,STEP,{x:-1,z:0,boost:true});
 const a=p.pivotFake.anchor;
 assert.ok(a);assert.ok(Math.abs(Math.sin(p.face))>.64);
 const target=g.players[2];Object.assign(target,{x:p.x-3,z:p.z+.04});
 assert.ok(passBest(g,{x:-1,z:0}));
 assert.equal(g.pass.to,2);assert.equal(p.pivotFake,null);
});
