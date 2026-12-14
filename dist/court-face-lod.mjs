// Lower detail only for small heads in the broadcast view. Include UV
// in the spatial key so texture seams aren't averaged across the scalp.
export function clusterFace(src,cell=.011,uvCell=.056){
 const verts=new Map(),remap=[],sums=[];
 for(let i=0;i<src.p.length/3;i++){
  const p=i*3,u=i*2;
  const key=[Math.floor(src.p[p]/cell),Math.floor(src.p[p+1]/cell),Math.floor(src.p[p+2]/cell),
   Math.floor(src.uv[u]/uvCell),Math.floor(src.uv[u+1]/uvCell)].join('/');
  let k=verts.get(key);
  if(k===undefined){k=sums.length;verts.set(key,k);sums.push([0,0,0,0,0,0,0,0,0]);}
  const a=sums[k];a[0]+=src.p[p];a[1]+=src.p[p+1];a[2]+=src.p[p+2];
  a[3]+=src.n[p];a[4]+=src.n[p+1];a[5]+=src.n[p+2];a[6]+=src.uv[u];a[7]+=src.uv[u+1];a[8]++;
  remap[i]=k;
 }
 const p=[],n=[],uv=[],i=[];
 for(const [x,y,z,nx,ny,nz,u,v,div] of sums){
  p.push(x/div,y/div,z/div);uv.push(u/div,v/div);
  const l=Math.hypot(nx,ny,nz)||1;n.push(nx/l,ny/l,nz/l);
 }
 const faces=new Set();
 for(let j=0;j<src.i.length;j+=3){
  const a=remap[src.i[j]],b=remap[src.i[j+1]],c=remap[src.i[j+2]];
  if(a===b||a===c||b===c)continue;
  const key=[a,b,c].sort((x,y)=>x-y).join('/');
  if(!faces.has(key)){i.push(a,b,c);faces.add(key);}
 }
 return {p,n,uv,i};
}
