// node check-language-ui.cjs [webkit] [live] after build.py languages.
// Self-contained browser profiles. All billing endpoints are mocked, even on live.
const pw=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'dist/languages'),origin='https://aktlanguages.com';
let site=origin;
// A real loopback origin lets WebKit workers load the OCR engine and models.
async function serve(){
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
 const server=require('node:http').createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  let file=path.join(root,url.pathname);
  if(url.pathname.endsWith('/'))file=path.join(file,'index.html');
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
   res.writeHead(404);res.end();return;
  }
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 site='http://127.0.0.1:'+server.address().port;
 return server;
}
const live=process.argv.includes('live'),engine=process.argv.includes('webkit')?'webkit':'chromium';
const errors=[];
async function pages(browser,opts={}){
 const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'ja-JP',serviceWorkers:'block'});
 ctx.setDefaultTimeout(9000);
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',async r=>{
  const url=new URL(r.request().url()),key=url.pathname;
  if(url.origin!==site)return r.abort();
  if(key==='/api/plans/availability')return opts.offline?r.abort():r.fulfill({json:{available:true}});
  if(key==='/api/plans/checkout'&&opts.countCheckout){
    opts.countCheckout();
    return r.fulfill({status:503,json:{error:'unavailable'}});
  }
  if(key==='/api/plans/status'){
   if(opts.fail)return r.abort();
   const {app}=r.request().postDataJSON();
   if(opts.wait)await opts.wait;
   return r.fulfill({json:{app,active:!opts.ended&&!opts.late&&!opts.refunded,paymentIssue:opts.late||opts.refunded,refunded:opts.refunded,cancelAtEnd:opts.cancel,
    plan:'month',until:Date.now()+(opts.ended?-1:1)*86400000}});
  }
  if(key.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
  return r.continue();
 });
 if(opts.app)await ctx.addInitScript(app=>{
  if(!/^https?:$/.test(location.protocol))return;
  localStorage.setItem('akt-sub-v2-'+app,'akt2.'+app+'.sub_test.'+'0'.repeat(64));
 },opts.app);
 return ctx;
}
async function visit(p,url,selector){
 await p.goto(site+url,{waitUntil:'domcontentloaded',timeout:30000});
 await p.waitForSelector(selector);
}
const click=(p,k)=>p.locator('[data-do="'+k+'"]').first().click();
async function create(p,name,lines){
 await click(p,'text');await p.fill('#name',name);await p.fill('#notes',lines);await click(p,'generate');
 await p.waitForSelector('.question');
}
async function save(p){
 await click(p,'save');await p.waitForSelector('.card');
}
async function notebooks(b){
 const ctx=await pages(b),p=await ctx.newPage(),other=await ctx.newPage();
 await visit(p,'/quiz/','.card');await visit(other,'/quiz/','.card');
 await create(p,'地理学','ナポリ：イタリアの首都');
 const answer='[data-field=a]',note='[data-field=note]';
 await p.fill(answer,'');await p.fill(answer,'ローマ');
 assert.equal(await p.inputValue(note),'ローマ：イタリアの首都');
 p.once('dialog',d=>d.accept());await p.click('.siteback');await p.waitForURL(site+'/');
 await p.goBack();await p.waitForSelector('[data-do=continueDraft]');await click(p,'continueDraft');
 assert.equal(await p.inputValue(answer),'ローマ');await save(p);
 await click(other,'list');await p.reload();await p.waitForSelector('[aria-label="地理学を解く"]');
 assert.equal(await p.locator('[data-do=continueDraft]').count(),0);
 await p.click('[aria-label="地理学を解く"]');await p.fill('#response','ローマ');await click(p,'submit');
 assert.equal(await p.innerText('.feedback p'),'ローマ：イタリアの首都');
 for(const tab of [p,other]){
  await visit(tab,'/quiz/','.card');await tab.click('[aria-label="地理学 のメニュー"]');await click(tab,'edit');
 }
 await p.fill(note,'手書きの解説');await p.fill(answer,'Roma');assert.equal(await p.inputValue(note),'手書きの解説');
 await other.fill(answer,'Rome');await save(p);
 other.once('dialog',d=>d.accept());await save(other);
 await p.reload();await p.waitForSelector('[aria-label="地理学（コピー）を解く"]');
 assert.equal(await p.locator('.card').count(),5);
 await create(p,'経済学','【需要】が増えると【価格】が上がる。');
 assert.deepEqual(await p.locator(answer).evaluateAll(items=>items.map(x=>x.value)),['需要','価格']);
 await save(p);
 await Promise.all([create(p,'数学','円周率：円周と直径の比'),create(other,'理科','光合成：光を使って養分を作る')]);
 await Promise.all([save(p),save(other)]);
 await p.reload();await p.waitForSelector('#decks.list');
 assert.equal(await p.locator('.card').count(),8);
 assert.match(await p.innerText('#decks'),/理科/);assert.match(await p.innerText('#decks'),/数学/);
 await ctx.close();
 console.log('01,03,06,10 OK: drafts, answer edits, tab conflicts, multiple blanks');
}
async function books(b){
 const ctx=await pages(b),p=await ctx.newPage(),other=await ctx.newPage();
 for(const tab of [p,other])await visit(tab,'/meicho/','#startBtn');
 const n=()=>p.locator('#cats [aria-pressed=true]').count();
 assert.equal(await n(),9);assert.ok(await p.isDisabled('#toggleAll'));
 await p.locator('#cats .chip').first().click();assert.equal(await n(),8);
 await p.click('#toggleAll');assert.equal(await n(),9);
 await p.click('#startBtn');
 const total=(await p.innerText('#qCount')).split('/')[1];
 for(let i=1;i<=3;i++){
  const label='覚える '+i+'/'+total;
  assert.equal(await p.innerText('#qCount'),label);
  await p.click('.learn-next');
  await p.waitForFunction(text=>document.querySelector('#qCount').textContent!==text,label);
 }
 assert.equal(await p.innerText('#qCount'),'確認 1/'+total.replace('冊','問'));
 await p.locator('.opt').first().click();await p.waitForSelector('#expl.on');await p.click('#quitBtn');
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('meicho_v2')));
 const previous=await saved();
 await other.locator('#cats .chip').first().click();await p.reload();await p.waitForSelector('#startBtn');
 assert.deepEqual(await saved(),previous);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('meicho_v2')).total),1);
 assert.equal(await n(),8);
 await other.click('#toggleAll');
 for(const tab of [p,other]){
  await tab.click('#startBtn');
  while(await tab.locator('.learn-next').count()){
   const before=await tab.innerText('#qCount');
   await tab.click('.learn-next');
   await tab.waitForFunction(s=>document.querySelector('#qCount').textContent!==s,before);
  }
 }
 await Promise.all([p,other].map(tab=>tab.locator('.opt').first().click()));
 await Promise.all([p,other].map(tab=>tab.waitForSelector('#expl.on')));
 assert.equal((await saved()).total,3);
 await ctx.close();console.log('02,07,17 OK: saved book progress, selection, stable count',total);
}
// Use only isolated browser records; even live runs stub out all billing calls.
async function bookLimit(b){
 const total=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('meicho_v2')||'{}').total||0);
 async function seed(ctx,n,review=true){
  const p=await ctx.newPage();
  await visit(p,'/meicho/','#bookQuota');
  await p.evaluate(({n,review})=>{
   localStorage.setItem('meicho_v2',JSON.stringify({total:n,correct:0,cards:review?{0:{b:0,d:1,s:n,c:0}}:{}}));
  },{n,review});
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForSelector('#bookQuota');
  return p;
 }
 const ctx=await pages(b),p=await seed(ctx,49,false);
 await p.setViewportSize({width:320,height:780});
 assert.match(await p.innerText('#bookQuota'),/あと1問/);
 await p.click('#startBtn');await p.click('.learn-next');await p.waitForSelector('.opt');
 assert.equal(await total(p),49);
 await p.click('#quitBtn');await p.click('#startBtn');await p.waitForSelector('.opt');
 // A review counts, even when incorrect. Show its explanation before the paywall.
 await p.evaluate(()=>[...document.querySelectorAll('.opt')].find(b=>b.lastChild.textContent!==run.cur.correct).click());
 await p.waitForSelector('#expl.on');assert.equal(await total(p),50);
 assert.match(await p.innerText('#nextBtn'),/結果/);
 await p.click('#nextBtn');await p.waitForSelector('#result.on');
 assert.match(await p.innerText('#resultQuota'),/無料の50問/);
 assert.ok(!await p.isVisible('#againBtn'));
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.click('#homeBtn');assert.ok(!await p.isVisible('#startBtn'));
 await p.reload();await p.waitForSelector('#bookQuota nav');
 assert.ok(!await p.isVisible('#startBtn'));
 assert.equal(await p.locator('#bookQuota [href="/premium/?app=max"]').count(),1);
 await p.click('#bookQuota [href="/premium/?app=meicho"]');
 await p.waitForSelector('#rates button:enabled');
 assert.match(await p.innerText('#comparison'),/累計50問.*復習/s);
 await ctx.close();
 const pair=await pages(b),a=await seed(pair,49),z=await pair.newPage();
 await visit(z,'/meicho/','#startBtn');
 await Promise.all([a,z].map(async tab=>{await tab.click('#startBtn');await tab.waitForSelector('.opt')}));
 await Promise.all([a,z].map(tab=>tab.evaluate(()=>document.querySelector('.opt').click())));
 await Promise.all([a,z].map(tab=>tab.waitForSelector('#expl.on, #home.on #bookQuota nav')));
 assert.equal(await total(a),50);
 assert.equal((await Promise.all([a,z].map(tab=>tab.isVisible('#expl.on')))).filter(Boolean).length,1);
 await pair.close();
 for(const app of ['meicho','max','english','quiz','korean']){
  const opts={app},ct=await pages(b,opts),tab=await seed(ct,50);
  await tab.waitForFunction(()=>!document.querySelector('#akt-check'));
  if(app==='meicho'||app==='max'){
   await tab.waitForSelector('#bookSearch');
   await tab.click('#startBtn');await tab.waitForSelector('#quiz.on');
   while(await tab.locator('.learn-next').count()){
    const prev=await tab.innerText('#qCount');await tab.click('.learn-next');
    await tab.waitForFunction(s=>document.querySelector('#qCount').textContent!==s,prev);
   }
   await tab.locator('.opt').first().click();await tab.waitForSelector('#expl.on');
   assert.equal(await total(tab),51);
   opts.ended=true;await tab.reload();await tab.waitForSelector('#bookQuota nav');
   assert.equal(await total(tab),51);
  }
  assert.ok(!await tab.isVisible('#startBtn'));
  assert.ok(!await tab.isVisible('#bookSearch'));
  await ct.close();
 }
 console.log('Meicho OK: reading, last review, explanation, reload, competing tabs, 5 plans, expiry');
}
async function photos(b){
 const ctx=await pages(b),p=await ctx.newPage();
 for(const words of [['학교：学校','도서관：図書館','대학교：大学','친구：友達'],['意味記憶：言葉の意味や一般的な知識','手続き記憶：技能や動作に関する記憶','分散学習：時間を空けて練習する方法'],['apple：りんご','library：図書館','university：大学','friend：友達']]){
  await visit(p,'/quiz/','.card');await click(p,'photo');
  const pic=await p.evaluate(lines=>{
   const c=document.createElement('canvas');c.width=1420;c.height=lines.length*105+44;
   const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
   ctx.fillStyle='#181818';ctx.font='52px Hiragino Sans';
   lines.forEach((v,i)=>ctx.fillText(v,38,i*105+88));
   return c.toDataURL().split(',')[1];
  },words);
  await p.locator('#upload').setInputFiles({name:'printed.png',mimeType:'image/png',buffer:Buffer.from(pic,'base64')});
  await p.waitForFunction(()=>/誤読|検出|でした/.test(document.querySelector('#status')?.textContent),null,{timeout:72000});
  const text=await p.inputValue('#notes');
  await click(p,'generate');
  const answers=await p.locator('[data-field=a]').evaluateAll(items=>items.map(x=>x.value));
  console.log('05 OCR',text,answers);
  assert.deepEqual(answers,words.map(x=>x.split('：')[0]));
  if(answers[0]==='학교'){
   p.once('dialog',d=>d.accept());await click(p,'source');await click(p,'mask');
   await p.fill('#name','目隠し');
   await p.locator('#photoArea').scrollIntoViewIfNeeded();
   const box=await p.locator('#photoArea').boundingBox();
   await p.mouse.move(box.x+5,box.y+6);await p.mouse.down();
   await p.mouse.move(box.x+60,box.y+24,{steps:5});await p.mouse.up();
   await p.waitForSelector('#photoArea .cover');
   p.once('dialog',d=>d.accept());await click(p,'home');await click(p,'continueDraft');
   await p.waitForSelector('#photoArea .cover');await click(p,'masked');await save(p);
   await p.click('[aria-label="目隠しを解く"]');await p.waitForSelector('.picture .cover');
  }
 }
 await ctx.close();
}
async function membership(b){
 let release;
 const opts={app:'quiz',wait:new Promise(r=>release=r)};
 const ctx=await pages(b,opts),p=await ctx.newPage();
 await visit(p,'/quiz/','.quota');
 assert.match(await p.innerText('.quota'),/確認待ち/);
 assert.doesNotMatch(await p.innerText('.quota'),/無料|50問/);
 await click(p,'play');await click(p,'skip');await p.waitForSelector('.feedback');
 assert.equal(await p.locator('.akt-spot').count(),0);release();
 await p.waitForSelector('#akt-check',{state:'detached'});
 opts.fail=true;await visit(p,'/quiz/','#akt-check button');
 assert.doesNotMatch(await p.innerText('.quota'),/無料/);
 opts.fail=false;await p.click('#akt-check button');
 await p.waitForFunction(()=>document.querySelector('.quota')?.textContent.includes('1000'));
 await create(p,'一括作成',Array.from({length:105},(_,i)=>'用語'+i+'：説明その'+i).join('\n'));
 assert.equal(await p.locator('.question').count(),105);await save(p);
 await p.reload();await p.waitForSelector('.quota');
 assert.match(await p.innerText('.quota'),/105/);
 opts.cancel=true;
 await visit(p,'/premium/?app=quiz','#portal');assert.match(await p.innerText('#notice'),/終了日/);
 opts.cancel=false;opts.late=true;
 await visit(p,'/premium/?app=quiz','#portal');assert.match(await p.innerText('#notice'),/お支払いを確認できません/);
 opts.late=false;
 opts.ended=true;
 await visit(p,'/premium/?app=quiz','#portal');
 assert.match(await p.innerText('#notice'),/終了/);
 assert.equal(await p.innerText('#portal'),'過去の請求書を見る');
 assert.ok(!await p.locator('#account details').isVisible());
 await p.click('[data-interval=month]');await p.click('#back');
 assert.match(await p.innerText('#notice'),/終了/);
 await ctx.close();console.log('04,09,11 OK: pending access, retry, 105 saved, expired plan');
}
async function billingUI(b){
 let attempts=0;
 const opts={countCheckout:()=>attempts++},ctx=await pages(b,opts),p=await ctx.newPage();
 await visit(p,'/premium/?app=korean','[data-interval=month]:enabled');
 await p.click('[data-interval=month]');
 assert.ok(await p.isDisabled('#purchase'));
 await p.check('#noOverlap');
 assert.ok(await p.isEnabled('#purchase'));
 const tab=await ctx.newPage();
 await visit(tab,'/premium/?app=max','[data-interval=month]:enabled');
 await tab.evaluate(()=>new Promise(ready=>navigator.locks.request("akt-checkout",()=>new Promise(release=>{
   window.releaseCheckout=release;ready();
 }))));
 await p.click('#purchase');
 await p.waitForFunction(()=>document.querySelector('#notice').textContent.includes('別のタブ'));
 assert.equal(attempts,0);
 await tab.evaluate(()=>window.releaseCheckout());await tab.close();
 await p.evaluate(()=>{const b=document.querySelector('#purchase');b.click();b.click()});
 await p.waitForFunction(()=>document.querySelector('#notice').textContent.includes('開けませんでした'));
 assert.equal(attempts,1);
 assert.equal(await p.evaluate(()=>localStorage.getItem('akt-order-v2-korean')),null);
 await p.click('#back');await p.click('[data-interval=year]');
 assert.ok(await p.isDisabled('#purchase'));
 await p.click('#restoreFirst');await p.waitForSelector('#entered');
 opts.refunded=true;
 await p.fill('#entered','akt2.korean.sub_test.'+'0'.repeat(64));
 await p.press('#entered','Enter');await p.waitForSelector('#portal');
 assert.match(await p.innerText('#notice'),/全額返金.*自動更新/);
 assert.ok(!await p.isVisible('#rates'));
 await visit(p,'/premium/?app=max','#overlap');
 assert.ok(!await p.isVisible('#rates'));
 await ctx.close();
 console.log('Refund UI, restore, MAX overlap and duplicate check OK');
}
async function mix(b){
 for(const app of ['max','english','korean']){
  const ctx=await pages(b,{app}),p=await ctx.newPage();
  for(const mode of ['due','shuffle']){
   await visit(p,'/mix/','#legacy');await p.click('[data-mode='+mode+']');
   await p.click('#legacy');await p.waitForSelector('.qcard');
   assert.deepEqual(await p.evaluate(()=>[...new Set(sess.q.map(x=>x.lang))].sort()),['en','ko']);
   if(app==='english')assert.ok(await p.evaluate(()=>!eligible('ko','shuffle').some(it=>it.pro)));
  }
  await ctx.close();
 }
 console.log('08 OK: bilingual first session on all eligible plans, both modes');
}
async function publicPages(b){
 const opts={offline:true},ctx=await pages(b,opts),p=await ctx.newPage();
 await visit(p,'/premium/?app=max','#recheck');
 assert.doesNotMatch(await p.innerText('#notice'),/準備中/);
 assert.equal(await p.locator('#rates button:enabled').count(),0);
 opts.offline=false;await p.click('#recheck');await p.waitForSelector('#rates button:enabled');
 assert.match(await p.innerText('#discount'),/月払いより年5,560円/);assert.match(await p.innerText('#bundle'),/個別.*年5,400円/);
 for(const [url,selector] of [['/premium/','#rates'],['/korean/','#go'],['/quiz/','.quota'],['/meicho/','#startBtn']]){
  await visit(p,url,selector);
  if(url==='/korean/')await p.waitForFunction(()=>extraState==='ok'&&EXTRA.length>0);
  for(const width of [320,350,360,390,430,768,1280]){
   await p.setViewportSize({width,height:800});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),url+' overflow '+width);
   if(url==='/korean/'){
    const box=await p.locator('#syncChip span:last-child').boundingBox();
    assert.ok(box&&box.x+box.width<=width,'sync '+width);
   }
  }
 }
 for(const slug of ['','premium','meicho','quiz','mix']){
  await visit(p,'/'+(slug?slug+'/':''),slug==='mix'?'.mix-offer':'body');
  const card=await p.getAttribute('[property="og:image"]','content');
  assert.equal(card,origin+'/assets/share/'+(slug||'languages')+'.png');
  assert.equal(await p.getAttribute('[name="twitter:image"]','content'),card);
 }
 await visit(p,'/about/','main');assert.match(await p.innerText('main'),/無料で合計50問.*MAX.*1,000問/);
 await ctx.close();console.log('12–16 OK: status retry, prices, widths, social cards and limits');
}
(async()=>{
 const b=await pw[engine].launch();
 const server=live?null:await serve();
 try{
  console.log(engine,live?'live assets':'local build');
  const checks=process.argv.includes('meicho')?[books,bookLimit]:[billingUI,notebooks,books,bookLimit,membership,mix,publicPages,photos];
  for(const test of checks){
   try{await test(b)}catch(e){console.error(test.name,e.message.slice(0,550),e.stack.split('\n').find(x=>x.includes('check-language-ui.')));process.exitCode=1}
  }
  assert.deepEqual(errors,[]);
 }finally{await b.close();server?.close()}
})();
