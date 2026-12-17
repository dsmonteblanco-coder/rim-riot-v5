// Independent, fixed-clock one-guard test court. Coordinates: meters, Y up,
// +Z attacks the basket. Nothing here imports a renderer or the old rules.
export const STEP=1/120, GRAVITY=9.81, BALL_RADIUS=.12;
export const RIM=Object.freeze({x:0,y:3.05,z:6.0});
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const mix=(a,b,t)=>a+(b-a)*t;
const unit=x=>clamp(x,0,1);
const smooth=x=>{const v=unit(x);return v*v*(3-2*v);};
const still=Object.freeze({x:0,z:0,sprint:false,plant:false,crossover:false,shoot:false});
const snap=(x,z)=>({x,y:0,z});
const TUNE=Object.freeze({plant:.16,land:.115,release:.213,gather:.165});
const mark=(g,name)=>{
 if(g.eventTimes[name]!=null)return;
 g.eventTimes[name]=g.time;g.events.push(name);
};
const phase=(g,name)=>{g.phase=name;g.phaseTime=0;mark(g,name);};
const len=p=>Math.hypot(p.vx,p.vz);
const norm=(x,z)=>{const d=Math.max(1,Math.hypot(x,z));return [x/d,z/d];};
function nudge(v,to,step){return v+clamp(to-v,-step,step);}
export function createGuard({side=1}={}){
 side=side<0?-1:1;
 const body={x:-side*.75,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,hand:side,plantSide:0,load:0,gait:0};
 const ball={x:body.x+side*.34,y:.92,z:.36,vx:0,vy:0,vz:0,owner:'dribble'};
 return {side,tick:0,time:0,phase:'drive',phaseTime:0,body,ball,
  feet:{left:snap(body.x-.175,-side*.08),right:snap(body.x+.175,side*.08)},
  events:['drive'],eventTimes:{drive:0},points:0,done:false,success:false,input:{...still},
  queued:{cross:false,shoot:false},plant:null,cross:null,takeoff:null,flight:null,land:null};
}
function ankle(g,side,forward=0,y=0){
 const {body:b}=g,c=Math.cos(b.yaw),s=Math.sin(b.yaw);
 return {x:b.x+c*side*.175+s*forward,y,z:b.z-s*side*.175+c*forward};
}
function placeFeet(g){
 const b=g.body, active=g.phase, fixed=g.plant?.point;
 for(const side of [-1,1]){
  const key=side<0?'left':'right';
  if(fixed&&side===g.plant.side&&['plant','crossover','gather'].includes(active)){
   g.feet[key]={...fixed};continue;
  }
  let stride=0,lift=0;
  if(active==='drive'||active==='recovery'){
   const w=unit(len(b)/3.6),v=b.gait+(side===g.side?Math.PI:0);
   stride=.42*w*Math.sin(v);lift=.17*w*Math.max(0,Math.cos(v));
  }else if(active==='jump'||active==='release'){
   const u=unit(b.y/.40);
   stride=side===b.plantSide?-.09*u:.16*u;lift=.055*u;
  }
  g.feet[key]=ankle(g,side,stride,b.y+lift);
 }
}
function startPlant(g){
 const b=g.body,side=g.side,key=side<0?'left':'right';
 g.plant={side,point:snap(g.feet[key].x,g.feet[key].z),vx:b.vx,vz:b.vz};
 b.plantSide=side;phase(g,'plant');g.feet[key]={...g.plant.point};
}
function carryPoint(g,gather=1){
 const b=g.body,s=Math.sin(b.yaw),c=Math.cos(b.yaw);
 const side=b.hand*mix(.30,.125,gather),front=mix(.34,.29,gather);
 return {x:b.x+c*side+s*front,y:b.y+mix(1.15,1.40,gather),z:b.z-s*side+c*front};
}
function setBall(g,p,owner){
 const b=g.ball;
 b.vx=(p.x-b.x)/STEP;b.vy=(p.y-b.y)/STEP;b.vz=(p.z-b.z)/STEP;
 b.x=p.x;b.y=p.y;b.z=p.z;b.owner=owner;
}
function startCross(g){
 const b=g.body,o=g.ball;
 // Real zero-step ownership handoff: start at the exact displayed bounce position.
 g.cross={from:{x:o.x,y:o.y,z:o.z},age:0,vertical:o.y,vy:-4.5,bounced:false};
 b.hand=-b.hand;phase(g,'crossover');o.owner='loose';
}
function advanceCross(g){
 const q=g.cross;q.age+=STEP;
 let height=q.vertical+q.vy*STEP-.5*GRAVITY*STEP*STEP,vy=q.vy-GRAVITY*STEP;
 if(height<=BALL_RADIUS&&!q.bounced){
  const hitTime=clamp((q.vy+Math.sqrt(q.vy*q.vy+2*GRAVITY*(q.vertical-BALL_RADIUS)))/GRAVITY,0,STEP),rest=STEP-hitTime;
  vy=Math.max(4.45,(Math.abs(q.vy)+GRAVITY*hitTime)*.86);
  height=BALL_RADIUS+vy*rest-.5*GRAVITY*rest*rest;vy-=GRAVITY*rest;
  q.bounced=true;mark(g,'bounce');
 }
 q.vertical=height;q.vy=vy;
 const c=carryPoint(g,0),t=smooth(q.age/.29),o=q.from;
 setBall(g,{x:mix(o.x,c.x,t),y:height,z:mix(o.z,c.z,t)+.08*Math.sin(Math.PI*t)},'loose');
 if(q.bounced&&height>.57&&vy>0){
  q.gatherOrigin={x:g.ball.x,y:g.ball.y,z:g.ball.z};
  q.gatherVy=vy;phase(g,'gather');g.ball.owner='twoHands';
 }
}
function heldBall(g){
 const b=g.body,c=g.cross;
 if(g.phase==='gather'){
  const t=g.phaseTime,u=smooth(t/TUNE.gather),o=c.gatherOrigin,w=carryPoint(g);
  // Carry the incoming vertical speed briefly rather than turning a
  // rising bounce into a freeze on the first two-hand frame.
  setBall(g,{x:mix(o.x,w.x,u),y:mix(o.y+c.gatherVy*t,w.y,u),z:mix(o.z,w.z,u)},'twoHands');
 }else{
  const u=smooth(g.phaseTime/TUNE.release),w=carryPoint(g);
  setBall(g,{x:w.x+b.hand*.04*u,y:w.y+.72*u,z:w.z+.03*u},u>.70?'shootingHand':'twoHands');
 }
}
function launch(g){
 const b=g.ball,t=.80;
 // Bend the ballistic path toward the known rim; no render pose or
 // hand bone can change its launch, flight, contacts, or point value.
 b.vx=(RIM.x-b.x)/t;b.vy=(RIM.y-b.y+.5*GRAVITY*t*t)/t;b.vz=(RIM.z-b.z)/t;
 b.owner='flight';g.flight={age:0,scored:false};phase(g,'release');
}
function advanceFlight(g){
 const o=g.ball,f=g.flight,py=o.y;
 f.age+=STEP;
 o.x+=o.vx*STEP;o.z+=o.vz*STEP;o.y+=o.vy*STEP-.5*GRAVITY*STEP*STEP;o.vy-=GRAVITY*STEP;
 if(!f.scored&&py>=RIM.y-1e-8&&o.y<=RIM.y+1e-8&&o.vy<0&&Math.hypot(o.x-RIM.x,o.z-RIM.z)<.16){
  f.scored=true;g.points=2;mark(g,'rim');
 }
 if(o.y<BALL_RADIUS){o.y=BALL_RADIUS;o.vy=Math.max(0,-o.vy*.48);o.vx*=.73;o.vz*=.73;o.owner='loose';}
}
function trajectory(g){
 const b=g.body;
 b.x+=b.vx*STEP;b.z+=b.vz*STEP;
 const y=b.y+b.vy*STEP-.5*GRAVITY*STEP*STEP;
 b.vy-=GRAVITY*STEP;
 if(y<=0&&b.vy<0){
  b.y=0;b.vy=0;g.land={vx:b.vx,vz:b.vz};phase(g,'land');
 }else b.y=y;
}
export function tickGuard(g,input=still){
 g.tick++;g.time=g.tick*STEP;g.phaseTime+=STEP;
 const b=g.body,o=g.ball,[x,z]=norm(clamp(Number(input.x)||0,-1,1),clamp(Number(input.z)||0,-1,1));
 const press=key=>!!input[key]&&!g.input[key];
 const held={plant:!!input.plant,crossover:!!input.crossover,shoot:!!input.shoot};
 if(press('crossover')&&['drive','plant'].includes(g.phase))g.queued.cross=true;
 if(press('shoot')&&['plant','crossover','gather'].includes(g.phase))g.queued.shoot=true;
 const speed=len(b),ex=g.phase;
 if(ex==='drive'||ex==='recovery'){
  const cap=input.sprint?4.65:3.35;
  b.vx=nudge(b.vx,x*cap,(Math.abs(x)>.04?12:17)*STEP);
  b.vz=nudge(b.vz,z*cap,(Math.abs(z)>.04?13:17)*STEP);
  b.x+=b.vx*STEP;b.z+=b.vz*STEP;
  // Keep the shoulders mostly up-court, with a bounded read of input.
  if(Math.hypot(x,z)>.06)b.yaw=nudge(b.yaw,clamp(Math.atan2(x,Math.max(.25,z)),-.65,.65)*.60,5.5*STEP);
  b.gait+=(1.9+len(b)*2.0)*STEP;b.load=nudge(b.load,0,4*STEP);
  if(ex==='drive'){
   const cycle=(g.time/.49)%1;
   const d=carryPoint(g,0);
   d.y=BALL_RADIUS+.92*Math.abs(2*cycle-1)**1.15;
   setBall(g,d,'dribble');
   if((press('plant')||g.queued.cross)&&speed>.42)startPlant(g);
  }
 }else if(ex==='plant'){
  const u=smooth(g.phaseTime/TUNE.plant);
  b.vx=g.plant.vx*(1-u);b.vz=g.plant.vz*(1-u);
  b.x+=b.vx*STEP;b.z+=b.vz*STEP;b.load=smooth(g.phaseTime/.12);
  const d=carryPoint(g,0);
  // Keep the previous bounce continuous as momentum goes into the shoe.
  d.y=mix(o.y,.88,1-Math.exp(-12*STEP));
  setBall(g,d,'dribble');
  if(g.queued.cross&&g.phaseTime>=TUNE.plant)startCross(g);
  else if(g.phaseTime>.52){g.plant=null;b.plantSide=0;phase(g,'drive');}
 }else if(ex==='crossover')advanceCross(g);
 else if(ex==='gather'){
  heldBall(g);b.load=mix(b.load,.82,1-Math.exp(-14*STEP));
  if(g.queued.shoot&&g.phaseTime>=TUNE.gather){
   b.vy=3.02;b.vx=clamp(x*.55,-.53,.53);b.vz=.61+Math.max(0,z)*.25;
   g.takeoff={at:g.time};phase(g,'jump');
  }
 }else if(ex==='jump'){
  trajectory(g);b.load=nudge(b.load,0,8*STEP);heldBall(g);
  if(g.phaseTime>=TUNE.release)launch(g);
 }else if(ex==='release')trajectory(g);
 else if(ex==='land'){
  const u=smooth(g.phaseTime/TUNE.land);b.load=.58*(1-u);
  b.vx=g.land.vx*(1-u);b.vz=g.land.vz*(1-u);
  b.x+=b.vx*STEP;b.z+=b.vz*STEP;
  if(g.phaseTime>=TUNE.land){g.plant=null;b.plantSide=0;phase(g,'recovery');}
 }
 if(g.flight&&ex!=='jump')advanceFlight(g);
 if(ex==='recovery'&&len(b)>.60)mark(g,'step');
 if(!g.done&&g.flight&&(g.flight.scored||g.flight.age>=1.4)&&
    (g.eventTimes.step!=null||g.phase==='recovery'&&g.phaseTime>.75)){
  g.done=true;g.success=g.flight.scored;mark(g,'done');
 }
 g.input={x,z,sprint:!!input.sprint,...held};
 placeFeet(g);
 return g;
}
export function demoInput(g){
 const t=g.time,side=g.side;
 return {x:g.phase==='drive'?side*.31:g.phase==='recovery'?-side*.42:0,
  z:g.phase==='drive'?.95:g.phase==='recovery'?.46:0,
  sprint:g.phase==='drive',plant:t>=.79&&t<.85,crossover:t>=.86&&t<.93,shoot:t>=1.07&&t<1.16};
}
