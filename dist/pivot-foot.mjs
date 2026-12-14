const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
const damp=(hz,dt)=>1-Math.exp(-hz*Math.min(.12,dt));
const PIVOT_WIDTH=.177;
const LEAN_LIMIT=1.43;
export const PIVOT_SETTLE=.14;
export function pivotPlan(p){
 const side=p.hand===-1?1:-1,offset=side*PIVOT_WIDTH;
 return {side,yaw:p.face,x:p.x+Math.cos(p.face)*offset,z:p.z-Math.sin(p.face)*offset};
}
// Rotate around one contact point; this is not a second dribble or a
// translation driven by the stick. The stick direction also aims a pass.
export function pivotStep(p,anchor,dx,dz,dt){
 if(Math.hypot(dx,dz)>.24){
  const want=Math.atan2(dx,dz),target=anchor.yaw+limit(wrap(want-anchor.yaw),-LEAN_LIMIT,LEAN_LIMIT);
  p.face+=limit(wrap(target-p.face)*damp(10.5,dt),-5.6*dt,5.6*dt);
 }
 const offset=anchor.side*PIVOT_WIDTH;
 p.x=anchor.x-Math.cos(p.face)*offset;
 p.z=anchor.z+Math.sin(p.face)*offset;
 p.vx=p.vz=0;p.gait='idle';
}
export function posePivotFeet(state,anchor,p,dt){
 const idx=anchor.side<0?0:1,s=-anchor.side;
 const fixed=state.feet[idx],free=state.feet[1-idx];
 Object.assign(fixed,{x:anchor.x,z:anchor.z,y:0,pitch:0,yaw:p.face+anchor.side*.11,mode:'plant'});
 const c=Math.cos(p.face),sn=Math.sin(p.face);
 const x=p.x+c*s*.213+sn*.077,z=p.z-sn*s*.213+c*.077;
 const gap=Math.hypot(x-free.x,z-free.z);
 const t=damp(14,dt);
 if(gap<.014)Object.assign(free,{x,z,y:0,pitch:0,mode:'plant'});
 else{
  free.x+=(x-free.x)*t;free.z+=(z-free.z)*t;
  free.y+=(Math.min(.055,gap*.26)-free.y)*damp(18,dt);
  free.pitch+=(.14*limit(gap/.23,0,1)-free.pitch)*t;
  free.mode='swing';
 }
 free.yaw+=wrap(p.face+s*.18-free.yaw)*t;
 state.swing=null;state.next=1-idx;state.pop=0;
 state.x=p.x;state.z=p.z;state.face=p.face;
 return state;
}
