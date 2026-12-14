import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
import {newGame,ballAt} from '../dist/rules.mjs';
import {startMovementPreview,stepMovementPreview} from '../dist/movement-preview.mjs';
import {sampleDefenseCapture} from '../dist/defense-capture.mjs';
import {makeSpineChain} from '../dist/spine-chain.mjs';

test('both measured stops load the pelvis and produce distinct torso/arm motion',()=>{
 for(const dir of [-1,1]){
  const start=sampleDefenseCapture(dir,0),load=sampleDefenseCapture(dir,.42),end=sampleDefenseCapture(dir,1);
  assert.ok(load[0]<start[0]-.065);
  assert.ok(Math.abs(end[2]-start[2])>.08);
  assert.ok(end[0]>load[0]+.028);
  assert.ok(load.every(Number.isFinite));
 }
 assert.notDeepEqual(sampleDefenseCapture(1,.50),sampleDefenseCapture(-1,.50));
});
const group=()=>new T.Group(), v=(...a)=>new T.Vector3(...a);
function rig(){
 return {hero:true,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:.986,height:1.087},shadow:{position:v(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(){}}};
}
test('Mercer loads both ways at 30/60/120 Hz while baseline shoe contacts stay identical',()=>{
 for(const hz of [30,60,120]){
  const rep=startMovementPreview(),a=rig(),prior=rig(),g=newGame();
  const loaded=new Set();
  let dip=0,roll=0;
  for(let i=0;i<4*hz;i++){
   const {player}=stepMovementPreview(rep,1/hz,'defense');
   const p={...player};
   Object.assign(g,{time:rep.age,team:1,handler:-1,players:[p]});
   poseAthlete(a,p,g,0,1/hz,ballAt);
   poseAthlete(prior,{...p,previousDefenseCapture:true},g,0,1/hz,ballAt);
   assert.deepEqual(a.feet.feet,prior.feet.feet);
   if(a.guardCapture?.pose){loaded.add(a.guardCapture.dir);}
   dip=Math.max(dip,prior.hip-a.hip);
   roll=Math.max(roll,Math.abs(prior.chest.rotation.z-a.chest.rotation.z));
  }
  assert.equal(loaded.size,2);
  assert.ok(dip>.035&&dip<.10,String(dip));
  assert.ok(roll>.025&&roll<.13,String(roll));
 }
});
test('jersey spine flexes through the middle without detaching the waist or shoulders',()=>{
 const upper=group(),lower=group(),chain=makeSpineChain();
 lower.position.set(0,.98,0);upper.position.set(.018,.94,.035);
 upper.rotation.set(.29,.22,-.14);lower.rotation.set(.04,-.09,.02);
 const pivot={pitch:.08,yaw:.13,x:.023,z:.02};
 chain.set(upper,lower,.973,pivot);
 for(const [y,frame,width] of [[-.055,lower,.973],[.44,upper,1]]){
  const expected=v(.174*width,y,.07).applyQuaternion(frame.quaternion).add(frame.position);
  assert.ok(chain.point(v(),.174,y,.07).distanceTo(expected)<1e-12);
 }
 const k=v(.174,.185,.07),flat=k.clone().applyQuaternion(lower.quaternion).add(lower.position)
  .lerp(k.clone().applyQuaternion(upper.quaternion).add(upper.position),.43);
 assert.ok(chain.point(v(),k.x,k.y,k.z).distanceTo(flat)>.018);
 for(const y of [-.025,.185,.365])assert.ok(chain.point(v(),k.x,y-1e-4,k.z).distanceTo(chain.point(v(),k.x,y+1e-4,k.z))<.001);
});
