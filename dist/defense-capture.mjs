import {DEFENSE_TAKES} from './defense-capture-data.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const duration=.43;
const takes=Object.values(DEFENSE_TAKES);
const tracks=new Map(takes.map(track=>[track.side,track.frames]));

export function sampleDefenseCapture(dir,phase){
 const frames=tracks.get(dir);
 if(!frames)return null;
 const u=clamp(phase)*(frames.length-1),i=Math.floor(u),v=u-i;
 return frames[i].map((a,j)=>a+(frames[Math.min(i+1,frames.length-1)][j]-a)*v);
}

// Brake in the old direction even if stick intent has already reversed.
// No playback root, foot position, game clock or touch input is modified.
export function defenseCapture(prior,{dt,vx,vz,yaw,guard,enabled}){
 if(!enabled||guard<.68)return null;
 const side=vx*Math.cos(yaw)-vz*Math.sin(yaw);
 const last=prior?.side??side;
 const slowed=(last-side)*Math.sign(last)/Math.max(.005,dt);
 const state={side,armed:prior?.armed??false,age:(prior?.age??duration)+dt,dir:prior?.dir??0};
 if(Math.abs(side)>1.06&&slowed<2.1&&
    (Math.sign(side)!==state.dir||state.age>=duration))state.armed=true;
 if(state.armed&&Math.abs(last)>.92&&slowed>4.1){
  state.armed=false;
  state.age=0;
  state.dir=Math.sign(last);
 }
 if(!state.dir||state.age>=duration)return state;
 state.phase=smooth(state.age/.345);
 state.weight=smooth(state.age/.077)*(1-smooth((state.age-.257)/(duration-.257)))*smooth((guard-.66)/.25);
 if(state.weight>0){
  const [hip,pitch,bank,yaw,lx,ly,lz,rx,ry,rz]=sampleDefenseCapture(state.dir,state.phase);
  const w=state.weight;
  state.pose={hip:clamp(hip,-.15,.025)*.56*w,pitch:clamp(pitch,-.24,.40)*.31*w,
   bank:clamp(bank,-.19,.19)*.50*w,yaw:clamp(yaw,-.38,.38)*.42*w,
   wrist:[[lx,ly,lz],[rx,ry,rz]].map(v=>v.map(x=>clamp(x,-.23,.23)*.58*w))};
 }
 return state;
}
