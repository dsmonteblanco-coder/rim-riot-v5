// Round 18: arms never hyperextend, bend sideways or flip, in every state. Every clip the game plays (locomotion,
// dribble, crossover, shots, layups, dunks, jump/block, cheer) plus the arm layers it adds on top (gait swing, guard,
// hand-up, contest/block, ball-hand IK for dribble / catch / pass / rebound) go through arm-limits.mjs, and the
// result must be inside the anatomical limits with zero tolerance.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.min.js';
import {GLTFLoader} from '../dist/vendor/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
import {nativeMocap, applyBb} from '../dist/hooper-retarget.mjs';
import {armInit, alignHinge, limitArm, armState, ARM_LIM, rateLimit} from '../dist/arm-limits.mjs';
const D=new URL('../dist/assets/v2/',import.meta.url);
function noTextures(buf){
 const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength),jl=dv.getUint32(12,true);
 const j=JSON.parse(new TextDecoder().decode(buf.subarray(20,20+jl)));
 delete j.images;delete j.textures;delete j.samplers;
 for(const m of j.materials||[]){const p=m.pbrMetallicRoughness||{};delete p.baseColorTexture;delete p.metallicRoughnessTexture;delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;}
 let js=new TextEncoder().encode(JSON.stringify(j));const pad=(4-js.length%4)%4;js=Uint8Array.from([...js,...Array(pad).fill(32)]);
 const rest=buf.subarray(20+jl),out=new Uint8Array(12+8+js.length+rest.length),o=new DataView(out.buffer);
 out.set(buf.subarray(0,12));o.setUint32(8,out.length,true);o.setUint32(12,js.length,true);o.setUint32(16,0x4E4F534A,true);out.set(js,20);out.set(rest,20+js.length);
 return out.buffer;
}
const load=async f=>{await MeshoptDecoder.ready;const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);return new Promise((res,rej)=>l.parse(noTextures(readFileSync(new URL(f,D))),'',res,rej));};
const rig=await load('hooper.glb'),clips={};
for(const c of rig.animations)clips[c.name]=c;
const meta=JSON.parse(readFileSync(new URL('mocap/manifest.json',D)));
for(const n of ['mx_jog','mx_run','mx_sprint','mx_strafe_l','mx_strafe_r'])nativeMocap(rig.scene,await load('mocap/'+n+'.glb'),clips,{meta},n);
let bbOk=true;try{applyBb(rig.scene,await load('hooper_bb.glb'),clips);}catch(e){bbOk=false;}
for(const c of Object.values(clips))c.tracks=c.tracks.filter(t=>t.name.endsWith('.quaternion')||t.name==='mixamorigHips.position');
const B={};rig.scene.traverse(o=>{if(o.isBone)B[o.name]=o;});
const bind=new Map();for(const b of Object.values(B))bind.set(b,b.quaternion.clone());
const sides=[['Left',1],['Right',-1]].map(([n,sg])=>{const S={sg,sh:B['mixamorig'+n+'Arm'],el:B['mixamorig'+n+'ForeArm'],hd:B['mixamorig'+n+'Hand']};armInit(S,b=>bind.get(b));return S;});
const FWD=new T.Vector3(0,0,1),E=1e-3;
function check(tag,bad){for(const S of sides){const s=armState(S,FWD);
 if(s.flex<ARM_LIM.flex[0]-E||s.flex>ARM_LIM.flex[1]+E)bad.push(tag+' flex '+(s.flex*57.3).toFixed(1));
 if(Math.abs(s.off)>2.1/57.3)bad.push(tag+' off-plane '+(s.off*57.3).toFixed(1));
 for(const k of ['tA','tF','tH'])if(s[k]<ARM_LIM[k][0]-E||s[k]>ARM_LIM[k][1]+E)bad.push(tag+' '+k+' '+(s[k]*57.3).toFixed(1));
 if(s.back<ARM_LIM.back-.01)bad.push(tag+' shoulder '+s.back.toFixed(2));}}
const reset=()=>{for(const [b,q] of bind)b.quaternion.copy(q);rig.scene.updateMatrixWorld(true);};
const aim=(bone,child,dir,w=1)=>{const a=bone.getWorldPosition(new T.Vector3()),c=child.getWorldPosition(new T.Vector3()).sub(a).normalize();const q=new T.Quaternion().setFromUnitVectors(c,dir);if(w<1)q.slerp(new T.Quaternion(),1-w);const pq=bone.parent.getWorldQuaternion(new T.Quaternion());bone.quaternion.premultiply(pq).premultiply(q).premultiply(pq.invert());bone.updateMatrixWorld(true);};
const nv=(x,y,z)=>new T.Vector3(x,y,z).normalize();
// the arm layer as the game runs it: aim the humerus, twist it to the hinge plane, aim the forearm, limit
const layer=(S,U,F,w=1)=>{aim(S.sh,S.el,U,w);alignHinge(S,F,w);aim(S.el,S.hd,F,w);limitArm(S,FWD);};
const ik=(S,target,pole)=>{const s=S.sh.getWorldPosition(new T.Vector3()),e=S.el.getWorldPosition(new T.Vector3()),h=S.hd.getWorldPosition(new T.Vector3());
 const L1=s.distanceTo(e),L2=e.distanceTo(h),d=target.clone().sub(s),dist=Math.min(Math.max(d.length(),.05),(L1+L2)*.999);d.normalize();
 const ca=Math.min(1,Math.max(-1,(L1*L1+dist*dist-L2*L2)/(2*L1*dist)));const p=pole.clone().addScaledVector(d,-pole.dot(d)).normalize();
 const el=s.clone().addScaledVector(d,L1*ca).addScaledVector(p,L1*Math.sqrt(1-ca*ca));aim(S.sh,S.el,el.sub(s).normalize());
 const F=target.clone().sub(S.el.getWorldPosition(new T.Vector3())).normalize();alignHinge(S,F);aim(S.el,S.hd,F);limitArm(S,FWD);};
const ALL=Object.keys(clips);
test('arm-limits: bb clips baked in node',()=>{assert.ok(bbOk,'applyBb failed');for(const n of ['bb_xo','bb_jump','bb_lay','bb_dunk','dribble'])assert.ok(clips[n],n);});
test('arm limits hold on every clip frame (locomotion, dribble, crossovers, shots, layups, dunks, jump, cheer)',()=>{
 const bad=[];
 for(const n of ALL){const c=clips[n],mixer=new T.AnimationMixer(rig.scene),act=mixer.clipAction(c);act.play();
  for(let k=0;k<=30;k++){mixer.setTime(k/30*c.duration*.999);rig.scene.updateMatrixWorld(true);for(const S of sides)limitArm(S,FWD);check(n+'@'+k,bad);}
  mixer.stopAllAction();mixer.uncacheRoot(rig.scene);reset();}
 assert.deepEqual(bad.slice(0,5),[]);
});
test('arm layers (gait swing, guard, hand-up, contest/block) never hyperextend or flip',()=>{
 const bad=[],base=['idle','mx_run','mx_sprint','mx_strafe_l','dribble','jump'].filter(n=>clips[n]);
 const modes={contest:[S=>nv(.22*S.sg,1,.12),S=>nv(.12*S.sg,1,.2)],guard:[S=>nv(.34*S.sg,-.9,.2),S=>nv(.3*S.sg,-.25,.92)],
  handupHigh:[()=>nv(.2,.85,.45),()=>nv(.08,.95,.25)],handupLow:[()=>nv(-.5,-.78,.32),()=>nv(-.28,.05,.95)],idle:[S=>nv(.1*S.sg,-1,.02),S=>nv(.05*S.sg,-.95,.25)]};
 for(let t=-1.2;t<=1.2;t+=.2)for(const fl of [.22,.85,1])modes['swing'+t.toFixed(1)+'/'+fl]=[S=>nv(.14*S.sg,-Math.cos(t*S.sg),Math.sin(t*S.sg)),S=>nv(.03*S.sg,-Math.cos(t*S.sg+fl),Math.sin(t*S.sg+fl))];
 for(const n of base){const c=clips[n],mixer=new T.AnimationMixer(rig.scene);mixer.clipAction(c).play();
  for(let k=0;k<8;k++){for(const [m,[U,F]] of Object.entries(modes))for(const w of [.3,1]){mixer.setTime(k/8*c.duration);rig.scene.updateMatrixWorld(true);for(const S of sides)layer(S,U(S),F(S),w);check(n+'/'+m+'/'+w,bad);}}
  mixer.stopAllAction();mixer.uncacheRoot(rig.scene);reset();}
 assert.deepEqual(bad.slice(0,5),[]);
});
test('ball-hand IK (dribble at the hip, behind the back, catch, chest pass, overhead rebound, block reach) stays anatomical',()=>{
 const bad=[];let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(const n of ['idle','dribble','mx_jog','bb_xo','jump'].filter(n=>clips[n])){const c=clips[n],mixer=new T.AnimationMixer(rig.scene);mixer.clipAction(c).play();
  for(let k=0;k<40;k++){mixer.setTime(rnd()*c.duration);rig.scene.updateMatrixWorld(true);
   for(const S of sides){const sg=S.sg,kind=k%6;
    const tgt=[new T.Vector3(sg*(.27+.13*rnd()),.5+.6*rnd(),.1+.2*rnd()),new T.Vector3(sg*.3,.6+.3*rnd(),-.15-.1*rnd()),new T.Vector3(sg*.14,1.2+.3*rnd(),.35+.25*rnd()),
     new T.Vector3(sg*.12,1.25,.45+.2*rnd()),new T.Vector3(sg*.2*rnd(),2.1+.4*rnd(),.2*rnd()),new T.Vector3(sg*(.3+.4*rnd()),1.6+.6*rnd(),.3*rnd())][kind];
    const pole=kind===1?nv(sg,-.5,.4):nv(.75*sg+.4*(rnd()-.5),-.6,-.3+.6*(rnd()-.5));ik(S,tgt,pole);}
   check(n+'/ik'+k,bad);}
  mixer.stopAllAction();mixer.uncacheRoot(rig.scene);reset();}
 assert.deepEqual(bad.slice(0,5),[]);
});
test('rateLimit caps a one-frame pop and passes normal motion',()=>{
 const b=[new T.Object3D()],prev=[];rateLimit(b,prev,1/60,22);b[0].quaternion.setFromAxisAngle(new T.Vector3(0,1,0),1.5);rateLimit(b,prev,1/60,22);
 assert.ok(Math.abs(2*Math.acos(b[0].quaternion.w)-22/60)<1e-3);
 const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),22/60+.2);b[0].quaternion.copy(q);const s=b[0].quaternion.clone();
 b[0].quaternion.setFromAxisAngle(new T.Vector3(0,1,0),22/60+.2+.1);rateLimit(b,prev,1/60,22);assert.ok(b[0].quaternion.angleTo(prev[0])<1e-6);
});
