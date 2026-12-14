const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const teamOf=i=>i<5?0:1;

// Assign two crashers from either team instead of re-aiming every player
// at the bounce. Re-read on a long carom, not on every physics tick.
export function reboundRoles(prior,players,point,now,user,shootingTeam){
 const source=prior?.pursuit??prior?.point??point;
 const ahead=gap(source,point);
 // Blend only the AI's chase aim, not the actual ball or its catch envelope.
 // This preserves pursuit momentum when the bounce prediction abruptly swings.
 const span=8.8*clip(now-(prior?.at??now),0,.5);
 const mix=ahead>.000001&&prior?Math.min(1,span/ahead):1;
 const pursuit={x:source.x+(point.x-source.x)*mix,z:source.z+(point.z-source.z)*mix};
 if(prior&&now<prior.until&&gap(prior.point,point)<1.25){
  prior.pursuit=pursuit;prior.at=now;
  return prior;
 }
 const outletSide=prior?.outletSide?.slice()??[];
 const secondSide=[];
 const groups=[0,1].map(team=>{
  const candidates=players.map((p,i)=>({p,i})).filter(({p,i})=>teamOf(i)===team&&!p.finishFlow);
  candidates.sort((a,b)=>mark(a)-mark(b));
  function mark({p,i}){
   return gap(p,point)-((i%5===1||i%5===3)?.29:0)-(prior?.groups[team].includes(i)?.23:0);
  }
  // A player remains free to take over manually; being user-controlled
  // is not an automatic ticket into the paint.
  const crash=candidates.slice(0,2).map(({i})=>i);
  if(crash[1]!==undefined){
   secondSide[team]=crash[1]===prior?.groups[team][1]?prior.secondSide[team]:
    Math.sign(players[crash[1]].x-point.x)||(team===0?1:-1);
  }
  const waiting=players.map((p,i)=>({p,i})).filter(({i})=>teamOf(i)===team&&!crash.includes(i));
  waiting.sort((a,b)=>a.p.x-b.p.x||a.i-b.i);
  // Keep an outlet available on both sidelines, even if the whole team
  // started the rebound on one side. Lock the lane for this loose ball.
  for(let j=0;j<waiting.length;j++){
   const {i,p}=waiting[j];
   outletSide[i]??=j===0?-1:j===waiting.length-1?1:Math.sign(p.x)||(i%2?1:-1);
  }
  return crash;
 });
 return {groups,outletSide,secondSide,point:{...point},pursuit,at:now,until:now+.33,shootingTeam,user};
}
export function reboundDestination(roles,p,i,point,rim){
 const team=teamOf(i),slots=roles.groups[team],rank=slots.indexOf(i),dir=rim.z<0?1:-1;
 const aim=roles.pursuit??point;
 if(rank===0)return {...aim,crash:true};
 if(rank===1)return {x:clip(aim.x+roles.secondSide[team]*.64,-6.59,6.59),
  z:clip(aim.z+dir*.61,-5.78,19.76),crash:true};
 const id=i%5,side=roles.outletSide[i];
 const outlet=team!==roles.shootingTeam;
 return {x:side*(id===4?5.09:3.75+(id%3)*.63),
  z:clip(rim.z+dir*((outlet?5.2:6.55)+id*.67),-5.60,19.56),crash:false};
}
