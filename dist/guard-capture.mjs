import {AnimationClip,QuaternionLinearInterpolant,QuaternionKeyframeTrack,VectorKeyframeTrack} from "./vendor/three.module.min.js";
// One continuous reference capture, synced to the deterministic guard
// drill. Never rewrites inputs, release timing or the simulated ball.
// Landmarks below are trace measurements from both 120 Hz mirrored reps.
export const GUARD_TAKE='cmu_guard_take';
export const GUARD_TAKE_BEATS=Object.freeze({
 cross:0,bounce:17/120,gather:35/120,lift:54/120,release:78/120,land:113/120,end:130/120
});
const beats=Object.keys(GUARD_TAKE_BEATS),grid=Object.values(GUARD_TAKE_BEATS);
export function fitGuardCapture(meta,sourceDuration){
 if(!meta||![-1,1].includes(meta.fromHand)||!Number.isFinite(sourceDuration))return null;
 const points=beats.map(k=>meta.markers?.[k]);
 if(points.some((t,i)=>!Number.isFinite(t)||t<0||t>sourceDuration+1e-6||(i&&t<=points[i-1])))return null;
 const slopes=points.slice(1).map((t,i)=>(t-points[i])/(grid[i+1]-grid[i]));
 const tangent=points.map((_,i)=>!i?slopes[0]:i===points.length-1?slopes.at(-1):
  2*slopes[i-1]*slopes[i]/(slopes[i-1]+slopes[i]));
 return {fromHand:meta.fromHand,points,slopes,tangent};
}
export function guardCaptureTime(fit,elapsed){
 const {points,tangent}=fit;
 if(elapsed<=grid[0])return points[0];
 if(elapsed>=grid.at(-1))return points.at(-1);
 const i=grid.findIndex(x=>x>elapsed)-1,d=grid[i+1]-grid[i],t=(elapsed-grid[i])/d,t2=t*t,t3=t*t2;
 return (2*t3-3*t2+1)*points[i]+(t3-2*t2+t)*d*tangent[i]+
        (-2*t3+3*t2)*points[i+1]+(t3-t2)*d*tangent[i+1];
}
export function chooseGuardCapture(g,i,fit){
 const drill=g.drill;
 if(i!==0||!fit||!drill?.guardRep||drill.manual||drill.crossAt==null||g.mode==='over')return null;
 const elapsed=g.time-drill.crossAt;
 if(elapsed<0||elapsed>=GUARD_TAKE_BEATS.end)return null;
 return {clip:GUARD_TAKE+(drill.side===fit.fromHand?'':'_m'),time:guardCaptureTime(fit,elapsed)};
}

// A wrist/elbow capture should not take over an already-supported lower
// body. Ease in ahead of the bounce, and return the full rig by landing.
const smooth=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t);};
export function guardCaptureEnvelope(elapsed){
 return smooth(elapsed/.15)*(1-smooth((elapsed-.67)/.32));
}
const upper=/^mixamorig(Spine[12]?|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand))$/;
export function readGuardTrack(data,known){
 if(data?.schema!==1||!Number.isInteger(data.samples)||data.samples<2||data.samples>500||
  !(data.duration>0&&data.duration<8))return null;
 const times=Float32Array.from({length:data.samples},(_,i)=>data.duration*i/(data.samples-1));
 const entries={};
 for(const key of [GUARD_TAKE,GUARD_TAKE+'_m']){
  const source=data.tracks?.[key];
  if(!Array.isArray(source)||source.length!==13)return null;
  const used=new Set();
  entries[key]=[];
  for(const [name,values] of source){
   if(!upper.test(name)||used.has(name)||!known.has(name)||!Array.isArray(values)||values.length!==4*times.length)return null;
   used.add(name);
   for(let k=0;k<values.length;k+=4){
    const length=Math.hypot(...values.slice(k,k+4));
    if(!Number.isFinite(length)||Math.abs(1-length)>.002)return null;
   }
   entries[key].push([name,new QuaternionLinearInterpolant(times,Float32Array.from(values),4)]);
  }
 }
 return entries;
}

export const GUARD_REBUILD='cmu_guard_rebuild';
const full=/^mixamorig(Hips|Spine[12]?|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand|UpLeg|Leg|Foot|ToeBase))\.quaternion$/;
export function guardRebuildClips(data,known){
 if(data?.schema!==2||!Number.isInteger(data.samples)||data.samples<2||data.samples>500||
  !(data.duration>0&&data.duration<8))return null;
 const times=Float32Array.from({length:data.samples},(_,i)=>data.duration*i/(data.samples-1));
 const clips={};
 for(const key of [GUARD_TAKE,GUARD_TAKE+'_m']){
  const source=data.tracks?.[key];
  if(!Array.isArray(source)||source.length!==23)return null;
  const seen=new Set(),tracks=[];
  for(const [name,values] of source){
   const root=name==='mixamorigHips.position',stride=root?3:4;
   if((!root&&!full.test(name))||seen.has(name)||!known.has(name.split('.')[0])||
    !Array.isArray(values)||values.length!==stride*times.length||!values.every(Number.isFinite))return null;
   if(!root)for(let j=0;j<values.length;j+=4)if(Math.abs(1-Math.hypot(...values.slice(j,j+4)))>.002)return null;
   if(root)for(let j=0;j<values.length;j+=3)if(Math.abs(values[j]-values[0])>1e-5||Math.abs(values[j+2]-values[2])>1e-5)return null;
   tracks.push(new (root?VectorKeyframeTrack:QuaternionKeyframeTrack)(name,times,values));
   seen.add(name);
  }
  const name=key.replace(GUARD_TAKE,GUARD_REBUILD);
  clips[name]=new AnimationClip(name,data.duration,tracks);
 }
 return clips;
}
