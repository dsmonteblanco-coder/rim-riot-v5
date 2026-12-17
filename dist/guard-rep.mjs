// One guard, one continuous possession. This drives live input functions;
// no per-frame teleports, offline poses or substitute ball trajectories.
import {dribbleMove,quickStop,shootingDown,shootingUp,say} from './rules.mjs';
import {moveProfile} from './defense-ai.mjs';
const still={x:0,z:0,boost:false};
export function beginGuardRep(g,side=1,linkedMotion=false){
 const p=g.players[0];
 Object.assign(p,{x:-side*2.30,z:2.48,face:Math.PI,hand:side,full:true,ctl:true,prof:moveProfile(0)});
 g.clock=20;
 g.drill={guardRep:true,linkedMotion,manual:false,stage:'SPRINT',side,brakeAt:null,crossAt:null,shot:false,landed:false};
 return g;
}
export function guardRepInput(g){
 const d=g.drill,p=g.players[0];
 if(g.mode==='over')return still;
 if(g.mode==='shot'){
  if(p.moveShot?.sample.done||!p.moveShot){d.landed=true;d.stage='RECOVER';}
  else d.stage=p.moveShot.age>=p.moveShot.plan.landAt?'LAND':'RELEASE';
  return d.landed?{x:d.side*.74,z:.35,boost:false}:still;
 }
 if(g.mode!=='live')return still;
 if(g.charge){
  d.stage=g.charge.t<.16?'CROSS INTO GATHER':p.jump>.025?'RISE':'PLANT & GATHER';
  if(g.charge.t>=g.charge.look.target)shootingUp(g);
  return still;
 }
 if(g.time<.91)return {x:d.side*.49,z:-.87,boost:true};
 if(d.brakeAt===null&&quickStop(g))d.brakeAt=g.time;
 d.stage='PLANT';
 if(d.brakeAt!=null&&g.time-d.brakeAt>=.092&&d.crossAt===null&&dribbleMove(g)){
  d.crossAt=g.time;d.stage='CROSSOVER';
 }
 if(d.crossAt!=null){d.stage='CROSSOVER';
  if(!d.shot&&g.time-d.crossAt>=.040){shootingDown(g,'jumper');d.shot=!!g.charge;}
 }
 if(g.time>2.0){g.mode='over';g.last='RESET THE REP';say(g,g.last,'Run the same sequence again.');}
 return still;
}
