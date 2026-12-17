// Scripted controller input on the production 5-on-5 rules and skinned scene.
import {beginContactRep} from './contact-rep.mjs';
import {dribbleMove,quickStop,shootingDown,shootingUp,say} from './rules.mjs';
const still=Object.freeze({x:0,z:0,boost:false});

export function beginMotionPossession(g,side=1){
 beginContactRep(g,side);
 g.players[0].hand=side;
 g.motionRep={side,phase:'SPRINT',brakeAt:null,crossAt:null,shot:false,contact:0,recovery:null};
 return g;
}

export function motionPossessionInput(g){
 const r=g.motionRep,p=g.players[0];
 if(g.mode==='over') return still;
 if(g.time>4.8){
   g.mode='over';g.last='REPLAY DID NOT COMPLETE';
   say(g,g.last,'The drive did not reach the first recovery step.');
   return still;
 }
 r.contact=Math.max(r.contact,p.contact?.load??0);
 if(r.recovery&&(Math.hypot(p.x-r.recovery.x,p.z-r.recovery.z)>.22||g.mode!=='shot')){
   r.firstStep??=Math.hypot(p.x-r.recovery.x,p.z-r.recovery.z);
   if(r.firstStep>.12&&(g.flight?.scored||g.mode!=='shot')){
     r.phase='COMPLETE';g.mode='over';g.last='POSSESSION COMPLETE';
     say(g,g.last,'Real 5-on-5 contact, crossover, pull-up, and first step.');
   }else r.phase='SHOT RESULT';
   return still;
 }
 if(g.mode==='shot'){
   if(!p.moveShot&&p.jump<.01){
     r.phase='FIRST STEP';r.recovery??={x:p.x,z:p.z};
     return {x:r.side*.65,z:.35,boost:false};
   }
   r.phase=p.jump>.03?'RELEASE':'LAND';
   return still;
 }
 if(g.team!==0||g.mode!=='live'||g.handler!==0) return still;
 if(g.charge){
   r.phase=p.jump>.025?'RISE':'GATHER';
   if(g.charge.t>=g.charge.look.target)shootingUp(g);
   return still;
 }
 if(r.shot) return still;
 if(g.time<1){
   r.phase=g.time<.1?'SPRINT':'CONTACT & CUT';
   return {x:g.time<.1?0:r.side*.5,z:-.8,boost:true};
 }
 r.phase='PLANT';
 if(r.brakeAt===null&&quickStop(g))r.brakeAt=g.time;
 if(r.brakeAt!==null&&r.crossAt===null&&g.time-r.brakeAt>=.092&&dribbleMove(g))r.crossAt=g.time;
 if(r.crossAt!==null){
   r.phase='CROSSOVER';
   if(g.time-r.crossAt>=.04){shootingDown(g,'jumper');r.shot=!!g.charge;}
 }
 return still;
}
