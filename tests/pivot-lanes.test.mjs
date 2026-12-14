import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
import {ballAt,newGame} from '../dist/rules.mjs';
import {startMovementPreview,stepMovementPreview} from '../dist/movement-preview.mjs';
const group=()=>new T.Group();
function makeRig(){
 const limbs=[];
 return {hero:true,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:1,height:1.087},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(i,l){limbs[i]=l;}},limbs};
}
test('brake and push off in both directions without crossing boots or dragging support',()=>{
 for(const hz of [30,60,120])for(const mode of ['run','dribble'])for(const side of [1,-1]){
  const rep=startMovementPreview(),a=makeRig(),g=newGame();
  g.team=0;g.handler=mode==='dribble'?0:-1;
  for(let k=0;k<2.3*hz;k++){
   const {player,stage}=stepMovementPreview(rep,1/hz,mode);
   const p={...player,x:side*player.x,vx:side*player.vx,face:side*player.face};
   g.time=rep.age;g.players=[p];const prev=a.feet?.feet.map(f=>({...f}));
   poseAthlete(a,p,g,0,1/hz,ballAt);
   if(stage!=='PUSH OUT OF THE CUT')continue;
   const [l,r]=a.limbs;
   assert.ok(r.heel.x-l.heel.x>.12, JSON.stringify({hz,mode,side,time:g.time,gap:r.heel.x-l.heel.x}));
   assert.ok(r.knee.x-l.knee.x>.20);
   for(const [i,f] of a.feet.feet.entries()){
    if(f.mode==='plant'&&prev[i].mode==='plant'){
     assert.equal(f.x,prev[i].x);assert.equal(f.z,prev[i].z);
    }
   }
  }
 }
});
