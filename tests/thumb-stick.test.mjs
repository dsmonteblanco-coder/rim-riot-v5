import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startThumb,moveThumb,sampleThumb,deliberatelyMoving} from '../dist/thumb-stick.mjs';
import {newGame,startMatch,tick,STEP} from '../dist/rules.mjs';
import {passAimActive} from '../dist/team-play.mjs';

test('landing off center stays neutral; thumb drift does not steer or steal pass aim',()=>{
 const t=startThumb(17,62,211,88);
 assert.deepEqual(sampleThumb(t),[0,0]);
 assert.equal(moveThumb(t,22,100,211),null);
 assert.equal(moveThumb(t,17,64.6,211).x,0);
 const small=moveThumb(t,17,67,211);
 assert.ok(small.x>.15&&small.x<.19);
 assert.ok(deliberatelyMoving({x:small.x,z:0,thumb:true}));
 assert.ok(!passAimActive({x:small.aimX,z:0}));
 assert.deepEqual(sampleThumb(null),[0,0]);
});
test('a quick reverse gets the opposite direction immediately and aim remains deliberate',()=>{
 const t=startThumb(17,62,211,88);
 const right=moveThumb(t,17,90,211);
 assert.ok(right.x>.98&&passAimActive({x:right.aimX,z:0}));
 const reverse=moveThumb(t,17,34,211);
 assert.ok(reverse.x<-.98);
 assert.ok(passAimActive({x:reverse.aimX,z:0}));
 const diagonal=moveThumb(t,17,95,244);
 assert.ok(Math.abs(Math.hypot(diagonal.x,diagonal.y)-1)<1e-8);
 assert.ok(Math.abs(diagonal.x-diagonal.y)<1e-8);
 assert.equal(moveThumb(t,17,62,211).x,0);
});
test('the same small thumb drag produces earlier player movement in a live game',()=>{
 const run=(newer)=>{
  const g=startMatch(newGame('drop',false,()=>.6)),p=g.players[0];
  Object.assign(p,{x:0,z:4,face:Math.PI,vx:0,vz:0});
  for(let j=5;j<10;j++)Object.assign(g.players[j],{x:5.6,z:9+j*.3});
  const offset=5,width=88;
  const value=newer?moveThumb(startThumb(17,0,0,width),17,offset,0).x:Math.max(0,(offset/(width*.37)-.08)/.92);
  for(let k=0;k<8;k++)tick(g,STEP,{x:value,z:0,thumb:newer});
  return p.x;
 };
 const old=run(false),next=run(true);
 assert.ok(next>.028&&next>old*1.55,JSON.stringify({old,next}));
});
