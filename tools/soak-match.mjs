import {newGame,startMatch,STEP,RIM,tick,resumePeriod,ballAt,passBest,shootingDown,shootingUp,driveFinish,dribbleMove,stealBall,switchDefender,blockShot} from '../dist/rules.mjs';
// Repeatable regulation soak through the same 120 Hz rules as Play Now.
// Run: node tools/soak-match.mjs [games] [seconds-per-quarter]
const n=Number(process.argv[2]??4), period=Number(process.argv[3]??180);
if(!Number.isInteger(n)||n<1||n>64||!Number.isFinite(period)||period<15||period>720)
 throw Error('Choose 1–64 games and 15–720 seconds per quarter.');
const frames=new Set(), evs=new Set(), problems=[];
for(let seed=1;seed<=n;seed++){
 let rand=Math.imul(seed,1103515245),old=-1,since=0,last='',longest={};const warn=[];
 const rng=()=>((rand=(Math.imul(rand,1664525)+1013904223)|0)>>>0)/4294967296;
 const g=startMatch(newGame(['drop','show','tag'][seed%3],false,rng),{seconds:period});g.motionV6=true;let k=0;
 for(;k<Math.ceil(period*14/STEP)&&g.mode!=='over';k++){
  if(g.mode==='period break'){resumePeriod(g);continue;}
  const mark=[g.mode,g.match?.inbound?.reason,g.match?.freeThrows?.left,g.period.n].join('/');
  if(mark!==last){last=mark;since=g.time;old=-1;}
  longest[g.mode]=Math.max(longest[g.mode]??0,g.time-since);
  const h=g.players[g.handler],p=g.players[g.user],anchor=g.team?{x:h.x*.96,z:h.z+.88}:RIM;
  const dx=anchor.x-p.x,dz=anchor.z-p.z,range=Math.hypot(dx,dz),input={x:0,z:0,boost:false};
  if(seed%4!==0){
   if(k%720<620){
    const angle=seed%3===0?.23*Math.sin(k*.018):.08+.20*Math.cos(k*.011);
    input.x=(Math.cos(angle)*dx+Math.sin(angle)*dz)/Math.max(1,range);
    input.z=(-Math.sin(angle)*dx+Math.cos(angle)*dz)/Math.max(1,range);
    input.boost=range>2.4&&k%240<175;
   }
   if(g.mode==='live'&&!g.charge){
    if(k%157===0&&g.clock>6)passBest(g);
    if(k%199===0&&g.clock>4&&range>2.5)dribbleMove(g);
    if(g.clock<9&&range<2.05&&(k%13===0))driveFinish(g);
    if(!g.charge&&k%25===0&&(g.clock<5||range<5.6&&k%137<25))shootingDown(g,'jumper');
   }
   if(g.mode==='match defense'&&k%45===0&&range<1.45)stealBall(g);
   if(g.mode==='match defense'&&k%240===0&&seed%2) switchDefender(g,(g.user+1)%5);
   if(g.mode==='shot'&&g.team&&k%18===0&&range<1.75)blockShot(g);
   if(g.mode==='rebound'&&k%79===0)blockShot(g);
  }
  if(g.mode==='free throw'&&k%21===0&&!g.charge&&g.match.freeThrows.team===0)shootingDown(g);
  if(g.charge?.i===g.user&&g.team===0&&g.charge.t>=g.charge.look.target&&!g.charge.autoFinish)shootingUp(g);
  const score=g.score.slice(); const before=g.period.left;
  tick(g,STEP,input);frames.add(g.mode);
  const b=ballAt(g);
  if(![b.x,b.y,b.z,g.clock,g.period.left,...g.players.flatMap(p=>[p.x,p.z,p.jump,p.vx,p.vz,p.face])].every(Number.isFinite))throw Error(JSON.stringify({seed,k,mode:g.mode,b,events:g.events.slice(-20)}));
  if(score.some((s,i)=>g.score[i]<s||g.score[i]>s+3)||g.period.left>before||g.period.left<0||g.clock<0)
   throw Error('invalid score or clock');
  if(g.time-since>9&&last.startsWith(g.mode+'/')&&old===-1&&['inbound','free throw setup','rebound'].includes(g.mode)){
   old=k;warn.push({k,time:g.time,mode:g.mode,stage:g.period.n,inbound:g.match.inbound?.reason,spot:g.match.inbound?.spot,
    target:g.match.inbound?.target,p:g.match.inbound?.passer,recv:g.match.inbound?.to,ball:b,
    players:g.players.map(({x,z})=>({x,z})),tail:g.events.slice(-18)});
  }
 }
 for(const e of g.events)evs.add(e);
 if(warn.length||g.mode!=='over')problems.push({seed,mode:g.mode,warn});
 console.log(seed,g.period.n,g.mode,g.score.join('-'),(k*STEP).toFixed(1),'inbound',longest.inbound?.toFixed(1),'rebound',longest.rebound?.toFixed(1),'FT setup',longest['free throw setup']?.toFixed(1),'issues',warn.length);
}
console.log('Modes:',[...frames].sort().join(' | '));console.log('Events:',[...evs].sort().join(' | '));console.log('Problems:',JSON.stringify(problems));
if(problems.length)process.exitCode=1;
