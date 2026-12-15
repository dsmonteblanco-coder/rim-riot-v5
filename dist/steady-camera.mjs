// Round 11: steady broadcast camera (ported from Rim Riot v2 v3k's sideline cam).
// Fixed height, distance and pitch; only the look point slides along the court. The look point follows the play
// with a dead zone and an exact critically damped spring (frame-rate independent), and it is clamped to the court,
// so the lens can never end up on the crowd, the side of a backboard or the out-of-bounds inbound spot.
import {COURT_MIRROR} from './ball-physics.mjs';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const mix=(a,b,t)=>a+(b-a)*t;
export const RAIL={x:1,y:.49,z:.226}; // round 16: ~25.5 deg down like the 2K default broadcast cam (was 23)
const RN=Math.hypot(RAIL.x,RAIL.y,RAIL.z);
export const STEADY={dist:10.9,lookY:1.15,deadZ:1.35,freqZ:.62,freqX:.42,minZ:-1.4,maxZ:COURT_MIRROR+1.4,maxX:1.1};
function spring(s,key,target,dt,freq){
 const w=freq*Math.PI*2,v=s['v'+key]||0,e=s[key]-target,ex=Math.exp(-w*dt),tmp=(v+w*e)*dt;
 s['v'+key]=(v-w*tmp)*ex;s[key]=target+(e+tmp)*ex;
}
// Where the play is. Never the inbound spot itself (it is out of bounds) and never a backboard.
export function playFocus(g,ball){
 const m=g.match,p=g.players[g.handler]??ball;
 const rimZ=far=>far?COURT_MIRROR+5.25:-5.25;
 const ft=m?.freeThrows;
 if(ft){const z=p.z>COURT_MIRROR/2?rimZ(true):rimZ(false);return {x:0,z:z+(z>0?-4.2:4.2)};}
 if(m?.inbound){const a=m.inbound,t=g.players[a.to]??ball;return {x:t.x*.5,z:mix(t.z,a.spot.z,.25)};}
 if(g.flight){const f=g.flight,z=rimZ(!!f.far);return {x:ball.x*.5,z:mix(ball.z,z,.45)};}
 if(g.pass?.kind==='team'){const t=g.players[g.pass.to];return {x:mix(ball.x,t.x,.5),z:mix(ball.z,t.z,.55)};}
 if(g.loose)return {x:ball.x,z:ball.z};
 // v2 hoopMix: lean the frame toward the rim being attacked so the basket stays in the shot.
 const dir=g.team===1?1:-1,rim=rimZ(g.team===1);
 return {x:p.x,z:mix(p.z,rim,.34)+dir*.6};
}
export function steadyCamera(s,g,ball,dt){
 const f=playFocus(g,ball);
 const fz=clamp(f.z,STEADY.minZ,STEADY.maxZ),fx=clamp(f.x*.22,-STEADY.maxX,STEADY.maxX);
 if(!s||!Number.isFinite(s.z)||!Number.isFinite(s.x))s={z:fz,x:fx,tz:fz,vz:0,vx:0};
 // dead zone: the target only moves once the play leaves a band around the current aim
 if(fz>s.tz+STEADY.deadZ)s.tz=fz-STEADY.deadZ;else if(fz<s.tz-STEADY.deadZ)s.tz=fz+STEADY.deadZ;
 s.tz=clamp(s.tz,STEADY.minZ,STEADY.maxZ);
 const h=Math.min(Math.max(dt,0),.1);
 spring(s,'z',s.tz,h,STEADY.freqZ);spring(s,'x',fx,h,STEADY.freqX);
 s.z=clamp(s.z,STEADY.minZ-.3,STEADY.maxZ+.3);
 const look={x:s.x,y:STEADY.lookY,z:s.z},k=STEADY.dist/RN;
 s.look=look;s.eye={x:look.x+RAIL.x*k,y:look.y+RAIL.y*k,z:look.z+RAIL.z*k};
 return s;
}
