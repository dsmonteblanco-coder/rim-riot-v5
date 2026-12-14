// The offensive five preserve their spots on the catch. Help comes from
// one defender, not the entire team; weak-side coverage still matters.
const min=(x,a,b)=>Math.max(a,Math.min(b,x));
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const smooth=v=>{const t=min(v,0,1);return t*t*(3-2*t);};

export function lineup(team,handler,prior,from=null){
 const indices=Array.from({length:5},(_,i)=>team*5+(handler%5+i)%5);
 if(prior&&from!=null&&prior.includes(handler))return prior.map(i=>i===handler?from:i);
 return (prior??indices).filter(i=>i!==handler).concat(from!==null&&prior&&!prior.includes(from)?[from]:[]);
}
export function paintHelp(players,team,handler,rim,marks){
 const ball=players[handler],dir=team===0?-1:1;
 const depth=(rim.z-ball.z)*dir;
 const range=d(ball,rim);
 if(range>4.25||depth<-.22)return null;
 const defenders=Object.keys(marks).map(Number);
 const stopper=defenders.find(i=>marks[i]===handler);
 // Hold home if the point-of-attack defender is still between the ball and rim.
 const src=players[stopper],beat=!src||(ball.z-src.z)*dir>-.42||d(ball,src)>1.18;
 if(!beat&&range>2.7)return null;
 const step={x:ball.x*.65,z:rim.z-dir*min(depth-.9,.72,2.4)};
 let helper=null,score=3.95;
 for(const i of defenders){
  const mark=players[marks[i]],p=players[i];
  if(i===stopper||!mark||!p)continue;
  const nearCorner=Math.sign(mark.x)===Math.sign(ball.x)&&Math.abs(mark.x)>4.25&&Math.abs(mark.z-rim.z)<3.6;
  if(nearCorner)continue;
  const rate=d(step,p)+(Math.sign(mark.x)===Math.sign(ball.x)?.50:0);
  if(rate<score){score=rate;helper=i;}
 }
 if(helper===null)return null;
 const open=players[marks[helper]];
 const next=defenders.filter(i=>i!==helper&&i!==stopper).sort((i,j)=>d(players[i],open)-d(players[j],open))[0];
 return {helper,step,rotate:next??null,open:marks[helper]};
}
export function guardGap(players,team,p){
 let gap=Infinity;
 for(let i=team===0?5:0;i<(team===0?10:5);i++)gap=Math.min(gap,d(p,players[i]));
 return gap;
}
export function passingWindow(players,team,from,to){
 const a=players[from],b=players[to],dx=b.x-a.x,dz=b.z-a.z,n=dx*dx+dz*dz;
 let clearance=3.0;
 for(let i=team===0?5:0;i<(team===0?10:5);i++){
  const p=players[i],u=((p.x-a.x)*dx+(p.z-a.z)*dz)/Math.max(.01,n);
  if(u<.18||u>.91)continue;
  clearance=Math.min(clearance,Math.hypot(p.x-a.x-u*dx,p.z-a.z-u*dz));
 }
 return clearance;
}
export function bestOutlet(players,team,from,rim,rangeMode=false){
 const a=players[from];
 let to=null,score=-Infinity;
 for(let i=team*5;i<team*5+5;i++){
  if(i===from)continue;
  const p=players[i],gap=guardGap(players,team,p),range=d(p,rim),travel=d(p,a),clear=passingWindow(players,team,from,i);
  if(travel<1.3||travel>12.7||clear<.55||rangeMode&&(range>7.3||gap<1.35))continue;
  const grade=gap*.86+clear*.32+min(6.85-range,-2,2)*.48-travel*.081;
  if(grade>score){score=grade;to=i;}
 }
 return to;
}
export function spacedSpot(spot,handler,i,rim){
 const sign=Math.sign(spot.x)||((i%2)?-1:1),dir=Math.sign(rim.z-handler.z)||1;
 const pressure=smooth((3.08-d(spot,handler))/.94);
 return {x:min(spot.x+sign*1.57*pressure,-6.47,6.47),
  z:min(spot.z-dir*.81*pressure,-5.08,19.06)};
}

// The rim-running teammate clears to the far side of a live drive while
// the trailer fills behind and the wings hold their own passing outlets.
export function spacedDriveLane(spot,handler,i,rim,slot,driveSide=0){
 const base=spacedSpot(spot,handler,i,rim);
 const dir=Math.sign(rim.z-handler.z)||1,depth=(rim.z-handler.z)*dir;
 const speed=Math.max(0,dir*(handler.vz??0));
 const drive=smooth((speed-.65)/1.32)*smooth(depth/.64)*(1-smooth((depth-6.2)/2.6));
 if(drive<.001)return base;
 const predicted=handler.x+min((handler.vx??0)*.31,-1.36,1.36);
 if(slot===2){
  // Maintain an outlet on the empty sideline of the paint, not directly
  // under the driver. Hold the chosen weak side through a crossover.
  const weak=-(driveSide||Math.sign(predicted)||Math.sign(handler.hand)||1);
  const side=weak*2.48;
  const amount=drive*(.55+.45*smooth(Math.abs(predicted)/1.6));
  return {x:min(base.x+(side-base.x)*amount,-6.47,6.47),z:base.z+dir*.26*drive};
 }
 if(slot===3){
  const recovery=handler.z-dir*2.95;
  const trailZ=dir<0?Math.max(base.z,recovery):Math.min(base.z,recovery);
  return {x:base.x,z:base.z+(trailZ-base.z)*drive*.78};
 }
 return base;
}

export function commitHelp(prior,candidate,handler,range,time){
 if(prior?.handler===handler&&time<prior.until&&range<4.5){
  // Keep one helper and their rotation together. Move their target
  // smoothly as long as the same helper still reads the drive.
  return prior.helper===candidate?.helper?{...prior,
   step:{x:prior.step.x+(candidate.step.x-prior.step.x)*.075,z:prior.step.z+(candidate.step.z-prior.step.z)*.075}}:prior;
 }
 if(!candidate)return null;
 return {...candidate,handler,until:time+.32};
}

// Keep aim distinct from open-player scoring. A pronounced stick input is
// intentional even if the selected receiver is tightly guarded.
export const passAimActive=aim=>Number.isFinite(aim?.x)&&Number.isFinite(aim?.z)&&Math.hypot(aim.x,aim.z)>=.28;
export function aimedReceiver(players,team,from,aim){
 if(!passAimActive(aim))return null;
 const p=players[from],n=Math.hypot(aim.x,aim.z);
 let best=null,rank=-Infinity;
 for(let i=team*5;i<team*5+5;i++){
  if(i===from||!players[i])continue;
  const q=players[i],dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);
  if(d<.48||d>15.5)continue;
  const match=(aim.x*dx+aim.z*dz)/(n*d);
  if(match<.70)continue;
  // Mostly angle. A shorter pass wins when two teammates are almost
  // perfectly lined up, independent of their internal roster order.
  const score=match-.0028*d;
  if(score>rank){best=i;rank=score;}
 }
 return best;
}
