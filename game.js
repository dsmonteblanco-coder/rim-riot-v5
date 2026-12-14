import {createScene} from './scene.mjs';
import {newGame,readShot,shootingDown,shootingUp,cancelShot,moveAction,tick,clamp,STEP,say} from './rules.mjs';

const $=id=>document.getElementById(id);
const canvas=$('court'),menu=$('overlay'),primary=$('primary'),practice=$('practice');
const stick=$('stick'),shot=$('shot'),boost=$('boost'),cross=$('move'),keyset=new Set();
const shotText=shot.querySelector('b'), shotHint=shot.querySelector('small');
let view,g=newGame(),state='menu',acc=0,last=0,stickId=null,sx=0,sy=0,touchBoost=false,shotId=null,shotOwned=false;
let soundOn=false,audio=null,rendered=0;
const sample={frames:0,step:0,ms:0};
const raf=(fn)=>requestAnimationFrame(fn);
function sound(kind){
 if(!soundOn||!audio||audio.state!=='running')return;
 const start=audio.currentTime;
 const pop=(hz,delay,duration,gain,type='sine')=>{
  const o=audio.createOscillator(),a=audio.createGain();o.type=type;
  o.frequency.setValueAtTime(hz,start+delay);o.frequency.exponentialRampToValueAtTime(hz*.61,start+delay+duration);
  a.gain.setValueAtTime(.001,start+delay);a.gain.linearRampToValueAtTime(gain,start+delay+.009);
  a.gain.exponentialRampToValueAtTime(.001,start+delay+duration);
  o.connect(a).connect(audio.destination);o.start(start+delay);o.stop(start+delay+duration+.01);
 };
 if(kind==='make'){pop(430,0,.24,.047,'triangle');pop(680,.08,.24,.038,'triangle');}
 if(kind==='miss')pop(112,0,.105,.045,'triangle');
 if(kind==='shot')pop(190,0,.075,.06,'triangle');
 if(kind==='bounce')pop(92,0,.068,.016);
 if(kind==='horn'){pop(180,0,.23,.037,'square');}
 if(kind==='cross'||kind==='steal')pop(92,0,.11,.045,'triangle');
}
function updateSound(){
 $('sound').setAttribute('aria-pressed',String(soundOn));
 $('sound').setAttribute('aria-label',soundOn?'Mute audio':'Enable audio');
}
$('sound').addEventListener('click',()=>{
 soundOn=!soundOn;
 if(soundOn){
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C){soundOn=false;updateSound();return;}
  if(!audio)audio=new C();
  audio.resume().catch(()=>{soundOn=false;updateSound();});
 }
 updateSound();
});
function updateMode(){
 const isPlaying=state==='playing', defending=g.team===1&&!g.practice;
 $('actions').hidden=!isPlaying;stick.hidden=!isPlaying;$('pause').hidden=!isPlaying;
 $('camera').hidden=!isPlaying;$('sound').hidden=!isPlaying;
 $('modeLabel').textContent=g.practice?'PRACTICE':'1 ON 1';
 $('home').textContent=g.score[0];$('away').textContent=g.practice?'–':g.score[1];
 const secs=Math.ceil(g.clock);
 $('clock').textContent=g.practice?'∞':String(secs).padStart(2,'0');
 $('clock').classList.toggle('urgent',!g.practice&&secs<=4);
 shotText.textContent=defending?'CONTEST':'SHOOT';shotHint.textContent=defending?'TAP TO JUMP':'HOLD · RELEASE';
 cross.querySelector('b').textContent=defending?'STEAL':'CROSS';
 shot.setAttribute('aria-label',defending?'Contest shot':'Hold and release to shoot');
 $('possession').textContent=defending?'FORGE BALL':'YOUR BALL';
 const look=readShot(g,0);
 if(g.mode==='dead'){$('read').textContent='CHECK BALL';}
 else if(defending){$('read').textContent=g.charge?.i===1?'CONTEST NOW':'STAY BETWEEN BALL AND RIM';}
 else $('read').textContent=look.contest<.14?'OPEN':look.contest<.46?'LIGHT PRESSURE':'CREATE SPACE';
 const c=g.charge?.i===0?g.charge:null;
 const meter=$('meter'); meter.hidden=!c||!isPlaying;
 if(c){
  const u=clamp(c.t/1.1,0,1)*100,l=c.look;
  const left=(l.target-look.width)/1.1*100,width=look.width*2/1.1*100;
  $('window').style.left=left+'%';$('window').style.width=width+'%';
  $('needle').style.left=u+'%';$('fill').style.width=u+'%';
 }
 const call=$('call'),f=g.feedback,on=isPlaying&&f&&g.time<f.end;
 call.className='call'+(on?' on '+f.tone:'');
 if(on&&call.dataset.id!==String(f.id)){call.dataset.id=String(f.id);$('callMain').textContent=f.title;$('callSub').textContent=f.sub;}
}
function intro(kind){
 state=kind;
 menu.hidden=false;
 inspect.hidden=true;
 const title=$('title');
 if(kind==='pause'){
  title.textContent='PAUSED';$('lead').textContent='Take a breath or go straight back to the court.';
  primary.textContent='RESUME';practice.textContent='NEW GAME';
 }else if(kind==='over'){
  title.textContent=g.winner===0?'YOU WIN.':'FORGE WINS.';
  $('lead').textContent=`VOLT ${g.score[0]} · ${g.score[1]} FORGE. First to 11 takes the run.`;
  primary.textContent='REMATCH';practice.textContent='SHOOTAROUND';
 }
 if(primary.disabled===false)primary.focus({preventScroll:true});
}
function clearInput(){
 keyset.clear();stickId=null;sx=sy=0;touchBoost=false;shotId=null;shotOwned=false;
 for(const b of [boost,shot])b.classList.remove('down');
 stick.style.setProperty('--x','0px');stick.style.setProperty('--y','0px');
 cancelShot(g);
}
function start(free){
 clearInput();g=newGame(free);view.reset();state='playing';menu.hidden=true;acc=0;
 say(g,free?'SHOOTAROUND':'CHECK BALL',free?'HOLD SHOOT · RELEASE IN GREEN':'FIRST TO 11 · MAKE OR MISS, POSSESSION SWITCHES','good');
 updateMode();
}
function togglePause(){
 if(state==='playing'){clearInput();intro('pause');}
 else if(state==='pause'){state='playing';menu.hidden=true;acc=0;last=0;}
 updateMode();
}
primary.addEventListener('click',()=>state==='pause'?togglePause():start(false));
practice.addEventListener('click',()=>start(state!=='pause'));
const inspect=$('inspect'), inspectBack=$('inspectBack');
inspect.addEventListener('click',()=>{clearInput();state='inspect';menu.hidden=true;inspectBack.hidden=false;view.reset();updateMode();});
inspectBack.addEventListener('click',()=>{state='menu';menu.hidden=false;inspectBack.hidden=true;view.reset();updateMode();});

$('pause').addEventListener('click',togglePause);
$('camera').addEventListener('click',()=>{const which=view.setCamera();say(g,which,'CAMERA');});
const safeCap=(el,e)=>{try{el.setPointerCapture(e.pointerId)}catch{}};
const stickMove=e=>{
 const b=stick.getBoundingClientRect(),ax=e.clientX-(b.left+b.width*.5),ay=e.clientY-(b.top+b.height*.5);
 const radius=b.width*.38,mag=Math.hypot(ax,ay),p=mag>radius?radius/mag:1;
 const m=clamp((mag/radius-.10)/.90,0,1);
 sx=ax/(mag||1)*m;sy=ay/(mag||1)*m;
 stick.style.setProperty('--x',Math.round(ax*p)+'px');stick.style.setProperty('--y',Math.round(ay*p)+'px');
};
stick.addEventListener('pointerdown',e=>{if(state!=='playing'||stickId!==null)return;e.preventDefault();stickId=e.pointerId;safeCap(stick,e);stickMove(e);});
stick.addEventListener('pointermove',e=>{if(e.pointerId===stickId)stickMove(e);});
for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,e=>{if(e.pointerId!==stickId)return;stickId=null;sx=sy=0;stick.style.setProperty('--x','0px');stick.style.setProperty('--y','0px');});
boost.addEventListener('pointerdown',e=>{if(state!=='playing')return;e.preventDefault();safeCap(boost,e);touchBoost=true;boost.classList.add('down');});
for(const event of ['pointerup','pointercancel','lostpointercapture'])boost.addEventListener(event,()=>{touchBoost=false;boost.classList.remove('down');});
cross.addEventListener('pointerdown',e=>{if(state==='playing'){e.preventDefault();moveAction(g);}});
shot.addEventListener('pointerdown',e=>{if(state!=='playing'||shotId!==null)return;e.preventDefault();shotId=e.pointerId;safeCap(shot,e);shot.classList.add('down');shootingDown(g);});
for(const event of ['pointerup','pointercancel','lostpointercapture'])shot.addEventListener(event,e=>{if(e.pointerId!==shotId)return;shotId=null;shot.classList.remove('down');if(event==='pointerup')shootingUp(g);else cancelShot(g);});
const movementKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight','KeyE','Escape','KeyC']);
addEventListener('keydown',e=>{
 if(!movementKeys.has(e.code))return;
 if(state==='menu'||state==='over'||state==='inspect')return;
 e.preventDefault();if(e.repeat)return;
 if(e.code==='Escape'){togglePause();return;}
 if(state!=='playing')return;
 keyset.add(e.code);
 if(e.code==='Space'&&!shotOwned){shotOwned=true;shootingDown(g);}
 if(e.code==='KeyE')moveAction(g);
 if(e.code==='KeyC')say(g,view.setCamera(),'CAMERA');
});
addEventListener('keyup',e=>{
 keyset.delete(e.code);
 if(e.code==='Space'&&shotOwned){shotOwned=false;shootingUp(g);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing'){clearInput();intro('pause');updateMode();}last=0;});
addEventListener('blur',()=>{if(state==='playing')clearInput();});
function inputs(){
 let x=sx+Number(keyset.has('KeyD')||keyset.has('ArrowRight'))-Number(keyset.has('KeyA')||keyset.has('ArrowLeft'));
 let y=sy+Number(keyset.has('KeyS')||keyset.has('ArrowDown'))-Number(keyset.has('KeyW')||keyset.has('ArrowUp'));
 const m=Math.max(1,Math.hypot(x,y));x/=m;y/=m;
 const {r,f}=view.screenAxes();
 return {x:r.x*x-f.x*y,z:r.z*x-f.z*y,boost:touchBoost||keyset.has('ShiftLeft')||keyset.has('ShiftRight')};
}
let lastBounce=0;
function frame(ts){
 raf(frame);
 const elapsed=last?Math.max(0,(ts-last)/1000):0;last=ts;
 const dt=Math.min(.075,elapsed);
 if(document.hidden)return;
 if(state==='playing'){
  acc+=dt;
  const i=inputs();
  while(acc>=STEP){tick(g,STEP,i);acc-=STEP;sample.step++;}
  for(const e of g.events)sound(e);g.events.length=0;
  if(g.mode==='live'&&!g.charge&&g.time-lastBounce>.49){lastBounce=g.time;sound('bounce');}
  if(g.mode==='over'){clearInput();intro('over');}
 }
 sample.frames++;sample.ms+=elapsed*1000;view.draw(g,dt,state==='menu',state==='inspect');
 if(++rendered%3===0||g.charge)updateMode();
}
function unavailable(){
 primary.disabled=true;practice.disabled=true;
 primary.textContent='3D COURT UNAVAILABLE';$('lead').textContent='This browser couldn’t start the 3D court. Try opening the link directly in Safari.';
}
try{
 view=createScene(canvas);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();clearInput();menu.hidden=false;state='lost';unavailable();});
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
 primary.disabled=false;practice.disabled=false;primary.textContent='PLAY 1 ON 1';practice.textContent='SHOOTAROUND';
 updateSound();updateMode();raf(frame);
 if(new URLSearchParams(location.search).has('qa'))window.foundryQA={snapshot:()=>({state,mode:g.mode,team:g.team,score:[...g.score],charge:g.charge?.t??null,clock:g.clock,players:g.players.map(({x,z})=>({x,z})),render:{...sample,draws:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles}})};
}catch(e){console.error('Court initialization failed',e);unavailable();}
