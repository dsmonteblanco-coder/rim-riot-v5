const G=9.81,R=.123,COEFFICIENT=.78;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,u)=>a+(b-a)*u;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
export function dribbleCycle(height){
 const h=height-R;
 const rebound=Math.sqrt(2*G*h);
 const incident=rebound/COEFFICIENT;
 const push=Math.sqrt(incident**2-rebound**2);
 const down=(incident-push)/G,up=rebound/G;
 return {height,push,incident,rebound,down,up,len:down+up};
}
// Live dribble: the palm accelerates the ball down for a short stroke.
// Match its release speed to the same impact/restitution and airborne
// height as before, with continuous position and speed at release.
export function liveDribbleCycle(height){
 const h=height-R,rebound=Math.sqrt(2*G*h),incident=rebound/COEFFICIENT;
 const stroke=.095,impulse=(G*stroke+Math.sqrt((G*stroke)**2+4*(incident**2-rebound**2)))*.5;
 const push=impulse/stroke,down=stroke+(incident-impulse)/G,up=rebound/G;
 return {height,push,stroke,impulse,incident,rebound,down,up,len:down+up};
}
export function sampleBounce(clock,cycle){
 const t=clock%cycle.len;
 let y,vy;
 if(t<cycle.down){
  const u=t/cycle.down,entry=(cycle.entryHeight??cycle.height)-cycle.height;
  const s=t-(cycle.stroke??0);
  if(cycle.stroke&&s<0){y=cycle.height-.5*cycle.push*t*t;vy=-cycle.push*t;}
  else if(cycle.stroke){y=cycle.height-.5*cycle.impulse*cycle.stroke-cycle.impulse*s-G*s*s*.5;vy=-cycle.impulse-G*s;}
  else{y=cycle.height-cycle.push*t-G*t*t*.5;vy=-cycle.push-G*t;}
  y+=entry*(1-smooth(u));vy-=entry*6*u*(1-u)/cycle.down;
 }
 else{const s=t-cycle.down;y=R+cycle.rebound*s-G*s*s*.5;vy=cycle.rebound-G*s;}
 const d=t/cycle.len;
 // The hand only owns the push and pickup ends of a dribble, not the floor impact.
 const grip=cycle.stroke?(t<cycle.down?1-smooth((t-.039)/.089):
  1-smooth((cycle.len-t-.038)/.117)):1-smooth((Math.min(d,1-d)-.018)/.245);
 return {y:Math.max(R,y),vy,phase:d,grip,contact:t>=cycle.down};
}
export function updateBounce(p,dt,live=false){
 const create=live?liveDribbleCycle:dribbleCycle;
 const speed=Math.hypot(p.vx,p.vz);
 let d=p.bounce;
 if(!d){d=p.bounce={time:0,cycle:create(live?mix(1.04,.86,clamp(speed/4.6)):mix(1.01,.72,clamp(speed/4.6))),impacts:0};}
 const prior=d.time;
 d.time+=dt;
 if(prior<d.cycle.down&&d.time>=d.cycle.down)d.impacts++;
 if(d.time>=d.cycle.len){
  d.time-=d.cycle.len;const apex=d.cycle.height;
  const target=live?mix(1.04,.86,clamp(speed/4.6)):mix(1.01,.72,clamp(speed/4.6));
  const delta=live?.13:.15;
  d.cycle={...create(clamp(target,apex-delta,apex+delta)),entryHeight:apex};
 }
 return d;
}
export function defaultBounce(){return dribbleCycle(1.01);}
export function steerGuard(p,tx,tz,dt,braking=false){
 let dx=tx-p.vx,dz=tz-p.vz;
 const current=Math.hypot(p.vx,p.vz),target=Math.hypot(tx,tz);
 const turn=current>.45&&target>.45&&p.vx*tx+p.vz*tz<current*target*.54;
 const a=braking?19:turn?13.1:16.6;
 const limit=a*dt,m=Math.hypot(dx,dz);
 if(m>limit){dx*=limit/m;dz*=limit/m;}
 p.vx+=dx;p.vz+=dz;
}
export function bodyContact(a,b,nx,nz,dt){
 // Impulse removes closing speed only. Tangential velocity remains available
 // for a cut around the defender instead of losing the entire movement vector.
 const close=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
 if(close<=0)return 0;
 const push=close*Math.min(.73,dt*31);
 a.vx-=push*.77*nx;a.vz-=push*.77*nz;b.vx+=push*.23*nx;b.vz+=push*.23*nz;
 return push;
}
export function pickUp(from,to,age){
 const u=smooth(age);
 return {x:mix(from.x,to.x,u),y:mix(from.y,to.y,u),z:mix(from.z,to.z,u)};
}
