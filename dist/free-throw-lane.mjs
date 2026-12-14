const distSq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const laneSide=2.79;
export function foulLine(f){return {x:0,z:f.rim.z-f.dir*4.72};}
export function assignFreeThrowLane(players,f){
 const offense=Array.from({length:5},(_,i)=>f.team*5+i).filter(i=>i!==f.shooter);
 const defense=Array.from({length:5},(_,i)=>(1-f.team)*5+i);
 const sign=players[f.shooter].x<0?-1:1;
 const spot=(x,depth,lane)=>({x,z:f.rim.z-f.dir*depth,lane,depth});
 const attackers=[spot(-laneSide,2.27,true),spot(laneSide,2.27,true),spot(-5.64,5.95,false),spot(4.58,7.08,false)];
 const defenders=[spot(-laneSide,.99,true),spot(laneSide,.99,true),spot(sign*laneSide,3.52,true),
  spot(5.64,5.95,false),spot(-4.58,7.08,false)];
 // Only choose slots at the start of a trip. Use the closest overall
 // assignment to avoid crossing the lane or exchanging sides mid-series.
 function minimum(ids,slots){
  let best=null,score=Infinity;
  function go(left,i,chosen,cost){
   if(cost>=score)return;
   if(i===slots.length){best=chosen;score=cost;return;}
   for(const id of left)go(left.filter(j=>j!==id),i+1,[...chosen,id],cost+distSq(players[id],slots[i]));
  }
  go(ids,0,[],0);return best.map((id,i)=>[id,slots[i]]);
 }
 return Object.fromEntries([...minimum(offense,attackers),...minimum(defense,defenders)]);
}
