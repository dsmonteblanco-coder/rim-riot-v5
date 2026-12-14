import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createConnectedShorts} from '../dist/connected-shorts.mjs';
const V=(x,y,z)=>new T.Vector3(x,y,z);
const neutral=[[V(-.132,.958,0),V(-.149,.51,.09)],[V(.132,.958,0),V(.149,.51,.09)]];
test('shorts have one connected surface with exactly one waist opening and two hems',()=>{
 const s=createConnectedShorts(new T.Group());
 const g=s.mesh.geometry,tri=g.index.array,points=g.attributes.position.count;
 const edges=new Map(),all=Array.from({length:points},()=>new Set()),shell=new Map();
 const link=(a,b)=>{
  const key=a<b?a+'-'+b:b+'-'+a;
  const prev=edges.get(key)??{a,b,n:0};prev.n++;edges.set(key,prev);
  all[a].add(b);all[b].add(a);
 };
 for(let i=0;i<tri.length;i+=3){const [a,b,c]=tri.slice(i,i+3);assert.ok(a!==b&&b!==c&&a!==c);link(a,b);link(b,c);link(c,a);}
 for(const {a,b,n} of edges.values()){
  assert.ok(n===1||n===2,'nonmanifold edge');
  if(n===1){if(!shell.has(a))shell.set(a,[]);if(!shell.has(b))shell.set(b,[]);shell.get(a).push(b);shell.get(b).push(a);}
 }
 const connected=(graph,values)=>{
  let count=0;const seen=new Set();
  for(const i of values){if(seen.has(i))continue;const todo=[i];count++;
   while(todo.length){const j=todo.pop();if(seen.has(j))continue;seen.add(j);todo.push(...graph.get(j));}
  }
  return count;
 };
 assert.equal(connected(new Map(all.map((v,i)=>[i,v])),all.keys()),1);
 assert.ok([...shell.values()].every(l=>l.length===2));
 assert.equal(connected(shell,shell.keys()),3);
});
test('welded waistband stays continuous during a high knee and divergent thigh angles',()=>{
 const s=createConnectedShorts(new T.Group()),g=s.mesh.geometry;
 s.pose(V(0,.997,0),new T.Quaternion(),neutral);
 const pos=g.attributes.position,before=pos.array.slice();
 const high=[[neutral[0][0],V(-.21,.802,.42)],[neutral[1][0],V(.24,.57,-.19)]];
 s.pose(V(0,.997,0),new T.Quaternion(),high);
 let changed=0;
 for(let i=0;i<pos.count;i++){
  assert.ok(Number.isFinite(pos.getX(i))&&Number.isFinite(g.attributes.normal.getX(i)));
  changed=Math.max(changed,Math.abs(pos.getZ(i)-before[i*3+2]));
 }
 assert.ok(changed>.20);
 const tri=g.index.array;let min=1,max=0;
 for(let i=0;i<tri.length;i+=3){
  const a=V().fromBufferAttribute(pos,tri[i]),b=V().fromBufferAttribute(pos,tri[i+1]),c=V().fromBufferAttribute(pos,tri[i+2]);
  const area=b.sub(a).cross(c.sub(a)).length()/2;min=Math.min(min,area);max=Math.max(max,area);
 }
 assert.ok(min>1e-6&&max<.033,{min,max});
});
