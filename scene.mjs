import * as T from './three.module.min.js';
import {createAthlete,poseAthlete} from './athlete.mjs';
import {RIM,ballAt,clamp,mix} from './rules.mjs';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=V(0,1,0);
const yrot=new T.Quaternion();
const paint=(c,r=.66,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const flat=c=>new T.MeshBasicMaterial({color:c});
const geom={box:new T.BoxGeometry(1,1,1),round:new T.SphereGeometry(1,12,8),joint:new T.CapsuleGeometry(.5,1,3,8),disc:new T.CircleGeometry(1,32)};
const mesh=(g,m,parent)=>{const a=new T.Mesh(g,m);parent.add(a);return a;};
function box(parent,mat,x,y,z,w,h,d){const a=mesh(geom.box,mat,parent);a.position.set(x,y,z);a.scale.set(w,h,d);return a;}
function round(parent,mat,x,y,z,w,h,d){const a=mesh(geom.round,mat,parent);a.position.set(x,y,z);a.scale.set(w,h,d);return a;}
function limb(parent,mat){return mesh(geom.joint,mat,parent);}
function segment(mesh,a,b,rx,rz){
 const dep=b.clone().sub(a),len=dep.length();
 mesh.position.copy(a).addScaledVector(dep,.5);
 mesh.scale.set(rx,Math.max(.015,len*.55),rz);
 if(len>1e-4)mesh.quaternion.setFromUnitVectors(up,dep.multiplyScalar(1/len));
}
function surface(w,h,fn){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 fn(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;return t;
}
function courtTexture(){
 return surface(1536,1344,(c,w,h)=>{
  let seed=2847;const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  c.fillStyle='#b98351';c.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=14){
   for(let x=-(y%56)*5;x<w;){
    const len=76+r()*115,col=26+r()*12;
    c.fillStyle=`hsl(${col},${35+r()*19}%,${51+r()*14}%)`;c.fillRect(x,y,len-1,13.5);
    c.strokeStyle='rgba(95,54,21,.10)';for(let j=0;j<5;j++){const yy=y+r()*13;c.beginPath();c.moveTo(x,yy);c.lineTo(x+len,yy+(r()-.5)*5);c.stroke();}
    x+=len;
   }
  }
  const sx=x=>(x+8)/16*w,sy=z=>(z+7.5)/15*h;
  const court=(x0,z0,x1,z1)=>c.fillRect(sx(x0),sy(z0),sx(x1)-sx(x0),sy(z1)-sy(z0));
  c.fillStyle='#151f2a';court(-8,-7.5,8,-6.52);court(-8,6.95,8,7.5);court(-8,-6.52,-7.53,6.95);court(7.53,-6.52,8,6.95);
  c.fillStyle='#4d5a48';court(-2.45,-6.5,2.45,-.7);
  c.fillStyle='#ffffff12';court(-2.22,-6.43,2.22,-.75);
  c.strokeStyle='#ffefca';c.lineWidth=4;c.strokeRect(sx(-7.5),sy(-6.5),sx(7.5)-sx(-7.5),sy(6.95)-sy(-6.5));
  c.strokeRect(sx(-2.45),sy(-6.5),sx(2.45)-sx(-2.45),sy(-.7)-sy(-6.5));
  const arc=(x,z,r,a,b)=>{c.beginPath();c.ellipse(sx(x),sy(z),r*w/16,r*h/15,0,a,b);c.stroke()};
  arc(0,-.7,1.75,0,Math.PI*2);
  arc(0,-5.25,1.18,0,Math.PI);
  arc(0,-5.25,6.65,-.18,Math.PI+.18);
  c.beginPath();c.moveTo(sx(-6.54),sy(-6.5));c.lineTo(sx(-6.54),sy(-6.44));c.moveTo(sx(6.54),sy(-6.5));c.lineTo(sx(6.54),sy(-6.44));c.stroke();
  c.beginPath();c.moveTo(sx(-7.5),sy(6.48));c.lineTo(sx(7.5),sy(6.48));c.stroke();
  c.fillStyle='#26352f';c.font='italic 900 120px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText('RR',sx(0),sy(3.8));c.font='900 22px system-ui';c.letterSpacing='7px';c.fillText('THE DUEL',sx(0),sy(4.65));
  c.fillStyle='#dcfacc';c.font='900 33px system-ui';c.fillText('RIM RIOT  /  FOUNDRY COURT',sx(0),sy(-7.05));
  c.fillStyle='#d7edda';c.font='900 15px system-ui';
  for(let z of [-5,-3,-1,1,3,5]){c.fillStyle='#b2e8a7';c.fillRect(sx(-7.85),sy(z),13,2);c.fillRect(sx(7.72),sy(z),13,2);}
 });
}
function boardTexture(){
 return surface(1024,220,(c,w,h)=>{
  c.fillStyle='#0c1423';c.fillRect(0,0,w,h);
  for(let y=2;y<h;y+=4){c.fillStyle=y%8===2?'#31445250':'#20364c40';c.fillRect(0,y,w,1);}
  c.strokeStyle='#96ff7d';c.lineWidth=5;c.strokeRect(8,8,w-16,h-16);
  c.fillStyle='#e5ffce';c.textAlign='center';c.textBaseline='middle';c.font='italic 900 85px system-ui';c.fillText('THE DUEL',w/2,95);
  c.fillStyle='#93df83';c.font='750 23px system-ui';c.letterSpacing='7px';c.fillText('RIM RIOT   /   V5',w/2,163);
 });
}
const solidNet=new T.LineBasicMaterial({color:0xe2e9dd,transparent:true,opacity:.82});
function addHoop(world){
 const steel=paint('#243648',.38,.36),orange=paint('#ff6430',.37,.2),rail=paint('#6a7a85',.5,.26);
 box(world,steel,0,.23,-7.27,1.55,.46,1.0);box(world,steel,0,1.62,-7.26,.31,2.97,.34);
 box(world,rail,0,3.37,-6.65,.18,.14,1.35);
 const glass=new T.MeshPhysicalMaterial({color:'#b7e3ee',transparent:true,opacity:.30,roughness:.25,depthWrite:false,side:T.DoubleSide});
 box(world,glass,0,3.49,-5.69,1.83,1.06,.055);
 const white=flat('#f0eee1');
 for(const y of [2.97,4.01])box(world,white,0,y,-5.65,1.88,.035,.035);
 for(const x of [-.93,.93])box(world,white,x,3.49,-5.65,.035,1.08,.035);
 for(const y of [3.10,3.51])box(world,white,0,y,-5.65,.60,.034,.024);
 for(const x of [-.30,.30])box(world,white,x,3.30,-5.65,.034,.41,.024);
 box(world,orange,0,3.045,-5.57,.20,.065,.25);
 const rim=mesh(new T.TorusGeometry(.229,.019,10,36),orange,world);rim.rotation.x=-Math.PI/2;rim.position.set(0,3.05,-5.25);
 const nodes=[],idx=[];
 for(let j=0;j<5;j++)for(let i=0;i<12;i++){const a=(i+j*.48)*Math.PI/6,r=mix(.223,.137,j/4);nodes.push(Math.cos(a)*r,-j*.091,Math.sin(a)*r);}
 for(let j=0;j<4;j++)for(let i=0;i<12;i++){const a=j*12+i,b=a+12;idx.push(a,b,a,(j+1)*12+(i+11)%12);}
 const netGeom=new T.BufferGeometry();netGeom.setAttribute('position',new T.Float32BufferAttribute(nodes,3));netGeom.setIndex(idx);
 const net=new T.LineSegments(netGeom,solidNet);net.position.copy(rim.position);net.frustumCulled=false;world.add(net);
 return {net,rest:nodes};
}
function arena(world){
 const court=mesh(new T.PlaneGeometry(16,15),new T.MeshStandardMaterial({map:courtTexture(),roughness:.52,metalness:.07}),world);
 court.rotation.x=-Math.PI/2;
 box(world,paint('#192633'),0,-.13,0,42,.14,35);
 const wall=paint('#243144'),ledge=paint('#364452'),rail=paint('#536676',.45);
 box(world,wall,0,3.3,-10.9,32,6.6,.25);
 box(world,wall,-12.8,3.1,0,.35,6.2,24);
 box(world,wall,12.8,3.1,0,.35,6.2,24);
 for(let k=0;k<4;k++){
  box(world,ledge,0,.15+k*.33,-8.57-k*.48,28,.28,.6);
  box(world,ledge,-8.8-k*.72,.17+k*.35,-.05,.72,.28,18);
  box(world,ledge,8.8+k*.72,.17+k*.35,-.05,.72,.28,18);
 }
 const sign=mesh(new T.PlaneGeometry(6.9,1.48),new T.MeshBasicMaterial({map:boardTexture()}),world);
 sign.position.set(0,4.88,-10.48);
 const ad=new T.MeshBasicMaterial({map:boardTexture()});
 for(const x of [-5.65,5.65]){const panel=mesh(new T.PlaneGeometry(3.25,.70),ad,world);panel.position.set(x,.46,-7.76);}
 for(let i=-5;i<=5;i++){
  box(world,rail,i*2.4,3.7,-10.65,.11,7.4,.1);
  box(world,flat(i%2===0?'#c7fbd2':'#849fbb'),i*2.4,6.35,-10.55,.9,.07,.18);
 }
 for(let i=-3;i<=3;i++){
  box(world,rail,0,6.88,i*3.25,23,.12,.12);
  for(const x of [-6,0,6])box(world,flat('#e9fff6'),x,6.78,i*3.25,1.3,.05,.25);
 }
 for(const x of [-8.34,8.34]){
  box(world,rail,x,.69,0,.06,.06,14);
  for(let j=-3;j<=3;j++) box(world,rail,x,.34,j*2,.06,.68,.06);
 }
 const crowd=[0x354862,0x688972,0xb46d50,0x59677a,0xa6aa93,0x385457,0x4a3645];
 const amount=102,people=new T.InstancedMesh(geom.joint,paint('#ffffff'),amount),heads=new T.InstancedMesh(geom.round,paint('#ffffff'),amount);
 const temp=new T.Object3D();let n=0;
 const add=(x,y,z,i)=>{
  temp.rotation.set(0,0,0);temp.position.set(x,y+.31,z);temp.scale.set(.32,.32,.26);temp.updateMatrix();people.setMatrixAt(n,temp.matrix);people.setColorAt(n,new T.Color(crowd[(n*13)%crowd.length]));
  temp.position.y+=.29;temp.scale.set(.115,.14,.112);temp.updateMatrix();heads.setMatrixAt(n,temp.matrix);heads.setColorAt(n,new T.Color([0x94624b,0xc18f6a,0x725045,0xd7a27c][i%4]));n++;
 };
 for(let i=0;i<24;i++)for(let k=0;k<2;k++)add((i-11.5)*.87,.46+k*.62,-8.68-k*.85,i+k);
 for(let s of [-1,1])for(let i=0;i<13;i++)for(let k=0;k<2;k++)add(s*(9+k*1.02),.35+k*.63,(i-6)*1.26,i+k);
 people.count=n;heads.count=n;world.add(people,heads);
 return addHoop(world);
}
function makeBall(world){
 const mat=new T.MeshStandardMaterial({map:surface(512,256,(c,w,h)=>{
  c.fillStyle='#c66737';c.fillRect(0,0,w,h);
  let seed=73;for(let i=0;i<16000;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%w;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const y=seed%h;c.fillStyle=i%3?'#5b251636':'#f7a76365';c.fillRect(x,y,1,1);}
  c.strokeStyle='#452913';c.lineWidth=5.6;for(const x of [0,128,256,384,512]){c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+50,61,x-50,187,x,256);c.stroke();}
  c.beginPath();c.moveTo(0,128);c.lineTo(512,128);c.stroke();
 }),roughness:.72});
 return mesh(new T.SphereGeometry(.123,20,14),mat,world);
}
export function createScene(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const scene=new T.Scene();scene.background=new T.Color('#111d2d');scene.fog=new T.Fog('#182637',21,49);
 scene.add(new T.HemisphereLight(0xc4e4ff,0x8d623d,1.60));
 const sun=new T.DirectionalLight(0xffe9d5,2.68);sun.position.set(2.8,5.3,-4);scene.add(sun);
 const rimLight=new T.DirectionalLight(0xb9f8ef,1.12);rimLight.position.set(-4,5,-6);scene.add(rimLight);
 const hoop=arena(scene),humans=[createAthlete(scene,false),createAthlete(scene,true)],ball=makeBall(scene);
 const marker=mesh(new T.RingGeometry(.32,.38,30),new T.MeshBasicMaterial({color:'#b2ff7c',transparent:true,opacity:.83,side:T.DoubleSide}),scene);marker.rotation.x=-Math.PI/2;
 const camera=new T.PerspectiveCamera(50,1,.1,62);
 const camP=V(-.65,1.72,-1.45),camT=V(0,1.27,1.35);let cameraStyle=0, menuTime=0, pixelRatio=1;
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w<1||h<1)return;
  const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
  const max=mobile?1.18:1.5;
  pixelRatio=Math.min(devicePixelRatio||1,max,Math.sqrt(1100000/(w*h)));
  renderer.setPixelRatio(pixelRatio);renderer.setSize(w,h,false);
  camera.aspect=w/h;camera.fov=w<h?62:50;camera.updateProjectionMatrix();
 }
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 function setCamera(){cameraStyle=1-cameraStyle;return cameraStyle?'BASELINE':'BROADCAST';}
 function reset(){for(const h of humans){h.drawX=null;h.drawZ=null;h.yaw=null;}}
 function draw(g,dt,menu=false,inspect=false){
  g.showcase=menu||inspect;
  if(menu||inspect){
   menuTime+=dt;
   g.players[0].face=Math.PI;
   g.players[1].x=3.9;g.players[1].z=-2.2;
  }
  humans[1].root.visible=humans[1].shadow.visible=!g.practice&&!inspect&&!menu;
  for(let i=0;i<2;i++)if(!g.practice||i===0)poseAthlete(humans[i],g.players[i],g,i,dt,ballAt);
  if(menu||inspect)humans[0].root.rotation.y=Math.PI+(inspect?menuTime*.57:Math.sin(menuTime*.65)*.24);
  const handler=g.players[0], t=1-Math.exp(-4.2*dt), bg=ballAt(g);
  marker.position.set(humans[0].drawX,.016,humans[0].drawZ);marker.visible=!menu&&!inspect;
  ball.visible=!menu&&!inspect; ball.position.set(bg.x,bg.y,bg.z);
  if(!menu)ball.rotation.x+=dt*(g.flight?8.8:3.3);ball.rotation.z+=dt*.87;
  const netPos=hoop.net.geometry.attributes.position, rest=hoop.rest, u=g.loose?g.time-g.loose.time:1, shake=u<.40&&Math.abs(g.loose?.x||0)<.12?Math.sin(u*31)*(1-u/.4)*.07:0;
  for(let i=0;i<netPos.count;i++){netPos.setXYZ(i,rest[i*3]+shake*(-rest[i*3+1]),rest[i*3+1]-Math.abs(shake)*.45,rest[i*3+2]+shake*(-rest[i*3+1]));}netPos.needsUpdate=true;
  if(inspect){camP.lerp(V(0,1.25,-1.95),t);camT.lerp(V(0,1.11,1.35),t);}
  else if(menu){camP.lerp(V(-.54+Math.sin(menuTime*.54)*.46,1.61,-1.23),t);camT.lerp(V(-.10,1.28,1.35),t);}
  else if(cameraStyle){camP.lerp(V(handler.x*.38,4.6,7.9+handler.z*.42),t);camT.lerp(V(handler.x*.26,1.15,-2.35+handler.z*.26),t);}
  else {camP.lerp(V(9.65+handler.x*.20,4.75,-.05+handler.z*.49),t);camT.lerp(V(handler.x*.47,1.11,-2.25+handler.z*.42),t);}
  camera.position.copy(camP);camera.lookAt(camT);renderer.render(scene,camera);
 }
 return {draw,resize,setCamera,reset,renderer,screenAxes(){
  const f=V();camera.getWorldDirection(f);f.y=0;f.normalize();return {r:V(-f.z,0,f.x),f};
 }};
}
