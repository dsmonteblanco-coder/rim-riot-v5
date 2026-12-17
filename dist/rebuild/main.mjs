import * as T from '../vendor/three.module.min.js';
import {createCourt,createBall} from './court.mjs';
import {createGuard,tickGuard,demoInput,STEP,RIM} from './core.mjs';
import {solvePose} from './pose.mjs';
import {createFigure} from './figure.mjs';

const $=id=>document.getElementById(id);
const PHASE={drive:'Drive',plant:'Plant',crossover:'Crossover',gather:'Gather',jump:'Rise',release:'Release',land:'Land',recovery:'Recovery'};
const keys=new Set(),pressed={sprint:false,crossover:false,shoot:false},queued={crossover:false,shoot:false},thumb={id:null,x:0,y:0},stick=$('stick');
let canvas,view,figure,ball,shadow,ballShadow,rep,pose,mode='ready',acc=0,last=0,slow=false,side=1,lastBall,cameraZ=0,inspect=false;
const stat=(v,sub)=>{$('phase').textContent=v;$('mode').textContent=sub;};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(v,a,b)=>v+(a-v)*b;
function floorShadow(scene,sx,sz,opacity){
 const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,31);
 g.addColorStop(0,'#100c09');g.addColorStop(.76,'#100c0940');g.addColorStop(1,'#100c0900');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
 const s=new T.Mesh(new T.PlaneGeometry(sx,sz),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}));
 s.rotation.x=-Math.PI/2;s.position.y=.036;scene.add(s);return s;
}
function clear(){
 keys.clear();for(const k of Object.keys(pressed))pressed[k]=false;queued.crossover=queued.shoot=false;
 thumb.id=null;thumb.x=thumb.y=0;stick.querySelector('i').style.transform='';
}
function start(which='replay'){
 clear();rep=createGuard({side});pose=solvePose(rep);lastBall=null;
 acc=0;last=0;slow=false;cameraZ=rep.body.z;mode=which;
 $('slow').setAttribute('aria-pressed','false');$('intro').hidden=$('finish').hidden=true;
 $('replayTools').hidden=false;$('slow').hidden=which!=='replay';$('controls').hidden=which!=='practice';$('hint').hidden=which!=='practice';
 $('hint').textContent='Move, then Cross and Shoot. Keyboard: WASD · Shift · F · Space';
 stat('Drive',which==='replay'?'Movement replay':'Practice');
}
function result(){
 mode='over';$('finish').hidden=false;$('replayTools').hidden=true;
 $('result').textContent=rep.success?'Basket · +2':'Run complete';
 stat('Recovery','Replay complete');
}
function practiceInput(){
 let x=thumb.y,z=thumb.x;
 if(keys.has('KeyW')||keys.has('ArrowRight'))z+=1;
 if(keys.has('KeyS')||keys.has('ArrowLeft'))z-=1;
 if(keys.has('KeyA')||keys.has('ArrowUp'))x+=1;
 if(keys.has('KeyD')||keys.has('ArrowDown'))x-=1;
 const len=Math.max(1,Math.hypot(x,z));
 const input={x:x/len,z:z/len,sprint:pressed.sprint||keys.has('ShiftLeft')||keys.has('ShiftRight'),
 crossover:queued.crossover||pressed.crossover||keys.has('KeyF'),shoot:queued.shoot||pressed.shoot||keys.has('Space'),plant:keys.has('KeyX')};
 queued.crossover=queued.shoot=false;return input;
}
function markThumb(e){
 const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 const x=(e.clientX-cx)/(r.width*.44),y=(cy-e.clientY)/(r.height*.44),len=Math.max(1,Math.hypot(x,y));
 thumb.x=x/len;thumb.y=y/len;stick.querySelector('i').style.transform='translate('+Math.round(thumb.x*r.width*.31)+'px,'+Math.round(-thumb.y*r.height*.31)+'px)';
}
stick.addEventListener('pointerdown',e=>{if(mode!=='practice'||thumb.id!==null)return;thumb.id=e.pointerId;stick.setPointerCapture(e.pointerId);markThumb(e);});
stick.addEventListener('pointermove',e=>{if(e.pointerId===thumb.id)markThumb(e);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,e=>{if(e.pointerId===thumb.id){thumb.id=null;thumb.x=thumb.y=0;stick.querySelector('i').style.transform='';}});
for(const b of document.querySelectorAll('[data-action]')){
 let id=null;const k=b.dataset.action;
 b.addEventListener('pointerdown',e=>{if(mode!=='practice'||id!==null)return;e.preventDefault();id=e.pointerId;b.setPointerCapture(id);pressed[k]=true;if(k in queued)queued[k]=true;});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{if(e.pointerId===id){id=null;pressed[k]=false;}});
}
const activeKeys=new Set(['KeyW','KeyS','KeyD','KeyA','ShiftLeft','ShiftRight','KeyF','Space','KeyX','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
addEventListener('keydown',e=>{if(mode!=='practice'||!activeKeys.has(e.code))return;e.preventDefault();if(!keys.has(e.code)){if(e.code==='KeyF')queued.crossover=true;if(e.code==='Space')queued.shoot=true;}keys.add(e.code);});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',clear);
document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();last=acc=0;}});
$('watch').addEventListener('click',()=>start());$('play').addEventListener('click',()=>start('practice'));$('again').addEventListener('click',()=>start());
$('tryAfter').addEventListener('click',()=>start('practice'));
$('mirror').addEventListener('click',()=>{side*=-1;start();});
$('reset').addEventListener('click',()=>start(mode==='practice'?'practice':'replay'));
$('slow').addEventListener('click',()=>{slow=!slow;$('slow').setAttribute('aria-pressed',String(slow));});
function frame(ms){
 const dt=last?Math.min(.075,Math.max(0,(ms-last)/1000)):0;last=ms;
 if(mode==='practice'||mode==='replay'){
  acc+=dt*(slow?.5:1);
  while(acc>=STEP){
   tickGuard(rep,mode==='replay'?demoInput(rep):practiceInput());
   pose=solvePose(rep,pose);
   acc-=STEP;
   if(mode==='replay'&&rep.done){result();break;}
  }
  if(mode==='practice'&&rep.done){
   $('hint').textContent=rep.success?'Basket. Tap Restart for another rep.':'Tap Restart to return to the approach.';
  }
  if(mode!=='over')stat(PHASE[rep.phase]??rep.phase,mode==='replay'?'Movement replay':'Practice');
 }
 if(pose)figure.apply(pose);
 const p=rep.body,b=rep.ball;
 ball.position.set(b.x,b.y,b.z);
 if(lastBall){
  const dx=b.x-lastBall.x,dz=b.z-lastBall.z,span=Math.hypot(dx,dz);
  if(span>1e-4&&span<.38)ball.rotateOnWorldAxis(new T.Vector3(dz,0,-dx).normalize(),span/.12*.72);
 }
 lastBall={x:b.x,z:b.z};
 shadow.position.x=p.x;shadow.position.z=p.z;shadow.material.opacity=clamp(.53-p.y*.47,.20,.55);
 ballShadow.position.x=b.x;ballShadow.position.z=b.z;ballShadow.material.opacity=clamp(.48-b.y*.11,.07,.45);
 cameraZ=smooth(cameraZ,p.z,1-Math.exp(-dt*5));
 view.draw(cameraZ,mode==='review'&&inspect?p:null);requestAnimationFrame(frame);
}
try{
 canvas=$('court');view=createCourt(canvas,{rimZ:RIM.z,rimY:RIM.y});figure=await createFigure();view.scene.add(figure.root);
 ball=createBall();view.scene.add(ball);
 shadow=floorShadow(view.scene,.94,.72,.5);ballShadow=floorShadow(view.scene,.43,.40,.25);
 rep=createGuard({side});pose=solvePose(rep);
 $('watch').disabled=$('play').disabled=false;
 $('load').textContent='Replay starts on your tap. Landscape gives the widest view.';
 const qa=new URLSearchParams(globalThis.location?.search??'');
 if(qa.has('qa')&&qa.has('frame')){
   inspect=qa.has('close');
   if(qa.get('side')==='left')side=-1;
   start();const n=clamp(Math.floor(Number(qa.get('frame'))||0),0,360);
   for(let i=0;i<n;i++){tickGuard(rep,demoInput(rep));pose=solvePose(rep,pose);}
   mode='review';cameraZ=rep.body.z;
   stat(PHASE[rep.phase]??rep.phase,'Paused frame '+n);
 }else stat('Ready','Single-player prototype');
 requestAnimationFrame(frame);
}catch(error){console.error(error);stat('Court unavailable','Use the current 5-on-5 build');$('load').textContent='The test court could not start in this browser.';}
