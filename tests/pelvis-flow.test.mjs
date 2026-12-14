import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createAthlete,poseAthlete} from '../dist/athlete.mjs';
import {newGame,ROSTER,ballAt} from '../dist/rules.mjs';
import {startMovementPreview,stepMovementPreview} from '../dist/movement-preview.mjs';
import {createConnectedShorts} from '../dist/connected-shorts.mjs';
const V=(...a)=>new T.Vector3(...a);
const gradient={addColorStop(){}};
const ctx={createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillRect(){},fillText(){}};
function roster(){
 const before=globalThis.document;
 try{
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  const scene=new T.Scene();
  return ROSTER.map((name,i)=>createAthlete(scene,i>=5,name.split('#')[1]));
 } finally{globalThis.document=before;}
}
test('every player moves one pelvis for the waist, shorts and thigh roots during sprints and cuts',()=>{
 const players=roster();
 for(const [i,a] of players.entries()){
  const track=startMovementPreview(),g=newGame();
  const rep=stepMovementPreview;
  let maxDelta=0,prev=null,runDepth=0,priorDepth=0;
  const garment=a.connected.pose;
  a.connected.pose=(hip,q,thighs,legacy)=>{
   for(const [k,[root]] of thighs.entries()){
    const expected=V((k?1:-1)*.133*(a.fit?.hipWidth??1),0,-.006).applyQuaternion(q).add(hip);
    expected.y-=.036;
    if(!legacy)assert.ok(root.distanceTo(expected)<1e-8,'detached hip socket for '+i);
   }
   garment(hip,q,thighs,legacy);
  };
  for(let n=0;n<186;n++){
   const {player}=rep(track,1/60,i%2?'run':'dribble');
   const p=g.players[i]={...player};
   g.team=i<5?0:1;g.handler=i;g.time=track.age;
   poseAthlete(a,p,g,i,1/60,ballAt);
   const verts=a.connected.mesh.geometry.attributes.position;
   assert.ok(verts.array.every(Number.isFinite));
   if(prev&&n>6)maxDelta=Math.max(maxDelta,a.pelvisMesh.position.distanceTo(prev));
   prev=a.pelvisMesh.position.clone();
   if(track.age>.9&&track.age<1.22)runDepth+=a.chest.position.z-a.pelvisMesh.position.z;
  }
  assert.ok(maxDelta<.075,JSON.stringify({i,maxDelta}));
  a.drawX=null;prev=null;
  const older=startMovementPreview();
  for(let n=0;n<75;n++){
   const {player}=rep(older,1/60,i%2?'run':'dribble');
   const p=g.players[i]={...player,previousPelvis:true};
   g.time=older.age;poseAthlete(a,p,g,i,1/60,ballAt);
   if(older.age>.9&&older.age<1.22)priorDepth+=a.chest.position.z-a.pelvisMesh.position.z;
  }
  assert.ok(runDepth<priorDepth*.71,JSON.stringify({i,runDepth,priorDepth}));
 }
});
test('the connected seat is less exaggerated without splitting shorts during wide steps',()=>{
 const s=createConnectedShorts(new T.Group()),q=new T.Quaternion(),origin=V(0,1,0);
 const legs=[[V(-.133,.964,0),V(-.22,.65,.14)],[V(.133,.964,0),V(.24,.65,-.13)]];
 const pos=s.mesh.geometry.attributes.position;
 const rear=()=>Math.min(...Array.from({length:pos.count},(_,i)=>pos.getY(i)>.9?pos.getZ(i):0));
 s.pose(origin,q,legs,true);const before=rear();
 s.pose(origin,q,legs,false);const after=rear();
 assert.ok(after-before>.012);
});
