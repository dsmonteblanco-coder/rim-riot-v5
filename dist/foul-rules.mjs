export function newFoulLedger(){
 return {team:[0,0],late:[0,0],personal:Array(10).fill(0),last:null};
}
export function bonus(ledger,side,period){
 if(!ledger)return false;
 const threshold=period?.n>4?3:4;
 return ledger.team[side]>=threshold||ledger.late[side]>=1;
}
export function bookFoul(ledger,defender,shooter,kind,period){
 const side=defender>=5?1:0, penalty=bonus(ledger,side,period);
 ledger.team[side]++;ledger.personal[defender]++;
 if(period?.left<=120)ledger.late[side]++;
 return ledger.last={defender,shooter,kind,penalty};
}
export function newFoulPeriod(ledger){
 ledger.team=[0,0];ledger.late=[0,0];ledger.last=null;
}
export function awardedThrows(foul,wasMade,value){
 if(foul.kind==='shooting')return wasMade?1:value>=3?3:2;
 return foul.penalty?2:0;
}
export const THROW_TARGET=.64;
export const THROW_WINDOW=.091;
export function throwLook(){return {kind:'free throw',value:1,target:THROW_TARGET,width:THROW_WINDOW,range:4.57,contest:0};}
export function showShotMeter(charge){
 return !!charge&&['jumper','pull-up','free throw'].includes(charge.look.kind);
}
