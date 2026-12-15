// Round 15: dribble moves. One move at a time per handler (p.move). Ball-switching moves (crossover, between the
// legs, behind the back, spin) reuse the crossover hand-switch machinery with their own duration and ball path;
// hesitation / in-and-out and step-back keep the hand and change the body's speed. A move read at mid-move can
// make the nearest defender stumble (ratings: handler vs defender quickness, timing vs the defender's momentum).
export const MOVES={
 cross:{dur:.34,sw:true,fwd:.095,side:0},
 btl:{dur:.42,sw:true,fwd:-.33,side:0},      // ball under the hips, between the feet
 btb:{dur:.46,sw:true,fwd:-.62,side:0},      // ball behind the pelvis
 hesi:{dur:.52,sw:false,fwd:.05,side:-.18},  // in-and-out: ball shows to the middle, comes back, burst
 spin:{dur:.6,sw:true,fwd:0,side:0},
 stepback:{dur:.5,sw:false,fwd:.02,side:0},
};
export const MOVE_KINDS=Object.keys(MOVES);
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export const moveOf=p=>p.move?MOVES[p.move.kind]:null;
// Steering while a move (or a stumble) is on. Returns [x,z,max].
export function moveSteer(p,x,z,max){
 if(p.stumble>0)max*=.38;
 const m=p.move;if(!m)return [x,z,max];
 const u=m.t/m.dur,fx=Math.sin(m.face0),fz=Math.cos(m.face0);
 if(m.kind==='hesi'){
  if(u<.42)return [x,z,max*.28];
  const a=Math.hypot(x,z);return a>.1?[x/a,z/a,max*1.25]:[fx,fz,max*1.2];
 }
 if(m.kind==='stepback'){
  if(u>.12&&u<.72)return [-fx,-fz,3.7];
  return [x,z,max*.45];
 }
 if(m.kind==='spin'){
  // roll off the defender: a curved path to the spin side, then downhill
  const s=m.dir,ang=m.face0+s*(1.15-.6*u),dx=Math.sin(ang),dz=Math.cos(ang);
  return [dx,dz,Math.min(max,3.3)];
 }
 return [x,z,max*.93];
}
export function startMove(g,p,kind,dir=null){
 const M=MOVES[kind];if(!M||p.move||(p.moveCd??0)>0)return false;
 p.move={kind,t:0,dur:M.dur,face0:p.face,dir:dir??(-(p.hand||1)),read:false};
 if(kind!=='cross')g.events.push('move '+kind);
 return true;
}
// Called once per tick for the handler. Returns 'end' when the move finishes.
export function moveTick(g,p,dt,opponents,rng){
 const m=p.move;if(!m)return null;
 m.t+=dt;const u=m.t/m.dur;
 if(m.kind==='spin')p.face=m.face0+m.dir*2*Math.PI*clamp(u,0,1)*-1;
 if(!m.read&&u>=.45){
  m.read=true;
  let d=null,best=1.9;
  for(const o of opponents){const r=Math.hypot(o.x-p.x,o.z-p.z);if(r<best&&(o.jump||0)<.05){best=r;d=o;}}
  if(d){
   const skill=((p.prof?.quick??1)-(d.prof?.quick??1));
   const lean=Math.hypot(d.vx||0,d.vz||0)>1.4?.12:0; // caught moving = more likely to stumble
   const base={cross:.22,btl:.2,btb:.2,hesi:.24,spin:.26,stepback:.12}[m.kind];
   const chance=clamp(base+skill*.7+lean+(best<1.1?.06:0),.06,.5);
   if(rng()<chance){
    d.stumble=.5+.2*rng();
    const ax=-(p.z-d.z),az=(p.x-d.x),n=Math.hypot(ax,az)||1,s=m.dir||1; // shove the defender's momentum the wrong way
    d.vx=(d.vx||0)*.4+ax/n*s*1.1;d.vz=(d.vz||0)*.4+az/n*s*1.1;
    g.events.push('defender stumbles');m.beat=true;
   }
  }
 }
 if(m.t>=m.dur){p.move=null;p.moveCd=m.kind==='cross'?0:.3;if(m.kind==='spin')p.face=m.face0;return 'end';}
 return null;
}
// CPU handlers: use a move when a defender is up on them, a few times a possession at most.
export function cpuMovePick(g,p,defDist,range,rng){
 if(defDist>1.35||(p.moveCd??0)>0||p.move)return null;
 if(range>6.2&&rng()<.35)return 'stepback';
 const r=rng();
 return r<.32?'cross':r<.5?'btl':r<.64?'btb':r<.82?'hesi':'spin';
}

export function swipeMove(dx,dy,tapGap){
 const d=Math.hypot(dx,dy);
 if(d<22)return tapGap<320?'btb':'cross';
 const a=Math.atan2(-dy,dx)*180/Math.PI; // 90 = up, -90 = down
 if(a>55&&a<125)return 'hesi';
 if(a<-65&&a>-115)return 'stepback';
 if(a<-25&&a>-155)return 'btl';
 if(Math.abs(dx)>110)return 'spin';
 return 'cross';
}
