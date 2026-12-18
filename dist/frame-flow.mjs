import {sampleMovingPullup} from './moving-pullup.mjs';
import {finishSample} from './finish-flow.mjs';
// Fixed-step game clock and independent presentation state. Low refresh
// must not put the ball, player, and camera on different clocks.
export const MAX_WALL_SLICE=.112;
export const frameDelta=(last,now)=>last?Math.min(MAX_WALL_SLICE,Math.max(0,(now-last)/1000)):0;
const get=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>Number.isFinite(a)&&Number.isFinite(b)?get(a,b,t):b;
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
export function captureFrame(g,b,previous=null){
 const s=previous??{actors:g.players.map(()=>({})),ball:{}};
 s.mode=g.mode;s.time=g.time;s.handler=g.handler;s.charge=g.charge;s.chargeAge=g.charge?.t;
 for(let i=0;i<g.players.length;i++){
  const p=g.players[i],q=s.actors[i];
  q.x=p.x;q.z=p.z;q.jump=p.jump;q.face=p.face;q.vx=p.vx;q.vy=p.vy;q.vz=p.vz;
  q.cross=p.cross;q.crossPlan=p.crossPlan;
  q.brake=p.brake;q.brakeAge=p.brake?.age;
  q.pull=p.moveShot;q.pullAge=p.moveShot?.age;
  q.finish=p.finishFlow;q.finishAge=p.finishFlow?.age;
  q.pass=p.passPose;q.passAge=p.passPose?.age;
  q.action=p.action;q.actionAge=p.action?.age;
  q.scoopPrep=p.scoopPrep;q.scoop=p.controlCatch;q.scoopAge=p.controlCatch?.age;
 }
 s.ball.x=b.x;s.ball.y=b.y;s.ball.z=b.z;
 return s;
}
export function presentFrame(g,ball,prior,alpha){
 if(!prior)return {g,ball};
 const seam=g.mode!==prior.mode||g.handler!==prior.handler;
 // A live catch or release changes ownership, not the clock. Keep the same
 // subframe blend when motion stays continuous. Snap only on a genuine cut.
 if(g.time<prior.time||seam&&(g.time===prior.time||['tip','period break','over','free throw setup'].includes(g.mode)))return {g,ball};
 const t=Math.max(0,Math.min(1,alpha));
 const players=g.players.map((p,i)=>{
  const s=prior.actors[i];if(!s||Math.hypot(p.x-s.x,p.z-s.z)>1)return p;
  const action=p.action&&s.action===p.action?{...p.action,sourceAction:p.action,age:get(s.actionAge,p.action.age,t)}:p.action;
  const same=(old,current)=>current&&old===current;
  const brake=same(s.brake,p.brake)?{...p.brake,sourceBrake:p.brake,age:blend(s.brakeAge,p.brake.age,t)}:p.brake;
  let moveShot=p.moveShot,finishFlow=p.finishFlow;
  if(same(s.pull,moveShot)){
   const age=blend(s.pullAge,moveShot.age,t);
   moveShot={...moveShot,age,sample:sampleMovingPullup(moveShot.plan,age),
    foot:{...moveShot.foot,sourceBrake:moveShot.foot,age}};
  }
  if(same(s.finish,finishFlow)){
   const age=blend(s.finishAge,finishFlow.age,t);
   finishFlow={...finishFlow,sourceFinish:finishFlow,age,sample:finishSample(finishFlow.plan,age)};
  }
  const controlCatch=p.controlCatch?.kind==='floor scoop'&&same(s.scoop,p.controlCatch)?{...p.controlCatch,age:blend(s.scoopAge,p.controlCatch.age,t)}:p.controlCatch;
  const passPose=same(s.pass,p.passPose)?{...p.passPose,age:blend(s.passAge,p.passPose.age,t)}:p.passPose;
  return {...p,x:get(s.x,p.x,t),z:get(s.z,p.z,t),jump:get(s.jump,p.jump,t),face:angle(s.face,p.face,t),action,
   vx:blend(s.vx,p.vx,t),vy:blend(s.vy,p.vy,t),vz:blend(s.vz,p.vz,t),
   cross:p.crossPlan&&s.crossPlan===p.crossPlan&&p.cross>0?blend(s.cross,p.cross,t):p.cross,
   brake,moveShot,finishFlow,passPose,controlCatch,scoopPrep:blend(s.scoopPrep,p.scoopPrep,t)};
 });
 const c=g.charge,charge=c&&c===prior.charge?{...c,t:blend(prior.chargeAge,c.t,t),pull:c.pull===g.players[c.i]?.moveShot?players[c.i]?.moveShot:c.pull}:c;
 const b=prior.ball;
 return {g:{...g,time:get(prior.time,g.time,t),players,charge},ball:Math.hypot(b.x-ball.x,b.y-ball.y,b.z-ball.z)>1?ball:{
  x:get(b.x,ball.x,t),y:get(b.y,ball.y,t),z:get(b.z,ball.z,t)}};
}

// Separate stable cadence from recurring missed frames, and keep the
// existing backoff when recovering detail puts the frame rate under load.
export function makeBudget(){return {level:0,elapsed:0,gaps:[],good:0,wait:3,recent:0};}
export function resetBudgetWindow(s){s.elapsed=0;s.gaps.length=0;s.good=0;}
export function observeFrame(s,ms){
 if(!Number.isFinite(ms)||ms<1)return false;
 if(ms>250){resetBudgetWindow(s);return false;}
 s.elapsed+=ms;s.gaps.push(ms);
 if(s.elapsed<1050)return false;
 const gaps=s.gaps.sort((a,b)=>a-b);
 const at=p=>gaps[Math.floor((gaps.length-1)*p)];
 const base=at(.25),median=at(.5);
 let lost=0,misses=0;
 for(const gap of gaps)if(gap>base*1.5&&gap>base+5){lost+=gap-base;misses++;}
 const missed=lost/s.elapsed,before=s.level;
 if(median>40||(misses>=3&&missed>.11)){
  if(s.recent>0)s.wait=Math.min(24,s.wait*2);
  s.recent=0;s.good=0;s.level=Math.min(3,s.level+1);
 } else {
  if(s.recent>0)s.recent--;
  if(median<=37&&missed<.05&&s.level>0){
   if(++s.good>=(median<24?5:s.wait)){s.level--;s.good=0;s.recent=3;}
  }else s.good=0;
 }
 s.elapsed=0;gaps.length=0;
 return before!==s.level;
}
