// Offline, read-only preflight. Run from the project with Node 22+:
// node tools/inspect-guard-assets.mjs [--json] [path/to/candidate.glb]
// Candidate replaces only the base model in memory; motion packs are the shipped ones.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {GLTFLoader} from '../dist/vendor/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
import {applyMx2,applyBb,nativeMocap} from '../dist/hooper-retarget.mjs';
import {RK_YAW,faceForward} from '../dist/rk-facing.mjs';

const assets=new URL('../dist/assets/v2/',import.meta.url);
const ext='EXT_meshopt_compression';
const must=(ok,msg)=>{if(!ok)throw new Error(msg);};
const baseNames='idle walk run sprint slide_l slide_r jump land dribble dribble_l cheer'.split(' ');
const core=['Hips','Spine','Spine1','Spine2','Neck','Head',...['Left','Right'].flatMap(side=>
 ['Shoulder','Arm','ForeArm','Hand','HandMiddle1','UpLeg','Leg','Foot','ToeBase'].map(part=>side+part))
].map(name=>'mixamorig'+name);

// Restrict this probe to embedded GLB data. The loader cannot fetch dependencies.
export function inspectContainer(buf){
 must(buf.length>=28&&buf.toString('ascii',0,4)==='glTF'&&buf.readUInt32LE(4)===2,'Expected a GLB v2 file');
 must(buf.readUInt32LE(8)===buf.length,'GLB length mismatch');
 const end=20+buf.readUInt32LE(12);
 must(end%4===0&&end+8<=buf.length&&buf.toString('ascii',16,20)==='JSON','Invalid JSON chunk');
 must(buf.readUInt32LE(end+4)===0x004e4942&&end+8+buf.readUInt32LE(end)===buf.length,'Invalid BIN chunk');
 const j=JSON.parse(buf.toString('utf8',20,end));
 must(![...j.buffers,...(j.images??[])].some(x=>x.uri!=null),'External buffers or images not permitted');
 const size=j.buffers[0].byteLength;
 must(size<=buf.length-end-8&&size>=buf.length-end-11,'Invalid embedded buffer length');
 let compressedViews=0;
 for(const [i,v] of j.bufferViews.entries()){
  const m=v.extensions?.[ext];
  if(m){
   compressedViews++;
   must(m.buffer===0&&m.count*m.byteStride===v.byteLength&&
    ['ATTRIBUTES','TRIANGLES','INDICES'].includes(m.mode),'Invalid meshopt layout: view '+i);
  }
  const data=m??v;
  must(data.buffer===0&&(data.byteOffset??0)>=0&&data.byteLength>0&&
   (data.byteOffset??0)+data.byteLength<=size,'Invalid data range: view '+i);
 }
 const required=j.extensionsRequired??[];
 must(!required.includes(ext)||compressedViews>0,'Meshopt required but no compressed views');
 must(!compressedViews||j.extensionsUsed?.includes(ext),'Undeclared meshopt compression');
 return {bytes:buf.length,required,compressedViews,views:j.bufferViews.length,images:j.images?.length??0};
}

async function load(path){
 const buf=await readFile(path),container=inspectContainer(buf);
 // Use the same WASM decoder as the game, but never load images or require a DOM.
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 loader.register(()=>({name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(null)}));
 const gltf=await loader.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'');
 return {gltf,container};
}

export function inspectRig(scene){
 const joints=new Set(),parts=[];
 let index;
 scene.traverse(o=>{
  if(!o.isSkinnedMesh)return;
  const {bones,boneInverses}=o.skeleton;
  index??=new Set(bones);
  must(bones.length===index.size&&bones.every(b=>index.has(b))&&boneInverses.length===bones.length,
   o.name+': skin does not bind to the shared skeleton');
  for(const b of bones)joints.add(b.name);
  must(joints.size===bones.length,o.name+': ambiguous joint names');
  const {position,skinIndex,skinWeight,color}=o.geometry.attributes;
  must(position?.count>0&&[skinIndex,skinWeight].every(a=>a?.itemSize===4&&a.count===position.count),o.name+': skin attributes missing');
  if(['RR_Jersey','RR_Shorts'].includes(o.name))must(color?.count===position.count,o.name+': kit vertex colors missing');
  for(let i=0;i<position.count;i++){
   let weight=0;
   for(let k=0;k<4;k++){
    const id=skinIndex.getComponent(i,k),w=skinWeight.getComponent(i,k);
    if(!Number.isInteger(id)||id<0||id>=bones.length||!(w>=0))throw new Error(o.name+': invalid skin influence at vertex '+i);
    weight+=w;
   }
   if(Math.abs(weight-1)>.02)throw new Error(o.name+': invalid weight sum at vertex '+i);
  }
  parts.push({name:o.name,vertices:position.count,triangles:(o.geometry.index?.count??position.count)/3});
 });
 for(const key of ['RR_Body','RR_Jersey','RR_Shorts','RR_Shoes_L','RR_Shoes_R'])
  must(parts.some(p=>p.name===key),'Missing skinned mesh: '+key);
 for(const key of core)must(joints.has(key),'Missing guard joint: '+key);
 return {joints:[...joints],parts};
}

export function inspectClip(clip,bones,{upper=false}={}){
 const names=new Set();
 must(Number.isFinite(clip.duration)&&clip.duration>0,clip.name+': invalid duration');
 for(const t of clip.tracks){
  // Match hooper-rig's post-retarget filter; do not animate bone scale or limb length.
  if(!t.name.endsWith('.quaternion')&&t.name!=='mixamorigHips.position')continue;
  const key=clip.name+' / '+t.name;
  must(bones.has(t.name.split('.')[0]),key+': unbound track');
  must(!names.has(t.name),key+': duplicate track');
  names.add(t.name);
  const stride=t.name.endsWith('.position')?3:4;
  must(t.times.length&&t.values.length===stride*t.times.length&&t.values.every(Number.isFinite),key+': invalid keyframes');
  for(let i=0;i<t.times.length;i++){
   must(Number.isFinite(t.times[i])&&(!i||t.times[i]>t.times[i-1]),key+': invalid time sequence');
   if(stride===4){
    const j=4*i,v=t.values;
    must(Math.abs(Math.hypot(v[j],v[j+1],v[j+2],v[j+3])-1)<.025,key+': invalid quaternion');
   }
  }
 }
 for(const joint of (upper?['Spine','LeftHand','RightHand']:['Hips','Spine','LeftFoot','RightFoot','LeftHand','RightHand']))
  must(names.has('mixamorig'+joint+'.quaternion'),clip.name+': missing rotation for '+joint);
 const hips=names.has('mixamorigHips.position');
 must(upper||hips,clip.name+': missing hip translation');
 return {name:clip.name,seconds:+clip.duration.toFixed(4),rotations:names.size-Number(hips),hips};
}

export async function inspectGuard(path=new URL('hooper.glb',assets)){
 const {gltf,container}=await load(path);
 const rig=inspectRig(gltf.scene),bones=new Set(rig.joints);
 const embedded=gltf.animations.map(c=>inspectClip(c,bones));
 const clips=Object.fromEntries(gltf.animations.map(c=>[c.name,c]));
 for(const name of baseNames)must(Object.hasOwn(clips,name),'Missing base clip: '+name);
 const pack=async n=>(await load(new URL(n+'.glb',assets))).gltf;
 applyMx2(gltf.scene,await pack('hooper_mx2'),clips);
 applyBb(gltf.scene,await pack('hooper_bb'),clips);
 const meta=JSON.parse(await readFile(new URL('mocap/manifest.json',assets),'utf8'));
 const mix=['mx_jog','mx_run','mx_sprint','mx_strafe_l','mx_strafe_r'];
 for(const n of [...mix,...Object.keys(RK_YAW)]){
  const rk=n.startsWith('rk_');
  const src=await pack('mocap/'+(rk?'rk/':'')+n);
  nativeMocap(gltf.scene,src,clips,{meta},n);
  must(clips[n],'Missing native clip: '+n);
  if(rk)faceForward(gltf.scene,clips[n],RK_YAW[n]);
 }
 for(const n of ['bb_jump','bb_lay','bb_dunk','bb_xo'])must(clips[n]&&clips[n+'_l'],'Missing mirrored pair: '+n);
 const runtime=Object.entries(clips).map(([key,c])=>({...inspectClip(c,bones,{upper:/_upper$|^bb_xo/.test(key)}),key}));
 const edit=container.required.includes(ext)?
  'Blender 4.3.2 here cannot import required EXT_meshopt_compression. Use the source .blend or a separate uncompressed, dequantized GLB with PNG/JPEG textures. Preserve bind pose, joint names, skin weights, kit vertex colors and clips. Preflight the new export before replacing any runtime file.':
  'No required EXT_meshopt_compression. Verify import and round-trip in Blender on a separate copy.';
 return {container,rig,embedded,runtime,edit,scope:'Default rig and motion packs only. No texture decoding, optional UAL pack, rendering or device test.'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),json=args.includes('--json'),paths=args.filter(x=>x!=='--json');
 const usage='Usage: node tools/inspect-guard-assets.mjs [--json] [candidate.glb]';
 try{
  if(args.includes('--help'))console.log(usage);
  else{
   must(paths.length<=1&&!paths.some(x=>x.startsWith('-')),usage);
   const r=await inspectGuard(paths[0]);
   if(json)console.log(JSON.stringify(r,null,2));
   else{
    console.log('PASS: '+r.rig.parts.length+' skinned meshes, '+r.rig.joints.length+' shared joints, '+r.embedded.length+' embedded clips, '+r.runtime.length+' runtime clip keys');
    console.log('Meshopt: '+r.container.compressedViews+'/'+r.container.views+' views. Required: '+(r.container.required.join(', ')||'none'));
    console.log('Embedded: '+r.embedded.map(c=>c.name+' ('+c.rotations+' rotations, '+c.seconds+'s)').join(', '));
    console.log('Edit master: '+r.edit+'\n'+r.scope);
   }
  }
 }catch(e){
  console.error(json?JSON.stringify({error:e.message}):'FAIL: '+e.message);process.exitCode=1;
 }
}
