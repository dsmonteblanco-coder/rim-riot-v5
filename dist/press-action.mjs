// Leave Shoot and Sprint on their hold/release bindings. Discrete actions
// sample game state on the press and keep a keyboard/AT activation path.
export function bindPressAction(button,ready,act){
 const enabled=()=>ready()&&!button.disabled&&!button.hidden;
 button.addEventListener('pointerdown',e=>{
  if(e.button!==0||!enabled())return;
  e.preventDefault();act();
 });
 button.addEventListener('click',e=>{
  if(e.detail===0&&enabled())act();
 });
}

// One pointer owns a swipe. Cancellation must also clear double-tap history.
export function bindSwipeAction(zone,ready,act,clock=()=>performance.now()){
 let active=null,lastTap=-Infinity;
 const cancel=()=>{
  const id=active?.id;active=null;lastTap=-Infinity;
  zone.classList.remove('down');
  if(id!=null&&zone.hasPointerCapture?.(id))zone.releasePointerCapture(id);
 };
 zone.addEventListener('pointerdown',e=>{
  if(active||e.button!==0||!ready())return;
  e.preventDefault();active={id:e.pointerId,x:e.clientX,y:e.clientY,t:clock()};
  zone.classList.add('down');
  try{zone.setPointerCapture(e.pointerId);}catch{}
 });
 zone.addEventListener('pointerup',e=>{
  if(active?.id!==e.pointerId)return;
  const {x,y,t}=active;active=null;zone.classList.remove('down');
  if(!ready()){lastTap=-Infinity;return;}
  const now=clock(),dx=e.clientX-x,dy=e.clientY-y,span=Math.hypot(dx,dy),gap=now-lastTap;
  if(span<22)lastTap=gap<320?-Infinity:now;
  else {lastTap=-Infinity;if(now-t>600)return;}
  act(dx,dy,gap);
 });
 for(const type of ['pointercancel','lostpointercapture'])zone.addEventListener(type,e=>{
  if(active?.id===e.pointerId)cancel();
 });
 return cancel;
}
