// Monotone piecewise-cubic profile interpolation. Preserves authored landmarks,
// with no extra bulge beyond adjacent control rings and no visible flat bands.
export function contour(rings,divisions=3){
 const n=rings.length;
 if(n<3||divisions<2)return rings.map(r=>r.slice());
 const cols=Math.max(...rings.map(r=>r.length));
 const slope=(i,k)=>{
  // Use the secant at open ends; inside, flatten genuine extrema.
  const at=j=>rings[j][k]??0;
  if(i===0)return at(1)-at(0);
  if(i===n-1)return at(n-1)-at(n-2);
  const left=at(i)-at(i-1),right=at(i+1)-at(i);
  return left*right<=0?0:2*left*right/(left+right);
 };
 const result=[];
 for(let i=0;i<n-1;i++)for(let j=0;j<divisions;j++){
  const t=j/divisions,t2=t*t,t3=t2*t,r=[];
  for(let k=0;k<cols;k++){
   const a=rings[i][k]??0,b=rings[i+1][k]??0;
   r.push((2*t3-3*t2+1)*a+(-2*t3+3*t2)*b+(t3-2*t2+t)*slope(i,k)+(t3-t2)*slope(i+1,k));
  }
  result.push(r);
 }
 result.push(Array.from({length:cols},(_,i)=>rings[n-1][i]??0));return result;
}
