// Round 17: pose sanity for every locomotion clip as the game plays it (rotation tracks + Hips.position, on the
// shipped hooper rig; Mixamo clips through nativeMocap). Fails on: pelvis below 80% of standing height while
// running, a knee near the floor, a trunk pitched/rolled past sane limits, or a knee/elbow bent the wrong way.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.min.js';
import {GLTFLoader} from '../dist/vendor/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
import {nativeMocap} from '../dist/hooper-retarget.mjs';
const D=new URL('../dist/assets/v2/',import.meta.url);
function noTextures(buf){ // node has no image decoder: drop images/textures from the GLB JSON chunk
 const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength),jl=dv.getUint32(12,true);
 const j=JSON.parse(new TextDecoder().decode(buf.subarray(20,20+jl)));
 delete j.images;delete j.textures;delete j.samplers;
 for(const m of j.materials||[]){const p=m.pbrMetallicRoughness||{};delete p.baseColorTexture;delete p.metallicRoughnessTexture;delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;delete m.extensions;}
 let js=new TextEncoder().encode(JSON.stringify(j));const pad=(4-js.length%4)%4;js=Uint8Array.from([...js,...Array(pad).fill(32)]);
 const rest=buf.subarray(20+jl),out=new Uint8Array(12+8+js.length+rest.length),o=new DataView(out.buffer);
 out.set(buf.subarray(0,12));o.setUint32(8,out.length,true);o.setUint32(12,js.length,true);o.setUint32(16,0x4E4F534A,true);out.set(js,20);out.set(rest,20+js.length);
 return out.buffer;
}
const load=async f=>{await MeshoptDecoder.ready;const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);
 return new Promise((res,rej)=>l.parse(noTextures(readFileSync(new URL(f,D))),'',res,rej));};
const rig=await load('hooper.glb'),clips={};
for(const c of rig.animations)clips[c.name]=c;
const meta=JSON.parse(readFileSync(new URL('mocap/manifest.json',D)));
for(const n of ['mx_jog','mx_run','mx_sprint','mx_strafe_l','mx_strafe_r'])nativeMocap(rig.scene,await load('mocap/'+n+'.glb'),clips,{meta},n);
for(const c of Object.values(clips))c.tracks=c.tracks.filter(t=>t.name.endsWith('.quaternion')||t.name==='mixamorigHips.position'); // as in game
const B={};rig.scene.traverse(o=>{if(o.isBone)B[o.name]=o;});
rig.scene.updateMatrixWorld(true);
const W=n=>B['mixamorig'+n].getWorldPosition(new T.Vector3());
const stand=W('Hips').y;
const LEFT=new T.Vector3(1,0,0); // the rig faces +Z, its left is +X
function bendSign(a,b,c){const u=b.clone().sub(a).normalize(),v=c.clone().sub(b).normalize();const ang=Math.acos(Math.min(1,Math.max(-1,u.dot(v))));const ax=u.clone().cross(v);return {ang:ang*180/Math.PI,side:ax.lengthSq()>1e-8?ax.normalize().dot(LEFT):0};}
const LOCO=['walk','run','sprint','slide_l','slide_r','mx_jog','mx_run','mx_sprint','mx_strafe_l','mx_strafe_r'];
for(const name of LOCO){
 test('pose sanity: '+name,()=>{
  const c=clips[name];assert.ok(c,'missing clip '+name);
  const mixer=new T.AnimationMixer(rig.scene),act=mixer.clipAction(c);act.play();
  const running=/run|jog|sprint/.test(name),bad=[];
  for(let k=0;k<24;k++){
   mixer.setTime(c.duration*k/24);rig.scene.updateMatrixWorld(true);
   const hip=W('Hips'),neck=W('Neck'),t=(c.duration*k/24).toFixed(2);
   if(running&&hip.y<stand*.8)bad.push(t+' pelvis '+(hip.y/stand).toFixed(2));
   for(const s of ['Left','Right']){
    const knee=W(s+'Leg');if(knee.y<.22)bad.push(t+' '+s+' knee at '+knee.y.toFixed(2)+' m');
    const kb=bendSign(W(s+'UpLeg'),knee,W(s+'Foot'));if(kb.ang>15&&kb.side<-.35)bad.push(t+' '+s+' knee bent backward');
    const eb=bendSign(W(s+'Arm'),W(s+'ForeArm'),W(s+'Hand'));if(eb.ang>25&&eb.side>.6)bad.push(t+' '+s+' elbow bent backward');
   }
   const tr=neck.clone().sub(hip);const pitch=Math.atan2(tr.z,tr.y)*180/Math.PI,roll=Math.atan2(tr.x,tr.y)*180/Math.PI;
   if(Math.abs(pitch)>35||Math.abs(roll)>22)bad.push(t+' trunk pitch '+pitch.toFixed(0)+' roll '+roll.toFixed(0));
  }
  act.stop();mixer.uncacheRoot(rig.scene);
  assert.deepEqual(bad,[],name+': '+bad.slice(0,5).join('; '));
 });
}
// Round 17: the re-rigged hooper.glb once shipped CUBICSPLINE tracks; code that reads key 0 (dribble leg hold)
// then took the in-tangent (zeros) and sank the hips to the floor. Keep every native clip LINEAR/STEP.
test('hooper.glb clips have one value per key (no cubic-spline tangents)',()=>{
 for(const c of rig.animations)for(const t of c.tracks)assert.ok(!t.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline,c.name+' '+t.name+' is CUBICSPLINE');
});
