// Run after build.py languages. No external network or real checkout.
const assert=require('node:assert/strict'),fs=require('node:fs');
const root=__dirname+'/dist/languages',origin='https://aktlanguages.com';
async function test(engine,width){
 const b=await require('playwright')[engine].launch();
 try{
 const p=await b.newPage({viewport:{width,height:810},serviceWorkers:'block'});
 p.setDefaultTimeout(4000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin)return r.abort();
  if(u.pathname.startsWith('/api/'))return r.fulfill({json:{enabled:false}});
  const file=root+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
  return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
 });
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url());
 const slugs=fs.readdirSync(root+'/articles',{withFileTypes:true}).filter(x=>x.isDirectory());
 assert(slugs.some(x=>x.name==='habit-loop'));
 for(const {name} of slugs){
  await p.goto(origin+'/articles/'+name+'/');
  await fit();
  const practice=await p.locator('article a.button').first().getAttribute('href');
  assert.match(practice,/^\/(english|korean|quiz|meicho)\/$/);
  const target='/premium/?app='+practice.split('/')[1];
  const links=p.locator('a[href^="/premium/"]');
  assert.deepEqual(await links.evaluateAll(as=>as.map(a=>a.getAttribute('href'))),Array(3).fill(target));
  if(name==='habit-loop'){
   const before=await p.evaluate(()=>JSON.stringify(localStorage));
   const choices=p.locator('.habit-trial summary');
   assert.equal(await choices.count(),4);
   for(let i=0;i<4;i++){
    await choices.nth(i).focus();
    if(i===0)await p.keyboard.press('Enter');else await choices.nth(i).click();
    const feedback=p.locator('.habit-trial details[open] p');
    assert.equal(await feedback.count(),1);
    assert((await feedback.innerText()).startsWith(i===2?'正解':'惜しい'));
    await fit();
   }
   assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),before);
  }
  await p.locator('article a[href^="/premium/"]').click();
  assert.equal(p.url(),origin+target);
  assert.equal(await p.locator('#chooser [aria-current=page]').getAttribute('href'),target.slice(9));
  assert.equal(await p.innerText('#monthly'),'480');
  assert.equal(await p.innerText('#yearly'),'3,800');
  await fit();
 }
 await p.goto(origin+'/premium/');
 assert.equal(await p.innerText('#monthly'),'1,280');
 assert.deepEqual(errors,[]);
 console.log(engine,width,slugs.length,'articles, quiz, plans and MAX passed');
 }finally{await b.close()}
}
(async()=>{await test('chromium',360);await test('webkit',1280)})().catch(e=>{console.error(e);process.exitCode=1});
