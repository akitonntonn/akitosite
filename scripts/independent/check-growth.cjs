const fs=require('node:fs'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const origin='https://aktkondate.com',dist='dist/kondate';
async function main(){
 const worker=(await import('./dist/kondate/_worker.js')).default;
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('kondate-metrics.sql','utf8'));
 const env={DB:{prepare:q=>({bind:(...args)=>({run:()=>db.prepare(q).run(...args)})})}};
 const hit=async(s,e,from=origin,body)=> (await worker.fetch(new Request(origin+'/pro/api/count?s='+s+'&e='+e,{method:'POST',headers:{Origin:from},body,duplex:'half'}),env)).status;
 assert.equal(await hit('x','visit'),204);
 assert.equal(await hit('x','visit',origin,new ReadableStream({start(c){c.close()}})),204);
 assert.equal(await hit('x','visit',origin,'unexpected'),400);
 assert.equal(await hit('x','visit','https://example.org'),403);
 assert.equal(await hit('invalid','visit'),400);assert.equal(await hit('x','invalid'),400);
 assert.equal(db.prepare('select sum(hits) as hits from kondate_daily').get().hits,2);
 const urls=Array.from(fs.readFileSync(dist+'/sitemap.xml','utf8').matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
 const base=['/','/guide/','/recipes/','/plans/','/guide/chicken/','/guide/eggs/','/articles/'];
 const articles=fs.readdirSync(dist+'/articles',{withFileTypes:true}).filter(f=>f.isDirectory()).map(f=>'/articles/'+f.name+'/');
 assert(articles.length>0);
 assert.deepEqual([...urls].sort(),[...base,...articles].map(p=>origin+p).sort());
 for(const [engine,width] of [[require('playwright').webkit,320],[require('playwright').chromium,390]]){
  const browser=await engine.launch();
  try{
   const page=await browser.newPage({viewport:{width,height:800},hasTouch:true,isMobile:true,serviceWorkers:'block'});
   page.setDefaultTimeout(4000);
   const events=[],errors=[];let membership=null;
   page.on('pageerror',err=>errors.push(err.message));
   await page.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url());
    if(url.origin==='https://checkout.stripe.com')return r.fulfill({contentType:'text/html',body:'<p>Offline test</p>'});
    if(url.origin!==origin)return r.abort();
    if(url.pathname==='/pro/api/count'){
      events.push([url.search,req.postData(),req.headers()['cookie'],req.headers()['referer']]);return r.fulfill({status:204});
    }
    if(url.pathname==='/pro/api/register'){membership={active:false,available:true,test:false,state:'new'};return r.fulfill({json:{}})}
    if(url.pathname==='/pro/api/membership/checkout')return r.fulfill({json:{url:'https://checkout.stripe.com/isolated-test'}});
    if(url.pathname==='/pro/api/membership/refresh'){membership={...membership,active:true,state:'active'};return r.fulfill({json:{}})}
    if(url.pathname==='/pro/api/account')return r.fulfill({json:{mode:'personal',sales:'live',membership}});
    const path=dist+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(path)?r.fulfill({path}):r.abort();
   });
   await page.goto(origin+'/guide/eggs/?utm_source=threads&example=private');
   await page.locator('main a[href="/"]').click();
   await page.fill('#home','卵1個');await page.click('#gen');await page.goto(origin+'/plans/#stock');
   await page.waitForLoadState('load');
   await page.locator('#qty').press('ArrowRight');await page.locator('#qty').press('ArrowRight');
   assert.equal(await page.locator('#need').innerText(),'250 g');
   await page.locator('.pitch a[href="/pro/#join"]').click();
   await page.waitForURL('**/pro/#join');
   await page.fill('#signupEmail','simulation@example.invalid');
   const dummy=require('node:crypto').randomUUID();
   await page.fill('#signupPass',dummy);await page.fill('#signupRepeat',dummy);
   await page.click('#register');await page.waitForURL(origin+'/pro/');
   await page.click('#subscribe');await page.waitForURL('https://checkout.stripe.com/isolated-test');
   await page.goto(origin+'/pro/?billing=success');
   await page.waitForURL(origin+'/pro/');
   await page.goto(origin+'/privacy/');await page.click('#stats-choice');
   const stages=events.map(x=>x[0].split('&e=')[1]);
   for(const e of ['visit','eggs','home','generate','plans','demo','join','register','checkout','active_return'])assert.equal(stages.filter(v=>v===e).length,1,e+JSON.stringify(stages));
   assert(events.every(([s,b,c,r])=>/^\?s=threads&e=[a-z_]+$/.test(s)&&!b&&!c&&!r));
   for(const url of urls){
     await page.goto(url);
     assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),url);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url);
   }
   assert.equal(events.length,stages.length);assert.deepEqual(errors,[]);
   console.log(engine.name(),width,'OK',stages);
  }finally{await browser.close()}
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
