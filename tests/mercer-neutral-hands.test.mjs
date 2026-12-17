import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {newGame} from '../dist/rules.mjs';
test('Mercer neutral wrists and fingers sit outside the skinned shorts panels',async()=>{
const {a,poseAthlete}=await pilotRig('?qa&view=fit&rebuild=1');
const g=newGame(),p=g.players[0];g.handler=-1;g.team=0;g.flight=null;g.mode='live';Object.assign(p,{x:0,z:0,jump:0,vx:0,vz:0,face:Math.PI,guard:0});
resetAthletePlayback(a);
for(let n=0;n<100;n++)poseAthlete(a,p,g,0,1/60,()=>({x:1,y:1,z:1}));
const H=a.hooper,h=n=>H.bones.find(b=>b.name==='mixamorig'+n).getWorldPosition(new T.Vector3()),m=H.model.getObjectByName('RR_Shorts');
const N=m.geometry.getAttribute('position').count;const points=Array.from({length:N},(_,i)=>m.localToWorld(m.getVertexPosition(i,new T.Vector3())));
for(const s of ['Left','Right']){
 for(const k of ['Hand','HandMiddle3','HandIndex4']){const hand=h(s+k);
 const near=points.filter(p=>Math.abs(p.y-hand.y)<.025&&Math.abs(p.z-hand.z)<.04);const sign=s==='Left'?-1:1;
 assert.ok(near.length>1);
 assert.ok(sign*hand.x-Math.max(...near.map(v=>sign*v.x))>.015,s+' '+k+' sits inside the shorts panel');
 }
}

});
