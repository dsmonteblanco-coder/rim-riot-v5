import {beginContactRep} from './contact-rep.mjs';
import {RIM,dist,dribbleMove,passBest,passTeammate,shootingDown,shootingUp,say} from './rules.mjs';
const still={x:0,z:0,boost:false};
export function beginPossessionReplay(g){
 beginContactRep(g);
 g.forceMiss=true; // This benchmark deliberately includes the rebound.
 g.rehearsal={phase:'DRIVE',cross:false,pass:false,catchAt:null,shot:false,secureAt:null};
 return g;
}
export function possessionInput(g){
 const r=g.rehearsal,p=g.players[g.handler];
 if(!r||g.mode==='over')return still;
 if(r.secureAt!==null&&g.time-r.secureAt>.72){
  r.phase='RECOVERY';g.mode='over';g.last='POSSESSION COMPLETE';
  say(g,g.last,'One live 5-on-5 drive, pass, shot, and rebound.');return still;
 }
 if(g.time>8){
  g.mode='over';g.last='END OF REPLAY';say(g,g.last,'Run the possession again.');return still;
 }
 if(g.mode==='rebound'){
  r.phase='REBOUND';
  // Run from the landing toward the loose ball, not from a separate clip.
  return {x:(g.loose.x-p.x)*.72,z:(g.loose.z-p.z)*.72,boost:false};
 }
 if(r.shot&&g.events.some(x=>x==='defensive rebound'||x==='offensive rebound'||x==='inbound caught')){
  r.secureAt??=g.time;r.phase='RECOVERY';
  return g.team===0?{x:0,z:.8,boost:true}:still;
 }
 if(g.mode==='shot'){r.phase=p.jump>.025?'RELEASE':'LAND';return {x:0,z:.4,boost:false};}
 if(g.mode==='team pass'){r.phase='PASS';return still;}
 if(g.mode!=='live'||g.team!==0)return still;
 if(!r.cross&&g.time>.23)r.cross=dribbleMove(g);
 if(!r.pass&&g.time>.83){r.pass=passTeammate(g,1)||passBest(g);}
 if(r.pass&&g.events.includes('team catch 0')){
  r.catchAt??=g.time;r.phase='GATHER';
  if(g.charge){if(g.charge.t>=g.charge.look.target)shootingUp(g);return still;}
  if(!r.shot&&g.time-r.catchAt>1&&dist(p,RIM)<8.5){
   shootingDown(g,'jumper');r.shot=!!g.charge;
  }
  if(!r.shot&&dist(p,RIM)>=8.5)return {x:-p.x*.38,z:-1,boost:true};
  return !r.shot?{x:-.65,z:-.50,boost:false}:still;
 }
 r.phase=g.time<.22?'DRIVE':'CONTACT & CUT';
 return {x:g.time>.21&&g.time<.60?.31:0,z:-1,boost:true};
}
