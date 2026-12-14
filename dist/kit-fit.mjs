// Render-only changes: retain the gameplay skeleton's reach and contact
// positions while shifting the visual waist, sizing the head and tailoring
// the uniform around both ribcage and pelvis.
const smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);};
export function kitFit({height=1.06,width=1,face=1}={}){
 const build=Math.max(-1,Math.min(1,(width-1)/.13));
 return {hipRise:.069+.012*build,hipWidth:.973+.036*build,
  shoulder:1+.046*build,head:Math.max(.90,Math.min(1.02,.950/Math.sqrt(height/1.06)*Math.sqrt(face))),
  hem:.77-.035*build};
}
export function hemFollow(y){return smooth((y+.045)/.325);}
export function armhole(phi,y){
 const lat=Math.abs(Math.sin(phi)),top=smooth((y-.23)/.23)*(1-smooth((y-.491)/.071));
 return .056*lat**6*top;
}
export function drape(phi,y){
 // Broad side folds, faint central cloth; no noisy radial corrugation.
 const lower=1-smooth((y-.01)/.37),side=.53+.47*Math.abs(Math.sin(phi));
 return lower*side*(.0058*Math.sin(3*phi+y*19)+.0031*Math.sin(5*phi-y*16));
}
