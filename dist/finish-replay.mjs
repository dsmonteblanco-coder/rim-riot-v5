// A private one-player possession. Replay uses the same pickup, jump,
// launch, gravity, rim collision and net timing as the playable court.
import {newGame,shootingDown,shootingUp,tick,STEP,RIM,ballAt} from './rules.mjs';
import {captureFrame} from './frame-flow.mjs';
export function startReplay(kind){
 const state=newGame('drop',false,()=>.2),p=state.players[0];
 const shot=kind==='shot',dunk=kind==='dunk',angle=dunk?.42:layAngle(kind);
 const run=shot?.22:dunk?.43:.36,range=shot?3.86:dunk?.99:1.93;
 const x=-Math.sin(angle),z=-Math.cos(angle),speed=shot?0:3.77;
 state.drill={};Object.assign(p,{x:RIM.x-x*(range+run*speed),z:RIM.z-z*(range+run*speed),
  vx:x*speed,vz:z*speed,face:Math.atan2(x,z)});
 return {kind,state,run,carry:0,input:{x:shot?0:x,z:shot?0:z,boost:false}};
}
function layAngle(kind){return kind==='shot'?-.28:-.46;}
export function stepReplay(rep,dt){
 rep.carry+=dt;
 const g=rep.state;
 while(rep.carry+1e-9>=STEP){
  if(g.time>=rep.run&&!g.charge&&g.mode==='live')shootingDown(g);
  if(g.charge&&g.charge.t>=g.charge.look.target)shootingUp(g);
  if(rep.carry<STEP*2)rep.previous=captureFrame(g,ballAt(g),rep.previous);
  tick(g,STEP,rep.input);rep.carry-=STEP;
 }
 return g;
}
