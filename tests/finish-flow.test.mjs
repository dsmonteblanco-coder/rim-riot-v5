import test from 'node:test';
import assert from 'node:assert/strict';
import {startReplay,stepReplay} from '../dist/finish-replay.mjs';
import {planFinish,finishSample,finishFeet} from '../dist/finish-flow.mjs';
import {RIM,STEP,newGame,shootingDown,shootingUp,tick,ballAt} from '../dist/rules.mjs';
import {makeFeet} from '../dist/footwork.mjs';
const targets={jumper:.66,dunk:.5,layup:.51};
const plan=kind=>planFinish({x:.12,z:kind==='dunk'?-4.3:-3.5,vx:.2,vz:kind==='jumper'?0:-3.15,face:3.04,hand:1},{kind,target:targets[kind]},RIM);
const close=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
test('entry velocity, toe-off, ball release and ground impact are continuous',()=>{
 for(const kind of Object.keys(targets)){
  const s=plan(kind),e=1e-6,first=finishSample(s,0);
  close(first.vx,s.vx);close(first.vz,s.vz);close(first.height,0);
  for(const t of [s.settle,s.liftAt,s.releaseAt,s.landAt,s.endAt]){
   const l=finishSample(s,t-e),c=finishSample(s,t),r=finishSample(s,t+e);
   for(const [pos,vel] of [['x','vx'],['z','vz'],['height','vy']]){
    close((r[pos]-l[pos])/(2*e),c[vel],.0002);
    close(l[vel],r[vel],.00065);
   }
  }
  const release=finishSample(s,s.releaseAt),touch=finishSample(s,s.landAt);
  assert.ok(release.height>.28&&release.vy>0);
  if(kind!=='jumper')assert.ok(Math.hypot(release.x-touch.x,release.z-touch.z)>.08);
  close(release.vx,touch.vx);close(release.vz,touch.vz);
 }
});
test('takeoff and landing contacts do not teleport, including one-foot layup',()=>{
 for(const kind of Object.keys(targets)){
  const s=plan(kind),f=makeFeet(s.x,s.z,s.face),flow={plan:s};
  for(let i=0;i<150;i++){
   const t=flow.age=i*STEP,q=flow.sample=finishSample(s,t),prev=f.feet.map(x=>({...x}));
   finishFeet(f,flow,{x:s.x+q.x,z:s.z+q.z,face:q.face});
   for(let j=0;j<2;j++){
    const a=f.feet[j],b=prev[j];
    if(Math.min(Math.abs(t-s.liftAt),Math.abs(t-s.landAt))<.02){
     assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.022,kind);
    }
    if(t>s.landAt+.01){close(a.x,b.x);close(a.z,b.z);close(a.y,0);}
   }
   if(kind==='layup'&&Math.abs(t-s.liftAt)<STEP){
    assert.ok(f.feet[1].y>.09);close(f.feet[0].y,0);
   }
  }
 }
});
test('model replay plays the actual possession incl. rim crossing at 30/60 Hz and half-speed',()=>{
 for(const hz of [30,60,120])for(const kind of ['shot','layup','dunk']){
  const rep=startReplay(kind);let gathered=null,launch=null;
  for(let i=0;i<3*hz;i++){
   const g=stepReplay(rep,1/hz);
   if(g.charge)gathered=g.charge.look.kind;
   if(g.flight&&!launch)launch=g.flight.start;
   assert.ok(Object.values(ballAt(g)).every(Number.isFinite));
  }
  assert.equal(gathered,kind==='shot'?'jumper':kind);assert.ok(launch?.y>2.29);
  assert.deepEqual(rep.state.score,[2,0]);assert.ok(rep.state.events.includes('make'));
 }
});
test('a quick tap no longer releases a stationary shot from the floor or adds a second jump',()=>{
 const g=newGame('drop',false,()=>.8);shootingDown(g);shootingUp(g);
 assert.equal(g.mode,'live');let count=0,air=false;
 for(let i=0;i<170;i++){
  tick(g,STEP);const p=g.players[0];
  if(!air&&p.jump>.002){air=true;count++;}
  if(p.jump===0)air=false;
  if(g.flight){assert.equal(g.flight.green,false);assert.ok(g.flight.start.y>1.92);}
 }
 assert.equal(count,1);assert.ok(g.events.includes('shot'));
});
