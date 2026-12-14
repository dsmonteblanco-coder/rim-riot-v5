import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createAthlete,poseAthlete} from '../dist/athlete.mjs';
import {ballAt,newGame,startMatch,shootingDown,shootingUp,STEP,tick} from '../dist/rules.mjs';
import {kitFit} from '../dist/kit-fit.mjs';
import {runHeelRecovery} from '../dist/court-movement.mjs';
const grad={addColorStop(){}};
const ctx={createLinearGradient:()=>grad,createRadialGradient:()=>grad,fillRect(){},fillText(){}};
function athlete(number){
 const old=globalThis.document;
 try {globalThis.document={createElement:()=>({getContext:()=>ctx})};return createAthlete(new T.Scene(),false,number);}
 finally {globalThis.document=old;}
}
test('Mercer anatomy fit stays unique while the roster shares welded shorts',()=>{
 const a=athlete('03'),g=startMatch(newGame());
 const f=kitFit(a.profile);assert.equal(a.head.scale.x,f.head);
 poseAthlete(a,g.players[0],g,0,STEP,ballAt);
 const rise=a.pelvisMesh.position.y-a.hip;
 assert.ok(rise>.032&&rise<.055);
 assert.ok(a.legs.every(l=>!!l.cuff&&l.boot!==l.cuff&&l.update.mesh.geometry.drawRange.start===288));
 for(const number of ['34','22','09','12']){
  const original=athlete(number);
  assert.equal(original.fit,null);assert.ok(original.connected&&original.updateKit);
  assert.equal(original.head.scale.x,1);
 }
});
test('jersey stays at the pelvis as the chest leans, and the normals meet at the UV seam',()=>{
 const a=athlete('03'),g=startMatch(newGame()),p=g.players[0];
 poseAthlete(a,p,g,0,STEP,ballAt);
 const jersey=a.root.children.find(o=>o.isMesh&&o.material?.map&&o.geometry.attributes.position.count===700);
 assert.ok(jersey,'articulated jersey');
 const pos=jersey.geometry.attributes.position,normal=jersey.geometry.attributes.normal,index=12;
 const hem=new T.Vector3().fromBufferAttribute(pos,index);
 const top=new T.Vector3().fromBufferAttribute(pos,pos.count-13);
 a.chest.rotation.x+=.31;a.chest.position.z+=.12;
 a.updateKit();
 assert.ok(hem.distanceTo(new T.Vector3().fromBufferAttribute(pos,index))<.008);
 assert.ok(top.distanceTo(new T.Vector3().fromBufferAttribute(pos,pos.count-13))>.12);
 for(let i=0;i<normal.count;i+=25){
  const n=new T.Vector3().fromBufferAttribute(normal,i),seam=new T.Vector3().fromBufferAttribute(normal,i+24);
  assert.ok(n.distanceTo(seam)<1e-6&&Math.abs(n.length()-1)<1e-5);
 }
 for(let i=0;i<90;i++) {
  tick(g,STEP,{x:.3,z:-1,boost:true});poseAthlete(a,p,g,0,STEP,ballAt);
  assert.ok(pos.array.every(Number.isFinite));assert.ok(normal.array.every(Number.isFinite));
 }
});
test('sprint recovery is strongest behind the body, reduced while dribbling, and zero at touchdown',()=>{
 const normal=runHeelRecovery(.24,5.4,false),ball=runHeelRecovery(.24,4.62,true);
 assert.ok(normal.rise>.10&&normal.reach<-.072&&normal.ankle>.20);
 assert.ok(ball.rise>.052&&ball.rise<normal.rise);
 assert.deepEqual(runHeelRecovery(1,5.4,false),{rise:0,reach:0,ankle:0});
 assert.ok(runHeelRecovery(.24,2.5,false).rise===0);
});

test('Mercer shoulder shells track the solved clavicle and upper arm rather than floating on overhead reaches',()=>{
 const a=athlete('03'),g=startMatch(newGame()),p=g.players[0];
 Object.assign(g,{mode:'live',handler:0,user:0});g.match.tip=null;
 Object.assign(p,{x:0,z:-2.5,face:Math.PI,vx:0,vz:0});
 shootingDown(g,'jumper');
 for(let i=0;i<133;i++){
  if(g.charge?.t>=g.charge?.look.target)shootingUp(g);
  tick(g,STEP);poseAthlete(a,p,g,0,STEP,ballAt);
  for(const [j,arm] of a.arms.entries()){
   const bridge=arm.bridge.mesh;
   assert.equal(arm.delt.visible,false);
   assert.ok(bridge.geometry.attributes.position.array.every(Number.isFinite));
   const side=j?1:-1;
   const clav=new T.Vector3(side*.124,.458,.010).applyQuaternion(a.chest.quaternion).add(a.chest.position);
   const pos=bridge.geometry.attributes.position;
   const center=new T.Vector3().fromBufferAttribute(pos,0).add(new T.Vector3().fromBufferAttribute(pos,8)).multiplyScalar(.5);
   assert.ok(center.distanceTo(clav)<1e-6);
   assert.equal(arm.hand.scale.y,1);
  }
 }
 assert.ok(g.events.includes('shot'));
});
