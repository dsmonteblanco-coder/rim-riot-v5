import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BALL_RADIUS,COURT_MIRROR,HOOP,launchBall,launchDunk,shotAngle,stepBall,stepFullCourtBall} from '../dist/ball-physics.mjs';
import {newGame,startMatch,tick,STEP} from '../dist/rules.mjs';

const ball=p=>({x:0,y:BALL_RADIUS,z:0,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,t:0,scored:false,...p});
const mirror=b=>({...b,z:COURT_MIRROR-b.z,vz:-b.vz,wx:-b.wx,wy:-b.wy});
const assertNear=(k,a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${k}: ${a} vs ${b}`);
const compare=(b,a,tol)=>['x','y','z','vx','vy','vz','wx','wy','wz'].forEach(k=>assertNear(k,a[k],b[k],tol));

test('backboard has rounded sphere edge clearance and glancing side rebounds, not a square ghost wall',()=>{
 const corner=ball({x:1.02,y:4.115,z:-5.25,vz:-7});
 const edge=ball({x:1.00,y:3.59,z:-5.30,vz:-7});
 const face=ball({x:.55,y:3.66,z:-5.35,vz:-6});
 let cornerHits=0,edgeHits=0,faceHits=0;
 for(let i=0;i<15;i++){
  cornerHits+=Number(stepBall(corner,1/120).board);
  edgeHits+=Number(stepBall(edge,1/120).board);
  faceHits+=Number(stepBall(face,1/120).board);
 }
 assert.equal(cornerHits,0);assert.equal(corner.vz,-7);
 assert.equal(edgeHits,1);assert.ok(edge.vx>3.0&&Math.abs(edge.vz)<1);
 assert.equal(faceHits,1);assertNear('front restitution',face.vz,3.6,1e-5);
});

test('far basket reflects axial spin and preserves mirror symmetry through floor, board and rim contacts',()=>{
 const starts=[
  ball({x:4,y:1,z:0,vx:1,vy:-2,vz:3,wx:-15,wy:2,wz:-6}),
  ball({x:1,y:3.59,z:-5.30,vx:-.18,vz:-7,wx:13,wy:2,wz:-1}),
  launchBall({x:.27,y:2.4,z:HOOP.z+5},{...HOOP,x:.23},.91,{deg:48}),
 ];
 for(const source of starts){
  const a={...source},b=mirror(source);
  let contacts=0;
  for(let i=0;i<300;i++){
   const e=stepFullCourtBall(a,1/120),f=stepFullCourtBall(b,1/120,true);
   contacts+=Number(e.rim||e.board||e.floor);
   assert.deepEqual(e,f);
   compare(b,mirror(a),1e-7);
  }
  assert.ok(contacts>0);
 }
});

test('a spinning basketball rolls to a finite stop without dropping spin on the first resting frame',()=>{
 const b=ball({x:2,y:BALL_RADIUS,z:0,vx:3,wy:8,wz:-25});
 stepBall(b,1/120);
 assert.ok(b.vx>2.98&&b.wy>7.8);
 const afterFirst=b.x;
 for(let i=0;i<179;i++)stepBall(b,1/120);
 assert.ok(b.x-afterFirst>3.75&&b.x-afterFirst<4.5);
 assertNear('rolling speed loss',b.vx,3-.53*1.5,.01);
 for(let i=0;i<1000;i++)stepBall(b,1/120);
 assert.ok(Math.abs(b.vx)<1e-3&&Math.abs(b.wz)<1e-2&&b.y===BALL_RADIUS);
});

test('a live rebound sweeps against the actual leg side, but passes untouched over the knee',()=>{
 const g=startMatch(newGame('drop',false,()=>.41));g.mode='rebound';
 Object.assign(g.players[6],{x:0,z:0,vx:.4,vz:0,jump:0,face:0});
 for(let i=0;i<10;i++)if(i!==6)Object.assign(g.players[i],{x:4+(i%3),z:7+i,vx:0,vz:0,jump:0});
 g.loose=ball({x:-.331,y:.6,z:.12,vx:8,far:false,shooter:0,reboundAge:0,t:0});
 tick(g,STEP);
 assert.ok(g.events.includes('ball off legs'));
 assert.equal(g.loose.lastTouch,6);
 assert.ok(g.loose.vx<2&&g.loose.vz>2,'glancing leg contact redirects along the side');
 const above=ball({x:-.331,y:1.30,z:.12,vx:8});
 assert.equal(stepBall(above,1/30,[{x:0,z:0,vx:.4,vz:0,face:0}]).leg,undefined);
 assert.equal(above.vx,8);
});

test('net takes sideways motion out of a deep swish gradually; real dunk still passes the rim downward',()=>{
 for(const [s,isDunk] of [
  [launchBall({x:0,y:2.4,z:HOOP.z+8},HOOP,.9,{deg:shotAngle(8,HOOP.y-2.4)}),false],
  [launchDunk({x:0,y:HOOP.y+.25,z:HOOP.z},HOOP),true],
 ]){
  let scores=0,hit=false,atExit;
  for(let i=0;i<2*360;i++){
   const e=stepBall(s,1/360);hit||=e.rim||e.board;
   if(e.score){assert.ok(s.vy<0);scores++;if(isDunk)assert.ok(s.t<.12);else assert.ok(s.vz< -4);}
   if(s.scored&&s.y<2.618){atExit??={...s};}
  }
  assert.equal(scores,1);assert.equal(hit,false);assert.ok(atExit);
  assert.ok(Math.abs(atExit.z-HOOP.z)<.20);
  assert.ok(isDunk||atExit.vz>.20,'thread deflection turns the ball back under the hoop');
 }
});

test('floor, glass and rim outcomes are invariant across 30/60/120 sampling',()=>{
 const starts=[
  ball({x:3,y:2.2,z:1,vx:.4,vy:-3,vz:4,wx:-19,wy:3}),
  ball({x:1,y:3.59,z:-5.30,vz:-7}),
  launchBall({x:0,y:2.4,z:HOOP.z+5},{...HOOP,x:.23},.9,{deg:48}),
 ];
 for(const release of starts){
  let result;
  for(const hz of [120,60,30]){
   const b={...release},flags=new Set();
   for(let i=0;i<2*hz;i++){const e=stepBall(b,1/hz);for(const k of ['rim','board','floor','score'])if(e[k])flags.add(k);}
   if(result){compare(result.b,b,1e-6);assert.deepEqual(result.flags,flags);}else result={b,flags};
  }
 }
});
