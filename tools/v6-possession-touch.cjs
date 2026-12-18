const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/codex/cua_node/lib/node_modules/playwright');

// A real touch possession, not a mocked rule call: score at the rim, then
// play the resulting inbound and defensive possession on the same court.
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--single-process']});
 try{
  const page=await browser.newPage({viewport:{width:874,height:342},hasTouch:true,isMobile:true,deviceScaleFactor:3});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const origin='http://rimriot.test';
  await page.route(origin+'/**',route=>{
   const name=new URL(route.request().url()).pathname.replace(/^\//,'')||'index.html';
   return route.fulfill({path:path.resolve(__dirname,'../dist',name)});
  });
  const session=await page.context().newCDPSession(page);
  const touch=(type,touchPoints=[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  const wait=(f,arg)=>page.waitForFunction(f,arg,{timeout:40000});
  const tap=id=>page.locator('#'+id).tap({timeout:30000});
  const snap=()=>page.evaluate(()=>{
   const qa=playNowQA,g=qa.game(),p=g.players[g.user];
   return {t:g.time,mode:g.mode,clock:g.period?.left,score:g.score,team:g.team,roster:g.players.length,player:[p.x,p.z],events:g.events,canvas:document.querySelector('canvas').width};
  });
  const originSide=process.env.RR_TEST_SIDE||'right';
  await page.goto(origin+'/?view=finish-practice&qa&side='+originSide,{waitUntil:'domcontentloaded'});
  await wait(()=>playNowQA.snapshot().hands?.every(h=>h.world?.length===3));
  await tap('finish');
  await wait(()=>playNowQA.game().events.includes('dunk release')&&playNowQA.game().score[0]===2);
  await wait(()=>playNowQA.game().mode==='match defense'&&playNowQA.game().events.includes('inbound caught'));
  const afterInbound=await snap();
  assert.equal(afterInbound.team,1);
  assert.equal(afterInbound.roster,10);
  assert.deepEqual(afterInbound.score,[2,0]);
  assert.ok(afterInbound.canvas>=874,'game fell below the native CSS size');
  assert.equal(await page.locator('#cue, #benchTicker, .call, .keyhelp').count(),0);
  await tap('steal');
  await wait(()=>playNowQA.game().events.includes('steal attempt'));
  // Real stick movement while on defense, plus normal BLOCK control.
  const rect=await page.locator('#stick').boundingBox();
  const pt={x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1};
  await touch('touchStart',[pt]);
  const before=await snap();
  await touch('touchMove',[{...pt,x:pt.x+22,y:pt.y-29}]);
  await wait(t=>playNowQA.game().time>t+.44,before.t);
  await touch('touchEnd');
  const afterMove=await snap();
  assert.ok(Math.hypot(afterMove.player[0]-before.player[0],afterMove.player[1]-before.player[1])>.22);
  await tap('shot');
  await wait(()=>playNowQA.game().events.includes('block jump'));
  await page.setViewportSize({width:390,height:844});
  await wait(()=>!document.querySelector('#overlay').hidden&&document.querySelector('#primary').textContent==='RESUME');
  const paused=(await snap()).t;
  await page.setViewportSize({width:874,height:342});
  assert.equal((await snap()).t,paused,'rotation resumed the clock without input');
  await tap('primary');
  await wait(t=>playNowQA.game().time>t,paused);
  assert.deepEqual(errors,[]);
  console.log('5v5 touch '+originSide+': dunk, basket, inbound, defense movement, steal/block and rotate-resume passed at 874×342, DPR 3.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
