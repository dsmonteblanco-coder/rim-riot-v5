import * as T from './vendor/three.module.min.js';
const v=()=>new T.Vector3();
const q=()=>new T.Quaternion();
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};

export function makeSpineChain(){
 const mid=.185,hinge=new T.Vector3(0,mid,0);
 const a=v(),b=v(),m=v(),center=v(),rotation=q(),tilt=q(),curve=new T.Euler();
 let chest,pelvis,hipWidth;
 return {
  set(upper,lower,width,pose={}){
   chest=upper;pelvis=lower;hipWidth=width;
   a.copy(hinge).applyQuaternion(lower.quaternion).add(lower.position);
   b.copy(hinge).applyQuaternion(upper.quaternion).add(upper.position);
   center.copy(a).lerp(b,.43);
   center.x+=pose.x??0;center.z+=pose.z??0;
   rotation.copy(lower.quaternion).slerp(upper.quaternion,.43);
   tilt.setFromEuler(curve.set(pose.pitch??0,pose.yaw??0,pose.roll??0));
   rotation.multiply(tilt);
  },
  point(out,x,y,z){
   // Keep waist seam and clavicles on their exact existing anchors. In
   // between, bend around a moving lumbar hinge rather than rotating
   // the whole jersey around one point at the pelvis.
   if(y>=.365)return out.set(x,y,z).applyQuaternion(chest.quaternion).add(chest.position);
   m.set(x,y-mid,z).applyQuaternion(rotation).add(center);
   if(y<=mid){
    out.set(x*hipWidth,y,z).applyQuaternion(pelvis.quaternion).add(pelvis.position);
    return out.lerp(m,smooth((y+.025)/(mid+.025)));
   }
   out.set(x,y,z).applyQuaternion(chest.quaternion).add(chest.position);
   return out.lerp(m,1-smooth((y-mid)/(.365-mid)));
  }
 };
}
