// Bake only destination-rig upper-body tracks: no raw skeleton, mesh,
// root travel or motion database data is bundled. See credits for source.
import {readFile,writeFile} from 'node:fs/promises';
import {GLTFLoader} from '../dist/vendor/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
import {applyMocap} from '../dist/hooper-retarget.mjs';
import {GUARD_TAKE,fitGuardCapture} from '../dist/guard-capture.mjs';
const args=process.argv.slice(2),full=args.includes('--full');
const [source,markers,out]=args.filter(a=>a!=='--full');
if(!source||!markers||!out)throw new Error('Usage: node tools/bake-guard-capture.mjs SOURCE.glb MARKERS.json OUTPUT.json');
const load=async path=>{
 const b=await readFile(path),loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 loader.register(()=>({name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(null)}));
 return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
};
const [rig,take,meta]=await Promise.all([load(new URL('../dist/assets/v2/hooper.glb',import.meta.url)),load(source),readFile(markers,'utf8').then(JSON.parse)]);
const fit=take.animations.length===1&&fitGuardCapture(meta,take.animations[0].duration);
if(!fit)throw new Error('invalid source markers');
const clips={};applyMocap(rig.scene,take,clips,{[GUARD_TAKE]:{loop:false,mirror:true}},GUARD_TAKE);
const first=fit.points[0],last=fit.points.at(-1),duration=last-first,n=Math.round(duration*60);
const quant=(x)=>+x.toFixed(6);
const tracks={};
for(const name of [GUARD_TAKE,GUARD_TAKE+'_m']){
 const clip=clips[name],channels=[];
 for(const t of clip.tracks){
  if(full&&!/^mixamorig(Hips|Spine[12]?|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand|UpLeg|Leg|Foot|ToeBase))\.quaternion$/.test(t.name)&&t.name!=='mixamorigHips.position')continue;
  if(!full&&!/^mixamorig(Spine[12]?|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand))\.quaternion$/.test(t.name))continue;
  const it=t.createInterpolant(),values=[];
  for(let i=0;i<=n;i++)for(const a of it.evaluate(first+duration*i/n))values.push(quant(a));
  channels.push([full?t.name:t.name.split('.')[0],values]);
 }
 if(channels.length<(full?23:13))throw new Error('missing upper-body channels');
 tracks[name]=channels;
}
await writeFile(out,JSON.stringify({...meta,markers:Object.fromEntries(Object.entries(meta.markers).map(([k,v])=>[k,quant(v-first)])),schema:full?2:1,duration:quant(duration),samples:n+1,tracks}));
console.log('Baked',Object.keys(tracks).length,'takes and',tracks[GUARD_TAKE].length,'game joints at',n+1,'samples for',duration.toFixed(3),'s');
