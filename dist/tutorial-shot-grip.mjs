import {Matrix4,Quaternion,Vector3} from './vendor/three.module.min.js';
const ease=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
const mix=(a,b,w)=>a+(b-a)*w;

// Coaching reference: shooting hand behind/under the ball and guide
// hand on its side, not both wrists racing to one point. Original
// game-space targets; no video pixels or pose tracks are used.
export function gripTargets(ball,yaw,hand,gather,shotU){
 const lateral=new Vector3(Math.cos(yaw)*hand,0,-Math.sin(yaw)*hand);
 const forward=new Vector3(Math.sin(yaw),0,Math.cos(yaw));
 const seated=ease(.015,.91,gather);
 const extension=ease(.57,.99,shotU);
 const peel=ease(.70,.96,shotU);
 const shoot=ball.clone().addScaledVector(lateral,.026).addScaledVector(forward,-mix(.073,.047,extension));
 shoot.y-=mix(.089,.108,extension);
 const guide=ball.clone().addScaledVector(lateral,-(.121+.185*peel)).addScaledVector(forward,-.012);
 guide.y-=.012+.174*peel;
 return {shoot,guide,shootWeight:seated,guideWeight:.80*ease(.28,.97,gather)*(1-peel),guidePeel:.72*peel*seated,
  shootPole:lateral.clone().multiplyScalar(.58).addScaledVector(forward,.31).add(new Vector3(0,-.75,0)),
  guidePole:lateral.clone().multiplyScalar(-.86).addScaledVector(forward,.30).add(new Vector3(0,-.42,0))};
}

function pos(b){return b.getWorldPosition(new Vector3());}
function worldRot(b){return b.getWorldQuaternion(new Quaternion());}
function setWorld(b,q){
 b.quaternion.copy(b.parent?worldRot(b.parent).invert().multiply(q):q).normalize();
}
function aim(b,child,direction){
 const from=pos(child).sub(pos(b));
 if(from.lengthSq()<1e-10||direction.lengthSq()<1e-10)return;
 setWorld(b,new Quaternion().setFromUnitVectors(from.normalize(),direction.normalize()).multiply(worldRot(b)));
}

// The mesh uses different court-width and height scales. Solve a live
// grip in shoulder-parent space so both arm segments retain their real
// length and no residual ball/hand gap is created by anisotropic scale.
function solveLocalGrip(limb,knuckle,outward,w,wristDirection,dt){
 const {sh,el,hd,mid}=limb, frame=sh.parent;
 frame.updateWorldMatrix(true,false);
 const inv=new Matrix4().copy(frame.matrixWorld).invert();
 const local=b=>pos(b).applyMatrix4(inv);
 const shoulder=sh.position.clone(),elbow=local(el),wrist=local(hd);
 const wRot=sh.quaternion.clone().multiply(el.quaternion).multiply(hd.quaternion);
 const offset=local(mid).sub(wrist);
 if(wristDirection&&offset.lengthSq()>1e-8){
  const twist=new Quaternion().slerp(new Quaternion().setFromUnitVectors(offset.clone().normalize(),wristDirection.clone().transformDirection(inv)),w);
  wRot.premultiply(twist);offset.applyQuaternion(twist);
 }
 // Move the wrist through space before solving the hinge. Blending the
 // three independent local rotations can send the elbow past the arm's
 // axis and then over the opposite side at the next sample.
 const base=wrist.clone().sub(shoulder);
 const target=pos(mid).lerp(knuckle,w);
 if(dt&&limb.gripTravel&&w<.96){
  const ref=limb.gripTravel.clone().add(pos(sh));
  const delta=target.clone().sub(ref);
  const max=dt*9.2;
  if(delta.lengthSq()>max*max)target.copy(ref).addScaledVector(delta,max/delta.length());
 }
 const goal=target.applyMatrix4(inv).sub(offset).sub(shoulder);
 const a=elbow.distanceTo(shoulder), b=wrist.distanceTo(elbow);
 if(Math.min(base.length(),a,b)<1e-6)return false;
 const armSpan=a+b;
 const axis=(goal.length()<armSpan*.09?goal.clone().addScaledVector(base.clone().normalize(),armSpan*.09):goal).clone().normalize();
 const dist=Math.max(Math.abs(a-b)+armSpan*.06,Math.min(armSpan*.991,goal.length()));
 const forward=(a*a+dist*dist-b*b)/(2*dist),bend=Math.sqrt(Math.max(0,a*a-forward*forward));
 // Carry the last valid plane across a nearly parallel pole. Projected
 // axes remain in the shoulder frame across both a cut and a frame drop.
 const pole=outward.clone().transformDirection(inv);pole.addScaledVector(axis,-pole.dot(axis));
 const prior=limb.gripPlane?.clone();
 if(prior)prior.addScaledVector(axis,-prior.dot(axis)).normalize();
 const rest=elbow.clone().sub(shoulder);rest.addScaledVector(axis,-rest.dot(axis)).normalize();
 const witness=prior&&prior.lengthSq()>.5?prior:rest;
 if(pole.lengthSq()<.007) {
  if(witness.lengthSq()>0.5)pole.addScaledVector(witness,.11);
  else pole.addScaledVector(new Vector3(0,0,1).addScaledVector(axis,-axis.z),.11);
 }
 pole.normalize();
 const ref=witness.lengthSq()>.5?witness:pole;
 const turn=Math.atan2(axis.dot(ref.clone().cross(pole)),ref.dot(pole));
 const limit=dt?Math.max(.048,dt*13):.47;
 const hinge=ref.clone().applyAxisAngle(axis,Math.max(-limit,Math.min(limit,turn))*Math.max(.30,w));
 if(w>.14)limb.gripPlane=hinge.clone();
 const elbowAim=axis.clone().multiplyScalar(forward).addScaledVector(hinge,bend);
 const wristAim=axis.multiplyScalar(dist).sub(elbowAim);
 const sq=new Quaternion().setFromUnitVectors(el.position.clone().applyQuaternion(sh.quaternion).normalize(),elbowAim.normalize()).multiply(sh.quaternion);
 const eq=new Quaternion().setFromUnitVectors(hd.position.clone().applyQuaternion(el.quaternion).normalize(),wristAim.applyQuaternion(sq.clone().invert()).normalize()).multiply(el.quaternion);
 const hq=sq.clone().multiply(eq).invert().multiply(wRot);
 sh.quaternion.copy(sq);
 el.quaternion.copy(eq);
 hd.quaternion.copy(hq);
 return true;
}

// Solve the triangle in world space first. Then rotate the two bones
// to that triangle and preserve wrist orientation. This avoids aiming
// at an unreachable target and re-clamping the elbow every frame.
export function solveGrip(limb,knuckle,outward,weight,blendPole=false,wristDirection=null,dt=0){
 if(weight<.001||!limb?.mid)return false;
 const {sh,el,hd,mid}=limb;
 if(blendPole&&sh.parent&&el.parent===sh&&hd.parent===el)
  return solveLocalGrip(limb,knuckle,outward,weight,wristDirection,dt);
 const shoulder=pos(sh),elbow=pos(el),wrist=pos(hd),wRot=worldRot(hd),knuckleOffset=pos(mid).sub(wrist);
 const reach=knuckle.clone().sub(knuckleOffset).sub(shoulder);
 const a=elbow.distanceTo(shoulder),b=wrist.distanceTo(elbow);
 if(Math.min(reach.length(),a,b)<1e-6)return false;
 const desired=reach.add(shoulder);
 const goal=wrist.clone().lerp(desired,weight).sub(shoulder);
 if(goal.lengthSq()<1e-8)return false;
 const axis=goal.clone().normalize();
 const dist=Math.max(Math.abs(a-b)+.004,Math.min(a+b-.008,goal.length()));
 const x=(a*a+dist*dist-b*b)/(2*dist);
 const bend=Math.sqrt(Math.max(0,a*a-x*x));
 const ortho=v=>v.addScaledVector(axis,-v.dot(axis));
 const soft=ortho(elbow.clone().sub(shoulder)).normalize();
 const pole=ortho(outward.clone()).normalize();
 if(pole.lengthSq()<.00001)pole.copy(soft);
 if(pole.lengthSq()<.00001)pole.copy(ortho(new Vector3(0,0,1)).normalize());
 if(pole.lengthSq()<.00001)pole.copy(ortho(new Vector3(0,1,0)).normalize());
 const newElbow=shoulder.clone().addScaledVector(axis,x).addScaledVector(pole,bend);
 const newWrist=shoulder.clone().addScaledVector(axis,dist);
 aim(sh,el,newElbow.clone().sub(shoulder));
 aim(el,hd,newWrist.sub(pos(el)));
 setWorld(hd,wRot);
 return true;
}

// If reach limits stop a palm short on the far side, the closest
// playable grip is on the shoulder-facing surface, never inside the ball.
export function meetBallSurface(limb,ball,target,pole,weight){
 if(!solveGrip(limb,target,pole,weight)||weight<.91)return;
 let now=pos(limb.mid);
 const d=now.distanceTo(ball);
 if(d>=.088&&d<=.163)return;
 const radial=(d<.088?target.clone():pos(limb.sh)).sub(ball).normalize();
 if(radial.lengthSq()<.01)return;
 const surface=ball.clone().addScaledVector(radial,.120);
 // When the skinned body has different axis scales, the first geometric
 // solve can leave a residual; correct it on the same arm plane.
 solveGrip(limb,surface,pole,weight);
 now=pos(limb.mid);
 if(now.distanceTo(ball)<.077)
  solveGrip(limb,surface.clone().addScaledVector(surface.clone().sub(now),.68),pole,1);

}

// Finishes use a different grip from a jump shot: support the layup below
// the ball; roll the dunk palm toward the top as the arm extends to the rim.
export function finishGripTargets(ball,yaw,hand,gather,shotU,kind){
 const lateral=new Vector3(Math.cos(yaw)*hand,0,-Math.sin(yaw)*hand);
 const forward=new Vector3(Math.sin(yaw),0,Math.cos(yaw));
 const dunk=kind==='dunk',ext=ease(.46,.94,shotU),peel=ease(.55,.83,shotU);
 const primary=ball.clone().addScaledVector(lateral,mix(.072,.027,ext))
   .addScaledVector(forward,-mix(.072,dunk?.105:.042,ext));
 primary.y+=mix(-.080,dunk?.067:-.111,ext);
 const support=ball.clone().addScaledVector(lateral,-(.112+.14*peel)).addScaledVector(forward,-.026);
 support.y-=.035+.11*peel;
 return {shoot:primary,guide:support,shootWeight:ease(.06,.88,gather),
  guideWeight:.76*ease(.25,.93,gather)*(1-peel),
  shootPole:lateral.clone().multiplyScalar(.52).addScaledVector(forward,.27).add(new Vector3(0,-.80,0)),
  guidePole:lateral.clone().multiplyScalar(-.83).addScaledVector(forward,.33).add(new Vector3(0,-.47,0))};
}
