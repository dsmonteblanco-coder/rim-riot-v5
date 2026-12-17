const { chromium }=require('/opt/codex/cua_node/lib/node_modules/playwright');
(async()=>{
 const mode=process.argv[2]||'motion-pass';
 const renderer=await chromium.launch({executablePath:'/tmp/rr-chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--single-process','--disable-setuid-sandbox']});
 try{
 const page=await renderer.newPage({viewport:{width:874,height:342},isMobile:true,hasTouch:true});
 await page.route('http://127.0.0.1:4198/**',r=>{
  const pathname=new URL(r.request().url()).pathname;
  return r.fulfill({path:process.cwd()+'/rr-playtest-review'+pathname});
 });
 await page.route('**/rr-motion-test.html**',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Rig Trace</title>'}));
 await page.goto('http://127.0.0.1:4198/'+mode+'/dist/rr-motion-test.html?qa'+(process.argv[3]||''));
 const rows=await page.evaluate(async()=>{
 const T=await import('./vendor/three.module.min.js');
 const rr=await import('./hooper-rig.mjs');
 const {beginGuardRep,guardRepInput}=await import('./guard-rep.mjs');
 const {newGame,tick,STEP,ballAt,gatherEntry}=await import('./rules.mjs');
 const lib=await rr.hooperReady;if(!lib)throw new Error('model load failed');
 let output=[];
 for(const side of [-1,1])for(const hz of [30,60,120]){
 const a=rr.createAthlete(new T.Scene(),false,7);await Promise.resolve();if(!a.hooper)throw Error('missing skinned rig');
 const g=beginGuardRep(newGame('drop',false,()=>.45),side,new URLSearchParams(location.search).get('motion')==='linked'),p=g.players[0],dt=1/hz;
 const names=['Hips','Spine2','LeftFoot','RightFoot','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand','LeftHandMiddle1','RightHandMiddle1'];
 const nodes=names.map(n=>a.hooper.bones.find(b=>b.name==='mixamorig'+n));
 let frames=[];
 for(let i=0;i<500&&g.mode!=='over';i++){
  for(let k=0;k<120/hz;k++)tick(g,STEP,guardRepInput(g));
  const b=ballAt(g);rr.poseAthlete(a,p,g,0,dt,ballAt);
  const w=Object.fromEntries(nodes.map((n,k)=>[names[k],n.getWorldPosition(new T.Vector3()).toArray()]));
  const q=Object.fromEntries(nodes.map((n,k)=>[names[k],n.quaternion.toArray()]));
  const ball=a.ballOverride?.toArray()??[b.x,b.y,b.z];const sim=[b.x,b.y,b.z];
  frames.push({t:g.time,stage:g.drill.stage,mode:g.mode,clip:a.hooper.current.getClip().name,gather:g.charge?gatherEntry(g.charge):null,action:p.action?.kind,released:!!p.action?.released,jump:p.jump,yaw:a.yaw,hand:p.hand,ball,sim,w,q});
 }
 output.push({side,hz,frames,score:g.score[0]});
 }
 return output;
 });
 console.log(JSON.stringify(rows));
 }finally{await renderer.close();}
})().catch(e=>{console.error(e);process.exit(1);});
