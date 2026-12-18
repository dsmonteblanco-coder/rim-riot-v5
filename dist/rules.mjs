import {linkedGatherHeight} from './linked-gather.mjs';
// Round 8: player jumps keep their apex but run on real gravity (13.6*JUMP_TIME^2 = 9.81 m/s2): jumper ~.46 s, dunk ~.87 s hang.
const JUMP_TIME=Math.sqrt(9.81/13.6);
import {reboundRoles,reboundDestination} from './rebound-spacing.mjs';
import {PIVOT_SETTLE,pivotPlan,pivotStep} from './pivot-foot.mjs';
import {FAKE_RELOAD,TAP_SHOOT_SECONDS,pumpShape} from './pump-fake.mjs';
import {catchDuration,receiveBall,controlBall,passArc,passVelocity,inCatchReach} from './ball-control.mjs';
import {assignFreeThrowLane,foulLine} from './free-throw-lane.mjs';
import {noteFieldGoal,noteFieldMiss} from './on-fire.mjs';
import {deliberatelyMoving} from './thumb-stick.mjs';
import {classifyContactFoul} from './foul-contact.mjs';
import {newFoulLedger,bookFoul,newFoulPeriod,awardedThrows,throwLook,THROW_TARGET,THROW_WINDOW} from './foul-rules.mjs';
import {newGameClock,advanceGameClock,restartPeriod,stepPeriod,periodLabel} from './game-clock.mjs';
import {REBOUND_EDGE,solvePlayerContacts,settleContact,contactMotion,readMatchup,steerAlongContact,recoverFromCut} from './player-contact.mjs';
import {lineup,paintHelp,commitHelp,spacedDriveLane,guardGap,bestOutlet,spacedSpot,passingWindow,passAimActive,aimedReceiver} from './team-play.mjs';
import {athleticSteer,closeoutSpeed} from './athletic-motion.mjs';
import {offenseTick} from './offense-ai.mjs';
import {MOVES,startMove,moveSteer,moveTick,cpuMovePick} from './dribble-moves.mjs';
import {moveProfile,defSpot,boxOutSpot,offBallMove,getBack,spaceDefense,guardLook} from './defense-ai.mjs';
import {restartSpot,selectInbound,handoffPoint,inboundPosition,laneTarget,markTarget} from './transition-play.mjs';
import {planFinish,finishSample} from './finish-flow.mjs';
import {createMovingPullup,sampleMovingPullup} from './moving-pullup.mjs';
import {bodyContact,defaultBounce,dribbleCycle,liveDribbleCycle,pickUp,sampleBounce,steerGuard,updateBounce} from './feel-physics.mjs';
import {startBrake,brakeTick} from './drive-benchmark.mjs';
import {launchBall,launchDunk,stepBall,stepFullCourtBall,COURT_MIRROR,shotAngle,blockDeflection} from './ball-physics.mjs';
export const RIM={x:0,y:3.05,z:-5.25};
export const FAR_RIM={...RIM,z:COURT_MIRROR-RIM.z};
const upper=p=>p.full?COURT_MIRROR+6.10:6.77;
export const STEP=1/120;
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const mix=(a,b,u)=>a+(b-a)*u;
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const lerpSpot=(a,b,t)=>({x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)});
const len=(p)=>Math.hypot(p.vx,p.vz);
const E=u=>u*u*(3-2*u);
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const squad=[
 [-.62,1.27],[2.43,-1.64],[6.73,-5.23],[-6.10,-5.02],[-4.42,.69],
 [-.47,.23],[2.18,-2.42],[5.99,-4.66],[-5.34,-4.62],[-3.95,-.33],
];
export const ROSTER=['Mercer #03','Knox #34','Lane #22','Hart #09','Fenn #12','Forge #24','Stone #55','Dunn #16','Cole #11','Hale #04'];
const makePlayer=([x,z],i)=>({x,z,vx:0,vz:0,face:i<5?Math.PI:0,phase:0,hand:1,jump:0,vy:0,follow:0,guard:0,steal:0,cross:0,jersey:i,action:null});
export const actualTeam=i=>i<5?0:1;
export function newGame(coverage='drop',forceMiss=false,rng=Math.random){
 const g={coverage,forceMiss,rng,time:0,clock:24,mode:'live',players:squad.map(makePlayer),handler:0,user:0,team:0,charge:null,pass:null,flight:null,loose:null,score:[0,0],screen:null,events:[],feedback:null,serial:0,last:''};
 say(g,'ATTACK THE GAP','Drive inside to finish or pull up for a jumper.');
 return g;
}
export function startMatch(g,config=null){
 g.match={age:0,changes:0,far:false,inbound:null};
 for(const [i,p] of g.players.entries()){p.full=true;p.prof=moveProfile(i);p.ctl=i===g.user;}
 if(config){
  g.period=newGameClock(config.seconds??180);g.fouls=newFoulLedger();
  setupTip(g);
 }else say(g,'5 ON 5 SCRIMMAGE','Two baskets. The next possession stays on the court.');
 return g;
}
const centerStripe=COURT_MIRROR*.5;
const tipMark=[
 [1.75,3.05],[0,-.51],[4.3,-.20],[-4.0,-.96],[-1.7,3.07],
 [-1.85,-3.0],[0,.51],[-4.3,.82],[3.95,.77],[1.69,-2.87],
];
function resetAthletes(g,spots){
 g.players.forEach((p,i)=>{
  const [x,z]=spots[i];
  Object.assign(p,{x,z:z+centerStripe,vx:0,vz:0,face:i<5?0:Math.PI,jump:0,vy:0,phase:0,
    apron:false,reboundEdge:false,scoopPrep:0,braced:false,contact:null,cutRecovery:0,cutCooldown:0,cutAxis:null,cutStep:null,matchRead:null,slotOffset:null,gait:null,motionLoad:0,action:null,guard:0,follow:0,
    cross:0,steal:0,passPose:null,bounce:null,finishFlow:null,moveShot:null,brake:null,controlCatch:null,pivotFake:null});
 });
}
function setupTip(g){
 resetAthletes(g,tipMark);
 // Tip-off alignment is toward the toss, not a team's inbound heading.
 // Keep receiver body angles continuous while the ball is still loose.
 for(const p of g.players)p.face=Math.atan2(-p.x,centerStripe-p.z);
 g.mode='tip';g.team=0;g.handler=0;g.user=0;g.clock=24;g.pass=null;g.flight=null;g.loose=null;g.charge=null;
 g.match.inbound=null;g.match.tip={age:0,winner:g.rng()<.50?0:1,jump:false};
 say(g,g.period.n===1?'OPENING TIP':periodLabel(g.period.n)+' TIP','Both centers go up.');
}
// Round 18: a real jump ball. Set (~0.85 s): both centers square up in a crouch at the circle, the referee holds
// the ball at chest height; toss straight up to ~3.6 m; both centers load and jump so their reach meets the ball
// just after the apex; the winner tips it to a teammate on the wing; everyone else waits around the circle, then reacts.
export const TIP={set:.85,y0:1.32,x0:-.3,apex:2.94,jumpLead:.34,tipAfter:.16,out:.5}; // round 19: toss apex at the jumpers' reach (hand meets it at the peak)
const TIP_V0=Math.sqrt(2*9.81*(TIP.apex-TIP.y0)),TIP_AT=TIP_V0/9.81+TIP.tipAfter; // toss speed, time of the tip after the toss
export function tipPhase(t){const u=t.age-TIP.set;return u<0?'set':u<TIP_AT?'toss':u<TIP_AT+TIP.out?'tipped':'done';}
function tipBall(t){
 const u=t.age-TIP.set;
 if(u<0)return {x:TIP.x0,y:TIP.y0-.06*Math.sin(Math.PI*clamp(t.age/TIP.set,0,1)),z:centerStripe};
 if(u<TIP_AT)return {x:TIP.x0*(1-E(clamp(u/.3,0,1))),y:TIP.y0+TIP_V0*u-4.905*u*u,z:centerStripe};
 const yc=TIP.y0+TIP_V0*TIP_AT-4.905*TIP_AT*TIP_AT,v=clamp((u-TIP_AT)/TIP.out,0,1),d=t.winner===0?1:-1;
 return {x:1.75*E(v)*d,y:mix(yc,1.19,E(v))+.35*Math.sin(Math.PI*v),z:centerStripe+d*3.05*E(v)};
}
function tipTick(g,dt){
 const t=g.match.tip;t.age+=dt;const u=t.age-TIP.set,C=[1,6];
 for(const i of C){const p=g.players[i];p.tipCrouch=!t.jump&&u<TIP_AT-TIP.jumpLead?1:0;}
 if(u>=TIP_AT){
  const b=tipBall(t);
  for(const [i,p] of g.players.entries()){
   if(C.includes(i)||Math.hypot(b.x-p.x,b.z-p.z)<.44)continue;
   p.face=angle(p.face,Math.atan2(b.x-p.x,b.z-p.z),1-Math.exp(-8.1*dt));
  }
 }
 if(u>=TIP_AT-TIP.jumpLead&&!t.jump){
  t.jump=true;
  for(const i of C){const p=g.players[i];p.jump=.001;p.vy=3.5;p.guard=.61;p.tipReach=1;}
  g.events.push('tip jump');
 }
 if(u<TIP_AT+TIP.out)return;
 for(const i of C){const p=g.players[i];p.tipCrouch=0;p.tipReach=0;}
 if(g.period.opening===null)g.period.opening=t.winner;
 const b=tipBall(t),team=t.winner;
 g.match.tip=null;possession(g,team,team*5,24,b);
 g.events.push('tip won '+team);
 say(g,team?'FORGE WINS THE TIP':'VOLT WINS THE TIP','Game clock is live.');
}
function periodEnds(g){
 const c=g.period,stage=restartPeriod(c,g.score);
 for(const p of g.players){p.vx=p.vz=0;p.guard=0;p.action=null;p.moveShot=null;p.finishFlow=null;p.jump=0;p.vy=0;}
 g.match.inbound=null;g.match.tip=null;g.charge=null;g.flight=null;g.loose=null;g.pass=null;g.screen=null;g.finishIntent=null;
 g.events.push('period ended '+c.n);
 const score=g.score.join('–');
 if(stage==='final'){
  g.mode='over';g.last='FINAL · '+score;
  say(g,g.last,g.score[0]>g.score[1]?'Volt wins.':'Forge wins.','good');
 }else{
  g.mode='period break';g.last=stage==='halftime'?'HALFTIME':stage==='overtime'?'OVERTIME':('END OF '+periodLabel(c.n));
  say(g,g.last,'Volt '+g.score[0]+' · Forge '+g.score[1]);
 }
}
export function resumePeriod(g){
 if(!g.period||g.mode!=='period break')return false;
 const n=stepPeriod(g.period);
 if(g.fouls)newFoulPeriod(g.fouls);
 if(n>4){setupTip(g);return true;}
 const first=g.period.opening??0,team=n===4?first:1-first,far=team===0;
 // Quarter breaks reset positions, not the score. Start at the new
 // possessing team's backcourt endline rather than granting a free basket.
 const origin={x:1.62,y:.13,z:far?COURT_MIRROR+6.73:-6.73};
 const dir=far?-1:1;
 resetAthletes(g,tipMark.map(([x,z],i)=>[x,origin.z-centerStripe+dir*(1.15+Math.abs(z)*1.72+(actualTeam(i)===team?0:1.18))]));
 g.user=0;
 matchInbound(g,team,origin,far,'Start of period');
 return true;
}
function possession(g,team,handler,clock=24,blendFrom=null,outletLanes=null,velocity=null,kind='pass'){
 if(g.team!==team)g.match.changes++;
 g.team=team;g.handler=handler;g.mode=team===0?'live':'match defense';
 if(team===0)g.user=handler;
 g.clock=clock;g.match.pendingFoul=null;g.match.deadRebound=false;g.match.deadReboundSpots=null;g.match.age=0;g.match.marks=null;g.match.attackLane=null;g.match.cut=null;g.match.cutReady=0;g.match.kicks=0;g.match.catchAge=null;g.match.help=null;g.match.lanes=outletLanes;g.match.far=team===1;g.match.inbound=null;
 g.loose=null;g.flight=null;g.pass=null;g.charge=null;g.finishIntent=null;g.crossIntent=null;g.screen=null;
 for(const p of g.players){p.apron=false;p.matchRead=null;p.controlCatch=null;p.pivotFake=null;}
 const p=g.players[handler];p.bounce=null;
 p.controlCatch=blendFrom?receiveBall(p,blendFrom,velocity,kind):null;
}
function matchInbound(g,team,origin,far,reason){
 const spot=restartSpot(origin,far,reason);
 const {from:passer,to,target}=selectInbound(g.players,team,spot,g.user);
 if(g.team!==team)g.match.changes++;
 for(const p of g.players)p.pivotFake=null;
 g.match.far=far;g.team=team;g.handler=to;
 g.mode='inbound';g.match.deadRebound=false;g.match.deadReboundSpots=null;g.clock=24;g.screen=null;g.charge=null;g.flight=null;g.loose=null;g.pass=null;g.finishIntent=null;g.crossIntent=null;
 const lanes=Array.from({length:5},(_,i)=>team*5+(to%5+i)%5).filter(i=>i!==to&&i!==passer);
 lanes.push(passer); // The inbounder becomes the trailer, not an instant rim runner.
 g.match.inbound={to,team,passer,spot,target,origin,lanes,age:0,hold:null,air:0,release:null,duration:0,reason};
 g.events.push('inbound '+team);
 say(g,team?'FORGE BALL':'VOLT BALL',reason+(team?' · Match up.':' · Find the outlet.'));
}
function shotClockViolation(g,b=ballAt(g)){
 g.events.push('shot clock violation');
 matchInbound(g,1-g.team,b,b.z>COURT_MIRROR/2,'Shot clock');
}
function inboundTick(g,dt,input){
 const a=g.match.inbound;a.age+=dt;
 const pass=g.players[a.passer],recv=g.players[a.to],goal=a.team===0?RIM.z:FAR_RIM.z;
 for(let i=0;i<10;i++){
  const p=g.players[i];if(p.finishFlow||p.moveShot)continue;
  if(i===a.passer){p.apron=true;seek(p,a.spot,dt,5.8,dist(p,a.spot)<.65?recv:null,2.7);continue;}
  if(i===a.to){seek(p,a.target,dt,5.65,dist(p,a.target)<1.05?pass:null,2.15);continue;}
  if(i===g.user&&Math.hypot(input.x,input.z)>.13){steer(p,input.x,input.z,dt,input.boost?5.8:4.19,recv);continue;}
  if(actualTeam(i)===a.team)seek(p,laneTarget(i,a.to,a.team,a.target,a.lanes),dt,4.55,null,1.75);
  else {
   const markIdx=(i%5)+a.team*5, mark=markIdx===a.passer?recv:g.players[markIdx];
   if(actualTeam(g.user)!==a.team&&i===g.user)steer(p,0,0,dt,4.19,mark);
   else {const own=goal,gb=getBack(p,markTarget(mark,a.team,false,goal),a.spot,own,false);
    if(gb.sprint)sprintTo(p,gb.dest,dt);else seek(p,gb.dest,dt,4.75,mark,1.5);}
  }
 }
 separation(g,dt);
 if(a.release){
  a.air+=dt;
  if(a.air>=a.duration){
   const b=ballAt(g),v=passVelocity(a.release,a.landing,.22,1,a.duration);
   if(inCatchReach(recv,b,{span:.73})){
    possession(g,a.team,a.to,a.restart??24,b,a.lanes,v);g.events.push('inbound caught');
   }else loosePass(g,b,v,a.passer);
  }
 }else if(dist(pass,a.spot)<.14&&a.age>.49){
  a.hold=(a.hold??0)+dt;
  if(a.hold>.28&&dist(recv,a.target)<.48){
   a.release=handoffPoint(pass,recv);
   a.duration=clamp(dist(pass,recv)/11,.29,.59);
   a.landing=handoffPoint(a.target,pass,1.14);
   g.events.push('inbound pass');
  }
 }
}
// The foul is recorded when it happens, but a shooting foul waits for
// the live attempt to resolve. This preserves the basket on an and-one.
export function assessFoul(g,defender,shooter,kind,value=2){
 if(!g.fouls||!g.match||g.match.pendingFoul||g.match.freeThrows||g.period?.horn||
  actualTeam(defender)===actualTeam(shooter)||!['shooting','reach'].includes(kind))return false;
 const foul=bookFoul(g.fouls,defender,shooter,kind,g.period);
 foul.team=actualTeam(shooter);foul.value=value;
 foul.at=ballAt(g);g.events.push('foul '+kind);
 say(g,kind==='shooting'?'SHOOTING FOUL':'REACH-IN FOUL',ROSTER[defender]+' called for contact.','warn');
 if(kind==='shooting')g.match.pendingFoul=foul;
 else settleFoul(g,foul,false);
 return true;
}
function checkMatchFoul(g,i,only=null){
 if(!g.fouls||g.match.pendingFoul||g.match.freeThrows||g.period?.horn)return false;
 const shooter=g.players[i],side=actualTeam(i);
 const rim=side?FAR_RIM:RIM;
 for(let j=side?0:5;j<(side?5:10);j++){
  if(only!==null&&j!==only)continue;
  const d=g.players[j];
  const kind=classifyContactFoul({defender:d,shooter,shot:shooter.action,
   contact:Math.min(shooter.contact?.load??0,d.contact?.load??0),rangeToRim:dist(shooter,rim)});
  if(kind){
   const value=g.charge?.look.value??g.flight?.look.value??readShot(g,i).value;
   return assessFoul(g,j,i,kind,value)&&kind==='reach';
  }
 }
 return false;
}
function settleFoul(g,foul,made){
 const tries=awardedThrows(foul,made,foul.value);
 g.match.pendingFoul=null;
 if(tries){stageFreeThrows(g,foul.shooter,tries,made);return;}
 g.clock=Math.max(14,g.clock);const restart=g.clock;
 matchInbound(g,foul.team,foul.at,foul.at.z>COURT_MIRROR/2,'Defensive foul');
 g.match.inbound.restart=restart;
}
function stageFreeThrows(g,shooter,total,andOne){
 const team=actualTeam(shooter),rim=team?FAR_RIM:RIM,dir=team?1:-1;
 const ball=ballAt(g);
 g.mode='free throw setup';g.team=team;g.handler=shooter;
 if(team===0)g.user=shooter;
 g.pass=null;g.charge=null;g.flight=null;g.loose=null;g.finishIntent=null;g.crossIntent=null;g.screen=null;g.match.inbound=null;
 g.match.freeThrows={shooter,total,left:total,team,rim,dir,age:0,origin:ball,flight:null,wait:0};
 g.match.freeThrows.slots=assignFreeThrowLane(g.players,g.match.freeThrows);
 for(const p of g.players){
  p.action=null;p.moveShot=null;p.finishFlow=null;p.brake=null;p.guard=0;p.steal=0;p.bounce=null;p.cross=0;p.pivotFake=null;
 }
 say(g,andOne?'AND ONE':total+' FREE THROWS',ROSTER[shooter]+' to the line.','good');
}
function freeThrowBall(g,f){
 if(f.flight)return {...f.flight.body};
 const p=g.players[f.shooter];
 if(g.charge&&!f.flight){
  const a=g.charge,u=E(clamp(a.t/.44,0,1)),b=localBall(p,.14*(1-u),.36,u*.94+1.21);
  return b;
 }
 const line=foulLine(f),t=E(clamp(f.age/.59,0,1)),hand=handoffPoint(p,f.rim,1.21);
 if(g.mode!=='free throw setup')return hand;
 const px=mix(line.x,hand.x,t),pz=mix(line.z,hand.z,t);
 return {x:mix(f.origin.x,px,t),y:mix(f.origin.y,hand.y,t),z:mix(f.origin.z,pz,t)};
}
function freeThrowDown(g){
 const f=g.match?.freeThrows;
 if(g.mode!=='free throw'||f.team!==0||g.charge)return;
 const p=g.players[f.shooter];g.charge={i:f.shooter,t:0,look:throwLook(),freeThrow:true};
 p.action={kind:'jumper',age:0,released:false,releaseTime:THROW_TARGET};
}
function freeThrowRelease(g,automatic=false){
 const f=g.match?.freeThrows,c=g.charge;if(!f||g.mode!=='free throw'||!c)return;
 const p=g.players[f.shooter],start=freeThrowBall(g,f);
 const error=Math.abs(c.t-THROW_TARGET);
 const green=!automatic&&error<=THROW_WINDOW;
 const accurate=automatic?g.rng()<.78:green||g.rng()<clamp(.63-error*1.75,.05,.63);
 const end={...f.rim,x:accurate?0:(g.rng()<.5?-.291:.291)};
 const body=launchBall(start,end,.83,{deg:51}); // round 18: free throw ~51 deg
 f.flight={i:f.shooter,body,look:c.look,far:f.team===1,t:0,green,scored:false,scoredAt:null,contact:false};
 f.wait=0;g.charge=null;g.mode='free throw flight';
 p.action={kind:'jumper',age:0,released:true,releaseTime:c.t};p.follow=.48;
 g.events.push('free throw release');
}
function advanceAtLine(p,target,rim,dt,speed){
 if(dist(p,target)<.105){
  steer(p,0,0,dt,0,rim);
 }else seek(p,target,dt,speed,dist(p,target)<1.17?rim:null,2.22);
}
function freeThrowTick(g,dt){
 const f=g.match.freeThrows,line=foulLine(f),p=g.players[f.shooter];f.age+=dt;
 if(g.mode==='free throw setup'){
  let remaining=0;
  for(let i=0;i<10;i++){
   const m=g.players[i];if(i===f.shooter){advanceAtLine(m,line,f.rim,dt,5.40);continue;}
   const aim=f.slots[i];
   advanceAtLine(m,aim,f.rim,dt,aim.lane?4.45:4.85);
   remaining=Math.max(remaining,dist(m,aim));
  }
  separation(g,dt);
  const first=f.total===f.left, waiting=first?.67:.36, maxWait=first?3.75:.86;
  if(dist(p,line)<.13&&f.age>waiting&&(remaining<.24||f.age>maxWait)){
   g.mode='free throw';f.age=0;
   say(g,'FREE THROW '+(f.total-f.left+1)+' OF '+f.total,f.team===0?'Hold Shoot and release in the green.':'Forge at the line.');
  }
  return;
 }
 if(g.mode==='free throw'){
  // Finish the walk to the marked spots even if the shooter got there
  // first. The setup never freezes the other players mid-stride.
  for(let i=0;i<10;i++)if(i!==f.shooter)advanceAtLine(g.players[i],f.slots[i],f.rim,dt,3.6);
  if(f.team===1&&!g.charge&&f.age>.65){
   g.charge={i:f.shooter,t:0,look:throwLook(),freeThrow:true};
   p.action={kind:'jumper',age:0,released:false,releaseTime:THROW_TARGET};
  }
  if(g.charge){g.charge.t+=dt;if(g.charge.t>=(f.team===1?THROW_TARGET:1.09))freeThrowRelease(g,f.team===1);}
  return;
 }
 const shot=f.flight;shot.t+=dt;
 const impact=stepFullCourtBall(shot.body,dt,shot.far);
 if(impact.rim){shot.contact=true;shot.rim=true;}
 else if(impact.board)shot.contact=true;
 if(impact.score&&!shot.scored){
  shot.scored=true;shot.scoredAt=shot.t;g.score[f.team]++;g.events.push('free throw made');
  say(g,'FREE THROW · +1',ROSTER[f.shooter]);
 }
 if(!(shot.scored?shot.t-shot.scoredAt>.29:shot.t>1.4||shot.t>.68&&shot.body.vy<0&&shot.body.y<2.79))return;
 if(!shot.scored){g.events.push('free throw missed');say(g,'FREE THROW MISSED','Stay with the rebound.','warn');}
 if(--f.left>0){
  f.origin={x:shot.body.x,y:shot.body.y,z:shot.body.z};
  g.mode='free throw setup';f.age=0;f.flight=null;
 }else{
  g.match.freeThrows=null;
  if(g.period?.horn){periodEnds(g);return;}
  if(shot.scored||!shot.rim)matchInbound(g,1-f.team,shot.body,shot.far,shot.scored?'Made free throw':'Free throw violation');
  else {g.match.deadRebound=true;g.match.deadReboundSpots=f.slots;reboundStart(g,shot);}
 }
}
export function say(g,title,sub='',tone=''){
 g.feedback={title,sub,tone,id:++g.serial,end:g.time+1.9};
}
export function quickStop(g){
 if(g.mode!=='live'||g.team!==0||g.charge)return false;
 const p=g.players[g.handler],active=startBrake(p);
 if(active){g.events.push('quick stop');say(g,'QUICK STOP','Two foot plants. Release once the shot is set.','good');}
 return active;
}
export function callScreen(g){
 if(g.mode!=='live'||g.team!==0||g.handler!==0||g.screen||g.charge)return;
 const h=g.players[0],side=h.x>2?-1:1;
 g.screen={stage:'set',age:0,side,x:clamp(h.x+side*.76,-4.0,4.0),z:Math.max(-3.05,h.z-1.02),hit:0};
 say(g,'HIGH SCREEN','Knox is coming up to set his feet.');
 g.events.push('call screen');
}
export function readShot(g,i=g.handler){
 const u=g.players[i],team=actualTeam(i),rim=g.match&&team===1?FAR_RIM:RIM,range=dist(u,rim);
 const dx=rim.x-u.x,dz=rim.z-u.z;
 let contest=0;
 for(let j=team?0:5;!g.drill&&j<(team?5:10);j++){
  const d=g.players[j],far=dist(u,d);
  if(far>2.32)continue;
  const frontal=clamp(.50+((d.x-u.x)*dx+(d.z-u.z)*dz)/(2*Math.max(.01,far*range)),0,1);
  const threat=clamp((2.32-far)/1.96,0,1)*(.37+.63*frontal)*(d.guard>0?1.22:.81);
  contest=Math.max(contest,threat);
 }
 contest=clamp(contest+(g.match&&u.contact?u.contact.load*.21:0),0,1);
 const kind=range<2.2?(range<1.14&&len(u)>2.0&&contest<.34?'dunk':'layup'):len(u)>2.5?'pull-up':'jumper';
 const base=kind==='dunk'?.50:kind==='layup'?.51:kind==='pull-up'?.72:.66;
 return {range,contest,target:base+clamp((range-5)*.014,0,.07),width:clamp(.11-.066*contest-.024*clamp((range-5)/4,0,1),.033,.12),value:range>=6.65?3:2,kind};
}
export const CROSS_TIME=.34;
const CROSS_FLOOR=.148;
export const crossProgress=p=>clamp(1-p.cross/(p.crossDur||CROSS_TIME),0,1);
const cdur=p=>p?.crossDur||CROSS_TIME;
export const airFinishAvailable=g=>g.mode==='live'&&g.team===0&&dist(g.players[g.handler],RIM)<=2.2+1e-8;
export function finishKind(g,look=readShot(g)){
 const p=g.players[g.handler],dx=RIM.x-p.x,dz=RIM.z-p.z;
 const toward=(dx*p.vx+dz*p.vz)/Math.max(.1,look.range);
 const driving=look.range>=.28&&look.range<=1.62&&toward>=1.30&&look.contest<.38;
 const standing=look.range>=.34&&look.range<=.86&&len(p)<=.90&&look.contest<.19;
 return driving||standing?'dunk':'layup';
}
function commitFinish(g){
 if(!airFinishAvailable(g)||g.charge)return false;
 shootingDown(g,'finish');if(!g.charge)return false;
 g.finishIntent=null;g.charge.autoFinish=true;return true;
}
export function driveFinish(g){
 if(g.mode!=='live'||g.team!==0||g.charge)return false;
 const p=g.players[g.handler],range=dist(p,RIM), toward=((RIM.x-p.x)*p.vx+(RIM.z-p.z)*p.vz)/(range||1);
 if(airFinishAvailable(g)&&p.cross<=.09)return commitFinish(g);
 // Queue one contextual input only while actually approaching the lane.
 if((range<=2.2||toward>1.2&&range<=3.05)&&(!g.finishIntent||g.finishIntent.i!==g.handler)){
  g.finishIntent={i:g.handler,until:g.time+.28};
  g.events.push('finish buffered');return true;
 }
 if(!g.finishIntent)say(g,'ATTACK THE RIM','Get inside the lane to dunk or lay it in.');
 return false;
}
function routeFinish(g){
 const b=g.finishIntent;if(!b)return;
 if(g.time>b.until||g.mode!=='live'||g.team!==0||b.i!==g.handler||g.charge){g.finishIntent=null;return;}
 if(g.players[b.i].cross<=.09&&commitFinish(g))g.events.push('buffered finish gathered');
}
function startCross(g,p,kind='cross'){
 const origin=ballAt(g),start=toLocal(p,origin),sample=dribbleSample(p,g.time),dur=MOVES[kind]?.dur??CROSS_TIME;
 // The next dribble starts at the receiving palm, not wherever the
 // old bounce clock happened to be when the hands switch.
 const speed=clamp(len(p)/4.6,0,1);
 const exitCycle=g.motionV6?liveDribbleCycle(mix(1.04,.86,speed)):dribbleCycle(mix(1.01,.72,speed));
 const live=!!(g.motionV6&&g.match);
 const floor=dur*CROSS_FLOOR/CROSS_TIME;
 const entryVy=clamp(sample.vy,-5.7,2.6);
 const rebound=clamp(.78*(1.7*(origin.y-.123)/floor+Math.max(0,entryVy)*.16),3.35,5.6);
 p.crossPlan={side:start.side,front:start.front,y:origin.y,vy:sample.vy,entryGrip:g.motionV6?sample.grip:null,dur,exitCycle,live,kind,floor,entryVy,rebound,
  receiveSide:-p.hand*mix(.365,.309,speed),receiveFront:.26+.10*speed};
 p.crossDur=dur;p.crossKind=kind;p.cross=dur;p.hand=-p.hand;
 if(kind==='cross')g.events.push('crossover');return true;
}
// Round 15: every dribble move goes through here (user and CPU).
function beginMove(g,p,kind,dir=null){
 if(p.cross>0||p.move||(p.moveCd??0)>0)return false;
 if(!startMove(g,p,kind,dir))return false;
 if(MOVES[kind].sw)startCross(g,p,kind);
 return true;
}
export function dribbleMove(g,kind='cross',dir=null){
 if(g.mode!=='live'||g.team!==0||g.charge)return false;
 const p=g.players[g.handler];if(p.cross>0||p.move||p.jump>.05||p.pivotFake)return false;
 if(!MOVES[kind])kind='cross';
 // A press on the first touch is valid; play it on the first controllable
 // dribble rather than letting the catch blend hide the hand change.
 if(p.controlCatch){
  g.crossIntent={i:g.handler,until:g.time+.31,kind,dir};return true;
 }
 return beginMove(g,p,kind,dir);
}
function routeCross(g){
 const queued=g.crossIntent;if(!queued)return;
 if(g.time>queued.until||g.handler!==queued.i||g.mode!=='live'||g.team!==0||g.charge){
  g.crossIntent=null;return;
 }
 if(!g.players[queued.i].controlCatch){
  g.crossIntent=null;dribbleMove(g,queued.kind||"cross",queued.dir);
 }
}
export function stealBall(g){
 if(g.team!==1||!['transition','defend','match defense','team pass'].includes(g.mode))return false;
 const p=g.players[g.user];if(p.steal>0||p.jump>.06)return false;
 p.steal=.48;p.guard=.20;g.events.push('steal attempt');return true;
}
export function blockShot(g){
 if(!['rebound','defend','transition','shot','match defense'].includes(g.mode)||g.mode!=='rebound'&&g.team!==1)return false;
 const p=g.players[g.user];if(p.jump>.03)return false;
 p.guard=.48;p.jump=.001;p.vy=3.5;g.events.push('block jump');return true;
}
export function startDefense(g){
 g.team=1;g.mode='defend';g.handler=5;g.user=0;g.defendAge=0;
 Object.assign(g.players[5],{x:.4,z:-1.1});Object.assign(g.players[0],{x:.3,z:-2.7});
 say(g,'FORGE BALL','Stay in front. Time your block as Forge gathers.');
}
export function shootingDown(g,intent="auto"){
 if(g.mode==='free throw'){freeThrowDown(g);return;}
 if(g.mode==='rebound'){const p=g.players[g.user];if(p.jump<.03){p.jump=.001;p.vy=3.4;}return;}
 if(g.team===1){blockShot(g);return;}
 if(g.mode!=='live'||g.team!==0||g.charge)return;
 const i=g.handler, p=g.players[i];if(p.jump>.04)return;
 const poseStart=p.controlCatch||p.pivotFake?ballAt(g):footBall(g,p), sourceLocal=toLocal(p,poseStart),look=readShot(g,i);
 const bounce=p.bounce??{time:g.time,cycle:restCycle};
 const dribble={sourceLocal,oldY:poseStart.y,bounce:{...bounce},cross:p.cross,crossPlan:p.cross>0?p.crossPlan:null,held:!!(p.controlCatch||p.pivotFake)};
 if(intent==='finish'&&g.motionV6){
   look.kind=finishKind(g,look);look.target=look.kind==='dunk'?.50:.51;
 }
 if(intent==='jumper'&&(look.kind==='layup'||look.kind==='dunk')){look.kind='jumper';look.target=.66;}
 let pull=null;
 const speed=len(p), canPull=!(g.motionV6&&intent==='finish')&&!g.drill?.legacy&&look.range>=2.20&&(speed>1.55||(speed>.40&&p.brake?.age<.168));
 if(canPull){
  const plan=createMovingPullup({vx:p.vx,vz:p.vz,face:p.face}), lands=sampleMovingPullup(plan,plan.plantAt);
  const d=Math.max(.001,speed);
  pull=p.moveShot={plan,age:0,ox:p.x,oz:p.z,px:0,pz:0,sample:sampleMovingPullup(plan,0),releaseQueued:false,foot:{
   age:0,v0x:p.vx,v0z:p.vz,dx:p.vx/d,dz:p.vz/d,finishX:p.x+lands.x,finishZ:p.z+lands.z,
   yaw:Math.atan2(RIM.x-(p.x+lands.x),RIM.z-(p.z+lands.z))
  }};
  p.brake=null;look.kind='pull-up';look.target=plan.releaseAt;
  look.width=Math.max(.048,look.width-clamp(speed/5,0,1)*.014);
  g.events.push('moving pull-up');
 }
 if(!pull){
  const plan=planFinish(p,look,RIM);
  p.finishFlow={plan,age:0,sample:finishSample(plan,0)};p.brake=null;
 }
 const linkedFinish=!!(g.motionV6&&!pull&&['layup','dunk'].includes(look.kind));
 const linkedJumper=!!(g.motionV6&&['jumper','pull-up'].includes(look.kind));
 if(linkedJumper&&!dribble.crossPlan&&!dribble.held){
  const sample=sampleBounce(bounce.time,bounce.cycle);
  if(!sample.contact&&sample.grip<.54)dribble.pickupDelay=Math.max(0,bounce.cycle.down-bounce.time%bounce.cycle.len);
 }
 g.charge={i,t:0,look,lift:false,poseStart,dribble,pull,linkedFinish,linkedJumper,linkedGather:!!((g.motionV6||g.drill?.linkedMotion)&&pull&&dribble.crossPlan&&!dribble.held)};
 p.action={kind:look.kind,age:0,released:false,releaseTime:look.target,motionHand:linkedFinish||linkedJumper?p.hand:null};
 g.events.push('gather');
}
export function cancelShot(g,expected=g.charge){
 const c=g.charge;
 if(!c||c!==expected)return false;
 const p=g.players[c.i];
 // Interrupted live gathers return through the existing 265 ms catch blend.
 // Keep the prior pivot (if any); no new fake, release or free-throw input.
 // A fresh move can queue during this short recovery instead of snapping hands.
 const handoff=g.mode==='live'&&g.handler===c.i&&c.dribble&&c.t>0?ballAt(g):null;
 if(handoff){
  p.controlCatch=receiveBall(p,handoff,null,'cancel');
  p.bounce=null;p.cross=0;
 }
 p.action=null;p.moveShot=null;p.finishFlow=null;p.brake=null;p.vx=p.vz=0;
 g.charge=null;
 const foul=g.match?.pendingFoul;
 if(foul?.shooter===c.i)settleFoul(g,foul,false);
 return true;
}
// Only the live primary input calls this wrapper. Drill scripts, catches,
// and timed free throws retain their original release path.
export function releaseShootInput(g,heldSeconds,expected=g.charge){
 if(!expected||g.charge!==expected)return false;
 const p=g.players[expected.i];
 if(g.match&&g.mode==='live'&&g.team===0&&!g.drill&&!g.match.pendingFoul&&
  heldSeconds>=0&&heldSeconds<TAP_SHOOT_SECONDS&&expected.t<.20&&p.jump<.045){
  const prior=p.pivotFake;
  if(prior&&prior.age<FAKE_RELOAD){cancelShot(g,expected);return false;}
  const b=ballAt(g),at=toLocal(p,b),origin={y:b.y,side:at.side,front:at.front};
  const stopSpeed=Math.min(2.25,len(p)),scale=stopSpeed/Math.max(.001,len(p)),vx=p.vx*scale,vz=p.vz*scale;
  if(!cancelShot(g,expected))return false;
  p.vx=vx;p.vz=vz;
  p.controlCatch=null;p.cross=0;p.action=null;p.bounce=null;
  p.pivotFake={age:0,origin,read:false};
  g.finishIntent=null;g.events.push('pump fake');
  return true;
 }
 shootingUp(g);return true;
}
export function shootingUp(g){
 if(g.mode==='free throw'){freeThrowRelease(g);return;}
 if(g.mode!=='live'||!g.charge)return;
 const c=g.charge, i=c.i,p=g.players[i], look=readShot(g,i);
 if(c.pull&&c.t<c.pull.plan.takeoffAt+.02){
  c.pull.releaseQueued=true;return;
 }
 if(p.finishFlow&&c.t<p.finishFlow.plan.liftAt+.055){
  c.queuedAt??=c.t;return;
 }
 const releaseError=c.pull?.releaseQueued?-.25:(c.queuedAt??c.t)-c.look.target;
 const green=Math.abs(releaseError)<=Math.min(c.look.width,look.width);
 const made=!g.forceMiss&&look.range<9.4&&(green||g.rng()<Math.max(0,1-Math.abs(releaseError)/.28)*(.56-.45*look.contest));
 // The fixed-step pose owns flight and rim/hang classification. Rendered
 // palms may trail this pose; scene.mjs smooths the visual handoff only.
 const start=ballAt(g), isForced=g.forceMiss;g.forceMiss=false;p.pivotFake=null;
 const direction=g.rng()<.5?-1:1;
 const miss=.24+g.rng()*.080+(isForced?.066:0);
 const end={x:made?0:direction*miss,y:RIM.y,z:RIM.z+(made?0:.085)};
 const kind=c.look.kind, dunk=kind==='dunk'&&start.y>=RIM.y+.08&&Math.hypot(start.x-end.x,start.z-end.z)<2.8;
 const flush=!!(g.motionV6&&dunk&&start.y>=RIM.y+.14&&Math.hypot(start.x-RIM.x,start.z-RIM.z)<=.21);
 const jumper=kind!=='layup'&&kind!=='dunk';
 const body=flush?launchDunk(start,end):launchBall(start,end,dunk?.24:clamp(.59+look.range*.049,.63,1.09),jumper?{deg:shotAngle(Math.hypot(end.x-start.x,end.z-start.z),(end.y??3.05)-start.y)}:null);
 const dur=flush||jumper?body.t0:dunk?.24:clamp(.59+look.range*.049,.63,1.09);
 g.flight={i,t:0,dur,start,end,motionLinked:!!(g.motionV6&&(c.linkedGather||c.linkedFinish||c.linkedJumper)),made:false,look:{...look,kind},green,body,dunk:flush,contact:false,scoredAt:null};
 if(!p.finishFlow&&!c.pull&&p.jump<=.015){p.jump=.001;p.vy=2.37;}
 p.action={kind,age:0,released:true,releaseTime:c.t,motionHand:c.linkedFinish||c.linkedJumper?p.hand:null,motionRelease:c.linkedJumper?{ball:start,yaw:p.face}:null};p.follow=.51;g.mode='shot';g.charge=null;
 if(dunk&&p.jump>.25)p.hang=.3;
 g.events.push('shot');
 if(flush)g.events.push('dunk release');

 const finish=kind==='layup'||kind==='dunk';
 if(!g.match?.pendingFoul)say(g,isForced?'REBOUND DRILL':finish?(kind==='dunk'?'DUNK ATTEMPT':'LAYUP ATTEMPT'):green?'GREEN RELEASE':releaseError<0?'EARLY':'LATE',
   (look.contest>.45?'CONTESTED':look.contest>.20?'LIGHT PRESSURE':'OPEN')+' · '+Math.round(look.contest*100)+'%',green&&!isForced?'good':'');
}
export function passTo(g,kind){
 if(g.mode!=='live'||g.team!==0||g.charge)return;
 let to=kind==='roller'?1:kind==='corner'?2:kind==='back'?0:3;
 if(to===g.handler)to=0;
 if(to===g.handler)return;
 const p=g.players[to],from=g.handler,start=ballAt(g),dur=clamp(dist(p,g.players[from])*.061,.27,.67);
 g.pass={from,to,start,t:0,dur,kind};g.mode='pass';
 say(g,to===1?'HIT THE ROLLER':to===2?'CORNER KICK':'SWING PASS',ROSTER[to]+' receiving.');
 g.events.push('pass '+kind);
}
export function passTeammate(g,to){
 if(!g.match||g.mode!==(g.team===0?'live':'match defense')||g.charge||g.pass||
  !Number.isInteger(to)||to<0||to>=10||actualTeam(to)!==g.team||to===g.handler)return false;
 const from=g.handler,p=g.players[from],target=g.players[to],range=dist(p,target);
 if(range<.48||range>15.5||p.jump>.065||p.finishFlow||p.moveShot||p.cross>.21)return false;
 const start=ballAt(g);p.pivotFake=null;
 const tight=passingWindow(g.players,g.team,from,to)<.35;
 g.pass={from,to,start,t:0,prep:.118,dur:clamp(range/11,.3,.95),kind:'team',loft:clamp((tight?.42:.24)+range*.045,.24,.85)}; // round 19: slower, visibly arced passes (were 14 m/s, 20 cm loft)
 g.mode='team pass';g.finishIntent=null;g.crossIntent=null;
 p.passPose={age:0,prep:.118,to};
 if(g.team===1)g.match.kicks=(g.match.kicks??0)+1;
 g.events.push('team pass '+g.team);
 return true;
}
export function switchDefender(g,to){
 if(!g.match||g.team!==1||!['match defense','shot','team pass','rebound'].includes(g.mode)||
  !Number.isInteger(to)||to<0||to>4||to===g.user)return false;
 g.user=to;g.events.push('switch defender');return true;
}
export function passBest(g,aim=null){
 if(!g.match||g.team!==0||g.mode!=='live'||g.charge)return false;
 if(passAimActive(aim)){
  const to=aimedReceiver(g.players,g.team,g.handler,aim);
  if(to!==null)return passTeammate(g,to);
  // Do not pass to somebody behind the user when they intentionally aim
  // into empty court. Center the stick for the existing automatic pass.
  return false;
 }
 const i=bestOutlet(g.players,g.team,g.handler,RIM);
 if(i!==null)return passTeammate(g,i);
 const p=g.players[g.handler];
 const target=g.players.slice(0,5).filter(q=>q!==p&&dist(q,p)>.54&&dist(q,p)<14)
  .sort((a,b)=>dist(a,p)-dist(b,p))[0];
 if(target)return passTeammate(g,target.jersey);
 say(g,'NO PASSING LANE','Move toward a teammate.');return false;
}
function passBall(g,a){
 const from=g.players[a.from],target=g.players[a.to],u=E(clamp(a.t/a.prep,0,1));
 const hand=handoffPoint(from,target,1.29);
 if(!a.release)return {x:mix(a.start.x,hand.x,u),y:mix(a.start.y,hand.y,u),z:mix(a.start.z,hand.z,u)};
 return passArc(a.release,a.landing,a.loft,(a.t-a.prep)/a.dur);
}
function assignments(g){
 if(g.team===0)return {5:0,6:1,7:2,8:3,9:4};
 const m=g.match;
 if(!m.marks){
  const available=[0,1,2,3,4],ball=g.players[g.handler];
  available.sort((i,j)=>dist(g.players[i],ball)-dist(g.players[j],ball));
  m.marks=Object.fromEntries(available.map((i,j)=>[i,5+(g.handler-5+j)%5]));
 }
 return m.marks;
}
function teamMotion(g,dt,input){
 const a=g.pass,team=g.team,rim=team===0?RIM:FAR_RIM,dir=team===0?-1:1;
 const source=g.players[a.from],target=g.players[a.to],map=assignments(g);
 a.t+=dt;
 if(!a.release&&a.t>=a.prep){
  a.release=handoffPoint(source,target,1.29);
  // Lead the receiver's committed meet-the-pass step, not a homing endpoint.
  const d=dist(source,target)||1, lead=Math.min(.43,a.dur*.62);
  const nx=(source.x-target.x)/d,nz=(source.z-target.z)/d;
  let predicted={x:target.x+nx*lead,z:target.z+nz*lead,jump:target.jump};
  // A fast roller cannot immediately reverse and meet a chest pass.
  // Forecast his braking step once at release, using the same player
  // acceleration and catch movement as below. The ball never homes in.
  if(target.vx*nx+target.vz*nz< -1.6){
   predicted={...target};
   const n=Math.ceil(a.dur/STEP),h=a.dur/n;
   for(let k=0;k<n;k++){
    const x=source.x-predicted.x,z=source.z-predicted.z,span=Math.hypot(x,z)||1;
    const v=.42*(k>n*.5?1.25:2.1)*(predicted.prof?.top??1);
    athleticSteer(predicted,x/span*v,z/span*v,h,source);
    predicted.x=clamp(predicted.x+predicted.vx*h,-7.04,7.04);
    predicted.z=clamp(predicted.z+predicted.vz*h,-6.10,upper(predicted));
   }
  }
  a.landing=handoffPoint(predicted,source,1.22);
 }
 const p=clamp((a.t-a.prep)/a.dur,0,1);
 for(let i=0;i<10;i++){
  const m=g.players[i];if(m.finishFlow||m.moveShot)continue;
  if(i===a.from){steer(m,0,0,dt,0,target);continue;}
  if(i===a.to){
   const x=target.x-source.x,z=target.z-source.z,span=Math.hypot(x,z)||1;
   steer(m,-x/span*.42,-z/span*.42,dt,p>.50?1.25:2.1,source);continue;
  }
  if(team===1&&i===g.user){steer(m,input.x,input.z,dt,input.boost?5.8:4.19,target,1,!input.boost&&dist(m,target)<3.5);continue;}
  if(actualTeam(i)===team){
   seek(m,spacedSpot(laneTarget(i,a.from,team,source,g.match.lanes),target,i,rim),dt,3.85,null,1.6);continue;
  }
  const own=map[i],mark=g.players[own],focus=own===a.to?target:mark;
  let aim=markTarget(focus,team,own===a.to,rim.z);
  const help=g.match.help;
  if(help?.rotate===i&&help.open===a.to)aim=markTarget(target,team,true,rim.z);
  seek(m,aim,dt,own===a.to||help?.rotate===i?5.20:3.75,dist(m,focus)<2.7?focus:null,1.62,dist(m,focus)<2.7);
 }
 separation(g,dt);
 const ball=passBall(g,a);
 const velocity=a.release?passVelocity(a.release,a.landing,a.loft,p,a.dur):null;
 if(a.release&&p>.19&&p<.85){
  for(let i=0;i<10;i++){
   const man=g.players[i],human=i===g.user,reach=human?(man.steal>.10?.71:0):.40;
   if(actualTeam(i)===team||!reach||dist(man,ball)>reach||ball.y>1.89+man.jump||
    (!human&&dist(man,source)<.89))continue;
   possession(g,1-team,i,24,ball,null,velocity,'steal');
   g.events.push('pass intercepted');say(g,'PASS PICKED OFF','Run the other way.','warn');return;
  }
 }
 if(p<1)return;
 if(!inCatchReach(target,ball,{span:.69})){loosePass(g,ball,velocity,a.from);return;}
 const next=lineup(team,a.to,g.match.lanes??lineup(team,a.from,null),a.from);
 const m=g.match;
 g.handler=a.to;
 if(team===0)g.user=a.to;
 g.mode=team===0?'live':'match defense';g.pass=null;
 m.lanes=next;m.cut=null;m.catchAge=0;m.cutReady=g.time+.56;m.attackLane=null;
 target.bounce=null;target.controlCatch=receiveBall(target,ball,velocity);
 g.events.push('team catch '+team);
 say(g,ROSTER[a.to].toUpperCase(),readShot(g,a.to).contest<.23?'OPEN LOOK':'DEFENDER RECOVERING','good');
}
function playerSpot(g,i,handler,rim){
 const m=g.match,h=g.players[handler],team=g.team;
 const lane=laneTarget(i,handler,team,h,m.lanes),dir=team===0?-1:1;
 if(m.cut?.i===i){
  const c=m.cut,mark=g.players[i];
  if(g.time<c.until&&dist(mark,rim)>1.25)return {x:c.x,z:rim.z-dir*1.03};
  c.until=Math.min(c.until,g.time);
  return {x:lane.x,z:lane.z};
 }
 const slot=m.lanes?.indexOf(i)??((i-handler+5)%5-1);
 const base=spacedDriveLane(lane,h,i,rim,slot,m.driveRead?.side);
 return m.driveRead?base:offBallMove(m.offball??={},i,base,rim,g.time);
}
function teamReads(g,rim){
 const m=g.match,h=g.players[g.handler],depth=dist(h,rim);
 const forward=Math.sign(rim.z-h.z||1)*h.vz;
 if(forward>1.10&&depth<7.85){
  if(m.driveRead?.handler!==g.handler||g.time>m.driveRead.until){
   m.driveRead={handler:g.handler,side:Math.sign(h.x+.29*h.vx)||h.hand||1,until:g.time+.46};
  }else m.driveRead.until=g.time+.46;
 }else if(m.driveRead&&(m.driveRead.handler!==g.handler||g.time>=m.driveRead.until))m.driveRead=null;
 if(m.cut&&g.time>m.cut.until+.08){m.cut=null;m.cutReady=g.time+2.15;}
 if(!m.cut&&g.time>(m.cutReady??0)&&g.clock<21.4&&depth>4.2&&depth<7.75&&
  Math.abs(h.x)>2.25&&!g.charge){
  const lanes=m.lanes??lineup(g.team,g.handler,null);
  const cutter=lanes.filter(i=>Math.sign(g.players[i].x)!==Math.sign(h.x)&&
   Math.abs(g.players[i].x)>2.9&&dist(g.players[i],rim)<7.0&&guardGap(g.players,g.team,g.players[i])>1.04)
   .sort((i,j)=>dist(g.players[i],rim)-dist(g.players[j],rim))[0];
  if(cutter!=null){
   m.cut={i:cutter,x:Math.sign(g.players[cutter].x)*1.08,until:g.time+1.02};
   g.events.push('weakside cut');
  }
 }
 const prior=m.help;
 m.help=commitHelp(prior,paintHelp(g.players,g.team,g.handler,rim,assignments(g)),g.handler,depth,g.time);
 if(m.help&&m.help.helper!==prior?.helper&&g.mode!=='team pass')g.events.push('paint help '+g.team);
}
const screenReady=g=>g.screen&&g.screen.stage!=='set';
const restCycle=defaultBounce();
function hermiteReturn(y0,v0,y1,v1,t,d){
 const u=clamp(t/d,0,1),uu=u*u,uuu=uu*u;
 return (2*uuu-3*uu+1)*y0+(uuu-2*uu+u)*d*v0+(3*uu-2*uuu)*y1+(uuu-uu)*d*v1;
}
// The free path is authored once, including the through-the-leg channel.
// A jump input may change the receiving pose but cannot replace this path
// with a different front-of-body bounce one frame later.
function crossoverLanes(plan,age,sample){
 const u=clamp(age/plan.dur,0,1),release=E(u);
 const pulse=Math.sin(Math.PI*u)**2;
 const air=(1-sample.grip)*.094;
 return {
  side:mix(plan.side,plan.receiveSide,release),
  front:mix(plan.front,plan.receiveFront+air,release)+(MOVES[plan.kind]?.fwd??.095)*pulse
 };
}
function crossBounce(plan,age,b){
 const D=plan?.dur||CROSS_TIME,k=D/CROSS_TIME;
 if(plan?.exitCycle)b=sampleBounce(Math.max(0,age-D),plan.exitCycle);
 if(plan?.live&&age<D){
  const {floor,rebound,entryVy}=plan;
  const y=age<floor
   ?hermiteReturn(plan.y,entryVy,.123,-rebound/.78,age,floor)
   :hermiteReturn(.123,rebound,plan.exitCycle.height,0,age-floor,D-floor);
  const grip=age<floor?(plan.entryGrip??0)*(1-E(clamp(age/.084,0,1)))
   :E(clamp((age-floor-.042)/(D-floor-.042),0,1));
  return {...b,y:Math.max(.123,y),grip,contact:age>=floor};
 }
 age/=k;
 if(!plan||age>=CROSS_TIME)return b;
 const hit=CROSS_FLOOR,radius=.123;
 const u=clamp(age/hit,0,1),up=clamp((age-hit)/.172,0,1);
 const y=age<hit?Math.max(radius,mix(plan.y,radius,u*u)+clamp(plan.vy,-2.2,.8)*hit*u*(1-u)**2):
  radius+.63*(1-(1-up)**2);
 const settle=E(clamp((age-.245)/(CROSS_TIME-.245),0,1));
 return {...b,y:mix(y,b.y,settle),grip:mix(age<hit?(plan.entryGrip??1)*(1-E(clamp(age/(plan.entryGrip==null?.07:.1),0,1))):E(clamp((up-.38)/.52,0,1)),b.grip,settle),contact:age>=hit};
}
export function dribbleSample(p,t){
 const b=sampleBounce(p.bounce?.time??t,p.bounce?.cycle??restCycle);
 return p.cross>0?crossBounce(p.crossPlan,cdur(p)-p.cross,b):b;
}
export function gatherBounce(c){
 const d=c.dribble;
 if(!d||d.held)return {grip:1};
 const b=sampleBounce(d.bounce.time+c.t,d.bounce.cycle);
 return d.crossPlan?crossBounce(d.crossPlan,cdur(d)-d.cross+c.t,b):b;
}
// One gather clock for the floor bounce, ball capture and both wrists.
// A very early Shoot press is accepted, but the receiving hand cannot
// take possession of the bounce before the ball reaches the floor.
export function gatherEntry(charge){
 const prev=charge.dribble,plant=charge.pull?.plan.firstPlantAt??.151;
 const age=prev?.crossPlan?cdur(prev)-prev.cross:0;
 const wait=prev?.crossPlan?Math.max(0,(prev.crossPlan.live?prev.crossPlan.floor:CROSS_FLOOR*cdur(prev)/CROSS_TIME)-age):(prev?.pickupDelay??0);
 const end=Math.max(plant,wait+(prev?.crossPlan?.live?.191:.158));
 return E(clamp((charge.t-wait)/(end-wait),0,1));
}
const toLocal=(p,b)=>{
 const x=b.x-p.x,z=b.z-p.z,C=Math.cos(p.face),S=Math.sin(p.face);
 return {side:C*x-S*z,front:S*x+C*z};
};
const localBall=(p,side,front,y)=>({x:p.x+Math.cos(p.face)*side+Math.sin(p.face)*front,
 z:p.z-Math.sin(p.face)*side+Math.cos(p.face)*front,y});
function footBall(g,p){
 const c=g.charge;
 if(c){
  const u=c.pull?(.48*c.pull.sample.gather+.52*E(clamp((c.t-.18)/(c.look.target-.18),0,1))):E(clamp((c.t-.055)/(c.look.target-.055),0,1)),kind=c.look.kind;
  // Gather around the outside hip, draw the ball toward the ribcage,
  // then extend. A curved path avoids an elevator-straight pickup.
  const carry=Math.sin(Math.PI*u),lay=kind==='layup',dunk=kind==='dunk';
  const room=c.linkedJumper?carry*carry*(c.linkedGather?.50:1):0;
  const side=p.hand*(mix(.33,lay?.24:.10,u)+carry*(lay?.086:dunk?.071:-.084)+room*.038);
  const chestRoom=.193*room;
  const front=mix(.34,lay?.42:.29,u)-carry*(lay?.091:dunk?.135:.062)+chestRoom;
  const y=1.05+u*(kind==='dunk'?1.28:kind==='layup'?1.12:1.02)+p.jump+(.05*(p.jersey===1||p.jersey===6));
  const x=p.x+Math.cos(p.face)*side+Math.sin(p.face)*front,z=p.z-Math.sin(p.face)*side+Math.cos(p.face)*front;
  const reach=dunk?E(clamp((1.24-dist(p,RIM))/.55,0,1))*E(clamp((u-.53)/.47,0,1))*.83:0;
  const towardRim=c.linkedFinish&&dunk?E(clamp((u-.64)/.36,0,1))*E(clamp((.89-dist(p,RIM))/.34,0,1)):0;
  const pose={x:mix(x,RIM.x+side*.10,Math.max(reach,towardRim)),y,z:mix(z,RIM.z+.032,Math.max(reach,towardRim))};
  if(c.t===0&&c.poseStart)return c.poseStart;
  if(c.dribble){
   const prev=c.dribble,age=c.t;
   const ordinary=sampleBounce(prev.bounce.time+age,prev.bounce.cycle);
   const entry=gatherEntry(c);
   if(prev.crossPlan&&!prev.held){
    const phase=cdur(prev)-prev.cross+age;
    const bounce=crossBounce(prev.crossPlan,phase,ordinary);
    const ownSide=E(clamp(phase/cdur(prev),0,1));
    const initialSide=E(clamp((cdur(prev)-prev.cross)/cdur(prev),0,1));
    const transfer=clamp((ownSide-initialSide)/Math.max(.001,1-initialSide),0,1);
    const side=mix(prev.sourceLocal.side,p.hand*.31,transfer);
    const front=prev.sourceLocal.front+.035*Math.sin(Math.PI*transfer);
    const lane=prev.crossPlan.live?crossoverLanes(prev.crossPlan,phase,bounce):{side,front};
    const approach=localBall(p,lane.side,lane.front,bounce.y);
    const scale=cdur(prev)/CROSS_TIME,impact=(prev.crossPlan.live?prev.crossPlan.floor:CROSS_FLOOR*scale)-(cdur(prev)-prev.cross);
    const resume=prev.crossPlan.live?prev.crossPlan.rebound:1.26/(.172*scale);
    const linked=c.linkedGather?linkedGatherHeight(age,impact,resume,c.pull.plan,p.jump,g.motionV6?2.07+(.05*(p.jersey===1||p.jersey===6)):undefined):null;
    return {x:mix(approach.x,pose.x,entry),y:linked??mix(approach.y,pose.y,entry),z:mix(approach.z,pose.z,entry)};
   }
   // Keep the normal dribble's first vertical velocity during pickup.
   const approach=localBall(p,prev.sourceLocal.side,prev.sourceLocal.front,
    prev.oldY+(prev.held?0:(ordinary.y-sampleBounce(prev.bounce.time,prev.bounce.cycle).y)*(1-entry)));
   return {x:mix(approach.x,pose.x,entry),y:mix(approach.y,pose.y,entry),z:mix(approach.z,pose.z,entry)};
  }
  return c.poseStart?pickUp(c.poseStart,pose,c.t/(c.pull?.plan.firstPlantAt??.151)):pose;
 }
 const s=dribbleSample(p,g.time),speed=len(p),fast=clamp(speed/4.6,0,1);
 const plan=p.cross>0?p.crossPlan:null,u=crossProgress(p),lateral=E(u);
 const channel=plan?.live?crossoverLanes(plan,plan.dur-p.cross,s):null;
 if(channel)return localBall(p,channel.side,channel.front,s.y);
 const hm=p.move?.kind==='hesi'?Math.sin(Math.PI*clamp(p.move.t/p.move.dur,0,1))**2:0;
 const out=mix(plan?.side??p.hand*mix(.365,.309,fast),p.hand*mix(.365,.309,fast),plan?lateral:1)-p.hand*.2*hm;
 const normal=g.motionV6?.26+fast*.10+(1-s.grip)*(.070+fast*.064):.26+fast*.12+(1-s.grip)*(.075+fast*.108);
 const forward=plan?mix(plan.front,normal,E(u))+(MOVES[p.crossKind]?.fwd??.095)*Math.sin(Math.PI*u)**2:normal;
 return {x:p.x+Math.cos(p.face)*out+Math.sin(p.face)*forward,y:s.y,z:p.z-Math.sin(p.face)*out+Math.cos(p.face)*forward};
}
export function ballAt(g){
 if(g.match?.freeThrows)return freeThrowBall(g,g.match.freeThrows);
 if(g.match?.tip)return tipBall(g.match.tip);
 if(g.flight)return {x:g.flight.body.x,y:g.flight.body.y,z:g.flight.body.z};
 if(g.match?.inbound)return inboundPosition(g.match.inbound,g.players);
 if(g.pass?.kind==='team')return passBall(g,g.pass);
 if(g.pass){
  const p=g.players[g.pass.to],a=g.pass,u=clamp(a.t/a.dur,0,1);
  return {x:mix(a.start.x,p.x,u),z:mix(a.start.z,p.z,u),y:mix(a.start.y,1.17+p.jump,u)+.29*4*u*(1-u)};
 }
 if(g.loose)return {x:g.loose.x,y:g.loose.y,z:g.loose.z};
 const p=g.players[g.handler];if(!p)return {x:0,y:.123,z:0};
 if(p.pivotFake&&!g.charge){
  const f=p.pivotFake,pump=pumpShape(f.age);
  const target=localBall(p,mix(f.origin.side,p.hand*.132,pump.acquire),mix(f.origin.front,.334,pump.acquire),
   mix(f.origin.y,p.jump+1.29+.42*pump.peak,pump.acquire));
  return p.controlCatch?.kind==='cancel'?controlBall(p,p.controlCatch,target):target;
 }
 const b=footBall(g,p);
 return p.controlCatch&&!g.charge?controlBall(p,p.controlCatch,b):b;
}
// Reactive short-range teammate avoidance, distinct from the team’s
// tactical destinations. Body contact handles opponents at close range.
let SPACE=null;
const mateDef=(g,i)=>(i<5)!==(g.team===0);
function spacing(p,tx,tz,max){
 const g=SPACE;if(!g||p.ctl)return [tx,tz];const P=g.players,i=P.indexOf(p);if(i<0)return [tx,tz];
 if(!mateDef(g,i)||g.match?.inbound)return [tx,tz];
 let ax=0,az=0;
 const first=i<5?0:5,handler=P[g.handler],hold=g.screen?.stage==='hold';
 for(let j=first;j<first+5;j++){
  if(i===j||hold&&(i===1||j===1))continue;
  const q=P[j],dx=p.x-q.x,dz=p.z-q.z,d=Math.hypot(dx,dz);
  const radius=Math.hypot(p.x-handler.x,p.z-handler.z)<1.36&&Math.hypot(q.x-handler.x,q.z-handler.z)<1.36?1.03:1.48;
  if(d>=radius||d<.001)continue;
  const close=(radius-d)/radius;
  // Side-step another defender rather than bouncing off him from a
  // stride away. No influence from opposing players on coverage lanes.
  ax+=dx/d*close;az+=dz/d*close;
 }
 if(!ax&&!az)return [tx,tz];
 if(p.defRole==='ball'){
  // Help defenders yield around the primary matchup. Their avoidance
  // force must never shove that defender forward into an idle handler.
  const nx=handler.x-p.x,nz=handler.z-p.z,d2=nx*nx+nz*nz,inward=ax*nx+az*nz;
  if(d2>.01&&inward>0){ax-=nx*inward/d2;az-=nz*inward/d2;}
 }
 const force=Math.max(max,2.35)*.81;
 const x=tx+ax*force,z=tz+az*force,m=Math.hypot(x,z),lim=Math.max(max,2.35,Math.hypot(tx,tz));
 const scale=Math.min(1,lim/Math.max(1e-8,m));
 return [x*scale,z*scale];
}
function steer(p,x,z,dt,max=4.0,turnAim=null,amount=1,cover=false,opponents=null,responsive=false){
 if(p.prof)max*=p.prof.top;
 if(p.move||p.stumble>0){const q=moveSteer(p,x,z,max);if(q[0]!==x||q[1]!==z)amount=1;x=q[0];z=q[1];max=q[2];if(p.move&&p.move.kind!=='hesi'&&p.move.kind!=='cross')turnAim=null;}
 const amp=Math.min(1,Math.hypot(x,z))*amount, norm=Math.hypot(x,z)||1;
 const blend=1-Math.exp(-(amp>.045?10:17)*dt);
 let [tx,tz]=opponents?steerAlongContact(p,opponents,x/norm*amp*max,z/norm*amp*max,responsive):[x/norm*amp*max,z/norm*amp*max];
 [tx,tz]=spacing(p,tx,tz,max);
 if(p.full){
  const size=Math.hypot(p.vx,p.vz);
  p.braced=!!(cover&&size<2.86&&turnAim&&dist(p,turnAim)<3.21);
  athleticSteer(p,tx,tz,dt,turnAim,cover);
  if(p.move?.kind==='spin')p.face=p.move.face0-p.move.dir*2*Math.PI*clamp(p.move.t/p.move.dur,0,1);
 }
 else if(p.jersey===0)steerGuard(p,tx,tz,dt,amp<.04);
 else {p.vx=mix(p.vx,tx,blend);p.vz=mix(p.vz,tz,blend);}
 const xEdge=p.apron?7.78:p.reboundEdge?REBOUND_EDGE.x:7.04,zEdge=p.apron?6.77:p.reboundEdge?REBOUND_EDGE.z:6.10;
 const fEdge=p.apron?COURT_MIRROR+6.77:p.reboundEdge?COURT_MIRROR+REBOUND_EDGE.z:upper(p);
 const wantX=p.x+p.vx*dt,wantZ=p.z+p.vz*dt;
 p.x=clamp(wantX,Math.min(p.x,-xEdge),Math.max(p.x,xEdge));
 p.z=clamp(wantZ,Math.min(p.z,-zEdge),Math.max(p.z,fEdge));
 if(p.full&&wantX!==p.x)p.vx=0;
 if(p.full&&wantZ!==p.z)p.vz=0;
 p.phase=(p.phase+len(p)*dt*4.8)%(Math.PI*2);
 if(p.full)return;
 if(turnAim&&dist(p,turnAim)>.21)p.face=angle(p.face,Math.atan2(turnAim.x-p.x,turnAim.z-p.z),1-Math.exp(-11*dt));
 else if(len(p)>.23)p.face=angle(p.face,Math.atan2(p.vx,p.vz),1-Math.exp(-11*dt));
}
// Round 10a: arrive without overshoot (speed you can still stop from) and hold still once settled (no jitter).
let calmSeek=false;
function seek(p,target,dt,max=4,face=null,ease=1,cover=false,opponents=null){
 if(!calmSeek){p.settled=false;steer(p,(target.x-p.x)*ease,(target.z-p.z)*ease,dt,max,face,1,cover,opponents);return;}
 const dx=target.x-p.x,dz=target.z-p.z,d=Math.hypot(dx,dz);
 if(p.settled?d<.3:d<.09){p.settled=true;steer(p,0,0,dt,0,face,1,cover,opponents);return;}
 p.settled=false;
 const arrive=Math.min(max,Math.sqrt(2*7.5*Math.max(0,d-.1)),d*ease*max);
 steer(p,dx/(d||1)*arrive/(max||1),dz/(d||1)*arrive/(max||1),dt,max,face,1,cover,opponents);
}
const spot=i=>({x:squad[i][0],z:squad[i][1]});
// Round 16: a full-speed run back on defense (no arrive easing until close, faces where he runs).
function sprintTo(p,dest,dt,max=6.5){
 const dx=dest.x-p.x,dz=dest.z-p.z,d=Math.hypot(dx,dz);
 if(d<1.2){seek(p,dest,dt,5.2,null,1.4);return;}
 p.settled=false;steer(p,dx/d,dz/d,dt,max);
}
function separation(g,dt){
 if(g.match&&!g.drill){
  solvePlayerContacts(g.players,dt,COURT_MIRROR,['live','match defense'].includes(g.mode)?g.handler:-1);
  return;
 }
 for(let i=0;!g.drill&&i<g.players.length;i++)for(let j=i+1;j<g.players.length;j++){
  const a=g.players[i],b=g.players[j],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
  if(d>.001&&d<.60){
   const frozenA=i===1&&g.screen?.stage==='hold', frozenB=j===1&&g.screen?.stage==='hold';
   const push=(.60-d)*Math.min(1,dt*24);
   if(i===g.handler&&j>=5&&!g.charge&&!g.flight)bodyContact(a,b,dx/d,dz/d,dt);
   a.x-=dx/d*push*(frozenA?0:frozenB?1:.5);a.z-=dz/d*push*(frozenA?0:frozenB?1:.5);
   b.x+=dx/d*push*(frozenB?0:frozenA?1:.5);b.z+=dz/d*push*(frozenB?0:frozenA?1:.5);
  }
 }
}
function advanceScreen(g,dt){
 if(!g.screen)return;
 const s=g.screen,h=g.players[0],r=g.players[1],d=g.players[5];s.age+=dt;s.hit=Math.max(0,s.hit-dt);
 if(s.stage==='set'&&(dist(r,s)<.30||s.age>1.20)){
  s.stage='hold';s.age=0;say(g,'SCREEN SET','Come around Knox and watch the help.','good');g.events.push('screen set');
 }
 if(s.stage==='hold'&&dist(d,r)<.92&&dist(h,r)<1.85&&s.hit<=0){s.hit=.53;g.events.push('screen contact');}
 if(s.stage==='hold'&&((h.z<s.z-.62&&Math.abs(h.x-s.x)>.42)||s.age>1.68)){
  s.stage='roll';s.age=0;
  say(g,g.coverage==='drop'?'BIG STAYS BACK':g.coverage==='show'?'BIG STEPS UP':'CORNER DEFENDER HELPS',
   g.coverage==='drop'?'Read the pull-up.':g.coverage==='show'?'Look for Knox on the roll.':'Look for Lane in the corner.');
  g.events.push('roll');
 }
}
function live(g,dt,input){
 advanceScreen(g,dt);
 const h=g.players[g.handler],s=g.screen;
 if(g.match)teamReads(g,RIM);
 const fake=h.pivotFake;
 if(g.match&&g.mode==='live'&&fake&&!g.charge&&fake.age>=.103&&!fake.read){
  fake.read=true;
  const contest=g.players.slice(5).filter(d=>d.jump<.03&&g.time>(d.lastFakeReact??-20)+1.55&&dist(d,h)<1.55)
   .sort((a,b)=>dist(a,h)-dist(b,h))[0];
  if(contest){
   const range=Math.max(.01,dist(contest,h)),facing=((h.x-contest.x)*Math.sin(contest.face)+(h.z-contest.z)*Math.cos(contest.face))/range;
   const exposed=clamp((1.41-range)/.68,0,1);
   if(facing>.32&&exposed>0&&g.rng()<.18+.53*exposed){
    contest.jump=.001;contest.vy=2.18;contest.guard=.39;contest.lastFakeReact=g.time;
    g.events.push('defender bites');
   }
  }
 }
 for(let i=0;i<(g.drill?1:5);i++){
  const p=g.players[i];
  if(i===g.handler&&g.mode==='live'){
   if(p.moveShot||p.finishFlow)continue;
   if(p.brake&&brakeTick(p,dt)){
    const yaw=Math.atan2(RIM.x-p.x,RIM.z-p.z);
    p.face=angle(p.face,yaw,1-Math.exp(-9*dt));continue;
   }
   if(g.charge){const c=g.charge,k=c.look.kind;const drive=k==='layup'||k==='dunk';seek(p,drive?RIM:p,dt,drive&&c.t<c.look.target-.05?(k==='dunk'?1.95:1.42):0,RIM);continue;}
   if(p.pivotFake){
    const f=p.pivotFake;
    if(len(p)>.035&&!f.anchor&&f.age<PIVOT_SETTLE)steer(p,0,0,dt,0,RIM);
    else{
     f.anchor??=pivotPlan(p);
     pivotStep(p,f.anchor,input.x,input.z,dt);
     // A player near the paint boundary can pivot, but not leave court.
     const beforeX=p.x,beforeZ=p.z;
     p.x=clamp(p.x,-7.04,7.04);p.z=clamp(p.z,-6.10,upper(p));
     f.anchor.x+=p.x-beforeX;f.anchor.z+=p.z-beforeZ;
    }
    continue;
   }
   const manual=deliberatelyMoving(input);
   const auto=i===0&&screenReady(g)&&s.stage==='hold'?{x:s.x+s.side*1.26,z:s.z-1.02}:null;
   if(!manual&&auto)seek(p,auto,dt,3.25,null,.98);
   else {
    const wave=p.cross>0?Math.sin(Math.PI*crossProgress(p))**2:0;
    const side=p.hand*wave*(manual?.25:.12);
    steer(p,input.x+Math.cos(p.face)*side,input.z-Math.sin(p.face)*side,dt,
     input.boost?(g.handler===0?4.62:5.0):3.77,manual?null:RIM,1,false,g.match&&!g.drill?g.players.slice(5):null,!!g.match);
   }
  }else if(i===g.handler&&g.mode==='pass'){steer(p,0,0,dt,3.0,RIM);}
  else if(i===1&&s){
   const aim=s.stage==='roll'?{x:s.side*.48,z:-4.38}:s;
   seek(p,aim,dt,s.stage==='roll'?4.55:4.65,s.stage==='roll'?null:h,1.8);
  }else if(g.match)seek(p,playerSpot(g,i,g.handler,RIM),dt,g.match.cut?.i===i?5.20:4.64,null,1.55);
  else seek(p,spot(i),dt,2.70,h,1.5);
 }
 const defensiveSlots=[];
 for(let i=5;!g.drill&&i<10;i++){
  const d=g.players[i],mark=g.players[i-5],on=i-5===g.handler;
  const read=g.match?readMatchup(d,mark,g.time,on):mark;
  const rz=RIM.z-read.z,rx=RIM.x-read.x,n=Math.hypot(rx,rz)||1;
  let aim={x:read.x+rx/n*(on?.95:.55),z:read.z+rz/n*(on?.95:.55)},speed=on?3.93:3.25;
  if(g.match){aim=defSpot(read,h,RIM,on,g.clock);d.handUp=on&&dist(h,RIM)<8.2;d.defRole=aim.kind;}
  if(g.match){
   speed=on?4.57:5.05;
   const help=g.match.help;
   if(help?.helper===i){aim=help.step;speed=4.92;}
   else if(help?.rotate===i){
    const open=g.players[help.open];
    aim=lerpSpot(aim,markTarget(open,0,false,RIM.z),.44);
   }
  }
  if(s&&s.stage!=='set'){
   if(i===5&&(s.hit>0||(s.stage==='roll'&&s.age<.60&&g.handler===0))){speed=1.18;aim={x:s.x-s.side*.63,z:s.z+.54};}
   if(i===6){
    if(g.coverage==='drop'&&g.handler!==1){aim={x:.50,z:-3.43};speed=3.2;}
    if(g.coverage==='show'&&g.handler===0){aim={x:h.x+.20*s.side,z:h.z-.78};speed=4.25;}
    if(g.coverage==='tag'&&g.handler===0){aim={x:h.x+.35*s.side,z:h.z-.88};speed=4.05;}
   }
   if(i===7&&g.coverage==='tag'&&g.handler!==2){aim={x:1.18,z:-3.83};speed=4.1;}
  }
  if(g.charge&&on&&dist(d,h)<1.75&&g.charge.t>.35){d.guard=.19;speed*=.48;}
  if(g.fouls&&on&&h.cross>.09&&h.cross<.24&&d.steal<=0&&dist(h,d)<.87&&
   g.time>=(g.match.nextCpuSwipe??0)){
   // A crossover is not an automatic foul opportunity. Give the CPU a
   // team-wide recovery window and only reach along a line to an exposed ball.
   const ball=ballAt(g),near=Math.hypot(ball.x-d.x,ball.z-d.z);
   const facing=(ball.x-d.x)*Math.sin(d.face)+(ball.z-d.z)*Math.cos(d.face);
   if(near>.18&&facing>near*.53&&inCatchReach(d,ball,{span:.65,top:1.35,low:.27})&&
    near<dist(h,d)-.08){
    g.match.nextCpuSwipe=g.time+7.5;d.steal=.47;d.guard=.19;
    g.events.push('forge swipe');
   }
  }
  if(g.match)aim=recoverFromCut(d,aim,dt);
  const gap=dist(d,mark);
  const gb=g.match?getBack(d,aim,h,RIM.z,on):{dest:aim,sprint:false};
  if(g.match)defensiveSlots.push({i,mark,on,aim:gb.dest,speed,gap,transition:gb.sprint,
   priority:on?0:g.match.help?.helper===i?1:g.match.help?.rotate===i?2:3});
  else seek(d,aim,dt,speed,h,1.35);
 }
 if(g.match){
  spaceDefense(defensiveSlots,g.players,COURT_MIRROR,dt);
  for(const e of defensiveSlots){
   const d=g.players[e.i];
   if(e.transition){sprintTo(d,e.aim,dt);continue;}
   const cover=e.gap<3.15;
   const speed=cover?closeoutSpeed(d,e.mark,e.aim.x-d.x,e.aim.z-d.z,e.speed):e.speed;
   seek(d,e.aim,dt,speed,e.on?e.mark:guardLook(d,e.mark,h),1.35,cover);
  }
 }
 if(g.mode==='live'&&checkMatchFoul(g,g.handler))return;
 separation(g,dt);
 if(g.pass){
  g.pass.t+=dt;
  if(g.pass.t>=g.pass.dur){
   if(g.match){
    const a=g.pass,ball=ballAt(g);
    g.match.lanes=lineup(0,a.to,g.match.lanes??lineup(0,a.from,null),a.from);
    g.players[a.to].controlCatch=receiveBall(g.players[a.to],ball);g.players[a.to].bounce=null;
   }else {const a=g.pass;g.players[a.to].controlCatch=receiveBall(g.players[a.to],ballAt(g));g.players[a.to].bounce=null;}
   g.handler=g.user=g.pass.to;g.pass=null;g.mode='live';g.events.push('catch');
   const seen=readShot(g);
   say(g,ROSTER[g.handler].toUpperCase(),seen.contest<.23?'OPEN LOOK':'DEFENDER RECOVERING',seen.contest<.23?'good':'');
  }
 }
 if(g.charge){
  const c=g.charge,p=g.players[c.i];c.t+=dt;
  if(!p.finishFlow&&!c.pull&&!c.lift&&c.t>=c.look.target-(c.look.kind==='dunk'?.28:.15)){c.lift=true;p.jump=.001;p.vy=c.look.kind==='dunk'?5.05:c.look.kind==='layup'?3.40:2.65;}
  const holdLimit=c.pull?c.pull.plan.releaseAt+.24:p.finishFlow?Math.min(c.look.target+.20,p.finishFlow.plan.landAt-.10):1.12;
  if((c.queuedAt!=null&&p.finishFlow&&c.t>=p.finishFlow.plan.liftAt+.055)||(c.autoFinish&&c.t>=c.look.target)||(c.pull?.releaseQueued&&c.t>=c.pull.plan.takeoffAt+.02)||c.t>=holdLimit)shootingUp(g);
 }
}
function finish(g,reason,copy){
 g.mode='over';g.last=reason;g.charge=null;say(g,reason,copy,'good');g.events.push('end');
}
function loosePass(g,b,v,from){
 g.loose={...b,vx:v.x,vy:v.y,vz:v.z,shooter:from,far:actualTeam(from)===1,
  reboundAge:0,passLoose:true,t:0};
 g.pass=null;g.match.inbound=null;g.mode='rebound';g.events.push('pass loose');
}
function chaser(g,q,team){let best=-1,bd=1e9;for(let i=team*5;i<team*5+5;i++){if(i===g.user)continue;const d=dist(g.players[i],q);if(d<bd){bd=d;best=i;}}return best;}
function reboundStart(g,f){
 const b=f.body;b.reboundAge=0;b.shooter=f.i;b.resetClock=!!(f.rim||g.match?.deadRebound);
 g.loose=b;g.flight=null;g.mode='rebound';g.events.push('live miss');say(g,'LIVE REBOUND','Move toward the bounce; tap Block to jump.','warn');
}
function rebound(g,dt,input){
 const b=g.loose;b.reboundAge+=dt;
 const impacts=g.match?stepFullCourtBall(b,dt,!!b.far,g.players):stepBall(b,dt,g.players);
 if(impacts.floor)g.events.push('floor bounce');
 if(impacts.rim)b.resetClock=true;
 if(impacts.leg!=null){b.lastTouch=impacts.leg;if(g.events.at(-1)!=='ball off legs')g.events.push('ball off legs');}
 if(g.match&&!b.resetClock){
  g.clock=Math.max(0,g.clock-dt);
  if(g.clock<=0){shotClockViolation(g,b);return;}
 }
 // Keep play live after a backboard carom; boundary crossings give real possession changes.
 if(Math.abs(b.x)>7.56||b.z<-6.63||b.z>(g.match?COURT_MIRROR+6.63:6.97)){
  g.events.push('out of bounds');
  if(g.match){
   const side=1-actualTeam(b.lastTouch??b.shooter),remaining=g.clock;
   matchInbound(g,side,{x:clamp(b.x,-7.48,7.48),y:b.y,z:clamp(b.z,-6.62,COURT_MIRROR+6.62)},!!b.far,'Out of bounds');
   if(side===actualTeam(b.shooter)){
    g.clock=b.resetClock?Math.max(14,remaining):remaining;
    g.match.inbound.restart=g.clock;
   }
  }else finish(g,'OUT OF BOUNDS','The miss left the court. Run the next rep.');return;
 }
 const slow=g.motionV6&&g.match&&!g.match.deadRebound&&b.reboundAge>.22&&b.y<.46&&Math.hypot(b.vx,b.vz)<1.55;
 const q=slow?{x:clamp(b.x,-REBOUND_EDGE.x,REBOUND_EDGE.x),z:clamp(b.z,-REBOUND_EDGE.z,COURT_MIRROR+REBOUND_EDGE.z)}:
  {x:clamp(b.x+b.vx*.29,-6.95,6.95),z:clamp(b.z+b.vz*.29,-6.02,g.match?COURT_MIRROR+6.02:6.35)};
 // Follow the actual ball on a slow scoop. At most one player per side
 // can enter the inbounds apron band; they still collide with players.
 const collectors=slow?[0,1].map(team=>{
  let distance=Infinity,index=-1;
  for(let i=team*5;i<team*5+5;i++){
   const p=g.players[i],d=dist(p,b);
   if(!p.finishFlow&&p.jump<.08&&d<distance){distance=d;index=i;}
  }
  return index;
 }):[];
 const roles=g.match&&!g.match.deadRebound&&!b.passLoose?
  b.roles=reboundRoles(b.roles,g.players,q,g.time,g.user,actualTeam(b.shooter)):null;
 const rim=b.far?FAR_RIM:RIM;
 for(let i=0;i<10;i++){
  const p=g.players[i],off=actualTeam(i)===0;
  if(p.finishFlow)continue;
  const scoop=collectors.includes(i);
  const scoopD=scoop?dist(p,b):0,scoopAhead=scoop?(b.x-p.x)*Math.sin(p.face)+(b.z-p.z)*Math.cos(p.face):0;
  const canPrepare=scoop&&scoopD<.88&&(scoopD<.15||scoopAhead>.55*scoopD);
  p.scoopPrep=clamp((p.scoopPrep??0)+(canPrepare?dt/.195:-dt/.14),0,1);
  if(scoop&&(Math.abs(q.x)>7.04||q.z< -6.10||q.z>COURT_MIRROR+6.10)&&dist(p,q)<1.8)p.reboundEdge=true;
  if(i===g.user&&Math.hypot(input.x,input.z)>.11){steer(p,input.x,input.z,dt,input.boost?5.1:4.25,slow?b:q);continue;}
  const wait=g.match?.deadReboundSpots?.[i];
  if(wait&&!wait.lane){advanceAtLine(p,wait,b,dt,2.98);continue;}
  if(scoop){
   if(scoopD<.40||scoopAhead<.24*scoopD)steer(p,0,0,dt,0,b,1,true);else seek(p,q,dt,3.43,b,2.4,true);
   continue;
  }
  const big=i===1||i===6, wing=i===2||i===7, far=i===4||i===9;
  // Round 16: once the ball is on the floor (or loose a while) the closest player of each team goes and gets it.
  const chase=(b.falls>0||b.reboundAge>.9)&&chaser(g,q,actualTeam(i))===i;
  const aim=chase?q:roles?reboundDestination(roles,p,i,q,rim):big||b.reboundAge>1.22?q:{x:q.x+(wing?1.25:-1.25)*(off?1:-1),z:q.z+(far?2.8:off?.58:-.48)};
  seek(p,aim,dt,chase?4.9:aim.crash||!roles&&big?4.45:3.22,chase||aim.crash||!roles?q:null,chase?2:1.5);
  if((!roles||aim.crash)&&i!==g.user&&b.vy<-.8&&b.y<3.0&&b.y>1.95&&p.jump<.018&&dist(p,q)<.93){p.jump=.001;p.vy=3.08;}
 }
 separation(g,dt);
 const reachable=g.players.map((p,i)=>({p,i,d:dist(p,b),reach:1.98+p.jump+((i===1||i===6)?.20:0)}))
  .filter(u=>b.reboundAge>.035&&inCatchReach(u.p,b,{span:b.y<.62?.45:.68,top:u.reach-u.p.jump,low:0})
  &&(b.vy<.2||b.y<.52)&&(b.y>.60||Math.hypot(b.vx,b.vz)<4.1))
 .filter(({p,d})=>!slow||p.scoopPrep>=.96&&!p.finishFlow&&(d<.15||(b.x-p.x)*Math.sin(p.face)+(b.z-p.z)*Math.cos(p.face)>.45*d))
 .sort((a,c)=>(a.d-a.p.jump*.60)-(c.d-c.p.jump*.60));
 // The non-v6 drills and free-throw lane use their original baseline recovery.
 if((!g.motionV6||!g.match||g.match.deadRebound)&&!reachable.length&&b.reboundAge>1.1&&b.y<.45&&Math.hypot(b.vx,b.vz)<1.6){
  const n=g.players.map((p,i)=>({p,i,d:dist(p,b)})).filter(u=>u.d<1.05&&!u.p.finishFlow).sort((a,c)=>a.d-c.d)[0];
  if(n)reachable.push(n);
 }
 if(reachable.length){
  const best=reachable[0];
  const recovery=slow?'floor scoop':b.y<.70?'scoop':'rebound';
  const v={x:b.vx,y:b.vy,z:b.vz};
  if(g.match){
   const team=actualTeam(best.i), same=team===actualTeam(b.shooter);
   possession(g,team,best.i,same?(b.resetClock?Math.max(14,g.clock):g.clock):24,b,null,v,recovery);
   g.events.push(same?'offensive rebound':'defensive rebound');
   say(g,same?'SECOND CHANCE':team?'FORGE REBOUND':'VOLT REBOUND',team?'Sprint back. Forge is pushing the other way.':'Push upcourt with the ball.','good');
   return;
  }
  best.p.controlCatch=receiveBall(best.p,b,v,recovery);best.p.bounce=null;
  g.handler=best.i;g.team=actualTeam(best.i);g.loose=null;
  if(g.team===0){
   g.mode='live';g.user=best.i;g.clock=14;g.screen=null;g.events.push('offensive rebound');
   say(g,'SECOND CHANCE',ROSTER[best.i]+' grabbed it. Shot clock resets to 14.','good');
  }else{
   g.mode='transition';g.startBreak=g.time;g.events.push('defensive rebound');say(g,'FORGE REBOUND','Sprint back and try to stop the break.','warn');
  }
 }
}
function defend(g,dt,input){
 const ball=g.players[5], u=g.players[g.user];g.defendAge+=dt;
 steer(u,input.x,input.z,dt,input.boost?5.8:4.12,ball);
 if(u.steal>.12&&dist(u,ball)<.86&&inCatchReach(u,ballAt(g),{span:.71,low:.12})){
  u.controlCatch=receiveBall(u,ballAt(g),null,'steal');u.bounce=null;
  g.team=0;g.mode='live';g.handler=g.user;g.screen=null;g.clock=24;
  g.events.push('steal');say(g,'STEAL','You have the ball.','good');return;
 }
 const gather=g.defendAge>=1.26;
 seek(ball,gather?{x:ball.x,z:ball.z}:{x:1.18,z:-3.24},dt,2.1,RIM);
 for(let i=0;i<10;i++)if(i!==5&&i!==g.user){const p=g.players[i],base=squad[i];seek(p,{x:base[0],z:base[1]},dt,2.0,ball);}
 separation(g,dt);
 updateBounce(ball,dt,g.motionV6);
 if(g.defendAge>=1.26&&g.defendAge<1.26+dt){ball.action={kind:'layup',age:0,released:false,releaseTime:.48};g.events.push('forge gather');say(g,'FORGE GATHERS','Jump now to contest at the rim.');}
 if(g.defendAge>=1.73){
  const look=readShot(g,5), start={x:ball.x,y:2.23,z:ball.z-.29}, end={...RIM};
  ball.jump=.001;ball.vy=2.47;ball.follow=.51;ball.action={kind:'layup',age:0,released:true,releaseTime:.47};
  g.flight={i:5,t:0,dur:.68,start,end,look,green:false,body:launchBall(start,end,.68),contact:false,scoredAt:null};
  g.mode='shot';g.events.push('forge shot');
 }
}
function matchDefense(g,dt,input){
 const m=g.match,b=g.players[g.handler],u=g.players[g.user];m.age+=dt;
 g.clock=Math.max(0,g.clock-dt);
 if(g.clock<=0){if(m.pendingFoul)settleFoul(g,m.pendingFoul,false);else shotClockViolation(g);return;}
 steer(u,input.x,input.z,dt,input.boost?5.8:closeoutSpeed(u,b,input.x,input.z,4.19),b,1,!input.boost&&dist(u,b)<4.1);
 if(checkMatchFoul(g,g.handler,g.user))return;
 if(!g.charge&&u.steal>.12&&dist(u,b)<.77&&inCatchReach(u,ballAt(g),{span:.71,low:.12})){
  const last=ballAt(g);possession(g,0,g.user,24,last,null,null,'steal');
  g.events.push('steal');say(g,'STEAL','Push the other way.','good');return;
 }
 // Pick an approach from the space ahead. Commit through the gather rather than zigzagging every frame.
 if(m.attackLane==null){
  const pressure=x=>g.players.slice(0,5).reduce((n,p)=>{
   const ahead=p.z-b.z;if(ahead<-.8||ahead>9)return n;
   return n+Math.max(0,1-Math.abs(p.x-x)/3.15)*Math.max(.25,1-ahead/10);
  },0)+.065*Math.abs(b.x-x);
  m.attackLane=[-2.32,0,2.32].reduce((best,x)=>pressure(x)<pressure(best)?x:best,0);
 }
 const rim=FAR_RIM,range=dist(b,rim);
 if(m.catchAge!==null&&m.catchAge!==undefined)m.catchAge+=dt;
 teamReads(g,rim);
 // Round 14: freelance actions (ball screens, hand-offs, give-and-go, swings) on top of the drive/kick reads.
 const play=offenseTick(g,rim,1);
 if(play.pass!=null&&!g.charge&&passTeammate(g,play.pass))return;
 if(!g.charge){
  const lane=lerpSpot({x:0,z:rim.z-1.04},{x:m.attackLane,z:rim.z-1.04},clamp((range-1.7)/4.4,0,1));
  const gap=guardGap(g.players,1,b),fromCatch=m.catchAge!=null&&m.catchAge<.64;
  const read=readShot(g,g.handler);
  const spotUp=fromCatch&&m.catchAge>.16&&range>2.35&&range<7.35&&read.contest<.27&&gap>1.38;
  if(!fromCatch&&range<4.4&&range>1.35&&g.clock>3.2&&(m.kicks??0)<2&&
   (gap<1.27||m.help&&dist(g.players[m.help.helper],b)<1.7)){
   const outlet=bestOutlet(g.players,1,g.handler,rim,true);
   if(outlet!=null&&passTeammate(g,outlet))return;
  }
  if(!fromCatch&&!b.controlCatch&&b.jump<.05&&!b.pivotFake){
   const near=Math.min(...g.players.slice(0,5).map(d=>dist(d,b)));
   if(near<1.35&&g.rng()<dt*.9){const k=cpuMovePick(g,b,near,range,g.rng);if(k)beginMove(g,b,k,g.rng()<.5?-1:1);}
  }
  if(fromCatch&&m.catchAge<.33)steer(b,0,0,dt,0,rim);
  else seek(b,play.handlerAim&&range>2.6?play.handlerAim:lane,dt,range>5.5?5.08:3.68,range<2.65?rim:null,1.08,false,g.players.slice(0,5));
  if(!b.controlCatch)updateBounce(b,dt,g.motionV6);
  if(range<1.84||g.clock<1.0||spotUp){
   const look={...read,kind:range<2.35?'layup':'jumper',target:range<2.35?.53:.63};
   const start=ballAt(g);
   if(look.kind==='layup'){
    const plan=planFinish(b,look,rim);
    b.finishFlow={plan,age:0,sample:finishSample(plan,0)};
   }
   const linkedJumper=!!(g.motionV6&&look.kind==='jumper');
   const inside=toLocal(b,start);
   const dribble=linkedJumper?{sourceLocal:inside,oldY:start.y,bounce:{...(b.bounce??{time:g.time,cycle:restCycle})},held:!!b.controlCatch,cross:0,crossPlan:null}:null;
   b.action={kind:look.kind,age:0,released:false,releaseTime:look.target,motionHand:linkedJumper?b.hand:null};
   g.charge={i:g.handler,t:0,look,poseStart:start,linkedJumper,dribble};
   g.events.push('forge gather');say(g,'FORGE GATHERS','Get into the release lane and block.');
  }
 }else{
  const c=g.charge;c.t+=dt;
  if(c.look.kind==='jumper'&&c.t>c.look.target-.18&&!c.lift){c.lift=true;b.jump=.001;b.vy=2.85;}
  if(c.t>=c.look.target){
   const start=ballAt(g),contest=readShot(g,g.handler).contest;
   const miss=g.rng()<clamp((c.look.kind==='jumper'?.36:.24)+contest*.33,0,.82);
   const end={...rim,x:miss?(g.rng()<.5?-.29:.29):0};
   b.action={kind:c.look.kind,age:0,released:true,releaseTime:c.t,motionHand:c.linkedJumper?b.hand:null,motionRelease:c.linkedJumper?{ball:start,yaw:b.face}:null};b.follow=.51;
   const arc=c.look.kind==='jumper'?.91:.74;
   g.flight={i:g.handler,t:0,dur:arc,start,end,look:c.look,motionLinked:!!c.linkedJumper,green:false,body:launchBall(start,end,arc),contact:false,scoredAt:null,far:true};
   g.charge=null;g.mode='shot';g.events.push('forge shot');
  }
 }
 // Hold the same matchups across the break instead of re-picking them each step.
 if(!m.marks){
  const volt=Array.from({length:5},(_,i)=>i).filter(i=>i!==g.user).sort((i,j)=>dist(g.players[i],b)-dist(g.players[j],b));
  m.marks=Object.fromEntries([g.user,...volt].map((i,j)=>[i,5+(g.handler-5+j)%5]));
 }
 let contest=-1,near=1.50;
 if(g.charge&&g.charge.t>.20)for(let i=0;i<5;i++)if(i!==g.user&&dist(g.players[i],b)<near){near=dist(g.players[i],b);contest=i;}
 const defensiveSlots=[];
 for(let i=0;i<10;i++)if(i!==g.handler&&i!==g.user){
  const p=g.players[i];
  if(i>=5){const called=play.spots[i];let sp=called??playerSpot(g,i,g.handler,rim);
   // Round 21: off-ball CPU offense spaces the floor (NBA ~4-5 m between perimeter players) unless its spot is a
   // deliberate screen/hand-off spot right at the ball (< 1.4 m); this also pulls their defenders out of the pile.
   const H=g.players[g.handler],hd=Math.hypot(sp.x-H.x,sp.z-H.z);
   if(!called&&hd>1.4&&hd<3.2){const k=3.2/hd;sp={...sp,x:H.x+(sp.x-H.x)*k,z:H.z+(sp.z-H.z)*k};}
   seek(p,sp,dt,5.45,null,1.62);}
  else {
   const mark=g.players[m.marks[i]],on=m.marks[i]===g.handler;
   const read=readMatchup(p,mark,g.time,on);
   const lane=on?read:lerpSpot(read,laneTarget(m.marks[i],g.handler,1,b,m.lanes),.23);
   const main=defSpot(on?read:lane,b,rim,on,g.clock),gap=dist(p,mark);p.handUp=on&&dist(b,rim)<8.2;p.defRole=main.kind;
   let dest=m.help?.helper===i?m.help.step:m.help?.rotate===i?lerpSpot(main,markTarget(g.players[m.help.open],1,false,rim.z),.44):main;
   if(i===contest)p.guard=Math.max(p.guard,.15);
   const gb=getBack(p,dest,b,rim.z,on);
   defensiveSlots.push({i,mark,on,aim:gb.dest,gap,transition:gb.sprint,
    priority:on?0:m.help?.helper===i?1:m.help?.rotate===i?2:3});
  }
 }
 // Keep the human’s coverage lane under their thumb, but stagger CPU
 // support targets off it if they are already in the half court.
 if(dist(u,b)<4.1)defensiveSlots.push({i:g.user,aim:{x:u.x,z:u.z},priority:0});
 spaceDefense(defensiveSlots,g.players,COURT_MIRROR,dt);
 for(const e of defensiveSlots){
  if(e.i===g.user)continue;
  const p=g.players[e.i],cover=e.gap<2.85;
  if(e.transition){sprintTo(p,e.aim,dt);continue;}
  seek(p,e.aim,dt,cover?closeoutSpeed(p,e.mark,e.aim.x-p.x,e.aim.z-p.z,5.7):5.7,
   cover?(e.on?e.mark:guardLook(p,e.mark,b)):null,1.55,cover);
 }
 separation(g,dt);
}
function transition(g,dt,input){
 const ball=g.players[g.handler],sprint=5.04;
 steer(ball,(2.2-ball.x)*.6,1,dt,sprint);
 for(let i=0;i<10;i++)if(i!==g.handler){
  const p=g.players[i],lane=(i%5-2)*2.55;
  if(i===g.user&&Math.hypot(input.x,input.z)>.12)steer(p,input.x,input.z,dt,input.boost?5.8:4.12,ball);
  else seek(p,{x:lane,z:Math.min(6.65,ball.z+(i<5?1.75:1.12))},dt,i<5?4.58:5.2,null,1.45);
 }
 separation(g,dt);
 const u=g.players[g.user];
 if(u.steal>.06&&dist(u,ball)<.58){
  g.handler=g.user;g.team=0;g.events.push('transition stop');
  finish(g,'BREAK STOPPED','You got back and knocked the ball loose.');
 }else if(ball.z>=6.4||g.time-g.startBreak>3.25){
  finish(g,'FORGE OUTLET','The defense cleared the glass and crossed midcourt.');
 }
}
function advanceFinish(p,dt){
 const m=p.finishFlow,prior=m.sample;
 m.age+=dt;const q=m.sample=finishSample(m.plan,m.age);
 const [dx,dz]=contactMotion(p,q.x-prior.x,q.z-prior.z);
 p.x=clamp(p.x+dx,-7.04,7.04);p.z=clamp(p.z+dz,-6.10,upper(p));
 p.vx=q.vx;p.vz=q.vz;p.jump=q.height;p.vy=q.vy;p.face=q.face;
 if(q.done)p.finishFlow=null;
}
function advanceMovingShot(p,dt){
 const m=p.moveShot;if(!m)return;
 m.age+=dt;m.foot.age=m.age;
 const q=sampleMovingPullup(m.plan,m.age);
 const [dx,dz]=contactMotion(p,q.x-m.px,q.z-m.pz);
 p.x=clamp(p.x+dx,-7.04,7.04);p.z=clamp(p.z+dz,-6.10,upper(p));
 m.px=q.x;m.pz=q.z;m.sample=q;
 p.vx=q.vx;p.vz=q.vz;p.jump=q.lift;p.vy=q.vy;
 p.face=angle(p.face,Math.atan2(RIM.x-p.x,RIM.z-p.z),1-Math.exp(-(m.age<m.plan.plantAt?8.7:15.5)*dt));
 if(q.done)p.moveShot=null;
}
export function tick(g,dt,input={x:0,z:0,boost:false}){
 calmSeek=!!g.match&&(g.mode==='live'||g.mode==='match defense');
 SPACE=calmSeek&&!g.drill?g:null;
 if(g.mode==='over'||g.mode==='period break')return;
 const expired=advanceGameClock(g,dt);
 if(expired&&g.mode!=='shot'){
  if(g.match?.pendingFoul)settleFoul(g,g.match.pendingFoul,false);else periodEnds(g);return;
 }
 g.time+=dt;
 for(const [pi,p] of g.players.entries()){
  p.ctl=pi===g.user;
  p.liveTorso=!!(g.match&&!g.drill); // same body physics in both motion-comparison views
  p.sprintIntent=pi===g.handler&&p.ctl&&g.mode==='live'&&!!input.boost&&deliberatelyMoving(input);
  if(p.reboundEdge&&Math.abs(p.x)<=7.04&&p.z>=-6.10&&p.z<=COURT_MIRROR+6.10)p.reboundEdge=false;
  if(g.mode!=='rebound'&&p.scoopPrep>0)p.scoopPrep=Math.max(0,p.scoopPrep-dt/.14);
  if(g.match)settleContact(p,dt);
  if(p.pivotFake)p.pivotFake.age=Math.min(.85,p.pivotFake.age+dt);
  if(p.passPose){p.passPose.age+=dt;if(p.passPose.age>.46)p.passPose=null;}
  if(p.controlCatch){
   p.controlCatch.age+=dt;
   if(!p.bounce){
    if(g.motionV6)updateBounce(p,0,true);
    else p.bounce={time:0,cycle:dribbleCycle(mix(1.00,.74,clamp(len(p)/4.6,0,1))),impacts:0};
   }
   if(p.controlCatch.age>=catchDuration(p.controlCatch))p.controlCatch=null;
  }
  if(p.brake){p.brake.age+=dt;if(p.brake.age>.57)p.brake=null;}
  if(p.action){p.action.age+=dt;if(p.action.released&&p.action.age>.95)p.action=null;}
  const previousCross=p.cross;
  p.cross=Math.max(0,previousCross-dt);
  if(!p.cross){
   if(previousCross>0&&pi===g.handler&&p.crossPlan?.exitCycle){
    p.bounce={time:0,cycle:p.crossPlan.exitCycle,impacts:(p.bounce?.impacts??0)};
   }
   p.crossKind=null;p.crossDur=0;
  }
  if(p.stumble>0)p.stumble=Math.max(0,p.stumble-dt);if(p.moveCd>0)p.moveCd=Math.max(0,p.moveCd-dt);
  if(p.move){if(pi!==g.handler||!['live','match defense'].includes(g.mode)||g.charge)p.move=null;else moveTick(g,p,dt,g.players.filter((o,j)=>(j<5)!==(pi<5)),g.rng);}
  p.guard=Math.max(0,p.guard-dt);p.follow=Math.max(0,p.follow-dt);p.steal=Math.max(0,p.steal-dt);
  if(p.moveShot)advanceMovingShot(p,dt);
  else if(p.finishFlow)advanceFinish(p,dt);
  else if(p.hang>0){p.hang-=dt;p.vy=0;} // round 18: dunker hangs on the rim
  else if(p.jump>0){const jd=dt*JUMP_TIME;p.jump=Math.max(0,p.jump+p.vy*jd);p.vy-=13.6*jd;if(!p.jump)p.vy=0;}
 }
 if(g.match?.freeThrows){freeThrowTick(g,dt);return;}
 if(g.mode==='tip'){tipTick(g,dt);return;}
 if(g.mode==='shot'){
  const f=g.flight;f.t+=dt;
  if(actualTeam(f.i)===1&&!f.blocked){
   const u=g.players[g.user];
   if(u.jump>.09&&u.guard>0&&dist(u,f.body)<.99&&f.body.y<2.54+u.jump&&f.body.vy>0&&blockDeflection(f.body,u)){
    f.blocked=true;f.body.lastTouch=g.user;
    g.events.push('block');say(g,'BLOCK','The ball is live.','good');
   }
   steer(u,input.x,input.z,dt,input.boost?5.8:4.12,g.players[f.i]);
  }
  if(!f.blocked&&!f.scored&&f.t<.164)checkMatchFoul(g,f.i);
  const impact=g.match?stepFullCourtBall(f.body,dt,!!f.far):stepBall(f.body,dt);
  if(impact.rim)f.rim=true;
  if(g.match&&!f.rim&&!f.scored)g.clock=Math.max(0,g.clock-dt);
  if((impact.rim||impact.board)&&!f.contact){f.contact=true;g.events.push(impact.rim?'rim collision':'glass collision');}
  if(impact.score){
   f.made=true;f.scoredAt=f.t;
   if(!f.scored){g.score[actualTeam(f.i)]+=f.look.value;g.events.push('make');f.scored=true;
    if(noteFieldGoal(g,f.i))say(g,"HE’S ON FIRE!",ROSTER[f.i]+' · 3 straight field goals','good');
    else say(g,f.green?'GREEN · +'+f.look.value:'BUCKET · +'+f.look.value,'Clean make.','good');}
  }
  for(let i=0;i<10;i++){
   const p=g.players[i];
   if(i===f.i){if(!p.moveShot&&!p.finishFlow&&actualTeam(f.i)===0)steer(p,input.x??0,input.z??0,dt,input.boost?4.62:3.77,RIM);}
   else if(g.match&&i===g.user&&actualTeam(f.i)===0)steer(p,input.x,input.z,dt,input.boost?5.1:4.15);
   else if(g.match&&i!==g.user){
    const team=actualTeam(f.i),rim=f.far?FAR_RIM:RIM,dir=team===0?-1:1;
    const crash=i%5===1||i%5===3, s=i%5===1?1:-1;
    if(actualTeam(i)!==team&&f.t>.35){
     // Round 10a: defenders find their man and box out (between him and the rim, facing him).
     const marks=assignments(g),own=team===0?i-5:marks[i],man=g.players[own];
     if(man&&own!==f.i){const bo=boxOutSpot(man,rim);seek(p,bo,dt,3.6,man,1.5,true);continue;}
    }
    // Keep wings out of the lane during the shot; only the frontcourt crashes.
    const aim=crash?{x:1.34*s+(actualTeam(i)===team?.45:0),z:rim.z-dir*(actualTeam(i)===team?1.48:2.28)}
      :{x:clamp(p.x,-6,6),z:rim.z-dir*(5.25+i%5*.90)};
    seek(p,aim,dt,crash?3.4:3.05,dist(p,aim)<1.4?rim:null,1.35);
   }else if(i!==g.user||actualTeam(f.i)===0)seek(p,{x:p.x*.96,z:f.far?Math.max(COURT_MIRROR+2.9,p.z+.16):Math.min(-2.9,p.z-.16)},dt,2.42,f.far?FAR_RIM:RIM,.75);
  }
  const resolved=f.scored||f.t>2.2||f.body.y<RIM.y-.185&&f.body.vy<0&&f.t>.23;
  if(resolved&&!f.scored&&!g.match?.pendingFoul)noteFieldMiss(g,f.i);
  if(g.match?.pendingFoul&&resolved&&(!f.scored||f.t-f.scoredAt>.29)){
   settleFoul(g,g.match.pendingFoul,!!f.scored);return;
  }
  if(g.period?.horn&&!g.match?.pendingFoul&&resolved){
   periodEnds(g);return;
  }
  if(g.match&&resolved&&!f.rim&&!f.scored&&g.clock<=0){shotClockViolation(g,f.body);return;}
  if(g.match)separation(g,dt);
  if(g.match&&f.scored&&f.t-f.scoredAt>.41&&!g.players[f.i].finishFlow&&!g.players[f.i].moveShot){
   matchInbound(g,1-actualTeam(f.i),{x:f.body.x,y:f.body.y,z:f.body.z},!!f.far,'Made basket');return;
  }
  if(!g.match&&f.scored&&f.t-f.scoredAt>(g.drill?.chain?.86:.42)&&!g.players[f.i].finishFlow)finish(g,actualTeam(f.i)===1?'FORGE SCORES':f.green?'GREEN · +'+f.look.value:'BUCKET · +'+f.look.value,actualTeam(f.i)===1?'Get to the release lane and time your block.':'Run it again against another coverage.');
  else if(!f.scored&&((f.body.y<RIM.y-.185&&f.body.vy<0&&f.t>.23)||f.t>2.2)){if(g.drill)finish(g,'OFF THE RIM','Run the benchmark again, or try the stop yourself.');else reboundStart(g,f);}
  return;
 }
 if(g.mode==='team pass'){
  g.clock=Math.max(0,g.clock-dt);
  if(g.clock<=0){shotClockViolation(g);return;}
  teamMotion(g,dt,input);return;
 }
 if(g.mode==='inbound'){inboundTick(g,dt,input);return;}
 if(g.mode==='match defense'){matchDefense(g,dt,input);return;}
 if(g.mode==='defend'){defend(g,dt,input);return;}
 if(g.mode==='rebound'){rebound(g,dt,input);return;}
 if(g.mode==='transition'){transition(g,dt,input);return;}
 g.clock=Math.max(0,g.clock-dt);
 if(g.clock<=0){if(g.match?.pendingFoul){settleFoul(g,g.match.pendingFoul,false);return;}if(g.match)shotClockViolation(g);else finish(g,'SHOT CLOCK','Look for an open lane or shoot before the clock runs out.');return;}
 routeCross(g);
 routeFinish(g);
 live(g,dt,input);
 if(g.mode==='live'&&!g.charge&&!g.players[g.handler].controlCatch&&!g.players[g.handler].pivotFake)updateBounce(g.players[g.handler],dt,g.motionV6);
}
