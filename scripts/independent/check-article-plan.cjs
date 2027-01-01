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
 const answers={
  'english-words-before-sleep':'B　日曜の夜9時に日本語だけを見て答える',
  'korean-sound-relearning':'B　実際は 팔、聞こえたのは 발',
  'english-choice-recall':'B　傘の絵だけを見て英語で名前を言う',
  'english-review-intervals':'B　今日、1時間後、1週間後、3週間後',
  'english-flashcard-direction':'B　傘の絵だけを見て、英語で名前を言う',
  'english-speaking-pauses':'C　見本を閉じ、枕をもう一つ頼んでみる',
  'english-rl-listening':'B　初めて聞く人の声で一語だけ聞き、二択で答える',
  'english-gestures':'B　見本の傘を開く動きを自分でもまねて単語を言う',
  'english-subtitles-listening':'B　同じ係員の新しいセリフを音声だけで聞く',
  'habit-loop':'C　動画を開いて見る',
  'english-speaking-practice':'B　Right at the library?',
  'english-borrow-lend':'D　lent',
  'korean-restaurant-count':'A　두 명이에요.',
  'recall-after-correct':'C　빌리다',
  'lecture-notes-cloze':'B　3つの数を小さい順に並べたとき、真ん中の値を【中央値】という。',
 };
 for(const slug of Object.keys(answers))assert(slugs.some(x=>x.name===slug),slug);
 for(const {name} of slugs){
  await p.goto(origin+'/articles/'+name+'/');
  await fit();
  const practice=await p.locator('article a.button').first().getAttribute('href');
  assert.match(practice,/^\/(english|korean|quiz|meicho)\/$/);
  const target='/premium/?app='+practice.split('/')[1];
  const links=p.locator('a[href^="/premium/"]');
  assert.deepEqual(await links.evaluateAll(as=>as.map(a=>a.getAttribute('href'))),Array(3).fill(target));
  if(answers[name]){
   assert.equal(await p.locator('.article-trial').count(),1);
   const before=await p.evaluate(()=>JSON.stringify(localStorage));
   const choices=p.locator('.article-trial summary');
   assert.equal(await choices.count(),4);
   assert((await choices.allTextContents()).includes(answers[name]),name);
   for(let i=0;i<4;i++){
    await choices.nth(i).focus();
    if(i===0)await p.keyboard.press('Enter');else await choices.nth(i).click();
    const feedback=p.locator('.article-trial details[open] p');
    assert.equal(await feedback.count(),1);
    assert((await feedback.innerText()).startsWith((await choices.nth(i).textContent())===answers[name]?'正解':'惜しい'));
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
