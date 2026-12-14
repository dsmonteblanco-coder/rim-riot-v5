// One reproducible drive across the actual gameplay state machine.
// No positions are keyframed after the initial setup.
import {RIM,dist,driveFinish,dribbleMove} from './rules.mjs';
export function beginChain(g){
 const p=g.players[0];
 Object.assign(p,{x:-1.75,z:-.71,face:Math.PI});
 g.drill={chain:true,manual:false,stage:'DRIVE',cross:false,finish:false};
 return g;
}
export function chainInput(g){
 const d=g.drill,p=g.players[0];
 if(g.mode==='shot'){
  d.stage=p.finishFlow?(p.finishFlow.sample.landed?'LAND':'RELEASE'):'MOVE AGAIN';
  return {x:.91,z:.36,boost:false};
 }
 if(g.mode!=='live')return {x:0,z:0,boost:false};
 if(!d.cross&&g.time>.45){d.cross=dribbleMove(g);}
 const gap=dist(p,RIM);
 if(d.cross&&!d.finish&&gap<2.73){d.finish=driveFinish(g);}
 d.stage=g.charge?'GATHER':g.finishIntent?'FINISH QUEUED':d.cross&&p.cross>0?'CROSSOVER':'DRIVE';
 return {x:(RIM.x-p.x)*.66,z:(RIM.z-p.z)*.62,boost:true};
}
