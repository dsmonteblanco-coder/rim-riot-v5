// Rules keep released actions for shot history after the player can run
// again. A skinned pose can retire the action without clearing that history.
export function skinnedShotAction(visual,p,speed,reset=false){
 const action=p.action, identity=action?.sourceAction??action;
 if(reset||visual.recoveredShot!==identity)visual.recoveredShot=null;
 if(action?.released&&action.age>=.12&&p.jump<.012&&(p.vy??0)<=.12&&
  !p.moveShot&&!p.finishFlow&&!(p.hang>0)&&speed>.95)visual.recoveredShot=identity;
 return visual.recoveredShot?null:action;
}
