// Full-body locomotion layer: footfall sets the rhythm; acceleration
// controls posture. Values are in metres and radians and operate in
// player space. The simulation, foot plants, and ball are not retimed.
const limit=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{const t=limit(x,0,1);return t*t*(3-2*t);};
// Center of pressure in rig space. A lifted shoe never gets weight;
// toe-off gives up load progressively, rather than snapping the waist
// over a now airborne contact.
export function shoeSupport(feet,x,z,face){
 const c=Math.cos(face),s=Math.sin(face);
 let lateral=0,fore=0,total=0;
 for(const shoe of feet){
  const contact=shoe.mode==='plant'?1:shoe.mode==='toe'?mix(.65,.22,smooth((shoe.pitch??0)/.38)):0;
  if(!contact)continue;
  const dx=shoe.x-x,dz=shoe.z-z;
  lateral+=contact*(dx*c-dz*s);fore+=contact*(dx*s+dz*c);total+=contact;
 }
 return total?{side:lateral/total,depth:fore/total,contact:Math.min(1,total)}:{side:0,depth:0,contact:0};
}
export function courtMovement(prior,q){
 const {dt,vx,vz,face,step,left,guard,on,footLead,support,supportDepth,supportContact}=q;
 const speed=Math.hypot(vx,vz),c=Math.cos(face),s=Math.sin(face);
 const old=prior??{vx,vz,ax:0,az:0,turn:0,face,fwd:0,brake:0,bank:0};
 const blend=(hz)=>1-Math.exp(-hz*Math.min(.10,dt)),sample=Math.max(.005,dt);
 const ax=mix(old.ax,limit((vx-old.vx)/sample,-22,22),blend(9.5));
 const az=mix(old.az,limit((vz-old.vz)/sample,-22,22),blend(9.5));
 const dyaw=Math.atan2(Math.sin(face-old.face),Math.cos(face-old.face));
 const turn=mix(old.turn,limit(dyaw/sample,-7,7),blend(10));
 const depth=vx*s+vz*c,side=vx*c-vz*s,aF=ax*s+az*c,aS=ax*c-az*s;
 const active=smooth((speed-.38)/2.15),spring=smooth((speed-2.2)/3.0);
 const fwd=mix(old.fwd,smooth((depth-.20)/1.42)*active*(1-guard)*smooth((aF-1.7)/9),blend(13));
 const brake=mix(old.brake,smooth((-aF-2.4)/10)*(1-guard)*smooth((Math.max(depth,old.vx*s+old.vz*c)-.12)/1.28),blend(13));
 const bank=mix(old.bank,limit(aS*.010+turn*.017+side*.008,-.19,.19)*active,blend(12));
 // Support starts compressed on impact, rises through toe-off, and
 // produces opposite rotations at hips and ribcage.
 const phase=Math.PI*step, across=mix(old.across??0,limit((footLead??(left?1:-1)*Math.cos(phase))*1.61,-1,1),blend(27));
 const rise=Math.sin(phase)**2, pulse=Math.sin(phase*2);
 const stride=active*(1-.80*guard);
 const dip=.083*brake+.024*fwd+.036*guard*(1-spring);
 const pitch=.065+spring*.19+.23*fwd-.23*brake+.159*guard-.062*spring*guard;
 // Mercer: give the body mass over the support foot, not the moving shoe.
 // The feet already own contact. This is a visual weight transfer only.
 const weight=support==null?0:mix(old.weight??0,
  limit(support*.31,-.125,.125)*Math.max(active*.58,guard*.69,brake*.88),blend(14));
 const compression=support==null?0:mix(old.compression??0,
  (.024*(1-rise)*guard+.029*brake+.028*smooth(Math.abs(aS)/13)*active),blend(17));
 const armLead=support==null?null:mix(old.armLead??0,-across,blend(brake>.18?18:24));
 // The trunk settles over the loaded stance during a cut or stop;
 // don't pull the body backward over a sprinting support ankle.
 const balance=supportDepth==null?0:mix(old.balance??0,
  limit(supportDepth*.15,-.065,.065)*(supportContact??1)*Math.max(.64*guard,.88*brake,.22*fwd),blend(12));
 return {
  vx,vz,ax,az,turn,face,fwd,brake,bank,weight,compression,armLead,balance,
  active,stride,spring,guard,step,left,on,across,
  pitch:pitch+stride*.026*pulse,bank,
  hipY:-dip-compression+stride*(.010+.017*spring)*(rise-.29),
  hipPitch:.050*spring+.055*fwd-.062*brake,
  hipYaw:-across*(.072+.086*spring)*stride+.051*turn*active/4,
  chestYaw:across*(.108+.115*spring)*stride-.053*turn*active/4,
  sway:across*(.022+.014*guard)*active-.18*bank+weight,
  chestShift:stride*(.028+.047*spring)+.078*fwd-.055*brake+balance*.82,
  headPitch:-.73*pitch+.106*spring,
  headRoll:.65*bank,
  side:limit(side/3.4,-1,1)
 };
}
export function courtWrist(m,side,scoring){
 const clock=(side===(m.left?-1:1)?1:-1)*Math.cos(Math.PI*m.step+.37);
 // Opposite the actual forward shoe, including a shorter last step when
 // braking. The result doesn't jump to an arbitrary phase at a stop.
 const swing=m.armLead==null?clock:mix(clock,side*m.armLead,.16+.64*m.brake);
 const f=Math.max(0,swing),bk=Math.max(0,-swing);
 const scale=(.68+.32*m.spring)*(m.armLead==null?1:1-.47*m.brake);
 // Sprint arm is forward and up, then drops and drives backward.
 // Keep the dribbler's free hand lower and open, without copying the ball hand.
 const x=side*(.06-.075*f+.047*bk+(m.on?.043:0));
 const y=-.315+(.34*f-.034*bk)*scale-(m.on?.074*f:0);
 const z=(.415*f-.31*bk)*scale+(m.on?.061:0);
 const w=m.guard, lane=side*m.side;
 return {x:mix(x,side*(.32+.086*lane),w),y:mix(y,-.16+.095*lane+(scoring?.095:0),w),
  z:mix(z,.26+.083*lane,w),swing};
}

// The free heel recovers behind the athlete and the shoe reaches forward
// near the end of the stride. Keep this completely off the planted foot.
export function runHeelRecovery(phase,speed,carrying,guard=0){
 const drive=smooth((speed-2.67)/2.24)*(1-guard);
 const bend=smooth(phase/.24)*(1-smooth((phase-.24)/.46));
 const extend=smooth((phase-.38)/.40)*(1-smooth((phase-.78)/.22));
 const load=drive*(carrying?.66:1);
 return {rise:(.115*bend+.019*extend)*load,reach:(-.095*bend+.029*extend)*load,ankle:(.25*bend-.13*extend)*load};
}
