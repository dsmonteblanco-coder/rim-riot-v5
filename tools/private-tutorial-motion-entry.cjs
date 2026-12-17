const {chromium}=require('/opt/codex/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/rr-chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--single-process','--disable-setuid-sandbox']});
 try{
   const page=await browser.newPage({viewport:{width:874,height:342},hasTouch:true,isMobile:true,deviceScaleFactor:1});
   const e=[];page.on('pageerror',err=>e.push(err.message));
   await page.route('http://127.0.0.1:4198/**',r=>{const u=new URL(r.request().url()); return r.fulfill({path:process.cwd()+'/rr-playtest-review'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname)});});
   for(const side of ['left','right']){
     await page.goto('http://127.0.0.1:4198/tutorial-pass/dist/?view=guard&motion=tutorial&qa&side='+ side);
     await page.waitForFunction(()=>window.playNowQA?.game().drill?.linkedMotion&&window.playNowQA.snapshot().triangles>0,{},{timeout:45000});
     await page.waitForFunction(()=>window.playNowQA?.game().players?.[0]?.jump>.08,{},{timeout:45000});
     await page.screenshot({path:'/tmp/rr-tutorial-'+side+'.png'});
     await page.waitForFunction(()=>window.playNowQA?.game().mode==='over',{},{timeout:45000});
     const got=await page.evaluate(()=>window.playNowQA.snapshot());
     assert.equal(got.score[0],2);assert.ok(got.events.includes('crossover')&&got.events.includes('moving pull-up')&&got.events.includes('make'));
     console.log(side,got.score,got.events.join('; '));
   }
   assert.deepEqual(e,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
