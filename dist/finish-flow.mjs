// Local metres and seconds. Integrate the take-off step into a constant
// airborne velocity, then let floor friction return after the landing.
// A shot release changes the ball owner, never the runner's trajectory.
const limit=(n,min=0,max=1)=>Math.min(max,Math.max(min,n));
const ease=t=>{t=limit(t);return t*t*(3-2*t);};
const mix=(a,b,u)=>a+(b-a)*u;
const area=u=>u*u*u*(1-u*.5); // integral of smoothstep
export function planFinish(p,look,rim){
 const dunk=look.kind==='dunk',lay=look.kind==='layup';
 const dx=rim.x-p.x,dz=rim.z-p.z,d=Math.hypot(dx,dz);
 const yaw=d>.06?Math.atan2(dx,dz):p.face,fx=Math.sin(yaw),fz=Math.cos(yaw);
 const liftAt=look.target-(dunk?.293:lay?.194:.19);
 const landAt=liftAt+(dunk?.712:lay?.54:.49);
 // Absorb a fast final step before a close finish. Avoid pivoting back
 // toward the hoop in midair if the player carries past the cylinder.
 const along=p.vx*fx+p.vz*fz,across=p.vx*fz-p.vz*fx;
 const settle=Math.min(liftAt,(dunk?.19:lay?.29:.22),Math.max(.12,(d-.22)*1.2/(Math.abs(along)||1)));
 const gap=dunk?.33:lay?limit(d*.48,.44,1.04):d-.052;
 const carry=limit((d-gap-along*.5*settle)/(look.target-.5*settle),dunk?.145:lay?.18:.04,dunk?1.34:lay?1.75:.18);
 const side=limit(across*(dunk?.055:lay?.17:.04),-.47,.47);
 return {x:p.x,z:p.z,vx:p.vx,vz:p.vz,face:p.face,yaw,
  ux:fx*carry+fz*side,uz:fz*carry-fx*side,
  height:dunk?.954:lay?.461:.317,liftAt,settle,landAt,
  releaseAt:look.target,endAt:landAt+(dunk?.245:.21),dunk,lay,hand:p.hand};
}
export function finishSample(s,t){
 t=limit(t,0,s.endAt);
 const u=limit(t/s.settle),r=limit((t-s.landAt)/(s.endAt-s.landAt));
 const first=s.settle*(u-area(u)),flight=t-first-(s.endAt-s.landAt)*area(r);
 const v0=1-ease(u),v1=ease(u)-ease(r);
 const half=.5*(s.landAt-s.liftAt),since=t-s.liftAt,left=s.landAt-t;
 const edge=Math.max(0,Math.min(since,left)),window=.048;
 const k=limit(edge/window),a=k<1?window*k*k*(2-k):edge;
 const height=s.height*(a/half)*(2-a/half);
 const vy=(since<left?1:-1)*2*s.height*(1-a/half)*(k<1?k*(4-3*k):1)/half;
 const face=s.face+Math.atan2(Math.sin(s.yaw-s.face),Math.cos(s.yaw-s.face))*ease(t/(s.liftAt+.082));
 return {x:s.vx*first+s.ux*flight,z:s.vz*first+s.uz*flight,
  vx:s.vx*v0+s.ux*v1,vz:s.vz*v0+s.uz*v1,face,height,vy,
  air:ease(since/.166)*(1-ease((t-s.landAt+.226)/.226)),
  landed:t>=s.landAt,done:t>=s.endAt};
}

// One support-foot schedule spans gather, flight, touch-down and recovery.
// Retain the approach swing. Resolve each contact once rather than dragging
// an airborne ankle back to the floor whenever jump height crosses a cutoff.
export function finishFeet(state,flow,p){
 const {plan:s,age:t,sample:q}=flow;
 const cos=Math.cos(s.yaw),sin=Math.sin(s.yaw);
 if(state.flow?.id!==flow){
  const take=finishSample(s,s.liftAt),land=finishSample(s,s.landAt);
  const launchX=s.x+take.x,launchZ=s.z+take.z;
  const foot=state.swing?.i??state.next;
  state.flow={id:flow,plan:state.feet.map((f,i)=>{
   const side=i?1:-1,lead=side===s.hand;
   const lateral=side*(s.lay?.144:.181),ahead=s.lay?(lead?-.19:.065):(lead?.100:-.09);
   const start=s.lay?(lead?0:.21):(i===foot?0:.26);
   const end=s.lay?(lead?.38:.80):(i===foot?.54:.86);
   return {prev:{...f},side,lead,start:start*s.liftAt,end:end*s.liftAt,
    tx:launchX+lateral*cos+ahead*sin,tz:launchZ-lateral*sin+ahead*cos,
    lx:land.x+side*.18*cos+side*.055*sin,lz:land.z-side*.18*sin+side*.055*cos};
  })};
  state.swing=null;state.brake=null;
 }
 state.x=p.x;state.z=p.z;state.face=p.face;
 const since=t-s.liftAt,flight=ease(since/(s.landAt-s.liftAt));
 state.air=since>0&&!q.landed;state.land=q.landed?Math.max(0,.18-(t-s.landAt)):0;
 for(let i=0;i<2;i++){
  const f=state.feet[i],h=state.flow.plan[i],a=h.prev;
  const u=ease((t-h.start)/(h.end-h.start));
  const phase=Math.sin(u*Math.PI),step=s.lay&&h.lead?ease((t-s.liftAt*.64)/(.36*s.liftAt)):0;
  const reach=step*(1-ease(since/.15));
  const lx=h.lx+s.x,lz=h.lz+s.z;
  f.x=mix(mix(a.x,h.tx,u),lx,flight)+sin*reach*.08;
  f.z=mix(mix(a.z,h.tz,u),lz,flight)+cos*reach*.08;
  f.y=a.y*(1-u)+.057*phase+.108*reach;
  f.pitch=a.pitch*(1-u)+.105*phase+.117*reach;
  f.yaw=a.yaw+Math.atan2(Math.sin(s.yaw+h.side*.085-a.yaw),Math.cos(s.yaw+h.side*.085-a.yaw))*u;
  f.mode=state.air?'air':f.y>.001?'swing':'plant';
 }
 return state;
}
