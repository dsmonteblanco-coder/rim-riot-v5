import {courtReadableTarget,followCourtReadable} from './court-readable.mjs';
import {resetAthletePlayback} from './pose-playback.mjs';
import {spinFromTravel,bodySpinStep,netImpulse,updateNet} from './ball-presentation.mjs';
import {burningOwner} from './on-fire.mjs';
import {ballFlames} from './ball-flames.mjs';
import {cameraDisc,followBroadcast,cameraEye,broadcastFov} from './broadcast-camera.mjs';
import {steadyCamera} from './steady-camera.mjs';
import {batchArena} from './arena-batches.mjs';
import {presentFrame} from './frame-flow.mjs';
import {broadcastFocus} from './transition-play.mjs';
import {COURT_MIRROR,BALL_RADIUS,RIM_CENTERLINE,RIM_WIRE} from './ball-physics.mjs';
import {startReplay,stepReplay} from './finish-replay.mjs';
import {makeCrowdCards,floorSheen} from './arena-finish.mjs';
import {arenaEnvironment} from './arena-env.mjs';
import {buildVoltSkin} from './volt-skin.mjs';
import {loadRosterFaces} from './roster-faces.mjs';
import * as T from './vendor/three.module.min.js';
import {createAthlete,poseAthlete,setBenchmarkSkin,setPlayerEnv,hooperReady,skinSelfTest} from './hooper-rig.mjs';
import {startMovementPreview,stepMovementPreview} from './movement-preview.mjs';
import {STEP,RIM,ballAt,clamp,mix,ROSTER,TIP} from './rules.mjs';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=V(0,1,0);
const yrot=new T.Quaternion();
const paint=(c,r=.66,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const flat=c=>new T.MeshBasicMaterial({color:c});
const geom={box:new T.BoxGeometry(1,1,1),round:new T.SphereGeometry(1,12,8),joint:new T.CapsuleGeometry(.5,1,3,8),disc:new T.CircleGeometry(1,32)};
const mesh=(g,m,parent)=>{const a=new T.Mesh(g,m);parent.add(a);return a;};
function box(parent,mat,x,y,z,w,h,d){const a=mesh(geom.box,mat,parent);a.position.set(x,y,z);a.scale.set(w,h,d);return a;}
function round(parent,mat,x,y,z,w,h,d){const a=mesh(geom.round,mat,parent);a.position.set(x,y,z);a.scale.set(w,h,d);return a;}
function limb(parent,mat){return mesh(geom.joint,mat,parent);}
function segment(mesh,a,b,rx,rz){
 const dep=b.clone().sub(a),len=dep.length();
 mesh.position.copy(a).addScaledVector(dep,.5);
 mesh.scale.set(rx,Math.max(.015,len*.55),rz);
 if(len>1e-4)mesh.quaternion.setFromUnitVectors(up,dep.multiplyScalar(1/len));
}
function surface(w,h,fn){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 fn(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
function courtTexture(){
 return surface(1536,1344,(c,w,h)=>{
  let seed=2847;const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  c.fillStyle='#b98351';c.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=14){
   for(let x=-(y%56)*5;x<w;){
    const len=76+r()*115,col=28+r()*7;
    c.fillStyle=`hsl(${col},${40+r()*12}%,${52+r()*9}%)`;c.fillRect(x,y,len-1,13.5);
    c.strokeStyle='rgba(95,54,21,.10)';for(let j=0;j<5;j++){const yy=y+r()*13;c.beginPath();c.moveTo(x,yy);c.lineTo(x+len,yy+(r()-.5)*5);c.stroke();}
    x+=len;
   }
  }
  const sx=x=>(x+8)/16*w,sy=z=>(z+7.5)/15*h;
  const court=(x0,z0,x1,z1)=>c.fillRect(sx(x0),sy(z0),sx(x1)-sx(x0),sy(z1)-sy(z0));
  // Baked luminance on both court halves instead of an extra shadow/reflection pass.
  const pool=c.createRadialGradient(w*.50,h*.42,h*.08,w*.50,h*.42,h*.76);
  pool.addColorStop(0,'#fff1c62c');pool.addColorStop(.54,'#c7935910');pool.addColorStop(1,'#17243d42');
  c.fillStyle=pool;c.fillRect(0,0,w,h);
  c.fillStyle='#101d30';court(-8,-7.5,8,-6.52);court(-8,6.95,8,7.5);court(-8,-6.52,-7.53,6.95);court(7.53,-6.52,8,6.95);
  const lane=c.createLinearGradient(0,sy(-6.5),0,sy(-.7));
  lane.addColorStop(0,'#172b46');lane.addColorStop(1,'#264664');
  c.fillStyle=lane;court(-2.45,-6.5,2.45,-.7);
  c.fillStyle='#83a4bb24';court(-2.33,-6.43,-2.25,-.75);court(2.25,-6.43,2.33,-.75);
  c.fillStyle='#d8a56a';court(-7.51,-6.72,7.51,-6.66);court(-7.74,-6.52,-7.68,6.47);court(7.68,-6.52,7.74,6.47);
  c.strokeStyle='#ffefca';c.lineWidth=4;c.strokeRect(sx(-7.5),sy(-6.5),sx(7.5)-sx(-7.5),sy(6.95)-sy(-6.5));
  c.strokeRect(sx(-2.45),sy(-6.5),sx(2.45)-sx(-2.45),sy(-.7)-sy(-6.5));
  const arc=(x,z,r,a,b)=>{c.beginPath();c.ellipse(sx(x),sy(z),r*w/16,r*h/15,0,a,b);c.stroke()};
  arc(0,-.7,1.75,0,Math.PI*2);
  arc(0,-5.25,1.18,0,Math.PI);
  arc(0,-5.25,6.65,-.18,Math.PI+.18);
  c.beginPath();c.moveTo(sx(-6.54),sy(-6.5));c.lineTo(sx(-6.54),sy(-6.44));c.moveTo(sx(6.54),sy(-6.5));c.lineTo(sx(6.54),sy(-6.44));c.stroke();
  c.beginPath();c.moveTo(sx(-7.5),sy(6.48));c.lineTo(sx(7.5),sy(6.48));c.stroke();
  c.save();c.translate(sx(0),sy(3.82));
  c.beginPath();c.moveTo(-112,0);c.lineTo(-68,-65);c.lineTo(68,-65);c.lineTo(112,0);c.lineTo(68,65);c.lineTo(-68,65);c.closePath();
  c.fillStyle='#122844d9';c.strokeStyle='#e0ad73';c.lineWidth=3;c.fill();c.stroke();
  c.fillStyle='#fff0d5';c.font='italic 900 81px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText('RR',-4,1);
  c.restore();c.textAlign='center';c.textBaseline='middle';
  c.fillStyle='#f6deb5';c.font='900 33px system-ui';c.fillText('RIM RIOT  /  NIGHT GAME',sx(0),sy(-7.05));
  c.fillStyle='#d7edda';c.font='900 15px system-ui';
  for(let z of [-5,-3,-1,1,3,5]){c.fillStyle='#b2e8a7';c.fillRect(sx(-7.85),sy(z),13,2);c.fillRect(sx(7.72),sy(z),13,2);}
 });
}
function boardTexture(){
 return surface(1024,220,(c,w,h)=>{
  c.fillStyle='#0c1423';c.fillRect(0,0,w,h);
  for(let y=2;y<h;y+=4){c.fillStyle=y%8===2?'#31445250':'#20364c40';c.fillRect(0,y,w,1);}
  c.strokeStyle='#eab985';c.lineWidth=5;c.strokeRect(8,8,w-16,h-16);
  c.fillStyle='#fff0d5';c.textAlign='center';c.textBaseline='middle';c.font='italic 900 85px system-ui';c.fillText('RIM RIOT',w/2,95);
  c.fillStyle='#eab985';c.font='750 23px system-ui';c.letterSpacing='7px';c.fillText('NIGHT GAME   /   V6',w/2,163);
 });
}
const solidNet=new T.LineBasicMaterial({color:0xe2e9dd,transparent:true,opacity:.82});
// Round 11: realistic pro-style hoop. Padded stanchion with an overhanging arm, clear glass board with a white
// border, shooter's square and bottom pad, orange breakaway rim on a flange, and a white mesh net (one textured
// mesh, alpha-tested, deformed by updateNet). A handful of draws; no lights, no extra passes.
let netTex=null;
let netSway={on:false,t:0,far:false}; // round 15: net keeps swaying after the flight ends
const QACAM=typeof location!=='undefined'&&/[?&]qacam=/.test(location.search)?new URLSearchParams(location.search).get('qacam').split(',').map(Number):null;
function netTexture(){
 if(netTex)return netTex;
 const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 x.clearRect(0,0,64,64);x.strokeStyle='#fff';x.lineWidth=5;x.lineCap='round';
 x.beginPath();x.moveTo(0,0);x.lineTo(64,64);x.moveTo(64,0);x.lineTo(0,64);x.moveTo(-32,32);x.lineTo(32,96);x.moveTo(32,-32);x.lineTo(96,32);x.stroke();
 netTex=new T.CanvasTexture(c);netTex.wrapS=netTex.wrapT=T.RepeatWrapping;netTex.repeat.set(6,2.2);netTex.anisotropy=2;netTex.colorSpace=T.SRGBColorSpace;
 return netTex;
}
function addHoop(world){
 const steel=paint('#2c3946',.42,.45),pad=paint('#16365f',.8,.02),orange=paint('#ff5a1f',.36,.35),white=flat('#f4f6f2');
 // stanchion: padded base, padded pole, arm over the baseline to the board
 box(world,pad,0,.52,-7.62,1.34,1.04,1.18);
 box(world,pad,0,1.45,-7.5,.42,1.0,.42);
 box(world,steel,0,2.4,-7.58,.24,2.0,.24);
 box(world,steel,0,3.42,-6.62,.2,.2,1.95);
 const brace=box(world,steel,0,3.02,-7.05,.12,.12,1.25);brace.rotation.x=.62;
 box(world,steel,0,3.25,-5.74,.9,.05,.05);box(world,steel,0,3.42,-5.74,.05,.42,.05); // board mount behind the glass
 const glass=new T.MeshBasicMaterial({color:'#e6f6ff',transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide});
 const g=box(world,glass,0,3.49,-5.685,1.83,1.07,.03);g.name='backboard-glass';g.renderOrder=2;
 for(const y of [2.98,4.0])box(world,white,0,y,-5.664,1.83,.05,.012);
 for(const x of [-.89,.89])box(world,white,x,3.49,-5.664,.05,1.07,.012);
 for(const y of [3.07,3.51])box(world,white,0,y,-5.664,.61,.05,.012);
 for(const x of [-.28,.28])box(world,white,x,3.29,-5.664,.05,.46,.012);
 box(world,pad,0,2.935,-5.68,1.9,.07,.09); // bottom board pad
 box(world,orange,0,3.03,-5.6,.26,.09,.12);  // breakaway flange / spring housing
 box(world,orange,0,3.05,-5.5,.06,.025,.12);
 const rim=mesh(new T.TorusGeometry(RIM_CENTERLINE,RIM_WIRE,8,48),orange,world);rim.rotation.x=-Math.PI/2;rim.position.set(0,3.05,-5.25);rim.name='rim';
 const nodes=[],uv=[],idx=[],R=5,C=13;
 for(let j=0;j<R;j++)for(let i=0;i<C;i++){const a=i/(C-1)*Math.PI*2,r=mix(.226,.13,Math.pow(j/(R-1),.85));nodes.push(Math.cos(a)*r,-j*.108,Math.sin(a)*r);uv.push(i/(C-1),1-j/(R-1));}
 for(let j=0;j<R-1;j++)for(let i=0;i<C-1;i++){const a=j*C+i,b=a+C;idx.push(a,b,a+1,a+1,b,b+1);}
 const netGeom=new T.BufferGeometry();netGeom.setAttribute('position',new T.Float32BufferAttribute(nodes,3));netGeom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));netGeom.setIndex(idx);
 const net=new T.Mesh(netGeom,new T.MeshBasicMaterial({color:'#f2f2ee',map:netTexture(),alphaTest:.45,side:T.DoubleSide}));
 net.name='basket-net';net.position.copy(rim.position);net.frustumCulled=false;world.add(net);
 return {net,rest:nodes};
}
let ribbonMat;
function arenaRibbon(world){
 // One static, shared texture, no video, bloom or extra lighting pass.
 ribbonMat??=new T.MeshBasicMaterial({map:surface(1024,64,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'#142e4c');g.addColorStop(.56,'#254665');g.addColorStop(1,'#0a192b');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  c.fillStyle='#d5a46c';c.fillRect(0,1,w,2);c.fillRect(0,h-3,w,2);
  c.textAlign='center';c.textBaseline='middle';c.font='700 22px system-ui';
  for(let j=0;j<4;j++){
   c.fillStyle='#ceddec';c.fillText(j%2?'NIGHT GAME':'RIM RIOT',(j+.5)*w/4,h/2);
   c.fillStyle='#76a2cb';c.fillRect(j*w/4,18,2,28);
  }
 })});
 let side=mesh(new T.PlaneGeometry(25,.76),ribbonMat,world);side.position.set(-12.60,3.38,0);side.rotation.y=Math.PI/2;
 side=mesh(new T.PlaneGeometry(25,.76),ribbonMat,world);side.position.set(12.60,3.38,0);side.rotation.y=-Math.PI/2;
}

function arena(world){
 const lite9=matchMedia('(pointer:coarse)').matches&&!/[?&]lite=0/.test(location.search)||/[?&]lite=1/.test(location.search);
 const courtMat=new T.MeshStandardMaterial({map:courtTexture(),roughness:lite9?.57:.46,metalness:lite9?.075:.05});floorSheen(courtMat);
 // Round 9: real maple grain (CC0 ambientCG WoodFloor051, greyscale detail) multiplied over the plank layout.
 // Round 12: the phone gets the maple grain too (one 38 KB texture, one sample) and sharper oblique filtering.
 {const grain=new T.TextureLoader().load('./assets/wood-grain.jpg');grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.anisotropy=8;
  const u={uGrain:{value:grain}},prev=courtMat.onBeforeCompile;
  courtMat.onBeforeCompile=sh=>{prev(sh);Object.assign(sh.uniforms,u);
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D uGrain;')
    .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb*=0.77+0.49*texture2D(uGrain,arenaFloorXZ*vec2(.16,.5)).r;');};
  courtMat.customProgramCacheKey=()=>'rr-maple-sheen-v42-local-grain9';}
 const court=mesh(new T.PlaneGeometry(16,15),courtMat,world);
 court.rotation.x=-Math.PI/2;court.name='maple';
 box(world,paint('#192633'),0,-.13,0,42,.14,35);
 const wall=paint('#243144'),ledge=paint('#364452'),rail=paint('#536676',.45);
 box(world,wall,0,3.3,-10.9,32,6.6,.25);
 box(world,wall,-12.8,3.1,0,.35,6.2,24);
 box(world,wall,12.8,3.1,0,.35,6.2,24);
 arenaRibbon(world);
 for(let k=0;k<4;k++){
  box(world,ledge,0,.15+k*.33,-8.57-k*.48,28,.28,.6);
  box(world,ledge,-8.8-k*.72,.17+k*.35,-.05,.72,.28,18);
  box(world,ledge,8.8+k*.72,.17+k*.35,-.05,.72,.28,18);
 }
 const sign=mesh(new T.PlaneGeometry(6.9,1.48),new T.MeshBasicMaterial({map:boardTexture()}),world);
 sign.position.set(0,4.88,-10.48);
 const ad=new T.MeshBasicMaterial({map:boardTexture()});
 for(const x of [-5.65,5.65]){const panel=mesh(new T.PlaneGeometry(3.25,.70),ad,world);panel.position.set(x,.46,-7.76);}
 for(let i=-5;i<=5;i++){
  box(world,rail,i*2.4,3.7,-10.65,.11,7.4,.1);
  box(world,flat(i%2===0?'#c7fbd2':'#849fbb'),i*2.4,6.35,-10.55,.9,.07,.18);
 }
 for(let i=-3;i<=3;i++){
  box(world,rail,0,6.88,i*3.25,23,.12,.12);
  for(const x of [-6,0,6])box(world,flat('#e9fff6'),x,6.78,i*3.25,1.3,.05,.25);
 }
 for(const x of [-8.34,8.34]){
  box(world,rail,x,.69,0,.06,.06,14);
  for(let j=-3;j<=3;j++) box(world,rail,x,.34,j*2,.06,.68,.06);
 }
 const seats=[];
 for(let k=0;k<4;k++){
  for(let i=0;i<28;i++){
   if(i===7||i===20||(i*11+k*7)%12===0)continue;
   seats.push([(i-13.5)*.83,.36+k*.33,-8.59-k*.48,0,.90]);
  }
  for(let i=0;i<19;i++){
   if([4,13].includes(i)||(i*3+k*2)%11===0)continue;
   seats.push([-8.96-k*.72,.33+k*.35,(i-9)*.86,Math.PI/2,.86]);
  }
 }
 const hoop=addHoop(world);
 new T.TextureLoader().load(new URL('./assets/spectators-night.webp',import.meta.url).href,t=>{
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;
  const {cards,clock}=makeCrowdCards(T,seats,t);world.add(cards);hoop.crowd=cards;hoop.crowdClock=clock;hoop.crowdChanged=true;
 });
 return hoop;
}
function makeBall(world){
 const mat=new T.MeshStandardMaterial({map:surface(512,256,(c,w,h)=>{
  c.fillStyle='#d37439';c.fillRect(0,0,w,h);
  let seed=73;for(let i=0;i<16000;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%w;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const y=seed%h;c.fillStyle=i%3?'#5b251636':'#f7a76365';c.fillRect(x,y,1,1);}
  c.strokeStyle='#372016';c.lineWidth=6.8;for(const x of [0,128,256,384,512]){c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+50,61,x-50,187,x,256);c.stroke();}
  c.beginPath();c.moveTo(0,128);c.lineTo(512,128);c.stroke();
 }),roughness:.62});
 return mesh(new T.SphereGeometry(BALL_RADIUS,20,14),mat,world); // round 18: size-7 ball radius
}
export function createScene(canvas){
 const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
 // Round 9b: MSAA on phones too (cheap on tile-based iPhone GPUs); it was off, so edges stair-stepped.
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const scene=new T.Scene();scene.background=new T.Color('#111d2d');scene.fog=new T.Fog('#101e31',18,50);
 // Round 9: arena image-based reflections (procedural, built once) on the players only: on the floor/crowd it
 // halved fps in the throttled phone test. Dropped by the automatic quality fallback.
 const lite=touch&&!/[?&]lite=0/.test(location.search)||/[?&]lite=1/.test(location.search);
 hooperReady.then(L=>{if(L)setTimeout(()=>skinSelfTest(renderer),0);}); // round 19: GPU skinning self-test (iPhone A-pose)
 let envTex=null;try{if(!lite&&!/[?&]env=0/.test(location.search))envTex=arenaEnvironment(renderer);setPlayerEnv(envTex);}catch(e){console.warn('arena env',e);}
 scene.add(new T.HemisphereLight(0xb8d8ff,0xA47A5E,1.67));
 const sun=new T.DirectionalLight(0xffe9d5,2.68);sun.position.set(2.8,5.3,-4);scene.add(sun);
 const rimLight=new T.DirectionalLight(0xc6ddff,.89);rimLight.position.set(-4,5,-6);scene.add(rimLight);
 const near=new T.Group();scene.add(near);
 const hoop=arena(near);
 const batched=batchArena(T,near);
 const far=near.clone(true);far.position.z=COURT_MIRROR;far.rotation.y=Math.PI;far.visible=false;scene.add(far);
 const farNet=far.getObjectByName('basket-net');farNet.geometry=farNet.geometry.clone();
 const center=new T.Group();center.visible=false;scene.add(center);
 const mid=COURT_MIRROR/2;
 box(center,paint('#c89462',.7),0,.006,mid,15.05,.009,1.12);
 box(center,flat('#fff2cf'),0,.014,mid,15,.004,.046);
 const centerCircle=mesh(new T.RingGeometry(1.72,1.764,64),new T.MeshBasicMaterial({color:'#fff2cf',side:T.DoubleSide}),center);
 centerCircle.rotation.x=-Math.PI/2;centerCircle.position.set(0,.016,mid);
 let farCrowd=null;
 const humans=ROSTER.map((name,i)=>createAthlete(scene,i>=5,name.split('#')[1])),ball=makeBall(scene);
 // Round 18: the referee for the jump ball (same rig, grey/black kit, no number). Holds the ball with both hands,
 // tosses it straight up, then jogs to the sideline and leaves the frame.
 const referee=createAthlete(scene,false,'',2);referee.root.visible=referee.shadow.visible=false;
 const refP={x:TIP.x0-.42,z:COURT_MIRROR*.5,face:Math.PI/2,vx:0,vz:0,jump:0,vy:0,action:null,guard:0,cross:0,hand:1};let refAway=9;
 const flames=ballFlames(T,scene);
 const ballShadow=mesh(geom.disc,new T.MeshBasicMaterial({transparent:true,depthWrite:false,
  map:surface(48,48,(c)=>{
   const fill=c.createRadialGradient(24,24,1,24,24,24);
   fill.addColorStop(0,'#0b1422ba');fill.addColorStop(.47,'#0b14224a');fill.addColorStop(1,'#0b142200');
   c.fillStyle=fill;c.fillRect(0,0,48,48);
  })}),scene);
 ballShadow.rotation.x=-Math.PI/2;
 const spinAxis=V(),spinDelta=new T.Quaternion(),physicalSpin={x:0,y:0,z:0};
 let renderedBall=null;const ballCarry={x:0,y:0,z:0,w:0};
 const marker=mesh(new T.RingGeometry(.29,.36,28),new T.MeshBasicMaterial({color:'#a8ff78',transparent:true,opacity:.90,side:T.DoubleSide}),scene);marker.rotation.x=-Math.PI/2;
 const roller=mesh(new T.RingGeometry(.28,.33,24),new T.MeshBasicMaterial({color:'#7ce2f5',transparent:true,opacity:.74,side:T.DoubleSide}),scene);roller.rotation.x=-Math.PI/2;
 const corner=mesh(new T.RingGeometry(.28,.33,24),new T.MeshBasicMaterial({color:'#ffcf85',transparent:true,opacity:.74,side:T.DoubleSide}),scene);corner.rotation.x=-Math.PI/2;
 const camera=new T.PerspectiveCamera(50,1,.1,60);
 const camP=V(10.1,5.9,1.35),camT=V(-.72,1.0,-1.7);
 let rep=null,repAge=0,quality=0,walkthrough=null,compareMotion=false,lastMovementStage='';
 let sightControls=[],sightOffset={x:0,y:0},lastSight=null;
 const projectSight=V();
 let focusZ=null, leadZ=0, broadcast=null, needsResize=true, angleMode=0,lastDraw=0,showcase=false,turntable=0,showPose='stance',reference=false;
 buildVoltSkin().then(skin=>{const a=humans[0];a.skin=skin;a.root.add(skin.mesh);setBenchmarkSkin(a,!reference);needsResize=true;}).catch(e=>{console.warn('Volt benchmark skin could not load',e);});
 loadRosterFaces().then(install=>{for(const h of humans)install(h);needsResize=true;}).catch(e=>console.warn('Using simplified roster faces',e));
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w<1||h<1)return;
  // Round 9b: phones rendered at 1.26x and the budget dropped to .61 of that (0.77x on a 3x iPhone: pixely).
  // Now up to 1.75x on phones; level 1 only drops reflections, later levels shrink gently, never below 1x on phones.
  const maxPixels=touch?1000000:920000;
  const scale=[1,1,.86,.74][quality],base=Math.min(devicePixelRatio||1,touch?1.75:1.5,Math.sqrt(maxPixels/(w*h)));
  renderer.setPixelRatio(Math.max(touch?Math.min(1,devicePixelRatio||1):.48,base*scale));
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?72:51;camera.updateProjectionMatrix();needsResize=true;
 }
 new ResizeObserver(resize).observe(canvas);resize();
 function resetBallBlend(){renderedBall=null;ballCarry.x=ballCarry.y=ballCarry.z=ballCarry.w=0;ball.quaternion.identity();}
 function reset(){resetBallBlend();sightOffset={x:0,y:0};lastSight=null;focusZ=null;leadZ=0;broadcast=null;for(const h of humans)resetAthletePlayback(h);needsResize=true;}
 function draw(g,dt,paused,prior=null,alpha=1){
  if(paused&&!needsResize&&!hoop.crowdChanged&&lastDraw===g)return;needsResize=false;hoop.crowdChanged=false;lastDraw=g;
  if(hoop.crowdClock)hoop.crowdClock.value=g.time;
  far.visible=center.visible=!!g.match&&!showcase;
  if(hoop.crowd&&!farCrowd){farCrowd=hoop.crowd.clone();far.add(farCrowd);}
  let showBall=false;
  const motionPreview=showcase&&['run','dribble','defense'].includes(showPose);
  let sample=null;
  if(motionPreview){
   const fresh=!walkthrough;
   walkthrough??=startMovementPreview();
   sample=stepMovementPreview(walkthrough,dt,showPose);
   if(fresh||sample.cut){sample.cut=true;resetAthletePlayback(humans[0]);resetBallBlend();}
   lastMovementStage=sample.stage;
  }else {walkthrough=null;lastMovementStage='';}
  const shotPreview=showcase&&['shot','layup','dunk'].includes(showPose);
  let cut=false;
  if(shotPreview){
   if(!rep||rep.kind!==showPose||repAge>=(showPose==='shot'?2.83:2.37)){
    rep=startReplay(showPose);repAge=0;resetAthletePlayback(humans[0]);resetBallBlend();cut=true;
   }
   repAge+=dt;g=stepReplay(rep,dt);prior=rep.previous;alpha=rep.carry/STEP;
  }else rep=null;
  const shown=presentFrame(g,ballAt(g),prior,alpha),b=shown.ball;
  g=shown.g;
  const drawBall=state=>state===g?b:ballAt(state);
  const f=1-Math.exp(-4.0*dt);
  for(let i=0;i<10;i++){
   const head=humans[i].courtHead;
   if(head)head.mesh.geometry=(touch||quality>0)&&g.match&&!showcase&&i!==g.user?head.small:head.base;
   humans[i].root.visible=humans[i].shadow.visible=(!showcase&&!g.drill)||i===0;
   if((!showcase&&!g.drill)||i===0){
    humans[i].previousCapture=shotPreview&&compareMotion;
    if(shotPreview){
     poseAthlete(humans[i],g.players[i],g,i,dt,ballAt);
     ball.position.set(b.x,b.y,b.z);showBall=true;
    }else if(showcase){
     const p=motionPreview?{...sample.player,previousCut:showPose!=='defense'&&compareMotion,previousDefenseCapture:showPose==='defense'&&compareMotion}:{...g.players[i],vx:0,vz:0,jump:0,action:null,face:Math.PI};
     const dribble=showPose==='dribble';
     const controls={...g,match:null,team:showPose==='defense'?1:0,mode:'live',
      players:[p],handler:dribble?0:-1,flight:null,pass:null,loose:null,charge:null,time:turntable};
     poseAthlete(humans[i],p,controls,i,dt,ballAt);
     if(dribble){const b0=ballAt(controls);ball.position.set(b0.x,b0.y,b0.z);showBall=true;}
    }else poseAthlete(humans[i],g.players[i],g,i,dt,drawBall);
   }
  }
  {const t=g.match?.tip;if(t){refAway=0;refP.x=TIP.x0-.42;refP.z=COURT_MIRROR*.5;refP.vx=0;refP.face=Math.PI/2;}else refAway+=dt;
   const on=!showcase&&!g.drill&&!!g.match&&refAway<2.6;referee.root.visible=referee.shadow.visible=on;
   if(on){if(!t&&refAway>.35){refP.vx=-2.6*Math.min(1,(refAway-.35)/.4);refP.x+=refP.vx*dt;refP.face=-Math.PI/2;}
    const hold=!!t&&t.age<TIP.set+.09;
    poseAthlete(referee,refP,{match:null,handler:hold?10:-1,team:hold?0:1,players:[refP],flight:null,pass:null,loose:null,charge:null,mode:'live',time:g.time},10,dt,()=>ballAt(g));}}
  marker.visible=!showcase;
  ball.visible=!showcase||showBall;
  marker.position.set(humans[g.user].drawX,.016,humans[g.user].drawZ);
  roller.position.set(humans[1].drawX,.017,humans[1].drawZ);
  corner.position.set(humans[2].drawX,.017,humans[2].drawZ);
  roller.visible=corner.visible=!showcase&&g.screen!==null&&g.team===0&&g.mode!=='over';
  if(!showcase){
   // Round 9c: draw the ball in the hands (hooper-rig ballOverride); blend out over ~.1 s after release/pass.
   let ov=null;for(let i=0;i<10;i++)if(humans[i].ballOverride){ov=humans[i].ballOverride;break;}
   const bc=ballCarry;
   if(g.motionV6&&(g.charge?.linkedGather||g.charge?.linkedFinish||g.charge?.linkedJumper||g.flight?.motionLinked)){bc.w=bc.x=bc.y=bc.z=0;ball.position.set(b.x,b.y,b.z);}
   else if(ov){bc.w=Math.min(1,bc.w+dt/.1);const x=mix(b.x+bc.x,ov.x,bc.w),y=mix(b.y+bc.y,ov.y,bc.w),z=mix(b.z+bc.z,ov.z,bc.w);bc.x=x-b.x;bc.y=y-b.y;bc.z=z-b.z;ball.position.set(x,y,z);}
   else{
    // round 18: the frame the hands let go, carry on from where the ball was drawn (plus its launch velocity), so a
    // shot that starts from the drawn hand position has no offset to bleed off and nothing pops
    if(bc.w>0&&renderedBall){const fb=(g.flight??g.match?.freeThrows?.flight)?.body,ddt=Math.min(dt,.05);bc.x=renderedBall.x+(fb?fb.vx*ddt:0)-b.x;bc.y=renderedBall.y+(fb?fb.vy*ddt:0)-b.y;bc.z=renderedBall.z+(fb?fb.vz*ddt:0)-b.z;}
    bc.w=0;const k=Math.exp(-dt/.09);bc.x*=k;bc.y*=k;bc.z*=k;ball.position.set(b.x+bc.x,Math.max(BALL_RADIUS,b.y+bc.y),b.z+bc.z);}
  }
 const motionShot=g.flight??g.match?.freeThrows?.flight;
 const hotOwner=burningOwner(g,showcase),hot=hotOwner!==null;
 ball.material.emissive.setHex(hot?0xff4b09:0);
 ball.material.emissiveIntensity=hot?.47+.09*Math.sin(g.time*18):0;
 const body=motionShot?.body??g.loose;
 const spin=bodySpinStep(body,dt,physicalSpin)??spinFromTravel(cut||sample?.cut?null:renderedBall,ball.position,dt,!!motionShot);
 spinAxis.set(spin.x,spin.y,spin.z);
 const angle=spinAxis.length();
 if(angle>1e-6)ball.quaternion.premultiply(spinDelta.setFromAxisAngle(spinAxis.multiplyScalar(1/angle),angle)).normalize();
 renderedBall=ball.visible?{x:ball.position.x,y:ball.position.y,z:ball.position.z}:null;
 ballShadow.visible=ball.visible&&Math.abs(ball.position.x)<7.45;
 if(ballShadow.visible){
  const h=ball.position.y,soft=.28+Math.min(.4,h*.12);
  ballShadow.position.set(ball.position.x,.023,ball.position.z);
  ballShadow.scale.set(soft,soft*.75,1);
  ballShadow.material.opacity=.64/(1+.94*h);
 }
 const impulse=netImpulse(motionShot);
 if(impulse>0&&!netSway.on)netSway={on:true,t:0,far:!!motionShot?.far};
 if(netSway.on){netSway.t+=Math.min(dt,.05);if(netSway.t>1.7&&!impulse)netSway.on=false;}
 const swT=netSway.on?netSway.t:null;
 updateNet(hoop.net,hoop.rest,netSway.far?0:impulse,netSway.far?null:swT);
 updateNet(farNet,hoop.rest,netSway.far?impulse:0,netSway.far?swT:null);
  const pan=clamp(b.z+1.65,-3.8,5.2);
  const toX=clamp(b.x*.32,-1.9,1.7);
  const vf=g.match&&!showcase&&!angleMode?broadcastFov(camera.aspect):camera.aspect<1?72:51;
  if(camera.fov!==vf){camera.fov=vf;camera.updateProjectionMatrix();}
  if(shotPreview){
   const a=humans[0],shoot=showPose==='shot',portrait=canvas.clientWidth<canvas.clientHeight;
   const dist=portrait?5.25:4.62,blend=cut?1:1-Math.exp(-9*dt);
   camP.lerp(V(a.drawX+dist,1.89,a.drawZ+(shoot?-.95:1.52)),blend);
   camT.lerp(V(a.drawX*.84,shoot?1.26:1.67,a.drawZ-(shoot?.38:.39)),blend);
  }else if(motionPreview){
   turntable+=dt;const a=humans[0],portrait=canvas.clientWidth<canvas.clientHeight;
   const ease=sample.cut?1:1-Math.exp(-11*dt), x=portrait?4.07:3.43;
   // Read both shoes and shoulders on a defensive reversal; the old
   // side-on sprint view hid the far foot behind the near one.
   const guarding=showPose==='defense';
   camP.lerp(V(a.drawX+(guarding?x*.83:x*.93),guarding?1.72:1.54,a.drawZ+(guarding?-2.42:-1.33)),ease);
   camT.lerp(V(a.drawX,.99,a.drawZ),ease);
  }else if(showcase){turntable+=dt;let a=humans[0];if(showPose==='stance')a.root.rotation.y=Math.PI+Math.sin(turntable*.57)*.81;camP.lerp(V(a.drawX+(showPose==='stance'?.68:1.25),1.53,a.drawZ-(showPose==='stance'?2.78:3.12)),1-Math.exp(-9*dt));camT.lerp(V(a.drawX,.98,a.drawZ),1-Math.exp(-9*dt));}
  else if(g.drill){
   const m=humans[0],moving=g.mode==='live',lookX=m.drawX*.78,lookZ=m.drawZ;
   const follow=1-Math.exp(-3.8*dt);
   // Keep the broadcast sideline fixed while reframing the feet and release.
   const portrait=camera.aspect<1;
   camP.lerp(V(portrait?8.55:7.25,portrait?3.49:3.17,lookZ+.83),follow);
   camT.lerp(V(lookX,1.05,moving?lookZ-(portrait?1.27:.82):lookZ-(portrait?1.51:1.16)),follow);
  }
  else if(g.match){
   const portrait=camera.aspect<1, p=g.players[g.handler];
   focusZ=broadcastFocus(focusZ,g,b,dt);
   const focus=clamp(focusZ,-4.8,COURT_MIRROR+4.8);
   const lead=g.mode==='live'||g.mode==='match defense'?clamp(p.vz*.24,-1.32,1.32):0;
   leadZ=mix(leadZ,lead,1-Math.exp(-3.7*dt));
   const aim=clamp(focus+leadZ,-4.85,COURT_MIRROR+4.85);
   if(angleMode){
    camP.lerp(V(8.4,5.30,focus+(portrait?6.9:5.45)),f);
    camT.lerp(V(toX,1.12,aim),f);
   }else{
    // Round 11: steady v2-style broadcast camera (fixed height/pitch, dead zone, damped, clamped to the court).
    broadcast=steadyCamera(broadcast,g,b,dt,camera.aspect);
    const eye=broadcast.eye,look=broadcast.look;
    camP.set(eye.x,eye.y,eye.z);camT.set(look.x,look.y,look.z);
   }
  }
  else if(angleMode){camP.lerp(V(target.x*.21,5.28,8.7+pan*.28),f);camT.lerp(V(toX,1.0,-2.06+pan*.48),f);}
  else{camP.lerp(V(11.35+toX*.26,5.82,1.82+pan*.74),f);camT.lerp(V(-.24+toX*.70,1.03,-1.69+pan*.65),f);}
  {const Q=QACAM||(typeof window!=="undefined"&&window.__qacam);if(Q){camP.set(Q[0],Q[1],Q[2]);camT.set(Q[3],Q[4],Q[5]);}}
  camera.position.copy(camP);camera.lookAt(camT);
  // Unshift before projecting the current possession into CSS coordinates.
  // The same correction is used by rendering and pickTeammate.
  if(camera.view?.enabled)camera.clearViewOffset();
  if(touch&&sightControls.length&&g.match&&!showcase&&!angleMode&&
    ['live','match defense','team pass','shot','rebound'].includes(g.mode)&&!QACAM&&!window.__qacam){
   camera.updateMatrixWorld();
   const project=(x,y,z,rx,ry,weight,rim=false)=>{
    const v=projectSight.set(x,y,z).project(camera);
    return {x:.5+v.x*.5,y:.5-v.y*.5,rx,ry,weight,rim};
   };
   const subjects=[project(ball.position.x,ball.position.y,ball.position.z,.009,.021,1.25)];
   const addPlayer=(i,weight=1)=>{
    const p=g.players[i],r=humans[i]?.root?.position;if(!p||!r)return;
    subjects.push(project(r.x,.07+r.y,r.z,.018,.023,weight),
     project(r.x,1.07+r.y,r.z,.022,.028,weight),
     project(r.x,1.84+r.y,r.z,.014,.023,weight*.7));
   };
   addPlayer(g.handler);
   const p=g.players[g.handler],first=g.team===0?5:0;
   if(p&&['live','match defense','team pass'].includes(g.mode)){
    // Consider the nearest contest without giving a more distant player
    // control of framing. The continuous weight avoids switching jolts.
    for(let i=first;i<first+5;i++){
     const d=g.players[i],gap=Math.hypot(d.x-p.x,d.z-p.z);
     const weight=Math.max(0,Math.min(1,(2.2-gap)/1.2));
     if(weight>.025)addPlayer(i,weight*.82);
    }
   }
   const far=g.flight?g.flight.far:g.team===1;
   const rimZ=far?COURT_MIRROR+5.25:-5.25;
   const hoop=[project(0,3.05,rimZ,.016,.023,0,true),project(0,3.7,rimZ,.014,.022,0,true)];
   // On the phone the clock and player cue can overlap the basket during
   // a paint finish. Include the rim in the overlay test before takeoff.
   const near=g.motionV6&&p&&Math.hypot(p.x,p.z-rimZ)<4.7;
   if(near||g.flight?.dunk)subjects.push({...hoop[0],weight:2.8});
   sightOffset=followCourtReadable(sightOffset,courtReadableTarget(subjects,hoop,sightControls,sightOffset),dt);
   if(window.playNowQA)lastSight={offset:sightOffset,subjects,hoop,boxes:sightControls};
  }else{
   sightOffset=paused||!sightControls.length||angleMode?{x:0,y:0}:followCourtReadable(sightOffset,{x:0,y:0},dt);
   lastSight=null;
  }
  if(Math.abs(sightOffset.x)+Math.abs(sightOffset.y)>.0001){
   const w=camera.aspect;camera.setViewOffset(w,1,-sightOffset.x*w,-sightOffset.y,w,1);
  }
  if(typeof window!=="undefined"&&window.__rrCamOn)window.__rrCamNow=[camP.x,camP.y,camP.z,camT.x,camT.y,camT.z,camera.fov,camera.zoom]; // round 16 QA: camera log
  flames.draw(b,camera,g.time,hot,g.flight?.body??g.players[hotOwner],g.match?.fire?.at??-10);
  renderer.render(scene,camera);
 }
 function pickTeammate(g,clientX,clientY){
  const r=canvas.getBoundingClientRect(),x=clientX-r.left,y=clientY-r.top;
  if(x<0||y<0||x>r.width||y>r.height)return null;
  let picked=null,rank=Infinity;
  for(let i=0;i<5;i++){
   if(i===g.handler)continue;
   const a=humans[i];if(a.drawX==null||!a.root.visible)continue;
   const c=V(a.drawX,.98+g.players[i].jump,a.drawZ).project(camera);
   const head=V(a.drawX,1.87+g.players[i].jump,a.drawZ).project(camera);
   const px=(c.x*.5+.5)*r.width,py=(.5-c.y*.5)*r.height;
   if(c.z< -1||c.z>1||px<0||px>r.width||py<0||py>r.height)continue;
   const distance=Math.hypot(px-x,py-y);
   const radius=clamp(Math.abs(c.y-head.y)*r.height*.68,21,43);
   const score=distance/radius+c.z*.045;
   if(distance<=radius&&score<rank){rank=score;picked=i;}
  }
  return picked;
 }
 return {setSightControls(boxes){sightControls=boxes;},qaSight(){return lastSight;},qaHands(i){
  return humans[i]?.hooper?.st?.armRig?.sides?.map(S=>({side:S.sg,world:S.mid?.getWorldPosition(new T.Vector3()).toArray()}));
 },qaBall(){const v=ball.position.clone().project(camera);return {x:(v.x+1)/2,y:(1-v.y)/2,vis:ball.visible,w:[ball.position.x,ball.position.y,ball.position.z]};},draw,resize,reset,pickTeammate,renderer,batched,setBudget(level){if(quality!==level){quality=level;setPlayerEnv(level>=1?null:envTex);resize();}},setShowcase(x){showcase=x;turntable=0;showPose='stance';walkthrough=null;compareMotion=false;needsResize=true;if(!x){reference=false;setBenchmarkSkin(humans[0],true);}},setShowPose(p){rep=null;walkthrough=null;lastMovementStage='';showPose=p;turntable=0;needsResize=true;},
 toggleMovementCompare(){compareMotion=!compareMotion;walkthrough=null;rep=null;lastMovementStage='';return compareMotion;},get movementStage(){return lastMovementStage;},
 compareBase(){if(!humans[0].skin)return null;reference=!reference;setBenchmarkSkin(humans[0],!reference);needsResize=true;return reference;},
 get benchmark(){return humans[0].skin?.triangles??0;},toggleCamera(){angleMode=1-angleMode;broadcast=null;needsResize=true;return angleMode?'BASELINE':'BROADCAST';},screenAxes(){
  const f=V();camera.getWorldDirection(f);f.y=0;f.normalize();return {r:V(-f.z,0,f.x),f};
 }};
}
