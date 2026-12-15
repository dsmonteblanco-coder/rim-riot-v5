import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,startMatch,tick,STEP,dribbleMove,ballAt} from '../dist/rules.mjs';
import {MOVE_KINDS,swipeMove} from '../dist/dribble-moves.mjs';
const local=(p,b)=>{const dx=b.x-p.x,dz=b.z-p.z;return {side:dx*Math.cos(p.face)-dz*Math.sin(p.face),front:dx*Math.sin(p.face)+dz*Math.cos(p.face)};};
const still={x:0,z:0,boost:false};
function run(kind,input=still){
 const g=newGame(),p=g.players[0];
 for(let i=0;i<60;i++)tick(g,STEP,input);
 const h=p.hand,x0=p.x,z0=p.z,f0=p.face;
 assert.equal(dribbleMove(g,kind),true,kind);
 const path=[];
 for(let i=0;i<80;i++){tick(g,STEP,input);const b=ballAt(g);path.push({...local(p,b),y:b.y,r:Math.hypot(b.x-p.x,b.z-p.z)});}
 return {g,p,h,path,back:-((p.x-x0)*Math.sin(f0)+(p.z-z0)*Math.cos(f0))};
}
test('every dribble move starts, keeps the ball at the body and the right hand ends with it',()=>{
 for(const kind of MOVE_KINDS){
  const {p,h,path,g}=run(kind);
  for(const s of path){assert.ok(s.r<.78,kind+' ball strayed '+s.r.toFixed(2));assert.ok(s.y>.1&&s.y<1.35,kind+' ball height '+s.y);}
  const sw=['cross','btl','btb','spin'].includes(kind);
  assert.equal(p.hand,sw?-h:h,kind+' hand');
  assert.ok(kind==='cross'?g.events.includes('crossover'):g.events.includes('move '+kind));
 }
});
test('behind the back goes behind the hips; between the legs passes under them',()=>{
 const btb=run('btb').path,btl=run('btl').path,cross=run('cross').path;
 const minF=a=>Math.min(...a.map(s=>s.front));
 assert.ok(minF(btb)<-.12,'btb front '+minF(btb));
 assert.ok(minF(btl)<.08&&minF(btl)>minF(btb),'btl front '+minF(btl));
 assert.ok(minF(cross)>.15,'cross stays in front '+minF(cross));
 assert.ok(btl.some(s=>Math.abs(s.side)<.08),'btl crosses the midline');
});
test('step-back creates space backward; hesitation stutters then bursts',()=>{
 assert.ok(run('stepback').back>.45,'stepback distance');
 const g=newGame(),p=g.players[0],go={x:0,z:-1,boost:false};
 for(let i=0;i<120;i++)tick(g,STEP,go);
 const v0=Math.hypot(p.vx,p.vz);dribbleMove(g,'hesi');
 let low=9,high=0;
 for(let i=0;i<62;i++){tick(g,STEP,go);const v=Math.hypot(p.vx,p.vz);if(i<26)low=Math.min(low,v);else high=Math.max(high,v);}
 assert.ok(low<v0*.7,'stutter '+low+' vs '+v0);assert.ok(high>low+.8,'burst '+high);
});
test('a move can make a close defender stumble, but not every time',()=>{
 let beats=0;const N=60;
 for(let seed=1;seed<=N;seed++){
  let s=seed*7919;const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const g=newGame('drop',false,rng),p=g.players[0];
  for(let i=0;i<30;i++)tick(g,STEP,still);
  const d=g.players[5];Object.assign(d,{x:p.x+Math.sin(p.face)*.95,z:p.z+Math.cos(p.face)*.95,vx:0,vz:0});
  dribbleMove(g,MOVE_KINDS[seed%MOVE_KINDS.length]);
  for(let i=0;i<70;i++)tick(g,STEP,still);
  if(g.events.includes('defender stumbles')){beats++;}
 }
 assert.ok(beats>=4&&beats<=N*.55,'stumbles '+beats+'/'+N);
});
test('CPU ball handlers use a variety of moves against pressure',()=>{
 const seen=new Set();
 for(let seed=1;seed<=4;seed++){
  let s=seed*99991;const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const g=startMatch(newGame('drop',false,rng),{seconds:240});
  for(let i=0;i<240*120&&g.mode!=='over';i++){tick(g,STEP,still);for(const e of g.events.slice(-3))if(e.startsWith('move ')&&g.team===1)seen.add(e);}
 }
 assert.ok(seen.size>=3,[...seen].join(','));
});
test('swipe gestures pick the move',()=>{
 assert.equal(swipeMove(0,0,999),'cross');assert.equal(swipeMove(0,0,150),'btb');
 assert.equal(swipeMove(0,-60,0),'hesi');assert.equal(swipeMove(0,60,0),'stepback');
 assert.equal(swipeMove(-45,50,0),'btl');assert.equal(swipeMove(-150,0,0),'spin');assert.equal(swipeMove(70,8,0),'cross');
});
