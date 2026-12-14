import * as T from './three.module.min.js';
import {makeFeet,driveFeet} from './footwork.mjs';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(t)=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const paint=(color,roughness=.72,extra={})=>new T.MeshStandardMaterial({color,roughness,...extra});
const ball=new T.SphereGeometry(1,16,12);
const up=v(0,1,0);
function add(g,m,p){const o=new T.Mesh(g,m);p.add(o);return o;}
function detail(p,m,x,y,z,a,b,c){const o=add(ball,m,p);o.position.set(x,y,z);o.scale.set(a,b,c);return o;}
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
 const g=grid(rings.length,sides),pos=g.attributes.position;
 for(let j=0;j<rings.length;j++){
  const [y,a,b,cy=0]=rings[j];
  for(let k=0;k<=sides;k++){
   const phi=k/sides*Math.PI*2,x=a*Math.sin(phi),z=cy+b*Math.cos(phi);
   pos.setXYZ(j*(sides+1)+k,...deform(j,phi,x,y,z));
  }
 }
 g.computeVertexNormals();
 const n=g.attributes.normal;
 for(let j=0;j<rings.length;j++){const a=j*(sides+1),b=a+sides,w=v().fromBufferAttribute(n,a).add(v().fromBufferAttribute(n,b)).normalize();n.setXYZ(a,w.x,w.y,w.z);n.setXYZ(b,w.x,w.y,w.z);}
 return add(g,m,p);
}
const armR=[[.088,.079],[.090,.086],[.080,.075],[.067,.063],[.057,.054],[.068,.067],[.059,.054],[.046,.040],[.034,.027]];
const legR=[[.119,.110],[.116,.107],[.100,.091],[.083,.075],[.069,.067],[.082,.077],[.081,.075],[.062,.058],[.047,.043],[.038,.035],[.037,.035]];
function bend(p,mat,radii,sides=12){
 const g=grid(radii.length,sides);
 const o=add(g,mat,p);o.frustumCulled=false;
 const pos=g.attributes.position, ca=v(), tangent=v(), cross=v(), depth=v(), L=v(),M=v(),joint=v(),q=v();
 const cs=Array.from({length:sides+1},(_,k)=>[Math.sin(k*2*Math.PI/sides),Math.cos(k*2*Math.PI/sides)]);
 return (a,b,c,width=1)=>{
  L.subVectors(b,a);M.subVectors(c,b);joint.copy(L).add(M);
  for(let j=0;j<radii.length;j++){
   const f=j/(radii.length-1),t=f*2;
   if(t<=1)ca.copy(a).addScaledVector(L,t);else ca.copy(b).addScaledVector(M,t-1);
   tangent.copy(t<=1?L:M).lerp(joint,.49*(1-smooth(Math.abs(f-.5)*5))).normalize();
   cross.crossVectors(v(0,0,1),tangent).normalize();
   if(cross.lengthSq()<.5)cross.set(1,0,0);
   depth.crossVectors(tangent,cross);
   for(let k=0;k<=sides;k++){
    q.copy(ca).addScaledVector(cross,cs[k][0]*radii[j][0]*width).addScaledVector(depth,-cs[k][1]*radii[j][1]*width);
    pos.setXYZ(j*(sides+1)+k,q.x,q.y,q.z);
   }
  }
  pos.needsUpdate=true;g.computeVertexNormals();
 };
}
function kitMaterial(away){
 const accent=away?'#ffd2a1':'#66f9f5',number=away?'24':'07';
 const tex=texture(512,512,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,w,0);grad.addColorStop(0,away?'#b4442e':'#022c35');grad.addColorStop(.5,away?'#8a2424':'#064a4e');grad.addColorStop(1,away?'#b4442e':'#022c35');c.fillStyle=grad;c.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=5)for(let x=y%10;x<w;x+=7){c.fillStyle='#fcf9f220';c.fillRect(x,y,1,1);}
  c.fillStyle=accent;for(const x of [117,131,373,387])c.fillRect(x,0,3,h);
  c.fillStyle=away?'#f5a66f':'#5bdfdc';c.fillRect(0,7,w,9);c.fillRect(0,h-12,w,8);
  for(const x of [0,w/2,w]){
   c.textAlign='center';c.fillStyle='#f9faf0';c.font='bold 54px sans-serif';c.fillText(number,x,224);
   c.fillStyle=accent;c.font='bold 20px sans-serif';c.fillText(away?'FORGE':'VOLT',x,153);
  }
 });
 return paint('#ffffff',.86,{map:tex});
}
export function createAthlete(scene,away){
 const root=new T.Group();scene.add(root);
 const armSkin=paint(away?'#b57b5d':'#8d533b',.68,{side:T.DoubleSide});
 const face=paint(away?'#ae765a':'#8d5943',.69);
 const ear=paint(away?'#945446':'#6b392f',.8);
 const hair=paint(away?'#211918':'#191411',.98);
 const white=paint('#cab2a2',.63),iris=paint('#221911',.42);
 const lip=paint(away?'#783d38':'#62332e',.66);
 const uniform=kitMaterial(away);
 const shorts=paint(away?'#8e2827':'#093e48',.89,{side:T.DoubleSide});
 const trim=paint(away?'#e99a6a':'#55cabe',.77);
 const sock=paint(away?'#ddd2bb':'#e3efec',.92), sweat=paint(away?'#562524':'#113d4a',.93);
 const rubber=paint('#d3d1bf',.67),shoe=paint(away?'#f1dccc':'#cfe9e2',.47),shoeDark=paint(away?'#461e1c':'#113637',.71);
 const chest=new T.Group();root.add(chest);
 const pelvisMesh=new T.Group();root.add(pelvisMesh);
 loft(pelvisMesh,shorts,[[-.143,.222,.103],[-.112,.251,.115],[-.077,.245,.128],[-.041,.219,.127],[.007,.182,.114]],(j,ang,x,y,z)=>[x,y+.018*Math.cos(2*ang),z],32);
 loft(pelvisMesh,trim,[[-.031,.185,.120],[-.009,.182,.115]],undefined,32);
 loft(chest,uniform,[[-.108,.159,.103],[-.06,.182,.124],[.02,.175,.12],[.105,.192,.127],[.19,.217,.131],[.29,.241,.151],[.40,.243,.145],[.49,.229,.116],[.54,.180,.086],[.574,.080,.064]],(j,phi,x,y,z)=>{
   const front=Math.sign(z),fold=Math.sin(7*phi+j*.81)*.005+Math.sin(14*phi-j*.60)*.002;
   return [x*(1+fold*4),y-(j>=8?Math.max(0,Math.cos(phi))*.058:0),z+front*fold];
 });
 loft(chest,face,[[.49,.096,.065],[.55,.085,.068],[.60,.068,.061],[.66,.060,.059],[.687,.061,.058]],(_,p,x,y,z)=>[x,y,z+.022]);
 loft(chest,trim,[[.563,.102,.076],[.575,.085,.068]],(_,p,x,y,z)=>[x,y-Math.max(0,Math.cos(p))*.054,z],32);
 const head=new T.Group();chest.add(head);head.position.set(0,.697,.037);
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
 return [x*(1+ripple*3),y+front*(j===0?.071:j===1?.051:j===2?.029:0)+ripple,z-ripple];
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
  const hand=new T.Group();root.add(hand);
  detail(hand,face,0,.027,0,.040,.050,.023);
  for(let i=0;i<4;i++)detail(hand,face,(i-1.5)*.016,.064+(i===1?.008:0),.003,.010,.031,.010).rotation.z=(i-1.5)*-.06;
  detail(hand,face,-s*.038,.023,.010,.015,.029,.014).rotation.z=s*.35;
  const delt=detail(root,face,0,0,0,.091,.128,.087);
  const band=s===1?detail(hand,sweat,0,.001,0,.042,.017,.030):null;
  arms.push({update:bend(root,armSkin,armR),hand,delt,band});
  const boot=new T.Group();root.add(boot);
  loft(boot,rubber,[[-.085,.013,.062,.061],[-.080,.074,.159,.058],[-.055,.078,.163,.060],[-.040,.077,.158,.058]],undefined,20);
  loft(boot,shoe,[[-.048,.076,.158,.058],[-.028,.075,.151,.052],[.008,.069,.127,.039],[.047,.057,.085,.005],[.074,.045,.054,-.005]],undefined,20);
  for(let j=0;j<5;j++)detail(boot,shoeDark,0,.026+j*.008,.111-j*.018,.046-j*.002,.003,.004).rotation.z=j%2?.11:-.10;
  loft(boot,sock,[[.018,.048,.053],[.066,.047,.047],[.114,.039,.043],[.151,.038,.041]],undefined,16);
  detail(boot,shoeDark,0,.006,-.081,.042,.014,.031);
  detail(boot,rubber,0,-.067,.163,.073,.015,.024);
  detail(boot,trim,s*.067,-.017,.052,.008,.014,.071).rotation.x=.12;
  legs.push({update:bend(root,armSkin,legR),short:bend(root,shorts,[[.129,.122],[.127,.122],[.121,.115],[.117,.112],[.112,.105]],16),boot});
 }
 const shadow=add(new T.PlaneGeometry(1.33,1.13),new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:texture(64,64,(c,w,h)=>{
 const t=c.createRadialGradient(w/2,h/2,1,w/2,h/2,w*.49);t.addColorStop(0,'#181015b8');t.addColorStop(.55,'#18101568');t.addColorStop(1,'#18101500');c.fillStyle=t;c.fillRect(0,0,w,h);
 })}),scene);shadow.rotation.x=-Math.PI/2;
 return {root,chest,pelvisMesh,head,arms,legs,shadow,away,kit:away?'Forge #24':'Volt #07'};
}
// Two link chain; signed pole puts the elbow/knee on the correct side of the limb.
const d=v(), pole=v();
function joint(a,b,l1,l2,axis,out){
 d.subVectors(b,a);const raw=d.length(),len=Math.min(l1+l2-.001,Math.max(Math.abs(l1-l2)+.005,raw));
 d.multiplyScalar(1/Math.max(.001,raw));
 if (raw>len)b.copy(a).addScaledVector(d,len);
 pole.copy(axis).addScaledVector(d,-axis.dot(d)).normalize();
 const a1=(l1*l1-l2*l2+len*len)/(2*len);
 return out.copy(a).addScaledVector(d,a1).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-a1*a1)));
}
const qi = new T.Quaternion();
export function poseAthlete(a,p,g,i,dt,ballAt){
 const teleport=a.drawX==null||Math.hypot(p.x-a.drawX,p.z-a.drawZ)>1.3;
 const f=teleport?1:1-Math.exp(-37*dt);
 a.drawX=mix(a.drawX??p.x,p.x,f);a.drawZ=mix(a.drawZ??p.z,p.z,f);
 a.yaw=(a.yaw??p.face)+Math.atan2(Math.sin(p.face-(a.yaw??p.face)),Math.cos(p.face-(a.yaw??p.face)))*f;
 a.root.position.set(a.drawX,p.jump,a.drawZ);a.root.rotation.y=a.yaw;
 a.shadow.position.set(a.drawX,.012,a.drawZ);a.shadow.material.opacity=1/(1+1.5*p.jump);
 const charge=g.charge?.i===i?g.charge:null, n=charge?clamp(charge.t/charge.look.target):0, on=g.team===i&&!g.flight&&!g.loose;
 const speed=Math.hypot(p.vx,p.vz),move=clamp(speed/5),tail=smooth(p.follow/.40),defense=!on&&g.team!==i;
 if(teleport||!a.feet)a.feet=makeFeet(a.drawX,a.drawZ,a.yaw);
 a.feet=driveFeet(a.feet,{x:a.drawX,z:a.drawZ,face:a.yaw,vx:p.vx,vz:p.vz,defense,jump:p.jump},dt);
 const landing=Math.sin(Math.PI*Math.max(0,1-a.feet.land/.18))*(a.feet.land>0?1:0);
 const delta=v(p.vx,0,p.vz).applyAxisAngle(up,-a.yaw);
 const cycle=a.feet.swing;
 const strideBeat=cycle?Math.sin(Math.PI*cycle.t/cycle.dur):0;
 const stance=defense?.108:.036, low=stance+.128*Math.sin(n*Math.PI)+.078*landing+.045*move+.065*clamp(p.guard*4);
 let hip=.993-low+.018*strideBeat;
 const sway=(a.feet.swing?.i===0?.026:-.026)*move*strideBeat, lean=.16*move*(delta.z/(speed||1))+(defense?.10:0)-.12*tail+.12*landing;
 const localFeet=a.feet.feet.map((f,i)=>({f,heel:v(f.x-a.drawX,.086+f.y,f.z-a.drawZ).applyAxisAngle(up,-a.yaw)}));
 for(let i=0;i<2;i++){
  const h=localFeet[i].heel, d=Math.hypot(h.x-(i===0?-.133:.133)-sway,h.z);
  // Lower and transfer the hips before allowing a support knee to straighten.
  if(localFeet[i].f.mode==='plant')hip=Math.min(hip,h.y+.036+Math.sqrt(Math.max(.31,.897**2-Math.min(.60,d)**2)));
 }
 const breath=Math.sin(g.time*3.6)*.007*(1-move);
 a.chest.position.set(sway,hip+breath,0);
 a.pelvisMesh.position.set(sway,hip,0);
 a.chest.rotation.set(lean,Math.sin(p.phase)*.070*move,(-.17*delta.x/(speed||1))*move);
 a.head.rotation.x=-lean*.7;
 const bp=on&&!g.showcase?ballAt(g):null;
 if(bp)qi.setFromAxisAngle(up,-a.yaw);
 for(let k=0;k<2;k++){
  const s=k===0?-1:1, ph=p.phase+k*Math.PI, leg=a.legs[k], arm=a.arms[k];
  const {f: foot,heel}=localFeet[k],lift=foot.y;
  const pelvis=v(s*.133+sway,hip-.036,-.006);
  const knee=joint(pelvis,heel,.465,.447,v(s*.26,0,1),v());
  leg.update(pelvis,knee,heel);
  const hem=pelvis.clone().lerp(knee,.72);leg.short(pelvis.clone().add(v(0,.025,0)),pelvis.clone().lerp(hem,.5),hem);
  leg.boot.position.copy(heel);leg.boot.rotation.set(foot.pitch,foot.yaw-a.yaw,0);
  const shoulder=v(s*.242,.426,.008).applyEuler(a.chest.rotation).add(a.chest.position);
  const aim=v(s*(defense?.46:.29),hip+(defense?.24:-.165)+lift*.65,.048-.30*Math.cos(ph)*move+(defense?.12:0));
  if(bp&&(p.hand===s||charge)){
   const target=v(bp.x-a.drawX,bp.y-p.jump,bp.z-a.drawZ).applyQuaternion(qi);
   target.add(v(s*(charge?.10:.018),charge?-.028:.113,charge?-.015:-.017));
   aim.lerp(target,charge?(.5+.5*smooth(n*3)):.85);
  }
  if(tail)aim.lerp(v(s*(p.hand===s?.14:.26),hip+.93,.35),tail*(p.hand===s?1:.78));
  if(p.guard>0&&!on)aim.lerp(v(s*.34,hip+(p.jump>.02?1:.5),.40),smooth(p.guard/.2));
  if(p.steal>.28&&!on&&s===1)aim.lerp(v(.23,hip+.18,.65),smooth((p.steal-.28)*3));
  if(!arm.wrist||teleport)arm.wrist=aim.clone();else arm.wrist.lerp(aim,1-Math.exp(-(bp?35:21)*dt));
  const wrist=arm.wrist.clone();
  const elbow=joint(shoulder,wrist,.329,.302,v(s*.47,-1,-.5),v());
  // Extend the palm along the forearm and curl down over the ball on the dribble.
  arm.update(shoulder,elbow,wrist);
  arm.delt.position.copy(shoulder).lerp(elbow,.116);
  arm.delt.quaternion.setFromUnitVectors(up,shoulder.clone().sub(elbow).normalize());
  arm.hand.position.copy(wrist);
  const axis=wrist.clone().sub(elbow).normalize();
  if(bp&&!charge&&s===p.hand)axis.lerp(v(.10*s,-.78,.52).normalize(),.73).normalize();
  arm.hand.quaternion.setFromUnitVectors(up,axis);
 }
}
