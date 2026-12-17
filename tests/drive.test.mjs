import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,tick,STEP,quickStop,shootingDown,shootingUp} from '../dist/rules.mjs';
import {startBrake,brakeTick,brakeFeet,beginDrill,drillInput,BRAKE_TIME} from '../dist/drive-benchmark.mjs';
import {makeFeet} from '../dist/footwork.mjs';
test('demo plays a real drive, two plants, gather, release and landing',()=>{
 const g=newGame('drop',false,()=>.45);
 beginDrill(g);const beats=new Set();
 for(let i=0;i<650&&g.mode!=='over';i++){
  const input=drillInput(g,{}, {brake:quickStop,down:shootingDown,up:shootingUp});
  beats.add(g.drill.stage);tick(g,STEP,input);
 }
 assert.deepEqual([...beats],['READY','DRIVE','PLANT','PLANT + GATHER','GATHER','RISE','RELEASE','LAND']);
 assert.deepEqual(g.events,['quick stop','moving pull-up','gather','shot','make','end']);
 assert.equal(g.score[0],2);assert.ok(Math.hypot(g.players[0].x-g.drill.startX,g.players[0].z-g.drill.startZ)>2.7);
});
test('brake dissipates speed without teleporting or backing up',()=>{
 const p={x:0,z:0,vx:4.5,vz:0,face:Math.PI/2};
 assert.ok(startBrake(p));
 for(let i=0;i<35;i++){
  const before=p.x,v=p.vx;brakeTick(p,STEP);p.brake.age+=STEP;
  assert.ok(p.x>=before&&p.x-before<.05);assert.ok(p.vx<=v);
 }
 assert.ok(Math.abs(p.x-4.5*BRAKE_TIME/3)<.004);assert.ok(p.vx<.005);
});
test('lead foot finishes before the trail foot with at least one support contact',()=>{
 const p={x:0,z:0,vx:4.5,vz:0,face:Math.PI/2},s=makeFeet(0,0,p.face);
 startBrake(p);let leadAt=999,trailAt=999;const moved=[false,false];
 for(let i=0;i<35;i++){
  brakeTick(p,STEP);p.brake.age+=STEP;brakeFeet(s,p.brake,p);
  for(let k=0;k<2;k++)moved[k]||=s.feet[k].mode==='swing';
  if(moved[0]&&s.feet[0].mode==='plant')leadAt=Math.min(leadAt,i);
  if(moved[1]&&s.feet[1].mode==='plant')trailAt=Math.min(trailAt,i);
  assert.ok(s.feet.some(f=>f.mode==='plant'&&f.y<.003));
  assert.ok(s.feet.every(f=>Number.isFinite(f.x)&&f.y>=0&&f.y<.08));
 }
 assert.ok(leadAt<trailAt);
});
