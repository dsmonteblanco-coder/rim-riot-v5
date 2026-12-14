import {passArc} from './ball-control.mjs';
import {COURT_MIRROR} from './ball-physics.mjs';

const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const lerp=(a,b,t)=>a+(b-a)*t;
export const ease=t=>{t=limit(t,0,1);return t*t*(3-2*t);};
const role=[[-5.53,4.35],[5.53,3.65],[.75,6.5],[-2.6,-2.4]];

export function restartSpot(from,far,reason){
 const end=far?COURT_MIRROR+6.73:-6.73;
 if(reason==='Made basket'||reason==='Made free throw'||reason==='Start of period')return {x:1.62,z:end};
 if(reason==='Out of bounds'&&(from.z<=-6.60||from.z>=COURT_MIRROR+6.60))
  return {x:limit(from.x,-6.76,6.76),z:from.z<0?-6.73:COURT_MIRROR+6.73};
 return {x:from.x>0?7.74:-7.74,z:limit(from.z,-5.74,COURT_MIRROR+5.74)};
}

export function selectInbound(players,team,spot,user){
 const id=team*5, order=[id,id+1,id+2,id+3,id+4];
 const nearest=(ids,point)=>ids.reduce((a,i)=>a<0||length(players[i],point)<length(players[a],point)?i:a,-1);
 // Keep the existing user as catcher only if they are actually near the play.
 const from=nearest(order.filter(i=>i!==user),spot);
 const target={x:limit(spot.x,-4.72,4.72),z:limit(spot.z+(team===0?-1:1)*2.65,-4.95,COURT_MIRROR+4.95)};
 const options=order.filter(i=>i!==from);
 const to=options.includes(user)&&length(players[user],target)<3.4?user:nearest(options,target);
 return {from,to,target};
}

export function handoffPoint(p,targ,y=1.28){
 const dx=targ.x-p.x,dz=targ.z-p.z,d=Math.max(.001,Math.hypot(dx,dz));
 return {x:p.x+.36*dx/d,y:y+(p.jump??0),z:p.z+.36*dz/d};
}

export function inboundPosition(a,players){
 const recv=players[a.to],take=handoffPoint(players[a.passer],recv);
 if(a.release){
  return passArc(a.release,a.landing??handoffPoint(recv,a.release,1.14),.22,a.air/a.duration);
 }
 if(a.hold!==null)return take;
 const t=ease(a.age/.52), rest={x:a.spot.x,z:a.spot.z};
 const scoop=ease(1-length(rest,players[a.passer])/.90);
 return {x:lerp(lerp(a.origin.x,rest.x,t),take.x,scoop),y:lerp(lerp(a.origin.y,.13,ease(a.age/.34))+.18*Math.sin(Math.PI*t)**2,take.y,scoop),z:lerp(lerp(a.origin.z,rest.z,t),take.z,scoop)};
}

// Two outside runners, a rim runner and a trailer. Roles are stable
// for the possession; attack direction mirrors the same geometry.
export function laneTarget(i,handler,team,ball,order=null){
 const dir=team===0?-1:1, rim=team===0?-5.25:COURT_MIRROR+5.25;
 const slot=order?.indexOf(i)??-1;
 const [x,lead]=role[slot>=0?slot:(i-handler+5)%5-1]??[0,0];
 const near=ease(1-Math.abs(ball.z-rim)/8.5);
 const progress=limit((ball.z-rim)*-dir,0,30);
 const front=Math.abs(x)===5.53?rim-dir*(x<0?1.8:2.85):lead>0?rim-dir*.95:rim-dir*6.7;
 const z=lerp(rim-dir*progress+dir*lead,front,near);
 return {x:x*(team===0?1:-1),z:limit(z,-5.1,COURT_MIRROR+5.1)};
}

export function markTarget(mark,team,onBall,goal){
 const dx=-mark.x,dz=goal-mark.z,n=Math.hypot(dx,dz)||1;
 const gap=onBall?.86:.69, retreat=team===0?-1:1;
 return {x:mark.x+dx/n*gap,z:mark.z+dz/n*gap+retreat*(onBall?0:.29)};
}

// Dead ball and opponent possessions follow the actual play, not an
// off-screen controlled player. Limit longitudinal pans in metres/sec.
export function broadcastFocus(last,g,b,dt){
 const inbound=g.match.inbound,handler=g.players[g.handler];
 const want=inbound
  ?lerp(inbound.spot.z,b.z,inbound.release?.48:.22)
  :g.flight||g.loose||g.pass?b.z:lerp(b.z,handler.z,.30);
 if(last===null)return want;
 return last+limit((want-last)*(1-Math.exp(-5.4*dt)),-8.1*dt,8.1*dt);
}
