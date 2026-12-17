import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three.module.min.js';
import {createGuard,demoInput,tickGuard} from '../dist/rebuild/core.mjs';
import {solvePose,GUARD_RIG} from '../dist/rebuild/pose.mjs';
import {createFigure} from '../dist/rebuild/figure.mjs';

const wire=(target,type,attrs={})=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),attrs));

test('shipped HTML entry supports half-speed replay, mirror, between-frame touch taps, and practice restart',async()=>{
 // Replace only the WebGL view. Exercise the actual main, fixed clock, rules,
 // solver, figure, UI listeners and output without claiming to test a GPU.
 const entry=new URL('../dist/rebuild/index.html',import.meta.url);
 const html=readFileSync(entry,'utf8');
 const source=html.match(/<script type="module" src="([^"]+)"/)[1];
 const courtUrl=new URL('./court.mjs',entry).href;
 const threeUrl=new URL('../dist/vendor/three.module.min.js',import.meta.url).href;
 const elements=new Map(),actions=new Map(),window=new EventTarget(),doc=new EventTarget();
 const view={draws:0,ball:null,scene:null};
 const frames=[];
 class Element extends EventTarget {
  constructor(attrs=''){super();this.hidden=/\bhidden\b/.test(attrs);this.disabled=/\bdisabled\b/.test(attrs);this.attrs={};this.textContent='';this.knob={style:{}};}
  querySelector(){return this.knob;}
  setPointerCapture(){}
  getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
  setAttribute(name,value){this.attrs[name]=value;}
 }
 for(const tag of html.match(/<[^/!][^>]+>/g)){
  const id=tag.match(/\bid="([^"]+)"/)?.[1],action=tag.match(/\bdata-action="([^"]+)"/)?.[1];
  if(id)elements.set(id,new Element(tag));
  if(action){const b=new Element(tag);b.dataset={action};actions.set(action,b);}
 }
 const $=name=>elements.get(name);
 const globals={
  document:Object.assign(doc,{getElementById:$,querySelectorAll:()=>[...actions.values()],
   createElement:()=>({getContext:()=>({fillRect(){},createRadialGradient:()=>({addColorStop(){}})})})}),
  addEventListener:window.addEventListener.bind(window),
  requestAnimationFrame:f=>(frames.push(f),frames.length),
  __rrIntegrationView:view
 };
 const before=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,value] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,writable:true,value});
 const hook=registerHooks({load(url,ctx,next){
  if(url!==courtUrl)return next(url,ctx);
  return {format:'module',shortCircuit:true,source:
   `import {Scene,Group} from ${JSON.stringify(threeUrl)};
     const v=globalThis.__rrIntegrationView;
     export function createCourt(){const scene=v.scene=new Scene();return {scene,draw(){v.draws++;}}}
     export function createBall(){return v.ball=new Group()}`};
 }});
 try{
  await import(new URL(source,entry));
  assert.equal($('watch').disabled,false);
  assert.equal($('play').disabled,false);
  assert.equal($('phase').textContent,'Ready');
  assert.equal(view.scene.children[0].name,'Mercer Ground-Up');
  let ms=100;
  const frame=()=>{
   assert.equal(frames.length,1);
   frames.shift()(ms+=1000/60);
  };
  const until=(predicate,limit,label)=>{
   for(let i=0;i<limit;i++){if(predicate())return;frame();}
   assert.fail(label+': '+$('phase').textContent+' / '+$('mode').textContent);
  };
  const click=id=>wire($(id),'click');
  click('watch');frame();
  assert.ok(view.ball.position.x<0);
  const start=view.draws;
  click('slow');
  assert.equal($('slow').attrs['aria-pressed'],'true');
  until(()=>$('mode').textContent==='Replay complete',400,'half-speed replay');
  assert.ok(view.draws-start>240);
  assert.match($('result').textContent,/Basket.*2/);
  click('mirror');frame();
  assert.ok(view.ball.position.x>0);
  assert.equal($('slow').attrs['aria-pressed'],'false');
  until(()=>$('mode').textContent==='Replay complete',220,'mirrored replay');
  assert.match($('result').textContent,/Basket.*2/);
  click('again');frame();
  assert.ok(view.ball.position.x>0,'retry should keep mirror');
  click('play');frame();
  assert.equal($('controls').hidden,false);
  assert.equal($('reset').hidden,false);
  assert.equal($('replayTools').hidden,false);
  const stick=$('stick'),finger=(pointerId=6)=>({pointerId,clientX:93,clientY:50});
  const tap=key=>{wire(actions.get(key),'pointerdown',finger(17));wire(actions.get(key),'pointerup',finger(17));};
  const practice=()=>{
   const z=view.ball.position.z;
   wire(stick,'pointerdown',finger());
   for(let i=0;i<35;i++)frame();
   assert.ok(view.ball.position.z>z+.6);
   tap('crossover');
   until(()=>$('phase').textContent==='Gather',80,'manual quick Cross tap');
   tap('shoot');
   until(()=>$('phase').textContent==='Release',70,'manual quick Shoot tap');
   until(()=>$('hint').textContent.includes('Basket'),150,'manual shot, rim and recovery');
   wire(stick,'pointerup',finger());
  };
  practice();
  click('reset');frame();
  assert.equal($('mode').textContent,'Practice');
  assert.equal($('phase').textContent,'Drive');
  assert.ok(view.ball.position.x>0,'practice reset should keep mirror');
  assert.ok(view.ball.position.z<.4,'restart clears ball flight and resets court position');
  practice();
 }finally{
  hook.deregister();
  for(const [k,desc] of Object.entries(before)){
   if(desc)Object.defineProperty(globalThis,k,desc);
   else delete globalThis[k];
  }
 }
});

test('actual figure keeps the loaded shoe fixed and follows bounded joints without mutating core state',()=>{
 const reach=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const {thigh,shin,humerus,forearm}=GUARD_RIG;
 const figure=createFigure(),v=new T.Vector3();
 const sets=[['hips','knees',thigh],['knees','ankles',shin],['shoulders','elbows',humerus],['elbows','wrists',forearm]];
 for(const side of [-1,1]){
  const g=createGuard({side});
  let pose=solvePose(g),anchor=null;const contacts=new Set();
  for(let tick=0;tick<450&&!g.done;tick++){
   tickGuard(g,demoInput(g));
   const before=structuredClone(g);
   pose=solvePose(g,pose);figure.apply(pose);
   assert.deepEqual(g,before);
   if(['plant','crossover','gather'].includes(g.phase)){
    const shoe=g.plant.side===1?0:1;
    assert.ok(pose.plant[shoe],'loaded shoe must support the visible pose through the gather');
    anchor??=pose.ankles[shoe];
    assert.ok(reach(anchor,pose.ankles[shoe])<1e-7,'loaded shoe slipped');
   }
   for(const [a,b,length] of sets){
    for(let i=0;i<2;i++)assert.ok(Math.abs(reach(pose[a][i],pose[b][i])-length)<1e-7);
   }
   for(const joint of Object.values(figure.joints))
    assert.ok(joint.getWorldPosition(v).toArray().every(Number.isFinite));
   if(tick%7===0){
    figure.mesh.skeleton.update();
    for(let j=0;j<figure.mesh.geometry.attributes.position.count;j+=61)
     assert.ok(figure.mesh.getVertexPosition(j,v).toArray().every(Number.isFinite));
   }
   if(pose.contacts.some(Boolean))contacts.add(g.ball.owner);
  }
  assert.ok(g.success&&g.done);
  assert.ok(contacts.has('twoHands'),'pose must see at least one real held-ball contact in both replays');
  assert.ok(!contacts.has('flight')&&!contacts.has('loose'),'no palm should be marked as touching a free ball');
 }
});
