// Rim Riot v4: three field goals by the same player. A miss or an
// opponent field goal breaks the streak; free throws aren't field goals.
export function noteFieldGoal(g,i){
 if(!g.match)return false;
 const team=i>=5?1:0;
 for(let j=team?0:5;j<(team?5:10);j++){
  g.players[j].heat=0;g.players[j].onFire=false;
 }
 const p=g.players[i];p.heat=(p.heat??0)+1;
 if(p.heat!==3||p.onFire)return false;
 p.onFire=true;
 const count=(g.match.fire?.count??0)+1;
 g.match.fire={count,i,at:g.time};g.events.push('on fire '+i);
 return true;
}
export function noteFieldMiss(g,i){
 if(!g.match)return;
 const p=g.players[i];p.heat=0;p.onFire=false;
}

// Preserve a hot shot through release and rim contact. A pass retains the
// sender's flame until caught; free throws and dead balls never burn.
export function burningOwner(g,showcase=false){
 if(showcase||!g.match||g.match.inbound||g.match.freeThrows||g.match.tip||g.loose||
  g.mode==='over'||g.mode==='period break')return null;
 const id=g.flight?.i??g.pass?.from??g.handler;
 return g.players[id]?.onFire?id:null;
}
