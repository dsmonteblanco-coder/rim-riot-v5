import {test} from 'node:test';
import assert from 'node:assert/strict';
import {solvePlayerContacts,supportRadius,contactMotion,settleContact,contactPose} from '../dist/player-contact.mjs';
import {STEP,newGame,startMatch,tick} from '../dist/rules.mjs';
const p=(x,z,vx,vz,jersey,braced=false,jump=0)=>({x,z,vx,vz,face:Math.PI*.5,jersey,braced,jump});
const solve=players=>solvePlayerContacts(players,STEP,13.98,0);
test('a chest absorbs the driver’s closing momentum but preserves the ability to go around',()=>{
 const driver=p(-.238,0,3.4,1.25,0),big=p(.238,0,0,0,6,true);
 solve([driver,big]);
 assert.ok(driver.vx<2.10&&big.vx>.1);
 assert.equal(driver.vz,1.25);assert.equal(big.vz,0);
 assert.ok(driver.contact.x<0&&big.contact.x>0);
 assert.ok(driver.contact.load>big.contact.load);
 const lean=contactPose(driver.contact,driver.face,true,false);
 assert.ok(lean.depth<-.025&&lean.dip>.023);
});
test('body response works for both teams, including matched and off-ball contacts',()=>{
 const driver=p(-.239,0,3.9,0,5),helper=p(.239,0,0,0,1,true);
 solve([helper,driver]);
 assert.ok(driver.vx<3);assert.ok(helper.vx>.3&&driver.contact.x<0);
 const a=p(1,2,1.5,0,7),b=p(1.48,2,-1.2,0,8);
 solve([a,b]);assert.ok(a.vx<1&&b.vx>-.55);
});
test('grazing contact leaves tangential stride intact; separated bodies and high jumps do not push',()=>{
 const a=p(-.24,0,0,4,0),b=p(.24,0,0,0,6,true);
 solve([a,b]);assert.equal(a.vz,4);assert.equal(b.vx,0);
 const c=p(-.13,0,4,0,0,false,.93),d=p(.13,0,0,0,6,true);
 solve([c,d]);assert.equal(c.vx,4);assert.equal(d.x,.13);
});
test('a gather cannot drive through a bump and weight settles after contact',()=>{
 const a=p(-.238,0,3.4,0,0),b=p(.238,0,0,0,6,true);
 solve([a,b]);
 const [x,z]=contactMotion(a,.045,.018);
 assert.ok(x<.036);assert.equal(z,.018);
 const t=a.contact.load;for(let i=0;i<80;i++)settleContact(a,STEP);
 assert.ok((a.contact?.load??0)<.01&&t>.1);
});
test('5-on-5 hit against a defender changes speed and creates pose load in the actual match',()=>{
 const g=startMatch(newGame());
 Object.assign(g.players[0],p(0,-1.75,0,-4.3,0),{face:Math.PI});
 Object.assign(g.players[5],p(0,-2.30,0,0,5,true),{face:0});
 const input={x:0,z:-1,boost:true};
 for(let i=0;i<12;i++)tick(g,STEP,input);
 assert.ok(g.players[0].contact?.load>.08);
 assert.ok(g.players[0].z>g.players[5].z+.32);
 assert.ok(g.players[0].vz> -3.6);
});

test('defender commits a step on a feint, then reads the change instead of mirroring input instantly',async()=>{
 const {readMatchup}=await import('../dist/player-contact.mjs');
 const defender=p(0,1,0,0,5,true),driver=p(.10,0,2.6,0,0);
 assert.equal(readMatchup(defender,driver,0,true).x,.10);
 driver.x=.09;driver.vx=-2.65;
 const early=readMatchup(defender,driver,.064,true);
 assert.ok(early.x>.20);
 const reacted=readMatchup(defender,driver,.128,true);
 assert.equal(reacted.x,.09);
 assert.ok(readMatchup(defender,driver,.193,true).x<0);
});
test('a visible shoulder turn and knee load follow contact in the actual pose solver',async()=>{
 const T=await import('../dist/vendor/three.module.min.js');
 const {poseAthlete}=await import('../dist/athlete.mjs');
 const {ballAt}=await import('../dist/rules.mjs');
 const group=()=>new T.Group();
 function rig(){return {hero:true,root:group(),head:group(),chest:group(),pelvisMesh:group(),
  profile:{width:1,height:1},shadow:{position:new T.Vector3(),material:{}},
  legs:[0,1].map(()=>({boot:group(),short(){}})),arms:[0,1].map(()=>({delt:group(),hand:group()})),
  skin:{mesh:{visible:true},poseCore(){},poseLimb(){}}};}
 const g=startMatch(newGame()),p=g.players[0],a=rig(),b=rig();
 Object.assign(p,{x:0,z:0,vx:0,vz:0,face:0,contact:null});
 poseAthlete(a,p,g,0,1/60,ballAt);
 p.contact={x:.63,z:-.28,load:.81};
 poseAthlete(b,p,g,0,1/60,ballAt);
 assert.ok(b.chest.position.y<a.chest.position.y-.044);
 assert.ok(b.chest.rotation.z<a.chest.rotation.z-.10);
 assert.ok(b.chest.position.x>a.chest.position.x+.038);
});

test('a brief diagonal stick input can clear a braced defender on either side, but a straight drive cannot',()=>{
 function drive(direction,offset=0){
  const g=startMatch(newGame('drop',false,()=>.49)),a=g.players[0],b=g.players[5];
  Object.assign(a,{x:0,z:7,vx:0,vz:-4.3,face:Math.PI});
  Object.assign(b,{x:offset,z:6.45,vx:0,vz:0,face:0,braced:true});
  let clear=null,minGap=Infinity;
  for(let i=0;i<240;i++){
   tick(g,STEP,{x:g.time>=.20&&g.time<.45?direction:0,z:-1,boost:true});
   if(b.z-a.z>.15)clear??=g.time;
   minGap=Math.min(minGap,Math.hypot(a.x-b.x,a.z-b.z));
  }
  return {clear,minGap,g,a,b};
 }
 for(const dir of [-.30,.30]){
  const r=drive(dir);
  assert.ok(r.clear<1.05&&r.minGap>.39,JSON.stringify({clear:r.clear,minGap:r.minGap}));
 }
 assert.equal(drive(0).clear,null);
 assert.ok(drive(.20,.04).clear<1.92);
 const {g,a,b}=drive(0);
 const away=Math.sign(a.z-b.z);
 for(let i=0;i<24;i++)tick(g,STEP,{x:0,z:away,boost:false});
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.62,'retreat away from contact');
});
test('sideline cannot eat separation and hold two players inside one another',()=>{
 const outside=p(7.04,0,0,0,0),inside=p(6.81,0,0,0,6,true);
 solve([outside,inside]);
 assert.equal(outside.x,7.04);
 assert.ok(inside.x<6.755);
});

test('a small deliberate cut gets off the defender’s shoulder before the second second',()=>{
 for(const sign of [-1,1]){
  const g=startMatch(newGame('drop',false,()=>.49));
  const a=g.players[0],b=g.players[5];
  Object.assign(a,{x:0,z:7,vx:0,vz:-4.3,face:Math.PI});
  Object.assign(b,{x:.04*sign,z:6.45,vx:0,vz:0,face:0,braced:true});
  let clear=null,edgeTime=0;
  for(let i=0;i<240;i++){
   const cut=g.time>=.22&&g.time<.53;
   tick(g,STEP,{thumb:true,boost:true,x:cut?.20*sign:0,z:-1});
   if(g.time>.22&&Math.hypot(a.x-b.x,a.z-b.z)<.64)edgeTime+=STEP;
   if(b.z-a.z>.15)clear??=g.time;
  }
  assert.ok(clear!==null&&clear<1.2&&edgeTime<1.15&&a.x*sign>.65,JSON.stringify({sign,clear,edgeTime,x:a.x}));
 }
});
test('the ball handler can back out after staying between two defenders',()=>{
 const g=startMatch(newGame('drop',false,()=>.49)),[a]=g.players;
 Object.assign(a,{x:0,z:7,vx:0,vz:-4.3,face:Math.PI});
 Object.assign(g.players[5],{x:.04,z:6.45,vx:0,vz:0,face:0,braced:true});
 Object.assign(g.players[6],{x:.52,z:6.66,vx:0,vz:0,face:0,braced:true});
 for(let i=0;i<74;i++)tick(g,STEP,{x:0,z:-1,boost:true,thumb:true});
 const start=a.z;
 for(let i=0;i<38;i++){
  tick(g,STEP,{x:-.18,z:.7,boost:true,thumb:true});
  if(i===19)assert.ok(Math.min(...g.players.slice(5).map(p=>Math.hypot(a.x-p.x,a.z-p.z)))>.78);
 }
 assert.ok(a.z>start+.40);
 assert.ok(Math.min(...g.players.slice(5).map(p=>Math.hypot(a.x-p.x,a.z-p.z)))>.81);
});

test('a deep corner overlap clears in one tick without a velocity kick',()=>{
 const far=13.98;
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const corner=sz===1?far+6.10:-6.10;
  const a=p(sx*7.04,corner,0,0,0);
  const b=p(sx*7.000,corner-sz*.030,0,0,6,true);
  a.face=b.face=Math.atan2(sx*.8,sz*.6);
  solvePlayerContacts([a,b],STEP,far,0);
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
  const overlap=supportRadius(a,dx/d,dz/d)+supportRadius(b,dx/d,dz/d)-d;
  assert.ok(overlap<=.02001,`residual body overlap ${overlap.toFixed(4)} m at corner ${sx},${sz}`);
  assert.equal(a.x,sx*7.04);assert.equal(a.z,corner);
  assert.deepEqual([a.vx,a.vz,b.vx,b.vz],[0,0,0,0]);
 }
});
