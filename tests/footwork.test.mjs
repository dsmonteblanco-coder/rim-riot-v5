import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeFeet,driveFeet} from '../dist/footwork.mjs';
const dt=1/120;
const actor={x:0,z:0,face:0,vx:0,vz:0,defense:false,jump:0};
function run(duration,fn){
 let p={...actor},g=makeFeet(p.x,p.z,p.face),maxDrift=0,maxGap=0;
 for(let i=0;i<duration/dt;i++){
  fn(p,i*dt);
  p.x+=p.vx*dt;p.z+=p.vz*dt;
  const before=g.feet.map(f=>({...f}));
  g=driveFeet(g,p,dt);
  for(const [j,f] of g.feet.entries()){
   assert.ok(Number.isFinite(f.yaw)&&Number.isFinite(f.pitch)&&f.y>=0&&f.y<=.21);
   if(f.mode==='plant'){
    maxGap=Math.max(maxGap,Math.hypot(p.x-f.x,p.z-f.z));
    if(before[j].mode==='plant')maxDrift=Math.max(maxDrift,Math.hypot(before[j].x-f.x,before[j].z-f.z));
   }
  }
 }
 return {g,maxDrift,maxGap};
}
test('sprint contacts remain anchored to the floor through a stop',()=>{
 const {g,maxDrift,maxGap}=run(3,(p,t)=>{p.vz=t<.8?5.15:5.15*Math.max(0,1-(t-.8)*4);});
 assert.equal(maxDrift,0);assert.ok(maxGap<1.15,maxGap);
 assert.ok(g.steps>=4);
 assert.ok(g.feet.every(f=>f.mode==='plant'&&f.y===0));
});
test('lateral cut and defensive backpedal keep a supporting foot on the floor',()=>{
 const {g,maxDrift}=run(3.4,(p,t)=>{
  p.defense=true;p.vx=t<1.2?3.1:t<2.2?-2.65:0;p.vz=t<2.2?-.7:t<2.75?-2.4:0;
  p.face=Math.sin(t*1.2)*.48;
 });
 assert.equal(maxDrift,0);assert.ok(g.steps>=5);
 assert.ok(g.feet.every(f=>f.y===0));
});
test('a jump switches both feet airborne and the landing restores support',()=>{
 let p={...actor},g=makeFeet(p.x,p.z,p.face);
 p.jump=.26;g=driveFeet(g,p,dt);assert.ok(g.feet.every(f=>f.mode==='air'));
 p.jump=0;g=driveFeet(g,p,dt);assert.ok(g.land>0);assert.ok(g.feet.every(f=>f.mode==='plant'&&f.y===0));
 p.x=4;g=driveFeet(g,p,dt);assert.ok(g.feet.every(f=>Math.abs(f.x-4)<.23));
});
