import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createFigure,FIGURE_DIMENSIONS as D} from '../dist/rebuild/figure.mjs';
import {createGuard,tickGuard,demoInput} from '../dist/rebuild/core.mjs';
import {solvePose} from '../dist/rebuild/pose.mjs';

test('fresh one-draw guard silhouette has continuous joint weights and correctly proportioned bones',()=>{
 const {root,mesh,joints}=createFigure();
 assert.equal(root.children.filter(o=>o.isSkinnedMesh).length,1);
 const g=mesh.geometry,P=g.attributes.position,W=g.attributes.skinWeight,J=g.attributes.skinIndex;
 assert.ok(P.count<5000&&g.index.count/3<8500);
 for(let i=0;i<P.count;i++){
  assert.ok(Math.abs(W.getX(i)+W.getY(i)+W.getZ(i)+W.getW(i)-1)<1e-5);
  assert.ok(J.getX(i)<mesh.skeleton.bones.length&&J.getY(i)<mesh.skeleton.bones.length);
 }
 const pos=n=>joints[n].getWorldPosition(new T.Vector3());
 for(const side of ['left','right']){
  for(const [a,b,len] of [['UpperArm','Forearm',D.humerus],['Forearm','Hand',D.forearm],['Thigh','Shin',D.thigh],['Shin','Foot',D.shin]])assert.ok(Math.abs(pos(side+a).distanceTo(pos(side+b))-len)<1e-9);
 }
 assert.ok(D.forearm<D.humerus);
 assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
 g.computeBoundingBox();assert.ok(g.boundingBox.min.y>=0&&g.boundingBox.max.y>1.88&&g.boundingBox.max.y<1.95);
});

test('figure skin follows actual solver wrist and ankle landmarks of both mirrored scripted possessions',()=>{
 const names=[['UpperArm','shoulders'],['Forearm','elbows'],['Hand','wrists'],['Thigh','hips'],['Shin','knees'],['Foot','ankles']];
 for(const side of [-1,1]){
  const g=createGuard({side}),f=createFigure();let past=null;const phases=new Set();
  for(let i=0;i<700&&!g.done;i++){
   tickGuard(g,demoInput(g));const p=solvePose(g,past);past=p;phases.add(g.phase);f.apply(p);
   for(const [j,n] of ['left','right'].entries())for(const [b,k] of names){
    const pos=f.joints[n+b].getWorldPosition(new T.Vector3()),target=p[k][j];
    assert.ok(pos.distanceTo(new T.Vector3(target.x,target.y,target.z))<1e-8,`${j}/${b} generated ${g.phase}`);
   }
   if(i%13===0){
    const v=new T.Vector3(),P=f.mesh.geometry.attributes.position;
    for(let j=0;j<P.count;j+=69)assert.ok(f.mesh.getVertexPosition(j,v).toArray().every(Number.isFinite));
   }
  }
  assert.ok(phases.has('crossover')&&phases.has('release')&&phases.has('land'));
 }
});
