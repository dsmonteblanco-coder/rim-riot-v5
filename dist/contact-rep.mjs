import {startMatch} from './rules.mjs';
// The same live match and collision/defender logic as Play Now, starting
// one step before contact. No animation or position is scripted afterwards.
export function beginContactRep(g,mirror=1){
 startMatch(g);
 const p=g.players[0],d=g.players[5];
 Object.assign(p,{x:0,z:7,vx:0,vz:-4.3,face:Math.PI});
 Object.assign(d,{x:mirror*.04,z:6.45,vx:0,vz:0,face:0,braced:true});
 return g;
}
