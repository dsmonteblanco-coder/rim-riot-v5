// One draw per wrist, shared between all five players on each team. Local
// +Y follows the fingers and +Z is the palm side. The fingers have their
// own tapered knuckle profiles but share one GPU curl morph.
import * as T from './vendor/three.module.min.js';
const sides=new Map();
function build(side,curl){
 const xyz=[],indices=[],digits=[];
 // Sweep an ellipse around each profile tangent so curved fingers retain
 // thickness at the fingertip. Root rings overlap the wrist/knuckle line.
 function sweep(rows,n){
  const offset=xyz.length/3;
  for(let j=0;j<rows.length;j++){
   const [x,y,z,width,depth]=rows[j];
   const a=rows[Math.max(j-1,0)],b=rows[Math.min(j+1,rows.length-1)];
   const tangent=new T.Vector3(side*(b[0]-a[0]),b[1]-a[1],b[2]-a[2]).normalize();
   const front=new T.Vector3(1,0,0).cross(tangent).normalize();
   const lateral=tangent.clone().cross(front).normalize();
   for(let k=0;k<n;k++){
    const t=k*2*Math.PI/n,u=width*Math.sin(t),v=depth*Math.cos(t);
    xyz.push(side*x+lateral.x*u+front.x*v,y+lateral.y*u+front.y*v,z+lateral.z*u+front.z*v);
    if(j===0)continue;
    const i=offset+(j-1)*n+k,h=offset+(j-1)*n+(k+1)%n;
    indices.push(i,h,i+n,h,h+n,i+n);
   }
  }
  const tip=xyz.length/3-n;
  for(let j=1;j<n-1;j++)indices.push(offset,offset+j+1,offset+j,tip,tip+j,tip+j+1);
  return {start:offset,end:xyz.length/3,tip};
 }
 sweep([
  [0,-.031,0,.026,.022],[0,-.016,0,.036,.029],
  [0,.007,0,.037,.030],[-.002,.034,.003,.045,.032],
  [-.003,.062,.004,.055,.032],[.001,.085,.003,.055,.026],
  [.001,.102,.003,.051,.022],[0,.113,.004,.040,.015],
  [0,.118,.005,.027,.008]
 ],12);
 for(let i=0;i<4;i++){
  const length=[.096,.105,.098,.078][i],width=[.0132,.0136,.0127,.0115][i];
  const start=(i-1.5)*.0245,spread=[-.019,-.006,.010,.025][i];
  const rootY=[.103,.107,.103,.096][i];
  const bend=(.22+.05*i)+curl*(1.40+.097*i);
  const rows=[];let y=rootY-.014,z=.004,prev=-.014;
  for(const [u,r] of [[-.014/length,.95],[.10,1],[.38,.86],[.46,.95],[.65,.79],[.74,.83],[.91,.72],[.98,.48],[1,.15]]){
   const d=u*length-prev,angle=bend*(u<.4?.24:u<.72?.69:1.12);
   y+=d*Math.cos(angle);z+=d*Math.sin(angle);prev=u*length;
   rows.push([start+spread*u*(1-curl*.86),y,z,width*r,width*r*.91]);
  }
  digits.push(sweep(rows,7));
 }
 digits.push(sweep([
  [-.020,.023,.013,.022,.018],[-.036,.039,.016,.021,.018],
  [-.052+.003*curl,.055,.022+.008*curl,.018,.016],
  [-.062+.012*curl,.070,.028+.015*curl,.016,.015],
  [-.071+.024*curl,.088,.031+.029*curl,.014,.013],
  [-.076+.033*curl,.101,.035+.036*curl,.012,.011],
  [-.076+.035*curl,.106,.037+.038*curl,.006,.006]
 ],8));
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(indices);
 g.computeVertexNormals();g.userData.digits=digits;return g;
}
export function handSurface(side,material){
 if(!sides.has(side)){
  const open=build(side,0),curled=build(side,1);
  open.morphAttributes.position=[curled.attributes.position];
  open.morphAttributes.normal=[curled.attributes.normal];
  open.computeBoundingSphere();sides.set(side,open);
 }
 const mesh=new T.Mesh(sides.get(side),material);
 mesh.name=side<0?'Left hand':'Right hand';return mesh;
}
