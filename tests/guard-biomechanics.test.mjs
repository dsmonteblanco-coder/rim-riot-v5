import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {poseAthlete} from '../dist/athlete.mjs';
import {guardStride} from '../dist/guard-stride.mjs';
import {makeFeet} from '../dist/footwork.mjs';
import {ballAt,newGame,shootingDown,shootingUp,STEP,tick} from '../dist/rules.mjs';
import {shotShape,airAnkle} from '../dist/basketball-motion.mjs';

test('at phone frame rates the stride reaches forward, skims the court and holds the support shoe',()=>{
 for(const hz of [30,60,120]){
  const g=makeFeet(0,0,0);
  const dt=1/hz;
  let peak=0,forward=0,trailing=0;
  for(let i=1;i<=2*hz;i++){
   const z=4.6*i*dt,prev=g.feet.map(f=>({...f}));
   guardStride(g,{x:0,z,vx:0,vz:4.6,jump:0,face:0,guardStride:true},dt);
   assert.ok(g.feet.some(f=>f.mode==='plant'));
   for(const [k,f] of g.feet.entries()){
    peak=Math.max(peak,f.y);
    if(f.mode==='plant'){
     forward=Math.max(forward,f.z-z);trailing=Math.max(trailing,z-f.z);
     if(prev[k].mode==='plant'){assert.equal(prev[k].x,f.x);assert.equal(prev[k].z,f.z);}
    }
   }
  }
  assert.ok(peak>.048&&peak<.09);assert.ok(forward>.35&&trailing<.49);
  assert.ok(g.steps>=8&&g.steps<=12);
 }
});
test('the lead leg mirrors on a left-hand layup; power finishes tuck both heels',()=>{
 for(const hand of [-1,1]){
  const q=shotShape({kind:'layup',age:0,released:true},.37,hand);
  const front=airAnkle(q,hand),back=airAnkle(q,-hand);
  assert.ok(front.y-back.y>.25&&front.z>0&&back.z<0);
  const d=shotShape({kind:'dunk',age:0,released:true},.8,hand);
  assert.ok(airAnkle(d,-hand).z<-.18&&airAnkle(d,hand).z<-.18);
 }
});
// Drive the actual Three rig pose solver without requiring a WebGL canvas.
function rig(){
 const group=()=>new T.Group(),limbs=[];
 return {hero:true,root:group(),head:group(),pelvisMesh:group(),chest:group(),
  profile:{width:.986,height:1.087},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(i,l){limbs[i]=l;}},limbs};
}
test('game-driven shot poses: stable release, differentiated finish, bent-knee recovery',()=>{
 for(const [kind,range,speed] of [['jumper',4,0],['pull-up',5,4],['dunk',.86,3],['layup',1.7,2]]){
  const a=rig(),g=newGame('drop',false,()=>0),p=g.players[0];
  g.drill={};Object.assign(p,{x:0,z:-5.25+range,vz:-speed});
  shootingDown(g);assert.equal(p.action.kind,kind);
  let finish,wasAir=false,hipAtPeak=0,hipAfter=Infinity,lastWrist,maxReleaseDelta=0;
  for(let i=0;i<180&&g.mode!=='over';i++){
   if(g.charge?.t>=g.charge?.look.target)shootingUp(g);
   tick(g,STEP);
   poseAthlete(a,p,g,0,STEP,ballAt);
   const {wrist,handAxis}=a.limbs[1];
   for(const l of a.limbs)for(const joint of Object.values(l))assert.ok(joint.toArray().every(Number.isFinite));
   if(p.jump>.18){wasAir=true;hipAtPeak=Math.max(hipAtPeak,a.chest.position.y);}
   if(wasAir&&p.jump<.01)hipAfter=Math.min(hipAfter,a.chest.position.y);
   if(p.action?.released&&p.action.age<.155){
    if(lastWrist)maxReleaseDelta=Math.max(maxReleaseDelta,lastWrist.distanceTo(wrist));
    if(p.action.age>.11&&!finish)finish={axis:handAxis.y,wrist:wrist.y,guide:a.limbs[0].wrist.y};
   }
   lastWrist=wrist;
  }
  assert.ok(maxReleaseDelta<.13,kind+': wrist shift '+maxReleaseDelta);
  assert.ok(finish&&finish.wrist>finish.guide+.075,kind+' '+JSON.stringify(finish));
  assert.ok(kind==='layup'?finish.axis>0:finish.axis<0,kind);
  assert.ok(hipAtPeak-hipAfter>.09,kind+' '+hipAtPeak+' / '+hipAfter);
 }
});
test('a cut started mid-walk cannot leave both shoes in swing',()=>{
 const feet=makeFeet(0,0,0);
 feet.feet[0].y=.03;feet.feet[0].mode='swing';feet.feet[1].z=-.43;
 feet.swing={i:0,t:.05,dur:.22};
 guardStride(feet,{x:0,z:0,vx:0,vz:3,jump:0,face:0},1/60);
 assert.equal(feet.feet[1].mode,'plant');
 assert.equal(feet.feet[0].mode,'swing');
});
