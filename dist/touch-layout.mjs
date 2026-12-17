// The primary action stays in the same thumb position as possession changes.
export function touchLayout(team, mode){
 const rebound=mode==='rebound',defense=team===1||rebound;
 if(defense)return {side:'defense',finish:false,dribble:false,steal:true,
  stealDisabled:rebound||mode==='shot'||mode==='inbound',
  primary:'BLOCK',hint:rebound?'JUMP FOR BALL':'TAP TO JUMP',
  label:rebound?'Block button: jump for rebound':'Block shot'};
 return {side:'offense',finish:true,dribble:true,steal:false,stealDisabled:true,
  primary:'SHOOT',hint:'HOLD · RELEASE',label:'Hold and release to shoot'};
}

// Keep the action dock in place through dead-ball phases. Disable the
// unavailable actions rather than replacing the whole dock with blank space.
export function actionDock({playing,movie,team,mode,match=false,freeThrowTeam=null,charge=false,pivot=false}){
 const visible=playing&&!movie;
 const ft=freeThrowTeam!==null,tip=mode==='tip';
 const layout=touchLayout(ft?freeThrowTeam:team,mode);
 const live=mode==='live',waiting=ft||tip||mode==='inbound';
 const pass=match&&layout.side==='offense';
 return {visible,stick:visible&&!ft&&!tip,layout,pass,
  sprintDisabled:waiting||pivot,
  passDisabled:!live||ft||charge,
  finishDisabled:!live||ft||charge||pivot,
  dribbleDisabled:!live||ft||charge||pivot,
  stealDisabled:waiting||layout.stealDisabled,
  shotDisabled:ft?(freeThrowTeam!==0||mode!=='free throw'):
    tip||mode==='pass'||mode==='team pass'||mode==='inbound'||mode==='shot'&&layout.side==='offense'
 };
}

export function dockOcclusion(bounds,viewport){
 if(!viewport||viewport.scale>1.03)return {bottom:0,right:0};
 return {bottom:Math.max(0,Math.ceil(bounds.bottom-viewport.height-(viewport.offsetTop??0))),
  right:Math.max(0,Math.ceil(bounds.right-viewport.width-(viewport.offsetLeft??0)))};
}

// Pointer capture is best-effort. A disabled/reflowed button, Safari gesture,
// or failed capture can send release to the court instead of the old button.
// End events bubble/capture through the window; lost capture still belongs
// to the original button. The owner clears its pointer ID before callbacks.
export function bindHoldEnd(host, button, activeId, finish){
 const end=(e,released)=>{
  if(activeId()===e.pointerId)finish(e.pointerId,released);
 };
 host.addEventListener('pointerup',e=>end(e,true),true);
 host.addEventListener('pointercancel',e=>end(e,false),true);
 button.addEventListener('lostpointercapture',e=>end(e,false));
}

// Match the portrait blocker so clocks and controls cannot continue behind it.
export function bindPortraitPause(query, playing, pause){
 const check=()=>{if(query.matches&&playing())pause();};
 query.addEventListener('change',check);
 return check;
}
