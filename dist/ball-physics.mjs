// Coordinates are metres, time is in seconds. No dependency on gameplay state.
export const HOOP=Object.freeze({x:0,y:3.05,z:-5.25});
export const BALL_RADIUS=.12; // round 18: size-7 ball (0.749 m circumference)
export const GRAVITY=9.81;
// Round 18: regulation rim: 0.4572 m inner diameter (RIM_R = 0.2286), 16 mm rod (WIRE = rod radius .008);
// RING = the rod's centre-line radius. A ball scores only when its centre crosses the rim plane inside RIM_R - BALL_RADIUS.
export const RIM_R=.2286;
export const RIM_WIRE=.008, RIM_CENTERLINE=RIM_R+RIM_WIRE;
const GLASS={minX:-.915,maxX:.915,minY:2.955,maxY:4.025,minZ:-5.700,maxZ:-5.667};
const RING=RIM_CENTERLINE, WIRE=RIM_WIRE, EPS=.000015;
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
// An inflated sphere has moment of inertia 2/3 mR². Sliding friction is capped
// by the normal impulse; a glancing contact must not stop the ball along the face.
function bounce(b,nx,ny,nz,e,mu,mx=0,mz=0,my=0){
 const v=(b.vx-mx)*nx+(b.vy-my)*ny+(b.vz-mz)*nz;
 if(v>=0)return false;
 const wx=b.wx||0,wy=b.wy||0,wz=b.wz||0,R=BALL_RADIUS;
 const rx=-nx*R,ry=-ny*R,rz=-nz*R;
 const ux=b.vx-mx-nx*v+(wy*rz-wz*ry),uy=b.vy-my-ny*v+(wz*rx-wx*rz),uz=b.vz-mz-nz*v+(wx*ry-wy*rx);
 const us=Math.hypot(ux,uy,uz),normal=(1+e)*-v;
 const k=us>1e-9?Math.min(.4,mu*normal/us):0;
 const dx=-ux*k,dy=-uy*k,dz=-uz*k;
 b.vx+=dx+nx*normal;b.vy+=dy+ny*normal;b.vz+=dz+nz*normal;
 const s=1.5/(R*R);
 b.wx=wx+s*(ry*dz-rz*dy);b.wy=wy+s*(rz*dx-rx*dz);b.wz=wz+s*(rx*dy-ry*dx);
 return true;
}
// A timed block is an impulse off the underside of the swatting hand,
// not a fixed push toward one sideline. Eligibility and game rules stay
// with the match; this function only resolves the local contact velocity.
export function blockDeflection(b,p){
 const dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);
 const tilt=.20,inv=d>1e-5?tilt/d:0;
 const handVy=Math.min(-.55,(p.vy||0)*.45-1.44);
 return bounce(b,dx*inv,d>1e-5?-Math.sqrt(1-tilt*tilt):-1,dz*inv,.21,.27,p.vx||0,p.vz||0,handVy);
}
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
const rail={type:'rim',radius:BALL_RADIUS+WIRE};
const glass={type:'board',radius:BALL_RADIUS};
const floor={type:'floor',radius:0};
function shapeVector(shape,x,y,z,t,out){
 if(shape===rail){
  const rx=x-HOOP.x,rz=z-HOOP.z,n=Math.hypot(rx,rz);
  out.x=n>1e-9?rx*(1-RING/n):-RING;out.y=y-HOOP.y;out.z=n>1e-9?rz*(1-RING/n):0;
 }else if(shape===glass){
  out.x=x-clamp(x,GLASS.minX,GLASS.maxX);
  out.y=y-clamp(y,GLASS.minY,GLASS.maxY);
  out.z=z-clamp(z,GLASS.minZ,GLASS.maxZ);
  if(!out.x&&!out.y&&!out.z)out.z=z>(GLASS.minZ+GLASS.maxZ)*.5?EPS:-EPS;
 }else{
  out.x=x-shape.x-shape.vx*t;out.y=y-clamp(y,.12,.87);out.z=z-shape.z-shape.vz*t;
  if(!out.x&&!out.y&&!out.z)out.x=EPS;
 }
 return Math.hypot(out.x,out.y,out.z)-shape.radius;
}
function hitTime(b,shape,h,time,v,grounded){
 const g=grounded?0:GRAVITY;
 const speed=Math.hypot(b.vx-(shape.vx||0),b.vy,b.vz-(shape.vz||0))+g*h;
 if(speed<1e-8)return Infinity;
 let u=0;
 for(let i=0;i<20;i++){
  const gap=shapeVector(shape,b.x+b.vx*u,b.y+b.vy*u-.5*g*u*u,b.z+b.vz*u,time+u,v);
  if(gap<=EPS){
   const vn=(b.vx-(shape.vx||0))*v.x+(b.vy-g*u)*v.y+(b.vz-(shape.vz||0))*v.z;
   if(gap< -EPS||vn< -1e-8)return u;
   // The previous contact is separating. Check if gravity bends this
   // short interval back into the surface rather than recolliding at u=0.
   const end=shapeVector(shape,b.x+b.vx*h,b.y+b.vy*h-.5*g*h*h,b.z+b.vz*h,time+h,v);
   return end< -EPS?h:Infinity;
  }
  u+=gap/speed;
  if(u>h)return Infinity;
 }
 return shapeVector(shape,b.x+b.vx*h,b.y+b.vy*h-.5*g*h*h,b.z+b.vz*h,time+h,v)<0?h:Infinity;
}
function flightAdvance(b,h,events,grounded){
 if(h<=0)return;
 const g=grounded?0:GRAVITY, y=b.y,vy=b.vy;
 // Score the downward plane crossing at the actual time, before resolving any later contact.
 const disc=vy*vy+2*GRAVITY*(y-HOOP.y);
 if(!grounded&&!b.scored&&y>=HOOP.y&&disc>=0&&y+vy*h-.5*g*h*h<HOOP.y){
  const u=(vy+Math.sqrt(disc))/GRAVITY;
  if(Math.hypot(b.x+b.vx*u-HOOP.x,b.z+b.vz*u-HOOP.z)<=RIM_R-BALL_RADIUS+.001){b.scored=true;events.score=true;}
 }
 b.x+=b.vx*h;b.y+=b.vy*h-.5*g*h*h;b.z+=b.vz*h;b.vy-=g*h;
}
function roll(b,h){
 // Keep the actual spin when a bounce settles, bleeding contact-patch slip
 // into rotation. A slow rolling ball comes to a finite stop, not a long creep.
 const wx=b.wx||0,wz=b.wz||0,R=BALL_RADIUS;
 const ux=b.vx+wz*R,uz=b.vz-wx*R,u=Math.hypot(ux,uz);
 const k=u>1e-9?Math.min(.4,.40*GRAVITY*h/u):0;
 b.vx-=ux*k;b.vz-=uz*k;
 b.wx=wx+1.5*uz*k/R;b.wz=wz-1.5*ux*k/R;
 const speed=Math.hypot(b.vx,b.vz),f=speed>0?Math.max(0,1-.53*h/speed):0;
 const wxRoll=b.vz/R,wzRoll=-b.vx/R,wf=Math.exp(-.74*h);
 b.vx*=f;b.vz*=f;b.wx=(b.wx-wxRoll)*wf+b.vz/R;b.wz=(b.wz-wzRoll)*wf-b.vx/R;
 b.wy=(b.wy||0)*Math.exp(-1.18*h);
}
function netDrag(b,h){
 const d=(HOOP.y-b.y)/.432;
 if(!b.scored||d<=0||d>=1)return;
 const rad=Math.hypot(b.x-HOOP.x,b.z-HOOP.z),neck=.226-.096*Math.pow(d,.85);
 if(rad>neck+BALL_RADIUS)return;
 const stretch=Math.max(0,rad+BALL_RADIUS+.012-neck),bite=clamp(stretch/.046,0,1);
 if(bite<=0)return;
 const s=Math.exp(-46*bite*h),spring=rad>1e-5?310*stretch*h/rad:0;
 b.vx=b.vx*s-(b.x-HOOP.x)*spring;b.vz=b.vz*s-(b.z-HOOP.z)*spring;
 b.vy*=Math.exp(-2.3*bite*h);
 b.wx=(b.wx||0)*s;b.wz=(b.wz||0)*s;
}
function nearbyLegs(b,dt,players,mirrored){
 const shapes=[];
 if(!players||b.y>1.0+Math.abs(b.vy)*dt+GRAVITY*dt*dt)return shapes;
 for(let i=0;i<players.length;i++){
  const p=players[i];if(p.jump>.05)continue;
  const vx=p.vx??0,vz=mirrored?-(p.vz??0):(p.vz??0);
  const z=mirrored?COURT_MIRROR-p.z:p.z;
  if(Math.hypot(b.x-p.x,b.z-z)>.45+Math.hypot(b.vx-vx,b.vz-vz)*dt)continue;
  const sx=Math.cos(p.face||0)*.135,sz=Math.sin(p.face||0)*(mirrored?.135:-.135);
  // The inside and outside of each leg deflect differently, unlike a
  // solid cylinder around the torso. Use player-relative contact velocity.
  for(const s of [-1,1])shapes.push({type:'leg',radius:BALL_RADIUS+.083,i,x:p.x+s*sx,z:z+s*sz,vx,vz});
 }
 return shapes;
}
export function stepBall(b,dt,players,mirrored=false){
 const events={rim:false,board:false,floor:false,score:false};
 if(dt<=0)return events;
 if(b.y<BALL_RADIUS)b.y=BALL_RADIUS;
 b.t=(b.t??0)+dt;
 const legs=nearbyLegs(b,dt,players,mirrored),v={};
 let iterations=Math.max(1,Math.ceil(dt/sub)),h=dt/iterations,time=0;
 while(iterations--){
  let left=h,n=0;
  while(left>1e-8&&n++<6){
   const grounded=b.y<=BALL_RADIUS+EPS&&b.vy<=0&&b.vy>-.44;
   if(grounded){b.y=BALL_RADIUS;b.vy=0;}
   let first=left+1,shape;
   if(!grounded&&b.y+b.vy*left-.5*GRAVITY*left*left<=BALL_RADIUS){
    const root=Math.sqrt(b.vy*b.vy+2*GRAVITY*Math.max(0,b.y-BALL_RADIUS));
    first=b.vy<0?2*(b.y-BALL_RADIUS)/(root-b.vy):(b.vy+root)/GRAVITY;
    shape=floor;
   }
   const yreach=Math.abs(b.vy)*left+.5*GRAVITY*left*left;
   if(b.y+yreach>2.80&&b.y-yreach<4.16){
    const travel=Math.hypot(b.vx,b.vz)*left;
    if(Math.abs(b.z-HOOP.z)<RING+rail.radius+travel&&Math.abs(b.x-HOOP.x)<RING+rail.radius+travel&&Math.abs(b.y-HOOP.y)<rail.radius+yreach){
     const t=hitTime(b,rail,left,time,v,grounded);if(t<first){first=t;shape=rail;}
    }
    if(b.z<GLASS.maxZ+BALL_RADIUS+travel&&b.z>GLASS.minZ-BALL_RADIUS-travel&&Math.abs(b.x)<GLASS.maxX+BALL_RADIUS+travel){
     const t=hitTime(b,glass,left,time,v,grounded);if(t<first){first=t;shape=glass;}
    }
   }
   for(const leg of legs){
    if(b.y-yreach>.87+leg.radius)break;
    const t=hitTime(b,leg,left,time,v,grounded);if(t<first){first=t;shape=leg;}
   }
   const advance=Math.min(left,first);
   flightAdvance(b,advance,events,grounded);
   if(grounded)roll(b,advance);
   netDrag(b,advance);time+=advance;left-=advance;
   if(!shape)break;
   if(shape===floor){
    b.y=BALL_RADIUS;
    if(b.vy<-.44){
     const e=.62+.14*clamp((-b.vy-.44)/3.6,0,1);
     bounce(b,0,1,0,e,.49);b.falls=(b.falls??0)+1;events.floor=true;
    }else b.vy=0;
    continue;
   }
   const gap=shapeVector(shape,b.x,b.y,b.z,time,v),m=gap+shape.radius;
   if(m<1e-9)break;
   let nx=v.x/m,ny=v.y/m,nz=v.z/m;
   if(shape===rail&&ny>.99&&Math.hypot(nx,nz)<.022&&Math.hypot(b.vx,b.vz)<.04){
    // A perfectly centered drop over a perfectly circular rod is an unstable
    // numerical equilibrium. A ~2.9 mm crown offset lets gravity roll it off
    // without a timed horizontal kick injected after impact.
    const rx=b.x-HOOP.x,rz=b.z-HOOP.z,k=.023/(Math.hypot(rx,rz)||1);
    const o=Math.hypot(rx,rz)<RING?-1:1;
    nx=rx*k*o;nz=rz*k*o;ny=Math.sqrt(1-nx*nx-nz*nz);
    const adjust=(RING-Math.hypot(rx,rz))/(Math.hypot(rx,rz)||1);
    const r=shape.radius+2*EPS;
    b.x+=rx*adjust+nx*r;b.y=HOOP.y+ny*r;b.z+=rz*adjust+nz*r;
   }else{
    const push=Math.max(0,2*EPS-gap);
    b.x+=nx*push;b.y+=ny*push;b.z+=nz*push;
   }
   if(shape===rail){
    const speed=Math.max(0,-(nx*b.vx+ny*b.vy+nz*b.vz));
    if(bounce(b,nx,ny,nz,.55*clamp(speed/.8,0,1),.35))events.rim=true;
   }else if(shape===glass){
    if(bounce(b,nx,ny,nz,.60,.24))events.board=true;
   }else{
    if(bounce(b,nx,ny,nz,.28,.36,shape.vx,shape.vz))events.leg=shape.i;
   }
  }
  if(left>1e-8){time+=left; /* Limit contact iterations; don't penetrate on a degenerate wedge. */ }
 }
 return events;
}
// The far goal uses the same collision geometry reflected through midcourt.
export const COURT_MIRROR=13.98;
export function stepFullCourtBall(b,dt,far=false,players){
 if(!far)return stepBall(b,dt,players);
 b.z=COURT_MIRROR-b.z;b.vz=-b.vz;
 // Spin is an axial vector: under a z reflection x and y flip, z does not.
 if(b.wx!=null)b.wx=-b.wx;
 if(b.wy!=null)b.wy=-b.wy;
 const e=stepBall(b,dt,players,true);
 b.z=COURT_MIRROR-b.z;b.vz=-b.vz;
 if(b.wx!=null)b.wx=-b.wx;
 if(b.wy!=null)b.wy=-b.wy;
 return e;
}
