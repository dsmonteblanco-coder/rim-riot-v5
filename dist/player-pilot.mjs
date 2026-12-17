// Opt-in Mercer sculpt in the existing verified capture rig's bind frame.
// No bone offsets, weights, hierarchy or topology changes.
import * as T from './vendor/three.module.min.js';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const band=(x,a,b,c,d)=>smooth(a,b,x)*(1-smooth(c,d,x));
export function pilotVertex(part,x,y,z){
 const trunk=1-smooth(.27,.47,Math.abs(x));
 const upper=band(y,.22,.39,.52,.69)*trunk;
 const waist=band(y,-.05,.06,.22,.37)*trunk;
 const taper=band(y,-.69,-.49,-.27,-.06);
 if(part==='RR_Shorts'){
  const center=Math.sign(x)*.13;
  return [x-(x-center)*.13*taper,y,z*(1-.12*taper)];
 }
 const skin=part==='RR_Body';
 return [x*(1+.075*upper-.085*waist),y,z*(1+(skin?.075:.10)*upper-.06*waist)];
}
// Raw coordinates are normalized against hip-to-head length (about .54 m).
// The arms are authored almost horizontally; shaping radial to the limb
// centers adds deltoid / biceps / calf volume, not longer bones.
export function rebuildVertex(part,x,y,z){return athleteVertex(part,x,y,z,false);}
export function balancedVertex(part,x,y,z){return athleteVertex(part,x,y,z,true);}
function athleteVertex(part,x,y,z,balanced){
 const ax=Math.abs(x),sign=Math.sign(x),skin=part==='RR_Body',shorts=part==='RR_Shorts';
 const leg=band(y,-1.79,-1.56,-.33,-.12);
 const thigh=band(y,-.98,-.79,-.40,-.16);
 const calf=band(y,-1.83,-1.62,-1.27,-1.03);
 const hip=band(y,-.38,-.20,.04,.21);
 const inside=smooth(.085,.18,ax);
 const lx=sign*(.180+.024*smooth(-.15,-1.08,y)), lz=-.116+.107*smooth(-1.65,-.19,y);
 const legW=inside*leg*(.28*thigh+.34*calf);
 const legD=inside*leg*(.29*thigh+.36*calf);
 let X=x+legW*(x-lx)+.079*hip*x,Y=y,Z=z+legD*(z-lz)+.08*hip*z;
 if(shorts){
  // Allow room through the quadriceps and seat, including when the source kit
  // automatically lengthens its hem. Stay clear of the inner crotch seam.
  const allowance=band(y,-1.08,-.94,-.28,-.11)*inside;
  X+=.088*allowance*(x-lx)+.018*sign*allowance;
  Z+=.081*allowance*(z-lz)+.012*allowance*Math.tanh((z-lz)/.14);
  return [X,Y,Z];
 }
 const chest=band(y,.29,.46,.72,.93), shoulder=band(y,.48,.68,.87,1.03);
 const waist=band(y,-.10,.08,.34,.52), flank=1-smooth(.36,.57,ax);
 const torso=flank*(1-smooth(.89,1.00,y)*(1-smooth(.22,.32,ax)));
 X+=x*torso*(balanced ? .082*chest+.045*shoulder+.20*waist : .19*chest+.095*shoulder+.057*waist);
 const peel=1-smooth(.09,.29,ax),front=smooth(.045,.18,z);
 const chestDepth=z>.014?(balanced?.09:.158):(balanced?.13:.184);
 Z+=torso*(z-.014)*(chestDepth*chest+.05*shoulder+(balanced?.15:.064)*waist)-.016*front*chest*peel;
 if(skin){
  const upper=band(ax,.32,.51,.72,.88),fore=band(ax,.84,.98,1.19,1.48);
  const drop=band(ax,.37,.50,.59,.72), armBand=band(y,.63,.76,1.01,1.13);
  const arm=armBand*(balanced ? .15*upper+.19*fore : .32*upper+.23*fore);
  Y+=arm*(y-.900)-(balanced?.014:.030)*drop*armBand;
  Z+=arm*(z+.068)+.018*drop*armBand;
 }else{
  // An independent cloth allowance over the enlarged chest and armhole is
  // intentionally broad instead of pinning the fabric tightly to the muscle.
  const guard=(balanced ? .018*chest+.016*shoulder : .032*chest+.029*shoulder)*torso;
  X+=guard*(x+sign*.085*smooth(.23,.37,ax));
  Z+=guard*(z-.014)*1.7+(balanced?.008:.012)*chest*torso*Math.tanh((z-.014)/.15);
 }
 return [X,Y,Z];
}
export function selectMercerFit(search){
 if(search==null)return 'pilot'; // preserve the original explicit callable
 const q=new URLSearchParams(search);
 return q.get('rebuild')==='1'?'rebuild':q.get('player')==='pilot'?'pilot':null;
}
function fitFrame(o){
 const m={};o.skeleton.bones.forEach((b,i)=>{m[b.name]=new T.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert());});
 const hip=m.mixamorigHips, head=m.mixamorigHead,L=m.mixamorigLeftArm,R=m.mixamorigRightArm;
 if(!hip||!head||!L||!R)return null;
 const size=head.distanceTo(hip);
 if(size<1e-5)return null;
 const up=head.clone().sub(hip).normalize(),left=L.clone().sub(R);
 left.addScaledVector(up,-left.dot(up)).normalize();
 const f=new T.Vector3().crossVectors(left,up);
 return new T.Matrix4().makeScale(1/size,1/size,1/size).multiply(new T.Matrix4().makeBasis(left,up,f).transpose()).multiply(new T.Matrix4().makeTranslation(-hip.x,-hip.y,-hip.z)).multiply(o.bindMatrix);
}
export function applyPilotShell(model,{search,mercer=true}={}){
 const mode=mercer&&selectMercerFit(search);
 if(!mode)return [];
 const changed=[];
 model.traverse(o=>{
  if(!o.isSkinnedMesh||!['RR_Body','RR_Jersey','RR_Shorts'].includes(o.name)||o.userData.pilotShell)return;
  const base=o.geometry,P=base.getAttribute('position'),N=base.getAttribute('normal'),frame=fitFrame(o);
  if(!frame||!P||!N)return;
  const inverse=frame.clone().invert(),forwardNormals=new T.Matrix3().getNormalMatrix(frame),backNormals=new T.Matrix3().getNormalMatrix(inverse);
  const points=new Float32Array(P.count*3),normals=new Float32Array(P.count*3),v=new T.Vector3(),n=new T.Vector3(),h=.0005;
  const transform=mode==='rebuild'?(new URLSearchParams(search).get('fit')==='balanced'?balancedVertex:rebuildVertex):pilotVertex;
  const at=(x,y,z)=>transform(o.name,x,y,z), jac=new T.Matrix3();
  for(let i=0;i<P.count;i++){
   v.fromBufferAttribute(P,i).applyMatrix4(frame);
   const {x,y,z}=v, [X,Y,Z]=at(x,y,z);
   v.set(X,Y,Z).applyMatrix4(inverse).toArray(points,3*i);
   n.fromBufferAttribute(N,i).applyMatrix3(forwardNormals);
   const a=at(x+h,y,z),b=at(x-h,y,z),c=at(x,y+h,z),d=at(x,y-h,z),e=at(x,y,z+h),f=at(x,y,z-h);
   // Transform the original custom normals by the inverse transpose of
   // the warp. Unlike recomputing split vertices, this keeps seams smooth.
   jac.set((a[0]-b[0])/(2*h),(c[0]-d[0])/(2*h),(e[0]-f[0])/(2*h),
    (a[1]-b[1])/(2*h),(c[1]-d[1])/(2*h),(e[1]-f[1])/(2*h),
    (a[2]-b[2])/(2*h),(c[2]-d[2])/(2*h),(e[2]-f[2])/(2*h));
   n.applyMatrix3(jac.invert().transpose()).applyMatrix3(backNormals).normalize().toArray(normals,3*i);
  }
  o.geometry=base.clone();
  o.geometry.setAttribute('position',new T.BufferAttribute(points,3));
  o.geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
  o.geometry.computeBoundingBox();
  o.geometry.computeBoundingSphere();
  o.boundingBox=null;o.boundingSphere=null;
  o.userData.pilotShell=mode;
  changed.push(o.name);
 });
 return changed;
}

// Only after dressKit has generated its UV/piping attributes. The inherited
// atlas can mark segments of an armhole, a folded seam, and the waistband as
// bright trim irregularly. Use solid cloth on those bands for this sculpt;
// maintain the side seam, lower hem and the wordmark/decal coordinates.
export function stabilizeMercerTrims(model){
 const done=[];
 model.traverse(o=>{
  if(!o.isSkinnedMesh||o.userData.pilotShell!=='rebuild'||o.userData.mercerTrim||
   !['RR_Jersey','RR_Shorts'].includes(o.name))return;
  const g=o.geometry,kit=g.attributes.kitA,P=g.attributes.position;
  if(!kit||kit.itemSize<4||g.userData.mercerTrim)return;
  if(o.name==='RR_Jersey'){
   const frame=fitFrame(o), inv=frame?.clone().invert(),v=new T.Vector3();
   for(let i=0;i<kit.count;i++){
    if(frame&&P){
     v.fromBufferAttribute(P,i).applyMatrix4(frame);
     const rim=(1-smooth(.8,2.4,kit.getX(i)))*band(v.y,.55,.71,.95,1.07)*smooth(.24,.37,Math.abs(v.x));
     if(rim>0){v.x-=Math.sign(v.x)*.012*rim;v.applyMatrix4(inv);P.setXYZ(i,v.x,v.y,v.z);}
    }
    // Constant across the entire panel: no derivative-driven threshold
    // shimmer where the formerly piped triangle met unmarked cloth.
    kit.setX(i,9);
   }
   if(P){P.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();}
  }else{
   for(let i=0;i<kit.count;i++)if(kit.getW(i)<1.14)kit.setX(i,9);
  }
  kit.needsUpdate=true;o.userData.mercerTrim=true;g.userData.mercerTrim=true;done.push(o.name);
 });
 return done;
}
