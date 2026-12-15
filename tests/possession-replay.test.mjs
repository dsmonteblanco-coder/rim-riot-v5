import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {beginPossessionReplay,possessionInput} from '../dist/possession-replay.mjs';
import {newGame,STEP,tick,ballAt} from '../dist/rules.mjs';
import {cameraDisc,followBroadcast,cameraEye} from '../dist/broadcast-camera.mjs';

test('the full possession includes a real pass, moving jumper, landing and recovery with the ball in frame',()=>{
 const g=beginPossessionReplay(newGame('drop',false,()=>.45)),phases=new Set(),a=2.16;
 let cam=null,box=0;
 for(let n=0;n<1020&&g.mode!=='over';n++){
  const input=possessionInput(g);phases.add(g.rehearsal.phase);
  tick(g,STEP,input);
  if(g.mode==='over')break;
  const ball=ballAt(g),goal=cameraDisc(g,ball,a);
  cam=followBroadcast(cam,goal,STEP);
  const p=new T.PerspectiveCamera(goal.fov,a,.1,90),eye=cameraEye(cam);
  p.position.set(eye.x,eye.y,eye.z);p.lookAt(cam.look.x,cam.look.y,cam.look.z);p.updateMatrixWorld();
  const q=new T.Vector3(ball.x,ball.y,ball.z).project(p);
  box=Math.max(box,Math.abs(q.x),Math.abs(q.y));
 }
 assert.equal(g.last,'POSSESSION COMPLETE');
 for(const event of ['crossover','team pass 0','team catch 0','moving pull-up','rim collision'])assert.ok(g.events.includes(event),event);
 // Round 10a: real box-outs decide who rebounds, so either side may secure it.
 assert.ok(g.events.some(e=>e==='offensive rebound'||e==='defensive rebound'),'rebound');
 for(const phase of ['DRIVE','CONTACT & CUT','PASS','GATHER','RELEASE','LAND','REBOUND','RECOVERY'])assert.ok(phases.has(phase),phase);
 assert.ok(box<.93,JSON.stringify({box}));
});
