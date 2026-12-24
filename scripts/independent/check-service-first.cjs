const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const origin='https://aktlanguages.com',base=path.join(__dirname,'dist/languages');
async function run(engine,width){
 const b=await require('playwright')[engine].launch({headless:true});
 try{
  const p=await b.newPage({viewport:{width,height:820},serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin)return r.abort();
    if(u.pathname.startsWith('/api/'))return r.fulfill({json:{enabled:false}});
    const f=base+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(f)?r.fulfill({path:f}):r.abort();
  });
  const $=s=>p.locator(s),choose=i=>$('.challenge .option').nth(i).click(),next=()=>$('.challenge .next').click();
  const mode=l=>$('[data-lang="'+l+'"]').click();
  const title=()=>$('.challenge h2').innerText();
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  for(const scene of ['','cafe/']){
   for(const i of [0,1,2]){
    await p.goto(origin+'/lessons/'+scene+'?lang=en');
    await p.evaluate(()=>{window.AKTRoundAds=null});
    if(!scene)await mode('en');
    assert.match(await title(),/店員.*注文/);
    assert.match(await $('.option').nth(1).innerText(),/Could you say that again, please/);
    await fit();
    if(i===1&&scene)await $('.drill').screenshot({path:path.join(__dirname,'service-'+width+'.png')});
    await choose(i);
    assert.match(await $('.result').innerText(),/もう一度おっしゃって/);
    assert.match(await $('.result strong').innerText(),i===1?/正解！/:/正解は B/);
    await fit();
    await mode('ko');
    assert.match(await title(),/持ち帰り/);
    assert.equal(await $('.result').count(),0);
    assert.match(await $('.option').nth(1).innerText(),/포장/);
    await choose(1);
    await mode('en');
    assert.match(await $('.result strong').innerText(),i===1?/正解！/:/正解は B/);
    await next();
    if(scene){
      assert.match(await title(),/氷/);
      await choose(0);await next();
      assert.equal(await $('.challenge a').first().getAttribute('href'),'/english/');
      assert.equal(await $('.challenge a[href*="premium"]').getAttribute('href'),'/premium/?app=english');
      if(i!==1){
       await next();assert.match(await title(),/店員/);
       await choose(1);await next();assert.match(await title(),/1問中 1問正解/);
      }
    }else assert.match(await title(),/乗り換え/);
   }
  }
  assert.deepEqual(errors,[]);
  console.log(engine,width,'6 cases passed');
 }finally{await b.close()}
}
(async()=>{await run('chromium',360);await run('webkit',1280)})().catch(e=>{console.error(e);process.exitCode=1});
