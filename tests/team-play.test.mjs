import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,tick,ballAt,passTeammate,passTo,shootingDown,stealBall,RIM,FAR_RIM,STEP} from '../dist/rules.mjs';
import {paintHelp,lineup,spacedDriveLane,commitHelp} from '../dist/team-play.mjs';
const input={x:0,z:0,boost:false};
function until(g,done,seconds=2){
 let delta=0;
 for(let i=0;i<seconds/STEP&&!done();i++){
  const b=ballAt(g);tick(g,STEP,input);const a=ballAt(g);
  delta=Math.max(delta,Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z));
 }
 assert.ok(done(),[g.mode,...g.events.slice(-10)].join(' '));return delta;
}
const move=(g,i,x,z)=>Object.assign(g.players[i],{x,z,vx:0,vz:0});
test('two consecutive passes swap just the receiving slots and keep the same shot clock',()=>{
 const g=startMatch(newGame('drop',false,()=>.79));
 g.handler=g.user=2;g.match.lanes=[3,4,0,1];g.clock=20;
 const spots=[[0,.25],[-4,-2],[2,2],[3.5,-3],[-3.2,3.0]];
 for(let i=0;i<10;i++)move(g,i,...(i<5?spots[i]:[i-7,8]));
 assert.equal(passTeammate(g,g.handler),false);
 assert.equal(passTeammate(g,7),false);
 assert.ok(passTeammate(g,1));
 assert.ok(until(g,()=>g.mode==='live')<.17);
 assert.equal(g.user,1);assert.deepEqual(g.match.lanes,[3,4,0,2]);assert.ok(g.clock<20&&g.clock>19);
 assert.ok(passTeammate(g,4));
 assert.ok(until(g,()=>g.mode==='live')<.18);
 assert.equal(g.user,4);assert.deepEqual(g.match.lanes,[3,1,0,2]);assert.ok(g.clock<19.5&&g.clock>18);
 assert.equal(g.match.changes,0);assert.ok(g.events.includes('team catch 0'));
 shootingDown(g,'jumper');assert.equal(g.charge.i,4);
});
test('legacy receiver pass after an inbound also keeps valid lanes',()=>{
 const g=startMatch(newGame());g.handler=g.user=2;g.match.lanes=[3,4,0,1];
 passTo(g,'roller');until(g,()=>g.mode==='live');
 assert.deepEqual(g.match.lanes,[3,4,0,2]);tick(g,STEP);
});
test('drive pulls one helper, skips the strong-side corner, and assigns one rotation',()=>{
 const g=startMatch(newGame());
 for(const [i,x,z] of [[0,1,-3.3],[1,-4,-3],[2,6,-4.8],[3,-4,1],[4,3,1],[5,1,-2.9],[6,-.6,-3.7],[7,2,-4],[8,-3,0],[9,3,0]])move(g,i,x,z);
 const help=paintHelp(g.players,0,0,RIM,{5:0,6:1,7:2,8:3,9:4});
 assert.equal(help.helper,6);assert.notEqual(help.rotate,6);assert.notEqual(help.rotate,5);assert.equal(help.open,1);
 assert.deepEqual(lineup(0,1,[1,2,3,4],0),[0,2,3,4]);
});
test('Forge meets help, moves the ball, and fires an open jumper at the correct end',()=>{
 const g=startMatch(newGame('drop',false,()=>.88));g.team=1;g.mode='match defense';g.handler=5;g.clock=15;
 g.match.lanes=[6,7,8,9];
 const z=FAR_RIM.z;
 for(const [i,x,v] of [[0,.42,z-3.5],[1,1,z-.4],[2,-5,z-9],[3,-3,z-9.3],[4,-1,z-9.7],[5,0,z-3],[6,4.6,z-5],[7,-5.8,z-3],[8,-6.1,z-7.8],[9,4,z-9.5]])move(g,i,x,v);
 until(g,()=>g.mode==='team pass',.5);
 const to=g.pass.to;
 assert.notEqual(to,5);
 until(g,()=>g.events.includes('team catch 1'),1.2);
 assert.equal(g.user,0);assert.equal(g.handler,to);assert.ok(g.clock<15&&g.clock>13);
 until(g,()=>g.mode==='shot',1.75);
 assert.equal(g.flight.look.kind,'jumper');assert.equal(g.flight.end.z,z);
});
test('defense can intercept a pass and starts transition without resetting position',()=>{
 const g=startMatch(newGame());g.team=1;g.mode='match defense';g.handler=5;g.user=0;
 const z=14;move(g,5,-2,z);move(g,6,2,z);
 for(let i=1;i<5;i++)move(g,i,-6,4+i*.7);
 move(g,0,.05,z);
 assert.ok(passTeammate(g,6));
 for(let i=0;i<100&&!g.events.includes('pass intercepted');i++){
  if(g.pass?.t>.14&&!g.players[0].steal)assert.ok(stealBall(g));
  tick(g,STEP,input);
 }
 assert.ok(g.events.includes('pass intercepted'));assert.equal(g.handler,0);assert.equal(g.mode,'live');
});

test('the weak-side runner clears a drive and the trailer stays behind, at both ends',()=>{
 for(const [rim,dir] of [[RIM,-1],[FAR_RIM,1]]){
  const driver={x:1.6,z:rim.z-dir*4.0,vx:0,vz:3.75*dir};
  const runner=spacedDriveLane({x:.4,z:rim.z-dir*.95},driver,2,rim,2,1);
  const trailer=spacedDriveLane({x:-2.9,z:driver.z+.1*dir},driver,3,rim,3,1);
  const corner={x:5.53,z:rim.z-dir*1.8};
  assert.ok(runner.x<-1.87);
  assert.ok((driver.z-trailer.z)*dir>1.70);
  assert.deepEqual(spacedDriveLane(corner,driver,4,rim,0,1),corner);
 }
});
test('a help defender and rotation stay paired briefly instead of switching each frame',()=>{
 const one={helper:6,rotate:7,open:2,step:{x:1,z:1}},two={helper:8,rotate:9,open:4,step:{x:-1,z:1}};
 const a=commitHelp(null,one,0,2.5,.10);
 assert.equal(commitHelp(a,two,0,2.6,.20),a);
 assert.equal(commitHelp(a,two,0,2.7,.44).helper,8);
 assert.equal(commitHelp(a,two,1,2.7,.20).helper,8);
 assert.equal(commitHelp(a,null,0,5.0,.25),null);
});
