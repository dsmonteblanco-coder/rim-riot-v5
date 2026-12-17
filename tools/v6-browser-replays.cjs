const {chromium}=require('/opt/codex/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict');
const base=process.env.RIM_TEST_URL||'http://127.0.0.1:4198/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/tmp/rr-chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--single-process']});
 try{
  const page=await browser.newPage({viewport:{width:874,height:342},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',c=>{if(c.type()==='error')errors.push(c.text());});
  for(const view of ['guard','motion-possession'])for(const side of ['left','right']){
   await page.goto(base+'?view='+view+'&side='+side+'&qa',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.playNowQA?.game().motionV6,{},{timeout:30000});
   await page.waitForFunction(()=>window.playNowQA.game().charge?.linkedGather&&window.playNowQA.game().players[0].jump>.08,{},{timeout:45000});
   const during=await page.evaluate(()=>window.playNowQA.snapshot());
   assert.equal(during.roster,10);assert.ok(during.triangles>0);
   const world=during.ball.w;assert.equal(world.length,3);
   assert.ok(world.every((v,i)=>Math.abs(v-Object.values(during.ballW)[i])<.18),'visible ball diverges from the simulation');
   await page.screenshot({path:'/tmp/rr6-'+view+'-'+side+'.png'});
   await page.waitForFunction(()=>window.playNowQA.game().mode==='over',{},{timeout:45000});
   const result=await page.evaluate(()=>({snapshot:window.playNowQA.snapshot(),rep:window.playNowQA.game().motionRep,last:window.playNowQA.game().last}));
   assert.ok(result.snapshot.events.includes('crossover')&&result.snapshot.events.includes('moving pull-up')&&result.snapshot.events.includes('shot'));
   if(view==='motion-possession'){
    assert.equal(result.last,'POSSESSION COMPLETE');
    assert.ok(result.rep.contact>.2&&result.rep.firstStep>.12&&result.snapshot.events.includes('make'));
   }else assert.equal(result.snapshot.score[0],2);
   console.log(view,side,result.snapshot.score,result.snapshot.events.join('; '));
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
