// Round 11: steady broadcast camera (ported from Rim Riot v2 v3k's sideline cam).
// Round 17: TV/2K-style sideline broadcast. Fixed height, distance, pitch and FOV (no zoom ever); only the look
// point pans along the court, slowly and critically damped. The frame follows the ball (not the handler, so a
// steal or rebound never snaps it), leans toward the rim being attacked (42% of the way, so the rim stays in frame on a phone) through a direction that eases over
// ~1.5 s instead of flipping on a change of possession, and leads gently in the direction of play.
// It is clamped to the court, so the lens never ends up on the crowd or the side of a backboard.
import {COURT_MIRROR} from './ball-physics.mjs';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const mix=(a,b,t)=>a+(b-a)*t;
export const RAIL={x:1,y:.49,z:.226}; // ~25.5 deg down (inside the 22-28 deg broadcast band)
const RN=Math.hypot(RAIL.x,RAIL.y,RAIL.z);
export const PITCH_DEG=Math.atan2(RAIL.y,Math.hypot(RAIL.x,RAIL.z))*180/Math.PI;
export const STEADY={dist:10.9,lookY:1.15,deadZ:.9,freqZ:.4,freqX:.3,minZ:-1.4,maxZ:COURT_MIRROR+1.4,maxX:1.1,
 rimMix:.42,rimMax:3.8,dirTau:1.5,lead:.22,leadMax:1.1,leadTau:.8,maxPan:5.5,portraitX:-2.2,portraitMix:.62,portraitEnd:2.4}; // portrait shows ~±4.9 m of court: let the aim run 2.4 m further so the rim stays in frame
function spring(s,key,target,dt,freq){
 const w=freq*Math.PI*2,v=s['v'+key]||0,e=s[key]-target,ex=Math.exp(-w*dt),tmp=(v+w*e)*dt;
 s['v'+key]=(v-w*tmp)*ex;s[key]=target+(e+tmp)*ex;
}
const rimZ=far=>far?COURT_MIRROR+5.25:-5.25;
// Where the play is (before the rim lean / lead). Never the inbound spot itself and never a backboard.
export function playFocus(g,ball){
 const m=g.match,p=g.players[g.handler]??ball;
 const ft=m?.freeThrows;
 if(ft){const z=p.z>COURT_MIRROR/2?rimZ(true):rimZ(false);return {x:0,z:z+(z>0?-4.2:4.2),fixed:true};}
 if(m?.inbound){const a=m.inbound,t=g.players[a.to]??ball;return {x:t.x*.5,z:mix(t.z,a.spot.z,.25)};}
 if(g.flight){const f=g.flight,z=rimZ(!!f.far);return {x:ball.x*.5,z:mix(ball.z,z,.45),fixed:true};}
 if(g.pass?.kind==='team'){const t=g.players[g.pass.to];return {x:mix(ball.x,t.x,.5),z:mix(ball.z,t.z,.55)};}
 return {x:ball.x,z:ball.z};
}
export function steadyCamera(s,g,ball,dt,aspect=16/9){
 const portrait=aspect<1; // portrait: aim toward the far sideline (less crowd above, the lane mid-screen) and lean harder to the rim
 const h=Math.min(Math.max(dt,0),.1),f=playFocus(g,ball);
 const dirT=g.team===1?1:-1,p=g.players?.[g.handler],vz=p&&!g.loose&&!g.flight?(p.vz||0):0;
 if(!s||!Number.isFinite(s.z)||!Number.isFinite(s.x)){const z0=clamp(f.z,STEADY.minZ,STEADY.maxZ);s={z:z0,x:clamp(f.x*.22,-STEADY.maxX,STEADY.maxX),tz:z0,vz:0,vx:0,dir:dirT,lead:0};}
 // possession direction and lead ease in (no step on a turnover); a free throw or shot frames its rim as-is
 s.dir+=(dirT-s.dir)*(1-Math.exp(-h/STEADY.dirTau));
 s.lead+=(clamp(vz*STEADY.lead,-STEADY.leadMax,STEADY.leadMax)-s.lead)*(1-Math.exp(-h/STEADY.leadTau));
 // the attacked rim slides between the two baskets as s.dir eases, so the lean never jumps
 const zr=mix(rimZ(false),rimZ(true),(s.dir+1)/2),lean=clamp((zr-f.z)*(portrait?STEADY.portraitMix:STEADY.rimMix),-STEADY.rimMax,STEADY.rimMax);
 const lo=STEADY.minZ-(portrait?STEADY.portraitEnd:0),hi=STEADY.maxZ+(portrait?STEADY.portraitEnd:0);
 const fz=clamp(f.fixed?f.z:f.z+lean+s.lead,lo,hi),fx=clamp(f.x*.22,-STEADY.maxX,STEADY.maxX);
 // dead zone: the target only moves once the play leaves a band around the current aim (mostly static)
 if(fz>s.tz+STEADY.deadZ)s.tz=fz-STEADY.deadZ;else if(fz<s.tz-STEADY.deadZ)s.tz=fz+STEADY.deadZ;
 s.tz=clamp(s.tz,lo,hi);
 const z0=s.z,x0=s.x;
 spring(s,'z',s.tz,h,STEADY.freqZ);spring(s,'x',fx,h,STEADY.freqX);
 // pan-rate cap: a long outlet pass never whips the lens
 const m=STEADY.maxPan*h;if(Math.abs(s.z-z0)>m){s.z=z0+Math.sign(s.z-z0)*m;s.vz=clamp(s.vz,-STEADY.maxPan,STEADY.maxPan);}
 if(Math.abs(s.x-x0)>m*.5){s.x=x0+Math.sign(s.x-x0)*m*.5;}
 s.z=clamp(s.z,lo-.3,hi+.3);
 const look={x:s.x+(portrait?STEADY.portraitX:0),y:STEADY.lookY,z:s.z},k=STEADY.dist/RN;
 s.look=look;s.eye={x:look.x+RAIL.x*k,y:look.y+RAIL.y*k,z:look.z+RAIL.z*k};
 return s;
}
