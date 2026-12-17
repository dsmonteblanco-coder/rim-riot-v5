import * as T from '../dist/vendor/three.module.min.js';
import {pilotRig} from '../tests/fixtures/pilot-rig.mjs';
import {beginGuardRep,guardRepInput} from '../dist/guard-rep.mjs';
import {newGame,tick,STEP,ballAt,gatherEntry} from '../dist/rules.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
const {a,poseAthlete}=await pilotRig('?qa&motion=linked');
const result=[];
for(const style of ['linked','tutorial'])for(const hz of [30,60,120])for(const side of [-1,1]){
 location.search='?qa&motion='+style;
 resetAthletePlayback(a);
 const g=beginGuardRep(newGame('drop',false,()=>.45),side,true),dt=1/hz;
 const names=['LeftHand','RightHand','LeftHandMiddle1','RightHandMiddle1','LeftArm','RightArm','LeftForeArm','RightForeArm'];
 const bones=names.map(n=>a.hooper.bones.find(b=>b.name==='mixamorig'+n));
 const frames=[];
 for(let i=0;i<500&&g.mode!=='over';i++){
  let prior=null;
  for(let j=0;j<120/hz;j++){prior=captureFrame(g,ballAt(g),prior);tick(g,STEP,guardRepInput(g));}
  const sample=presentFrame(g,ballAt(g),prior,.85);
  poseAthlete(a,sample.g.players[0],sample.g,0,dt,()=>sample.ball);
  const {x,y,z}=sample.ball;
  frames.push({time:g.time,arm:g.players[0].hand===1?'Left':'Right',
   points:Object.fromEntries(bones.map((b,i)=>[names[i],b.getWorldPosition(new T.Vector3()).toArray()])),
   entry:sample.g.charge?gatherEntry(sample.g.charge):undefined,
   ball:[x,y,z],jump:sample.g.players[0].jump,released:sample.g.players[0].action?.released});
 }
 result.push({style,hz,side,frames,score:g.score[0]});
}
console.log(JSON.stringify(result));
