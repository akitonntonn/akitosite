// Run after build.py languages. All network requests are intercepted.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'dist/languages'),url='https://aktlanguages.com';
const scenes=['',...fs.readdirSync(base+'/lessons').filter(x=>fs.statSync(base+'/lessons/'+x).isDirectory())];
async function test(engine,width){
 const browser=await require('playwright')[engine].launch();
 try{
 const p=await browser.newPage({viewport:{width,height:820},serviceWorkers:'block'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
   let u=new URL(r.request().url());
   if(u.origin!==url)return r.abort();
   if(u.pathname.startsWith('/api/'))return r.fulfill({json:{enabled:false}});
   let f=base+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return fs.existsSync(f)?r.fulfill({path:f}):r.abort();
 });
 const $=x=>p.locator(x),fee='.challenge a[href^="/premium/"]';
 for(const scene of scenes)for(const [lang,app] of [['ko','korean'],['en','english']]){
   await p.goto(url+'/lessons/'+(scene?scene+'/':''));
   await p.evaluate(()=>{window.AKTRoundAds=null});
   await $('[data-lang="'+lang+'"]').click();
   const answers=await $('.drill').evaluate((e,lang)=>JSON.parse(e.dataset.questions).map(q=>lang==='en'&&q.english?q.english.correct:q.correct),lang);
   assert(answers.length);
   for(const i of answers){await $('.challenge .option').nth(i).click();await $('.challenge .next').click()}
   const dest='/premium/?app='+app;
   assert.match(await $(fee).innerText(),/月額480円・税込/);
   assert.equal(await $(fee).count(),1,scene+lang+' result plan');
   assert.equal(await $(fee).getAttribute('href'),dest);
   assert.equal(await $('.challenge a').first().getAttribute('href'),'/'+app+'/');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,scene+lang);
   if(scene)assert.deepEqual(await $('.sf-nav a[href^="/premium/"],.sf-links a[href^="/premium/"]').evaluateAll(ls=>ls.map(l=>l.getAttribute('href'))),[dest,dest]);
   if(scene==='cafe'){
     for(const state of ['member','max','pending','missing','free']){
       await p.evaluate(({state,app})=>{
          window.AKTAccess=state==='missing'?undefined:{has:x=>state==='max'||(state==='member'&&x===app),uncertain:()=>state==='pending'};
          window.dispatchEvent(new CustomEvent('akt-access'));
       },{state,app});
       assert.equal(await $(fee).count(),state==='free'?1:0,state);
     }
     if(process.env.PROOF)await $('.challenge').screenshot({path:path.join(process.env.PROOF,engine+'-'+app+'.png')});
   }
   if(scene==='hotel'){
     await $('.challenge .next').click();
     await $('.option').nth((answers[0]+1)%2).click();
     await $('.challenge .next').click();
     for(const i of answers.slice(1)){await $('.challenge .option').nth(i).click();await $('.challenge .next').click()}
     assert.match(await $('.challenge .next').innerText(),/間違えた問題/);
     await $('.challenge .next').click();assert(await $('.option').count());assert.equal(await $(fee).count(),0);
     await $('.option').nth(answers[0]).click();await $('.challenge .next').click();
   }
   await $(fee).click();await p.waitForURL(url+dest);
   assert.equal(await $('#chooser [aria-current=page]').getAttribute('href'),'?app='+app);
   assert.equal(await $('#monthly').textContent(),'480');
   assert.equal(await $('#chooser a[href="?app=max"]').count(),1);
 }
 assert.deepEqual(errors,[]);console.log(engine,width,scenes.length*2,'passed');
 }finally{await browser.close()}
}
(async()=>{await test('chromium',360);await test('webkit',1280)})().catch(e=>{console.error(e);process.exitCode=1});
