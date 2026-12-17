// Authored fixed-step guard pose. The core owns the ball, input, and outcomes.
// This layer cannot change them. World joint points are metres; +Z attacks,
// anatomical left is +X. Pair entries are [left, right].
export const GUARD_RIG = Object.freeze({
  hipSpan: .20, shoulderSpan: .40, thigh: .455, shin: .433, humerus: .324, forearm: .280,
  ankleFloor: .105, toeLength: .18,
});
const R=GUARD_RIG;
const fixed=1/120, clip=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)), mix=(a,b,u)=>a+(b-a)*u;
const soft=t=>{t=clip(t);return t*t*(3-2*t);};
const stepEase=t=>{t=clip(t);return t*t*t*(10+t*(-15+6*t));};
const vec=(x=0,y=0,z=0)=>({x,y,z});
const add=(a,b)=>vec(a.x+b.x,a.y+b.y,a.z+b.z);
const sub=(a,b)=>vec(a.x-b.x,a.y-b.y,a.z-b.z);
const scale=(a,s)=>vec(a.x*s,a.y*s,a.z*s);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const length=a=>Math.hypot(a.x,a.y,a.z);
const unit=(a,fallback=vec(0,0,1))=>length(a)>1e-9?scale(a,1/length(a)):fallback;
const blend=(a,b,t)=>vec(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t));
const yawOf=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const groundGap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const axes=yaw=>({side:vec(Math.cos(yaw),0,-Math.sin(yaw)),forward:vec(Math.sin(yaw),0,Math.cos(yaw))});
const sideSign=i=>i===0?1:-1;
function local(center, yaw, x=0,y=0,z=0) {
  const {side,forward}=axes(yaw);
  return add(center,add(vec(0,y,0),add(scale(side,x),scale(forward,z))));
}
// Two lengths, one endpoint, and a preferred bend plane. Reach is bounded
// before solving instead of collapsing or stretching the shin/forearm.
function joint(root,goal,l1,l2,bend){
  const aim=unit(sub(goal,root),vec(0,-1,0));
  const reach=clip(length(sub(goal,root)),Math.abs(l1-l2)+.012,l1+l2-.016);
  const along=(l1*l1-l2*l2+reach*reach)/(2*reach);
  const pole=unit(sub(bend,scale(aim,dot(bend,aim))),vec(0,0,1));
  return {mid:add(root,add(scale(aim,along),scale(pole,Math.sqrt(Math.max(0,l1*l1-along*along))))),end:add(root,scale(aim,reach))};
}
function readSide(sign, fallback=0){
  if(sign==='left'||sign===1||sign==='+1')return 0;
  if(sign==='right'||sign===-1||sign==='-1')return 1;
  return fallback;
}
function hasBall(owner){
  return owner===true||owner===0||owner===1||owner==='guard'||owner==='hand'||owner==='held'||owner==='player'||
    owner==='dribble'||owner==='twoHands'||owner==='shootingHand';
}
function feetAt(b,phase,prior,dt,plantSide,age,teleport){
  const base=vec(b.x,0,b.z),yaw=b.yaw||0, speed=Math.hypot(b.vx||0,b.vz||0);
  const fast=soft((speed-1.0)/3.1),air=(b.y||0)>.018||phase==='jump'||phase==='release';
  const defaultFoot=i=>local(base,yaw,sideSign(i)*.172,R.ankleFloor,i===plantSide?.075:-.105);
  const feet=teleport||!prior? [0,1].map(i=>({at:defaultFoot(i),planted:!air,heading:yaw})) :
    prior.feet.map(f=>({...f,at:{...f.at},from:f.from?{...f.from}:null,to:f.to?{...f.to}:null}));
  const justLanded=prior?.air&&!air;
  if(air){
    const jumpAge=prior?.air?(prior.jumpAge??0)+dt:0;
    const takeoff=soft(jumpAge/.105),flex=Math.sin(Math.PI*clip(jumpAge/.58));
    const fall=soft((jumpAge-.24)/.30);
    for(let i=0;i<2;i++){
      const releaseFoot=i===plantSide;
      const at=local(base,yaw,sideSign(i)*mix(.18,.135,takeoff*(1-fall)),(b.y||0)+R.ankleFloor+(releaseFoot?.12:.19)*flex*(1-fall),
        (releaseFoot?-.14:.17)*flex);
      const current=blend(feet[i].at,at,teleport?1:1-Math.exp(-20*dt));
      if((b.vy||0)<-.45){
        // Stop the pose filter lagging below the falling body. Lead the
        // sole continuously to floor level before contact then freeze it.
        const close=1-soft(((b.y||0)-.012)/.25);
        current.y=mix(current.y,R.ankleFloor+(b.y||0),close);
      }
      feet[i]={at:current,planted:false,heading:yaw};
    }
    return {feet,air,jumpAge,next:prior?.next??plantSide};
  }
  if(justLanded){
    for(let i=0;i<2;i++){
      const at=groundGap(feet[i].at,base)<.52?vec(feet[i].at.x,R.ankleFloor,feet[i].at.z):defaultFoot(i);
      feet[i]={at,planted:true,heading:yaw};
    }
  }
  const hold=phase==='plant'||phase==='crossover'||phase==='gather',gather=phase==='gather';
  const loaded=feet[plantSide];
  // Establish the visible anchor at the actual posed ankle, never by
  // jumping to the core's independent bookkeeping foot position.
  if(hold&&!loaded.planted&&!loaded.settle&&loaded.from&&loaded.to){
    const a={...loaded.at};
    loaded.from=a;loaded.to=vec(a.x,R.ankleFloor,a.z);loaded.duration=.052;loaded.t=0;loaded.settle=true;
  }
  const stepping=feet.findIndex(f=>!f.planted);
  let chosen=stepping,next=prior?.next??plantSide;
  const landingTarget=(i,remaining)=>{
    const sign=sideSign(i),baseAt=add(base,vec((b.vx||0)*remaining,0,(b.vz||0)*remaining));
    const lead=hold||gather?0:mix(.15,.29,fast);
    let target=add(local(baseAt,yaw,sign*mix(.175,.143,fast),R.ankleFloor,.02),scale(unit(vec(b.vx||0,0,b.vz||0)),lead));
    const sideAxis=axes(yaw).side,support=feet[1-i].at,lateral=dot(sub(target,support),sideAxis)*sign;
    if(lateral<.19)target=add(target,scale(sideAxis,sign*clip(.19-lateral,0,.21)));
    return target;
  };
  if(chosen<0&&!justLanded){
    const target=i=>defaultFoot(i), d=feet.map((f,i)=>groundGap(f.at,target(i)));
    const candidate=hold||gather?1-plantSide:d[0]>d[1]+.065?0:d[1]>d[0]+.065?1:next;
    const aimGap=gap=>speed>.52?gap>mix(.16,.24,fast):gap>.23;
    if(aimGap(d[candidate])&&(!gather||age>.12||d[candidate]>.37)){
      chosen=candidate;
      const pace=clip(speed/4.8);
      const duration=hold?.125:mix(.212,.129,Math.sqrt(pace));
      feet[chosen]={at:feet[chosen].at,from:{...feet[chosen].at},to:landingTarget(chosen,duration),t:0,
        duration,planted:false,heading:feet[chosen].heading};
    }
  }
  if(chosen>=0){
    const f=feet[chosen];
    if(!f.from||!f.to){feet[chosen]={at:defaultFoot(chosen),planted:true,heading:yaw};}
    else{
      f.t+=dt;
      const q=clip(f.t/f.duration),step=stepEase(q);
      const guide=f.settle?0:(1-soft((q-.38)/.43))*(1-Math.exp(-28*dt));
      f.to=blend(f.to,landingTarget(chosen,Math.max(0,f.duration-f.t)),guide);
      f.at=blend(f.from,f.to,step);
      f.at.y=f.settle?mix(f.from.y,R.ankleFloor,step):R.ankleFloor+.096*Math.sin(Math.PI*q)**1.35*mix(.67,1.3,fast);
      f.heading+=yawOf(yaw,f.heading)*soft(q)*.23;
      if(q===1){
        f.at={...f.to};f.planted=true;f.heading=yaw;next=1-chosen;
        delete f.from;delete f.to;delete f.settle;
        // A fast stride transfers support on touchdown. Do not retain a
        // full extra frame pinned to the trailing ankle while the chest
        // already starts to load the front shoe.
        const trailing=feet[next];
        if(!hold&&!gather&&speed>2.75&&groundGap(trailing.at,base)>.36){
          const duration=mix(.176,.124,fast);
          feet[next]={at:trailing.at,from:{...trailing.at},to:landingTarget(next,duration),
            t:0,duration,planted:false,heading:trailing.heading};
        }
      }
    }
  }
  return {feet,air,jumpAge:0,next};
}
export function solvePose(state,previous=null){
  const b=state?.body;
  if(!b||![b.x,b.y,b.z,b.yaw].every(Number.isFinite))throw new TypeError('solvePose requires a finite guard body');
  const t=Number.isFinite(state.time)?state.time:0, phase=state.phase||'drive',age=Math.max(0,state.phaseTime||0);
  const old=previous?._motion,dx=b.x-(old?.x??b.x),dz=b.z-(old?.z??b.z);
  const teleport=!old||t<old.time||Math.hypot(dx,dz)>1.15;
  if(!teleport&&t===old.time&&previous.phase===phase&&dx===0&&dz===0)return previous;
  const dt=teleport?fixed:clip(t-old.time,fixed/6,.040);
  const hand=readSide(b.hand,readSide(state.side,0)), plantSide=readSide(b.plantSide,1-hand);
  const vel=vec(b.vx||0,0,b.vz||0), speed=length(vel), speedW=soft(speed/4.2);
  const yaw=teleport?b.yaw:old.yaw+yawOf(b.yaw,old.yaw)*(1-Math.exp(-25*dt));
  const turns=axes(yaw), {side,forward}=turns,locally=vec(b.x,b.y,b.z);
  const gait=feetAt({...b,yaw},phase,old,dt,plantSide,age,teleport);
  const planting=phase==='plant'||phase==='crossover',gather=phase==='gather',lifting=phase==='jump'||phase==='release';
  const low=planting?.12*soft(age/.10):gather?.091*Math.sin(Math.PI*clip(age/.24))+.031:phase==='land'?.119*Math.sin(Math.PI*clip(age/.26)):0;
  const planted=gait.feet.map(f=>f.planted);
  const anchored=gait.feet.filter(f=>f.planted);
  const support=anchored.length?scale(anchored.reduce((s,f)=>add(s,f.at),vec()),1/anchored.length):locally;
  const transfer=planting?.37:anchored.length===1?.24:.10;
  const weightTarget=vec(clip((support.x-b.x)*transfer,-.092,.092),0,clip((support.z-b.z)*transfer,-.079,.079));
  const weight=teleport?weightTarget:blend(old.weight??weightTarget,weightTarget,1-Math.exp(-18*dt));
  const readyToLand=gait.air&&b.vy<-.65?(1-soft((b.y-.035)/.265))*.055:0;
  const pelvisRaw=add(locally,vec(weight.x,.919-low+.021*speedW-readyToLand,weight.z));
  const footing=gait.feet.map(f=>f.at);
  const pelvis=teleport?pelvisRaw:vec(pelvisRaw.x,mix(old.pelvisY,pelvisRaw.y,1-Math.exp(-26*dt)),pelvisRaw.z);
  const axisSpeed=dot(vel,side), forwardSpeed=dot(vel,forward);
  const roll=clip(-axisSpeed*.051+dot(weight,side)*.61,-.22,.22);
  const pitch=clip(.044+.145*speedW+.06*planting-.11*gather-.14*lifting+clip((forwardSpeed-(old?.forwardSpeed??forwardSpeed))*.08,-.13,.13),-.23,.34);
  const contactLead=dot(sub(footing[0],footing[1]),forward);
  const twist=clip(contactLead*.37,-.20,.20)*(1-.66*Number(gather||lifting));
  const hipYaw=yaw-twist*.47, ribYaw=yaw+twist*.65;
  // Lower only as much as reach demands. Contact targets stay on the
  // floor instead of solving the ankle up and forward through the court.
  if(!gait.air)for(let i=0;i<2;i++){
    if(!planted[i])continue;
    const proxy=local(pelvis,hipYaw,sideSign(i)*R.hipSpan*.5,sideSign(i)*roll*.08,0);
    const span=groundGap(proxy,footing[i]),maxLeg=R.thigh+R.shin-.023;
    const y=footing[i].y+Math.sqrt(Math.max(.58**2,maxLeg**2-span**2))-sideSign(i)*roll*.08;
    pelvis.y=Math.min(pelvis.y,y);
  }
  const hips=[0,1].map(i=>local(pelvis,hipYaw,sideSign(i)*R.hipSpan*.5,sideSign(i)*roll*.08,0));
  const chest=local(pelvis,yaw,roll*.32,.478-(gather?.017:0),pitch*.40+(lifting?.077:0));
  // The head landmark is the skull joint, not the top of the head. Put it
  // closer to the shoulder line instead of extending the visible neck.
  const neck=local(chest,ribYaw,0,.108,pitch*.036);
  const head=local(neck,yaw,-roll*.052,.152,.021);
  const shoulders=[0,1].map(i=>local(chest,ribYaw,sideSign(i)*R.shoulderSpan*.5,.025-sideSign(i)*roll*.14,0));
  const legs=hips.map((h,i)=>joint(h,footing[i],R.thigh,R.shin,add(forward,scale(side,sideSign(i)*.13))));
  const ball=state.ball,owns=hasBall(ball?.owner), center=ball&&[ball.x,ball.y,ball.z].every(Number.isFinite)?vec(ball.x,ball.y,ball.z):null;
  const ballSide=center?dot(sub(center,pelvis),side):0;
  const arms=[],contacts=[],palmDirections=[],handNormals=[];
  for(let i=0;i<2;i++){
    const sign=sideSign(i),dominant=i===hand,sh=shoulders[i];
    const counter=clip(-sign*contactLead*1.85,-1,1)*speedW;
    const drive=local(sh,ribYaw,sign*(.067+.048*planting),-.399+.117*Math.max(0,counter)+.033*planting,.133+counter*.217);
    const follow=shootingReach(phase,age);
    const extended=local(sh,yaw,sign*(dominant?.004:.076),dominant?.505:.275,dominant?.223:.248);
    const aim=blend(drive,extended,follow*(dominant?1:.56));
    const twoHands=ball?.owner==='twoHands',shootingHand=ball?.owner==='shootingHand';
    const mayTouch=owns&&center&&(twoHands||dominant&&(shootingHand||sign*ballSide>-.071));
    let target=aim, contactAim;
    if(mayTouch){
      // Wrist stays on its own half of the body; fingers wrap toward
      // their assigned side of the ball, not toward the opposite hand.
      const separation=twoHands||shootingHand?(dominant?.055:.115):.038;
      const unbounded=add(center,add(scale(side,sign*separation),vec(0,shootingHand?-.138:twoHands?-.094:.105,0)));
      const localSide=dot(sub(unbounded,pelvis),side)*sign;
      if(localSide<.024)contactAim=add(unbounded,scale(side,sign*(.024-localSide)));else contactAim=unbounded;
      const reach=length(sub(contactAim,sh));
      const weight=twoHands||shootingHand?1-soft((reach-.595)/.30):1-soft((reach-.435)/.171);
      if(sign*ballSide<-.18&&!dominant)target=blend(aim,contactAim,weight*.47);
      else target=blend(aim,contactAim,weight);
    }
    if(!teleport&&old.armTargets?.[i]){
      const rate=twoHands||shootingHand?42:mayTouch?31:gather||lifting?24:19;
      const last=old.armTargets[i];
      const delta=sub(target,last);
      const factor=Math.min(1-Math.exp(-rate*dt),6.5*dt/Math.max(1e-6,length(delta)));
      target=add(last,scale(delta,factor));
    }
    const relative=dot(sub(target,pelvis),side)*sign;
    if(relative<.018)target=add(target,scale(side,sign*(.018-relative)));
    const bend=add(scale(side,sign*.71),add(vec(0,-.68,0),scale(forward,-.38)));
    const arm=joint(sh,target,R.humerus,R.forearm,bend); arms.push(arm);
    const toward=center?unit(sub(center,arm.end)):forward;
    const contact=!!(mayTouch&&contactAim&&length(sub(arm.end,contactAim))<.096&&length(sub(center,arm.end))<.255);
    contacts.push(contact);
    palmDirections.push(contact?unit(add(scale(toward,.65),vec(0,gather||lifting?.58:-.30,0))):
      unit(add(unit(sub(arm.end,arm.mid)),scale(forward,.27*follow))));
    handNormals.push(contact?toward:unit(add(scale(side,sign*.39),scale(forward,.92))));
  }
  return {phase,yaw,rootYaw:yaw,roll,pitch,pelvis,chest,neck,head,shoulders,hips,plant:planted,contacts,
    elbows:arms.map(a=>a.mid),wrists:arms.map(a=>a.end),palmDirections,handNormals,
    knees:legs.map(a=>a.mid),ankles:legs.map(a=>a.end),toes:legs.map((l,i)=>local(l.end,gait.feet[i].heading,0,planted[i]?-.076:-.044,R.toeLength)),
    _motion:{...gait,x:b.x,z:b.z,yaw,time:t,pelvisY:pelvis.y,weight,forwardSpeed,armTargets:arms.map(a=>a.end)}};
}
function shootingReach(phase,age){
  if(phase==='gather')return .38*soft(age/.19);
  if(phase==='jump')return .38+.62*soft(age/.21);
  if(phase==='release')return 1-.13*soft(age/.25);
  if(phase==='land')return .87*(1-soft(age/.28));
  if(phase==='recovery')return .05*(1-soft(age/.15));
  return 0;
}
