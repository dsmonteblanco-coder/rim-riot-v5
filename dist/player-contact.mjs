const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
const small=[1.0,1.17,.95,1.01,.98,1.01,1.23,.99,1.03,.96];
const mass=p=>(small[p.jersey]??1)*(p.braced?1.48:1)*(p.jump>.09?1.12:1);
export function supportRadius(p,nx,nz){
 const face=p.face??0,side=nx*Math.cos(face)-nz*Math.sin(face),front=nx*Math.sin(face)+nz*Math.cos(face);
 const thick=.96+((small[p.jersey]??1)-.96)*.54;
 const width=(p.braced?.355:.315)*thick,depth=.244*thick;
 return Math.hypot(width*side,depth*front);
}
// Grounded mesh shoulders ride forward of the pelvis when a runner
// leans or a defender sits into a stance. Reserve that extra chest depth
// on the facing side without inflating a retreating player's back.
function chestReach(p,nx,nz){
 if(!p.liveTorso||p.jump>.40)return 0;
 const face=p.face??0,front=nx*Math.sin(face)+nz*Math.cos(face);
 const speed=Math.hypot(p.vx,p.vz);
 const forward=p.vx*Math.sin(face)+p.vz*Math.cos(face);
 const retreat=clip((-forward-.46)/1.90,0,1);
 const lean=(p.braced?.065:.054+.021*clip(speed/4.6,0,1))*(1-.78*retreat);
 const ground=1-clip(((p.jump??0)-.14)/.26,0,1);
 return ground*(Math.max(0,front)**1.30*lean+Math.max(0,-front)*.012+(1-front*front)*.013);
}
function contactRadius(a,b,nx,nz){
 return supportRadius(a,nx,nz)+supportRadius(b,nx,nz)+chestReach(a,nx,nz)+chestReach(b,-nx,-nz);
}
export function contactLoad(x=0,z=0){return {x,z,load:0,quiet:0};}
function addHit(p,nx,nz,amount,offense){
 if(amount<.035)return;
 const r=p.contact??=contactLoad();
 const gain=clip(amount*.34,0,.88)*(offense?1:.82);
 // Give a defender one short balance step after a real impact, not a
 // fresh stun every solver tick while two players stay shoulder to shoulder.
 if(!offense&&amount>.16&&r.load<.24&&!(r.balance>0))r.balance=.145;
 r.x=clip(r.x+nx*gain,-1,1);r.z=clip(r.z+nz*gain,-1,1);
 r.load=clip(r.load+gain,0,1);r.quiet=0;
}
export function settleContact(p,dt){
 if(p.cutStep){p.cutStep.left-=dt;if(p.cutStep.left<=0)p.cutStep=null;}
 if(p.cutRecovery>0)p.cutRecovery=Math.max(0,p.cutRecovery-dt);
 if(p.cutCooldown>0)p.cutCooldown=Math.max(0,p.cutCooldown-dt);
 const r=p.contact;if(!r)return;
 const decay=Math.exp(-8.8*dt);
 r.x*=decay;r.z*=decay;r.load*=Math.exp(-7.7*dt);r.quiet+=dt;r.balance=Math.max(0,(r.balance??0)-dt);
 if(r.load<.008)p.contact=null;
}
export const REBOUND_EDGE=Object.freeze({x:7.27,z:6.39});
function court(p,far){
 const xe=p.apron?7.78:p.reboundEdge?REBOUND_EDGE.x:7.04,ze=p.apron?6.77:p.reboundEdge?REBOUND_EDGE.z:6.10;
 p.x=clip(p.x,-xe,xe);
 p.z=clip(p.z,-ze,far+ze);
}
// Distance a center can move along the contact normal before a wall
// clips one coordinate. Work in meters along the normal, not each axis
// independently; a corner must not absorb the overlap correction.
function normalRoom(p,nx,nz,far){
 const xe=p.apron?7.78:p.reboundEdge?REBOUND_EDGE.x:7.04,ze=p.apron?6.77:p.reboundEdge?REBOUND_EDGE.z:6.10;
 const x=nx>1e-9?(xe-p.x)/nx:nx< -1e-9?(-xe-p.x)/nx:Infinity;
 const z=nz>1e-9?(far+ze-p.z)/nz:nz< -1e-9?(-ze-p.z)/nz:Infinity;
 return Math.max(0,Math.min(x,z));
}
// Solve all contacts symmetrically. No bounce: a chest absorbs the normal
// velocity, while the driver still has the lateral speed to go around it.
export function solvePlayerContacts(players,dt,far,on=-1){
 for(let pass=0;pass<3;pass++){
  for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){
   const a=players[i],b=players[j],height=Math.abs((a.jump??0)-(b.jump??0));
   if(height>.81||a.apron||b.apron)continue;
   const x=b.x-a.x,z=b.z-a.z,ds=x*x+z*z;if(ds>.61)continue;
   const d=Math.sqrt(ds);
   const relativeX=a.vx-b.vx,relativeZ=a.vz-b.vz,vel=Math.hypot(relativeX,relativeZ);
   const nx=d>.0001?x/d:vel>.05?relativeX/vel:((i+j)&1?1:0);
   const nz=d>.0001?z/d:vel>.05?relativeZ/vel:(nx?0:1);
   const radius=contactRadius(a,b,nx,nz)*(1-.36*height);
   const overlap=radius-d;
   const close=relativeX*nx+relativeZ*nz;
   if(overlap<-.015||overlap<0&&close<.3)continue;
   const ma=mass(a),mb=mass(b),aw=mb/(ma+mb),bw=1-aw;
   if(overlap>.011){
    const deep=overlap>.07,correct=Math.min(deep?.09:.033,(overlap-.011)*(deep?.75:.38))*(pass===0?1:.68); // round 21: deep overlaps resolve within a tick
    const ax=a.x,az=a.z,bx=b.x,bz=b.z;
    a.x-=nx*correct*aw;a.z-=nz*correct*aw;b.x+=nx*correct*bw;b.z+=nz*correct*bw;
    court(a,far);court(b,far);
    // A wall has infinite mass. If the sideline blocks your half of
    // the correction, the other player absorbs that unused separation.
    const missedA=Math.max(0,correct*aw-((ax-a.x)*nx+(az-a.z)*nz));
    const missedB=Math.max(0,correct*bw-((b.x-bx)*nx+(b.z-bz)*nz));
    if(missedA>1e-5){b.x+=nx*missedA;b.z+=nz*missedA;court(b,far);}
    if(missedB>1e-5){a.x-=nx*missedB;a.z-=nz*missedB;court(a,far);}
   }
   if(close<=.015||pass!==0)continue;
   const impulse=close*clip(dt*77,.08,.82)*(height>.40?.7:1);
   a.vx-=nx*impulse*aw;a.vz-=nz*impulse*aw;
   b.vx+=nx*impulse*bw;b.vz+=nz*impulse*bw;
   addHit(a,-nx,-nz,impulse*aw,i===on);addHit(b,nx,nz,impulse*bw,j===on);
  }
 }
 hardSeparate(players,far);
}
// Round 16: after the soft (springy) passes, no two bodies may stay inside each other. Resolve whatever overlap is
// left beyond a 2 cm skin, mass-weighted, so drivers can't clip through a chest and a crowd under the rim can't
// merge into one blob. Positional only (no velocity kick), so it adds no jitter; runs every tick at any frame rate.
export function hardSeparate(players,far){
 // A single pair is cheap; a pile can require several passes because
 // each correction can load a neighbor. Stop immediately on clean lanes.
 for(let it=0;it<18;it++){
  let moved=false;
  for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){
   const a=players[i],b=players[j],height=Math.abs((a.jump??0)-(b.jump??0));
   if(height>.81||a.apron||b.apron)continue;
   const x=b.x-a.x,z=b.z-a.z,ds=x*x+z*z;if(ds>.64)continue;
   const d=Math.sqrt(ds),nx=d>1e-4?x/d:((i+j)&1?1:0),nz=d>1e-4?z/d:(nx?0:1);
   const radius=contactRadius(a,b,nx,nz)*(1-.36*height);
   const over=radius-.0198-d;if(over<=.00015)continue;
   const ma=mass(a),mb=mass(b),aw=mb/(ma+mb),bw=1-aw;
   const roomA=normalRoom(a,-nx,-nz,far),roomB=normalRoom(b,nx,nz,far);
   let dA=Math.min(roomA,over*aw),dB=Math.min(roomB,over*bw);
   dA=Math.min(roomA,over-dB);dB=Math.min(roomB,over-dA);
   if(dA+dB<1e-8)continue;
   a.x-=nx*dA;a.z-=nz*dA;b.x+=nx*dB;b.z+=nz*dB;court(a,far);court(b,far);moved=true;
  }
  if(!moved)break;
 }
}
// Motion-authored layups/pull-ups keep their tangent and vertical arc, but
// cannot keep moving through a chest that absorbed the last step's momentum.
export function contactMotion(p,dx,dz){
 const c=p.contact;
 if(!c||c.load<.08)return [dx,dz];
 const len=Math.hypot(c.x,c.z);
 if(len<.05)return [dx,dz];
 const nx=c.x/len,nz=c.z/len,hit=dx*nx+dz*nz;
 if(hit>=0)return [dx,dz];
 const shield=clip(c.load*.92,.06,.71);
 return [dx-hit*nx*shield,dz-hit*nz*shield];
}
export function contactPose(response,yaw,attacking,air){
 if(!response)return {side:0,depth:0,dip:0,roll:0,twist:0,guard:0};
 const cos=Math.cos(yaw),sin=Math.sin(yaw),x=response.x*cos-response.z*sin,z=response.x*sin+response.z*cos;
 const load=clip(response.load,0,1),ground=air?.48:1;
 const balance=clip((response.balance??0)/.145,0,1);
 const turn=1+.35*balance;
 return {side:.073*x*ground,depth:.085*z*ground,dip:(.068*load+.012*balance)*ground,
  roll:-x*.25*ground*turn,twist:x*.19*ground*turn,guard:load*(attacking?.61:.44)};
}

// Read a matchup on an athlete's reaction beat, not on every physics
// tick. A feint leaves a short believable recovery window. Extrapolation
// between reads keeps feet moving instead of replacing a target by jumps.
export function readMatchup(defender,mark,now,onBall){
 const interval=onBall?.118:.184;
 let r=defender.matchRead;
 if(!r||r.id!==mark.jersey||now-r.at>=interval){
  const old=r;
  r={id:mark.jersey,at:now,x:mark.x,z:mark.z,vx:mark.vx,vz:mark.vz,lean:0};
  if(old?.id===r.id){
   const turn=old.vx*r.vx+old.vz*r.vz;
   if(turn<-.8&&Math.hypot(old.vx,old.vz)>1.2&&Math.hypot(r.vx,r.vz)>1.2)r.lean=.22;
  }
  defender.matchRead=r;
 }
 const elapsed=now-r.at,lead=Math.min(.096,elapsed)*(1-r.lean);
 return {x:r.x+clip(r.vx*lead,-.34,.34),z:r.z+clip(r.vz*lead,-.34,.34)};
}

// Steering against contact is a constrained velocity problem. Require a
// real, directed cut to get a shoulder slip; a square chest still holds.
export function steerAlongContact(p,opponents,tx,tz,responsive=false){
 const speed=Math.hypot(tx,tz);
 if(speed<.08||p.jump>.46){p.cutStep=null;return [tx,tz];}
 if(!responsive||Math.abs(p.x)>6.66||p.z< -3.35||p.z>17.33){
  p.cutStep=null;
  let x=tx,z=tz;
  for(const d of opponents){
   const c=nearContact(p,d);
   if(!c)continue;
   const {nx,nz,gap}=c,into=x*nx+z*nz,tangent=Math.abs(x*nz-z*nx);
   // Near a boundary the automatic shoulder-slip is disabled, but a
   // deliberate retreat must still shed old closing momentum immediately.
   if(responsive&&into<-.23&&gap<.032){
    const incoming=p.vx*nx+p.vz*nz;
    if(incoming>0){p.vx-=incoming*nx*.75;p.vz-=incoming*nz*.75;}
   }
   if(into<=0||tangent<.19)continue;
   const remove=into*clip((.075-gap)/.092,0,1)*clip((tangent-.19)/(.46+.10*speed),0,1)*.94;
   x-=remove*nx;z-=remove*nz;
  }
  return [x,z];
 }
 const contacts=opponents.map(d=>nearContact(p,d)).filter(Boolean).sort((a,b)=>a.gap-b.gap);
 if(!contacts.length&&!(p.liveTorso&&p.cutStep)){p.cutStep=null;return [tx,tz];}
 // Keep a planted cut through its first exit step. Dropping the plant
 // the instant the shoulders clear changes the next frame's direction.

 let x=tx,z=tz,cutting=false;
 const step=p.cutStep;
 if(step){
  const ahead=tx*step.fx+tz*step.fz,toward=tx*step.x+tz*step.z;
  if(ahead<.75||toward<-.32)p.cutStep=null;
  else if(toward<(p.liveTorso?.83:.45)){
   const carry=(.45+(p.liveTorso?1.52:1.22)*clip(step.left/(p.liveTorso?.275:.23),0,1))*clip(ahead/speed,.45,1);
   x+=step.x*carry;z+=step.z*carry;cutting=true;
  }
 }
 for(const {d,nx,nz,gap} of contacts){
  const into=tx*nx+tz*nz,slide=tx*nz-tz*nx;
  // For a clear north/south (or east/west) drive, keep the requested
  // side. A slightly offset defender can otherwise reverse the tangent
  // and deflect a rightward thumb cut around the left shoulder.
  const requested=Math.abs(tz)>.94*Math.abs(tx)?tx*nz:-tz*nx;
  const sign=Math.sign(requested);
  const cross=Math.max(Math.abs(requested),slide*sign);
  const tight=clip((.078-gap)/.083,0,1);
  if(into<-.23&&tight>.55){
   const incoming=p.vx*nx+p.vz*nz;
   if(incoming>0){p.vx-=incoming*nx*.75;p.vz-=incoming*nz*.75;}
   continue;
  }
  if(into<.20||Math.abs(requested)<.35||tight<.34)continue;
  const side=clip((cross-.28)/.52,0,1);
  const nudge=sign*Math.min(into*(p.liveTorso?.89:.72),Math.max(0,speed*.82-cross))*tight*side;
  x+=nz*nudge;z-=nx*nudge;cutting=true;
  if(nudge*sign>.29){
   p.cutStep={x:nz*sign,z:-nx*sign,fx:nx,fz:nz,left:p.liveTorso?.275:.23};
  }
  if(tight>(p.liveTorso?.56:.70)&&cross>(p.liveTorso?.51:.56)&&!(d.cutCooldown>0)){
   d.cutRecovery=p.liveTorso?.42:.25;d.cutCooldown=.62;
   d.cutAxis={x:nz*sign,z:-nx*sign};
  }
  break;
 }
 if(!cutting)return [tx,tz];
 for(let i=0;i<5;i++)for(const {nx,nz,gap} of contacts){
  const into=x*nx+z*nz;
  const cap=Math.max(.04,gap*9);
  if(into>cap){x-=nx*(into-cap);z-=nz*(into-cap);}
 }
 // Never add speed beyond the capped stick request.
 const ratio=Math.min(1,speed/(Math.hypot(x,z)||1));
 return [x*ratio,z*ratio];
}
function nearContact(p,d){
 if(d.apron||Math.abs((p.jump??0)-(d.jump??0))>.50)return null;
 const dx=d.x-p.x,dz=d.z-p.z,span=Math.hypot(dx,dz);
 if(span>.79||span<.001)return null;
 const nx=dx/span,nz=dz/span,gap=span-contactRadius(p,d,nx,nz);
 return gap<=.078?{d,nx,nz,gap}:null;
}

// A defender who has committed his feet to a chest bump cannot instantly
// mirror the dribbler's first side step. Keep the forward/back read intact.
export function recoverFromCut(defender,aim,dt=1/120){
 const axis=defender.cutAxis,age=defender.cutRecovery??0;
 if(!axis||age<=0)return aim;
 const along=(aim.x-defender.x)*axis.x+(aim.z-defender.z)*axis.z;
 if(along<=0)return aim;
 const trim=along*(1-(1-clip(age/(defender.liveTorso?.42:.25),0,1))**2)*.92;
 if(defender.liveTorso){
  const toward=defender.vx*axis.x+defender.vz*axis.z;
  if(toward>0&&age>.18){
   const plant=toward*(1-Math.exp(-6*dt))*clip((age-.18)/.13,0,1);
   defender.vx-=axis.x*plant;defender.vz-=axis.z*plant;
  }
 }
 return {x:aim.x-axis.x*trim,z:aim.z-axis.z*trim};
}
