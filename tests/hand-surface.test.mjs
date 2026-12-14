import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from '../dist/vendor/three.module.min.js';
import {createAthlete,poseAthlete,setBenchmarkSkin} from '../dist/athlete.mjs';
import {ballAt,newGame,ROSTER,STEP,tick} from '../dist/rules.mjs';
import {buildVoltSkin} from '../dist/volt-skin.mjs';
import {handSurface} from '../dist/hand-surface.mjs';

// Only canvas painting and local asset delivery are stubbed. Geometry,
// character creation, arm IK, GPU skin weights and visibility are real.
const stubCanvas=()=>{
 const gradient={addColorStop(){}};
 const ctx={createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillRect(){},fillText(){}};
 return {getContext:()=>ctx};
};
function rig(scene,i){
 const old=globalThis.document;
 try{
  globalThis.document={createElement:stubCanvas};
  return createAthlete(scene,i>4,ROSTER[i].split('#')[1]);
 }finally{globalThis.document=old;}
}
async function skin(){
 const old=globalThis.fetch;
 try{
  globalThis.fetch=async url=>new Response(await fs.readFile(url));
  return await buildVoltSkin();
 }finally{globalThis.fetch=old;}
}
test('all 20 hands survive detail culling and both Mercer body modes',async()=>{
 const g=newGame(),scene=new T.Scene(),roster=ROSTER.map((_,i)=>rig(scene,i));
 const hero=roster[0];hero.skin=await skin();hero.root.add(hero.skin.mesh);
 assert.ok(hero.skin.proceduralLegs&&hero.skin.triangles>10000&&hero.skin.triangles<14000,hero.skin.triangles);
 const meshes=new Set();
 for(const visible of [false,true]){
  setBenchmarkSkin(hero,visible);
  let seen=0;
  for(const [i,a] of roster.entries()){
   poseAthlete(a,g.players[i],g,i,STEP,ballAt);
   a.root.traverseVisible(m=>{
    if(!m.geometry?.userData.digits)return;
    assert.ok(m.isMesh&&m.material.visible&&m.material.opacity>0);
    assert.equal(m.geometry.userData.digits.length,5);
    assert.ok(!m.userData.micro);seen++;meshes.add(m.geometry);
   });
  }
  assert.equal(seen,20);
 }
 assert.equal(meshes.size,2);
});
test('each hand has a palm, opposed thumb, four separate finger tips and animated curl',()=>{
 for(const side of [-1,1]){
  const hand=handSurface(side,new T.MeshStandardMaterial()),g=hand.geometry;
  const p=g.attributes.position,curled=g.morphAttributes.position[0];
  assert.ok(g.index.count/3<900);
  for(const b of [p,curled,g.attributes.normal,g.morphAttributes.normal[0]])assert.ok(b.array.every(Number.isFinite));
  const tips=g.userData.digits.map(d=>new T.Vector3().fromBufferAttribute(p,d.tip));
  const closed=g.userData.digits.map(d=>new T.Vector3().fromBufferAttribute(curled,d.tip));
  assert.ok(tips[1].y>.190&&tips[1].y<.225);
  assert.ok(tips[4].x*side<-.064);
  for(let i=0;i<4;i++){
   if(i>0)assert.ok(side*(tips[i].x-tips[i-1].x)>.020);
   assert.ok(closed[i].z-tips[i].z>.027);
  }
 }
});
test('Mercer’s skinned wrist and visible palm remain joined through a moving dribble',async()=>{
 const g=newGame(),a=rig(new T.Scene(),0),p=g.players[0];
 a.skin=await skin();a.root.add(a.skin.mesh);setBenchmarkSkin(a,true);
 let min=1,max=0;
 for(let k=0;k<120;k++){
  tick(g,STEP,{x:.27,z:-.70,boost:false});poseAthlete(a,p,g,0,STEP,ballAt);
  for(const [i,arm] of a.arms.entries()){
   const bone=a.skin.mesh.skeleton.bones[3+5*i];
   assert.ok(arm.hand.position.distanceTo(bone.position)<1e-5);
   assert.ok(Math.abs(arm.hand.quaternion.length()-1)<1e-5);
  }
  const c=a.arms[1].hand.morphTargetInfluences[0];min=Math.min(min,c);max=Math.max(max,c);
 }
 assert.ok(max-min>.15,max-min);
});
