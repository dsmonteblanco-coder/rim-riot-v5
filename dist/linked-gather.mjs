// One vertical path from the floor bounce to the launch position. The
// existing solver still owns lateral travel, the takeoff arc and flight.
const floor=.123;
const unit=t=>Math.max(0,Math.min(1,t));
function hermite(t,a,b,y0,v0,y1,v1){
 const d=b-a,u=unit((t-a)/d),q=u*u,r=q*u;
 return (2*r-3*q+1)*y0+(r-2*q+u)*d*v0+(-2*r+3*q)*y1+(r-q)*d*v1;
}
export function linkedGatherHeight(t,impact,bounceVelocity,pull,jump,releaseHeight=2.23){
 if(t<impact||impact<=0||pull.takeoffAt-impact<.21)return null;
 const receive=impact+.168;
 if(t<receive)return hermite(t,impact,receive,floor,bounceVelocity,.89,2.5);
 if(t<pull.takeoffAt)return hermite(t,receive,pull.takeoffAt,.89,2.5,1.43,3.8);
 return hermite(t,pull.takeoffAt,pull.releaseAt,1.43,3.8,releaseHeight,1.15)+jump;
}
