import {beginFinishPractice} from './finish-practice.mjs';
import {beginMotionPossession,motionPossessionInput} from './motion-possession.mjs';
import {hooperReady} from './hooper-rig.mjs';
import {beginGuardRep,guardRepInput} from './guard-rep.mjs';
import {installMenu,teamLabels} from './v2-menu.mjs';
import {bindPressAction,bindSwipeAction} from './press-action.mjs';
import {beginPossessionReplay,possessionInput} from './possession-replay.mjs';
import {hideMeterForTap} from './pump-fake.mjs';
import {armFireAudio,playFireAudio} from './on-fire-audio.mjs';
import {showShotMeter,bonus} from './foul-rules.mjs';
import {periodLabel,clockLabel} from './game-clock.mjs';
import {frameDelta,captureFrame,makeBudget,observeFrame,resetBudgetWindow} from './frame-flow.mjs';
import {beginContactRep} from './contact-rep.mjs';
import {beginChain,chainInput} from './chain-benchmark.mjs';
import {startThumb,moveThumb,sampleThumb} from './thumb-stick.mjs';
import {actionDock,dockOcclusion,bindHoldEnd,bindPortraitPause} from './touch-layout.mjs';
import {controlBounds} from './court-readable.mjs';
import {beginDrill,drillInput} from './drive-benchmark.mjs';
import {createScene} from './scene.mjs';
import {swipeMove} from './dribble-moves.mjs';
import {newGame,ROSTER,STEP,clamp,tick,ballAt,say,shootingDown,shootingUp,cancelShot,readShot,quickStop,driveFinish,dribbleMove,stealBall,startDefense,startMatch,passBest,resumePeriod,releaseShootInput,switchDefender,finishKind,airFinishAvailable} from './rules.mjs';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const motionV6=!['classic','linked'].includes(query.get('motion'));
const pilotRequested=query.get('player')==='pilot';
const captureRequested=new URLSearchParams(location.search).get('take')==='cmu';
const rebuildRequested=new URLSearchParams(location.search).get('rebuild')==='1';
let captureReady=false,rebuildReady=false;
const activeBodyLabel=()=>rebuildRequested?'Mercer · rebuilt body':pilotRequested?'Mercer · pilot body':'Mercer · current body';
const court=$('court'),menu=$('overlay'),main=$('primary'),restart=$('restart'),control=$('actions'),stick=$('stick'),shot=$('shot'),sprint=$('sprint');
const keys=new Set(),label=shot.querySelector('b'),hint=shot.querySelector('small');
let heldShot=null,showPose='stance',previousBody=false,lastRun=[null,false];
let slow=false,courtTap=null,previous=null,lastFire=0,audioPlayed=0;
const MOVE_LABEL={cross:'CROSSOVER',btl:'BETWEEN THE LEGS',btb:'BEHIND THE BACK',hesi:'HESITATION',spin:'SPIN MOVE',stepback:'STEP-BACK'};
const QASLOW=+((typeof location!=="undefined"&&location.search.match(/[?&]qaslow=([0-9.]+)/))||[0,1])[1]||1; // QA only: slow time for capture strips
const budget=makeBudget();
let cancelSwipe=()=>{};
let g=newGame(),view=null,state='menu',coverage='drop',thumb=null,sprintFinger=null,shotFinger=null,boost=false,last=0,carry=0,drawn=0,lastCall=0,currentMessage='';
function title(t,sub){$('title').textContent=t;$('lead').textContent=sub;}
function clear(){
 cancelSwipe();courtTap=null;keys.clear();endThumb();sprintFinger=null;shotFinger=null;boost=false;
 shot.classList.remove('down');sprint.classList.remove('down');
 if(heldShot){cancelShot(g,heldShot.charge);heldShot=null;}
}
function menuState(kind){
 view?.setShowcase(false);
 clear();resetBudgetWindow(budget);state=kind;menu.hidden=false;
 const continuing=kind==='pause'||kind==='period';
 const report=$('quarterReport');report.hidden=!(g.period&&(kind==='period'||kind==='over'));
 if(!report.hidden){report.textContent='';let a=[0,0];for(const row of g.period.lines){
  const b=document.createElement('li');b.textContent=periodLabel(row.number)+'  '+(row.score[0]-a[0])+'–'+(row.score[1]-a[1]);report.append(b);a=row.score;
 }}
 $('training').hidden=continuing||kind==='over';
 for(const id of ['defenseRep','contactRep','possessionReplay','motionPossession','coverage','miss','watchGuard','watchChain','watchDrive','tryDrive','watchLegacy','lengthRow'])$(id).hidden=continuing;
 restart.hidden=kind!=='pause'&&kind!=='over';
 restart.textContent='MENU';
 const compare=$('compareRun');
 compare.hidden=!(kind==='over'&&g.drill?.guardRep&&(rebuildRequested||captureRequested));
 if(!compare.hidden){
  const side=g.drill.side<0?'&side=left':'';
  compare.href=`./?view=guard&player=pilot&${rebuildRequested?'take=cmu':'rebuild=1'}${side}`;
  compare.textContent=rebuildRequested?'WATCH PREVIOUS':'WATCH REBUILD';
 }
 if(kind==='pause'){title('PAUSED','Resume or start another possession.');main.textContent='RESUME';}
 else if(kind==='period'){
  {const [h,a]=teamLabels();title(g.last,h+' '+g.score[0]+' · '+a+' '+g.score[1]);}
  main.textContent='START '+periodLabel(g.period.n+1);
 }
 else if(kind==='over'){
  {const [h,a]=teamLabels();title(g.last,(g.feedback?.sub||'Change the defense and run it again.').replace(/\bVolt\b/g,h).replace(/\bForge\b/g,a));}
  main.textContent=g.period?'PLAY AGAIN':'RUN IT AGAIN';
 }
 else{title('PLAY NOW','Four quarters of 5-on-5. Aim the left stick and tap Pass.');main.textContent='PLAY 5 ON 5';}
 update();
}
function start(drill=null,defense=false){
 lastRun=[drill,defense];
 view?.setShowcase(false);
 slow=drill==='guard';$('slowMo').setAttribute('aria-pressed',String(slow));
 clear();resetBudgetWindow(budget);lastFire=0;audioPlayed=0;armFireAudio();g=newGame(coverage,drill?/[?&]qamiss=1/.test(location.search):$('forceMiss').checked,drill&&drill!=='manual'?()=>.45:Math.random);g.motionV6=motionV6&&(!drill||drill==='possession'||drill==='motion-possession'||drill==='finish-practice'||drill==='guard');if(defense)startDefense(g);else if(drill==='possession')beginPossessionReplay(g);else if(drill==='motion-possession')beginMotionPossession(g,query.get('side')==='left'?-1:1);else if(drill==='contact')beginContactRep(g);else if(drill==='finish-practice')beginFinishPractice(g,query.get('side')==='left'?-1:1);else if(drill==='guard')beginGuardRep(g,new URLSearchParams(location.search).get('side')==='left'?-1:1,query.get('motion')==='linked'||g.motionV6);else if(!drill)startMatch(g,{seconds:Number($('gameLength').value)});if(drill==='chain'){beginChain(g);say(g,'ONE CONTINUOUS DRIVE','Watch the hand change, gather, finish and first recovery step.');}else if(drill&&!['contact','possession','motion-possession','finish-practice','guard'].includes(drill)){beginDrill(g,drill==='manual',drill==='legacy');say(g,drill==='manual'?'YOUR REP':drill==='legacy'?'PREVIOUS STOP':'MOVING PULL-UP',drill==='manual'?'Hold Shoot while driving to gather through the stop.':drill==='legacy'?'Brake first, then gather.':'Gather while the feet are still planting.');}view.reset();carry=0;previous=null;state='play';lastCall=0;menu.hidden=true;update();
}
function pause(){if(state==='showcase'){view?.setShowcase(false);menuState('menu');return;}if(state==='play')menuState('pause');else if(state==='pause'){state='play';menu.hidden=true;last=0;carry=0;previous=null;update();}}
main.addEventListener('click',()=>{
 if(state==='pause'){pause();return;}
 if(state==='period'){
  if(!resumePeriod(g))return;
  state='play';last=0;carry=0;previous=null;view.reset();menu.hidden=true;update();return;
 }
 start(state==='over'&&g.rehearsal?'possession':state==='over'&&!g.period?lastRun[0]:null,state==='over'&&!g.period&&lastRun[1]);
});
$('defenseRep').addEventListener('click',()=>start(null,true));
$('contactRep').addEventListener('click',()=>start('contact'));
$('possessionReplay').addEventListener('click',()=>start('possession'));
$('motionPossession').addEventListener('click',()=>start('motion-possession'));
$('watchGuard').addEventListener('click',()=>start('guard'));
$('watchChain').addEventListener('click',()=>start('chain'));
$('watchDrive').addEventListener('click',()=>start('auto'));
$('tryDrive').addEventListener('click',()=>start('manual'));
$('watchLegacy').addEventListener('click',()=>start('legacy'));
restart.addEventListener('click',()=>menuState('menu'));
$('athleteLook').addEventListener('click',()=>{
 if(!view)return;
 state='showcase';menu.hidden=true;view.setShowcase(true);showPose='run';view.setShowPose(showPose);previousBody=false;slow=false;$('modelSlow').setAttribute('aria-pressed','false');
 $('modelStatus').textContent=activeBodyLabel();
 $('compareModel').setAttribute('aria-pressed','false');
 $('compareMovement').setAttribute('aria-pressed','false');
 for(const el of $('modelTools').querySelectorAll('[data-pose]'))el.setAttribute('aria-pressed',String(el.dataset.pose===showPose));
 update();
});
$('closeLook').addEventListener('click',()=>{view.setShowcase(false);menuState('menu');});
$('compareModel').addEventListener('click',()=>{
 if(state!=='showcase')return;
 const prev=view.compareBase();
 $('modelStatus').textContent=prev===null?'Model loading…':prev?'Comparison body · same uniform':activeBodyLabel();
 $('compareModel').setAttribute('aria-pressed',String(!!prev));
});
$('compareMovement').addEventListener('click',()=>{
 if(state!=='showcase')return;
 previousBody=view.toggleMovementCompare();
 $('compareMovement').setAttribute('aria-pressed',String(previousBody));
 update();
});
$('modelSlow').addEventListener('click',()=>{if(state==='showcase'){slow=!slow;$('modelSlow').setAttribute('aria-pressed',String(slow));}});
for(const b of $('modelTools').querySelectorAll('[data-pose]'))b.addEventListener('click',()=>{
 if(state!=='showcase')return;
 view.setShowPose(showPose=b.dataset.pose);update();
 for(const x of $('modelTools').querySelectorAll('[data-pose]'))x.setAttribute('aria-pressed',String(x===b));
});

$('pause').addEventListener('click',pause);
$('slowMo').addEventListener('click',()=>{slow=!slow;$('slowMo').setAttribute('aria-pressed',String(slow));});
$('camera').addEventListener('click',()=>say(g,view.toggleCamera(),'CAMERA'));
for(const b of $('coverage').querySelectorAll('button')){
 b.addEventListener('click',()=>{
  coverage=b.dataset.mode;
  for(const q of $('coverage').querySelectorAll('button'))q.setAttribute('aria-pressed',String(q===b));
 });
}
const actionViewport=window.visualViewport,sightTouch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
const sightControls=[document.querySelector('.score'),document.querySelector('.status'),$('stick'),$('finish'),$('pass'),$('shot'),$('dribbleMove'),$('steal'),$('sprint'),$('swipezone')];
let sightKey='',sightDirty=true;
function sightControlsDirty(){sightDirty=true;}
if(sightTouch)new ResizeObserver(sightControlsDirty).observe(court);
function placeActionDock(){
 const {bottom,right}=dockOcclusion(document.getElementById('game').getBoundingClientRect(),actionViewport);
 control.style.setProperty('--dock-bottom',bottom+'px');
 control.style.setProperty('--dock-right',right+'px');sightDirty=true;
}
actionViewport?.addEventListener('resize',placeActionDock);
actionViewport?.addEventListener('scroll',placeActionDock);
addEventListener('resize',placeActionDock);
placeActionDock();
const isPlay=()=>state==='play';
function act(name,kind,dir){
 if(!isPlay())return;
 if(name==='finish')driveFinish(g);else if(name==='dribble')dribbleMove(g,kind||'cross',dir??null);else if(name==='steal')stealBall(g);else if(name==='pass')passBest(g,getInput(true));
 update();
}
// Discrete actions use the state on press, not finger-up. Keep a
// keyboard/assistive click path, but don't double-fire pointer clicks.
for(const [id,action] of [['finish','finish'],['dribbleMove','dribble'],['steal','steal'],['pass','pass']]){
 bindPressAction($(id),isPlay,()=>act(action));
}
cancelSwipe=bindSwipeAction($('swipezone'),
 ()=>isPlay()&&control.dataset.side==='offense'&&!$('dribbleMove').disabled,
 (dx,dy,gap)=>act('dribble',swipeMove(dx,dy,gap),dx<0?-1:1));
const cap=(node,pointer)=>{try{node.setPointerCapture(pointer);}catch{}};
// Round 16: block iOS Safari page zoom (double-tap zoom on rapid button taps, pinch). The game scales itself;
// page zoom pushed the joystick off screen and read as the camera "zooming in" on drives and inbounds.
{let lastEnd=0;
 const stop=e=>{if(e.cancelable)e.preventDefault();};
 for(const ev of ['gesturestart','gesturechange','gestureend','dblclick'])document.addEventListener(ev,stop,{passive:false});
 document.addEventListener('touchend',e=>{const now=performance.now();if(now-lastEnd<380&&!e.target.closest?.('select,input,button,.ts-grid'))stop(e);lastEnd=now;},{passive:false});
 document.addEventListener('touchmove',e=>{if(e.touches.length>1)stop(e);},{passive:false});}
function beginHeldShot(source){
 const before=g.charge;
 shootingDown(g,'jumper');
 // Block/rebound buttons act immediately; they never own a later shot.
 if(g.charge&&g.charge!==before)heldShot={source,charge:g.charge,at:performance.now()};
}
function endHeldShot(source,release){
 if(!heldShot||heldShot.source!==source)return;
 const {charge:c,at}=heldShot;heldShot=null;
 if(g.charge!==c)return;
 if(release)releaseShootInput(g,(performance.now()-at)/1000,c);else cancelShot(g,c);
}

function endThumb(pointer=null){
 if(!thumb||(pointer!==null&&thumb.pointer!==pointer))return;
 const id=thumb.pointer;thumb=null;
 if(stick.hasPointerCapture(id))stick.releasePointerCapture(id);
 stick.style.setProperty('--x','0px');stick.style.setProperty('--y','0px');
 stick.classList.remove('engaged');
}
stick.addEventListener('pointerdown',e=>{
 if(!isPlay()||thumb||e.button!==0)return;
 e.preventDefault();
 thumb=startThumb(e.pointerId,e.clientX,e.clientY,stick.getBoundingClientRect().width);
 cap(stick,e.pointerId);
 stick.classList.add('engaged');
});
addEventListener('pointermove',e=>{
 if(!thumb||e.pointerId!==thumb.pointer)return;
 const samples=e.getCoalescedEvents?.();
 const tip=samples?.at(-1)??e;
 const sample=moveThumb(thumb,e.pointerId,tip.clientX,tip.clientY);
 if(!sample)return;
 stick.style.setProperty('--x',sample.knobX+'px');
 stick.style.setProperty('--y',sample.knobY+'px');
});
stick.addEventListener('lostpointercapture',e=>endThumb(e.pointerId));
const checkPortrait=bindPortraitPause(matchMedia('(orientation: portrait) and (pointer: coarse)'),isPlay,pause);
addEventListener('orientationchange',()=>{
 cancelSwipe();resetBudgetWindow(budget);last=0;checkPortrait();
 for(const ms of [120,400,900])setTimeout(()=>dispatchEvent(new Event('resize')),ms); // round 21: iOS reports the new size late
 endThumb();courtTap=null;
 if(sprintFinger!==null)endSprint();
 if(shotFinger!==null)endTouchShot(shotFinger,false);
});
for(const en of ['pointerup','pointercancel']){
 addEventListener(en,e=>endThumb(e.pointerId));
}
function endSprint(){
 sprintFinger=null;boost=false;sprint.classList.remove('down');
}
function endTouchShot(id,release){
 shotFinger=null;shot.classList.remove('down');endHeldShot(id,release);update();
}
bindHoldEnd(window,sprint,()=>sprintFinger,endSprint);
bindHoldEnd(window,shot,()=>shotFinger,endTouchShot);
sprint.addEventListener('pointerdown',e=>{if(isPlay()&&!sprint.disabled&&sprintFinger===null){e.preventDefault();sprintFinger=e.pointerId;cap(sprint,sprintFinger);boost=true;sprint.classList.add('down');}});
shot.addEventListener('pointerdown',e=>{if(isPlay()&&!shot.disabled&&shotFinger===null){e.preventDefault();shotFinger=e.pointerId;cap(shot,e.pointerId);shot.classList.add('down');beginHeldShot(e.pointerId);update();}});
court.addEventListener('pointerdown',e=>{
 if(!isPlay()||!g.match||e.button!==0||g.team!==1||!['match defense','shot','team pass','rebound'].includes(g.mode))return;
 courtTap={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now()};
});
court.addEventListener('pointerup',e=>{
 const hit=courtTap;if(!hit||hit.id!==e.pointerId)return;
 courtTap=null;
 if(!isPlay()||performance.now()-hit.t>420||Math.hypot(hit.x-e.clientX,hit.y-e.clientY)>16)return;
 const receiver=view.pickTeammate(g,e.clientX,e.clientY);
 if(receiver!==null&&switchDefender(g,receiver))update();
});
court.addEventListener('pointercancel',()=>{courtTap=null;});
const valid=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight','KeyV','KeyF','KeyP','Space','Escape','KeyC','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6']);
addEventListener('keydown',e=>{
 if(!valid.has(e.code))return;
 if(e.code==='Escape'&&(state==='play'||state==='pause'||state==='showcase')){e.preventDefault();if(!e.repeat)pause();return;}
 if(!isPlay())return;
 armFireAudio();e.preventDefault();if(e.repeat)return;keys.add(e.code);
 if(e.code==='KeyV')act('finish');{const k=['cross','btl','btb','hesi','spin','stepback'][+e.code.slice(5)-1];if(e.code.startsWith('Digit')&&k)act('dribble',k);}if(e.code==='KeyF')act(g.team===1?'steal':'dribble');
 if(e.code==='KeyP')act('pass');
 if(e.code==='KeyC')say(g,view.toggleCamera(),'CAMERA');
 if(e.code==='Space'){beginHeldShot('keyboard');update();}
});
addEventListener('keyup',e=>{const had=keys.delete(e.code);if(had&&e.code==='Space'&&isPlay()){endHeldShot('keyboard',true);update();}});
addEventListener('blur',()=>{if(isPlay())clear();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&isPlay())menuState('pause');last=0;});
const on=(...c)=>Number(c.some(k=>keys.has(k)));
function getInput(aim=false){
 const [sx,sy]=sampleThumb(thumb,aim);
 const px=sx+on('KeyD','ArrowRight')-on('KeyA','ArrowLeft'),py=sy+on('KeyS','ArrowDown')-on('KeyW','ArrowUp'),n=Math.max(1,Math.hypot(px,py));
 const {r,f}=view.screenAxes();
 return {x:(px*r.x-py*f.x)/n,z:(px*r.z-py*f.z)/n,boost:boost||on('ShiftLeft','ShiftRight')>0,thumb:!!thumb&&!aim};
}
function update(){
 $('modelTools').hidden=state!=='showcase';
 const checkMotion=state==='showcase'&&['run','dribble','defense'].includes(showPose);
 const checkDefense=checkMotion&&showPose==='defense';
 const checkShot=state==='showcase'&&['shot','layup','dunk'].includes(showPose);
 $('compareMovement').hidden=!(checkMotion||checkShot);$('compareModel').hidden=checkMotion||checkShot;
 $('compareMovement').textContent=checkDefense?'Compare Capture Sync build':checkShot?'Compare Courtside Motion build':'Compare previous sprint & cut';
 if(checkMotion)$('modelStatus').textContent=(checkDefense?(previousBody?'Capture Sync build':'Defensive Footwork'):(previousBody?'Previous sprint & cut':'Foot Plant & Cut'))+' · '+(view?.movementStage||'GET SET');
 else if(checkShot)$('modelStatus').textContent=previousBody?'Courtside Motion · previous finish':'Capture Sync · Mercer finish';
 else if(state==='showcase')$('modelStatus').textContent=$('compareModel').getAttribute('aria-pressed')==='true'?'Comparison body · same uniform':activeBodyLabel();

 $('closeLook').hidden=state!=='showcase'; $('athleteLook').hidden=state==='pause'||state==='period';
 court.closest('main').dataset.possession=g.mode==='tip'||g.mode==='rebound'?'loose':g.team===0?'volt':'forge';
 const running=isPlay(),drill=g.drill,mode=g.mode,live=mode==='live', rep=mode==='rebound',br=mode==='transition'||mode==='match defense'&&g.players[g.handler].z<7,defense=g.team===1&&!rep;
 const movie=!!(g.rehearsal||g.motionRep)||drill&&!drill.manual;
 court.closest('main').classList.toggle('movie',!!movie);
 const cGame=g.period;
 $('modeLabel').textContent=(g.rehearsal||g.motionRep)?'5-ON-5 REPLAY':drill?'DRIVE TEST':cGame?periodLabel(cGame.n):g.match?'5 ON 5':'DRILL';
 $('gameClock').hidden=!cGame;
 if(cGame)$('gameClock').textContent=clockLabel(cGame.left);
 court.closest('main').classList.toggle('timed-game',!!cGame);
 $('camera').hidden=!running||!!drill;$('pause').hidden=!running;$('slowMo').hidden=!running||!movie;
 $('benchTicker').hidden=!running||!movie;
 if(g.motionRep){$('benchPhase').textContent=g.motionRep.phase;$('benchMode').textContent='LIVE CONTACT → PULL-UP';}
 else if(g.rehearsal){$('benchPhase').textContent=g.rehearsal.phase;$('benchMode').textContent='FULL POSSESSION';}
 else if(drill){$('benchPhase').textContent=drill.stage;$('benchMode').textContent=drill.guardRep?(rebuildRequested?(rebuildReady?'MERCER · FULL-BODY TEST':'MERCER · REBUILD UNAVAILABLE'):captureReady?'MERCER · CMU CAPTURE':captureRequested?'MERCER · CAPTURE UNAVAILABLE':pilotRequested?'GUARD MOTION · PILOT':'GUARD MOTION · CURRENT'):drill.chain?'DRIVE → FINISH':drill.legacy?'PREVIOUS STOP':'NEW MOVING PULL-UP';}
 const ft=g.match?.freeThrows;
 const pivot=live&&!!g.players[g.handler].pivotFake&&!g.charge;
 const dock=actionDock({playing:running,movie,team:g.team,mode,match:!!g.match,
  freeThrowTeam:ft?.team??null,charge:!!g.charge,pivot});
 const touch=dock.layout;
 control.hidden=!dock.visible;stick.hidden=!dock.stick;
 if(stick.hidden&&thumb)endThumb();
 sprint.disabled=dock.sprintDisabled;
 if(sprint.disabled){boost=false;sprintFinger=null;sprint.classList.remove('down');}
 const pass=$('pass'),finish=$('finish'),dribble=$('dribbleMove'),steal=$('steal');
 pass.hidden=!dock.pass;pass.disabled=dock.passDisabled;
 finish.hidden=!touch.finish;finish.disabled=dock.finishDisabled;
 if(g.motionV6&&!finish.hidden){
  const next=airFinishAvailable(g)?finishKind(g)==='dunk'?'DUNK':'LAYUP':'FINISH';
  if(finish.firstElementChild.textContent!==next)finish.firstElementChild.textContent=next;
 }
 dribble.hidden=!touch.dribble;dribble.disabled=dock.dribbleDisabled;
 steal.hidden=!touch.steal;steal.disabled=dock.stealDisabled;
 control.dataset.pass=dock.pass?'yes':'no';
 stick.querySelector('span').textContent=pivot?'PIVOT / AIM':'MOVE';
 stick.setAttribute('aria-label',pivot?'Pivot and aim pass':'Move');
 control.dataset.phase=mode;control.dataset.side=touch.side;
 shot.disabled=dock.shotDisabled;
 $('player').textContent=ROSTER[g.user].toUpperCase();
 const viewShot=live?readShot(g):null;
 $('cue').textContent=ft?(mode==='free throw setup'?'SETTING THE LANE':'FREE THROW '+(ft.total-ft.left+1)+' / '+ft.total):g.match?.pendingFoul?'SHOOTING FOUL':mode==='tip'?'JUMP BALL':mode==='team pass'&&(g.pass&&g.pass.t<(g.pass.prep||0)+g.pass.dur)?'PASS IN FLIGHT':rep?'LIVE REBOUND':mode==='inbound'?'INBOUND':br?'GET BACK':defense?'STAY IN FRONT':
  pivot?'PIVOT · PASS OR SHOOT':live&&(g.players[g.handler].cross>.10||g.players[g.handler].move)?MOVE_LABEL[g.players[g.handler].move?.kind||'cross']:mode==='shot'?'SHOT AWAY':(mode==='pass'||mode==='team pass')&&(g.pass&&g.pass.t<(g.pass.prep||0)+g.pass.dur)?'PASS IN FLIGHT':drill&&!drill.manual?'BROADCAST BENCHMARK':
  viewShot?.range<2.2?'FINISH AT THE RIM':viewShot?.contest>.37?'PRESSURE':'ATTACK';
 $('home').textContent=String(g.score[0]);$('away').textContent=String(g.score[1]);
 $('clock').textContent=ft?'FREE THROWS':cGame?'SHOT '+String(Math.ceil(g.clock)).padStart(2,'0'):rep||br?'LIVE':String(Math.ceil(g.clock)).padStart(2,'0');
 $('clock').classList.toggle('urgent',g.clock<5&&!rep&&!br);
 label.textContent=ft&&ft.team===0?'SHOOT':touch.primary;
 hint.textContent=ft?(ft.team!==0?'WAIT FOR PLAY':'HOLD · RELEASE'):pivot?'HOLD · RELEASE':g.match&&live?'TAP FAKE · HOLD SHOOT':touch.hint;
 shot.setAttribute('aria-label',ft&&ft.team===0?'Hold and release to shoot free throw':touch.label);
 for(const [id,side] of [['foulsHome',0],['foulsAway',1]]){
  const el=$(id);el.hidden=!g.fouls;
  if(g.fouls)el.textContent='F '+g.fouls.team[side]+(bonus(g.fouls,1-side,g.period)?' · BONUS':'');
 }
 const c=g.team===0?g.charge:null,meter=$('meter');
 const timing=running&&!movie&&showShotMeter(c)&&!hideMeterForTap(g.match,c,heldShot,performance.now());
 meter.hidden=!timing;
 if(timing){
  const w=c.freeThrow?c.look.width:Math.min(c.look.width,readShot(g).width), rate=100/1.03, fill=clamp(c.t*rate,0,100);
  $('window').style.left=(c.look.target-w)*rate+'%';$('window').style.width=w*2*rate+'%';
  $('needle').style.left=fill+'%';$('fill').style.width=fill+'%';
 }
 const ignite=g.match?.fire;
 if(ignite&&ignite.count!==lastFire){lastFire=ignite.count;void playFireAudio().then(ok=>{if(ok)audioPlayed++;});}
 const f=g.feedback;
 if(f&&f.id!==lastCall){lastCall=f.id;currentMessage=f.sub;}

}
let paintMode=null,paintHandler=-1,paintPass=false;
function frame(ts){
 requestAnimationFrame(frame);
 const gap=last?ts-last:0,elapsed=frameDelta(last,ts);last=ts;
 if(document.hidden||!view)return;
 if(isPlay()){
  checkPortrait();
 }
 if(isPlay()){
  carry+=elapsed*(slow?.5:1)*(window.__qaslow??QASLOW);const input=getInput();
  while(carry>=STEP){
   if(g.mode==='over')break;
   if(carry<STEP*2)previous=captureFrame(g,ballAt(g),previous);
   const chosen=g.motionRep?motionPossessionInput(g):g.rehearsal?possessionInput(g):g.drill?.guardRep?guardRepInput(g):g.drill?.chain?chainInput(g):drillInput(g,input,{brake:quickStop,down:shootingDown,up:shootingUp});
   tick(g,STEP,chosen);carry-=STEP;
  }
  if(g.mode==='over'){update();menuState('over');}
  else if(g.mode==='period break'){update();menuState('period');}
 }
 if(isPlay()&&g.match&&observeFrame(budget,gap))view.setBudget(budget.level);
 if(sightTouch){
  const enabled=isPlay()&&g.match&&!g.rehearsal&&!control.hidden;
  const key=enabled?control.dataset.side+':'+String(stick.hidden)+':'+String($('pass').hidden):'';
  if(sightDirty||key!==sightKey){
   sightDirty=false;sightKey=key;
   view.setSightControls(key?controlBounds(court.getBoundingClientRect(),sightControls.map(e=>e.getBoundingClientRect())):[]);
  }
 }
 view.draw(g,elapsed*(slow?.5:1)*(window.__qaslow??QASLOW),!isPlay()&&state!=='showcase',
  isPlay()?previous:null,carry/STEP);
 if(++drawn%3===0||g.charge||g.mode!==paintMode||g.handler!==paintHandler||!!g.pass!==paintPass){paintPass=!!g.pass;
  paintMode=g.mode;paintHandler=g.handler;update();
 }
}
try{
 view=createScene(court);update();main.disabled=false;main.textContent='PLAY 5 ON 5';$('defenseRep').disabled=$('contactRep').disabled=$('possessionReplay').disabled=$('motionPossession').disabled=$('athleteLook').disabled=$('watchDrive').disabled=$('tryDrive').disabled=$('watchLegacy').disabled=$('watchGuard').disabled=$('watchChain').disabled=false;
 court.addEventListener('webglcontextlost',e=>{
  e.preventDefault();menuState('pause');main.disabled=true;title('COURT PAUSED','Refresh this page to restart the 3D court.');
 });
 court.addEventListener('webglcontextrestored',()=>location.reload());
 const openingView=new URLSearchParams(location.search).get('view');
 const comparison=['guard','motion','fit','finishes','dunk','defense'].includes(openingView);
 const openComparison=()=>{
  if(openingView==='guard'){start('guard');return;}
  $('athleteLook').click();
  const pose={defense:'defense',dunk:'dunk',finishes:'layup',fit:'stance'}[openingView];
  if(pose)$('modelTools').querySelector('[data-pose="'+pose+'"]').click();
 };
 if(comparison){
  main.disabled=true;main.textContent='LOADING PLAYER';
  hooperReady.then(model=>{
   if(state!=='menu')return;
   captureReady=!!model?.guardTracks;
   rebuildReady=!!model?.guardRebuildFit;
   main.disabled=false;main.textContent='PLAY 5 ON 5';
   if(!model&&pilotRequested){title('PLAYER UNAVAILABLE','Reload to try the pilot again. Play Now is still available.');return;}
   openComparison();
  });
 }
 if(openingView==='flow')start('chain');
 if(openingView==='contact')start('contact');
 if(openingView==='possession')start('possession');
 if(openingView==='motion-possession')start('motion-possession');
 if(openingView==='finish-practice')start('finish-practice');
 requestAnimationFrame(frame);
 if(new URLSearchParams(location.search).has('qa'))window.playNowQA={snapshot:()=>({
  mode:g.mode,audioPlayed,coverage:g.coverage,handler:g.handler,team:g.team,user:g.user,changes:g.match?.changes??0,score:g.score,screen:g.screen,events:g.events.slice(-20),currentMessage,roster:g.players.length,period:g.period?.n??null,gameClock:g.period?.left??null,inbound:g.match?.inbound?{passer:g.match.inbound.passer,receiver:g.match.inbound.to,spot:g.match.inbound.spot,inFlight:!!g.match.inbound.release}:null,
  sight:view.qaSight?.(),hands:view.qaHands?.(g.charge?.i??g.flight?.i??g.handler),ball:view.qaBall?.(),ballW:(()=>{try{const b=ballAt(g);return b?{x:+b.x.toFixed(2),y:+b.y.toFixed(2),z:+b.z.toFixed(2)}:null;}catch(e){return null;}})(),drawCalls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,benchmark:view.benchmark,phase:g.motionRep?.phase??g.rehearsal?.phase??g.drill?.stage??null
 })};
 if(window.playNowQA)window.playNowQA.game=()=>g; // round 18 QA harness access
}catch(e){
 console.error('Could not start the 3D court',e);
 title('3D COURT UNAVAILABLE','Open this link directly in Safari or Chrome to try again.');
}

try { installMenu(); } catch (e) { console.warn('v2 menu', e); }
