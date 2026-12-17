import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../dist/vendor/three.module.min.js';
import {pilotRig} from './fixtures/pilot-rig.mjs';
import {startReplay,stepReplay} from '../dist/finish-replay.mjs';
import {ballAt,gatherEntry} from '../dist/rules.mjs';
import {resetAthletePlayback} from '../dist/pose-playback.mjs';

test('hand-to-ball contact survives layups and dunks; layup flight stays unchanged',async()=>{
 const {a,poseAthlete}=await pilotRig('?qa&body=athlete');
 for(const kind of ['layup','dunk'])for(const hand of [-1,1])for(const hz of [30,60,120]){
  const baseline=startReplay(kind), rep=startReplay(kind);
  const g=rep.state,p=g.players[0];
  p.hand=baseline.state.players[0].hand=hand;g.motionV6=true;
  resetAthletePlayback(a);
  let held=0,landed=false,baselineStart=null,start=null,clip=null,follow=false;
  for(let i=0;i<3*hz;i++){
   stepReplay(baseline,1/hz);stepReplay(rep,1/hz);
   baselineStart??=baseline.state.flight?.start;start??=g.flight?.start;
   poseAthlete(a,p,g,0,1/hz,ballAt);
   if(g.charge?.linkedFinish&&g.charge.t>.18&&gatherEntry(g.charge)>.98){
    const {x,y,z}=ballAt(g),q=new Vector3(x,y,z);
    const lead=a.hooper.st.armRig.sides.find(o=>o.sg===hand);
    const d=lead.mid.getWorldPosition(new Vector3()).distanceTo(q);
    assert.ok(Math.abs(d-.123)<.075,kind+' '+hand+' grip: '+d);
    assert.equal(a.ballOverride,null);
    clip=a.hooper.current.getClip().name;
    held++;
   }
   if(clip&&p.action?.released&&p.jump>.15&&p.finishFlow){
    follow=true;
    assert.equal(a.hooper.current.getClip().name,clip);
   }
   if(clip&&p.finishFlow?.sample.landed)landed=true;
  }
  assert.ok(held>5&&follow&&landed);
  if(kind==='layup')assert.deepEqual(start,baselineStart);
  else assert.ok(g.events.includes('dunk release'),'dunk must descend into the rim, not launch a jumper');
  assert.deepEqual(g.score,[2,0]);
 }
});
