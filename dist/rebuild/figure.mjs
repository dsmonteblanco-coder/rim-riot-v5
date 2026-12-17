import * as T from '../vendor/three.module.min.js';

// Entire mesh is authored here (no remap of the old player, no external mesh).
// Art direction: stylized pro guard. Y up, +Z forward, anatomical left +X.
export const FIGURE_DIMENSIONS=Object.freeze({height:1.93,humerus:.324,forearm:.280,thigh:.455,shin:.433,shoulderWidth:.400,hipWidth:.200,soleToAnkle:.104});
const D=FIGURE_DIMENSIONS, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const at=(x,y,z)=>V(x,y,z);
const dir=(a,b)=>b.clone().sub(a).normalize();
const point=x=>x&&Number.isFinite(x.x+x.y+x.z)?V(x.x,x.y,x.z):null;

export function createFigure(){
 const root=new T.Group();root.name='Mercer Ground-Up';
 const armature=new T.Group();root.add(armature);
 const bones=[], table={}, binds={};
 function bone(n,p,parent){
  const b=new T.Bone();b.name=n;table[n]=b;binds[n]=p;bones.push(b);
  if(parent){table[parent].add(b);b.position.copy(p).sub(binds[parent]);}
  else{armature.add(b);b.position.copy(p);}
  return bones.length-1;
 }
 const ankleY=D.soleToAnkle,kneeY=ankleY+D.shin,hipY=kneeY+D.thigh,shoulderY=1.527;
 const pelvis=bone('hips',at(0,hipY,0));
 const spine=bone('spine',at(0,shoulderY,0),'hips');
 const neck=bone('neck',at(0,1.638,0),'spine');
 const head=bone('head',at(0,1.815,.012),'neck');
 const limb=[];
 for(const [n,s] of [['left',1],['right',-1]]){
  const ax=s*D.shoulderWidth/2,kx=s*D.hipWidth/2, ey=shoulderY-D.humerus,wy=ey-D.forearm;
  limb.push({n,s,ax,kx,ey,wy,
   A:bone(n+'UpperArm',at(ax,shoulderY,0),'spine'),
   E:bone(n+'Forearm',at(ax,ey,0),n+'UpperArm'),
   W:bone(n+'Hand',at(ax,wy,0),n+'Forearm'),
   H:bone(n+'Thigh',at(kx,hipY,0),'hips'),
   K:bone(n+'Shin',at(kx,kneeY,0),n+'Thigh'),
   F:bone(n+'Foot',at(kx,ankleY,0),n+'Shin')});
 }
 const xyz=[],colors=[],indices=[],weights=[],jointIds=[];
 const color=h=>new T.Color(h);
 const skin=color('#a36b50'), skin2=color('#643729'), scalp=color('#201710'), lip=color('#73463e'),
 white=color('#d5dee4'), jersey=color('#132939'), clothShadow=color('#0b1828'), hot=color('#fd8751'),
 shoe=color('#15242b'), outsole=color('#22343a'), iris=color('#302c27');
 const one=j=>[[j,1]], two=(j,k,w)=>[[j,1-w],[k,w]];
 function vertex(x,y,z,c,w){
  const i=xyz.length/3;
  // Lower the visible skull, not the solver's head landmark. Neck weights
  // share that offset at the join, so the chin never floats above it.
  const skull=w.find(([j])=>j===head)?.[1]??0;
  xyz.push(x,y-.032*skull,z);colors.push(c.r,c.g,c.b);
  for(let q=0;q<4;q++){jointIds.push(w[q]?.[0]??0);weights.push(w[q]?.[1]??0);}
  return i;
 }
 // An elliptical surface with authored cross-section, normal-continuous at elbow/knee bends.
 // Rows descend from top to bottom. x,y,z, rx, rz, weights.
 function loft(rows,n,shade,shape=null){
  const start=xyz.length/3;
  for(let row=0;row<rows.length;row++){
   const [x,y,z,rx,rz,w]=rows[row];
   for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,c=Math.cos(a),f=Math.sin(a),p=[x+rx*c,y,z+rz*f];
    if(shape)shape(p,row,a,c,f);
    vertex(...p,shade(row,a,c,f),w);
   }
  }
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
   const a=start+j*n+i,b=start+j*n+(i+1)%n,c=a+n,d=b+n;
   indices.push(a,b,c,b,d,c);
  }
 }
 const material=(a,b,t)=>a.clone().lerp(b,t);
 const darkSkin=(i,a,c,f)=>material(skin,skin2,.08+.22*Math.max(0,-f)+.04*Math.abs(c));
 const solid=c=>()=>c;
 const R=(x,y,z,rx,rz,w)=>[x,y,z,rx,rz,w];
 // Jersey is tailored across shoulder girdle, chest, waist and hem as a single shell.
 loft([
  R(0,1.575,-.003,.118,.065,one(spine)), R(0,1.550,-.005,.173,.105,one(spine)),
  R(0,1.510,-.003,.187,.119,one(spine)), R(0,1.463,.002,.186,.122,one(spine)),
  R(0,1.378,.003,.171,.113,two(pelvis,spine,.81)), R(0,1.303,.003,.155,.104,two(pelvis,spine,.63)),
  R(0,1.227,.005,.149,.102,two(pelvis,spine,.31)), R(0,1.151,.007,.162,.123,two(pelvis,spine,.12)),
  R(0,1.125,.006,.166,.125,one(pelvis)),R(0,1.117,.006,.162,.122,one(pelvis))],
  36,(j,a,c,f)=>Math.abs(c)>.965&&j>1?material(jersey,hot,.83):material(jersey,clothShadow,Math.max(0,-f)*.31+Math.abs(c)*.11),
  (p,j,a,c,f)=>{if(j===0)p[1]-=.030*Math.max(0,f); if(j>=3&&j<=7)p[2]+=.003*Math.cos(9*a);});
 // Visible neck and trapezius, flaring into the collar.
 loft([R(0,1.770,.014,.033,.031,one(head)),
  R(0,1.750,.012,.045,.041,one(head)),
  R(0,1.714,.010,.052,.044,two(head,neck,.28)),
  R(0,1.670,.004,.050,.046,two(head,neck,.86)),
  R(0,1.628,.002,.056,.052,two(neck,spine,.30)),
  R(0,1.586,-.001,.073,.063,two(neck,spine,.83)),
  R(0,1.550,-.002,.110,.083,one(spine)),
  R(0,1.497,.005,.122,.100,one(spine))],28,darkSkin);
 // Original facial silhouette: broad brow, curved jaw, distinct chin, nose and ears.
 const face=[ [1.925,.002,.001],[1.915,.041,.040],[1.894,.069,.067],[1.863,.080,.080],
 [1.831,.082,.083],[1.807,.080,.086],[1.782,.074,.080],[1.759,.067,.072],
 [1.733,.055,.062],[1.715,.039,.046],[1.706,.018,.028],[1.703,.001,.001] ];
 loft(face.map(([y,x,z],i)=>R(0,y,i>=6?.016:.008,x,z,one(head))),40,
 (i,a,c,f)=>i<=2||i===3&&f<.74||i===4&&f<.10||i===5&&f<-.52?material(scalp,skin2,.08*Math.abs(Math.sin(14*a))):i>=7&&f>.57?material(skin,skin2,.21):darkSkin(i,a,c,f),
 (p,j,a,c,f)=>{
  if(j>=3&&j<=8&&f>0){ const nose=(j===5?.028:j===6?.025:j===4?.016:j===7?.006:0)*Math.pow(f,42);p[2]+=nose;
   if(j===4)p[2]-=.004*Math.max(0,f)*(Math.sin(c*11)**2); }
 });
 for(const s of [-1,1]){
  const x=s*.080;
  loft([[x,1.818,.005,.001,.004],[x,1.814,.005,.010,.013],[x+s*.006,1.794,.007,.009,.012],
   [x+s*.003,1.776,.010,.003,.006],[x,1.773,.007,.001,.001]].map(r=>[...r,one(head)]),12,darkSkin);
  // inset eyes and eyebrows, subdued at gameplay distance
  loft([[s*.031,1.824,.080,.001,.001],[s*.031,1.821,.082,.014,.006],[s*.031,1.815,.083,.013,.005],[s*.031,1.811,.083,.001,.001]].map(r=>[...r,one(head)]),16,(i,a,c,f)=>f>.80&&Math.abs(c)<.48?iris:material(skin,white,.43));
  loft([[s*.033,1.831,.079,.001,.001],[s*.033,1.830,.080,.015,.003],[s*.033,1.826,.081,.012,.002],[s*.033,1.825,.080,.001,.001]].map(r=>[...r,one(head)]),12,solid(scalp));
 }
 loft([[0,1.755,.085,.001,.001],[0,1.754,.086,.020,.003],[0,1.750,.087,.021,.003],[0,1.747,.085,.001,.001]].map(r=>[...r,one(head)]),20,solid(lip));
 // Shorts' connected seat/waist. Leg panels begin beneath this surface.
 loft([R(0,1.153,.004,.142,.102,one(pelvis)),R(0,1.126,.004,.146,.106,one(pelvis)),
  R(0,1.096,.003,.167,.124,one(pelvis)),R(0,1.052,-.002,.179,.123,one(pelvis)),
  R(0,1.006,-.002,.184,.118,one(pelvis)),R(0,.979,-.002,.176,.106,one(pelvis)),
  R(0,.956,-.002,.155,.080,one(pelvis))],32,
  (i,a,c,f)=>material(jersey,clothShadow,.23*Math.max(0,-f)));
 for(const {n,s,ax,kx,ey,wy,A,E,W,H,K,F} of limb){
  // Single shoulder-to-fingertip base through elbow and wrist. Unequal cross sections capture deltoid, biceps and forearm.
  const u=(y,rx,rz,x=ax,z=0,w=one(A))=>R(x,y,z,rx,rz,w);
  loft([u(1.567,.018,.044,ax-s*.047,-.007,two(spine,A,.30)),
   u(1.539,.052,.064,ax-s*.013,-.003,two(spine,A,.70)), u(1.490,.063,.065,ax+s*.004,.001),u(1.410,.055,.059,ax+s*.004,.006),
   u(1.330,.046,.051,ax,.009),u(ey+.047,.038,.042,ax,.004,two(A,E,.17)),u(ey+.007,.034,.037,ax,-.003,two(A,E,.46)),
   u(ey-.043,.040,.043,ax,.002,two(A,E,.86)),u(ey-.094,.042,.044,ax,.005,one(E)),u(ey-.153,.037,.038,ax,.007,one(E)),
   u(wy+.045,.028,.030,ax,.002,one(E)),u(wy+.011,.022,.024,ax,0,two(E,W,.45)),u(wy-.023,.025,.021,ax,0,one(W)),
   u(wy-.061,.037,.023,ax-s*.003,.005,one(W)),u(wy-.083,.036,.020,ax-s*.002,.008,one(W)),u(wy-.100,.019,.014,ax,.009,one(W)),
   u(wy-.105,.001,.002,ax,.009,one(W))],24,darkSkin);
  // Independent five-digit geometry, attached under the palm at rest. Fingers slightly curl in natural neutral grip.
  for(let f=0;f<4;f++){
   const x=ax+s*(f-1.50)*.015, length=[.087,.094,.083,.065][f],y=wy-.081,r=[.0080,.0084,.0077,.0070][f],w=one(W);
   loft([R(x,y+.010,.007,r*.70,r,w),R(x,y,.007,r,r*1.04,w),R(x,y-length*.29,.012,r*.89,r*.99,w),
    R(x,y-length*.62,.022,r*.75,r*.82,w),R(x,y-length*.91,.033,r*.63,r*.68,w),R(x,y-length,.035,.001,.002,w)],10,darkSkin);
  }
  loft([R(ax-s*.021,wy-.039,.006,.009,.010,one(W)),R(ax-s*.031,wy-.048,.014,.012,.011,one(W)),
    R(ax-s*.045,wy-.071,.020,.010,.011,one(W)),R(ax-s*.051,wy-.093,.029,.005,.007,one(W)),
    R(ax-s*.051,wy-.100,.031,.001,.001,one(W))],12,darkSkin);
  const leg=(y,rx,rz,z,w)=>R(kx,y,z,rx,rz,w);
  loft([leg(1.022,.046,.064,-.005,one(pelvis)),leg(.993,.067,.087,.000,two(pelvis,H,.46)),
   leg(.959,.090,.101,.004,two(pelvis,H,.81)),leg(.926,.098,.103,.005,one(H)),
   leg(.846,.093,.095,.009,one(H)),leg(.765,.085,.082,.008,one(H)),
   leg(.748,.083,.080,.008,one(H)),leg(.744,.074,.073,.008,one(H))],24,
    (i,a,c,f)=>i===7?hot:i>=5&&c*s>.94?material(jersey,hot,.53):material(jersey,clothShadow,.23*Math.max(0,-f)));
  loft([leg(.813,.077,.075,.013,one(H)),leg(.737,.070,.071,.015,one(H)),
   leg(.638,.054,.058,.016,two(H,K,.08)),leg(kneeY+.030,.044,.051,.006,two(H,K,.29)),leg(kneeY,.043,.046,.005,two(H,K,.55)),
   leg(kneeY-.042,.047,.056,-.013,two(H,K,.89)),leg(.420,.058,.064,-.021,one(K)),
   leg(.334,.052,.055,-.019,one(K)),leg(.254,.039,.042,-.011,one(K)),leg(.174,.032,.036,-.006,one(K)),leg(.090,.032,.036,-.006,two(K,F,.74))],24,darkSkin);
  loft([leg(.174,.035,.041,-.006,one(K)),leg(.163,.038,.043,-.006,one(K)),leg(.119,.037,.041,-.003,two(K,F,.37)),leg(.086,.041,.042,-.002,two(K,F,.71))],24,
   (i,a,c,f)=>i===1?material(white,hot,.55):white);
  // Original low-top sneaker, sidewall, toe cage, sculpted midsole. Pivot above heel, forward toes.
  loft([leg(.103,.034,.040,-.003,one(F)),leg(.085,.049,.066,.016,one(F)),leg(.057,.056,.108,.052,one(F)),
   leg(.037,.057,.121,.067,one(F)),leg(.018,.057,.122,.066,one(F)),leg(.004,.053,.113,.064,one(F)),
   leg(.002,.003,.008,.055,one(F))],30,(i,a,c,f)=>i===3?material(white,shoe,.41):i===4?white:i>=5?outsole:i===2&&f>.40?material(shoe,white,.22):shoe,
    (p,j,a,c,f)=>{if(j>=2&&j<=5){p[0]+=s*.009*Math.max(0,f);p[1]+=.007*Math.max(0,f)**4;}});
 }
 // Small 24 number: solid original lettering projected over chest and weighted with fabric.
 const digits=['111101111100111','101101111001001'];
 for(const [d,g] of digits.entries())for(let j=0;j<5;j++)for(let i=0;i<3;i++)if(g[j*3+i]==='1'){
  const x=-.046+(d*4+i)*.013,y=1.418-j*.016;
  const zz=(x,y)=>.130*Math.sqrt(1-(x/.167)**2)-.06*Math.max(0,1.38-y);
  const w=two(pelvis,spine,.84),a=vertex(x,y,zz(x,y),white,w),b=vertex(x+.012,y,zz(x+.012,y),white,w),c=vertex(x,y-.015,zz(x,y-.015),white,w),e=vertex(x+.012,y-.015,zz(x+.012,y-.015),white,w);
  indices.push(a,c,b,b,c,e);
 }
 const g=new T.BufferGeometry();
 for(const [name,arr,size] of [['position',xyz,3],['color',colors,3],['skinWeight',weights,4]])g.setAttribute(name,new T.Float32BufferAttribute(arr,size));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(jointIds,4));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 const mesh=new T.SkinnedMesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.79,metalness:0}));
 mesh.name='Mercer original guard';mesh.frustumCulled=false;mesh.castShadow=true;
 root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bones));
 const restAxis=V(0,-1,0),up=V(0,1,0),xp=V(1,0,0),zp=V(0,0,1);
 const rest={};for(const b of bones)rest[b.name]=b.position.clone();
 function apply(pose={}){
  root.position.set(0,0,0);root.rotation.set(0,0,0);
  for(const b of bones){b.position.copy(rest[b.name]);b.quaternion.identity();}
  if(point(pose.pelvis)){
   const pair=k=>[point(pose[k]?.[0]),point(pose[k]?.[1])];
   const p=point(pose.pelvis),c=point(pose.chest),nk=point(pose.neck),hd=point(pose.head);
   const palms=pair('palmDirections'),normals=pair('handNormals');
   const Ss=pair('shoulders'),Es=pair('elbows'),Ws=pair('wrists'),Hs=pair('hips'),Ks=pair('knees'),As=pair('ankles'),Ts=pair('toes');
   const yaw=Number.isFinite(pose.yaw)?pose.yaw:Number.isFinite(pose.rootYaw)?pose.rootYaw:0;
   const yq=new T.Quaternion().setFromAxisAngle(up,yaw);
   function place(name,pos,rotation){
    const b=table[name]; b.parent.updateWorldMatrix(true,false);
    if(pos)b.position.copy(b.parent.worldToLocal(pos.clone()));
    if(rotation)b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(rotation));
    b.updateMatrixWorld(true);
   }
   const torsoQ=(a,b,wide)=>{
    if(!a||!b||a.distanceToSquared(b)<1e-6)return yq.clone();
    const u=dir(a,b),side=wide[0]&&wide[1]?dir(wide[1],wide[0]):xp.clone().applyQuaternion(yq);
    side.addScaledVector(u,-side.dot(u));if(side.lengthSq()<.001)side.copy(xp).applyQuaternion(yq);side.normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side,u,V().crossVectors(side,u).normalize()));
   };
   const tq=torsoQ(p,nk??c,Ss),hq=torsoQ(nk??c,hd,Ss);
   place('hips',p,tq);place('spine',c,tq);place('neck',nk,hq);place('head',hd,hq);
   const turn=(a,b,base=restAxis)=>{
    if(!a||!b||a.distanceToSquared(b)<1e-6)return yq.clone();
    return new T.Quaternion().setFromUnitVectors(base.clone().applyQuaternion(yq),dir(a,b)).multiply(yq);
   };
   for(let i=0;i<2;i++){
    const n=limb[i].n,A=As[i],K=Ks[i],H=Hs[i],W=Ws[i],E=Es[i],S=Ss[i];
    const bend=turn(E,W);
    place(n+'UpperArm',S,turn(S,E));place(n+'Forearm',E,bend);
    let wrist=bend;
    if(palms[i]&&normals[i]){
     const u=palms[i].clone().normalize().negate(),f=normals[i].clone().addScaledVector(u,-u.dot(normals[i])).normalize();
     if(u.lengthSq()>.9&&f.lengthSq()>.9)wrist=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V().crossVectors(u,f).normalize(),u,f));
    }
    place(n+'Hand',W,wrist);
    place(n+'Thigh',H,turn(H,K));place(n+'Shin',K,turn(K,A));
    const toe=Ts[i];
    // Toe is a ground marker; sole geometry is authored .104 below ankle.
    const aim=toe&&A?V(toe.x,pose.plant?.[i]?A.y:toe.y+.060,toe.z):null;
    place(n+'Foot',A,turn(A,aim,zp));
   }
  }else{
   root.rotation.y=Number.isFinite(pose.rootYaw)?pose.rootYaw:0;
   for(const [n,q] of Object.entries(pose.joints??{})){
    const b=table[n];if(!b)continue;
    if(Array.isArray(q)&&q.slice(0,3).every(Number.isFinite))b.rotation.set(q[0],q[1],q[2]);
    else if(q&&Number.isFinite(q.x+q.y+q.z+q.w))b.quaternion.set(q.x,q.y,q.z,q.w).normalize();
   }
  }
  root.updateMatrixWorld(true);
 }
 return {root,apply,joints:table,dimensions:D,mesh};
}

