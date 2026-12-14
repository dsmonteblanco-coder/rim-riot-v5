import {supportRadius} from './player-contact.mjs';

// Call for the current ball handler or shooter only. shot.age restarts at
// release. contact is the 0–1 impulse load, never evidence of proximity alone.
export function classifyContactFoul({defender:d,shooter:s,shot,contact=0,rangeToRim}){
 if(!d||!s||d===s||d.apron||s.apron)return null;
 const x=d.x-s.x,z=d.z-s.z,gap=Math.hypot(x,z);
 const height=Math.abs((d.jump??0)-(s.jump??0));
 if(!(gap>.0001&&gap<.94&&height<=.81))return null;
 const nx=x/gap,nz=z/gap;
 const radius=(supportRadius(s,nx,nz)+supportRadius(d,nx,nz))*(1-.36*height);
 const space=gap-radius;
 const front=nx*Math.sin(s.face??0)+nz*Math.cos(s.face??0);
 const square=-nx*Math.sin(d.face??0)-nz*Math.cos(d.face??0);
 const closing=-nx*(d.vx??0)-nz*(d.vz??0);
 const relative=closing+nx*(s.vx??0)+nz*(s.vz??0);
 const load=Math.min(1,Math.max(0,contact));
 // Only the active swipe can hit an arm, not the cooldown. A square poke
 // in front of the handler has a path to the ball; reaching through the
 // body from the hip or rear does not. Avoid remote or backward swipes.
 const swipe=d.steal>.28&&d.steal<=.48&&square>-.12&&space<.28&&relative>-.55;
 const hook=swipe&&(front<.32||square<.52||space<.05&&closing>.88);
 if(!shot)return hook?'reach':null;
 const finish=shot.kind==='dunk'||shot.kind==='layup';
 if(!finish&&shot.kind!=='jumper'&&shot.kind!=='pull-up')return null;
 const age=shot.age;
 if(!(age>=0)||age>(shot.released?.155:1.12))return null;
 if(!shot.released&&age<(finish?.055:.09))return hook?'reach':null;
 if(hook&&!shot.released)return 'shooting';

 // The contact solver takes most of the normal speed out of a collision.
 // A fresh impulse can corroborate an angled bump after that step. Never
 // transfer a prior bump to a distant player or punish a planted chest.
 const atRim=finish&&(rangeToRim==null||rangeToRim<=2.65);
 const late=shot.released||s.jump>.04||age>(finish?.24:.37);
 if(space>(late&&d.guard>0?.164:.088)||relative<-.25||closing<-.18)return null;
 const side=front<.54||square<.57;
 const vertical=d.jump>.035&&d.guard>0&&closing<.58;
 if(vertical)return null;
 if(side&&(closing>(atRim?.60:.82)&&relative>.38||
    space<.035&&load>.15&&relative>-.05&&!shot.released))return 'shooting';
 if(late&&closing>1.02&&relative>.64)return 'shooting';
 return null;
}
