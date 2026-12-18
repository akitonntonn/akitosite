const assert=require('node:assert/strict');
const fs=require('node:fs');
const {webkit,chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const html=fs.readFileSync(process.argv[2]||'dist/kondate/index.html','utf8');
async function test(engine){
 const browser=await engine.launch();
 try{
  const p=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  p.setDefaultTimeout(4000);
  p.on('dialog',d=>d.accept());
  p.on('pageerror',e=>console.error(e.message));
  await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:html}):r.abort());
  await p.addInitScript(()=>{Math.random=()=>0.42;Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}})});
  await p.goto('https://aktkondate.com/');
  const home=async value=>{
    await p.evaluate(()=>document.querySelector('#prefBox').open=true);
    await p.fill('#home',value);
    await p.locator('#home').blur();
  };
  await home('卵0個、ねぎ、鶏むね肉150g');
  await p.selectOption('#people','2');
  await p.selectOption('#days','3');
  await p.click('#gen');
  const list=async()=>p.locator('#shop label:not(.hm)').allTextContents();
  console.log(engine.name(),(await list()).filter(x=>/ねぎ|卵|むね|ごはん/.test(x)));
  const copy=async()=>{await p.click('#copy');return p.evaluate(()=>window.copied)};
  const text=await copy();
  assert.match(text,/・玉ねぎ /);
  assert.doesNotMatch(text,/・長ねぎ /);
  assert.match(text,/・鶏むね肉（皮なし） 450g/);
  const eggs=Number(text.match(/・卵 (\d+)個/)[1]);
  assert(eggs>1);
  await home('卵１個、ねぎ、鶏むね肉 ０.１５ kg');
  await p.locator('#hchips [data-h="豆腐"]').tap();
  assert((await list()).includes('卵'+(eggs-1)+'個'));
  assert((await list()).includes('鶏むね肉（皮なし）450g'));
  await home('卵'+eggs+'個、鶏むね肉700g');
  assert.doesNotMatch(await copy(),/・卵 |・鶏むね肉/);
  await home('卵1パック、鶏むね肉150g、ねぎ');
  assert.match(await copy(),/・卵 .*在庫の量を確認/);
  const rice=p.locator('#shop input[data-n="ごはん"]');
  await rice.check();
  const prior=await rice.locator('..').textContent();
  await p.reload();
  assert(await rice.isChecked());
  await p.selectOption('#people','4');
  await p.click('#gen');
  assert.notEqual(await rice.locator('..').textContent(),prior);
  assert.equal(await rice.isChecked(),false);
  await p.reload();
  assert.equal(await rice.isChecked(),false);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log(engine.name(),'stock OK');
 }finally{await browser.close()}
}
(async()=>{for(const engine of [webkit,chromium])await test(engine)})().catch(e=>{console.error(e);process.exitCode=1});
