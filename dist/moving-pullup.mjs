// Shot-relative SI units. Sample from one immutable entry snapshot, never from
// the previous frame: the same foot contacts play at 30/60/120 Hz.
const unit=x=>Math.min(1,Math.max(0,x));
const ease=x=>{const u=unit(x);return u*u*(3-2*u);};
const num=x=>Number.isFinite(x)?x:0;
export function createMovingPullup({vx=0,vz=0,face=0}={}){
 vx=num(vx); vz=num(vz);
 // Guard pathological inputs without flattening normal drive speeds.
 const scale=Math.min(1,8/(Math.hypot(vx,vz)||1));
 vx*=scale; vz*=scale;
 const speed=Math.hypot(vx,vz);
 return Object.freeze({vx,vz,face:num(face),firstPlantAt:.139,plantAt:.257,
  takeoffAt:.40,releaseAt:.60,landAt:.90,endAt:1.04,
  carry:Math.min(.055,.28/(speed||1)),height:.33});
}

export function sampleMovingPullup(s,elapsed){
 const t=elapsed===Infinity?s.endAt:Math.max(0,num(elapsed));
 const b=s.plantAt, u=unit(t/b), recover=s.endAt-s.landAt;
 const r=unit((t-s.landAt)/recover);
 // Integral of braking speed; the small residual runs unchanged through
 // flight, then bleeds off only once the feet can push against the floor.
 const travel=(1-s.carry)*b*(1-(1-u)**3)/3+
   s.carry*(Math.min(t,s.landAt)+recover*(r-r**3+.5*r**4));
 const speed=(1-s.carry)*(1-u)**2+s.carry*(1-ease(r));
 const firstPlant=ease(t/s.firstPlantAt);
 const secondPlant=ease((t-.091)/(b-.091));
 const plant=(firstPlant+secondPlant)*.5;
 // Ball pickup begins while the lead foot is still reaching; full
 // possession before the legs uncoil. The guide hand can track gather.
 const gather=ease((t-.025)/.27);
 const load=ease(t/(b+.025))*(1-ease((t-b-.025)/(s.takeoffAt-b-.025)));
 // Parabolic free flight, with short toe-off and landing transitions so
 // rendered lift and its derivative both join the ground pose continuously.
 const half=(s.landAt-s.takeoffAt)/2;
 const a=Math.max(0,Math.min(t-s.takeoffAt,s.landAt-t)), edge=.035;
 const f=unit(a/edge);
 const h=a<edge?edge*f*f*(2-f):a;
 const rate=a<edge?f*(4-3*f):1;
 const lift=s.height*(h/half)*(2-h/half);
 const vy=(t<s.takeoffAt+half?1:-1)*2*s.height*(1-h/half)*rate/half;
 return {x:s.vx*travel,z:s.vz*travel,vx:s.vx*speed,vz:s.vz*speed,
  firstPlant,secondPlant,plant,gather,load,lift,vy,
  released:t>=s.releaseAt,done:t>=s.endAt};
}
