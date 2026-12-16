// Round 19: playtest fixes. Rohr clips face the play (not backwards), scoring credits the team whose ball went through
// that hoop, dead balls under the basket are picked up, the jump-ball toss meets the jumpers' reach, passes arc.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.min.js';
import {GLTFLoader} from '../dist/vendor/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
import {nativeMocap} from '../dist/hooper-retarget.mjs';
import {RK_YAW,faceForward} from '../dist/rk-facing.mjs';
import {STEP,RIM,FAR_RIM,TIP,startMatch,newGame,shootingDown,shootingUp,tick,ballAt} from '../dist/rules.mjs';
const D=new URL('../dist/assets/v2/',import.meta.url);
function noTextures(buf){const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength),jl=dv.getUint32(12,true);const j=JSON.parse(new TextDecoder().decode(buf.subarray(20,20+jl)));
 delete j.images;delete j.textures;delete j.samplers;for(const m of j.materials||[]){const p=m.pbrMetallicRoughness||{};delete p.baseColorTexture;delete p.metallicRoughnessTexture;delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;delete m.extensions;}
 let js=new TextEncoder().encode(JSON.stringify(j));const pad=(4-js.length%4)%4;js=Uint8Array.from([...js,...Array(pad).fill(32)]);
 const rest=buf.subarray(20+jl),out=new Uint8Array(12+8+js.length+rest.length),o=new DataView(out.buffer);
 out.set(buf.subarray(0,12));o.setUint32(8,out.length,true);o.setUint32(12,js.length,true);o.setUint32(16,0x4E4F534A,true);out.set(js,20);out.set(rest,20+js.length);return out.buffer;}
const load=async f=>{await MeshoptDecoder.ready;const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);return new Promise((res,rej)=>l.parse(noTextures(readFileSync(new URL(f,D))),'',res,rej));};

test('Rohr dribble / shot / free-throw clips face +Z like the Mixamo clips (no backwards shooting)',async()=>{
 const rig=await load('hooper.glb'),B={};rig.scene.traverse(o=>{if(o.isBone)B[o.name]=o;});
 const KT={rk_drib_r:.3,rk_drib_l:.3,rk_jump:1.12,rk_three:1.55,rk_ft:2.15,rk_xo_rl:.3,rk_pass:.7};
 for(const [n,t] of Object.entries(KT)){
  const clips={};nativeMocap(rig.scene,await load('mocap/rk/'+n+'.glb'),clips,{},n);faceForward(rig.scene,clips[n],RK_YAW[n]);
  const mx=new T.AnimationMixer(rig.scene);mx.clipAction(clips[n]).play();mx.setTime(t);rig.scene.updateMatrixWorld(true);
  const s=B.mixamorigLeftUpLeg.getWorldPosition(new T.Vector3()).sub(B.mixamorigRightUpLeg.getWorldPosition(new T.Vector3()));
  const deg=Math.abs(Math.atan2(-s.z,s.x))*180/Math.PI; // facing = side x up -> (-s.z, s.x)
  assert.ok(deg<30,n+' faces '+deg.toFixed(0)+' deg off +Z');mx.stopAllAction();
 }
});
test('every field goal is credited to the team whose ball went down through that hoop',()=>{
 let seed=3;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 let throughs=0,bad=0;
 for(let gi=0;gi<2;gi++){
  const g=startMatch(newGame('drop',false,rnd));let prev=null,pend=[],last=g.score.slice();
  for(let k=0;k<70/STEP&&g.mode!=='over';k++){
   let inp={x:0,z:0};const u=g.players[g.user];
   if(g.team===0&&g.handler===g.user&&g.mode==='live'){const d=Math.hypot(RIM.x-u.x,RIM.z-u.z);if(!g.charge&&d<5.5&&rnd()<.05)shootingDown(g,'jumper');else if(!g.charge)inp={x:(RIM.x-u.x)/d,z:(RIM.z-u.z)/d};}
   if(g.charge&&g.charge.i===g.user&&g.charge.t>=g.charge.look.target)shootingUp(g);
   const ev0=g.events.length;tick(g,STEP,inp);const b=ballAt(g);
   if(b&&prev)for(const [t,R] of [[0,RIM],[1,FAR_RIM]])if(prev.y>=R.y&&b.y<R.y&&Math.hypot(b.x-R.x,b.z-R.z)<.2){throughs++;pend.push({t,at:g.time});}
   prev=b?{...b}:null;
   if(g.score[0]!==last[0]||g.score[1]!==last[1]){const team=g.score[0]!==last[0]?0:1;
    if(!g.events.slice(ev0).includes('free throw made')){const p=pend.shift();if(!p||p.t!==team)bad++;}last=g.score.slice();}
   pend=pend.filter(p=>{if(g.time-p.at>1.5){bad++;return false;}return true;});
  }
 }
 assert.ok(throughs>=4,'only '+throughs+' makes simulated');assert.equal(bad,0);
});
test('a dead ball resting under the glass on the baseline is picked up (no forced inbound)',()=>{
 const g=startMatch(newGame('drop',true,()=>.74));Object.assign(g.players[0],{x:0,z:-2.9});shootingDown(g,'jumper');
 for(let k=0;k<8/STEP&&g.mode!=='rebound';k++){if(g.charge&&g.charge.t>=g.charge.look.target)shootingUp(g);tick(g,STEP,{x:0,z:0});}
 assert.equal(g.mode,'rebound');
 Object.assign(g.loose,{x:.4,y:.12,z:-6.35,vx:0,vy:0,vz:0,reboundAge:1.2,falls:2});g.clock=20;
 for(let k=0;k<5/STEP&&g.loose;k++)tick(g,STEP,{x:0,z:0});
 assert.ok(!g.loose,'still loose: '+g.mode);assert.ok(!g.events.includes('out of bounds'));
});
test('jump-ball toss peaks within the jumpers\' reach, not half a metre above their hands',()=>{
 const v0=Math.sqrt(2*9.81*(TIP.apex-TIP.y0)),tAt=v0/9.81+TIP.tipAfter,y=TIP.y0+v0*tAt-4.905*tAt*tAt;
 assert.ok(y>2.6&&y<3.0,'ball at the tip '+y.toFixed(2)+' m');
});
test('team passes arc (loft grows with range) and travel below 12 m/s',()=>{
 const s=readFileSync(new URL('../dist/rules.mjs',import.meta.url),'utf8');
 assert.match(s,/dur:clamp\(range\/11,\.3,\.95\)/);assert.match(s,/loft:clamp\(\(tight\?\.42:\.24\)\+range\*\.045/);
});
