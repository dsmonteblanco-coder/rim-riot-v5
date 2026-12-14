import {COURT_MIRROR} from './ball-physics.mjs';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const mix=(a,b,t)=>a+(b-a)*t;
const curve=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
// A true broadcast rail: changing zoom and position does not rotate the
// horizontal stick axes. d is in meters along the court's near/far axis.
const rail={x:1,y:.435,z:.226}, norm=Math.hypot(rail.x,rail.y,rail.z);
const h=Math.hypot(rail.x,rail.z),forward={x:-rail.x/norm,y:-rail.y/norm,z:-rail.z/norm};
const right={x:-rail.z/h,y:0,z:rail.x/h},up={
 x:right.y*forward.z-right.z*forward.y,y:right.z*forward.x-right.x*forward.z,z:right.x*forward.y-right.y*forward.x
};
const dot=(v,a)=>v.x*a.x+v.y*a.y+v.z*a.z;
export const broadcastFov=aspect=>mix(75,49,curve((aspect-.80)/.32));

function tipFraming(g,aspect){
 const fov=broadcastFov(aspect),tan=Math.tan(fov*Math.PI/360);
 const look={x:-.1,y:1.31,z:COURT_MIRROR*.5};
 // Frame the jump circle and all ten athletes before choosing a side.
 // Fixed headroom for the toss prevents a midair zoom or camera sweep.
 let dist=aspect<.92?6.60:6.88;
 const anchors=[{x:0,y:3.73,z:look.z}];
 for(const p of g.players){
  anchors.push({x:p.x,y:0,z:p.z},{x:p.x,y:2.39,z:p.z});
 }
 for(const p of anchors){
  const q={x:p.x-look.x,y:p.y-look.y,z:p.z-look.z};
  dist=Math.max(dist,(Math.max(Math.abs(dot(q,right))/(tan*aspect*.86),Math.abs(dot(q,up))/(tan*.84))-dot(q,forward))/norm+.28);
 }
 return {look,dist,widen:.38,fov,sideRim:null};
}
export function cameraDisc(g,ball,aspect){
 if(g.mode==='tip')return tipFraming(g,aspect);
 const ft=g.match.freeThrows,inbound=g.match.inbound,p=g.players[g.handler];let dir=g.team===1?1:-1;
 // Free throws: both teams shoot at the end the offense is attacking, so pick
 // that rim from the ball, not from g.team (team 0 shoots at the far rim too).
 const ftRim=ft?(p.z>COURT_MIRROR/2?COURT_MIRROR+5.25:-5.25):null;
 const sideRim=ft?ftRim:inbound?(inbound.spot.z>COURT_MIRROR/2?COURT_MIRROR+5.25:-5.25):
  g.flight?(g.flight.far?COURT_MIRROR+5.25:-5.25):g.team===1?COURT_MIRROR+5.25:-5.25;
 // A held ball changes sides and height twice during a pump fake. Frame
 // the player, not the wrist. A pass, loose ball or shot immediately gets
 // the original ball-follow treatment.
 if(ft)dir=ftRim>COURT_MIRROR/2?1:-1;
 const held=g.players.length===10&&!ft&&!inbound&&!g.flight&&!g.pass&&!g.loose&&
  (g.mode==='live'||g.mode==='match defense');
 const pass=g.pass?.kind==='team'?g.pass:null,recipient=pass?g.players[pass.to]:null;
 const progress=pass?.release?clamp((pass.t-pass.prep)/pass.dur,0,1):0;
 const lead=curve(progress/.25);
 const passPoint=recipient&&pass.landing?{x:mix(recipient.x,pass.landing.x,lead),
  z:mix(recipient.z,pass.landing.z,lead)}:recipient;
 const passRead=passPoint?mix(.22,.36,curve(progress/.35))*curve(pass.t/Math.max(.055,pass.prep)):0;
 const focus=held?p:passPoint?{x:mix(ball.x,passPoint.x,passRead),z:mix(ball.z,passPoint.z,passRead)}:ball;
 const gap=Math.hypot(focus.x,focus.z-sideRim);
 const rimWeight=inbound?.21:g.flight?.38:curve((8.7-gap)/7.2)*.40;
 const mid=clamp((gap-5.1)/6,0,1),pace=inbound||g.flight?0:Math.max(0,dir*p.vz);
 const widen=inbound?.21:g.flight?.18:curve(Math.max(mid,mid*(.65+pace*.21)));
 const look={
  x:ft?0:clamp(focus.x*.36,-1.94,1.94),
  y:ft?1.38:held?1.22:1.22+.18*clamp((ball.y-1.15)/2.2,0,1),
  z:ft?sideRim-dir*2.75:clamp(mix(focus.z,sideRim,rimWeight)+dir*widen*Math.min(2.25,.40*pace+.55),-5.1,COURT_MIRROR+5.1)
 };
 // Frame the shooter's release, then hand the lens off to the rim and
 // rebound. Don't keep zooming out for the old handler on a long shot.
 const shooterWeight=g.flight&&g.flight.dur>0?1-curve((g.flight.t/g.flight.dur-.16)/.59):
  g.loose&&!g.loose.passLoose?0:1;
 const anchors=[{x:ball.x,y:ball.y,z:ball.z},
  {x:p.x,y:.08,z:p.z,weight:shooterWeight},{x:p.x,y:2.25,z:p.z,weight:shooterWeight}];
 if(recipient){
  const phase=curve(pass.t/Math.max(.11,pass.prep));
  anchors.push({x:recipient.x,y:.10,z:recipient.z,weight:phase*.92},
   {x:recipient.x,y:2.23,z:recipient.z,weight:phase*.92});
 }
 // Don't frame an isolated old handler on the opposite baseline after a score.
 if(inbound&&Math.abs(p.z-ball.z)>7.4)anchors.splice(1,2);
 if(ft||inbound||g.flight||gap<8.7){
  anchors.push({x:-.56,y:3.72,z:sideRim},{x:.56,y:3.72,z:sideRim});
 }
 if(ft){
  anchors.push({x:2.96,y:1.56,z:sideRim-dir*1.25},{x:-2.96,y:1.56,z:sideRim-dir*3.51});
 }else if(widen>.22){
  const along=clamp(look.z+dir*mix(2.2,4.65,widen),-5.5,COURT_MIRROR+5.5);
  anchors.push({x:-4.6,y:.08,z:along},{x:4.6,y:1.88,z:along},
   {x:1.45,y:1.64,z:look.z-dir*3.10});
 }else{
  const weakSide=held?mix(4.35,-4.35,curve((p.x+.8)/2.8)):ball.x>.6?-4.35:4.35;
  anchors.push({x:weakSide,y:1.25,z:clamp(look.z+dir*2.6,-5.06,COURT_MIRROR+5.06)});
 }
 if(!ft&&!inbound&&aspect>1.18&&g.players.length===10){
  const starts=g.team*5;
  const wide=g.players.slice(starts,starts+5).filter(a=>a!==p&&Math.abs(a.x)>3.28&&
   Math.abs(a.z-look.z)<6.35&&Math.abs(a.z-focus.z)<7.2);
  for(const a of wide)anchors.push({x:a.x,y:1.11,z:a.z,edge:.93,weight:shooterWeight});
 }
 if(held){
  // Leave space for overhead hands BEFORE a defender bites. Fade each
  // player out by range rather than switching the camera between marks.
  const start=g.team===0?5:0;
  for(let i=start;i<start+5;i++){
   const d=g.players[i],weight=curve((3.25-Math.hypot(d.x-p.x,d.z-p.z))/1.25);
   if(weight>0)anchors.push({x:d.x,y:0,z:d.z,weight},{x:d.x,y:2.90,z:d.z,weight});
  }
 }
 if(!ft&&!inbound&&g.mode==='match defense'){
  const rimZ=sideRim, inward=rimZ>COURT_MIRROR/2?-1:1;
  if((look.z-rimZ)*inward<2.6)look.z=rimZ+inward*2.6;
 }
 const fov=broadcastFov(aspect),tan=Math.tan(fov*Math.PI/360);
 let dist=ft?7.95:mix(aspect<.92?7.72:8.06,aspect<.92?9.05:10.60,widen);
 const base=dist;
 for(const point of anchors){
  const q={x:point.x-look.x,y:point.y-look.y,z:point.z-look.z};
  const need=(Math.max(Math.abs(dot(q,right))/(tan*aspect*(point.edge??.84)),Math.abs(dot(q,up))/(tan*.80))-dot(q,forward))/norm+.23;
  dist=Math.max(dist,point.weight==null?need:mix(base,need,point.weight));
 }
 const result={look,dist,widen,fov,sideRim};
 // Let the lens leave the passer and settle on the receiver continuously.
 // Physical release and ownership changes are not camera cuts.
 if(recipient){
  const enter=curve(pass.t/Math.max(.055,pass.prep)),exit=curve((progress-.58)/.42);
  const blend=enter<1?1-enter:exit;
  if(blend>0){
   const settled=cameraDisc({...g,pass:null,handler:enter<1?g.handler:pass.to,
    mode:g.team===0?'live':'match defense'},ball,aspect);
   for(const axis of ['x','y','z'])result.look[axis]=mix(look[axis],settled.look[axis],blend);
   result.dist=mix(dist,settled.dist,blend);
   result.widen=mix(widen,settled.widen,blend);
  }
 }
 return result;
}
export function followBroadcast(current,goal,dt){
 if(!current)return {look:{...goal.look},dist:goal.dist};
 const pan=1-Math.exp(-5.15*dt),lift=1-Math.exp(-4.2*dt);
 const z=clamp((goal.look.z-current.look.z)*pan,-10.0*dt,10.0*dt);
 // Open space faster than you tighten it, so a change of possession
 // doesn't clip the next receiver before the new camera catches up.
 const glide=1-Math.exp(-(goal.dist>current.dist?7.3:2.52)*dt);
 return {look:{x:mix(current.look.x,goal.look.x,pan),y:mix(current.look.y,goal.look.y,lift),z:current.look.z+z},
  dist:mix(current.dist,goal.dist,glide)};
}
export function cameraEye(frame){
 return {x:frame.look.x+rail.x*frame.dist,y:frame.look.y+rail.y*frame.dist,z:frame.look.z+rail.z*frame.dist};
}
