import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindHoldEnd} from '../dist/touch-layout.mjs';

const pointer=(target,type,id)=>{
 const event=new Event(type,{bubbles:true});
 Object.defineProperty(event,'pointerId',{value:id});
 target.dispatchEvent(event);
};
const setup=()=>{
 const host=new EventTarget(), button=new EventTarget();
 let held=8;
 const finished=[];
 bindHoldEnd(host,button,()=>held,(id,release)=>{finished.push([id,release]);held=null;});
 return {host,button,finished};
};
test('off-button up survives failed capture and does not release twice',()=>{
 const {host,button,finished}=setup();
 pointer(host,'pointerup',7); // another thumb is still steering
 assert.deepEqual(finished,[]);
 pointer(host,'pointerup',8); // target is court, not the button
 pointer(button,'lostpointercapture',8); // implicit release cleanup
 assert.deepEqual(finished,[[8,true]]);
});
test('global pointercancel abandons a hold without committing a shot',()=>{
 const {host,button,finished}=setup();
 pointer(host,'pointercancel',8);
 pointer(button,'lostpointercapture',8);
 pointer(host,'pointerup',8);
 assert.deepEqual(finished,[[8,false]]);
});
test('lost capture on the button still cancels when outside-window release is not observable',()=>{
 const {host,button,finished}=setup();
 pointer(button,'lostpointercapture',8);
 pointer(host,'pointerup',8);
 assert.deepEqual(finished,[[8,false]]);
});
