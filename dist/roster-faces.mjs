import {clusterFace} from './court-face-lod.mjs';
import * as T from './vendor/three.module.min.js';
const palette={
 dark:{base:'#623c2b',arm:'#623c2b'},
 mid:{base:'#8c5d42',arm:'#8c5d42'},
 tan:{base:'#c48c66',arm:'#c48c66'}
};
export const PROFILES={
 '03':{height:1.072,width:.983,face:1.0,skin:'tan',hair:1.1,beard:true,newFace:true},
 '07':{height:1.044,width:.96,face:1.00,skin:'dark',hair:1,beard:false},
 '34':{height:1.126,width:1.13,face:1.05,skin:'dark',hair:.83,beard:true},
 '22':{height:1.065,width:.93,face:.94,skin:'mid',hair:1.10,beard:false},
 '09':{height:1.088,width:1.025,face:1.04,skin:'tan',hair:.77,beard:true},
 '12':{height:1.051,width:1.015,face:1.00,skin:'mid',hair:.88,beard:false},
 '24':{height:1.072,width:1.04,face:1.03,skin:'tan',hair:1.1,beard:true},
 '55':{height:1.139,width:1.15,face:1.10,skin:'dark',hair:.78,beard:false},
 '16':{height:1.062,width:.96,face:.99,skin:'mid',hair:1.20,beard:true},
 '11':{height:1.097,width:1.08,face:1.02,skin:'dark',hair:.95,beard:true},
 '04':{height:1.027,width:.96,face:.93,skin:'tan',hair:.84,beard:false},
};
export const skinTone=(skin)=>palette[skin]?.arm??palette.mid.arm;
function geom(p){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p.p,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(p.n,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(p.uv,2));
 g.setIndex(p.i);
 if(p.n.every(x=>!x))g.computeVertexNormals();
 return g;
}
const spec={roughness:.78,metalness:0};
const url=(p)=>new URL(p,import.meta.url).href;
export async function loadRosterFaces(){
 const r=await fetch(url('./assets/roster-head.json'));
 if(!r.ok)throw Error('Roster face geometry unavailable');
 const parts=await r.json();
 const loader=new T.TextureLoader();
 async function tex(p,srgb=true){
  const t=await loader.loadAsync(url(p));t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.flipY=false;t.anisotropy=2;return t;
 }
 const [dark,mid,tan,eyes,brows,mn,mr]=await Promise.all([tex('./assets/skin-dark.webp'),tex('./assets/skin-mid.webp'),tex('./assets/skin-tan.webp'),tex(parts.eyes.texture),tex(parts.brows.texture),tex('./assets/mercer-face-normal.webp',false),tex('./assets/mercer-face-roughness.webp',false)]);
 // Geometries and textures are shared by the entire roster; only face proportions vary.
 const geo=Object.fromEntries(Object.entries(parts).map(([k,p])=>[k,geom(p)]));
 const courtHead=geom(clusterFace(parts.head,.014));
 const newParts=Object.fromEntries(Object.entries(parts).map(([name,p])=>[name,geom(morphFace(p,name))]));
 const curls=hairGeometry();
 const material={
  dark:new T.MeshStandardMaterial({...spec,map:dark}),
  mid:new T.MeshStandardMaterial({...spec,map:mid}),
  tan:new T.MeshStandardMaterial({...spec,map:tan}),
  mercer:new T.MeshStandardMaterial({...spec,map:tan,color:'#dfc2b1',normalMap:mn,normalScale:new T.Vector2(.42,.42),roughnessMap:mr,roughness:.84}),
  eyes:new T.MeshStandardMaterial({...spec,map:eyes,color:'#b3a79d',roughness:.50}),
  brows:new T.MeshStandardMaterial({...spec,map:brows,alphaTest:.35,side:T.DoubleSide}),
  buzz:new T.MeshStandardMaterial({...spec,color:'#201916',roughness:.95}),
  curls:new T.MeshStandardMaterial({...spec,color:'#39312b',roughness:.98}),
  beard:new T.MeshStandardMaterial({...spec,color:'#271b17',roughness:.97}),
 };
 return (a)=>{
  const p=a.profile, face=new T.Group();
  face.scale.set(1.04*p.face,1.02/p.face,1.04);
  for(const name of ['head','eyes','brows','buzz','beard']){
   if(name==='beard'&&(!p.beard||p.newFace))continue;
   const k=p.newFace&&name==='buzz'?'curls':name;
   const m=new T.Mesh(k==='curls'?curls:(p.newFace?newParts[name]:geo[name]),material[k==='head'?(p.newFace?'mercer':p.skin):k]);m.castShadow=false;
   if(name==='buzz'&&!p.newFace)m.scale.set(1+p.hair*.006,1+p.hair*.023,1.02);
   face.add(m);
   if(name==='head'&&!p.newFace)a.courtHead={mesh:m,base:geo.head,small:courtHead};
  }
  if(p.newFace)face.scale.set(1.048,1.033,1.015);
  a.head.clear();a.head.add(face);a.head.position.set(0,p.newFace?.697:.708,.028);
 };
}

function morphFace(p,name){
 const pts=[], n=p.n.map(()=>0);
 for(let i=0;i<p.p.length;i+=3){
  const x=p.p[i],y=p.p[i+1],z=p.p[i+2];
  const squash=Math.exp(-(((y+.050)/.052)**2)),temple=Math.exp(-(((y-.041)/.061)**2));
  const forward=Math.max(0,z),nose=Math.exp(-(((y+.006)/.034)**2))*Math.exp(-((x/.024)**2));
  const cheek=Math.exp(-(((Math.abs(x)-.048)/.021)**2+((y+.019)/.035)**2))*Math.max(0,Math.min(1,(z-.026)*18));
  const jaw=x*x*Math.exp(-(((y+.066)/.047)**2));
  pts.push(x*(1+.102*squash+.046*temple)+Math.sign(x)*cheek*.004,
   y*1.034-.009*Math.exp(-(((y+.066)/.058)**2))+jaw*.48,
   z*(.986+temple*.029)+nose*forward*.17+cheek*.006+(name==='beard'?.003:0));
 }
 return {...p,p:pts,n};
}
function hairGeometry(){
 const g=new T.BufferGeometry(),p=[],idx=[],n=38,m=22;
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n*Math.PI*2,v=j/m;
  const front=Math.cos(u),line=1.52+Math.pow(Math.max(0,-front),.7)*.83-Math.pow(Math.max(0,front),4)*.35;
  const a=Math.max(.006,v*line),r=Math.sin(a)*(1+.022*Math.sin(u*17+a*34)*Math.sin(a*38+u*25));
  p.push(Math.sin(u)*.096*r+.006*Math.cos(a),.077+Math.cos(a)*.080+.004*r*Math.sin(u*28),-.019+Math.cos(u)*.108*r);
  if(j<m&&i<n){const a0=j*(n+1)+i,b=a0+n+1;idx.push(a0,b,a0+1,a0+1,b,b+1);}
 }
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
 return g;
}
