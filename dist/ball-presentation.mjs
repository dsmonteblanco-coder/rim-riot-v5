const cap=(v,a,b)=>Math.min(b,Math.max(a,v));
// Presentation follows the same interpolated ball as the camera. No
// rotation is inferred across resets or between different preview takes.
export function spinFromTravel(before,ball,dt,shot){
 if(!(dt>0)||!before)return {x:0,y:0,z:0};
 const dx=ball.x-before.x,dz=ball.z-before.z,d=Math.hypot(dx,dz);
 if(d>.95||Math.abs(ball.y-before.y)>1)return {x:0,y:0,z:0};
 const nearFloor=Math.min(before.y,ball.y)<.19;
 const rate=shot?-8.4:nearFloor?Math.min(12,d/(.123*dt)):Math.min(5.9,.9+d/dt*.59);
 if(d<.0005)return {x:shot?0:1.55*dt,y:0,z:0};
 return {x:dz/d*rate*dt,y:0,z:-dx/d*rate*dt};
}
export function netImpulse(shot){
 if(!shot?.scored||shot.scoredAt==null)return 0;
 const u=cap((shot.t-shot.scoredAt)/.40,0,1);
 return u>0&&u<1?Math.sin(u*Math.PI)*(1-.21*u):0;
}
// Resting nets do not allocate/refill a vertex buffer every frame.
// Each side's own state is reset exactly once after the score.
export function updateNet(net,rest,force){
 if(Math.abs((net.userData.impulse??0)-force)<1e-5)return false;
 const pos=net.geometry.attributes.position;
 if(!force)pos.array.set(rest);
 else for(let i=0;i<pos.count;i++)pos.setXYZ(i,rest[i*3],rest[i*3+1]-.11*force,rest[i*3+2]+.042*force);
 net.userData.impulse=force;pos.needsUpdate=true;
 return true;
}
