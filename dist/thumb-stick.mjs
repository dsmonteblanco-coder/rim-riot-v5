const clamp=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
const idle={x:0,y:0,aimX:0,aimY:0,knobX:0,knobY:0};
export function startThumb(pointer,x,y,width){
 const oldReach=width*.37;
 return {pointer,x,y,active:false,radius:clamp(width*.32,23,38),oldReach,last:idle};
}
export function moveThumb(thumb,pointer,x,y){
 if(!thumb||thumb.pointer!==pointer)return null;
 const dx=x-thumb.x,dy=y-thumb.y,d=Math.hypot(dx,dy);
 // A narrow hysteresis band prevents the walk pose flickering when the
 // pad is almost centered. There is no event or frame-count filter.
 thumb.active=d>=(thumb.active?2.15:2.8);
 const t=thumb.active?clamp((d-2.15)/(thumb.radius-2.15)):0;
 const movement=1-(1-t)**1.48;
 // Pass aim keeps its old, more deliberate radial threshold independent
 // of the quicker movement curve.
 const aim=clamp((d/thumb.oldReach-.08)/.92);
 const ux=d>0?dx/d:0,uy=d>0?dy/d:0;
 const knob=Math.min(d,thumb.oldReach);
 return thumb.last={x:ux*movement,y:uy*movement,aimX:ux*aim,aimY:uy*aim,knobX:knob*ux,knobY:knob*uy};
}
export function sampleThumb(thumb,aim=false){
 const s=thumb?.last??idle;
 return aim?[s.aimX,s.aimY]:[s.x,s.y];
}
export const deliberatelyMoving=input=>Math.hypot(input.x,input.z)>(input.thumb?.055:.13);
