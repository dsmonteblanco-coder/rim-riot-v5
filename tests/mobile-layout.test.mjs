import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {touchLayout,actionDock,dockOcclusion} from '../dist/touch-layout.mjs';
test('the only on-court action buttons are the requested touch inputs',()=>{
 const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 const area=html.match(/id="actions"[\s\S]+?<\/div>\s*<div id="meter"/)[0]; // round 3: the v2 SWIPE zone is a <div> inside the dock, so stop at the meter instead
 assert.deepEqual([...area.matchAll(/<button id="([^"]+)"/g)].map(m=>m[1]),
  ['sprint','pass','finish','dribbleMove','steal','shot']);
});
test('offense, defense and loose ball use the same primary button without extras',()=>{
 assert.deepEqual(touchLayout(0,'live'),{side:'offense',finish:true,dribble:true,steal:false,
  stealDisabled:true,primary:'SHOOT',hint:'HOLD · RELEASE',label:'Hold and release to shoot'});
 const defend=touchLayout(1,'defend');
 assert.ok(defend.steal&&!defend.stealDisabled&&!defend.finish&&!defend.dribble);
 assert.equal(defend.primary,'BLOCK');
 const loose=touchLayout(0,'rebound');
 assert.equal(loose.primary,'BLOCK');assert.equal(loose.stealDisabled,true);
 assert.equal(touchLayout(0,'live').primary,'SHOOT');
});

test('action dock stays visible across the toss, inbound, rebound and both free-throw sequences',()=>{
 const read=(mode,extras={})=>actionDock({playing:true,movie:false,team:0,mode,match:true,...extras});
 for(const mode of ['tip','inbound','rebound','team pass','shot','live','match defense'])assert.ok(read(mode).visible);
 for(const team of [0,1]){
  for(const phase of ['free throw setup','free throw flight','free throw']){
   const dock=read(phase,{freeThrowTeam:team});
   assert.ok(dock.visible&&!dock.stick&&dock.sprintDisabled&&dock.stealDisabled);
   assert.equal(dock.shotDisabled,team===1||phase!=='free throw');
  }
 }
 assert.ok(read('tip').shotDisabled&&read('inbound').sprintDisabled);
 assert.ok(!read('live').shotDisabled&&!read('live').passDisabled);
 assert.ok(read('live',{pivot:true}).finishDisabled&&!read('live',{pivot:true}).shotDisabled);
 assert.ok(!read('live',{playing:false}).visible&&!read('live',{movie:true}).visible);
});
test('the action dock avoids browser chrome without altering the stick',()=>{
 const rect={right:844,bottom:390};
 assert.deepEqual(dockOcclusion(rect,{width:828,height:320,offsetTop:10,offsetLeft:6,scale:1}),{bottom:60,right:10});
 assert.deepEqual(dockOcclusion(rect,{width:844,height:390,scale:1}),{bottom:0,right:0});
 assert.deepEqual(dockOcclusion(rect,{width:420,height:200,scale:2}),{bottom:0,right:0});
});
