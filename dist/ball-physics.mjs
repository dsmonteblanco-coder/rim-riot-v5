// Coordinates are metres, time is in seconds. No dependency on gameplay state.
export const HOOP=Object.freeze({x:0,y:3.05,z:-5.25});
export const BALL_RADIUS=.123;
export const GRAVITY=9.81;
const RING=.229, WIRE=.019, GLASS_NEAR=-5.65, GLASS_FAR=-5.715;
const sub=1/360;
export function launchBall(start,end,duration){
 const dy=(end.y??HOOP.y)-start.y,dx=end.x-start.x,dz=end.z-start.z;
 // Ensure enough descent angle for the whole ball to fit through the hoop.
 const t=Math.max(.18,duration,Math.sqrt(Math.max(0,dy+Math.hypot(dx,dz)*.92)*2/GRAVITY));
 return {x:start.x,y:start.y,z:start.z,vx:(end.x-start.x)/t,
  vy:dy/t+.5*GRAVITY*t,vz:(end.z-start.z)/t,t:0,scored:false,falls:0};
}
function bounce(b,nx,ny,nz,e,friction){
 const v=b.vx*nx+b.vy*ny+b.vz*nz;
 if(v>=0)return;
 const vx=b.vx-nx*v,vy=b.vy-ny*v,vz=b.vz-nz*v;
 b.vx=vx*friction-nx*v*e;b.vy=vy*friction-ny*v*e;b.vz=vz*friction-nz*v*e;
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
  if(!b.scored&&b.vy<0&&y>=HOOP.y&&b.y<HOOP.y){
   const u=(y-HOOP.y)/(y-b.y), r=Math.hypot(x+(b.x-x)*u-HOOP.x,z+(b.z-z)*u-HOOP.z);
   if(r<=RING-WIRE-BALL_RADIUS+.001){b.scored=true;events.score=true;}
  }
  if(b.y<BALL_RADIUS){
   b.y=BALL_RADIUS;
   if(b.vy<-.5){bounce(b,0,1,0,.64,.86);b.falls=(b.falls??0)+1;events.floor=true;}
   else{b.vy=0;b.vx*=Math.exp(-1.45*h);b.vz*=Math.exp(-1.45*h);}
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
