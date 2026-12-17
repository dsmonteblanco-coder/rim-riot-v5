const {chromium}=require('/opt/codex/cua_node/lib/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/rr-chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--single-process','--disable-setuid-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:874,height:342},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{Math.random=()=>.12;});
  await page.goto((process.env.RIM_TEST_URL||'http://127.0.0.1:4198/')+'?qa',{timeout:30000,waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.playNowQA&&!document.getElementById('primary').disabled,{},{timeout:30000});
  await page.locator('#primary').tap();
  await page.getByRole('button',{name:'START GAME',exact:true}).tap();
  await page.waitForFunction(()=>window.playNowQA.game().match&&window.playNowQA.snapshot().mode==='live',{},{timeout:45000});
  assert.equal(await page.evaluate(()=>window.playNowQA.snapshot().roster),10);
  for(const id of ['stick','sprint','shot','finish','dribbleMove','pass'])await page.locator('#'+id).waitFor({state:'visible',timeout:15000});
  await page.locator('#dribbleMove').tap();
  await page.waitForFunction(()=>window.playNowQA.snapshot().events.includes('crossover'),{},{timeout:16000});
  await page.locator('#pause').tap();
  const frozen=await page.evaluate(()=>window.playNowQA.snapshot().gameClock);
  await page.waitForFunction(()=>!document.getElementById('overlay').hidden&&document.getElementById('primary').textContent==='RESUME');
  await page.waitForTimeout(440);
  assert.equal(await page.evaluate(()=>window.playNowQA.snapshot().gameClock),frozen);
  await page.locator('#primary').tap();
  await page.waitForFunction(t=>window.playNowQA.snapshot().gameClock<t,frozen,{timeout:10000});
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>!document.querySelector('#overlay').hidden&&document.querySelector('#primary').textContent==='RESUME');
  const rotating=await page.evaluate(()=>window.playNowQA.snapshot().gameClock);
  await page.waitForTimeout(260);
  assert.equal(await page.evaluate(()=>window.playNowQA.snapshot().gameClock),rotating);
  await page.setViewportSize({width:874,height:342});
  await page.locator('#primary').tap();
  await page.waitForFunction(t=>window.playNowQA.snapshot().gameClock<t,rotating,{timeout:12000});
  assert.deepEqual(errors,[]);
  console.log('Chrome 874×342 touch: 5-on-5 entry, controls, crossover, pause/time/resume and portrait interruption passed; no page errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
