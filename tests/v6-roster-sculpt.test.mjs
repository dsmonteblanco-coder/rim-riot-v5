import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';

test('the optional v6 sculpt shares one geometry and retains each player’s own skeleton',async()=>{
 const {a,createAthlete}=await pilotRig('?qa&body=athlete');
 const scene=new T.Scene();
 const actors=[a,...Array.from({length:9},(_,i)=>createAthlete(scene,i>=4,i+10))];
 const referee=createAthlete(scene,false,'',2);
 await new Promise(resolve=>setImmediate(resolve));
 const parts=['RR_Body','RR_Jersey','RR_Shorts'];
 for(const name of parts){
  const exemplar=a.hooper.model.getObjectByName(name);
  const refs=actors.map(x=>x.hooper.model.getObjectByName(name));
  assert.ok(refs.every(o=>o.userData.pilotShell==='rebuild'&&o.geometry===exemplar.geometry));
  assert.equal(new Set(refs.map(o=>o.skeleton.bones[0])).size,10);
  assert.equal(referee.hooper.model.getObjectByName(name).userData.pilotShell,undefined);
  assert.ok(exemplar.geometry.getAttribute('position').array.every(Number.isFinite));
 }
});
