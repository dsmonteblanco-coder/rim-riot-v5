import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from '../dist/vendor/three.module.min.js';
import {steadyCamera,STEADY,PITCH_DEG} from '../dist/steady-camera.mjs';
import {controlBounds,courtReadableTarget,followCourtReadable} from '../dist/court-readable.mjs';
import {COURT_MIRROR} from '../dist/ball-physics.mjs';

const point=(x,y,rx=.013,ry=.024,weight=1,rim=false)=>({x,y,rx,ry,weight,rim});
const inside=(p,b,d={x:0,y:0})=>p.x+d.x>b.l-p.rx&&p.x+d.x<b.r+p.rx&&p.y+d.y>b.t-p.ry&&p.y+d.y<b.b+p.ry;
const obscured=(pts,rects,d)=>pts.filter(p=>rects.some(b=>inside(p,b,d))).length;
function boxes(width,height,defense=false){
 const off=height<=330?.82:1;
 const shapes=defense?[[12,12,92,92],[114,18,70,70],[108,108,64,64]]:
  [[12,12,92,92],[114,18,70,70],[198,24,58,58],[18,118,64,64],[108,108,54,54],[18,200,52,44]];
 const r=(left,top,w,h)=>({left,top,right:left+w,bottom:top+h,width:w,height:h});
 return controlBounds(r(0,0,width,height),shapes.map(([x,y,w,h])=>r(width-4-(x+w)*off,height-3-(y+h)*off,w*off,h*off)));
}
test('normalize controls in actual canvas coordinates, discard hidden and entirely off-court items',()=>{
 const city={left:5,top:20,width:800,height:400,right:805,bottom:420};
 assert.deepEqual(controlBounds(city,[
  {left:405,top:220,width:80,height:40,right:485,bottom:260},
  {left:12,right:12,top:12,bottom:12,width:0,height:0},
  {left:900,right:950,top:50,bottom:90,width:50,height:40}
 ]),[{l:.5,r:.6,t:.5,b:.6}]);
});
test('a near-side drive under Dunk and Pass clears the runner and nearest defender without losing the rim',()=>{
 const subjects=[point(.751,.80),point(.741,.71),point(.72,.61),point(.71,.78),point(.69,.69),point(.741,.74,.009,.021,1.25)];
 const hoop=[point(.862,.31,0,0,0,true),point(.862,.23,0,0,0,true)];
 const rects=boxes(874,402);
 assert.ok(obscured(subjects,rects)>0);
 const target=courtReadableTarget(subjects,hoop,rects);
 assert.equal(obscured(subjects,rects,target),0);
 assert.ok(hoop.every(a=>a.x+target.x>.04&&a.x+target.x<.96&&a.y+target.y>.04&&a.y+target.y<.98));
});
test('corrected CSS coordinates match the real Three.js projection without altering the rail',()=>{
 for(const [w,h,team] of [[874,402,0],[740,325,0],[874,402,1],[740,325,1]]){
  const p={x:5.7,y:1,z:team?COURT_MIRROR+1.9:-1.9,vz:0};
  const defender={x:5.02,y:1,z:p.z+(team?.41:-.41)};
  const g={mode:team?'match defense':'live',team,handler:0,players:[p,defender],match:{}};
  const ball={x:p.x+.15,y:1.10,z:p.z+(team?.45:-.45)};
  let frame=null;
  for(let i=0;i<210;i++)frame=steadyCamera(frame,g,ball,1/60,w/h);
  const cam=new PerspectiveCamera(49,w/h,.1,60);
  cam.position.set(frame.eye.x,frame.eye.y,frame.eye.z);
  cam.lookAt(frame.look.x,frame.look.y,frame.look.z);cam.updateMatrixWorld();
  const src=[[ball.x,ball.y,ball.z],[p.x,.07,p.z],[p.x,.95,p.z],[p.x,1.84,p.z],[defender.x,.07,defender.z],[defender.x,1.84,defender.z]];
  const project=([x,y,z])=>{const p=new Vector3(x,y,z).project(cam);return point(.5+p.x/2,.5-p.y/2);};
  const subjects=src.map(project),rimZ=team?COURT_MIRROR+5.25:-5.25;
  const hoop=[3.05,3.7].map(y=>({...project([0,y,rimZ]),rim:true}));
  const target=courtReadableTarget(subjects,hoop,boxes(w,h,!!team));
  assert.ok(obscured(subjects,boxes(w,h,!!team),target)<=obscured(subjects,boxes(w,h,!!team)),JSON.stringify({w,h,team,subjects,target}));
  const direction=cam.getWorldDirection(new Vector3());
  cam.setViewOffset(w/h,1,-target.x*w/h,-target.y,w/h,1);
  const after=src.map(project);
  for(const [i,a] of after.entries()){
   assert.ok(Math.abs(a.x-subjects[i].x-target.x)<1e-12);
   assert.ok(Math.abs(a.y-subjects[i].y-target.y)<1e-12);
  }
  assert.ok(Math.abs(cam.position.distanceTo(new Vector3(frame.look.x,frame.look.y,frame.look.z))-STEADY.dist)<1e-9);
  assert.ok(direction.distanceTo(cam.getWorldDirection(new Vector3()))<1e-12);
  assert.ok(PITCH_DEG>=22&&PITCH_DEG<=28);
 }
});
test('no movement when clear; entry and return are gradual',()=>{
 const rects=boxes(740,325);
 assert.deepEqual(courtReadableTarget([point(.48,.55)],[],rects),{x:0,y:0});
 let old={x:0,y:0};
 for(let i=0;i<75;i++){
  const next=followCourtReadable(old,{x:-.12,y:-.11},1/60);
  assert.ok(Math.abs(next.x-old.x)<=.70/60+1e-8);old=next;
 }
 assert.ok(Math.abs(old.x+.12)<.001);
 const next=followCourtReadable(old,{x:0,y:0},1/60);
 assert.ok(next.x>old.x&&next.x<-.1);
});
test('wide 2.56:1 iPhone frame clears the hand/foot samples measured from the Lane playtest',()=>{
 // Screenshot is scaled to 1050px; canvas begins below the browser bar.
 const rect=(l,t,r,b)=>({left:l,top:t,right:r,bottom:b,width:r-l,height:b-t});
 const rects=controlBounds(rect(0,72,1050,482),[
  rect(666,357,733,425),rect(750,350,832,434),rect(847,331,956,439),
  rect(775,259,840,325),rect(870,236,948,314),rect(885,163,950,215),rect(88,335,197,443)
 ]);
 const p=(x,y,rx=.012,ry=.02,w=1,rim=false)=>point(x/1050,(y-72)/410,rx,ry,w,rim);
 const subjects=[p(778,425),p(766,447),p(769,479),p(631,401),p(617,424),p(611,462),p(742,432,.009,.021,1.25)];
 const hoop=[p(692,181,0,0,0,true),p(705,140,0,0,0,true)];
 const target=courtReadableTarget(subjects,hoop,rects);
 assert.ok(obscured(subjects,rects)>=2);
 assert.equal(obscured(subjects,rects,target),0,JSON.stringify(target));
 assert.ok(hoop.every(q=>q.x+target.x>.04&&q.x+target.x<.96&&q.y+target.y>.065));
});

test('the contact-finishing rim and ball clear a phone scoreboard and the player cue',()=>{
 const overlay=[{l:.33,r:.68,t:.04,b:.25},{l:.40,r:.66,t:.275,b:.37},{l:.81,r:.98,t:.61,b:.92}];
 const rim={x:.635,y:.21,rx:.016,ry:.022,weight:2.8,rim:true};
 const ball={x:.61,y:.34,rx:.010,ry:.025,weight:1.25};
 const player={x:.60,y:.48,rx:.022,ry:.028,weight:1};
 const shift=courtReadableTarget([rim,ball,player],[rim],overlay,{x:0,y:0});
 for(const a of [rim,ball]){
  const x=a.x+shift.x,y=a.y+shift.y;
  assert.ok(!overlay.some(b=>x+a.rx>b.l&&x-a.rx<b.r&&y+a.ry>b.t&&y-a.ry<b.b),JSON.stringify({a,shift}));
 }
});
