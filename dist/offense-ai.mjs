// Round 14: freelance half-court offense for the CPU team. One "action" at a time, picked from reads of the
// defense and run as a tiny state machine. Each tick returns where the handler should go, spots for the players
// involved, and an optional pass. Everyone else keeps the existing spacing (spacedDriveLane / offBallMove).
//   pnr / pop : a big sets a ball screen on the rim side of the handler's defender; handler comes off it, the big
//               rolls to the rim (pnr) or pops to the arc (pop). Read: hedge / switch => hit the roller/popper.
//   dho       : a wing runs at the ball, handler hands off and cuts to the rim.
//   giveGo    : pass to a wing, cut hard to the rim; the wing hits the cutter if his man trails.
//   swing     : ball denied/overloaded => reverse it to the weak side.
import {guardGap,passingWindow} from './team-play.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const BIGS=[3,4];
function defenderOf(g,j){const m=g.match.marks||{};for(const k in m)if(m[k]===j)return g.players[+k];return null;}
function arcSpot(rim,x,dir){const r=7.0,a=clamp(x/r,-.95,.95);return {x:r*a,z:rim.z-dir*r*Math.sqrt(1-a*a)};}
export function offenseTick(g,rim,team=1){
 const m=g.match,h=g.players[g.handler],dir=rim.z>7?1:-1,base=team*5;
 const out={handlerAim:null,spots:{},pass:null};
 if(g.charge||g.pass||g.flight)return out;
 let a=m.action;
 if(a&&(g.time>a.until||a.team!==team))a=m.action=null;
 if(!a){
  // pick only after the ball is settled into the half court, every few seconds
  if(g.clock>22.6||g.time<(m.nextAction??0)||dist(h,rim)>9.6)return out;
  const hDef=defenderOf(g,g.handler),pressure=hDef?dist(hDef,h):9;
  const mates=[0,1,2,3,4].map(k=>base+k).filter(i=>i!==g.handler);
  const big=mates.filter(i=>BIGS.includes(i%5)).sort((i,j)=>dist(g.players[i],h)-dist(g.players[j],h))[0];
  const wing=mates.filter(i=>!BIGS.includes(i%5)).sort((i,j)=>dist(g.players[i],h)-dist(g.players[j],h))[0];
  const roll=(g.rng?.()??Math.random());
  let kind;
  if(pressure<1.25&&big!=null&&roll<.62)kind=(big%5===3&&roll<.3)?'pop':'pnr';      // tight on-ball D: get a screen
  else if(wing!=null&&passingWindow(g.players,team,g.handler,wing)>.9&&roll<.35)kind='giveGo';
  else if(wing!=null&&dist(g.players[wing],h)<4.6&&roll<.6)kind='dho';
  else if(big!=null&&roll<.8)kind=(big%5===3&&roll<.7)?'pop':'pnr';
  else kind='swing';
  a=m.action={kind,team,stage:'set',t:0,start:g.time,until:g.time+5.2,big,wing,from:g.handler};
  g.events.push('play '+kind);
  m.nextAction=g.time+6.5;
 }
 a.t=g.time-a.start;
 const side=Math.sign(h.x)||1,mid=-side; // screens come from the middle side
 if(a.kind==='pnr'||a.kind==='pop'){
  const s=g.players[a.big],hDef=defenderOf(g,g.handler)??h;
  if(a.stage==='set'){
   // screen spot: on the defender's hip, middle/rim side
   const spot={x:hDef.x+mid*.55,z:hDef.z+dir*.35};
   out.spots[a.big]=spot;out.handlerAim={x:h.x,z:h.z};
   if(dist(s,spot)<.45&&s.vx*s.vx+s.vz*s.vz<1.2){a.stage='use';a.set=g.time;g.events.push('screen set '+team);}
   else if(a.t>2.6){m.action=null;}
  }else if(a.stage==='use'){
   // handler comes off the screen shoulder to shoulder, toward the middle and the rim
   out.handlerAim={x:s.x+mid*1.1,z:s.z+dir*1.6};
   out.spots[a.big]={x:s.x,z:s.z};
   if(g.time-a.set>.65){a.stage='roll';a.roll=g.time;}
  }else{
   const target=a.kind==='pnr'?{x:mid*.6,z:rim.z-dir*1.4}:arcSpot(rim,side*4.6,dir);
   out.spots[a.big]=target;
   out.handlerAim={x:clamp(h.x+mid*.8,-5.5,5.5),z:h.z+dir*1.2};
   // read: two on the ball (hedge/switch/blitz) or screener's man sagging off => feed the screener
   const sDef=defenderOf(g,a.big),twoOnBall=[0,1,2,3,4].filter(k=>dist(g.players[(1-team)*5+k],h)<1.8).length>=2;
   const open=guardGap(g.players,team,s)>1.35&&passingWindow(g.players,team,g.handler,a.big)>.6;
   if(g.time-a.roll>.35&&open&&(twoOnBall||(sDef&&dist(sDef,s)>2.0))){out.pass=a.big;a.until=g.time+.1;g.events.push(a.kind==='pnr'?'roll pass':'pop pass');}
  }
 }else if(a.kind==='dho'){
  const w=g.players[a.wing];
  if(a.stage==='set'){
   out.spots[a.wing]={x:h.x+side*.35,z:h.z-dir*.25};out.handlerAim={x:h.x,z:h.z};
   if(dist(w,h)<1.25){out.pass=a.wing;a.stage='cut';a.cutT=g.time;g.events.push('hand-off');}
   else if(a.t>2.8)m.action=null;
  }else{out.spots[a.from]={x:-side*.7,z:rim.z-dir*1.2};}
 }else if(a.kind==='giveGo'){
  if(a.stage==='set'){
   if(passingWindow(g.players,team,g.handler,a.wing)>.7){out.pass=a.wing;a.stage='cut';a.cutT=g.time;g.events.push('give and go');}
   else m.action=null;
  }else{
   const cutter=g.players[a.from],cDef=defenderOf(g,a.from);
   out.spots[a.from]={x:clamp(cutter.x*.5,-1.2,1.2),z:rim.z-dir*1.1};
   const trail=cDef?dist(cDef,rim)>dist(cutter,rim)+.6:true;
   if(g.handler===a.wing&&g.time-a.cutT>.55&&trail&&passingWindow(g.players,team,g.handler,a.from)>.55){out.pass=a.from;a.until=g.time+.1;g.events.push('go pass');}
  }
 }else if(a.kind==='swing'){
  const weak=[0,1,2,3,4].map(k=>base+k).filter(i=>i!==g.handler&&Math.sign(g.players[i].x)!==side)
   .sort((i,j)=>passingWindow(g.players,team,g.handler,j)-passingWindow(g.players,team,g.handler,i))[0];
  if(weak!=null&&passingWindow(g.players,team,g.handler,weak)>.8){out.pass=weak;g.events.push('swing');}
  a.until=g.time;
 }
 return out;
}
