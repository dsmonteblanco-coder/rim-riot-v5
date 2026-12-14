import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,passBest,ballAt,tick,STEP} from '../dist/rules.mjs';
import {aimedReceiver,passAimActive} from '../dist/team-play.mjs';
const spots=[[0,4],[2.7,4],[-2.6,4],[0,1.0],[.39,-2.3],[-5,8],[5,8],[6,7],[-6,7],[1.1,4]];
function game(){
 const g=startMatch(newGame('drop',false,()=>.55));
 g.players.forEach((p,i)=>Object.assign(p,{x:spots[i][0],z:spots[i][1],vx:0,vz:0}));
 return g;
}
test('aiming uses the direction of the stick and ignores nearby opponents',()=>{
 for(const [aim,receiver] of [[{x:1,z:0},1],[{x:-1,z:0},2],[{x:0,z:-1},3]]){
  const g=game();
  assert.equal(aimedReceiver(g.players,0,0,aim),receiver);
  assert.ok(passBest(g,aim));
  assert.equal(g.pass.to,receiver);
  assert.equal(g.mode,'team pass');
 }
});
test('neutral and slight stick drift retain the existing automatic outlet',()=>{
 const a=game(),b=game();
 assert.equal(passAimActive({x:.10,z:.12}),false);
 assert.ok(passBest(a));assert.ok(passBest(b,{x:.10,z:.12}));
 assert.equal(a.pass.to,b.pass.to);
});
test('a strong aim into empty court does not redirect behind the passer',()=>{
 const g=game();
 const before=ballAt(g);
 assert.equal(passBest(g,{x:0,z:1}),false);
 assert.equal(g.mode,'live');assert.deepEqual(ballAt(g),before);
});
test('the intended teammate can catch the actual pass and take control',()=>{
 const g=game();g.players[9].z=9;
 assert.ok(passBest(g,{x:-1,z:0}));
 for(let i=0;i<95&&g.mode==='team pass';i++)tick(g,STEP);
 assert.equal(g.mode,'live');
 assert.equal(g.handler,2);assert.equal(g.user,2);
 assert.ok(g.events.includes('team catch 0'));
});
test('flipping the movement axes flips aimed selection; a small drift never does',()=>{
 const g=game();
 const project=(screen,cameraFacing)=>({x:screen*cameraFacing,z:0});
 assert.equal(aimedReceiver(g.players,0,0,project(1,1)),1);
 assert.equal(aimedReceiver(g.players,0,0,project(1,-1)),2);
 assert.equal(aimedReceiver(g.players,0,0,project(.15,1)),null);
});
