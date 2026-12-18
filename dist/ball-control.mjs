// Keep incoming ball motion in court axes until control settles; once gripped,
// blend toward the receiver's current carry and ultimately the live dribble.
const unit=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,u)=>a+(b-a)*u;
const blend=x=>{const u=unit(x);return u*u*(3-2*u);};
export const CATCH_TIME=.265;
export const CARRY_TIME=.165;
export const SCOOP_RISE=.294;
const SCOOP_TIME=.420;
export const catchDuration=c=>c.kind==='floor scoop'?SCOOP_TIME:CATCH_TIME;
export function receiveBall(p,b,velocity=null,kind='pass'){
 const vx=(velocity?.x??p.vx??0)-(p.vx??0),vz=(velocity?.z??p.vz??0)-(p.vz??0);
 const vy=(velocity?.y??p.vy??0)-(p.vy??0);
 const damping=.24/Math.max(1,Math.hypot(vx,vz,vy)/10);
 return {age:0,ball:{x:b.x,y:b.y,z:b.z},dx:b.x-p.x,dz:b.z-p.z,lift:b.y-p.jump,
  vx:vx*damping,vz:vz*damping,vy:vy*damping,hand:p.hand,kind};
}
export function controlBall(p,c,dribble){
 if(c.age<=0)return c.ball;
 const carryTime=c.kind==='floor scoop'?SCOOP_RISE:CARRY_TIME;
 const u=blend(c.age/carryTime);
 const coast=Math.min(c.age,carryTime)*Math.pow(1-unit(c.age/carryTime),1.6);
 const height=mix(c.lift,1.17,u)+c.vy*coast;
 const h=(c.hand??p.hand)*.233, c0=Math.cos(p.face),s0=Math.sin(p.face);
 const w=blend((c.age-carryTime)/(catchDuration(c)-carryTime));
 // Yaw only the growing grip target, not the incoming path. This avoids
 // dragging the ball in a circle as the receiver turns on the catch.
 const dx=mix(c.dx,c0*h+s0*.335,u)+c.vx*coast;
 const dz=mix(c.dz,-s0*h+c0*.335,u)+c.vz*coast;
 return {x:mix(p.x+dx,dribble.x,w),y:Math.max(.123,mix(height+p.jump,dribble.y,w)),
  z:mix(p.z+dz,dribble.z,w)};
}
export function passArc(from,to,loft,u){
 u=unit(u);
 return {x:mix(from.x,to.x,u),y:mix(from.y,to.y,u)+4*u*(1-u)*loft,z:mix(from.z,to.z,u)};
}
export function passVelocity(from,to,loft,u,dt){
 u=unit(u);
 return {x:(to.x-from.x)/dt,y:(to.y-from.y+4*(1-2*u)*loft)/dt,z:(to.z-from.z)/dt};
}
// Catch envelopes are centered in reach of the arms, not the torso or a
// timer. Their upper edge rises with a jumper; low balls require a scoop.
export function inCatchReach(p,b,{span=.63,top=1.99,low=.19}={}){
 const side=b.x-p.x,front=b.z-p.z,high=b.y-p.jump;
 return high>=low&&high<=top&&side*side+front*front<=span*span;
}
