import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../dist/vendor/three.module.min.js';
import {GLTFLoader} from '../dist/vendor/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
import {clone} from '../dist/vendor/addons/utils/SkeletonUtils.js';
import {applyPilotShell,selectMercerFit,rebuildVertex,stabilizeMercerTrims} from '../dist/player-pilot.mjs';
import {prepJersey,prepShorts} from '../dist/kit-look.mjs';
const load=async()=>{
 const content=await readFile(new URL('../dist/assets/v2/hooper.glb',import.meta.url));
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 loader.register(()=>({name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(null)}));
 return await loader.parseAsync(content.buffer.slice(content.byteOffset,content.byteOffset+content.byteLength),'');
};
const named=(m,n)=>m.getObjectByName(n);
const PA=['RR_Body','RR_Jersey','RR_Shorts'];
function points(m,n){
 const o=named(m,n),p=new T.Vector3(),result=[];
 for(let i=0;i<o.geometry.attributes.position.count;i++)result.push(o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld).clone());
 return result;
}
function span(a,filter,key){
 const p=a.filter(filter).map(v=>v[key]);return Math.max(...p)-Math.min(...p);
}
test('Mercer rebuild query is explicit, joint ends and facial points do not get reshaped',()=>{
 assert.equal(selectMercerFit('?rebuild=1'),'rebuild');assert.equal(selectMercerFit('?player=pilot'),'pilot');
 assert.equal(selectMercerFit('?rebuild=0'),null);
 for(const x of [-1.62,-1.49,-.11,.11,1.49,1.62]){
  const y=Math.abs(x)<.2?1.12:.91,p=[x,y,.08];
  assert.deepEqual(rebuildVertex('RR_Body',...p),p);
 }
 for(const y of [-1.85,-1.95])assert.deepEqual(rebuildVertex('RR_Body',.21,y,.07),[.21,y,.07]);
});
test('actual rig rebuild adds chest, biceps, thigh and calf mass, not translations, scale, weights, or bone edits',async()=>{
 const {scene:src}=await load(), a=clone(src), b=clone(src);
 assert.deepEqual(applyPilotShell(a,{search:'?rebuild=1',mercer:false}),[]);
 assert.deepEqual(applyPilotShell(a,{search:'?rebuild=0'}),[]);
 assert.deepEqual(applyPilotShell(b,{search:'?rebuild=1'}).sort(),PA.slice().sort());
 for(const name of PA){
  const o=named(b,name), old=named(a,name);
  for(const k of ['skinIndex','skinWeight','uv'])assert.deepEqual(o.geometry.attributes[k],old.geometry.attributes[k]);
  assert.deepEqual(o.skeleton.boneInverses,old.skeleton.boneInverses);
  assert.deepEqual(o.skeleton.bones.map(v=>[v.position.toArray(),v.quaternion.toArray(),v.scale.toArray()]),
    old.skeleton.bones.map(v=>[v.position.toArray(),v.quaternion.toArray(),v.scale.toArray()]));
  assert.equal(o.geometry.index.count,old.geometry.index.count);
  assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  assert.ok(o.geometry.attributes.normal.array.every(Number.isFinite));
 }
 for(const name of ['RR_Hair_short','RR_Eyes','RR_Shoes_L','RR_Shoes_R'])assert.equal(named(b,name).geometry,named(a,name).geometry);
 a.updateMatrixWorld(true);b.updateMatrixWorld(true);
 const hip=a.getObjectByName('mixamorigHips').getWorldPosition(new T.Vector3()).y;
 const top=a.getObjectByName('mixamorigHead').getWorldPosition(new T.Vector3()).y;
 const len=top-hip, yn=p=>(p.y-hip)/len;
 const regions={
  chest:[p=>yn(p)>.43&&yn(p)<.65&&Math.abs(p.x)<.28,'z',1.16],
  biceps:[p=>p.x>.325&&p.x<.385&&yn(p)>.58&&yn(p)<1.13,'y',1.18],
  thigh:[p=>yn(p)>-.72&&yn(p)<-.45&&p.x>0,'z',1.16],
  calf:[p=>yn(p)>-1.60&&yn(p)<-1.26&&p.x>0,'z',1.20],
 };
 const ref=points(a,'RR_Body'), sculpt=points(b,'RR_Body');
 const results={};
 for(const [label,[filter,key,target]] of Object.entries(regions)){
  const old=span(ref,filter,key),newer=span(sculpt,filter,key);
  results[label]={old:+old.toFixed(3),newer:+newer.toFixed(3),ratio:+(newer/old).toFixed(3)};assert.ok(newer>=old*target,`${label}: ${old} → ${newer}`);
 }
 console.log('athlete fit span ratios',JSON.stringify(results));
});
function castDepth(sample,ray,tmp) {
 const {p,index}=sample;
 let best=Infinity;
 for(let j=0;j<index.length;j+=3){
  const a=p[index[j]],b=p[index[j+1]],c=p[index[j+2]];
  if(ray.intersectTriangle(a,b,c,false,tmp))best=Math.min(best,ray.origin.distanceTo(tmp));
 }
 return best;
}
function chestProbe(m,torso) {
 const capture=n=>({p:points(m,n),index:named(m,n).geometry.index.array}), body=capture('RR_Body'),jersey=capture('RR_Jersey');
 body.index=torso;
 const get=n=>named(m,'mixamorig'+n).getWorldPosition(new T.Vector3());
 const hips=get('Hips'),up=get('Head').sub(hips).normalize(),sideAxis=get('LeftArm').sub(get('RightArm')).normalize();
 sideAxis.addScaledVector(up,-sideAxis.dot(up)).normalize();
 const forward=new T.Vector3().crossVectors(sideAxis,up).normalize();
 const ray=new T.Ray(),hit=new T.Vector3();
 let overlap=0,intersections=0,min=999;
 // Deliberately sample frontal and back chest panels, not exposed armholes or facial skin.
 for(const y of [.21,.28,.35])for(const x of [-.09,-.045,0,.045,.09])for(const side of [-1,1]){
  ray.origin.copy(hips).addScaledVector(up,y).addScaledVector(sideAxis,x).addScaledVector(forward,side*.85);ray.direction.copy(forward).multiplyScalar(-side);
  const skin=castDepth(body,ray,hit),cloth=castDepth(jersey,ray,hit);if(!Number.isFinite(skin)||!Number.isFinite(cloth))continue;
  overlap++;const clearance=skin-cloth;
  min=Math.min(min,clearance);
  if(clearance<-.002)intersections++;
 }
 return {overlap,intersections,min};
}
test('sampled jersey coverage is retained during captured dribble, plant and jump sport poses',async()=>{
 const {scene,animations}=await load();
 const a=clone(scene), b=clone(scene), poses=[];
 applyPilotShell(b,{search:'?rebuild=1'});
 a.updateMatrixWorld(true);
 const bodyRest=points(a,'RR_Body'), idx=named(a,'RR_Body').geometry.index.array, torso=[];
 const H=named(a,'mixamorigHips').getWorldPosition(new T.Vector3()).y;
 for(let j=0;j<idx.length;j+=3){
  const ids=[idx[j],idx[j+1],idx[j+2]];
  if(ids.every(i=>Math.abs(bodyRest[i].x)<.258&&bodyRest[i].y>H+.08&&bodyRest[i].y<H+.53))torso.push(...ids);
 }
 for(const [name,phase] of [['idle',0],['dribble',.35],['slide_l',.44],['jump',.52]]){
  const pose=animations.find(c=>c.name===name);assert.ok(pose);
  for(const m of [a,b]){
   const mix=new T.AnimationMixer(m);
   mix.clipAction(pose).play();mix.setTime(pose.duration*phase);
   m.updateMatrixWorld(true);poses.push(chestProbe(m,torso));mix.stopAllAction();
  }
 }
 const pairs=[];
 for(let i=0;i<poses.length;i+=2){
  const base=poses[i], candidate=poses[i+1];pairs.push([base,candidate]);
  assert.ok(candidate.overlap>=base.overlap-2);
  assert.equal(candidate.intersections,0);
  assert.ok(candidate.min>=base.min+.005);
 }
 console.log('pose-panel checks [original,rebuild]',JSON.stringify(pairs));
});
test('rebuild-only clean shoulder and waistband keep lettering and short side panel or hem UVs',async()=>{
 const {scene}=await load(), m=clone(scene), legacy=clone(scene);
 applyPilotShell(m,{search:'?rebuild=1'});
 const j=named(m,'RR_Jersey'),s=named(m,'RR_Shorts');
 prepJersey(j);prepShorts(s);
 const J=j.geometry.attributes.kitA,S=s.geometry.attributes.kitA,
   j0=Array.from(J.array),s0=Array.from(S.array);
 assert.deepEqual(stabilizeMercerTrims(m).sort(),['RR_Jersey','RR_Shorts']);
 assert.deepEqual(stabilizeMercerTrims(legacy),[]);
 assert.deepEqual(stabilizeMercerTrims(m),[]);
 let waist=0,hem=0;
 for(let i=0;i<J.count;i++){
  assert.equal(J.getX(i),9);
  assert.equal(J.getZ(i),j0[i*4+2]);assert.equal(J.getW(i),j0[i*4+3]);
 }
 for(let i=0;i<S.count;i++){
  const x=s0[i*4],w=s0[i*4+3];
  if(w<1.14){assert.equal(S.getX(i),9);if(x<1)waist++;}
  else {assert.equal(S.getX(i),x);if(x<1)hem++;}
  assert.equal(S.getY(i),s0[i*4+1]);assert.equal(S.getW(i),w);
 }
 assert.ok(waist>10&&hem>10);
 assert.ok(j.geometry.attributes.position.array.every(Number.isFinite));
});
test('balanced fit reduces jersey taper without changing skeleton or skin binding',async()=>{
 const {scene}=await load(),v55=clone(scene),fit=clone(scene);
 assert.deepEqual(applyPilotShell(clone(scene),{search:'?fit=balanced'}),[]);
 applyPilotShell(v55,{search:'?rebuild=1'});
 applyPilotShell(fit,{search:'?rebuild=1&fit=balanced'});
 for(const m of [v55,fit])m.updateMatrixWorld(true);
 const H=named(v55,'mixamorigHips').getWorldPosition(new T.Vector3()).y;
 const taper=m=>{const p=points(m,'RR_Jersey'),w=y=>span(p,v=>Math.abs(v.y-H-y)<.025&&Math.abs(v.x)<.29,'x');return w(.35)/w(.15);};
 assert.ok(taper(v55)>1.6);
 assert.ok(taper(fit)>1.25&&taper(fit)<1.4);
 for(const n of PA)for(const k of ['skinWeight','skinIndex'])assert.deepEqual(named(fit,n).geometry.attributes[k],named(v55,n).geometry.attributes[k]);
 assert.deepEqual(named(fit,'RR_Shorts').geometry.attributes.position.array,named(v55,'RR_Shorts').geometry.attributes.position.array);
});
