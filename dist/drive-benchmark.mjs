// World-space repeated drive/brake/jumper benchmark. No animation-only teleport.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const mix=(a,b,u)=>a+(b-a)*u;
const ease=u=>{u=clamp(u);return u*u*(3-2*u);};
export const BRAKE_TIME=.285;
export function startBrake(p){
 const speed=Math.hypot(p.vx,p.vz);
 if(speed<.72||p.brake?.age<.34)return false;
 const v0x=p.vx,v0z=p.vz;
 p.brake={age:0,v0x,v0z,dx:v0x/speed,dz:v0z/speed,finishX:p.x+v0x*BRAKE_TIME/3,finishZ:p.z+v0z*BRAKE_TIME/3};
 return true;
}
export function brakeTick(p,dt){
 const b=p.brake;if(!b||b.age>=BRAKE_TIME)return false;
 const t0=clamp(b.age/BRAKE_TIME),t1=clamp((b.age+dt)/BRAKE_TIME);
 const path=BRAKE_TIME*((1-t0)**3-(1-t1)**3)/3;
 p.x+=b.v0x*path;p.z+=b.v0z*path;
 const f=(1-t1)**2;p.vx=b.v0x*f;p.vz=b.v0z*f;
 return true;
}
export function brakeFeet(state,b,p){
 const id=b.sourceBrake??b;
 if(!state.brake||state.brake.id!==id){
  state.brake={id,starts:state.feet.map(x=>({...x})),lead:state.swing?.i??0};
  state.swing=null;
 }
 state.x=p.x;state.z=p.z;state.face=p.face;
 const {starts,lead}=state.brake;
 const along=Math.hypot(b.v0x,b.v0z);
 for(let i=0;i<2;i++){
  const f=state.feet[i],s=i===0?-1:1,primary=i===lead,from=starts[i];
  const start=primary?0:.139,end=primary?.139:.257;
  const u=clamp((b.age-start)/(end-start)),w=ease(u);
  const step=(primary?.167:-.120)*clamp(along/3.5,.52,1);
  const targetX=b.finishX+Math.cos(b.yaw??p.face)*s*.181+b.dx*step;
  const targetZ=b.finishZ-Math.sin(b.yaw??p.face)*s*.181+b.dz*step;
  f.x=mix(from.x,targetX,w);f.z=mix(from.z,targetZ,w);
  f.y=mix(from.y,0,w)+Math.sin(u*Math.PI)*(primary?.033:.064);
  f.pitch=Math.sin(u*Math.PI)*(primary?.12:.19);
  f.yaw=from.yaw+Math.atan2(Math.sin((b.yaw??p.face)+s*.09-from.yaw),Math.cos((b.yaw??p.face)+s*.09-from.yaw))*w;
  f.mode=u===0||u>=1?'plant':'swing';
 }
}
export function beginDrill(g,manual=false,legacy=false){
 const p=g.players[0];Object.assign(p,{x:-2.30,z:2.48,face:2.70,brake:null});
 g.drill={manual,legacy,stage:'READY',last:'',next:false,brakeAt:null,shootAt:null,startX:p.x,startZ:p.z};
 g.mode='live';g.clock=20;return g;
}
export function drillInput(g,manualInput,actions){
 const d=g.drill;if(!d)return manualInput;
 const p=g.players[0],t=g.time;
 if(g.mode==='over'){d.stage='FINISH';return manualInput;}
 if(g.mode==='shot'){d.stage=p.jump>.035?'RELEASE':'LAND';return manualInput;}
 if(g.mode==='rebound'){d.stage='LIVE BALL';return manualInput;}
 if(g.charge){d.stage=p.jump>.035?'RISE':g.charge.pull&&g.charge.pull.sample.secondPlant<1?'PLANT + GATHER':'GATHER';if(!d.manual&&g.charge.t>=g.charge.look.target)actions.up(g);return {x:0,z:0,boost:false};}
 if(d.manual){
  d.stage=p.brake&&p.brake.age<.40?'PLANT':Math.hypot(p.vx,p.vz)>.8?'DRIVE':'READY';
  return manualInput;
 }
 if(t<.28){d.stage='READY';return {x:0,z:0,boost:false};}
 if(t<1.06){d.stage='DRIVE';return {x:.49,z:-.87,boost:true};}
 if(d.brakeAt===null){d.brakeAt=t;actions.brake(g);}
 d.stage='PLANT';
 if(t-d.brakeAt>(d.legacy?.283:.022)&&d.shootAt===null){
  d.shootAt=t;actions.down(g);
 }
 return {x:0,z:0,boost:false};
}
