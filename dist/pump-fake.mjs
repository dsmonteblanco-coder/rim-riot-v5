export const TAP_SHOOT_SECONDS=.165;
export const FAKE_RELOAD=.34;
const smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);};
// Continuous pickup into a brief convincing set, then back to the chest.
// No fake duration ever changes the actual jump shot's timing.
export function pumpShape(age){
 const acquire=smooth(age/.143);
 const peak=smooth(age/.12)*(1-smooth((age-.117)/.225));
 return {acquire,peak,hold:.62+.38*peak};
}

// A quick fake may start the gather but should never flash the shot UI.
// Short/long classification and meter gating use the same wall clock.
export function hideMeterForTap(match,charge,held,now){
 return !!(match&&charge&&!charge.freeThrow&&held?.charge===charge&&
  now-held.at<TAP_SHOOT_SECONDS*1000);
}
