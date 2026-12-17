export function newGameClock(seconds=180){
 const regulation=Number.isFinite(seconds)&&seconds>0?seconds:180;
 return {n:1,left:regulation,regulation,ot:regulation===720?300:60,horn:false,opening:null,lines:[]};
}
export const periodLabel=n=>n<=4?'Q'+n:n===5?'OT':'OT'+(n-4);
export function clockLabel(left){
 const t=Math.max(0,left);
 if(t<60)return (Math.ceil(t*10-1e-7)/10).toFixed(1).padStart(4,'0');
 const whole=Math.ceil(t-1e-7);
 return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0');
}
export function lateStop(c){return c.left<=(c.n>=4?120:60);}
// Stop time at the whistle; the shot can still resolve for an and-one.
export function clockRuns(g){
 if(!g.period||g.period.horn||g.match?.freeThrows||g.match?.pendingFoul||g.match?.deadRebound||g.mode==='tip'||g.mode==='period break'||g.mode==='over')return false;
 if(g.mode==='inbound')return ['Made basket','Made free throw'].includes(g.match?.inbound?.reason)&&!lateStop(g.period);
 if(g.flight?.scored&&lateStop(g.period))return false;
 return true;
}
export function advanceGameClock(g,dt){
 if(!clockRuns(g))return false;
 const c=g.period;c.left=Math.max(0,c.left-dt);
 if(c.left>1e-8)return false;
 c.left=0;c.horn=true;
 return true;
}
export function restartPeriod(c,score){
 c.lines.push({number:c.n,score:score.slice()});
 if(c.n>=4&&score[0]!==score[1])return 'final';
 if(c.n>=4)return 'overtime';
 return c.n===2?'halftime':'quarter';
}
export function stepPeriod(c){
 c.n++;c.left=c.n>4?c.ot:c.regulation;c.horn=false;return c.n;
}
