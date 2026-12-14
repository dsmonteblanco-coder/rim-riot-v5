import assert from 'node:assert/strict';
import {test} from 'node:test';
import {broadcastFocus,restartSpot} from '../dist/transition-play.mjs';
test('camera stays at the scoring end during a made-basket restart even if Mercer never got back',()=>{
 const g={user:0,handler:2,players:[{z:-5},{z:20},{z:18}],match:{inbound:{spot:{z:20.71},release:null}}};
 let z=18.8;
 for(let i=0;i<60;i++){
  const next=broadcastFocus(z,g,{z:19.8},1/60);
  assert.ok(next>=z&&next-z<=8.1/60+1e-9);
  z=next;
 }
 assert.ok(z>20&&z<21);
});
test('live camera follows the ball carrying player instead of the wrong-end user',()=>{
 const g={user:0,handler:1,players:[{z:-5},{z:10}],match:{}};
 assert.equal(broadcastFocus(null,g,{z:10.1},1/60),10.07);
 const next=broadcastFocus(-4,g,{z:10.1},1/60);
 assert.ok(next>-4&&next< -3.8);
});
test('made baskets restart beyond both endlines; clock violations use the sideline',()=>{
 assert.deepEqual(restartSpot({x:0,z:-5.25},false,'Made basket'),{x:1.62,z:-6.73});
 assert.ok(restartSpot({x:0,z:19.2},true,'Made basket').z>20.48);
 assert.deepEqual(restartSpot({x:3,z:9.1},true,'Shot clock'),{x:7.74,z:9.1});
});
