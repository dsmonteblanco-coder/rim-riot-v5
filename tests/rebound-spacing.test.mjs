import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reboundRoles,reboundDestination} from '../dist/rebound-spacing.mjs';
test('a rebound has two pursuers and three outlets per team, without a swarm',()=>{
 const point={x:.2,z:-3.85},rim={x:0,z:-5.25},players=Array.from({length:10},(_,i)=>({x:(i%5-2)*.62,z:-3+i*.27}));
 const roles=reboundRoles(null,players,point,1,0,0);
 const aims=players.map((p,i)=>reboundDestination(roles,p,i,point,rim));
 for(const t of [0,1]){
  const five=aims.slice(t*5,t*5+5);
  assert.equal(five.filter(a=>a.crash).length,2);
  assert.equal(five.filter(a=>a.x===point.x&&a.z===point.z).length,1);
  for(const a of five.filter(a=>!a.crash))assert.ok(Math.hypot(a.x-point.x,a.z-point.z)>4);
 }
 assert.equal(reboundRoles(roles,players,{x:.33,z:-3.8},1.1,0,0),roles);
 assert.notEqual(reboundRoles(roles,players,{x:2.6,z:-3.8},1.1,0,0),roles);
});
test('outlets and second crashers do not reverse when crossing their target mid-rebound',()=>{
 const point={x:0,z:-4.5},rim={x:0,z:-5.25};
 const players=Array.from({length:10},(_,i)=>({x:.01,z:-4+i%5}));
 const roles=reboundRoles(null,players,point,1,0,0);
 for(let i=0;i<10;i++){
  assert.equal(reboundDestination(roles,players[i],i,point,rim).x,
   reboundDestination(roles,{...players[i],x:-.01},i,point,rim).x);
 }
 for(let team=0;team<2;team++){
  const outlets=players.slice(team*5,team*5+5).map((p,k)=>reboundDestination(roles,p,team*5+k,point,rim)).filter(p=>!p.crash);
  assert.ok(outlets.some(p=>p.x<0)&&outlets.some(p=>p.x>0));
 }
});
