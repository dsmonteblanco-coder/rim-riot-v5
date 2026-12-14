import * as T from './vendor/three.module.min.js';

// One welded surface, not two tubes tucked into a third mesh. The waist
// halves share indices all the way through the curved saddle at the crotch.
// Only the waist and the two hems are open boundary loops.
const tau=2*Math.PI;
const lengths=[0,.11,.23,.37,.53,.67,.755,.777];
const reach=[0,.22,.55,.84,1,1,1,1];
const widths=[.12,.132,.134,.133,.130,.124,.122,.121];
const depths=[.135,.148,.146,.138,.131,.119,.116,.115];
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export function createConnectedShorts(parent,{sides=24,away=false,hero=true}={}){
 const S=sides;
 const g=new T.BufferGeometry(),ids=[],vertices=[],shared=new Map(),colors=[];
 const fabric=new T.Color(hero?'#432b43':away?'#8e2827':'#093e48'),seam=new T.Color(hero?'#9a634b':away?'#e99a6a':'#55cabe'),color=new T.Color();
 const rings=[[],[]];
 for(let leg=0;leg<2;leg++){
  const sign=leg===0?-1:1;
  for(let row=0;row<lengths.length;row++){
   const ring=[];
   for(let k=0;k<S;k++){
    const a=tau*k/S,x=Math.sin(a),z=Math.cos(a);
    const outside=sign*x>1e-7;
    // Front/back anchors and the inter-leg saddle are welded, not just
    // placed within the same position tolerance.
    const saddle=row===0&&!outside,key=saddle?Math.min(k,S-k):null;
    if(saddle&&shared.has(key)){ring.push(shared.get(key));continue;}
    const i=vertices.length;
    if(saddle)shared.set(key,i);
    vertices.push({leg,row,x,z,outside});ring.push(i);
    color.copy(fabric);
    // Two broad fabric panels and narrow taped outseams make the shape
    // read as a sewn uniform rather than a single shaded plastic shell.
    if(outside){
     const panel=Math.pow(Math.abs(x),8);
     const tape=Math.pow(Math.abs(x),80);
     color.lerp(seam, .075*panel+.42*tape);
    }
    if(row===0)color.multiplyScalar(.72);
    else if(row===lengths.length-1)color.lerp(seam,.77);
    else color.multiplyScalar(1+.068*z+.029*Math.sin(a*3));
    colors.push(color.r,color.g,color.b);
   }
   rings[leg].push(ring);
   if(row)for(let k=0;k<S;k++){
    const j=(k+1)%S,prior=rings[leg][row-1];
    ids.push(prior[k],ring[k],prior[j],prior[j],ring[k],ring[j]);
   }
  }
 }
 const pos=new T.BufferAttribute(new Float32Array(vertices.length*3),3);
 g.setIndex(ids);g.setAttribute('position',pos);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide}));
 mesh.name=hero?'MercerConnectedShorts':'RosterConnectedShorts';mesh.frustumCulled=false;parent.add(mesh);
 const p=V(),target=V(),u=[V(),V()],f=[V(),V()],d=[V(),V()],worldZ=V(0,0,1),beltRight=V();
 function pose(hip,hipQ,thighs,legacy=false){
  beltRight.set(1,0,0).applyQuaternion(hipQ);
  for(let leg=0;leg<2;leg++){
   const [a,b]=thighs[leg];d[leg].subVectors(b,a).normalize();
   if(legacy)u[leg].crossVectors(worldZ,d[leg]);
   else u[leg].copy(beltRight).addScaledVector(d[leg],-beltRight.dot(d[leg]));
   if(u[leg].lengthSq()<.018)u[leg].crossVectors(worldZ,d[leg]);
   u[leg].normalize();
   f[leg].crossVectors(d[leg],u[leg]).normalize();
  }
  for(let i=0;i<vertices.length;i++){
   const {leg,row,x,z,outside}=vertices[i],sign=leg===0?-1:1;
   const saddle=!outside?.235*Math.pow(Math.abs(x),.69):0;
   const y=.006-.49*lengths[row]-saddle*(1-.40*reach[row]);
   const wx=outside?x*(.203+.050*Math.min(1,lengths[row]*3)):0;
   const seat=1-Math.min(1,Math.abs(lengths[row]-.17)/.24);
   const backTrim=legacy?1:1-Math.max(0,-z)*(.15*(1-.42*reach[row])+.065*seat);
   const wz=z*(.135+(.149-.135)*Math.min(1,lengths[row]*4))*backTrim;
   p.set(wx,y,wz).applyQuaternion(hipQ).add(hip);
   if(row){
    const [a,b]=thighs[leg];
    // Slightly wider on the outside and below the waist so the body does
    // not emerge along the side when the raised thigh takes a long step.
    const fold=(.005*Math.sin(x*4.8+row*.75)+.003*z)*Math.sin(Math.PI*lengths[row]);
    target.copy(a).lerp(b,lengths[row]).addScaledVector(u[leg],x*(widths[row]+fold)+sign*.007)
     .addScaledVector(f[leg],z*(depths[row]+fold)*backTrim);
    if(!outside&&row<4){const inside=Math.pow(Math.abs(x),.7);target.y-=(.155-.29*lengths[row])*inside;}
    p.lerp(target,reach[row]);
   }
   pos.setXYZ(i,p.x,p.y,p.z);
  }
  pos.needsUpdate=true;g.computeVertexNormals();
 }
 return {mesh,pose};
}
