const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root='dist/kondate',origin='https://aktkondate.com';
const paths=[...fs.readFileSync(root+'/sitemap.xml','utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname).filter(p=>p.startsWith('/articles/'));
assert(paths.length>1);
(async()=>{
 for(const [engine,width] of [[webkit,320],[chromium,390],[chromium,1280]]){
  const browser=await engine.launch();
  try{
   const p=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',route=>{
     const url=new URL(route.request().url());
     if(url.origin!==origin)return route.abort();
     if(url.pathname==='/pro/api/count')return route.fulfill({status:204});
     const f=root+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
     return fs.existsSync(f)?route.fulfill({path:f}):route.abort();
   });
   for(const path of paths){
     await p.goto(origin+path);
     assert.equal(await p.locator('h1').count(),1);
     assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),origin+path);
     assert.equal(await p.locator('meta[name=robots][content*=noindex]').count(),0);
     const data=JSON.parse(await p.locator('script[type="application/ld+json"]').textContent())['@graph'];
     assert.equal(data[1].url,origin+path);
     assert.equal(data[1]['@type'],path===paths[0]?'CollectionPage':'Article');
     if(path===paths[0])assert.equal(await p.locator('.paper').count(),paths.length-1);
     if(await p.locator('#cue').count()){
       await p.fill('#cue','朝食後');
       await p.fill('#action','卵を数える');
       assert.equal(await p.innerText('.trial output'),'朝食後、卵を数える。');
     }
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path);
     for(const href of await p.locator('main a').evaluateAll(as=>as.map(a=>a.href))){
       const u=new URL(href);
       if(u.origin===origin)assert(fs.existsSync(root+u.pathname+'index.html'),href);
     }
   }
   assert.deepEqual(errors,[]);
   console.log(engine.name(),width,paths.length,'research pages OK');
  }finally{await browser.close()}
 }
})().catch(err=>{console.error(err);process.exitCode=1});
