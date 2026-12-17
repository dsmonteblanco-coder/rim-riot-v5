import * as T from '../vendor/three.module.min.js';
const C={floor:0xc9a87b,paint:0x334e5e,line:0xefe7d8,trim:0xd99051};
function wood(){
 const can=document.createElement('canvas');can.width=512;can.height=1024;
 const c=can.getContext('2d'),colors=['#bf9562','#cba578','#cea777','#b88c59','#ceab82','#c5a070','#cfa877','#bd9a70'];
 for(let col=0;col<16;col++){
  const x=col*32;
  for(let b=-1;b<5;b++){
   const y=b*263+(col*91)%263;
   c.fillStyle=colors[(col*119+(b+1)*17)%colors.length];c.fillRect(x,y,32,263);
   c.fillStyle='#513c2c28';c.fillRect(x,y,1,263);c.fillRect(x,y,32,1);
   for(let k=0;k<18;k++){const f=(13*k+7*col)%31;c.fillStyle=k%2?'#513b2314':'#fff2d922';c.fillRect(x+f,y+(19*k+7*b)%219,1,17+(k*17)%39);}
  }
 }
 const t=new T.CanvasTexture(can);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,2);t.anisotropy=4;return t;
}
const basic=color=>new T.MeshBasicMaterial({color});
function box(scene,w,h,d,x,y,z,m){
 const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);scene.add(mesh);return mesh;
}
function flat(scene,w,d,x,z,m,y=.012){
 const mesh=new T.Mesh(new T.PlaneGeometry(w,d),m);mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);scene.add(mesh);return mesh;
}
function arc(scene,cx,cz,r,a,b,m,w=.052){
 const p=[],idx=[];
 for(let i=0;i<=72;i++){
  const t=a+(b-a)*i/72;
  for(const d of [-w/2,w/2])p.push(cx+(r+d)*Math.cos(t),.018,cz+(r+d)*Math.sin(t));
  if(i){const k=2*i;idx.push(k-2,k-1,k,k,k-1,k+1);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);
 const mesh=new T.Mesh(g,m);scene.add(mesh);return mesh;
}
function floorLabel(scene,text,x,z,w,d){
 const ca=document.createElement('canvas');ca.width=512;ca.height=144;
 const c=ca.getContext('2d');c.font='900 italic 90px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#223746';c.fillText(text,256,66,480);
 const map=new T.CanvasTexture(ca);map.colorSpace=T.SRGBColorSpace;
 return flat(scene,w,d,x,z,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),.031);
}
export function createCourt(canvas,{rimZ=7.25,rimY=3.05}={}){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
 const scene=new T.Scene();scene.background=new T.Color(0x131a26);scene.fog=new T.Fog(0x131a26,19,36);
 scene.add(new T.HemisphereLight(0xf1f4ff,0x8b6c53,2.35));
 const key=new T.DirectionalLight(0xffe6c5,2.1);key.position.set(-7,11,2);scene.add(key);
 const fill=new T.DirectionalLight(0xa8c7ee,1.25);fill.position.set(8,5,-5);scene.add(fill);
 const material=new T.MeshStandardMaterial({map:wood(),roughness:.49,metalness:.03});
 const cx=0,z0=rimZ-6.7,base=rimZ+1.6,width=14.4,length=16.6;
 flat(scene,width,length,cx,z0,material,0);
 const apron=basic(0x344453),paint=basic(C.paint),line=new T.MeshBasicMaterial({color:C.line,side:T.DoubleSide});
 flat(scene,19,20,cx,z0,apron,-.023);
 flat(scene,4.88,5.8,0,base-2.9,paint);
 const pin=rimZ-4.2;
 for(const x of [-7.2,7.2])flat(scene,.06,length,x,z0,line,.024);
 for(const z of [base,base-length])flat(scene,width,.065,0,z,line,.024);
 for(const x of [-2.44,2.44])flat(scene,.062,5.8,x,base-2.9,line,.026);
 flat(scene,4.88,.062,0,base-5.8,line,.026);
 arc(scene,0,pin,1.83,Math.PI,Math.PI*2,line,.061);
 arc(scene,0,rimZ,6.75,Math.PI+.02,Math.PI*1.993,line,.06);
 arc(scene,0,rimZ,1.24,Math.PI,Math.PI*2,line,.045);
 floorLabel(scene,'RIM RIOT',3.85,base-1.3,4.2,1.05);
 const pad=new T.MeshStandardMaterial({color:0x233346,roughness:.8});
 const support=new T.MeshStandardMaterial({color:0xb8c4d0,roughness:.5,metalness:.33});
 box(scene,.48,2.75,.54,0,1.38,rimZ+1.91,pad);
 box(scene,.13,.18,1.33,0,rimY+.38,rimZ+1.3,support);
 const glass=new T.MeshPhysicalMaterial({color:0xa4c5d7,transparent:true,opacity:.3,roughness:.15,metalness:.08,side:T.DoubleSide});
 const boardZ=rimZ+.42,boardY=rimY+.43;
 box(scene,1.82,1.07,.048,0,boardY,boardZ,glass);
 for(const x of [-.91,.91])box(scene,.043,1.10,.07,x,boardY,boardZ,support);
 for(const y of [boardY-.535,boardY+.535])box(scene,1.86,.043,.07,0,y,boardZ,support);
 for(const x of [-.295,.295])box(scene,.025,.45,.01,x,rimY+.25,boardZ-.029,line);
 for(const y of [rimY+.025,rimY+.475])box(scene,.60,.025,.01,0,y,boardZ-.029,line);
 const ring=new T.Mesh(new T.TorusGeometry(.2286,.014,9,48),new T.MeshStandardMaterial({color:0xff692a,roughness:.42}));ring.rotation.x=-Math.PI/2;ring.position.set(0,rimY,rimZ);scene.add(ring);
 const net=[];
 for(let j=0;j<4;j++){const y=rimY-.02-j*.10,ny=y-.10,r=.22-j*.029,nr=r-.029;
  for(let i=0;i<12;i++){const a=(i+j*.5)*Math.PI/6;
   for(const d of [-Math.PI/12,Math.PI/12])net.push(Math.cos(a)*r,y,rimZ+Math.sin(a)*r,Math.cos(a+d)*nr,ny,rimZ+Math.sin(a+d)*nr);}
 }
 const ng=new T.BufferGeometry();ng.setAttribute('position',new T.Float32BufferAttribute(net,3));scene.add(new T.LineSegments(ng,new T.LineBasicMaterial({color:0xe4e7e7,transparent:true,opacity:.8})));
 const wall=basic(0x1c2537),row=basic(0x2e3d53);
 box(scene,.4,7,22,8.8,3.5,z0,wall);box(scene,19,7,.35,0,3.5,base+.8,wall);
 for(let n=0;n<4;n++)box(scene,1,0.45,19,7.8+n*.65,.225+n*.42,z0,row);
 for(let i=0;i<8;i++)box(scene,.034,.32,1.16,7.15,.45,base-2.3-i*1.65, basic(i%2?0xb2794e:0x465871));
 const camera=new T.PerspectiveCamera(40,1,.12,58);
 function resize(){
  const width=canvas.clientWidth||innerWidth,height=canvas.clientHeight||innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1, width<900?1.45:1.65));renderer.setSize(width,height,false);
  camera.aspect=width/Math.max(1,height);camera.fov=camera.aspect<.76?61:camera.aspect<1.05?52:40;camera.updateProjectionMatrix();
 }
 const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
 return {scene,renderer,camera,draw(z=0,inspection=null){
  const c=Math.max(rimZ-7.0,Math.min(rimZ-2.0,.58*z+.42*rimZ));
  const portrait=camera.aspect<.9;
  if(inspection){camera.position.set(inspection.x-3.45,2.50,inspection.z+2.2);camera.lookAt(inspection.x,1.04,inspection.z);}
  else{camera.position.set(portrait?-12.4:-11.25,portrait?6.9:6.1,c-1.6);camera.lookAt(.2,.77,c);}
  renderer.render(scene,camera);
 }};
}
export function createBall(){
 const g=new T.Group(),r=.12;
 const skin=new T.MeshStandardMaterial({color:0xc36a33,roughness:.8,metalness:0});
 g.add(new T.Mesh(new T.SphereGeometry(r,24,16),skin));
 const dark=new T.MeshBasicMaterial({color:0x3c241c});
 for(let n=0;n<3;n++){const t=new T.Mesh(new T.TorusGeometry(r+.0008,.003,6,36),dark);if(n===1)t.rotation.x=Math.PI/2;if(n===2)t.rotation.y=Math.PI/2;g.add(t);}return g;
}
