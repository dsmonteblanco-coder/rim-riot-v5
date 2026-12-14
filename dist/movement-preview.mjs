import {athleticSteer} from './athletic-motion.mjs';
import {updateBounce} from './feel-physics.mjs';

const step=1/120;
export function startMovementPreview(){
 return {age:0,dt:0,player:{x:-.35,z:1.78,vx:0,vz:0,face:Math.PI,jump:0,vy:0,
  hand:1,full:true,jersey:0,phase:0,bounce:null,cross:0,guard:0,follow:0,steal:0,gait:'idle'}};
}
export function movementBeat(t,style){
 if(style==='defense'){
  if(t<.52)return {label:'SET STANCE',x:0,z:0,cover:true};
  if(t<1.29)return {label:'SLIDE RIGHT',x:2.44,z:0,cover:true};
  if(t<2.56)return {label:'PLANT · SLIDE LEFT',x:-2.44,z:0,cover:true};
  if(t<3.31)return {label:'RECOVER',x:2.42,z:0,cover:true};
  return {label:'SET STANCE',x:0,z:0,cover:true};
 }
 const v=style==='dribble'?4.62:5.45;
 if(t<.42)return {label:'LOAD',x:0,z:0};
 if(t<1.27)return {label:style==='dribble'?'SPRINT WITH BALL':'ACCELERATE',x:0,z:-v};
 if(t<1.60)return {label:'DROP HIPS · BRAKE',x:0,z:0};
 if(t<2.27)return {label:'PUSH OUT OF THE CUT',x:2.6,z:3.7};
 if(t<2.91)return {label:'HARD CUT AT SPEED',x:-4.5,z:0};
 if(t<3.32)return {label:'BRAKE',x:0,z:0};
 return {label:'SETTLE',x:0,z:0};
}
export function stepMovementPreview(rep,dt,style){
 rep.dt+=Math.min(.11,dt);
 let cut=false;
 while(rep.dt>=step){
  if(rep.age>=4.15){
   const reset=startMovementPreview();rep.age=0;rep.player=reset.player;cut=true;
  }
  const p=rep.player,beat=movementBeat(rep.age,style);
  athleticSteer(p,beat.x,beat.z,step,beat.cover?{x:p.x,z:p.z-3.2}:null,!!beat.cover);
  p.x+=p.vx*step;p.z+=p.vz*step;
  if(style==='dribble')updateBounce(p,step);
  rep.age+=step;rep.dt-=step;
 }
 return {player:rep.player,stage:movementBeat(rep.age,style).label,cut};
}
