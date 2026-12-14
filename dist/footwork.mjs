// Physics-style world-space foot contacts for the lightweight browser rig.
// While planted, feet retain x/z independent of actor motion and camera timing.
const clamp=(t,l=0,h=1)=>Math.min(h,Math.max(l,t));
const lerp=(a,b,u)=>a+(b-a)*u;
const smooth=t=>t*t*(3-2*t);
const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
const at=(x,z,face,s,width,depth=0)=>({x:x+s*width*Math.cos(face)+depth*Math.sin(face),z:z-s*width*Math.sin(face)+depth*Math.cos(face)});
export function makeFeet(x,z,face){
 return {x,z,face,feet:[-1,1].map(s=>({...at(x,z,face,s,.165,s*.047),y:0,pitch:0,yaw:face+s*.09,mode:'plant'})),
  next:0,swing:null,air:false,land:0,steps:0};
}
export function driveFeet(state,p,dt){
 const {x,z,face,vx,vz}=p;
 dt=clamp(dt,0,.05);
 if(Math.hypot(x-state.x,z-state.z)>1.30)return makeFeet(x,z,face);
 const yawDelta=Math.abs(wrap(face-state.face));state.x=x;state.z=z;state.face=face;
 const speed=Math.hypot(vx,vz), width=p.defense?.209:.159, running=clamp(speed/5.1);
 const edge=i=>i===0?-1:1;
 const base=i=>at(x,z,face,edge(i),width,edge(i)*.071);
 const ahead=i=>{
  // Project toward the next landing, but bound reach on sudden turns.
  const b=base(i),lead=.115-running*.022;
  return {x:b.x+vx*lead,z:b.z+vz*lead};
 };
 if(p.jump>(state.air?.006:.027)){
  state.air=true;state.swing=null;
  for(let i=0;i<2;i++){
   const f=state.feet[i],b=base(i),follow=1-Math.exp(-24*dt);
   f.x=lerp(f.x,b.x+vx*.038,follow);f.z=lerp(f.z,b.z+vz*.038,follow);
   f.y=lerp(f.y,Math.min(.085,p.jump*.29)*(i===0?1:.63),follow);f.yaw+=wrap(face+edge(i)*.08-f.yaw)*follow;
   f.pitch=lerp(f.pitch,.18,follow);f.mode='air';
  }
  return state;
 }
 if(state.air){
  state.air=false;state.land=.18;
  for(const f of state.feet){f.mode='plant';f.y=0;f.pitch=0;}
 }
 state.land=Math.max(0,state.land-dt);
 if(state.swing){
  const s=state.swing, f=state.feet[s.i];s.t+=dt;
  const u=clamp(s.t/s.dur),w=smooth(u),target=ahead(s.i),track=(1-Math.exp(-16*dt))*(1-smooth(clamp((u-.68)/.32)));
  s.x=lerp(s.x,target.x,track);s.z=lerp(s.z,target.z,track);
  f.x=lerp(s.from.x,s.x,w);f.z=lerp(s.from.z,s.z,w);
  f.y=Math.sin(Math.PI*u)**1.36*s.lift;
  f.pitch=(p.guardStride?.21:.35)*Math.sin(2*Math.PI*u)*(.42+.58*running);
  f.yaw=s.from.yaw+wrap(face+edge(s.i)*.09-s.from.yaw)*w;
  if(u>=1){f.mode='plant';f.y=0;f.pitch=0;state.swing=null;state.steps++;state.next=1-s.i;}
 }
 if(!state.swing){
  const candidates=state.feet.map((f,i)=>{
   const b=base(i),offset=Math.hypot(b.x-f.x,b.z-f.z),turn=Math.abs(wrap(face+edge(i)*.09-f.yaw));
   return {i,offset,turn,score:offset+(i===state.next?.04:0)+turn*.09};
  }).sort((a,b)=>b.score-a.score);
  const best=candidates[0],threshold=.125+running*.106;
  if(best.offset>threshold||best.turn>.62||(yawDelta>.16&&best.offset>.11)){
   const i=best.i,f=state.feet[i],target=ahead(i);
   state.swing={i,t:0,dur:lerp(.244,p.guardStride?.178:.149,running),from:{...f},...target,lift:lerp(p.guardStride?.05:.074,p.guardStride?.125:.20,running)};
   f.mode='swing';
  }
 }
 return state;
}
