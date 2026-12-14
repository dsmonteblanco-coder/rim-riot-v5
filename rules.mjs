export const RIM = {x:0,y:3.05,z:-5.25};
export const STEP = 1/120;
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const mix=(a,b,t)=>a+(b-a)*t;
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ease=(x)=>x*x*(3-2*x);
const player=()=>({x:0,z:0,vx:0,vz:0,face:Math.PI,phase:0,hand:1,jump:0,vy:0,cross:0,guard:0,stamina:1,follow:0,steal:0});
export function newGame(practice=false,rng=Math.random){
 const g={practice,rng,time:0,mode:'live',team:0,score:[0,0],clock:14,players:[player(),player()],charge:null,flight:null,loose:null,wait:0,feedback:null,serial:0,cpuRead:0,cpuDir:1,events:[]};
 givePossession(g,0); return g;
}
export function say(g,title,sub='',tone=''){
 g.feedback={title,sub,tone,id:++g.serial,end:g.time+1.45};
}
function givePossession(g,team){
 g.team=g.practice?0:team;g.clock=14;g.mode='live';g.charge=null;g.flight=null;g.loose=null;g.cpuRead=0;g.cpuDir=g.rng()<.5?-1:1;g.posTime=g.time;
 const x=g.practice?0:(g.rng()-.5)*1.3;
 for(let i=0;i<2;i++){
  const p=g.players[i];Object.assign(p,{x:i===g.team?x*.65:x*.75,z:i===g.team?1.35:-.35,vx:0,vz:0,jump:0,vy:0,guard:0,cross:0,follow:0,steal:0,face:i===g.team?Math.PI:0,stamina:1});
 }
}
export function readShot(g,i=g.team){
 const p=g.players[i],d=g.players[1-i],range=dist(p,RIM),space=g.practice?10:dist(p,d);
 const hx=RIM.x-p.x,hz=RIM.z-p.z,dx=d.x-p.x,dz=d.z-p.z;
 const inFront=(hx*dx+hz*dz)>0;
 const defense=g.practice?0:clamp((2.16-space)/1.75,0,1)*(inFront?1:.26);
 const contest=clamp(defense*(d.guard>0?1.26:1),0,1);
 const rangePenalty=clamp((range-4.8)/5,0,1);
 const target=range<2.2?.52:.69+rangePenalty*.06;
 const speed=Math.hypot(p.vx,p.vz);
 const w=clamp((range<2.2?.12:.095)-contest*.071-rangePenalty*.022-speed*.0035,.022,.12)*(g.practice?1.28:1);
 return {range,space,contest,target,width:w,value:range>=6.65?3:2};
}
export function shootingDown(g){
 if(g.mode!=='live')return;
 const p=g.players[0];
 if(g.team!==0){if(p.guard<=0 && p.jump<.04){p.guard=.58;p.vy=4.05;p.jump=.001;g.events.push('contest');}return;}
 if(g.charge||p.jump>.06)return;
 g.charge={i:0,t:0,look:readShot(g,0)};g.events.push('gather');
}
export function cancelShot(g){if(g.charge?.i===0)g.charge=null;}
export function shootingUp(g){if(g.mode==='live'&&g.charge?.i===0)release(g);}
export function moveAction(g){
 if(g.mode!=='live')return;
 const p=g.players[0],d=g.players[1];
 if(g.team===0&&!g.charge&&p.cross<=0&&p.stamina>.12){p.cross=.40;p.hand*=-1;p.stamina-=.12;g.events.push('cross');}
 else if(g.team===1&&p.steal<=0){
  p.steal=.67;p.guard=.22;
  if(!g.charge&&dist(p,d)<1.05&&(g.rng()<.48||g.clock<2)){say(g,'STRIP','YOUR BALL','good');g.events.push('steal');givePossession(g,0);}
  else if(!g.charge)say(g,'MISSED REACH','STAY IN FRONT');
 }
}
function release(g){
 const c=g.charge;if(!c)return;
 const i=c.i,p=g.players[i],look=readShot(g,i),err=c.t-c.look.target,green=Math.abs(err)<=look.width;
 const percent=Math.round(look.contest*100), weight=Math.max(0,1-Math.abs(err)/(look.width*2.7));
 // A green release is rewarded, unless forced from well outside playable range.
 const made=look.range<9.3&&(green|| (look.range<8.6&&g.rng()<weight*(.69-look.contest*.38)));
 const missDirection=g.rng()>.5?1:-1, wide=made?0:missDirection*(.19+g.rng()*.23);
 const contested=percent<14?'OPEN':percent<45?'LIGHT CONTEST':percent<75?'CONTESTED':'SMOTHERED';
 if(i===0)say(g,green?'GREEN RELEASE':err<0?'EARLY':'LATE',contested+' · '+percent+'% CONTEST',green?'good':'warn');
 else say(g,'FORGE SHOT',contested,percent>=45?'good':'');
 const dur=clamp(.67+look.range*.065,.74,1.22), start=ballAt(g);
 g.flight={i,elapsed:0,dur,start,end:{x:wide,z:RIM.z+(made?0:.18)},made,value:look.value,green};
 p.follow=.45;p.vy=Math.max(p.vy,2.18);p.jump=Math.max(.001,p.jump);g.mode='flight';g.charge=null;g.events.push('shot');
}
export function ballAt(g){
 if(g.flight){
  const f=g.flight,u=clamp(f.elapsed/f.dur,0,1);
  return {x:mix(f.start.x,f.end.x,u),y:mix(f.start.y,RIM.y,u)+(1.03+Math.abs(f.start.z-RIM.z)*.125)*4*u*(1-u),z:mix(f.start.z,f.end.z,u)};
 }
 if(g.loose){
  const t=g.time-g.loose.time;
  return {x:g.loose.x+g.loose.dx*t,y:Math.max(.13,3.05-1.5*t-5*t*t),z:g.loose.z+t*1.2};
 }
 const p=g.players[g.team], c=g.charge;
 if(c){
  const u=ease(clamp(c.t/c.look.target,0,1)),side=p.hand*mix(.32,.11,u),front=mix(.34,.30,u);
  return {x:p.x+Math.cos(p.face)*side+Math.sin(p.face)*front,y:1.02+u*1.02+p.jump,z:p.z-Math.sin(p.face)*side+Math.cos(p.face)*front};
 }
 const phase=(g.time-g.posTime)*(g.team===0?2.00:2.15)%1;
 const swing=.128+.94*Math.abs(2*phase-1)**.86;
 const h=p.cross>0?Math.cos((1-p.cross/.4)*Math.PI)*(-p.hand):p.hand;
 return {x:p.x+Math.cos(p.face)*.40*h+Math.sin(p.face)*.32,y:swing,z:p.z-Math.sin(p.face)*.40*h+Math.cos(p.face)*.32};
}
const speed=p=>Math.hypot(p.vx,p.vz);
const angle=(from,to,f)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*f;
function steer(p,x,z,boost,dt,cap=1,onBall=false){
 const m=Math.min(1,Math.hypot(x,z)), n=Math.hypot(x,z)||1, top=(boost&&p.stamina>.05?5.25:3.85)*cap;
 const targetX=x/n*m*top,targetZ=z/n*m*top;
 const response=1-Math.exp(-(m>.01?11:17)*dt);
 p.vx=mix(p.vx,targetX,response);p.vz=mix(p.vz,targetZ,response);
 p.x=clamp(p.x+p.vx*dt,-7.02,7.02);p.z=clamp(p.z+p.vz*dt,-5.95,6.65);
 p.phase=(p.phase+speed(p)*dt*4.6)%(Math.PI*2);
 p.stamina=clamp(p.stamina+dt*(boost&&m>.1?-.36:.27),0,1);
 if(onBall&&m>.13&&speed(p)>.18)p.face=angle(p.face,Math.atan2(p.vx,p.vz),1-Math.exp(-9*dt));
}
const lookAt=(p,d,dt)=>{p.face=angle(p.face,Math.atan2(d.x-p.x,d.z-p.z),1-Math.exp(-13*dt));};
function keepApart(a,b){
 const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
 if(d<.66&&d>.0001){const push=(.66-d)*.5;a.x-=dx/d*push;a.z-=dz/d*push;b.x+=dx/d*push;b.z+=dz/d*push;}
}
function cpu(g,dt){
 const p=g.players[1],u=g.players[0];
 if(g.practice){p.x=20;return;}
 if(g.team===0){
  const towardZ=RIM.z-u.z,towardX=RIM.x-u.x,l=Math.hypot(towardX,towardZ)||1;
  const tx=u.x+towardX/l*1.19+u.vx*.12,tz=u.z+towardZ/l*1.19+u.vz*.12;
  steer(p,(tx-p.x)*1.1,(tz-p.z)*1.1,false,dt,u.cross>.11?.45:.84);
  lookAt(p,u,dt);
  if(g.charge?.t>.34&&dist(p,u)<1.55&&p.guard<=0&&p.jump<.04){p.guard=.55;p.vy=3.7;p.jump=.001;}
 } else {
  const age=g.time-g.posTime, look=readShot(g,1);
  if(g.charge){steer(p,0,0,false,dt);lookAt(p,RIM,dt);return;}
  if((age>1.3&&look.range<5.9&&look.contest<.42)||(age>3.8&&look.range<4.8)||g.clock<1.4){
   g.charge={i:1,t:0,look,aiTime:look.target+(g.rng()-.5)*(look.contest>.4?.44:.34)};
   return;
  }
  const driveX=age<1.05?g.cpuDir*2.5:Math.sin(age*1.9)*1.5,driveZ=age<.7?-.3:-3.75;
  steer(p,(driveX-p.x)*.68,(driveZ-p.z)*.83,age>1.05&&age<2.6,dt,.86,true);
  if(speed(p)<.1)lookAt(p,RIM,dt);
 }
}
export function tick(g,dt,input){
 if(g.mode==='over')return;
 g.time+=dt;
 for(const p of g.players){
  p.guard=Math.max(0,p.guard-dt);p.cross=Math.max(0,p.cross-dt);p.follow=Math.max(0,p.follow-dt);p.steal=Math.max(0,p.steal-dt);
  if(p.jump>0){p.jump=Math.max(0,p.jump+p.vy*dt);p.vy-=13.6*dt;if(p.jump===0)p.vy=0;}
 }
 if(g.mode==='flight'){
  const f=g.flight;f.elapsed+=dt;
  if(f.elapsed>=f.dur){
   g.flight=null; g.mode='dead';g.wait=g.time+.58;g.next=1-f.i;
   g.loose={x:f.end.x,z:f.end.z,dx:f.made?0:f.end.x*2,time:g.time};
   if(f.made){
    g.score[f.i]+=f.value;g.events.push('make');
    say(g,f.i===0?(f.green?'GREEN · +'+f.value:'BUCKET · +'+f.value):'FORGE · +'+f.value,f.i===0?'CLEAN FINISH':'CHECK THE BALL',f.i===0?'good':'warn');
    if(!g.practice&&g.score[f.i]>=11){g.mode='over';g.winner=f.i;}
   }else{g.events.push('miss');say(g,'OFF THE RIM',g.practice?'RESET AND SHOOT AGAIN':f.i===0?'FORGE BALL':'YOUR BALL','warn');}
  }
  return;
 }
 if(g.mode==='dead'){if(g.time>=g.wait)givePossession(g,g.next);return;}
 const p=g.players[0],d=g.players[1];
 g.clock=Math.max(0,g.clock-dt);
 if(g.clock===0){say(g,'SHOT CLOCK',g.practice?'NEW REP':'TURNOVER','warn');g.events.push('horn');givePossession(g,1-g.team);return;}
 if(g.charge?.i===0){
  steer(p,0,0,false,dt);lookAt(p,RIM,dt);
 }else{
  steer(p,input.x,input.z,input.boost,dt,g.team===0?(p.cross>.17?1.15:.97):.91,g.team===0);
  if(g.team===1)lookAt(p,d,dt);else if(speed(p)<.3)lookAt(p,RIM,dt);
 }
 cpu(g,dt); if(!g.practice)keepApart(p,d);
 if(g.charge){
  g.charge.t+=dt;
  const c=g.charge,shooter=g.players[c.i];
  if(!c.lift&&c.t>=c.look.target-.16){c.lift=true;shooter.jump=Math.max(.001,shooter.jump);shooter.vy=c.look.range<2.2?2.35:2.64;}

  if(g.charge.i===1?g.charge.t>=g.charge.aiTime:g.charge.t>1.22)release(g);
 }
}
