// Visual-only critically damped spine and hip offsets. Match positioning,
// ball release, wrist/ball contact and planted shoes remain authoritative.
const limits=[1.72,2.75,1.85,2.30,4.40,4.05,4.45,4.70,4.25,4.45,5.5,5.5];
export function bodyFlow(prior,target,dt){
 if(!prior)return {value:target.slice(),velocity:target.map(()=>0)};
 if(dt<=0)return prior;
 const slices=Math.ceil(dt/.025),h=dt/slices,w=31,e=Math.exp(-w*h);
 for(let step=0;step<slices;step++)for(let i=0;i<target.length;i++){
  const x=prior.value[i]-target[i],velocity=prior.velocity[i],d=velocity+w*x;
  const next=target[i]+(x+d*h)*e;
  const max=h*limits[i],advance=Math.max(-max,Math.min(max,next-prior.value[i]));
  prior.value[i]+=advance;
  prior.velocity[i]=Math.abs(advance)>=max?advance/h:(velocity-w*d*h)*e;
 }
 return prior;
}
// A player can release before their animation reaches the default release
// image. Start from the last displayed take phase and converge in flight.
const smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);};
export function sharedRelease(nominal,from,releaseAge){
 const u=smooth(releaseAge/.105);
 return from==null?nominal:nominal*u+from*(1-u);
}
