// Own the weights of the entire visible pose. Three's crossFadeFrom starts
// its outgoing action at 1, which is wrong when that action is still fading in.
export function visiblePose(current,blend){
 const actions=new Set([current,...(blend?.from.keys()??[])]);
 return new Map([...actions].filter(Boolean).map(a=>[a,a.getEffectiveWeight()]));
}
export function startPoseBlend(next,from,seconds){
 const inputs=new Map();
 for(const [a,w] of from)if(w>0||a===next)inputs.set(a,w);else a.stop();
 next.setEffectiveWeight(inputs.get(next)??0);
 return {next,from:inputs,age:0,seconds};
}
export function stepPose(h,dt,scrub=null){
 const e=Math.min(dt,.05),a=h.current,b=h.poseBlend;
 if(b){
  b.age+=e;
  const t=Math.min(1,b.age/Math.max(1e-6,b.seconds));
  for(const [action,w] of b.from)if(action!==b.next){
   if(t===1)action.stop();else action.setEffectiveWeight(w*(1-t));
  }
  const start=b.from.get(b.next)??0;
  b.next.setEffectiveWeight(start+(1-start)*t);
  if(t===1)h.poseBlend=null;
 }
 if(a){
  if(scrub!=null){
   // Mixer time still advances other actions. This action samples the exact
   // authored time, including clip start/end; it cannot wrap on the endpoint.
   a.paused=true;
   a.time=Math.max(0,Math.min(scrub,a.getClip().duration));
  }else if(a.paused){
   // Switching back to velocity-driven gait must resume the action clock.
   a.paused=false;
  }
 }
 h.mixer.update(e);
}

// The mixer only restores properties it owns. Save the model and all
// destination joints after rig fitting, before any procedural control.
export function rememberAthleteBind(h){
 h.playbackBind=[h.model,...h.bones].map(b=>[b,b.position.clone(),b.quaternion.clone(),b.scale.clone()]);
}
// True camera cuts and replay resets do not belong to the previous
// possession. Don't crossfade a new approach from the last dunk pose.
export function resetAthletePlayback(a){
 a.drawX=a.drawZ=a.yaw=null;
 a.yawV=0;a.ballOverride=a.ballFix=null;a.feet=null;a.recoveredShot=null;
 const h=a.hooper;
 if(!h)return;
 h.mixer.stopAllAction();
 h.mixer.time=0;
 for(const [b,p,q,s] of h.playbackBind??[]){
  b.position.copy(p);b.quaternion.copy(q);b.scale.copy(s);
 }
 h.model?.updateMatrixWorld(true);
 for(const take of Object.values(h.actions))take.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
 h.current=h.poseBlend=h.inert=h.shot=h.fl=h.fx=h.courtFeet=h.groundHip=null;
 h.gait='idle';h.hangW=h.reachW=h.back=h.sliding=h.turn=0;
 h.pyaw=h.crossPullSource=h.crossPullPlan=h.pullSupport=h.recoveredShot=h.rebuildPlant=h.cradle=h.cradleClip=h.dsg=h.dribTop=null;
 h.moveHandGrace=h.pullRecover=h.backV=h.gph=h.landT=h.slideV=h.tipW=0;
 h.mxFast=h.wasAir=h.slideR=h.stepTurn=false;
 h.var=null;
 for(const [b,q] of h.captureClean??[])q.copy(b.quaternion);
 if(h.st){
  h.st.lc=h.st.hc=h.st.rl=h.st.ft=null;h.st.bend=0;
  h.st.hp.copy(h.st.hips.position);
  h.st.lb.forEach((bone,i)=>h.st.lq[i].copy(bone.quaternion));
  h.st.armRig=null;
 }
}
