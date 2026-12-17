const cap=(v,a,b)=>Math.min(b,Math.max(a,v));
// Presentation follows the same interpolated ball as the camera. No
// rotation is inferred across resets or between different preview takes.
export function spinFromTravel(before,ball,dt,shot){
 if(!(dt>0)||!before)return {x:0,y:0,z:0};
 const dx=ball.x-before.x,dz=ball.z-before.z,d=Math.hypot(dx,dz);
 if(d>.95||Math.abs(ball.y-before.y)>1)return {x:0,y:0,z:0};
 const nearFloor=Math.min(before.y,ball.y)<.19;
 const rate=shot?-8.4:nearFloor?Math.min(12,d/(.123*dt)):Math.min(5.9,.9+d/dt*.59);
 if(d<.0005)return {x:0,y:0,z:0};
 return {x:dz/d*rate*dt,y:0,z:-dx/d*rate*dt};
}
// Solver angular velocities are in court/world axes. A single axis-angle
// increment also preserves the board and rim's sidespin after an impact.
export function bodySpinStep(body,dt,out={x:0,y:0,z:0}){
 if(!body||!Number.isFinite(body.wx)||!(dt>0))return null;
 const seconds=Math.min(dt,.112);
 out.x=body.wx*seconds;out.y=(body.wy||0)*seconds;out.z=(body.wz||0)*seconds;
 return out;
}
export function netImpulse(shot){
 if(!shot?.scored||shot.scoredAt==null)return 0;
 const u=cap((shot.t-shot.scoredAt)/.40,0,1);
 return u>0&&u<1?Math.sin(u*Math.PI)*(1-.21*u):0;
}
// Resting nets do not allocate/refill a vertex buffer every frame.
// Each side's own state is reset exactly once after the score.
export function updateNet(net,rest,force,t=null){
 const sway=t!=null&&t<1.6?t:null,u=net.userData;
 if(!force&&sway==null){
  if(!(u.impulse??0)&&!u.swaying)return false;
  net.geometry.attributes.position.array.set(rest);net.geometry.attributes.position.needsUpdate=true;
  u.impulse=0;u.swaying=false;return true;
 }
 // Round 15: a real sway instead of a rigid shift. Deformation grows with depth below the rim; the ball's push
 // stretches and pinches the mesh, then a damped swing travels down the net (phase lag by depth) for ~1.5 s.
 if(u.top==null){let a=-1e9,b=1e9;for(let i=1;i<rest.length;i+=3){a=Math.max(a,rest[i]);b=Math.min(b,rest[i]);}u.top=a;u.span=Math.max(.01,a-b);}
 const pos=net.geometry.attributes.position,decay=sway==null?0:Math.exp(-3.1*sway);
 for(let i=0;i<pos.count;i++){
  const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2],d=(u.top-y)/u.span;
  const sw=sway==null?0:decay*Math.sin(2*Math.PI*1.7*sway-2.4*d),sw2=sway==null?0:decay*Math.cos(2*Math.PI*1.25*sway-2*d);
  const k=1-.3*force*Math.sin(Math.PI*Math.min(1,d));
  pos.setXYZ(i,x*k+.05*sw*d,y-(.22*force+.07*Math.abs(sw))*d**1.2,z*k+.07*force*d+.055*sw2*d); // round 19: bigger, readable swish
 }
 u.impulse=force;u.swaying=sway!=null;pos.needsUpdate=true;
 return true;
}


// The simulation owns the airborne bounce. The mocap hands earn control
// only as the receiving hand closes, then use the unchanged release pose.
export function cradleBlend(crossing, entry){return crossing?Math.max(0,Math.min(1,entry)):1;}
