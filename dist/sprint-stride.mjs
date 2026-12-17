// Use a running lane and heel recovery, rather than lifting the whole knee
// into a march. The envelope follows the two back-swing peaks in the
// embedded CMU run take; depth and height are retargeted to contact time.
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
export function straightRun(speed,side,guard,load){
 return smooth((speed-2.1)/2.45)*(1-smooth((Math.abs(side)-.3)/1.0))*(1-guard)*(1-.80*clamp(load));
}
export function sprintRecovery(phase,power,carrying){
 const toeOff=smooth(phase/.32);
 const heelFold=toeOff*(1-smooth((phase-.37)/.46));
 const reach=smooth((phase-.42)/.40)*(1-smooth((phase-.81)/.19));
 const effort=power*(carrying?.83:1);
 return {rise:effort*(.151*heelFold+.014*reach),
  retract:effort*(.111*heelFold-.031*reach),roll:effort*(.35*heelFold-.09*reach)};
}
export function pushOffHeight(pitch){
 // Both sole models have their toes about .16 m forward of the ankle
 // and .08 m below it in bind. Rotate about that contact patch.
 return .16*Math.sin(pitch)+.08*(Math.cos(pitch)-1);
}

// A ball handler can have a lower speed cap than the generic sprint band.
// Require both meaningful speed and real sprint input for that lower band.
export function usesSprintClip(speed,priorGait,intended){
 const held=priorGait==='sprint';
 return speed>(intended?(held?3.85:4.15):(held?4.2:4.8));
}
