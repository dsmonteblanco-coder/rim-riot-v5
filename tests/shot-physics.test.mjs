// Round 18: shooting physics: release timing, launch arc + backspin, rim/ball contact at regulation sizes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HOOP,BALL_RADIUS,RIM_R,GRAVITY,launchBall,stepBall,shotAngle,arcTime} from '../dist/ball-physics.mjs';
import {shotScrub} from '../dist/shot-timing.mjs';
import {newGame,tick,STEP,callScreen,shootingDown,shootingUp,ballAt} from '../dist/rules.mjs';
const deg=b=>Math.atan2(b.vy,Math.hypot(b.vx,b.vz))*180/Math.PI;
// distance from the ball centre to the rim rod's centre line (a torus of radius RIM_R + rod radius)
const ROD=.008,RING=RIM_R+ROD;
const rodGap=b=>{const r=Math.hypot(b.x-HOOP.x,b.z-HOOP.z);return Math.hypot(r-RING,b.y-HOOP.y)-ROD-BALL_RADIUS;};
function fly(b,sec=2.2){const out={rim:0,board:0,score:false,minGap:9,topTime:0};const h=1/240;
 for(let t=0;t<sec;t+=h){const e=stepBall(b,h);out.rim+=e.rim;out.board+=e.board;out.score||=e.score;out.minGap=Math.min(out.minGap,rodGap(b));if(b.y<1.2&&Math.hypot(b.x-HOOP.x,b.z-HOOP.z)<.6)out.under=true;
  const rr=Math.hypot(b.x-HOOP.x,b.z-HOOP.z);if(b.y>HOOP.y&&b.y<HOOP.y+BALL_RADIUS+.1&&Math.abs(rr-RING)<.1&&Math.hypot(b.vx,b.vz)<.3)out.topTime+=h;else out.topTime=Math.max(out.topTime,0);
  out.hover=Math.max(out.hover||0,out.topTime);if(!(b.y>HOOP.y&&b.y<HOOP.y+BALL_RADIUS+.1&&Math.abs(rr-RING)<.1&&Math.hypot(b.vx,b.vz)<.3))out.topTime=0;}
 out.topTime=out.hover||0;
 return out;}
test('regulation sizes: rim 0.2286 m radius, ball 0.12 m radius',()=>{
 assert.equal(RIM_R,.2286);assert.equal(BALL_RADIUS,.12);
});
test('jump shots from 3.2 m out leave the hand at 45-52 degrees with backspin; flight time matches the angle',()=>{
 for(const range of [3.2,4,6.75,8,9.4]){
  const a=shotAngle(range,.6);assert.ok(a>=45&&a<=52,range+':'+a);
  const start={x:0,y:2.45,z:HOOP.z+range},b=launchBall(start,HOOP,.9,{deg:a});
  assert.ok(Math.abs(deg(b)-a)<1e-6,range+' launch '+deg(b));
  assert.ok(Math.abs(b.t0-arcTime(start,HOOP,a))<1e-9);
  // backspin: for a shot travelling -z the spin axis is +x (top of the ball moves back toward the shooter)
  assert.ok(b.wx>10&&Math.abs(b.wz)<1e-9,'spin '+b.wx);
 }
});
test('a short floater gets a higher arc (still at most 60 deg) so it drops in rather than rising into the rim',()=>{
 for(const range of [1,1.6,2.2]){const a=shotAngle(range,.65);assert.ok(a>52&&a<=60,range+':'+a);}
});
test('a centred jumper swishes: no rim or glass touch, drops through the net',()=>{
 for(const range of [1.4,2,3,4.5,6.75,8]){
  const b=launchBall({x:0,y:2.4,z:HOOP.z+range},HOOP,.9,{deg:shotAngle(range,HOOP.y-2.4)}),r=fly(b);
  assert.ok(r.score,'score '+range);assert.equal(r.rim,0);assert.equal(r.board,0);
  assert.ok(r.under,'drops straight down under the rim');
 }
});
test('rim contact never lets the ball pass through the rod, and off-centre shots that clip the rim stay out',()=>{
 let outs=0,ins=0;
 for(const off of [-.3,-.26,-.22,-.18,.18,.22,.26,.3])for(const side of [0,1]){
  const end=side?{x:HOOP.x+off,y:HOOP.y,z:HOOP.z}:{x:HOOP.x,y:HOOP.y,z:HOOP.z+off};
  const b=launchBall({x:0,y:2.4,z:HOOP.z+5},end,.9,{deg:48}),r=fly(b,3);
  assert.ok(r.minGap>-.003,'penetrated '+off+' '+side+' '+r.minGap);
  if(Math.abs(off)>=.26)assert.ok(r.rim>0,'contact '+off);
  r.score?ins++:outs++;
  assert.ok(r.topTime<.5,'hovering on the rim '+off+' '+r.topTime);
 }
 assert.ok(outs>=6&&ins>=1,'mix of rim-outs and rattle-ins '+outs+'/'+ins);
});
test('a ball dropped onto the top of the rod rolls off instead of balancing there',()=>{
 for(const a of [0,1.3,2.6]){
  const b={x:HOOP.x+Math.sin(a)*RING,y:HOOP.y+.6,z:HOOP.z+Math.cos(a)*RING,vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,t:0,scored:false};
  const r=fly(b,2.5);assert.ok(b.y<2.2,'still up at '+b.y.toFixed(2));assert.ok(r.topTime<.5,'hover '+r.topTime);assert.ok(r.minGap>-.003);
 }
});
test('the shot clip only moves forward through the release and holds the ball until the release frame',()=>{
 const ev={rel:.70,start:0};
 for(const [rt,relAt] of [[.5,.3],[.5,.5],[.5,.72],[.55,.12]]){
  const st={},act={kind:'jumper',age:0,released:false,releaseTime:rt};let prev=-1,t=0,firstFree=null;
  for(;t<relAt;t+=1/60){act.age=t;const s=shotScrub(st,act,ev,1/60);assert.ok(s>=prev-1e-9);prev=s;assert.ok(st.hold);}
  const rel={kind:'jumper',age:0,released:true,releaseTime:relAt};
  for(let k=0;k<60;k++){rel.age=k/60;const s=shotScrub(st,rel,ev,1/60);assert.ok(s>=prev-1e-9,'clip went back '+prev+'->'+s);
   assert.ok(s-prev<3.2/60+1e-9,'clip jumped '+(s-prev));prev=s;if(!st.hold&&firstFree==null)firstFree=s;}
  assert.ok(firstFree>=ev.rel-1e-9&&firstFree<ev.rel+3.2/60,'ball let go at the release frame '+firstFree);
 }
});
test('the shot starts at the fixed-step release pose',()=>{
 const g=newGame('drop',false,()=>.5);callScreen(g);for(let i=0;i<2.55/STEP;i++)tick(g,STEP);
 shootingDown(g);for(let i=0;i<g.charge.look.target/STEP;i++)tick(g,STEP);
 const sim=ballAt(g);
 shootingUp(g);const b=g.flight.body;
 assert.ok(Math.hypot(b.x-sim.x,b.y-sim.y,b.z-sim.z)<1e-9,'launch from the simulation pose');
 const a=deg(b),d=Math.hypot(HOOP.x-b.x,HOOP.z-b.z);assert.ok(Math.abs(a-shotAngle(d,HOOP.y-b.y))<1e-6&&(d<3.2||a>=45&&a<=52.01),'launch angle '+a+' at '+d);assert.ok(Math.hypot(b.wx,b.wz)>10,'backspin');

});
test('subframe action copies must not restart the release animation',()=>{
 const ev={start:0,rel:.70},ordinary={},subframes={};
 const hold={kind:'pull-up',age:.18,released:false,releaseTime:.55};
 shotScrub(ordinary,hold,ev);shotScrub(subframes,hold,ev);
 const source={kind:'pull-up',age:0,released:true};
 for(let i=0;i<50;i++){
  source.age=i/120;
  assert.equal(shotScrub(subframes,{...source,sourceAction:source},ev),shotScrub(ordinary,source,ev));
  assert.equal(subframes.hold,ordinary.hold);
 }
});
