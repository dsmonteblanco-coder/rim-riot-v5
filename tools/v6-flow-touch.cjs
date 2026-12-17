const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/codex/cua_node/lib/node_modules/playwright');
// Exercise the served entry point on a phone-sized Chromium touch session.
// Route only the checked-in build; no separate server or outside assets.
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--single-process']});
 try{
  const page=await browser.newPage({viewport:{width:874,height:342},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const origin='http://rimriot.test';
  await page.route(origin+'/**',route=>{
   const name=new URL(route.request().url()).pathname.replace(/^\//,'')||'index.html';
   return route.fulfill({path:path.resolve(__dirname,'../dist',name)});
  });
  await page.addInitScript(()=>{Math.random=()=>.12;});
  const session=await page.context().newCDPSession(page);
  const tap=id=>page.locator('#'+id).tap({timeout:15000});
  const measure=()=>page.evaluate(()=>{
   const g=playNowQA.game(),p=g.players[g.user];
   return {x:p.x,z:p.z,t:g.time,roster:g.players.length,clock:g.period.left};
  });
  const point=async(id,x=.5,y=.5)=>{const r=await page.locator('#'+id).boundingBox();return {x:r.x+r.width*x,y:r.y+r.height*y};};
  const touch=(type,touchPoints=[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  await page.goto(origin+'/?qa',{waitUntil:'domcontentloaded'});
  await tap('primary');await tap('ts-start');
  await page.waitForFunction(()=>window.playNowQA?.game().mode==='live',{},{timeout:45000});
  assert.equal((await measure()).roster,10);
  assert.equal(await page.locator('#cue, #benchTicker, .call, .keyhelp').count(),0);
  assert.equal(await page.locator('#shot small').count(),0);
  await page.locator('#gameClock').waitFor({state:'visible'});
  const before=await measure();
  const stick=await point('stick');
  const moved={x:stick.x+25,y:stick.y-28,id:1};
  const sprint={...(await point('sprint')),id:2};
  await touch('touchStart',[{...stick,id:1}]);await touch('touchMove',[moved]);await touch('touchStart',[moved,sprint]);
  await page.waitForFunction(t=>playNowQA.game().time>t+.36,before.t,{timeout:12000});
  const after=await measure();
  await touch('touchEnd');
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>.35,'two thumbs failed to move runner');
  await tap('dribbleMove');
  await page.waitForFunction(()=>playNowQA.snapshot().events.includes('crossover'),{},{timeout:15000});
  await page.waitForFunction(()=>playNowQA.game().players[playNowQA.game().handler].cross===0,{},{timeout:10000});
  await touch('touchStart',[{...(await point('shot')),id:3}]);
  await page.waitForFunction(()=>{const g=playNowQA.game();return g.charge&&g.charge.t>=.24;},{},{timeout:15000});
  await touch('touchEnd');
  await page.waitForFunction(()=>playNowQA.snapshot().events.includes('shot'),{},{timeout:15000});
  await tap('pause');const paused=(await measure()).clock;
  await page.locator('#overlay').waitFor({state:'visible'});
  assert.equal((await measure()).clock,paused);
  assert.deepEqual(errors,[]);
  console.log('874×342 touch: team select → sprint + stick → crossover → hold/release jumper; score visible; no action popups or page errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
