// Coordinates are metres, time is in seconds. No dependency on gameplay state.
export const HOOP=Object.freeze({x:0,y:3.05,z:-5.25});
export const BALL_RADIUS=.12; // round 18: size-7 ball (0.749 m circumference)
export const GRAVITY=9.81;
// Round 18: regulation rim: 0.4572 m inner diameter (RIM_R = 0.2286), 16 mm rod (WIRE = rod radius .008);
// RING = the rod's centre-line radius. A ball scores only when its centre crosses the rim plane inside RIM_R - BALL_RADIUS.
export const RIM_R=.2286;
const WIRE=.008, RING=RIM_R+WIRE, GLASS_NEAR=-5.65, GLASS_FAR=-5.715;
const sub=1/360;
// Round 18: flight time for a launch angle (deg) from start to end.
export function arcTime(start,end,deg){const d=Math.hypot(end.x-start.x,end.z-start.z),dy=(end.y??HOOP.y)-start.y;return Math.sqrt(Math.max(.03,2*(d*Math.tan(deg*Math.PI/180)-dy)/GRAVITY));}
// jump shots leave the hand at 45-52 deg (flatter from deep, higher up close)
// (dy = rim height above the release). Inside ~2.6 m a flat 52 deg ball would still be rising at the front rim, so
// short floaters get just enough extra arc for a 42 deg entry (max 60 deg, floater height).
export const shotAngle=(range,dy=.6)=>{const base=Math.max(45,Math.min(52,52-.75*Math.max(0,range-2.6)));
 const need=Math.atan(Math.tan(42*Math.PI/180)+2*Math.max(0,dy)/Math.max(.5,range))*180/Math.PI;return Math.min(60,Math.max(base,need));};
export function launchBall(start,end,duration,opts){
 const dy=(end.y??HOOP.y)-start.y,dx=end.x-start.x,dz=end.z-start.z;
 // Ensure enough descent angle for the whole ball to fit through the hoop (or use the requested launch angle).
 const t=opts?.deg?arcTime(start,end,opts.deg):Math.max(.18,duration,Math.sqrt(Math.max(0,dy+Math.hypot(dx,dz)*.92)*2/GRAVITY));
 return {x:start.x,y:start.y,z:start.z,vx:(end.x-start.x)/t,
  vy:dy/t+.5*GRAVITY*t,vz:(end.z-start.z)/t,t:0,t0:t,scored:false,falls:0,...backspin(dx,dz)};
}
// Rim finishes carry the ball over the hoop before release, then drive it
// down. The real rim and scoring solver still resolves the crossing.
export function launchDunk(start,end){
 const t=.085,dx=end.x-start.x,dz=end.z-start.z;
 return {x:start.x,y:start.y,z:start.z,vx:dx/t,vy:(end.y-start.y)/t+.5*GRAVITY*t,
  vz:dz/t,t:0,t0:t,scored:false,falls:0,wx:0,wy:0,wz:0};
}
// Round 13: a jumper leaves the hand with ~2.4 rev/s of backspin (axis = travel x up, so the top of the ball turns
// back toward the shooter). Spin then trades with sliding at every contact (below).
export const SHOT_SPIN=15;
function backspin(dx,dz){const h=Math.hypot(dx,dz)||1;return {wx:-dz/h*SHOT_SPIN,wy:0,wz:dx/h*SHOT_SPIN};}
// Round 13: impulse contact for a hollow ball (I = 2/3 m R^2). Normal: restitution e. Tangential: Coulomb friction
// mu acting on the contact-point slip (linear + spin), capped at mu * normal impulse; it converts backspin into a
// soft bounce/kick back, lets the ball roll around the ring, and bites on the glass. 'friction' keeps a small
// rolling loss so the old tuned scenes stay close.
function bounce(b,nx,ny,nz,e,friction,mu=.42){
 const v=b.vx*nx+b.vy*ny+b.vz*nz;
 if(v>=0)return;
 const wx=b.wx||0,wy=b.wy||0,wz=b.wz||0,R=BALL_RADIUS;
 // contact point r = -n R ; slip u = v_t + w x r
 const rx=-nx*R,ry=-ny*R,rz=-nz*R;
 let ux=b.vx-nx*v+(wy*rz-wz*ry),uy=b.vy-ny*v+(wz*rx-wx*rz),uz=b.vz-nz*v+(wx*ry-wy*rx);
 const us=Math.hypot(ux,uy,uz),cap=mu*(1+e)*-v;
 let k=us>1e-9?Math.min(1/2.5,cap/us):0;
 const dx=-ux*k,dy=-uy*k,dz=-uz*k; // change of linear velocity from friction
 b.vx+=dx-nx*v*(1+e);b.vy+=dy-ny*v*(1+e);b.vz+=dz-nz*v*(1+e);
 // tangential damping (old model) applied only to the part along the surface
 const vn=b.vx*nx+b.vy*ny+b.vz*nz,f=Math.min(1,friction+.08);
 b.vx=nx*vn+(b.vx-nx*vn)*f;b.vy=ny*vn+(b.vy-ny*vn)*f;b.vz=nz*vn+(b.vz-nz*vn)*f;
 const s=1.5/(R*R);
 b.wx=wx+s*(ry*dz-rz*dy);b.wy=wy+s*(rz*dx-rx*dz);b.wz=wz+s*(rx*dy-ry*dx);
}
export function stepBall(b,dt){
 const events={rim:false,board:false,floor:false,score:false};
 let iterations=Math.max(1,Math.ceil(dt/sub)),h=dt/iterations;
 while(iterations--){
  const x=b.x,y=b.y,z=b.z;
  b.t+=h;
  b.x+=b.vx*h;b.y+=b.vy*h-.5*GRAVITY*h*h;b.z+=b.vz*h;b.vy-=GRAVITY*h;
  // A finite glass rectangle, not an infinite wall extending through the court.
  if(Math.abs(b.x)<.935+BALL_RADIUS&&b.y>2.97-BALL_RADIUS&&b.y<4.02+BALL_RADIUS){
   if(z>=GLASS_NEAR+BALL_RADIUS&&b.z<GLASS_NEAR+BALL_RADIUS&&b.vz<0){
    b.z=GLASS_NEAR+BALL_RADIUS;bounce(b,0,0,1,.6,.9);events.board=true;
   }else if(z<=GLASS_FAR-BALL_RADIUS&&b.z>GLASS_FAR-BALL_RADIUS&&b.vz>0){
    b.z=GLASS_FAR-BALL_RADIUS;bounce(b,0,0,-1,.6,.9);events.board=true;
   }
  }
  const rx=b.x-HOOP.x,rz=b.z-HOOP.z,rad=Math.hypot(rx,rz);
  if(rad>1e-6&&Math.abs(rad-RING)<BALL_RADIUS+WIRE&&Math.abs(b.y-HOOP.y)<BALL_RADIUS+WIRE){
   const cx=HOOP.x+rx/rad*RING,cz=HOOP.z+rz/rad*RING;
   const nx=b.x-cx,ny=b.y-HOOP.y,nz=b.z-cz,n=Math.hypot(nx,ny,nz),contact=BALL_RADIUS+WIRE;
   if(n<contact&&n>1e-6){
    const inv=1/n,push=(contact+.0002)*inv;
    b.x=cx+nx*push;b.y=HOOP.y+ny*push;b.z=cz+nz*push;
    bounce(b,nx*inv,ny*inv,nz*inv,.58,.82);events.rim=true; // round 11: real rim COR ~.5-.6 with tangential loss (was .66/.93: superball)
   }
  }
  // round 18: no hovering: a ball that sits on top of the rod (barely moving sideways) for 0.3 s rolls off
  {const rr=Math.hypot(b.x-HOOP.x,b.z-HOOP.z);
   if(Math.abs(rr-RING)<.09&&b.y>HOOP.y&&b.y<HOOP.y+BALL_RADIUS+WIRE+.08&&Math.hypot(b.vx,b.vz)<.3){b.rimTop=(b.rimTop||0)+h;
    if(b.rimTop>.3){const sx=(b.x-HOOP.x)/(rr||1),sz=(b.z-HOOP.z)/(rr||1),o=rr<RING?-1:1;b.vx+=sx*o*.45;b.vz+=sz*o*.45;b.rimTop=0;}}
   else b.rimTop=0;}
  if(!b.scored&&b.vy<0&&y>=HOOP.y&&b.y<HOOP.y){
   const u=(y-HOOP.y)/(y-b.y), r=Math.hypot(x+(b.x-x)*u-HOOP.x,z+(b.z-z)*u-HOOP.z);
   if(r<=RIM_R-BALL_RADIUS+.001){b.scored=true;events.score=true;}
  }
  // Round 18: the net catches a made ball: sideways motion dies and the drop slows while it is inside the net
  if(b.scored&&b.y<HOOP.y&&b.y>HOOP.y-.42&&Math.hypot(b.x-HOOP.x,b.z-HOOP.z)<RIM_R){const k=Math.exp(-24*h);b.vx*=k;b.vz*=k;b.vy*=Math.exp(-1.6*h);b.wx*=k;b.wz*=k;}
  if(b.y<BALL_RADIUS){
   b.y=BALL_RADIUS;
   // round 15: livelier hardwood bounce (.64 -> .69), more grip so spin bites
   if(b.vy<-.5){bounce(b,0,1,0,.76,.88,.5);b.falls=(b.falls??0)+1;events.floor=true;}
   else{b.vy=0;b.vx*=Math.exp(-1.45*h);b.vz*=Math.exp(-1.45*h);b.wx=b.vz/BALL_RADIUS;b.wy=0;b.wz=-b.vx/BALL_RADIUS;} // rolling, spin matches travel
  }
 }
 return events;
}

// The far goal uses the same collision geometry reflected through midcourt.
export const COURT_MIRROR=13.98;
export function stepFullCourtBall(b,dt,far=false){
 if(!far)return stepBall(b,dt);
 b.z=COURT_MIRROR-b.z;b.vz=-b.vz;
 const e=stepBall(b,dt);
 b.z=COURT_MIRROR-b.z;b.vz=-b.vz;
 return e;
}
