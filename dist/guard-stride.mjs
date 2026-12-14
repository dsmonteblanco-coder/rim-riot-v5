// Support contacts are world-space. Predict the *next* touchdown, not where
// the body is now. Otherwise both ankles trail the hips at running speed,
// forcing the knee solver to bob the whole player or drag a planted shoe.
import {driveFeet,makeFeet} from './footwork.mjs';
const unit=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=unit(t);return t*t*(3-2*t);};
const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
const mix=(a,b,t)=>a+(b-a)*t;
export function guardStride(state,p,dt){
 const {x,z,vx,vz,face}=p, speed=Math.hypot(vx,vz);
 if(Math.hypot(x-state.x,z-state.z)>1.30)return makeFeet(x,z,face);
 if(p.jump>.027||state.air||(!state.swing?.stride&&speed<.43))
  return driveFeet(state,p,dt);
 dt=Math.max(0,Math.min(.05,dt));
 state.x=x;state.z=z;state.face=face;state.land=Math.max(0,state.land-dt);
 const run=unit(speed/4.7),width=p.defense?.197:mix(.162,.124,run);
 // At a cut, favor the foot farthest behind. In a settled run alternate;
 // scheduling from contacts also prevents the shoulders outrunning the feet.
 const behind=f=>(x-f.x)*vx+(z-f.z)*vz;
 if(!state.swing?.stride){
  let i=state.swing?.i??state.next;
  // If a walk was already in swing, finish lifting that same foot.
  // A new cut must not orphan the previous shoe off the floor.
  if(!state.swing&&behind(state.feet[1-i])-behind(state.feet[i])>.28*speed)i=1-i;
  const f=state.feet[i];
  const support=state.feet[1-i];
  const room=.45-behind(support)/(speed||1);
  const desired=Math.min(mix(.253,.19,run),.875/(speed||.1),dt+room/(speed||.1));
  const dur=dt>0?Math.max(dt,Math.floor(desired/dt+.18)*dt):desired;
  state.swing={stride:true,i,t:0,dur:Math.max(.098,dur),
   from:{...f},lift:mix(.037,.079,run)*(p.defense?.77:1)};
  f.mode='swing';
 }
 const s=state.swing,i=s.i,side=i?1:-1,f=state.feet[i];
 s.t+=dt;
 const u=unit((s.t+1e-8)/s.dur),w=ease(u),a=s.from;
 const lead=Math.max(0,s.dur-s.t)+Math.min(.115,.44/(speed||1),.51*mix(.253,.19,run)+.006);
 const tx=x+side*width*Math.cos(face)+vx*lead,tz=z-side*width*Math.sin(face)+vz*lead;
 const track=(1-Math.exp(-28*dt))*(1-ease((u-.55)/.32));
 s.x=mix(s.x??tx,tx,track);s.z=mix(s.z??tz,tz,track);
 f.x=mix(a.x,s.x,w);f.z=mix(a.z,s.z,w);
 // Small early toe clearance and a long low sweep forward.
 f.y=(1-w)*a.y+Math.sin(u*Math.PI)**1.35*s.lift*(1+.20*Math.cos(u*Math.PI));
 f.pitch=(1-w)*a.pitch+Math.sin(2*Math.PI*u)*(u<.5?.23:.079)*(.55+.45*run);
 f.yaw=a.yaw+wrap(face+side*.074-a.yaw)*w;
 if(u>=1){
  f.y=0;f.pitch=0;f.mode='plant';state.steps++;state.swing=null;state.next=1-i;
 }
 return state;
}
