import {bodyFlow,sharedRelease} from './pose-flow.mjs';
import {straightRun,sprintRecovery} from './sprint-stride.mjs';
import {posePivotFeet} from './pivot-foot.mjs';
import {makeSpineChain} from './spine-chain.mjs';
import {defenseCapture} from './defense-capture.mjs';
import {pumpShape} from './pump-fake.mjs';
import {createConnectedShorts} from './connected-shorts.mjs';
import {kitFit,hemFollow,armhole,drape} from './kit-fit.mjs';
import {courtMovement,courtWrist,runHeelRecovery} from './court-movement.mjs';
import {CARRY_TIME,CATCH_TIME} from './ball-control.mjs';
import {handSurface} from './hand-surface.mjs';
import {contactPose} from './player-contact.mjs';
import {ringVertex} from './limb-surface.mjs';
import {athleticFeet,poseStyle} from './athletic-motion.mjs';
import {finishFeet} from './finish-flow.mjs';
import {contour} from './contour.mjs';
import {dribbleSample,crossProgress,gatherEntry} from './rules.mjs';
import {brakeFeet,BRAKE_TIME} from './drive-benchmark.mjs';
import {PROFILES,skinTone} from './roster-faces.mjs';
import {guardStride} from './guard-stride.mjs';
import {sampleClip,motionState,retargetShot,capturedShotTorso,shotShape,airAnkle} from './basketball-motion.mjs';
import * as T from './vendor/three.module.min.js';
import {makeFeet} from './footwork.mjs';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(t)=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const paint=(color,roughness=.72,extra={})=>new T.MeshStandardMaterial({color,roughness,...extra});
const ball=new T.SphereGeometry(1,16,12);
const up=v(0,1,0);
function add(g,m,p){const o=new T.Mesh(g,m);p.add(o);return o;}
function detail(p,m,x,y,z,a,b,c){const o=add(ball,m,p);o.position.set(x,y,z);o.scale.set(a,b,c);o.userData.micro=Math.max(a,b,c)<.055;return o;}
function texture(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;return t;
}
function grid(rows,sides){
 const g=new T.BufferGeometry(),p=new Float32Array(rows*(sides+1)*3),uv=[],ix=[];
 for(let j=0;j<rows;j++)for(let k=0;k<=sides;k++){
  uv.push(k/sides,j/(rows-1));
  if(j<rows-1&&k<sides){const a=j*(sides+1)+k,b=a+sides+1;ix.push(a,a+1,b,b,a+1,b+1);}
 }
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);
 return g;
}
// One continuous ring mesh, revolved around an anatomical profile instead of stacked spheres.
function loft(p,m,rings,deform=(t,phi,x,y,z)=>[x,y,z],sides=32){
 const divisions=rings.length>=5?3:rings.length>=3?2:1;
 rings=contour(rings,divisions);
 const g=grid(rings.length,sides),pos=g.attributes.position;
 for(let j=0;j<rings.length;j++){
  const [y,a,b,cy=0]=rings[j];
  for(let k=0;k<=sides;k++){
   const phi=k/sides*Math.PI*2,x=a*Math.sin(phi),z=cy+b*Math.cos(phi);
   pos.setXYZ(j*(sides+1)+k,...deform(j/divisions,phi,x,y,z));
  }
 }
 g.computeVertexNormals();
 const n=g.attributes.normal;
 for(let j=0;j<rings.length;j++){const a=j*(sides+1),b=a+sides,w=v().fromBufferAttribute(n,a).add(v().fromBufferAttribute(n,b)).normalize();n.setXYZ(a,w.x,w.y,w.z);n.setXYZ(b,w.x,w.y,w.z);}
 return add(g,m,p);
}
// Blend the same garment between waist and ribs. A rigid torso shell
// pried open at the waist when acceleration rotated the ribcage alone.
function followKit(mesh,chest,pelvis,fit,sides){
 const g=mesh.geometry,pos=g.attributes.position,rest=pos.array.slice(),rows=pos.count/(sides+1);
 const a=v(),b=v(),n=v(),seam=v(),normal=g.attributes.normal;
 const weights=Array.from({length:pos.count},(_,i)=>hemFollow(rest[i*3+1]));
 const chain=makeSpineChain();
 const update=(pose=null)=>{
  if(pose)chain.set(chest,pelvis,fit.hipWidth,pose);
  for(let i=0;i<pos.count;i++){
   const j=i*3,x=rest[j],y=rest[j+1],z=rest[j+2],w=weights[i];
   if(pose){
    chain.point(a,x,y,z);pos.setXYZ(i,a.x,a.y,a.z);continue;
   }
   a.set(x,y,z).applyQuaternion(chest.quaternion).add(chest.position);
   if(w<.999){
    b.set(x*fit.hipWidth,y,z).applyQuaternion(pelvis.quaternion).add(pelvis.position);
    a.lerp(b,1-w);
   }
   pos.setXYZ(i,a.x,a.y,a.z);
  }
  g.computeVertexNormals();
  for(let j=0;j<rows;j++){
   const i=j*(sides+1),k=i+sides;
   n.fromBufferAttribute(normal,i).add(seam.fromBufferAttribute(normal,k)).normalize();
   normal.setXYZ(i,n.x,n.y,n.z);normal.setXYZ(k,n.x,n.y,n.z);
  }
  normal.needsUpdate=pos.needsUpdate=true;
 };
 mesh.frustumCulled=false;
 return update;
}
const armR=[[.088,.079],[.090,.086],[.080,.075],[.067,.063],[.057,.054],[.068,.067],[.059,.054],[.046,.040],[.034,.027]];
const legR=[[.119,.110],[.116,.107],[.100,.091],[.083,.075],[.069,.067],[.082,.077],[.081,.075],[.062,.058],[.047,.043],[.038,.035],[.037,.035]];
// Cross-sections related to the solved joints rather than separate balls.
const deltR=[[.060,.055],[.075,.065],[.085,.077],[.091,.081],
 [.096,.086],[.091,.082],[.078,.071],[.068,.061],[.063,.057]];
function bend(p,mat,radii,sides=12,calf=false){
 radii=contour(radii,2);
 const g=grid(radii.length,sides);
 const o=add(g,mat,p);o.frustumCulled=false;
 const pos=g.attributes.position,n=new T.BufferAttribute(new Float32Array(pos.count*3),3),front=v(0,0,1);
 g.setAttribute('normal',n);
 const ca=v(),tangent=v(),cross=v(),depth=v(),L=v(),M=v(),joint=v();
 const cs=Array.from({length:sides+1},(_,k)=>[Math.sin(k*2*Math.PI/sides),Math.cos(k*2*Math.PI/sides)]);
 const bendFn=(a,b,c,width=1)=>{
  L.subVectors(b,a);M.subVectors(c,b);joint.copy(L).add(M);
  const transition=(L.length()+M.length())/Math.max(1,radii.length-1);
  for(let j=0;j<radii.length;j++){
   const f=j/(radii.length-1),t=f*2;
   if(t<=1)ca.copy(a).addScaledVector(L,t);else ca.copy(b).addScaledVector(M,t-1);
   tangent.copy(t<=1?L:M).lerp(joint,.49*(1-smooth(Math.abs(f-.5)*5))).normalize();
   cross.crossVectors(front,tangent).normalize();
   if(cross.lengthSq()<.5)cross.set(1,0,0);
   depth.crossVectors(tangent,cross);
   if(calf){
    // Patella fronts the knee; the larger calf belly sits behind the
    // tibia and tapers into the Achilles instead of looking cylindrical.
    const shape=.014*Math.exp(-((f-.49)**2)/.008)-.019*Math.exp(-((f-.66)**2)/.011);
    ca.addScaledVector(depth,shape);
   }
   const r0=radii[j][0]*width,r1=radii[j][1]*width;
   const lo=Math.max(0,j-1),hi=Math.min(radii.length-1,j+1),inv=width/Math.max(.001,(hi-lo)*transition);
   const aSlope=(radii[hi][0]-radii[lo][0])*inv,bSlope=(radii[hi][1]-radii[lo][1])*inv;
   for(let k=0;k<=sides;k++)ringVertex(pos,n,j*(sides+1)+k,ca,cross,depth,tangent,cs[k][0],cs[k][1],r0,r1,aSlope,bSlope);
  }
  pos.needsUpdate=n.needsUpdate=true;
 };
 bendFn.mesh=o;return bendFn;
}
function kitMaterial(away,number,hero){
 const accent=hero?'#fedb91':away?'#ffd2a1':'#66f9f5';
 const tex=texture(512,512,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,w,0);grad.addColorStop(0,hero?'#563244':away?'#b4442e':'#022c35');grad.addColorStop(.5,hero?'#332034':away?'#8a2424':'#064a4e');grad.addColorStop(1,hero?'#563244':away?'#b4442e':'#022c35');c.fillStyle=grad;c.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=5)for(let x=y%10;x<w;x+=7){c.fillStyle=hero?'#fcf9f212':'#fcf9f220';c.fillRect(x,y,1,1);}
  c.fillStyle=accent;for(const x of [117,131,373,387])c.fillRect(x,0,3,h);
  if(hero){
   for(const x of [102,353]){let band=c.createLinearGradient(x,0,x+56,0);band.addColorStop(0,'#4c2738');band.addColorStop(.32,'#e17958');band.addColorStop(.56,'#c8755d');band.addColorStop(1,'#542941');c.fillStyle=band;c.fillRect(x,0,56,h);
    for(let y=12;y<h-12;y+=7){c.fillStyle='#b3fcdb70';c.fillRect(x+8,y,2,2);c.fillRect(x+48,y,2,2);}
   }
  }
  if(hero){c.fillStyle='#529b9d';c.fillRect(0,8,w,4);c.fillRect(0,h-10,w,4);}
  else {c.fillStyle=away?'#f5a66f':'#5bdfdc';c.fillRect(0,7,w,9);c.fillRect(0,h-12,w,8);}
  for(const x of [0,w/2,w]){
   c.textAlign='center';c.fillStyle='#f9faf0';c.font='bold 54px sans-serif';c.fillText(number,x,224);
   c.fillStyle=accent;c.font='bold 20px sans-serif';c.fillText(hero?'MERCER':away?'FORGE':'VOLT',x,153);
  }
 });
 return paint('#ffffff',.86,{map:tex});
}
export function createAthlete(scene,away,number=away?'24':'07'){
 const hero=number==='03'&&!away;
 const profile=hero?{...PROFILES['03'],height:1.087,width:.986}:PROFILES[number]??PROFILES['07'];
 const fit=hero?kitFit(profile):null;
 const root=new T.Group();root.scale.set(profile.width,profile.height,profile.width);scene.add(root);
 // Match the median shoulder paint of the baked Mercer skin, so the
 // clavicle bridge, articulated shins and original arms read as one body.
 const bodyColor=hero?'#97664a':skinTone(profile.skin);
 const armSkin=paint(bodyColor,.70,{side:T.DoubleSide});
 const face=paint(bodyColor,.71);
 const ear=paint(away?'#945446':'#6b392f',.8);
 const hair=paint(away?'#211918':'#191411',.98);
 const white=paint('#cab2a2',.63),iris=paint('#221911',.42);
 const lip=paint(away?'#783d38':'#62332e',.66);
 const uniform=kitMaterial(away,number,hero);
 const trim=paint(hero?'#f3a06a':away?'#e99a6a':'#55cabe',.77);
 const sock=paint(hero?'#e6dacf':away?'#ddd2bb':'#e3efec',.92);
 const rubber=paint(hero?'#eac7a0':'#d3d1bf',.67),shoe=paint(hero?'#38283b':away?'#f1dccc':'#cfe9e2',.47),shoeDark=paint(hero?'#edb975':away?'#461e1c':'#113637',.71);
 const chest=new T.Group();root.add(chest);
 const pelvisMesh=new T.Group();root.add(pelvisMesh);
 let updateKit=null;
 const connected=createConnectedShorts(root,{hero,away,sides:hero?24:16});
 if(hero){
 const kitSides=24;
 const jersey=loft(root,uniform,[[-.067,.206,.133],[-.043,.207,.133],[.037,.190,.125],[.12,.194,.128],
   [.215,.208,.139],[.31,.226,.149],[.406,.229,.144],[.498,.201,.111],[.542,.149,.087],[.582,.089,.070]],(j,phi,x,y,z)=>{
   const front=Math.max(0,Math.cos(phi)),fold=drape(phi,y);
   return [x*(1+fold*4)*mix(1,fit.shoulder,smooth(y/.45)),
    y-front*.046*smooth((j-7)/1.6)-.40*armhole(phi,y),
    z*(1+.042*smooth((y-.285)/.15)*(1-smooth((y-.48)/.10)))+Math.sign(z)*fold];
 },kitSides);
 // Deep-cut arm openings must not bridge over the deltoids.
 jersey.material.side=T.DoubleSide;
 updateKit=followKit(jersey,chest,pelvisMesh,fit,kitSides);

 loft(chest,armSkin,[[.36,.154,.087],[.426,.201,.080],[.483,.176,.068],[.521,.126,.061],
   [.557,.087,.055],[.591,.071,.059],[.632,.062,.064],[.674,.062,.066],[.717,.067,.061]],
   (_,p,x,y,z)=>[x,y,z-.013*smooth((y-.47)/.18)+.030*smooth((y-.618)/.099)],28);
 // The loaded sculpt spans the clavicle and arm. The optional bridge is
 // only for the procedural fallback, not a second visible shoulder cap.

 }else{
 const jersey=loft(root,uniform,[[-.070,.186,.122],[-.038,.200,.127],[.02,.193,.125],[.105,.192,.127],[.19,.210,.133],[.29,.229,.147],[.40,.238,.146],[.49,.218,.116],[.54,.170,.086],[.574,.080,.064]],(j,phi,x,y,z)=>{
   const front=Math.sign(z),fold=Math.sin(7*phi+j*.81)*.005+Math.sin(14*phi-j*.60)*.002;
   return [x*(1+fold*4),y-Math.max(0,Math.cos(phi))*.058*smooth((j-7)/1.6),z+front*fold];
 },18);
 jersey.material.side=T.DoubleSide;
 updateKit=followKit(jersey,chest,pelvisMesh,{hipWidth:1},18);
 loft(chest,face,[[.49,.096,.065],[.55,.085,.068],[.60,.068,.061],[.66,.060,.059],[.714,.064,.065]],(_,p,x,y,z)=>[x,y,z+.022]);
 loft(chest,trim,[[.563,.102,.076],[.575,.085,.068]],(_,p,x,y,z)=>[x,y-Math.max(0,Math.cos(p))*.054,z],32);
 }
 const head=new T.Group();chest.add(head);head.position.set(0,hero?.689:.697,.037);head.scale.setScalar(fit?.head??1);
 loft(head,face,[[-.095,.018,.027,.049],[-.087,.050,.066,.039],[-.069,.075,.086,.020],[-.048,.087,.091,.018],[-.018,.100,.095,.013],[.016,.103,.104,.006],[.046,.103,.101,.006],[.073,.105,.096,.002],[.097,.101,.091,.002],[.120,.085,.077,-.005],[.143,.062,.056,-.009],[.155,.001,.001,-.009]],
 (j,p,x,y,z)=>{
  if(Math.cos(p)>.57){
   const nose=Math.exp(-Math.pow(x/.021,2)-Math.pow((y-.007)/.032,2))*.027;
   const cheek=Math.exp(-Math.pow((Math.abs(x)-.065)/.023,2)-Math.pow((y-.008)/.029,2))*.014;
   const sockets=Math.exp(-Math.pow((Math.abs(x)-.046)/.024,2)-Math.pow((y-.035)/.017,2))*.009;
   z+=nose+cheek-sockets;
  }
  return [x,y,z];
 },40);
 loft(head,hair,[[.042,.101,.096,-.014],[.067,.106,.099,-.005],[.095,.106,.096,-.002],[.124,.092,.085,-.004],[.149,.064,.058,-.01],[.163,.001,.001,-.014]],(j,p,x,y,z)=>{
 const front=Math.max(0,Math.cos(p));const ripple=away?0:Math.sin(p*15)*Math.sin(j*1.76+p*21)*.002;
 return [x*(1+ripple*3),y+front*.071*(1-smooth(j/3.1))+ripple,z-ripple];
 },40);
 detail(head,face,0,-.009,.122,.021,.019,.022);
 detail(head,lip,0,-.051,.108,.032,.005,.009);
 for (const s of [-1,1]){
  detail(head,face,s*.101,.013,-.002,.027,.045,.024).rotation.z=-s*.16;
  detail(head,ear,s*.115,.014,.012,.013,.026,.011);
  detail(head,white,s*.042,.032,.104,.020,.006,.007);
  detail(head,iris,s*.041,.032,.110,.007,.006,.004);
  detail(head,face,s*.042,.040,.106,.022,.005,.007).rotation.z=s*.07;
  detail(head,face,s*.042,.026,.104,.021,.004,.007);
  detail(head,hair,s*.044,.052,.108,.025,.0035,.004).rotation.z=-s*.14;
  detail(head,face,s*.020,-.014,.125,.010,.011,.014);
  detail(head,lip,s*.012,-.020,.136,.006,.0025,.003);
 }
 const arms=[],legs=[];
 for (const s of [-1,1]){
  // Hands are anatomy, never LOD garnish. Use one morphable surface
  // rather than six tiny detail meshes the court-detail pass would hide.
  const hand=handSurface(s,hero?paint(bodyColor,.71):face);root.add(hand);
  const delt=detail(root,face,0,0,0,.091,.128,.087);
  const bridge=hero?bend(root,armSkin,deltR,16):null;
  if(bridge){
   delt.visible=false;
   hand.scale.set(.935,1,.93);
  }
  arms.push({update:bend(root,armSkin,armR),hand,delt,bridge});
  if(hero){
  const boot=new T.Group();root.add(boot);
  const cuff=new T.Group();root.add(cuff);
  loft(boot,rubber,[[-.085,.060,.148,.056],[-.079,.073,.154,.054],[-.060,.075,.155,.055],[-.043,.073,.153,.055]],undefined,20);
  loft(boot,shoe,[[-.050,.073,.152,.054],[-.031,.073,.149,.050],[.008,.065,.126,.036],[.041,.056,.084,.006],[.065,.044,.049,-.003]],undefined,24);
  for(let j=0;j<4;j++)detail(boot,shoeDark,0,.023+j*.009,.107-j*.020,.040-j*.002,.0026,.0033).rotation.z=j%2?.09:-.09;
  loft(cuff,sock,[[.012,.045,.049],[.044,.049,.054],[.090,.046,.049],[.132,.044,.047],[.149,.044,.046]],undefined,18);
  detail(boot,shoeDark,0,.008,-.071,.037,.013,.017);
  const tunedLeg=[[.119,.110],[.116,.107],[.100,.091],[.080,.073],[.067,.064],
   [.074,.070],[.077,.073],[.062,.055],[.047,.042],[.038,.034],[.037,.035]];
  const visibleLeg=bend(root,armSkin,tunedLeg,12,true);
  // The upper thigh is inside an opaque uniform and isn't rendered.
  // Keep the same IK chain, but never let those concealed faces print
  // through at the waist during a shoulder-width plant.
  visibleLeg.mesh.geometry.setDrawRange(4*12*6,Infinity);
  legs.push({update:visibleLeg,short:null,boot,cuff});

  }else{
  const boot=new T.Group();root.add(boot);
  loft(boot,rubber,[[-.085,.013,.062,.061],[-.080,.074,.159,.058],[-.055,.078,.163,.060],[-.040,.077,.158,.058]],undefined,20);
  loft(boot,shoe,[[-.048,.076,.158,.058],[-.028,.075,.151,.052],[.008,.069,.127,.039],[.047,.057,.085,.005],[.074,.045,.054,-.005]],undefined,20);
  for(let j=0;j<5;j++)detail(boot,shoeDark,0,.026+j*.008,.111-j*.018,.046-j*.002,.003,.004).rotation.z=j%2?.11:-.10;
  loft(boot,sock,[[.018,.048,.053],[.066,.047,.047],[.114,.039,.043],[.151,.038,.041]],undefined,16);
  detail(boot,shoeDark,0,.006,-.081,.042,.014,.031);
  detail(boot,rubber,0,-.067,.163,.073,.015,.024);
  detail(boot,trim,s*.067,-.017,.052,.008,.014,.071).rotation.x=.12;
  if(hero){
   detail(boot,trim,s*.057,.011,-.034,.021,.027,.060);
   detail(boot,shoe,s*.063,-.048,.097,.014,.013,.077);
  }
  const visibleLeg=bend(root,armSkin,legR,12,true);
  visibleLeg.mesh.geometry.setDrawRange(4*12*6,Infinity);
  legs.push({update:visibleLeg,short:null,boot});
  }
 }
 const shadow=add(new T.PlaneGeometry(1.33,1.13),new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:texture(64,64,(c,w,h)=>{
 const t=c.createRadialGradient(w/2,h/2,1,w/2,h/2,w*.49);t.addColorStop(0,'#181015b8');t.addColorStop(.55,'#18101568');t.addColorStop(1,'#18101500');c.fillStyle=t;c.fillRect(0,0,w,h);
 })}),scene);shadow.rotation.x=-Math.PI/2;
 root.traverse(o=>{if(o.userData.micro)o.visible=false;});
 return {root,chest,pelvisMesh,head,arms,legs,shadow,profile,fit,updateKit,connected,away,hero,skin:null,kit:away?'Forge #24':'Volt #07'};
}
// Two link chain; signed pole puts the elbow/knee on the correct side of the limb.
const d=v(), pole=v();
function joint(a,b,l1,l2,axis,out,keepContact=false){
 d.subVectors(b,a);const raw=d.length(),len=Math.min(l1+l2-.001,Math.max(Math.abs(l1-l2)+.005,raw));
 d.multiplyScalar(1/Math.max(.001,raw));
 if (raw>len&&!keepContact)b.copy(a).addScaledVector(d,len);
 pole.copy(axis).addScaledVector(d,-axis.dot(d)).normalize();
 const a1=(l1*l1-l2*l2+len*len)/(2*len);
 return out.copy(a).addScaledVector(d,a1).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-a1*a1)));
}
// Keep the elbow on the same bend plane as its shoulder and wrist
// rotate. An almost straight arm has no reliable pole, so prefer the
// last solved plane until there is again a clear direction.
function carryElbowPole(arm,shoulder,wrist,target,dt){
 const ray=wrist.clone().sub(shoulder).normalize();
 const plane=target.clone().addScaledVector(ray,-target.dot(ray));
 const prev=arm.bendAxis?.clone();
 if(!prev){
  arm.bendAxis=plane.lengthSq()>.002?plane.normalize():target.clone();return arm.bendAxis;
 }
 prev.addScaledVector(ray,-prev.dot(ray));
 if(prev.lengthSq()<.002)prev.copy(plane.lengthSq()>.002?plane:target);
 prev.normalize();
 if(plane.lengthSq()>.009){
  plane.normalize();
  const turn=Math.atan2(ray.dot(prev.clone().cross(plane)),Math.max(-1,Math.min(1,prev.dot(plane))));
  prev.applyAxisAngle(ray,Math.max(-7.5*dt,Math.min(7.5*dt,turn)));
 }
 return arm.bendAxis.copy(prev);
}
const qi=new T.Quaternion(),palmFrame=new T.Matrix4(),palmSide=v(),palmFront=v();
const handRoll=new T.Quaternion(),palmPose=new T.Quaternion();
export function poseAthlete(a,p,g,i,dt,ballAt){
 const prevX=a.drawX,prevZ=a.drawZ;
 const teleport=a.drawX==null||Math.hypot(p.x-a.drawX,p.z-a.drawZ)>1.3;
 const f=teleport?1:1-Math.exp(-37*dt);
 a.drawX=mix(a.drawX??p.x,p.x,f);a.drawZ=mix(a.drawZ??p.z,p.z,f);
 a.yaw=(a.yaw??p.face)+Math.atan2(Math.sin(p.face-(a.yaw??p.face)),Math.cos(p.face-(a.yaw??p.face)))*f;
 a.root.position.set(a.drawX,p.jump,a.drawZ);a.root.rotation.y=a.yaw;
 a.shadow.position.set(a.drawX,.012,a.drawZ);a.shadow.material.opacity=1/(1+1.5*p.jump);
 const charge=g.charge?.i===i?g.charge:null, n=charge?clamp(charge.t/charge.look.target):0, on=g.handler===i&&!g.pass&&!g.flight&&!g.loose&&!g.match?.inbound&&g.mode!=='free throw flight'&&g.mode!=='tip';
 const reception=on&&!charge?p.controlCatch:null;
 const poseFake=on&&!charge&&p.pivotFake?pumpShape(p.pivotFake.age):null;
 const settled=reception?1-smooth((reception.age-CARRY_TIME)/(CATCH_TIME-CARRY_TIME)):0;
 const scoopTarget=reception?.kind==='scoop'?(1-smooth(reception.age/.225)):0;
 const scoop=a.receiveDip=teleport?scoopTarget:mix(a.receiveDip??0,scoopTarget,1-Math.exp(-16*dt));
 const match=!!(g.match||p.gait),gameDefense=g.team!==(i<5?0:1);
 const kx=match&&!teleport&&dt>0&&!p.finishFlow&&!p.moveShot?(a.drawX-prevX)/dt:p.vx;
 const kz=match&&!teleport&&dt>0&&!p.finishFlow&&!p.moveShot?(a.drawZ-prevZ)/dt:p.vz;
 const speed=Math.hypot(kx,kz),move=clamp(speed/5),tail=smooth(p.follow/.40);
 const gait=p.gait==='stance'&&!gameDefense?'idle':p.gait??(gameDefense?'stance':speed>.51?'run':'idle');
 const style=poseStyle(gait,speed,p.motionLoad);
 a.guardLoad=teleport?style.guard:mix(a.guardLoad??style.guard,style.guard,1-Math.exp(-8*dt));
 const guard=match?a.guardLoad:Number(gameDefense),defense=guard>.54;
 const defenseTake=(a.guardCapture=defenseCapture(teleport?null:a.guardCapture,
  {dt,vx:kx,vz:kz,yaw:a.yaw,guard,enabled:a.hero&&match&&!p.previousDefenseCapture&&
   !p.action&&!p.jump&&p.guard<.10&&p.steal<.28&&!on&&gameDefense}))?.pose;

 if(teleport||!a.feet)a.feet=makeFeet(a.drawX,a.drawZ,a.yaw);
 const kine={x:a.drawX,z:a.drawZ,face:a.yaw,vx:kx,vz:kz,defense,jump:p.jump,guardStride:a.hero,gait,motionLoad:p.motionLoad,previousRun:p.previousRun,previousCut:p.previousCut};
 if(p.finishFlow)finishFeet(a.feet,p.finishFlow,kine);
 else if(p.moveShot&&p.moveShot.age<=p.moveShot.plan.takeoffAt)brakeFeet(a.feet,p.moveShot.foot,kine);
 else if(a.hero&&p.brake&&p.brake.age<.30&&p.jump<.023)brakeFeet(a.feet,p.brake,kine);
 else if(p.pivotFake?.anchor&&!charge&&!g.pass)posePivotFeet(a.feet,p.pivotFake.anchor,kine,dt);
 else a.feet=match?athleticFeet(a.feet,kine,dt):guardStride(a.feet,kine,dt);
 if(match&&!p.action&&!p.jump)a.root.position.y+=a.feet.pop??0;
 const landing=Math.sin(Math.PI*Math.max(0,1-a.feet.land/.18))*(a.feet.land>0?1:0);
 const shotIdentity=p.action?.sourceAction??p.action;
 if(teleport||a.recoveredShot!==shotIdentity)a.recoveredShot=null;
 if(p.action?.released&&p.action.age>.53&&p.jump<.012&&!p.finishFlow&&!p.moveShot&&speed>.95)a.recoveredShot=shotIdentity;
 const movingAgain=!!a.recoveredShot;
 // The rules retain the shot action for scoring/follow-through. End the
 // visual hold once the player has landed and taken the next real step.
 const take=movingAgain?null:p.action&&!p.action.released&&charge?{...p.action,releaseTime:charge.look.target}:p.action;
 const q=shotShape(take,p.jump,p.hand);
 if(q&&p.finishFlow)q.air=p.finishFlow.sample.air;
 const cycle=a.feet.swing;
 const progress=cycle?clamp(cycle.t/cycle.dur):0;
 const strideBeat=Math.sin(Math.PI*progress);
 // Clock the CMU run from real foot contacts, rather than a separate
 // speed integral which gets out of phase after a hesitation or cut.
 const left=(cycle?.i??a.feet.next)===0;
 const stridePhase=(left?0:Math.PI)+progress*Math.PI;
 const lBoot=a.feet.feet[0],rBoot=a.feet.feet[1];
 const footLead=(rBoot.x-lBoot.x)*Math.sin(a.yaw)+(rBoot.z-lBoot.z)*Math.cos(a.yaw);
 let support=null;
 if(a.hero&&!p.previousWeightTransfer){
  let total=0,load=0;
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
  for(const shoe of a.feet.feet){
   const value=shoe.mode==='plant'?1:shoe.mode==='toe'?.29:0;
   load+=value*((shoe.x-a.drawX)*c-(shoe.z-a.drawZ)*s);total+=value;
  }
  support=total>0?load/total:0;
 }
 const body=match&&!p.legacyMotion?(a.locomotion=courtMovement(teleport?null:a.locomotion,
   {dt,vx:kx,vz:kz,face:a.yaw,step:progress,left,guard,on,footLead,support})):null;
 const cutting=match&&!p.previousCut&&!p.action&&!p.jump&&gait==='run'?
  smooth(((p.motionLoad??0)-.08)/.68)*smooth((speed-.55)/2.0)*(1-guard):0;
 const turnLoad=a.turnLoad=teleport?cutting:mix(a.turnLoad??0,cutting,1-Math.exp(-(cutting>(a.turnLoad??0)?17:10)*dt));
 // Let hips yield under the outside leg before the ribs unwind. The
 // head counters the bank so the player keeps reading the court.
 const turnBank=(body?.bank??0)*turnLoad;
 const motionTarget=body&&!q&&!p.jump&&!g.match?.freeThrows?1:0;
 const locomotion=a.moveBody=body?(teleport?motionTarget:mix(a.moveBody??motionTarget,motionTarget,1-Math.exp(-(q?16:10)*dt))):0;
 // Feed both sides of the contact transition the same step phase. A
 // hard switch from the running clip to spread defensive arms would pop
 // the elbows even when the pelvis was already shifting weight smoothly.
 const runWeight=match?smooth((speed-.65)/3.9)*(1-guard):0;
 const runSide=kx*Math.cos(a.yaw)-kz*Math.sin(a.yaw);
 const forwardRun=match&&gait==='run'&&!p.previousRun&&!q&&!p.jump?
  straightRun(speed,runSide,guard,p.motionLoad??0)*(movingAgain?smooth(locomotion/.7):1):0;
 const dribbleBlend=match&&on&&!take?smooth((speed-1.72)/.96):0;
 const phase=style.back?-stridePhase:stridePhase;
 let motion=motionState(take,defense,on&&dribbleBlend<.5,speed,phase,g.time);
 const useShotCapture=a.hero&&!!q&&!a.previousCapture;
 if(useShotCapture){
  const identity=p.action.sourceAction??p.action;
  const newRelease=p.action.released&&(teleport||a.captureAction!==identity);
  if(newRelease){
   const planned=p.finishFlow??p.moveShot;
   const vy=p.vy??0;
   const ballistic=(vy+Math.sqrt(vy*vy+27.2*Math.max(0,p.jump)))/13.6;
   a.captureLand=p.action.age+(planned?planned.plan.landAt-planned.age:ballistic);
   a.captureAction=identity;
   a.releaseFrom=teleport?null:(a.loadedTake?.name===motion.name?a.loadedTake.u:null);
  }
  motion=retargetShot(motion,p.hand,a.captureLand??.31);
  if(!p.action.released)a.loadedTake={name:motion.name,u:motion.u};
  else motion.u=sharedRelease(motion.u,a.releaseFrom,p.action.age);
 }else{a.captureAction=null;a.loadedTake=null;a.releaseFrom=null;}
 let nextClip=null,otherWeight=0;
 if(match&&!take){
  if(guard>.01&&guard<.99){
   nextClip=motionState(null,!defense,on&&dribbleBlend<.5,speed,phase,g.time);
   otherWeight=defense?1-guard:guard;
  }else if(!defense&&dribbleBlend>0&&dribbleBlend<1){
   nextClip=motionState(null,false,dribbleBlend>=.5,speed,phase,g.time);
   otherWeight=dribbleBlend<.5?dribbleBlend:1-dribbleBlend;
  }
 }
 const change=on&&!q&&p.cross>0?crossProgress(p):1;
 const overlay=change<1?.68*Math.sin(Math.PI*change)**2:0;
 const crossPose={name:'cross',u:change,w:overlay};
 const clip=(j)=>{
  const base=sampleClip(motion,j,v());
  if(nextClip)base.lerp(sampleClip(nextClip,j,v()),otherWeight);
  return overlay>0?base.lerp(sampleClip(crossPose,j,v()),overlay):base;
 };
 const spine=clip(1),motionWeight=mix(nextClip?mix(motion.w,nextClip.w,otherWeight):motion.w,.76,overlay);
 const captured=useShotCapture?capturedShotTorso(clip(0),spine,clip(3),clip(6)):null;
 const scale=a.profile;
 const delta=v(kx,0,kz).applyAxisAngle(up,-a.yaw);
 const capHip=clip(0).y,bodyHit=contactPose(p.contact,a.yaw,on,p.jump>.085);
 const weightBack=p.moveShot?p.moveShot.sample.load:a.hero&&p.brake?Math.sin(Math.PI*.77*clamp(p.brake.age/BRAKE_TIME))*Math.exp(-Math.max(0,p.brake.age-.20)*10):0;
 const extend=q?.straighten??0;
 const touch=p.finishFlow?p.finishFlow.age-p.finishFlow.plan.landAt:null;
 const yieldKnee=touch==null?landing:smooth((touch+.042)/.125)*(1-smooth((touch-.083)/.127));
 const absorb=yieldKnee*(q?.dunk?.153:q?.lay?.114:.090);
 const stance=match?.045+.119*guard+(on?.026:0)+.038*runWeight:defense?.109:on?.079:.053;
 const motionCrouch=q?0:clamp((1.12-capHip)*.24)*motionWeight*(match?.46:1);
 const load=p.moveShot?.sample?0:(q?.load??0);
 const low=stance*(1-.93*extend)+.128*weightBack+load+absorb+.053*clamp(p.guard*4)+motionCrouch+bodyHit.dip+.046*Math.sin(Math.PI*change)+(match&&!q?.091*style.load:0);
 let hip=.992-low-.062*(poseFake?.peak??0)-.22*scoop+(match?.009:.016)*strideBeat*move;
 if(locomotion)hip+=(body.hipY+runWeight*.017-.068*turnLoad)*locomotion;
 if(captured)hip-=captured.compression*motionWeight*.56;
 if(defenseTake)hip+=defenseTake.hip;
 let sway=(left?.025:-.025)*move*strideBeat*(match?.61:1)+T.MathUtils.clamp(spine.x,-.10,.10)*motionWeight*.19+bodyHit.side*.63+(q?.shift??0);
 let lean=(.154*move*(delta.z/(speed||1))+(match?.196*guard+(on?.044:0):defense?.11:on?.071:0))*(1-extend)
    +(q?.lean??0)+.47*scoop+bodyHit.depth*1.44+1.18*absorb+.083*weightBack+T.MathUtils.clamp(spine.z,-.10,.22)*motionWeight*(q?.23:match?.21:.42);
 if(locomotion){
  sway=mix(sway,body.sway+bodyHit.side*.63,locomotion);
  lean=mix(lean,body.pitch+.47*scoop+bodyHit.depth*1.44+.80*absorb+(on?.038:0),locomotion);
 }
 if(poseFake)lean-=.091*poseFake.peak;
 if(captured){
  sway+=captured.shift*motionWeight*.62;
  lean=mix(lean,captured.pitch+bodyHit.depth*1.44+.92*absorb,motionWeight*.35);
 }
 if(defenseTake)lean+=defenseTake.pitch;
 sway*=1-.49*forwardRun;
 // Keep the chest ahead of the belt line after the first step, not
 // just during acceleration. The head counter-rotates to read the court.
 const runHinge=p.previousRunHinge?0:forwardRun*(.84+.16*(body?.fwd??0));
 lean+=.042*forwardRun+.118*runHinge+.092*turnLoad;
 hip+=.019*forwardRun-.045*runHinge;
 const localFeet=a.feet.feet.map(f=>{const roll=cycle?.athletic&&(f.mode==='toe'||f.mode==='swing')&&!q?(f.toeLead??0):0;
  return {f,heel:v((f.x-a.drawX+Math.sin(f.yaw)*roll)/scale.width,.086+f.y/scale.height,
   (f.z-a.drawZ+Math.cos(f.yaw)*roll)/scale.width).applyAxisAngle(up,-a.yaw)};
 });
 for(let i=0;i<2;i++){
  const h=localFeet[i].heel, d=Math.hypot(h.x-(i===0?-.133:.133)-sway,h.z);
  // Lower and transfer the hips before allowing a support knee to straighten.
  if(localFeet[i].f.mode==='plant')hip=Math.min(hip,h.y+.036+Math.sqrt(Math.max(.31,.897**2-Math.min(.60,d)**2)));
 }
 // Solve the target above the contact anchors, then hand the whole
 // pose across the state seam. Do not smooth the simulation jump or feet.
 const breath=Math.sin(g.time*3.6)*.005*(1-move)*(1-extend);
 const useSkin=!!a.skin&&a.skin.mesh.visible;
 const legRise=(a.fit?.hipRise??0)*.63;
 const counter=T.MathUtils.clamp((localFeet[1].heel.z-localFeet[0].heel.z)*.13,-.114,.114)*move;
 const twist=(q?.twist??0)+(locomotion?mix(counter*(1-extend),body.chestYaw,locomotion):counter*(1-extend))+bodyHit.twist+
  (captured?.twist??0)*motionWeight*.38+(defenseTake?.yaw??0);
 const sharedPelvis=!!a.connected&&!p.previousPelvis;
 const target=[sway-turnBank*.24,hip,bodyHit.depth*.70+(locomotion?body.chestShift*locomotion:0)+(sharedPelvis?.043:.061)*runHinge,
  bodyHit.depth*.27+(sharedPelvis?.048:-.020)*runHinge,
  lean,twist*(1-.24*forwardRun),bodyHit.roll-turnBank*.45+(locomotion?mix((-.14*delta.x/(speed||1))*move,-body.bank,locomotion):(-.14*delta.x/(speed||1))*move)+(q?.lay?.087*p.hand*q.finish:0)-(defenseTake?.bank??0),
  (locomotion?body.hipPitch*locomotion*(1-guard):0)+.063*runHinge,
  (locomotion?mix(counter*-.45+(q?.hips??0),body.hipYaw,locomotion):counter*-.45+(q?.hips??0))*(1-.29*forwardRun),
  locomotion?-body.bank*.18*(1-guard)*locomotion:-(q?.shift??0)*.78+(match&&!q?-.075*delta.x/Math.max(1,speed)*style.load:0),
  locomotion?mix(-lean*(a.hero?.91:.7)-extend*(q?.drive?.22:.135),body.headPitch-.085*runHinge,locomotion):-lean*(a.hero?.91:.7)-extend*(q?.drive?.22:.135),
  locomotion?body.headRoll*locomotion+turnBank*.31:0];
 const flow=(a.hero||sharedPelvis)&&!a.previousFlow&&!p.legacyMotion&&!p.previousDefenseCapture&&!p.previousWeightTransfer&&!a.previousCapture;
 if(flow){
  a.coreFlow=bodyFlow(teleport?null:a.coreFlow,target,dt);
 }else{
  a.coreFlow=null;
  target[1]=teleport?hip:mix(a.hip??hip,hip,1-Math.exp(-(q?38:26)*dt));
 }
 const [shift,dip,ribDepth,hipDepth,rx,ry,rz,hx,hy,hz,headPitch,headRoll]=a.coreFlow?.value??target;
 hip=a.hip=dip;sway=shift;
 a.chest.position.set(sway+bodyHit.side*.31,hip+breath,ribDepth);
 a.pelvisMesh.position.set(sway,hip+legRise,hipDepth);
 a.pelvisMesh.rotation.set(hx,hy,hz);
 a.chest.rotation.set(rx,ry,rz);
 a.head.rotation.x=headPitch;a.head.rotation.z=headRoll;
 if(a.hero&&g.players[g.handler]){const playBall=ballAt(g);const sideYaw=Math.atan2(playBall.x-p.x,playBall.z-p.z)-a.yaw;
  const gaze=Math.atan2(Math.sin(sideYaw),Math.cos(sideYaw));a.head.rotation.y=mix(a.head.rotation.y,Math.max(-.18,Math.min(.18,gaze))*(on?.30:.56),1-Math.exp(-8*dt));}
 if(useSkin)a.skin.poseCore(a.chest.position,a.chest.quaternion);
 // The lumbar area follows the hips first. The ribs and shoulders turn
 // around that connection instead of being a rigid shell above the waist.
 a.updateKit?.((a.hero||sharedPelvis)&&!p.previousDefenseCapture&&!p.previousWeightTransfer&&!a.previousCapture?{
  x:(body?.weight??0)*-.17+(defenseTake?.bank??0)*.13,
  z:(body?.fwd??0)*.024-(body?.brake??0)*.019+(defenseTake?.pitch??0)*.075,
  pitch:(body?.fwd??0)*.06-(body?.brake??0)*.045,
  yaw:(body?.hipYaw??0)*.25+(defenseTake?.yaw??0)*.28,
  roll:(body?.bank??0)*.20
 }:null);
 const inbound=g.match?.inbound;
 const sending=inbound?.passer===i, catching=inbound?.to===i&&inbound.release;
 const handBall=(sending||catching)?ballAt(g):null;
 const livePass=g.pass?.kind==='team'?g.pass:null;
 const send=p.passPose, receivePass=livePass?.to===i;
 const passContact=(send&&livePass?.from===i||receivePass)?ballAt(g):null;
 const gatherGrip=charge?.dribble?.crossPlan?gatherEntry(charge):1;
 const bp=on?ballAt(g.players[i]===p?g:{...g,players:[p]}):null;
 const grip=bp&&!charge&&!poseFake&&!g.match?.freeThrows?dribbleSample(p,g.time).grip:1;
 if(bp||handBall||passContact)qi.setFromAxisAngle(up,-a.yaw);
 const thighFrames=a.connected?[]:null;
 a.runPoleHold=p.previousRun||a.previousFlow?0:forwardRun>.015?.16:teleport?0:Math.max(0,(a.runPoleHold??0)-dt);
 for(let k=0;k<2;k++){
  const s=k===0?-1:1, scoring=s===p.hand,leg=a.legs[k],arm=a.arms[k];
  const {f: foot,heel}=localFeet[k];
  let pitch=foot.pitch;
  if(locomotion&&!q&&cycle?.i===k&&cycle.gait==='run'&&foot.mode==='swing'){
   const heelDrive=a.fit?runHeelRecovery(progress,speed,on,guard):{rise:0,reach:0,ankle:0};
   const drive=sprintRecovery(progress,forwardRun,on);
   heel.y+=(heelDrive.rise*(1-forwardRun)+drive.rise)*locomotion;
   heel.z+=(heelDrive.reach*(1-forwardRun)-drive.retract)*locomotion;
   pitch+=(heelDrive.ankle*(1-forwardRun)+drive.roll)*locomotion;
  }
  if(q&&q.air>0){
   const kick=airAnkle(q,s),capFoot=sampleClip(motion,s===1?11:14,v());
   // Keep captured heel variation, but separate the scissor and power jump.
   heel.y+=kick.y+T.MathUtils.clamp(capFoot.y+.88,-.02,.16)*q.air*.17;
   heel.z+=kick.z+T.MathUtils.clamp(capFoot.z,-.30,.24)*q.air*.12;
   pitch=mix(foot.pitch,kick.pitch,q.air);
  }
  const pelvis=v(s*.133*(a.fit?.hipWidth??1),0,-.006).applyQuaternion(a.pelvisMesh.quaternion)
   .add(v(sway,hip+legRise-.036,sharedPelvis?hipDepth:0));
  if(match&&!q&&foot.mode!=='plant'){
   // Ease back from maximum leg extension while the foot is free. A hard
   // length clamp makes the knee snap from straight to flexed in one frame.
   const reach=heel.distanceTo(pelvis),soft=.809+legRise,span=.091;
   if(reach>soft)heel.lerp(pelvis,1-(soft+span*Math.tanh((reach-soft)/span))/reach);
  }
  const knee=joint(pelvis,heel,.465+legRise*.52,.447+legRise*.48,v(s*(.26-.215*forwardRun),0,1),v(),(flow||forwardRun>.05)&&foot.mode==='plant');
  if(!useSkin||a.skin.proceduralLegs)leg.update(pelvis,knee,heel);
  const hem=pelvis.clone().lerp(knee,a.fit?.hem??.72);
  const sleeveStart=a.fit?pelvis.clone().lerp(knee,.178):pelvis.clone().add(v(0,.044,0));
  if(leg.short)leg.short(sleeveStart,sleeveStart.clone().lerp(hem,.44),hem);
  if(thighFrames)thighFrames.push([pelvis,knee]);
  leg.boot.position.copy(heel);leg.boot.rotation.set(pitch,foot.yaw-a.yaw,0);
  if(leg.cuff){
   leg.cuff.position.copy(heel);
   leg.cuff.quaternion.setFromUnitVectors(up,knee.clone().sub(heel).normalize());
  }
  const shoulder=v(s*.242*(a.fit?.shoulder??1),.426,.008).applyEuler(a.chest.rotation).add(a.chest.position);
  const pump=T.MathUtils.clamp(-heel.z*1.93,-1,1)*move;
  const aim=v(s*(mix(.292,.46,guard)-.036*forwardRun),hip+mix(-.143,.24,guard)+move*.185+pump*.106,.071+.168*move+.18*pump+.12*guard);
  const capArm=clip(s===1?3:6),capElbow=clip(s===1?4:7),capWrist=clip(s===1?5:8);
  const wArm=capWrist.clone().sub(capArm);
  wArm.x=T.MathUtils.clamp(wArm.x,-.48,.48);
  wArm.y=T.MathUtils.clamp(wArm.y,-.57,.52);
  wArm.z=T.MathUtils.clamp(wArm.z,-.37,.52);
  const targetMocap=shoulder.clone().addScaledVector(wArm,.92);
  aim.lerp(targetMocap,motionWeight*(useShotCapture?.53:q?.39:.43));
  if(locomotion&&!q){
   const armPath=courtWrist(body,s,scoring);
   const planted=shoulder.clone().add(v(armPath.x,armPath.y,armPath.z));
   aim.lerp(planted,locomotion*Math.max(.93*body.active*(on?.78:1),.86*guard));
  }else if(match&&!q){
   // Drive the opposing arm through foot strike, not at mid-swing.
   // Lead the wrist spring slightly so peak reach meets touchdown.
   const pumpPhase=(s===(left?-1:1)?1:-1)*Math.cos(Math.PI*progress+.42);
   const runner=v(s*.222,hip+.057+.24*Math.max(0,pumpPhase),.12+.265*pumpPhase);
   const lane=s*delta.x/Math.max(2.45,speed);
   const ready=v(s*(.57+.05*lane),hip+.181+.114*(scoring?1:0)+.096*lane,.270+.056*lane);
   aim.lerp(runner,runWeight*(on?.42:.68)).lerp(ready,guard*.62);
  }
  if(on&&!q&&!scoring){
   // Off hand shields the lane instead of mimicking a second dribble.
   aim.x=T.MathUtils.clamp(aim.x,s<0?-.40:.235,s<0?-.235:.40);
   aim.y=Math.min(aim.y,hip+.198);
   aim.z=Math.max(.07,aim.z);
  }
  const receive=(change===1?(scoring?1:0):scoring?smooth((change-.34)/.42):1-smooth((change-.23)/.39));
  let ballPalm=null,palmWeight=0;
  if(bp&&(receive||charge)){
   const target=v((bp.x-a.drawX)/scale.width,(bp.y-p.jump)/scale.height,(bp.z-a.drawZ)/scale.width).applyQuaternion(qi);
   ballPalm=target.clone();
   palmWeight=charge?gatherGrip*(scoring?1:smooth(n*2.85)*(1-(q?.guide??0))):receive*Math.max(smooth(grip*1.7),smooth((target.y-hip+.48)/.19));
   if(charge){
    if(scoring){
     // Bring a close gather up under the ball rather than pulling the
     // wrist backward into the shoulder on the way through the chest.
     const under=smooth((.41-target.z)/.26)*(1-smooth((target.y-1.79)/.31));
     target.add(v(s*.024,mix(q?.lay?-.149:-.070,-.167,under),mix(q?.lay?-.088:-.151,.006,under)));
    }
    else target.add(v(s*.152,-.065,q?.drive?.064:-.048));
    aim.lerp(target,gatherGrip*(scoring?.76+.24*smooth(n*3):smooth(n*2.85)));
   }else{
    target.add(v(s*.018,.157,-.090));
    // Follow the ball at contact but keep a loose, bent wrist between bounces.
    const free=v(s*.321,hip-.046+.044*move,.32+.095*move);
    aim.lerp(free,.65*receive).lerp(target,receive*(.11+.89*grip));
   }
  }
  if(bp&&poseFake){
   // Both palms join the ball during the show, then hold it at the chest.
   // Use the exact presented ball location, not a second animation clock.
   const f=poseFake.acquire;
   ballPalm=v((bp.x-a.drawX)/scale.width,(bp.y-p.jump)/scale.height,(bp.z-a.drawZ)/scale.width).applyQuaternion(qi);
   aim.lerp(ballPalm.clone().add(v(s*.125,-.08-.025*poseFake.peak,-.097)),.96*f);
   palmWeight=mix(palmWeight,.94,f);
  }
  if(bp&&settled>.004&&!q){
   // Receive with both hands, absorb toward the ribs, and give the
   // off hand back to the stride just before the first bounce.
   const strength=settled*(scoring?1:1-smooth((reception.age-.096)/.092));
   ballPalm=v((bp.x-a.drawX)/scale.width,(bp.y-p.jump)/scale.height,(bp.z-a.drawZ)/scale.width).applyQuaternion(qi);
   const catchWrist=ballPalm.clone().add(v(s*.132,-.05-.045*scoop,-.077));
   aim.lerp(catchWrist,strength*.94);
   palmWeight=Math.max(palmWeight,strength);
  }
  if(q){
   if(!scoring&&q.guide){
    const shield=q.drive?v(s*.438,hip+(q.lay?.435:.28),q.lay?.236:.075):v(s*.285,hip+.754,.355);
    aim.lerp(shield,q.guide);
    if(q.drive)aim.z+=.105*Math.sin(Math.PI*q.guide);
   }
   if(!p.action.released){arm.pickup=aim.clone();}
   if(p.action.released){
    if(scoring){
     const finish=q.dunk?v(s*.132,hip+.997-.102*q.flick,.375):
      q.lay?v(s*.204,hip+.916,.432):v(s*.143,hip+.958,.316);
     aim.lerp(finish,q.follow);
    }else if(!q.drive)aim.lerp(v(s*.054,hip+.875,.26),(1-q.guide)*q.follow);
    // Release from the actual last ball contact, not a hard-coded finish
    // pose. A late/early button-up still has to extend from the current wrist.
    if(arm.pickup&&!teleport)aim.lerp(arm.pickup,1-smooth(q.post/(q.dunk?.098:.112)));
    // Return through the ribs, not a straight-line collapse through the body.
    const down=Math.sin(Math.PI*q.recover);
    aim.x+=s*.087*down;aim.z+=.11*down;
   }
  }
  if(handBall&&!q){
   const contact=v((handBall.x-a.drawX)/scale.width,(handBall.y-p.jump)/scale.height,(handBall.z-a.drawZ)/scale.width).applyQuaternion(qi);
   if(sending){
    if(!inbound.release&&contact.lengthSq()<3.0)aim.lerp(contact.add(v(s*.115,-.055,-.074)),.96*smooth((.96-Math.hypot(contact.x,contact.z))/.65));
    if(inbound.release)aim.lerp(v(s*.19,hip+.35,.60),.94*(1-smooth(inbound.air/.26)));
   }else{
    const reach=smooth((inbound.air/inbound.duration-.57)/.33);
    aim.lerp(v(s*.175,hip+.26,.47),reach*.88);
    if(Math.hypot(contact.x,contact.z)<.66)aim.lerp(contact.add(v(s*.105,-.035,-.055)),reach*.83);
   }
  }
  if(!q&&(send||receivePass)){
   if(send){
    const push=smooth((send.age-.047)/.123)*(1-smooth((send.age-.182)/.22));
    aim.lerp(v(s*.195,hip+.315,.613),push*.93);
    if(passContact&&livePass&&!livePass.release){
     const b=v((passContact.x-a.drawX)/scale.width,(passContact.y-p.jump)/scale.height,(passContact.z-a.drawZ)/scale.width).applyQuaternion(qi);
     aim.lerp(b.add(v(s*.11,-.045,-.06)),smooth(send.age/.13)*.87);
    }
   }else{
    const u=clamp((livePass.t-livePass.prep)/livePass.dur),catchUp=smooth((u-.41)/.5);
    const b=v((passContact.x-a.drawX)/scale.width,(passContact.y-p.jump)/scale.height,(passContact.z-a.drawZ)/scale.width).applyQuaternion(qi);
    aim.lerp(v(s*.18,hip+.29,.48),catchUp*.68);
    if(Math.hypot(b.x,b.z)<.84)aim.lerp(b.add(v(s*.107,-.035,-.055)),catchUp*.84);
   }
  }
  if(defenseTake)aim.add(v(...defenseTake.wrist[k]));
  if(!q)arm.pickup=null;
  if(tail&&!p.action)aim.lerp(v(s*(p.hand===s?.14:.26),hip+.93,.35),tail*(p.hand===s?1:.78));
  if(p.guard>0&&!on)aim.lerp(v(s*.34,hip+(p.jump>.02?1:.5),.40),smooth(p.guard/.2));
  if(p.steal>.28&&!on&&s===1)aim.lerp(v(.23,hip+.18,.65),smooth((p.steal-.28)*3));
  // Gather from the last posed hand, not the dribble hand flag: a
  // crossover changes that flag before the ball reaches the other side.
  if(charge&&arm.wrist&&!teleport&&charge.t<.13){
   if(arm.gather?.id!==charge)arm.gather={id:charge,from:arm.wrist.clone()};
   const phase=smooth(charge.t/.13);
   aim.lerp(arm.gather.from,1-phase);palmWeight*=phase;
  }else arm.gather=null;
  if(!arm.wrist||teleport)arm.wrist=aim.clone();else arm.wrist.lerp(aim,1-Math.exp(-(charge?57:bp?38:q?27:23)*dt));
  const wrist=arm.wrist.clone();
  if(ballPalm&&palmWeight>0){
   const delta=wrist.clone().sub(ballPalm),span=delta.length();
   if(span<.166&&span>.001)wrist.addScaledVector(delta,(.166/span-1)*palmWeight);
  }
  const armSeam=flow&&!!(poseFake||tail||reception||g.mode==='rebound');
  const rate=q?7.1:armSeam?6.4:locomotion&&!on&&(guard>.055||Math.abs(delta.x)>.30||(p.motionLoad??0)>.07)?3.05:Infinity;
  if(arm.solvedWrist&&!teleport&&Number.isFinite(rate)){
   const length=arm.solvedWrist.distanceTo(wrist);
   if(length>rate*dt)wrist.lerp(arm.solvedWrist,1-rate*dt/length);
  }
  const axisPole=v(s*.47,-1,-.5);
  const capturedBend=capElbow.clone().sub(capArm.clone().lerp(capWrist,.5)).normalize();
  if(capturedBend.lengthSq()>.5)axisPole.lerp(capturedBend,motionWeight*(q?.25:.40)).normalize();
  if(locomotion&&!q){axisPole.lerp(v(s*(.24+.37*guard),-1,-.53+.35*guard),Math.max(.91*body.active,.88*guard)).normalize();}
  if(q&&scoring)axisPole.lerp(v((q.dunk?.8:.42)*s,-1,.13),q.set*q.follow*.84).normalize();
  if(q?.drive&&!scoring)axisPole.lerp(v(s*.68,-1,.07),q.set*q.follow);
  const keepPlane=flow||a.runPoleHold>0;
  if(teleport||!keepPlane)arm.bendAxis=null;
  const elbow=joint(shoulder,wrist,.329,.302,keepPlane?carryElbowPole(arm,shoulder,wrist,axisPole,dt):axisPole,v());
  if(!flow&&q&&!teleport&&arm.solvedElbow){
   // On a fast gather the elbow pole alone can traverse the torso even
   // if the wrist is still. Limit the retargeted joint, not ball motion.
   const length=arm.solvedElbow.distanceTo(elbow);
   if(length>9.2*dt)elbow.lerp(arm.solvedElbow,1-9.2*dt/length);
  }
  arm.solvedWrist??=v();arm.solvedWrist.copy(wrist);
  arm.solvedElbow??=v();arm.solvedElbow.copy(elbow);
  // Extend the palm along the forearm and curl down over the ball on the dribble.
  if(!useSkin)arm.update(shoulder,elbow,wrist);
  if(arm.bridge&&!useSkin){
   const clavicle=v(s*.124,.458,.010).applyQuaternion(a.chest.quaternion).add(a.chest.position);
   const wrap=shoulder.clone().lerp(elbow,.42);
   arm.bridge(clavicle,shoulder,wrap);
  }
  arm.delt.position.copy(shoulder).lerp(elbow,.116);
  arm.delt.quaternion.setFromUnitVectors(up,shoulder.clone().sub(elbow).normalize());
  arm.hand.position.copy(wrist);
  const axis=wrist.clone().sub(elbow).normalize();
  if(bp&&!charge&&receive)axis.lerp(v(-.14*s,-.33,.87).normalize(),receive*(.48+.44*grip)).normalize();
  if(q&&scoring){
   const tip=q.lay?v(-s*.09,.46,.89):q.dunk?v(-s*.12,-.92,.34):v(-s*.08,-.66,.74);
   // Let the fingers finish after the wrist rather than holding a stiff arm.
   axis.lerp(v(-s*.13,.79,.58).normalize(),q.finish*.79).normalize();
   // Spherical curl in the shot plane: normalized vector interpolation
   // used to flip nearly opposite hands abruptly on the dunk.
   const angle=mix(Math.atan2(axis.y,axis.z),Math.atan2(tip.y,tip.z),q.flick);
   const side=mix(axis.x,tip.x,q.flick);
   const r=Math.sqrt(Math.max(0,1-side*side));
   axis.set(side,r*Math.sin(angle),r*Math.cos(angle));
  }
  // A stable side axis prevents the 180-degree palm flip as a loose
  // hand swings past straight down. Roll toward the ball for two-hand
  // pickups; open the fingers for a catch and curl them through release.
  palmSide.set(1,0,0).addScaledVector(axis,-axis.x);
  if(palmSide.lengthSq()<.003)palmSide.set(0,0,1).addScaledVector(axis,-axis.z);
  palmSide.normalize();palmFront.crossVectors(palmSide,axis).normalize();
  palmPose.setFromRotationMatrix(palmFrame.makeBasis(palmSide,axis,palmFront));
  const reach=!!(sending||catching||send||receivePass);
  const roll=q?(scoring?.14:.98)*q.follow:reach?.91:bp&&receive?.08:1.01-.38*guard;
  palmPose.multiply(handRoll.setFromAxisAngle(up,-s*roll));
  if(ballPalm&&palmWeight>0){
   // Orient the palm tangent to the ball rather than pointing the fingers
   // through its center. The wrist sits behind the palm contact patch.
   const radial=ballPalm.sub(wrist),distance=radial.length();
   radial.normalize();
   const tangent=settled>.5?v(0,.22,1):charge&&!(q?.lay&&scoring)?v(0,1,.17):v(0,-.10,1);
   tangent.addScaledVector(radial,-radial.dot(tangent));
   if(tangent.lengthSq()>.001){
    const slope=Math.min(.53,.069/Math.max(.12,distance));
    tangent.normalize().multiplyScalar(Math.sqrt(1-slope*slope)).addScaledVector(radial,slope);
    palmSide.crossVectors(tangent,radial).normalize();
    palmFront.crossVectors(palmSide,tangent).normalize();
    const touch=new T.Quaternion().setFromRotationMatrix(palmFrame.makeBasis(palmSide,tangent,palmFront));
    palmPose.slerp(touch,palmWeight);
    axis.lerp(tangent,palmWeight).normalize();
   }
  }
  if(teleport)arm.hand.quaternion.copy(palmPose);
  else {
   // At the gather the ball can pass the wrist. Rate-limit the change
   // of palm tangent so the fingers cannot flip through it in one frame.
   const step=1-Math.exp(-(palmWeight>.5?112:bp||q?53:32)*dt);
   const limit=(q||armSeam)?28*dt/Math.max(.001,arm.hand.quaternion.angleTo(palmPose)):1;
   arm.hand.quaternion.slerp(palmPose,Math.min(step,limit));
  }
  if(arm.hand.morphTargetInfluences){
   const gripTarget=q?(scoring?.09+.27*q.flick:.16):reach?.13:
     bp&&receive?.15+.29*grip:.39+.28*runWeight-.19*guard;
   const curl=arm.hand.morphTargetInfluences;
   curl[0]=mix(curl[0],gripTarget,teleport?1:1-Math.exp(-23*dt));
  }
  if(useSkin)a.skin.poseLimb(k,{shoulder,elbow,wrist,handAxis:axis,pelvis,knee,heel});
 }
 if(thighFrames)a.connected.pose(a.pelvisMesh.position,a.pelvisMesh.quaternion,thighFrames,!sharedPelvis);
}

export function setBenchmarkSkin(a,visible){
 if(!a.skin)return false;
 a.skin.mesh.visible=visible;
 for(const x of a.arms){
  x.update.mesh.visible=!visible;x.delt.visible=!x.bridge;if(x.bridge)x.bridge.mesh.visible=!visible;x.delt.scale.set(visible?.079:.091,visible?.105:.128,visible?.077:.087);x.hand.visible=true;
  x.hand.material.color.set(a.hero?'#97664a':skinTone(a.profile.skin));
 }
 for(const x of a.legs)x.update.mesh.visible=!visible||!!a.skin.proceduralLegs;
 return true;
}
