import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CAPTURE} from '../dist/motion-data.mjs';
import {motionState,sampleClip,retargetShot} from '../dist/basketball-motion.mjs';
const vec=()=>({set(x,y,z){this.xyz=[x,y,z];return this;}});
test('all embedded action clips vary with time and have finite joint positions',()=>{
 for(const key of ['dunk','jump','layup','dribble','slide','run']){
  const clip=CAPTURE[key];assert.ok(clip.frames.length>20);
  assert.ok(clip.frames.every(f=>f.length===45&&f.every(Number.isFinite)));
  assert.notDeepEqual(sampleClip({name:key,u:.16},8,vec()).xyz,sampleClip({name:key,u:.55},8,vec()).xyz);
 }
});
test('follow-through starts near the same captured pose as release',()=>{
 for(const kind of ['layup','dunk','jumper']){
  const at=motionState({kind,age:.64,released:false,releaseTime:.64},false,true,0,0,0);
  const after=motionState({kind,age:0,released:true,releaseTime:.64},false,true,0,0,0);
  assert.equal(at.name,after.name);assert.equal(at.u,after.u);
 }
});
test('head parts and shared textures ship with the runtime',()=>{
 const files=new URL('../dist/assets/',import.meta.url);
 const parts=JSON.parse(fs.readFileSync(new URL('roster-head.json',files)));
 assert.ok(parts.head.p.length/3>4000);
 for(const p of Object.values(parts)){
  assert.equal(p.p.length,p.n.length);assert.equal(p.uv.length,p.p.length/3*2);
  assert.ok(p.i.every(x=>x>=0&&x<p.p.length/3));
  if(p.texture)assert.ok(fs.existsSync(new URL(p.texture.replace('./assets/',''),files)));
 }
 for(const n of ['dark','mid','tan'])assert.ok(fs.existsSync(new URL('skin-'+n+'.webp',files)));
});

test('basketball takes mirror the high finishing wrist and opposite ankle without changing release phase',()=>{
 for(const [kind,land] of [['jumper',.25],['layup',.34],['dunk',.42]]){
  const sample=(age,released,hand)=>retargetShot(
   motionState({kind,age,released,releaseTime:.60},false,true,0,0,0),hand,land);
  const left=sample(0,true,-1),right=sample(0,true,1);
  assert.equal(right.u,sample(.60,false,1).u);
  const joint=(state,id)=>sampleClip(state,id,vec()).xyz;
  for(const [a,b] of [[5,8],[6,3],[11,14],[12,9]]){
   const p=joint(left,a),q=joint(right,b);
   assert.deepEqual(q,[-p[0],p[1],p[2]]);
  }
  assert.ok(joint(right,5)[1]>joint(right,8)[1]+.12);
  const touchdown=kind==='jumper'?.648:.752;
  assert.equal(sample(land,true,1).u,touchdown);
  assert.ok(sample(land-.03,true,1).u<touchdown);
  assert.ok(sample(land+.22,true,1).u>touchdown);
  assert.equal(sample(land+.45,true,1).w,0);
 }
});
