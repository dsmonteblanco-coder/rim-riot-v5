import * as T from './vendor/three.module.min.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const Q=()=>new T.Quaternion();
const u=V(0,1,0);
const loc=n=>new URL('./assets/'+n,import.meta.url);
export function validateSkinBuffer(buffer,bones=11){
 const d=new DataView(buffer);
 if(d.byteLength<12||d.getUint32(0,false)!==0x564c5431)throw Error('Invalid Volt mesh signature');
 const count=d.getUint32(4,true),indexes=d.getUint32(8,true);
 if(count<1000||count>40000||indexes%3||d.byteLength!==12+count*32+indexes*2)throw Error('Invalid Volt mesh size');
 for(let i=0;i<count;i++){
  const o=12+i*32;
  if(!Number.isFinite(d.getFloat32(o,true))||!Number.isFinite(d.getFloat32(o+4,true))||!Number.isFinite(d.getFloat32(o+8,true)))throw Error('Invalid position');
  let w=0;
  for(let j=0;j<4;j++){w+=d.getUint8(o+26+j);if(d.getUint8(o+22+j)>=bones)throw Error('Invalid bone index');}
  if(w!==255)throw Error('Invalid skin weights');
 }
 for(let j=0;j<indexes;j++)if(d.getUint16(12+32*count+2*j,true)>=count)throw Error('Invalid triangle index');
 return {count,indexes,d};
}
export async function buildVoltSkin(){
 const rs=await Promise.all([fetch(loc('mercer-03-body.bin')),fetch(loc('mercer-03-rig.json'))]);
 if(rs.some(r=>!r.ok))throw Error('Could not load Volt mesh');
 const rig=await rs[1].json();
 const {count,indexes,d}=validateSkinBuffer(await rs[0].arrayBuffer(),rig.length);
 const p=new Float32Array(count*3),n=new Float32Array(count*3),c=new Float32Array(count*3),ix=new Uint16Array(count*4),w=new Float32Array(count*4),idx=new Uint16Array(indexes);
 const color=new T.Color();
 for(let i=0;i<count;i++){
  const o=12+i*32, j=i*3, s=i*4;
  color.setRGB(d.getUint8(o+18)/255,d.getUint8(o+19)/255,d.getUint8(o+20)/255,T.SRGBColorSpace);
  c.set([color.r,color.g,color.b],j);
  for(let k=0;k<3;k++){p[j+k]=d.getFloat32(o+k*4,true);n[j+k]=d.getInt16(o+12+k*2,true)/32767;}
  for(let k=0;k<4;k++){ix[s+k]=d.getUint8(o+22+k);w[s+k]=d.getUint8(o+26+k)/255;}
 }
 // Replace the fused sculpted hands, not the forearms. The exported
 // weights are sorted heaviest first; keep the wrist transition under
 // the overlapping cuff of the shared articulated hand.
 const end=12+count*32;
 const handBone=new Set(rig.map((r,i)=>/^hand[LR]$/.test(r.name)?i:-1));
 const handVertex=i=>handBone.has(ix[i*4])&&w[i*4]>.59;
 const lowLeg=i=>p[i*3+1]<.79&&Math.abs(p[i*3])<.34&&[4,5,9,10].includes(ix[i*4]);
 let used=0;
 for(let j=0;j<indexes;j+=3){
  const a=d.getUint16(end+j*2,true),b=d.getUint16(end+j*2+2,true),c=d.getUint16(end+j*2+4,true);
  if(handVertex(a)&&handVertex(b)&&handVertex(c)||lowLeg(a)&&lowLeg(b)&&lowLeg(c))continue;
  idx[used++]=a;idx[used++]=b;idx[used++]=c;
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('normal',new T.BufferAttribute(n,3));
 g.setAttribute('color',new T.BufferAttribute(c,3));
 g.setAttribute('skinIndex',new T.BufferAttribute(ix,4));
 g.setAttribute('skinWeight',new T.BufferAttribute(w,4));g.setIndex(new T.BufferAttribute(idx.subarray(0,used),1));
 const material=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.76,metalness:0,
  clearcoat:.105,clearcoatRoughness:.62});
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSkinBind;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvSkinBind=position;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSkinBind;')
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor + .045*sin(vSkinBind.y*103.+vSkinBind.x*63.)*sin(vSkinBind.z*73.-vSkinBind.y*81.),.61,.88);');
 };
 const mesh=new T.SkinnedMesh(g,material);
 mesh.frustumCulled=false;mesh.name='MercerNo03_Original_Body';
 const bones=rig.map(r=>{const b=new T.Bone();b.position.fromArray(r.a);b.name=r.name;mesh.add(b);return b;});
 mesh.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
 const refs=rig.map((r,i)=>V().fromArray(r.b).sub(bones[i].position).normalize());
 const dir=V(),delta=Q();
 function segment(i,a,b,orient){
  const bone=bones[i];bone.position.copy(a);dir.subVectors(b,a);
  if(dir.lengthSq()>.000001){
   dir.normalize();delta.setFromUnitVectors(refs[i],dir);
   if(orient){const preferred=u.clone().applyQuaternion(orient);delta.setFromUnitVectors(refs[i],preferred);}
   bone.quaternion.copy(delta);
  }
 }
 return {mesh,triangles:used/3,proceduralLegs:true,poseCore(a,q){
  bones[0].position.copy(a);bones[0].quaternion.copy(q);
 },poseLimb(k,{shoulder,elbow,wrist,handAxis,pelvis,knee,heel}){
  const j=1+5*k;
  segment(j,shoulder,elbow);segment(j+1,elbow,wrist);segment(j+2,wrist,wrist.clone().add(handAxis));
  // Uncovered legs use the tailored articulated court mesh.
 }};
}
