import {test} from 'node:test';
import assert from 'node:assert/strict';
import {steerAlongContact} from '../dist/player-contact.mjs';
const p=(x,z,vx,vz,jersey,face=0)=>({x,z,vx,vz,jersey,face,jump:0});
test('a deliberate baseline retreat sheds closing momentum but preserves the lateral stride',()=>{
 const attacker=p(2,-4,1.3,-3.4,0),defender=p(2,-4.47,0,0,5);
 const target=steerAlongContact(attacker,[defender],.7,3.4,true);
 assert.deepEqual(target,[.7,3.4]);
 assert.equal(attacker.vx,1.3);
 assert.ok(Math.abs(attacker.vz+.85)<1e-10);
});
test('near the sideline a pure chest drive does not get an automatic retreat or cut',()=>{
 const attacker=p(6.82,0,0,-3.4,0),defender=p(6.82,-.47,0,0,5);
 assert.deepEqual(steerAlongContact(attacker,[defender],0,-3.4,true),[0,-3.4]);
 assert.equal(attacker.vz,-3.4);
 assert.equal(attacker.cutStep,null);
});
