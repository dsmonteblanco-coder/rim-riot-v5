import {straightRun,pushOffHeight} from './sprint-stride.mjs';
import {driveFeet,makeFeet} from './footwork.mjs';
const bound=(x,a,b)=>Math.min(b,Math.max(a,x)),unit=x=>bound(x,0,1);
const lerp=(a,b,t)=>a+(b-a)*t;
const blend=t=>{t=unit(t);return t*t*(3-2*t);};
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

export function gaitIntent(speed,alignment,cover,prior){
 if(!cover||speed>(prior==='run'?2.47:2.94))return speed>.58?'run':cover?'stance':'idle';
 if(speed<(prior==='stance'?.51:.40))return 'stance';
 if(alignment<(prior==='back'?-.59:-.70))return 'back';
 if(Math.abs(alignment)<(prior==='slide'?.71:.60))return 'slide';
 return 'close';
}

// Limit the acceleration of the body, not the finger. Deceleration precedes
// acceleration on a reversal, and a cut carries a brief lateral load.
export function athleticSteer(p,tx,tz,dt,aim,cover=false){
 const speed=Math.hypot(p.vx,p.vz),want=Math.hypot(tx,tz);
 const dot=speed>.1&&want>.1?(tx*p.vx+tz*p.vz)/(speed*want):1;
 const turn=want>.4&&speed>1.15?unit((1-dot)/1.3):0;
 // Round 10a: momentum from measured pro numbers. Speeding up ~6.5 m/s2 (guards ~7.5, bigs ~5.2, tapering
 // near top speed), braking ~9 m/s2 (guards ~10, bigs ~7.4), and a speed-dependent lateral (turn) limit.
 // A hard cut at speed first plants and brakes, then re-accelerates with a short burst.
 const pr=p.prof||{accel:1,quick:1};
 if(p.burst>0)p.burst=Math.max(0,p.burst-dt);
 const hardCut=speed>2.4&&want>.4&&dot<.25;
 if(hardCut)p.burst=.28;
 if(p.ctl||!p.prof){
  // The player under the thumb keeps the tuned crisp response; CPU players (with a profile) get full momentum.
  const loadRate=want<.16?24:turn>.63?18.5:lerp(15.8,11.9,turn);
  let dx=tx-p.vx,dz=tz-p.vz;const scale=Math.min(1,loadRate*dt/(Math.hypot(dx,dz)||1));
  p.vx+=dx*scale;p.vz+=dz*scale;
 }else if(speed<.35){
  let dx=tx-p.vx,dz=tz-p.vz;const m=Math.hypot(dx,dz)||1,lim=7.2*pr.accel*dt;
  if(m>lim){dx*=lim/m;dz*=lim/m;}p.vx+=dx;p.vz+=dz;
 }else{
  const ux=p.vx/speed,uz=p.vz/speed,along=tx*ux+tz*uz,px=tx-ux*along,pz=tz-uz*along;
  const acc=(6.5*pr.accel*(1-.55*Math.min(1,speed/7))+(p.burst>0&&!hardCut?2.2:0))*dt,brk=9*pr.quick*(want<.16?1.15:1)*dt;
  const ns=speed+Math.max(-brk,Math.min(acc,along-speed));
  const lat=(hardCut?2.5:lerp(10.5,6.2,Math.min(1,speed/6)))*pr.quick*dt,pm=Math.hypot(px,pz)||1,pk=Math.min(1,lat/pm);
  p.vx=ux*ns+px*pk;p.vz=uz*ns+pz*pk;
 }
 p.motionLoad=lerp(p.motionLoad??0,Math.max(turn,want<.12?unit(speed/4.5)*.62:0),1-Math.exp(-12*dt));
 const now=Math.hypot(p.vx,p.vz),travel=Math.atan2(p.vx,p.vz);
 const watch=aim&&Math.hypot(aim.x-p.x,aim.z-p.z)>.23?Math.atan2(aim.x-p.x,aim.z-p.z):null;
 const alignment=watch===null?1:Math.cos(wrap(travel-watch));
 p.gait=gaitIntent(now,alignment,cover&&watch!==null,p.gait);
 if(!cover&&watch!==null&&now<1.16)p.gait='stance';
 let face=p.gait==='run'&&now>.23?travel:watch??(now>.29?travel:p.face);
 // Round 20a: no spin on a reversal. A direction change over ~120 deg first holds the hips (backpedal / retreat
 // for ~0.4 s, as a pro plants and pushes back), then opens up at a capped rate. Shortest angle via wrap().
 const off=Math.abs(wrap((want>.4?Math.atan2(tx,tz):face)-p.face)); // the stick's direction, not the braking velocity
 if((p.ctl||p.prof)&&off>2.1&&now>.25&&!(cover&&watch!==null&&p.gait!=='run'))p.revT=(p.revT||0)+dt;else if(off<1.2||cover&&p.gait!=='run')p.revT=0;
 if(p.revT>0&&p.revT<.42)face=p.face;
 const turnSpeed=p.gait==='run'?lerp(9,6.8,unit(now/5)):12.8,cap=(p.revT>0?5.2:8.6)*dt;
 p.face+=bound(wrap(face-p.face)*(1-Math.exp(-turnSpeed*dt)),-cap,cap);
}
export function poseStyle(gait,speed,load=0){
 const guard=gait==='slide'||gait==='back'||gait==='close'||gait==='stance';
 const run=gait==='run'?blend((speed-.65)/3.9):0;
 return {guard:guard?1:0,run,slide:gait==='slide',back:gait==='back',
  load:unit(load),takeoff:run*blend((speed-2.64)/2.14)*(1-.9*unit(load))};
}
function coords(p,x,z){
 const dx=x-p.x,dz=z-p.z,c=Math.cos(p.face),s=Math.sin(p.face);
 return {side:dx*c-dz*s,depth:dx*s+dz*c};
}
function place(p,x,z){
 const c=Math.cos(p.face),s=Math.sin(p.face);
 return {x:p.x+x*c+z*s,z:p.z-x*s+z*c};
}
function landing(p,i,other,time,gait,remaining){
 const s=i===0?-1:1, speed=Math.hypot(p.vx,p.vz), style=poseStyle(gait,speed);
 const future=coords(p,p.x+p.vx*time,p.z+p.vz*time), support=coords(p,other.x,other.z);
 const width=style.guard?.308:lerp(.152,.103,style.run);
 let x=width*s+future.side,z=future.depth+(style.guard?s*.063:0);
 if(style.slide||style.back){
  // In a shuffle the lead shoe opens the base. The back shoe closes
  // only as far as a shoulder-width stance, never across the support.
  const travel=coords(p,p.x+p.vx*remaining,p.z+p.vz*remaining);
  // Land half a support interval ahead of the hip. The old cap on
  // shoe spacing could ratchet both feet metres behind a lateral drive.
  x=travel.side+s*width+bound(future.side-travel.side,-.181,.181);
  x=support.side+s*Math.max(.225,s*(x-support.side));
  z=travel.depth+bound(z-travel.depth,-.28,.28);
 }else{
  // Project to touchdown first. Clamping a world target relative to the
  // *current* hip strands the landing foot behind a fast runner, forcing
  // the knee solver through a full-extension singularity on every stride.
  const travel=coords(p,p.x+p.vx*remaining,p.z+p.vz*remaining);
  x=travel.side+bound(x-travel.side,-.54,.54);
  z=travel.depth+bound(z-travel.depth,-.475,.475);
 }
 return place(p,x,z);
}
function advance(state,p,dt){
 const speed=Math.hypot(p.vx,p.vz),gait=p.gait, style=poseStyle(gait,speed,p.motionLoad);
 const sideSpeed=coords(p,p.x+p.vx,p.z+p.vz).side;
 // The body turns after the drive vector. Measure remaining support
 // along the new travel direction, not the lagging chest orientation.
 const heading=speed>.34?Math.atan2(p.vx,p.vz):p.face;
 const turn=style.guard?0:wrap(heading-p.face);
 const cut=blend((Math.abs(turn)-.19)/.83);
 // Retain the cut through the first exit steps, not just until the
 // velocity and chest line back up. Never modify a planted shoe.
 state.cutClearance=p.previousCut?0:(Math.abs(turn)>.28||(p.motionLoad??0)>.13)?
  .40:Math.max(0,(state.cutClearance??0)-dt);
 // Coming out of a stop, the travel direction can already be behind
 // the athlete while their shoulders are still rotating into the turn.
 state.setTime=speed<.47?(state.setTime??0)+dt:0;
 state.pivotTime=state.setTime>.071?.30:Math.max(0,(state.pivotTime??0)-dt);
 if(state.pivotTime>0&&speed>.47&&Math.abs(turn)>1.1)state.openTurn=true;
 if(!state.pivotTime||style.guard||speed<.47)state.openTurn=false;
 const roomFor=(shoe,step)=>{
  const x=shoe.x-p.x,z=shoe.z-p.z;
  const lead=speed>.1?(x*p.vx+z*p.vz)/speed:0;
  return (.53+.19*step.takeoff*(1-cut)+lead)/Math.max(1,speed);
 };
 if(speed<.47&&(!state.swing||(!style.guard&&!state.swing.athletic))){
  if(!style.guard)return driveFeet(state,{...p,defense:false,guardStride:true},dt);
  // Re-set the free shoe, never translate a planted pair together.
  const offsets=state.feet.map((f,i)=>{
   const u=coords(p,f.x,f.z),edge=i?1:-1;
   return Math.hypot(u.side-.308*edge,u.depth-.063*edge);
  });
  if(Math.max(...offsets)<.112){state.x=p.x;state.z=p.z;state.face=p.face;return state;}
  state.next=offsets[0]>offsets[1]?0:1;
 }
 if(!state.swing||!state.swing.athletic){
  const prior=state.swing;
  const lateral=style.slide&&Math.abs(sideSpeed)>.44;
  let i=prior?.i??state.next;
  const error=k=>{
   const f=state.feet[k],u=coords(p,f.x,f.z),spot=(k===0?-1:1)*(style.guard?.308:.225);
   return lateral?Math.abs(spot-u.side):Math.hypot(u.side-spot*(style.guard?1:.6),u.depth);
  };
  if(!prior&&error(1-i)-error(i)>.24)i=1-i;
  if(!prior&&lateral&&state.lastSide!==Math.sign(sideSpeed)){
   const lead=sideSpeed>0?1:0,foot=state.feet[1-lead];
   i=coords(p,foot.x,foot.z).side*Math.sign(sideSpeed)<-.41?1-lead:lead;
  }
  const toe=state.feet.findIndex(f=>f.mode==='toe');if(toe>=0)i=toe;
  if(lateral)state.lastSide=Math.sign(sideSpeed);else state.lastSide=0;
  const contact=state.feet[1-i];
  // At 2.44 m/s a .225 s single support carries the hips .55 m,
  // too far to close the trailing shoe without crossing the lead.
  const cycle=style.guard?Math.min(.218,.357/Math.max(1,Math.abs(sideSpeed))):lerp(.315,.209,blend(speed/5.15));
  const limited=style.slide||style.back?cycle:Math.min(cycle,lerp(.98,1.19,style.takeoff)/Math.max(1,speed));
  const stock=coords(p,contact.x,contact.z);
  // On the first stride the support is under the hips, not already half a
  // step ahead. Don't ask it to hold a full sprint stride before toe-off.
  const room=style.guard?(.62+stock.side*Math.sign(sideSpeed))/Math.max(1,Math.abs(sideSpeed)):roomFor(contact,style);
  const duration=Math.max(.114,Math.min(limited,room,lerp(.315,state.openTurn?.115:.141,cut)));
  const aim=landing(p,i,contact,duration+(style.guard?.5*duration:lerp(.093,.104,style.run)),gait,duration);
  state.swing={athletic:true,i,t:0,dur:duration,from:{...state.feet[i]},...aim,style,gait,sideSpeed};
  state.feet[i].mode='swing';
 }
 const a=state.swing,f=state.feet[a.i],support=state.feet[1-a.i],edge=a.i===0?-1:1;
 const styleAt=a.style;
 const leftRoom=roomFor(support,styleAt);
 // A change of direction turns the opening foot into the trailing one.
 // Set it down before starting the next step in the opposite direction.
 if(styleAt.guard&&a.sideSpeed*sideSpeed<0&&edge*sideSpeed<-.32&&!a.replant){
  a.replant=true;
  a.from={...f};a.t=0;a.dur=.067;a.x=f.x;a.z=f.z;
 }
 const tempo=styleAt.guard?1:bound((a.dur-a.t)/Math.max(.016,leftRoom),1,p.groundedClip?1.28:1.85);
 a.t+=dt*tempo;
 const u=unit(a.t/a.dur);
 // Short acceleration and braking ramps preserve a low sweep rather than
 // flinging the heel through mid-stride after two long endpoint holds.
 const ramp=p.groundedClip?.18:.15,travel=u<ramp?u*u/(2*ramp):u>1-ramp?1-ramp-(1-u)**2/(2*ramp):u-ramp*.5;
 const w=lerp(blend(u),travel/(1-ramp),styleAt.run);
 const left=Math.max(0,a.dur-a.t)/tempo;
 // Aim for the facing the athlete can actually reach by touchdown.
 const align=cut&&!styleAt.guard?{...p,face:p.face+bound(turn,-8.6*(left+.06),8.6*(left+.06))}:p;
 const aim=landing(align,a.i,support,left+(styleAt.guard?.5*a.dur:lerp(.084,.105,styleAt.run)),a.gait,left);
 const adjust=a.replant?0:(1-Math.exp(-24*dt))*(1-blend((u-.50)/.26));
 a.x=lerp(a.x,aim.x,adjust);a.z=lerp(a.z,aim.z,adjust);
 f.x=lerp(a.from.x,a.x,w);f.z=lerp(a.from.z,a.z,w);
 if(!styleAt.guard&&((cut>0&&state.openTurn)||a.pivot)){
  // When a planted foot rotates under a turn, the other shoe's old
  // world-space path can pass through it. Route only the swinging foot
  // around the loaded ankle, then keep the new lane through touchdown.
  a.pivot=true;
  const local=coords(p,f.x,f.z),st=coords(p,support.x,support.z);
  const separation=edge*(local.side-st.side);
  // Ease into the constraint before shoes touch. Bound width, so a
  // reversal from a fully extended stride doesn't drag the free ankle
  // beyond reach in pursuit of the opposite foot.
  const clearance=.16,fade=.045;
  if(separation<clearance+fade){
   const width=lerp(.49,.30,blend((speed-2)/1.6));
   const room=Math.max(0,Math.min(width,edge*st.side+clearance)-edge*local.side+fade);
   const offset=room<2*fade?room*room/(4*fade):room-fade;
   a.sweep=Math.min(offset,(a.sweep??0)+7.5*dt);
   Object.assign(f,place(p,local.side+edge*a.sweep,local.depth));
  }else{
   a.sweep=0;
  }
 }
 if(!styleAt.guard&&(state.cutClearance>0||a.cutSpace>0)){
  const shoe=coords(p,f.x,f.z),planted=coords(p,support.x,support.z);
  const dz=shoe.depth-planted.depth,dSide=edge*(shoe.side-planted.side);
  // Ease the sweep in before the shoe reaches the support. Maintain a
  // small exclusion radius in the swing plane, even on a hard reversal.
  const radius=Math.hypot(dSide,dz);
  const ease=1-blend((radius-.19)/.17);
  const need=state.cutClearance>0?ease*.19:0;
  a.cutSpace=lerp(a.cutSpace??0,need,1-Math.exp(-(need>(a.cutSpace??0)?46:24)*dt));
  if(a.cutSpace<.0005)a.cutSpace=0;
  let x=dSide+a.cutSpace,z=dz;
  const gap=Math.hypot(x,z),safe=.161*blend((state.cutClearance??0)/.09);
  if(gap<safe){
   // Favor the ankle's prior bearing if the two centers line up.
   const bearing=gap>.018?Math.atan2(x,z):a.clearBearing??Math.PI*.5;
   x=Math.sin(bearing)*safe;z=Math.cos(bearing)*safe;
  }
  a.clearBearing=Math.atan2(x,z);
  Object.assign(f,place(p,planted.side+edge*x,planted.depth+z));
 }
 if(styleAt.slide||styleAt.back){
  const local=coords(p,f.x,f.z),st=coords(p,support.x,support.z);
  // Never correct the planted shoe. Keep the moving ankle on its own side.
  if((local.side-st.side)*edge<.18)Object.assign(f,place(p,st.side+.18*edge,local.depth));
 }
 // The heel folds early while the trailing leg recovers. Keep the
 // lead shoe low as it extends, rather than raising a high front knee.
 const lift=a.replant?0:styleAt.slide?.034:styleAt.back?.046:lerp(.049,.123,styleAt.run);
 f.y=(1-w)*a.from.y+Math.sin(Math.PI*u)**1.31*lift*(1+(.22+.33*styleAt.takeoff)*Math.cos(Math.PI*u));
 f.toeLead=(1-w)*(a.from.toeLead??0);
 f.pitch=(1-w)*a.from.pitch+Math.sin(2*Math.PI*u)*(u<.5?.20:.10)*(styleAt.guard?.45:1);
 const straight=p.previousRun?0:straightRun(speed,sideSpeed,styleAt.guard,p.motionLoad??0);
 f.yaw=a.from.yaw+wrap(p.face+edge*(styleAt.guard?.125:lerp(.057,.019,straight))-a.from.yaw)*w;
 // Both playable dribble speeds (3.77 and 4.62) need a push-off.
 // Keep a grounded base through a brake, shuffle, or direction change.
 const drive=Math.min(styleAt.takeoff,style.takeoff)*(1-cut);
 if(drive>.22&&u>.55&&u<1&&speed>3.19){
  state.pop=.012*Math.sin(Math.PI*(u-.55)/.45)**2*drive;
  if(u>.76){
   const impulse=blend((u-.76)/.24)*drive;
   support.mode='toe';support.pitch=.55*impulse;
   support.y=lerp(.123*impulse,pushOffHeight(support.pitch),straight);
   support.toeLead=straight*(.16*(1-Math.cos(support.pitch))+.08*Math.sin(support.pitch));
  }
 }
 if(u>=1){
  f.mode='plant';f.y=0;f.pitch=0;f.toeLead=0;state.steps++;state.next=1-a.i;state.swing=null;
  // The old support is now free to swing; its world contact doesn't
  // move when the new front foot lands.
 }
 state.x=p.x;state.z=p.z;state.face=p.face;
 return state;
}
export function athleticFeet(state,p,dt){
 if(Math.hypot(p.x-state.x,p.z-state.z)>1.30)return makeFeet(p.x,p.z,p.face);
 state.pop=0;
 if(p.jump>.027||state.air)return driveFeet(state,p,dt);
 const x0=state.x,z0=state.z,yaw=state.face,delta=wrap(p.face-yaw);
 const n=Math.max(1,Math.ceil(dt*120-1e-6));
 for(let k=1;k<=n;k++){
  const u=k/n;
  advance(state,{...p,x:lerp(x0,p.x,u),z:lerp(z0,p.z,u),face:yaw+delta*u},dt/n);
 }
 state.land=Math.max(0,state.land-dt);
 return state;
}

// Don't enter a defensive shuffle at sprint speed. The first steps are
// a forward closeout; later steps match the dribbler with the chest up.
export function closeoutSpeed(p,mark,dx,dz,run){
 const d=Math.hypot(mark.x-p.x,mark.z-p.z),v=Math.hypot(dx,dz);
 if(v<.01)return run;
 const closing=((mark.x-p.x)*dx+(mark.z-p.z)*dz)/Math.max(.01,d*v);
 return lerp(closing>.57?2.75:closing<-.58?2.29:2.43,run,blend((d-1.13)/1.57));
}
