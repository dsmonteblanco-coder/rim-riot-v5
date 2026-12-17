import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RIM,STEP,newGame,startMatch,tick,ballAt,shootingDown,releaseShootInput,passBest,dribbleMove,assessFoul} from '../dist/rules.mjs';
import {cameraDisc} from '../dist/broadcast-camera.mjs';
function setGame(random=.38){
 const g=startMatch(newGame('drop',false,()=>random));const p=g.players[0];
 Object.assign(p,{x:0,z:-1.7,face:Math.PI,vx:0,vz:0});
 g.players.slice(5).forEach((d,i)=>Object.assign(d,{x:5.6,z:9+i,vx:0,vz:0}));
 return g;
}
function advance(g,seconds,input={x:0,z:0,boost:false}){for(let i=0;i<seconds/STEP;i++)tick(g,STEP,input);}
const jumpFake=(g,held=.09)=>{
 shootingDown(g,'jumper');advance(g,held);
 const b=ballAt(g),clock=g.clock;
 assert.ok(releaseShootInput(g,held,g.charge));
 assert.ok(Math.hypot(ballAt(g).x-b.x,ballAt(g).y-b.y,ballAt(g).z-b.z)<1e-9);
 assert.equal(g.clock,clock);
};
test('quick shoot tap plants the player and moves the ball without shooting or restarting the dribble',()=>{
 const g=setGame(),p=g.players[0];
 jumpFake(g);const mark={x:p.x,z:p.z};let b=ballAt(g),maxY=b.y,maxStep=0;
 for(let i=0;i<72;i++){
  tick(g,STEP,{x:.65,z:-1,boost:true});
  const n=ballAt(g);maxY=Math.max(maxY,n.y);maxStep=Math.max(maxStep,Math.hypot(n.x-b.x,n.y-b.y,n.z-b.z));b=n;
 }
 assert.equal(g.mode,'live');assert.ok(g.events.includes('pump fake'));assert.equal(g.flight,null);
 assert.ok(maxY>1.55&&maxStep<.095,JSON.stringify({maxY,maxStep}));
 assert.ok(Math.hypot(p.x-mark.x,p.z-mark.z)<.26);
 const pin=p.pivotFake.anchor,offset=pin.side*.177;
 assert.ok(Math.hypot(pin.x-p.x-Math.cos(p.face)*offset,pin.z-p.z+Math.sin(p.face)*offset)<1e-8);
 assert.equal(p.jump,0);assert.equal(dribbleMove(g),false);
});
test('after a fake, holding Shoot still launches the jumper, and Pass uses the aimed receiver',()=>{
 const a=setGame(),b=setGame();
 jumpFake(a);advance(a,.42);shootingDown(a,'jumper');
 const c=a.charge;advance(a,c.look.target);
 assert.ok(releaseShootInput(a,.65,c));
 for(let i=0;i<120&&a.mode!=='shot';i++)tick(a,STEP);
 assert.ok(a.events.includes('shot'));assert.equal(a.players[0].pivotFake,null);
 jumpFake(b);
 const recv=b.players[3];Object.assign(recv,{x:-3,z:-1.6});
 assert.ok(passBest(b,{x:-1,z:0}));assert.equal(b.pass.to,3);assert.equal(b.players[0].pivotFake,null);
});
test('a close defender may bite and the broadcast protects the frame for the actual fake',()=>{
 const g=setGame(.05),p=g.players[0];
 Object.assign(g.players[5],{x:0,z:p.z-.96,face:0,vx:0,vz:0});
 jumpFake(g);const start=cameraDisc(g,ballAt(g),2.11);
 advance(g,.128);
 assert.ok(g.events.includes('defender bites'));
 assert.ok(g.players[5].jump>.005);
 const end=cameraDisc(g,ballAt(g),2.11);
 assert.ok(Math.abs(end.dist-start.dist)<.38);
 assert.ok(Math.abs(end.look.y-start.look.y)<1e-6);
});
test('a free throw input never becomes a pump fake',()=>{
 const g=startMatch(newGame('drop',false,()=>.25),{seconds:180});
 advance(g,2.6); // round 18: the realistic opening tip takes ~2.6 s
 shootingDown(g,'jumper');
 assert.ok(g.charge);assert.ok(assessFoul(g,5,0,'shooting',2));
 g.forceMiss=true;releaseShootInput(g,.30,g.charge);
 for(let i=0;i<720&&g.mode!=='free throw';i++)tick(g,STEP);
 assert.equal(g.mode,'free throw');shootingDown(g,'jumper');
 assert.ok(releaseShootInput(g,.075,g.charge));
 assert.equal(g.mode,'free throw flight');assert.equal(g.players[0].pivotFake,null);
});
test('a tap during a moving gather brakes rather than continuing into a shot',()=>{
 const g=setGame(),p=g.players[0];
 Object.assign(p,{vx:0,vz:-4});
 jumpFake(g,.072);const spot={x:p.x,z:p.z};
 advance(g,.18,{x:1,z:-1,boost:true});
 assert.ok(Math.hypot(p.x-spot.x,p.z-spot.z)<.24);
 assert.ok(Math.hypot(p.vx,p.vz)<.025);
 assert.equal(g.flight,null);
});
