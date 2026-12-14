import assert from 'node:assert/strict';
import {test} from 'node:test';
import {receiveBall,controlBall,CATCH_TIME,CARRY_TIME,passArc} from '../dist/ball-control.mjs';
import {newGame,startMatch,tick,ballAt,passTeammate,STEP} from '../dist/rules.mjs';
import {captureFrame,presentFrame} from '../dist/frame-flow.mjs';
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const player=(x,z)=>({x,z,jump:0,face:0,hand:1,vx:0,vz:0,vy:0});
const place=(g,i,x,z)=>Object.assign(g.players[i],player(x,z));
function passSetup(){
 const g=startMatch(newGame('drop',false,()=>.8));
 for(let i=0;i<10;i++)place(g,i,-5.5+i*.6,12+i*.25);
 place(g,0,-2,1);place(g,1,3,1.33);
 assert.ok(passTeammate(g,1));
 while(!g.pass.release)tick(g,STEP);
 return g;
}
test('a pass already in flight does not bend when its receiver is displaced',()=>{
 const g=passSetup();const a=g.pass;
 for(let k=0;k<9;k++)tick(g,STEP);
 const before=ballAt(g);
 place(g,1,0,-2);
 assert.deepEqual(ballAt(g),before);
 assert.deepEqual(before,passArc(a.release,a.landing,a.loft,(a.t-a.prep)/a.dur));
 for(let k=0;k<90&&g.mode==='team pass';k++)tick(g,STEP);
 assert.equal(g.mode,'rebound');assert.ok(g.events.includes('pass loose'));
 assert.equal(g.handler,0);assert.ok(Number.isFinite(g.loose.t));
});
test('a moving receiver carries the ball with their body and then feeds the first dribble',()=>{
 const p=player(0,0),b={x:.36,y:1.24,z:.39};
 const receive=receiveBall(p,b,{x:5,y:-1,z:0});
 assert.deepEqual(controlBall(p,receive,b),b);
 receive.age=CARRY_TIME*.55;
 const receiveBefore=controlBall(p,receive,b);
 const receiveAfter=controlBall({...p,x:.4,z:.12},receive,b);
 assert.ok(Math.abs(receiveAfter.x-receiveBefore.x-.4)<1e-10);
 assert.ok(Math.abs(receiveAfter.z-receiveBefore.z-.12)<1e-10);
 receive.age=CARRY_TIME;
 assert.ok(controlBall(p,receive,{x:.33,y:.85,z:.34}).y>1.16);
 receive.age=CATCH_TIME;
 assert.ok(gap(controlBall(p,receive,b),b)<1e-9);
});
test('catch, turn and first bounce remain continuous through the actual game rules',()=>{
 const g=passSetup();
 let high=0, catchHigh=0;
 for(let k=0;k<125;k++){
  const before=ballAt(g),during=g.players[1].controlCatch!=null;
  tick(g,STEP,{x:.27,z:-1,boost:true});
  const d=gap(before,ballAt(g));
  high=Math.max(high,d);
  if(during)catchHigh=Math.max(catchHigh,d);
 }
 assert.ok(g.events.includes('team catch 0'));
 assert.equal(g.handler,1);assert.ok(high<.18,high);assert.ok(catchHigh<.096,catchHigh);
});
test('a loose ball never becomes a distant player’s rebound just because a timer expired',()=>{
 const g=startMatch(newGame());g.mode='rebound';
 for(let i=0;i<10;i++)place(g,i,3+(i%4),10+i*.3);
 g.loose={x:0,y:.125,z:-3,vx:0,vy:0,vz:0,shooter:0,t:0,reboundAge:3.22};
 tick(g,STEP);
 assert.equal(g.mode,'rebound');assert.equal(g.loose.x,0);
 place(g,6,.19,-3.1);
 tick(g,STEP);
 assert.equal(g.handler,6);assert.equal(g.players[6].controlCatch.kind,'scoop');
});
test('a nearby catch interpolates on the same subframe as the receiver',()=>{
 const g=passSetup();
 while(g.pass.t+STEP<g.pass.prep+g.pass.dur)tick(g,STEP);
 const prior=captureFrame(g,ballAt(g));
 tick(g,STEP);
 assert.equal(g.mode,'live');assert.notEqual(prior.handler,g.handler);
 const ball=ballAt(g),r=presentFrame(g,ball,prior,.5);
 assert.ok(gap(r.ball,ball)>0);
 assert.ok(Math.abs(r.ball.x-(ball.x+prior.ball.x)*.5)<1e-9);
});
