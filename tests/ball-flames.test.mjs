import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {ballFlames} from '../dist/ball-flames.mjs';
import {burningOwner,noteFieldGoal,noteFieldMiss} from '../dist/on-fire.mjs';
import {newGame,startMatch} from '../dist/rules.mjs';
test('third consecutive field goal lights the same player through dribble, pass and shot',()=>{
 const g=startMatch(newGame());
 assert.equal(burningOwner(g),null);
 for(let i=0;i<3;i++)noteFieldGoal(g,0);
 assert.equal(burningOwner(g),0);
 assert.equal(burningOwner({...g,pass:{from:0,to:2}},false),0);
 assert.equal(burningOwner({...g,handler:2,flight:{i:0}},false),0);
 assert.equal(burningOwner({...g,handler:2},false),null);
 noteFieldMiss(g,0);assert.equal(burningOwner(g),null);
});
test('free throws, inbounds, loose rebounds and dead-ball scenes do not stay lit',()=>{
 const g=startMatch(newGame());for(let i=0;i<3;i++)noteFieldGoal(g,0);
 for(const state of [{mode:'over'},{mode:'period break'},{loose:{}},{match:{inbound:{}}},{match:{freeThrows:{}}},{match:{tip:{}}}]){
  assert.equal(burningOwner({...g,...state}),null);
 }
 noteFieldGoal(g,5);assert.equal(burningOwner(g),null);
});
test('flame uses one mesh and tracks the physical ball without changing its position',()=>{
 const parent=new T.Group(),camera=new T.PerspectiveCamera(),f=ballFlames(T,parent);
 const b={x:1.5,y:3.2,z:19};
 assert.equal(parent.children.length,1);assert.equal(f.sprite.visible,false);
 f.draw(b,camera,3,true,{vx:6,vz:0},2.96);
 assert.ok(f.sprite.visible&&f.sprite.material.uniforms.burst.value>.8);
 assert.deepEqual(f.sprite.position.toArray(),[1.5,3.4050000000000002,19]);
 assert.equal(b.y,3.2);
 f.draw(b,camera,4,false,null,3);assert.equal(f.sprite.visible,false);
});
