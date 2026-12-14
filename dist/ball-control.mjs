// Receive in the player's local frame. The ball's incoming momentum is
// absorbed before settling into a carry; the carry then feeds the dribble.
const unit=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,u)=>a+(b-a)*u;
const blend=x=>{const u=unit(x);return u*u*(3-2*u);};
export const CATCH_TIME=.265;
export const CARRY_TIME=.165;
const local=(p,x,z)=>{
 const c=Math.cos(p.face),s=Math.sin(p.face);
 return [c*x-s*z,s*x+c*z];
};
export function receiveBall(p,b,velocity=null,kind='pass'){
 const [side,front]=local(p,b.x-p.x,b.z-p.z);
 let [vs,vf]=local(p,(velocity?.x??p.vx??0)-(p.vx??0),(velocity?.z??p.vz??0)-(p.vz??0));
 const vy=(velocity?.y??p.vy??0)-(p.vy??0);
 const damping=.24/Math.max(1,Math.hypot(vs,vf,vy)/10);
 return {age:0,ball:{x:b.x,y:b.y,z:b.z},side,front,lift:b.y-p.jump,vs:vs*damping,vf:vf*damping,vy:vy*damping,kind};
}
export function controlBall(p,c,dribble){
 if(c.age<=0)return c.ball;
 const u=blend(c.age/CARRY_TIME);
 const coast=Math.min(c.age,CARRY_TIME)*Math.pow(1-unit(c.age/CARRY_TIME),1.6);
 const side=mix(c.side,p.hand*.233,u)+c.vs*coast;
 const front=mix(c.front,.335,u)+c.vf*coast;
 const height=mix(c.lift,1.17,u)+c.vy*coast;
 const c0=Math.cos(p.face),s0=Math.sin(p.face),w=blend((c.age-CARRY_TIME)/(CATCH_TIME-CARRY_TIME));
 return {
  x:mix(p.x+c0*side+s0*front,dribble.x,w),
  y:Math.max(.123,mix(height+p.jump,dribble.y,w)),
  z:mix(p.z-s0*side+c0*front,dribble.z,w)
 };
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
