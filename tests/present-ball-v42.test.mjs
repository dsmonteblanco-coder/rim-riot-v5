import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spinFromTravel,bodySpinStep,netImpulse,updateNet} from '../dist/ball-presentation.mjs';

test('the ball visibly rolls with the court direction and flips to backspin only on a shot',()=>{
 const from={x:0,y:.123,z:0},to={x:.027,y:.14,z:0};
 assert.ok(spinFromTravel(from,to,1/60,false).z<0);
 assert.ok(spinFromTravel(from,to,1/60,true).z>0);
 assert.deepEqual(spinFromTravel(from,{...to,z:4},1/60,false),{x:0,y:0,z:0});
});
test('the spin in a collision uses all three court axes and matches across refresh rates',()=>{
 const body={wx:4,wy:3,wz:-2};
 assert.deepEqual(bodySpinStep(body,1/60),{x:4/60,y:3/60,z:-2/60});
 for(const hz of [30,60,120]){
  const a=bodySpinStep(body,1/hz);
  assert.ok(Math.abs(a.x*hz-4)+Math.abs(a.y*hz-3)+Math.abs(a.z*hz+2)<1e-12);
 }
 const held={x:.3,y:1.4,z:.52};
 assert.deepEqual(spinFromTravel(held,{...held,y:2},1/60,false),{x:0,y:0,z:0});
});
test('resting nets skip uploads and a made shot resets vertices only once',()=>{
 const rest=new Float32Array([0,2,0,1,3,1]),array=rest.slice();let uploads=0;
 const pos={array,count:2,setXYZ(i,x,y,z){array.set([x,y,z],i*3)},set needsUpdate(v){if(v)uploads++}};
 const net={userData:{},geometry:{attributes:{position:pos}}};
 assert.equal(updateNet(net,rest,0),false);
 assert.equal(netImpulse({scored:false,t:1,scoredAt:.8}),0);
 assert.equal(updateNet(net,rest,netImpulse({scored:true,t:1,scoredAt:.8})),true);
 assert.ok(array[1]<rest[1]);
 assert.equal(updateNet(net,rest,0),true);
 assert.equal(updateNet(net,rest,0),false);
 assert.equal(uploads,2);assert.deepEqual(array,rest);
});
