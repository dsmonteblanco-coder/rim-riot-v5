import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {startMatch,newGame,shootingDown,shootingUp,tick,ballAt} from "../dist/rules.mjs";
import {cameraDisc,followBroadcast,cameraEye} from '../dist/broadcast-camera.mjs';
const V=p=>new T.Vector3(p.x,p.y,p.z);
const game=(team,z,vz,mode=team===1?'match defense':'live')=>({team,mode,handler:0,user:1,players:[{x:0,z,vz},{x:0,z:14,vz:0}],match:{}});
function projection(frame,aspect,p){
 const c=new T.PerspectiveCamera(frame.fov,aspect,.1,60);c.position.copy(V(cameraEye(frame)));c.lookAt(V(frame.look));c.updateMatrixWorld();
 return V(p).project(c);
}
test('broadcast frames the ball and hoop at either end in iPhone portrait and landscape',()=>{
 for(const aspect of [.46,.64,1.3,2.18])for(const team of [0,1]){
  const dir=team===0?-1:1,rim=team===0?-5.25:19.23;
  const g=game(team,rim-dir*5.9,dir*1.1);
  for(const x of [-5.4,0,5.4]){
   const ball={x,y:1.15,z:g.players[0].z};g.players[0].x=x;
   const frame=cameraDisc(g,ball,aspect);
   for(const p of [ball,{x:0,y:3.72,z:rim},{x,y:0,z:ball.z}]){
    const q=projection(frame,aspect,p);
    assert.ok(Math.abs(q.x)<.89&&Math.abs(q.y)<.87,JSON.stringify({team,aspect,x,q,frame}));
   }
  }
 }
});
test('the half-court broadcast is closer than a fast break; rails preserve the same horizontal heading',()=>{
 for(const ratio of [.46,2.17]){
  const close=cameraDisc(game(0,-1.9,-1.5),{x:.3,y:1,z:-1.9},ratio);
  const wide=cameraDisc(game(0,8,-5.4),{x:.3,y:1,z:8},ratio);
  assert.ok(wide.dist>close.dist&&wide.widen>.9);
  const head=q=>Math.atan2(cameraEye(q).z-q.look.z,cameraEye(q).x-q.look.x);
  assert.ok(Math.abs(head(wide)-head(close))<1e-8);
 }
});
test('shot and baseline inbound keep the camera at the scoring end, not with the far-away user',()=>{
 const g=game(0,-4,0,'inbound');g.players[0].z=-4;
 g.match.inbound={spot:{x:1.6,z:20.71}};
 const f=cameraDisc(g,{x:.3,y:1.15,z:19.8},2.17);
 assert.ok(f.look.z>18);assert.ok(f.dist<15);
 const next=followBroadcast({look:{x:0,y:1,z:8},dist:12},f,1/60);
 assert.ok(next.look.z>8&&next.look.z<8.18);
 assert.ok(next.dist<12&&next.dist>11.65);
});

test('landscape framing keeps actual corner passing targets inside the view',()=>{
 const g=game(0,1.35,-.35);g.players=Array.from({length:10},()=>({x:0,z:1.35,vz:0}));
 g.players[1]={x:6.1,z:-3.5,vz:0};g.players[2]={x:-6.2,z:-4.6,vz:0};
 const f=cameraDisc(g,{x:0,y:.95,z:1.35},2.16);
 for(const p of g.players.slice(1,3)){
  const q=projection(f,2.16,{x:p.x,y:1.1,z:p.z});
  assert.ok(Math.abs(q.x)<.94&&Math.abs(q.y)<.85);
 }
});

function contest(team,x,z){
 const g=game(team,z,0);g.handler=team*5;
 g.players=Array.from({length:10},()=>({x:0,z:8,vz:0}));
 Object.assign(g.players[g.handler],{x,z});
 Object.assign(g.players[5-g.handler],{x:x*.92,z:z+(team?1:-1)});
 return g;
}
test('a pump fake and return do not move the broadcast lens; a pass gives focus back to the ball',()=>{
 for(const aspect of [.46,.64,1.30,2.18])for(const [team,x,z] of [[1,-5.28,12.03],[0,-7,-3.65],[0,.63,.52],[1,5.9,18]]){
  const g=contest(team,x,z),dir=Math.atan2(-x,(team?19.23:-5.25)-z);
  let cam=null;
  for(let i=0;i<=24;i++){
   const rise=Math.sin(i*Math.PI/24),side=.44-.38*rise,ahead=.32-.20*rise;
   const b={x:x+Math.cos(dir)*side+Math.sin(dir)*ahead,y:.32+1.71*rise,z:z-Math.sin(dir)*side+Math.cos(dir)*ahead};
   const goal=cameraDisc(g,b,aspect),next=followBroadcast(cam,goal,1/60);
   if(cam)assert.deepEqual(next,cam);
   cam=next;
   const q=projection(goal,aspect,b);
   assert.ok(Math.abs(q.x)<.86&&Math.abs(q.y)<.82);
  }
  g.pass={kind:'team'};
  const goal=cameraDisc(g,{x:0,y:1.3,z:8},aspect);
  assert.ok(Math.abs(goal.look.z-cam.look.z)>1);
 }
});
test('the broadcast keeps feet and outstretched hands of a nearby contest in frame on both ends',()=>{
 for(const aspect of [.46,.64,1.3,2.18])for(const team of [0,1])for(const x of [-5.5,0,5.5])for(const depth of [1.9,4,6.5]){
  const z=team?19.23-depth:-5.25+depth,g=contest(team,x,z);
  const d=g.players[5-g.handler];
  for(let i=0;i<8;i++){
   d.x=x+1.48*Math.cos(i*Math.PI/4);d.z=z+1.48*Math.sin(i*Math.PI/4);
   const frame=cameraDisc(g,{x:x+.43,y:.8,z:z+.23},aspect);
   for(const p of [g.players[g.handler],d])for(const y of [0,p===d?2.90:2.25]){
    const q=projection(frame,aspect,{x:p.x,y,z:p.z});
    assert.ok(Math.abs(q.x)<.85&&Math.abs(q.y)<.81,JSON.stringify({aspect,x,z,y,q}));
   }
  }
 }
});

test('long miss hands off from shooter to rim without zooming out on the rebound',()=>{
 for(const aspect of [.46,2.18])for(const deep of [false,true]){
  const g=startMatch(newGame('drop',true,()=>.27));
  Object.assign(g,{mode:'live',handler:0,user:0,team:0});
  g.match.tip=null;
  Object.assign(g.players[0],{x:0,z:deep?10:3,face:Math.PI,vx:0,vz:0});
  let c=null,sawFlight=false,sawRebound=false;
  shootingDown(g);
  for(let i=0;i<400;i++){
   if(g.charge&&g.charge.t>=g.charge.look.target)shootingUp(g);
   tick(g,1/60);
   const b=ballAt(g),f=cameraDisc(g,b,aspect);
   c={...followBroadcast(c,f,1/60),fov:f.fov};
   if(g.flight)sawFlight=true;
   if(g.flight||g.loose){
    const q=projection(c,aspect,b);
    assert.ok(Math.abs(q.x)<.85&&Math.abs(q.y)<(deep?.90:.85),JSON.stringify({aspect,q}));
   }
   if(sawFlight&&g.loose){
    sawRebound=true;if(!deep)assert.ok(c.dist<11,JSON.stringify({aspect,dist:c.dist}));
    break;
   }
  }
  assert.ok(sawFlight&&sawRebound);
 }
});

test('opening broadcast holds a centered frame with all ten players as the ball rises',()=>{
 for(const aspect of [.46,1.15,2.18]){
  const g=startMatch(newGame('drop',false,()=>.25),{seconds:180});
  let prior=null;
  for(let i=0;i<62;i++){
   const ball=ballAt(g),goal=cameraDisc(g,ball,aspect);
   if(prior)assert.deepEqual(goal,prior,'jump ball moved opening camera');
   prior=goal;
   for(const p of [ball,...g.players.flatMap(p=>[{...p,y:0},{...p,y:2.18}])]){
    const n=projection(goal,aspect,p);
    assert.ok(Math.abs(n.x)<.90&&Math.abs(n.y)<.89,JSON.stringify({aspect,n}));
   }
   tick(g,1/120);
  }
  while(g.mode==='tip')tick(g,1/120);
  const next=followBroadcast(prior,cameraDisc(g,ballAt(g),aspect),1/60);
  assert.ok(Math.abs(next.look.z-prior.look.z)<.17);
 }
});

test('broadcast pass focus does not jump when the release begins or the receiver takes over',()=>{
 const g=contest(0,-5,-.3),source=g.players[0],receiver=g.players[1];
 Object.assign(receiver,{x:4,z:4,vz:0});
 const release={x:source.x+.4,y:1.29,z:source.z};
 const landing={x:receiver.x-.3,y:1.12,z:receiver.z+.3};
 for(const aspect of [.46,2.18]){
  const frame=(t,started,b)=>{
   Object.assign(g,{mode:'team pass',handler:0,pass:{kind:'team',to:1,t,prep:.118,dur:.72,release:started?release:null,landing:started?landing:null}});
   return cameraDisc(g,b,aspect);
  };
  const before=frame(.118-1e-6,false,release),released=frame(.118,true,release);
  assert.ok(Math.abs(before.look.z-released.look.z)<.06,'pass release changed camera target');
  const arriving=frame(.838,true,landing);
  Object.assign(g,{handler:1,mode:'live',pass:null});
  const caught=cameraDisc(g,landing,aspect);
  assert.ok(Math.abs(arriving.look.z-caught.look.z)<.06,'pass catch changed camera target');
  assert.ok(Math.abs(arriving.dist-caught.dist)<.20,'pass catch changed zoom target');
 }
});
