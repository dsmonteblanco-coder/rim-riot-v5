import {CAPTURE} from './motion-data.mjs';
const clamp=(a,l=0,h=1)=>Math.min(h,Math.max(l,a));
const smooth=(u)=>{u=clamp(u);return u*u*(3-2*u);};
const lerp=(a,b,u)=>a+(b-a)*u;
const bounds={
 jump:{start:.11,release:.475,end:.82,after:.57},
 layup:{start:.25,release:.60,end:.88,after:.68},
 dunk:{start:.23,release:.51,end:.95,after:.75},
};
export function motionState(action,defense,dribble,speed,phase,time){
 if(action){
  const name=action.kind==='dunk'?'dunk':action.kind==='layup'?'layup':'jump';
  const b=bounds[name],u=action.released?clamp(action.age/b.after):clamp(action.age/Math.max(.22,action.releaseTime));
  const phase=action.released?lerp(b.release,b.end,u):lerp(b.start,b.release,u);
  const w=action.released?1-smooth((u-.64)/.36):smooth(u*5.8);
  return {name,u:phase,w,active:action};
 }
 if(defense)return {name:'slide',u:lerp(.16,.88,(phase/(2*Math.PI)+1)%1),w:.42+.30*clamp(speed/3.5)};
 if(dribble)return {name:'dribble',u:(time*.99)%1,w:.63};
 return {name:'run',u:(phase/(2*Math.PI)+1)%1,w:.84*clamp(speed/4.25)};
}
const mirrored=[0,1,2,6,7,8,3,4,5,12,13,14,9,10,11];
export function sampleClip(state,i,out){
 const f=CAPTURE[state.name]?.frames;
 if(!f)return out.set(0,0,0);
 const k=clamp(state.u)*(f.length-1),a=Math.floor(k),b=Math.min(a+1,f.length-1),u=k-a,j=(state.mirror?mirrored[i]:i)*3;
 return out.set(lerp(f[a][j],f[b][j],u)*(state.mirror?-1:1),lerp(f[a][j+1],f[b][j+1],u),lerp(f[a][j+2],f[b][j+2],u));
}

// The three source takes finish on their negative-X side. Match the
// finishing hand and synchronize contact before using the recorded pose.
// Touchdown marks are read from the pelvis/ankle trajectories, not ball
// timing. These tracks supplement the solver and never move the game root.
const contacts={jump:.648,layup:.752,dunk:.752};
export function retargetShot(state,hand,airSeconds){
 const {active,name}=state;
 if(!active||!contacts[name])return state;
 const mirror=hand===1;
 if(!active.released)return {...state,mirror};
 const t=Math.max(0,active.age);
 const land=clamp(airSeconds,.105,.65);
 const contact=contacts[name],b=bounds[name];
 const u=t<land?lerp(b.release,contact,t/land):
  lerp(contact,Math.max(contact+.02,b.end),smooth((t-land)/.30));
 const w=1-smooth((t-land-.065)/.26);
 return {...state,mirror,u,w};
}
export function capturedShotTorso(hip,spine,right,left){
 return {
  pitch:clamp(Math.atan2(spine.z,spine.y),-.28,.47),
  twist:clamp(Math.atan2(right.z-left.z,right.x-left.x),-.42,.42),
  shift:clamp(spine.x*.38,-.065,.065),
  // Preserve the captured load on the descent without adding vertical
  // travel to a jump already simulated by the game.
  compression:clamp((1.07-hip.y)*.33,0,.055)
 };
}
// Control only the retargeting envelope. Timing, shot outcome and the ball
// stay in the game simulation. These are metric offsets from an upright pose.
export function shotShape(action,jump,hand=1){
 if(!action)return null;
 const dunk=action.kind==='dunk',lay=action.kind==='layup',drive=dunk||lay;
 const post=action.released?Math.max(0,action.age):0;
 const u=action.released?1:clamp(action.age/Math.max(.18,action.releaseTime));
 const set=smooth(u/.34),loadAt=dunk?.258:lay?.402:.484;
 const flex=smooth(u/loadAt)*(1-smooth((u-loadAt)/(dunk?.32:lay?.36:.34)));
 const rise=smooth((u-(dunk?.38:lay?.50:.59))/(dunk?.55:lay?.46:.37));
 const hold=dunk?.125:lay?.145:.218,drop=dunk?.388:lay?.337:.369;
 const follow=1-smooth((post-hold)/drop);
 const air=smooth(jump/(dunk?.47:lay?.24:.20));
 const finish=rise*follow;
 return {dunk,lay,drive,hand,set,post,air,finish,follow,
  load:flex*(dunk?.155:lay?.086:.113),
  straighten:rise*(1-smooth((post-.08)/.34)),
  lean:flex*(dunk?.22:lay?.09:.105)+finish*(dunk?.065:lay?-.035:-.083),
  // Load the outside hip, then transfer across the support leg. Pelvis
  // leads the shoulders and unwinds before the arm finishes.
  shift:hand*((lay?-.068:dunk?-.042:-.025)*flex+(lay?.038:.019)*finish),
  hips:hand*(.132*flex-.116*rise*(1-smooth(post/.213))),
  twist:hand*((drive?.19:.10)*flex+(lay?-.244:dunk?-.147:-.087)*finish),
  flick:smooth((post+.018)/.124)*finish,
  guide:drive?smooth((u-(lay?.49:.55))/.35)*follow:smooth((post+.005)/.135)*follow,
  recover:action.released?smooth((post-hold)/drop):0};
}

// One-foot layup: knee on the scoring side comes through, takeoff leg
// streams behind. Dunk: both heels fold back. Jumper: ankles stay quiet.
export function airAnkle(q,side){
 const lead=q.hand===side;
 let y,z,pitch;
 if(q.lay){y=lead?.327:.067;z=lead?.184:-.29;pitch=lead?.26:.48;}
 else if(q.dunk){y=lead?.135:.18;z=lead?-.212:-.325;pitch=.45;}
 else{y=.012;z=lead?.069:-.048;pitch=.22;}
 return {y:y*q.air,z:z*q.air,pitch:pitch*q.air};
}
