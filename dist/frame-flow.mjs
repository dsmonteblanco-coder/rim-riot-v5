// Fixed-step game clock and independent presentation state. Low refresh
// must not put the ball, player, and camera on different clocks.
export const MAX_WALL_SLICE=.112;
export const frameDelta=(last,now)=>last?Math.min(MAX_WALL_SLICE,Math.max(0,(now-last)/1000)):0;
const get=(a,b,t)=>a+(b-a)*t;
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
export function captureFrame(g,b,previous=null){
 const s=previous??{actors:g.players.map(()=>({})),ball:{}};
 s.mode=g.mode;s.time=g.time;s.handler=g.handler;
 for(let i=0;i<g.players.length;i++){
  const p=g.players[i],q=s.actors[i];
  q.x=p.x;q.z=p.z;q.jump=p.jump;q.face=p.face;
  q.action=p.action;q.actionAge=p.action?.age;
 }
 s.ball.x=b.x;s.ball.y=b.y;s.ball.z=b.z;
 return s;
}
export function presentFrame(g,ball,prior,alpha){
 if(!prior)return {g,ball};
 const seam=g.mode!==prior.mode||g.handler!==prior.handler;
 // A live catch or release changes ownership, not the clock. Keep the same
 // subframe blend when motion stays continuous. Snap only on a genuine cut.
 if(seam&&(!(g.time>prior.time)||g.mode==='tip'||g.mode==='period break'||g.mode==='over'||g.mode==='free throw setup'))return {g,ball};
 const t=Math.max(0,Math.min(1,alpha));
 const players=g.players.map((p,i)=>{
  const s=prior.actors[i];if(!s||Math.hypot(p.x-s.x,p.z-s.z)>1)return p;
  const action=p.action&&s.action===p.action?{...p.action,sourceAction:p.action,age:get(s.actionAge,p.action.age,t)}:p.action;
  return {...p,x:get(s.x,p.x,t),z:get(s.z,p.z,t),jump:get(s.jump,p.jump,t),face:angle(s.face,p.face,t),action};
 });
 const b=prior.ball;
 return {g:{...g,time:get(prior.time,g.time,t),players},ball:Math.hypot(b.x-ball.x,b.y-ball.y,b.z-ball.z)>1?ball:{
  x:get(b.x,ball.x,t),y:get(b.y,ball.y,t),z:get(b.z,ball.z,t)}};
}

// Evaluate intervals, not individual hitches. One budget decision per
// second avoids bouncing the resolution up and down on a single miss.
export function makeBudget(){return {level:0,elapsed:0,slow:0,fast:0,count:0,good:0};}
export function observeFrame(s,ms){
 if(ms<1||ms>250)return false;
 s.elapsed+=ms;s.count++;
 if(ms>34)s.slow++;
 if(ms<24)s.fast++;
 if(s.elapsed<1050)return false;
 const before=s.level;
 // Round 9b: also recover once frames are steady at ~30 fps again (not only at 42+ fps, which phones never hit, so
 // the resolution stayed at its lowest). Hysteresis: each recovery that bounces back down doubles the wait (3 -> 24 s).
 s.wait??=3;s.recent??=0;
 const slow=s.slow/s.count>.31,fast=s.fast/s.count>.86,steady=s.slow/s.count<.08;
 if(slow){if(s.recent>0)s.wait=Math.min(24,s.wait*2);s.recent=0;s.good=0;s.level=Math.min(3,s.level+1);}
 else if(fast||steady){if(s.recent>0)s.recent--;if(++s.good>=(fast?5:s.wait)&&s.level>0){s.level--;s.good=0;s.recent=3;}else if(s.level===0)s.good=Math.min(s.good,5);}
 else{s.good=0;if(s.recent>0)s.recent--;}
 s.elapsed=0;s.count=0;s.slow=0;s.fast=0;
 return before!==s.level;
}
