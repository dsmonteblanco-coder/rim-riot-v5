import {RIM,startMatch} from './rules.mjs';

// Reproducible entry point for the actual 5-on-5 finish control. The user
// supplies the input and all ten players keep their regular game logic.
export function beginFinishPractice(g,side=1){
 startMatch(g);
 const p=g.players[0],x=side*.38,z=.65;
 Object.assign(p,{x,z:RIM.z+z,face:Math.atan2(-x,-z),hand:side});
 for(let i=5;i<10;i++)Object.assign(g.players[i],{x:i%2?-5.6:5.6,z:.5+(i-5)*1.3,face:Math.PI,vx:0,vz:0});
 return g;
}
