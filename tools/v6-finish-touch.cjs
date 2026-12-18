const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'/opt/codex/cua_node/lib/node_modules/playwright');
(async()=>{
 const useWebKit=process.env.RR_WEBKIT==='1';
 const browser=useWebKit?await webkit.launch():await chromium.launch({
  executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--single-process']});
 try{
  const page=await browser.newPage({viewport:{width:874,height:342},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const origin='http://rimriot.test';
  await page.route(origin+'/**',route=>{
   const name=new URL(route.request().url()).pathname.replace(/^\//,'')||'index.html';
   return route.fulfill({path:path.resolve(__dirname,'../dist',name)});
  });
  await page.addInitScript(()=>{Math.random=()=>.45;});
  for(const side of ['right','left']){
   await page.goto(origin+'/?view=finish-practice&qa&qaslow=.35&side='+side,{waitUntil:'domcontentloaded'});
   const dunk=page.getByRole('button',{name:'DUNK',exact:true});
   await dunk.waitFor({state:'visible',timeout:30000});
   await page.waitForFunction(()=>window.playNowQA?.snapshot().hands?.every(x=>x.world?.length===3),{},{timeout:30000});
   await page.evaluate(()=>{
    window.__finishSamples=[];
    const collect=()=>{
     const qa=window.playNowQA,g=qa.game();
     if(g.charge?.look.kind==='dunk'&&g.charge.t>.265){
      const s=qa.snapshot(),b=s.ball.w,h=s.hands?.find(x=>x.side===g.players[0].hand)?.world;
      if(h)window.__finishSamples.push({
       t:g.charge.t,roster:s.roster,gap:Math.hypot(...h.map((x,i)=>x-b[i])),ballVisible:s.ball.vis,triangles:s.triangles
      });
     }
     if(!g.events.includes('make'))requestAnimationFrame(collect);
    };
    requestAnimationFrame(collect);
   });
   await dunk.tap();
   await page.waitForFunction(()=>window.playNowQA.game().charge?.look.kind==='dunk',{},{timeout:14000});
   await page.waitForFunction(()=>window.playNowQA.snapshot().events.includes('dunk release')&&window.playNowQA.snapshot().score[0]===2,{},{timeout:25000});
   const samples=await page.evaluate(()=>window.__finishSamples);
   assert.ok(samples.length>=4,'expected consecutive contact frames');
   for(const hold of samples){
    assert.equal(hold.roster,10);assert.ok(hold.ballVisible&&hold.triangles>0&&hold.gap>.07&&hold.gap<.20,JSON.stringify(hold));
   }
   const gaps=samples.map(s=>s.gap),hold={minGap:Math.min(...gaps),maxGap:Math.max(...gaps),samples:samples.length};
   assert.deepEqual(errors,[]);
   console.log(useWebKit?'WebKit 874×342 touch':'Chromium 874×342 touch',side,hold,'dunk release through rim scored');
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
