// Run after build.py kondate. Network, membership, clipboard and storage are isolated.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium,webkit} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const host = process.env.KONDATE_ORIGIN || 'https://aktkondate.com';

async function check(browser){
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    serviceWorkers:'block',timezoneId:'Asia/Tokyo',reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copied=t}}));
  let failed=false,returning=false,refunded=false,saved={revision:0,data:null};
  await p.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin!==host)return route.abort();
    const reply=json=>route.fulfill({json});
    if(url.pathname==='/pro/api/account')return reply({
      name:returning?null:'Pro会員',mode:'personal',sales:'live',mailReady:true,hasPassword:true,
      membership:{active:!returning,available:true,customer:true,state:refunded?'refunded':returning?'none':'active',until:1900000000}
    });
    if(url.pathname==='/pro/api/membership/refresh')return route.fulfill({status:424,json:{error:'通信失敗'}});
    if(url.pathname==='/pro/api/state'){
      if(req.method()==='PUT'){
        if(failed)return route.abort();
        saved=req.postDataJSON();saved.revision++;
      }
      return reply(saved);
    }
    const path='dist/kondate'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(path)?route.fulfill({path}):route.abort();
  });
  const view=async id=>p.click('.nav [data-view="'+id+'"]');
  const add=async()=>{
    await p.fill('#newFood','鶏むね肉');
    await p.fill('#newQty','300');
    await p.selectOption('#newUnit','g');
    await p.click('#addFood');
  };
  await p.goto(host+'/');
  await p.click('#prefBox summary');
  await p.fill('#ng','乳、ごはん');
  await p.fill('#home','ヨーグルト');
  await p.click('#gen');
  await p.waitForSelector('#dayList .meal');
  for(const selector of ['#dayList','#shop'])assert.doesNotMatch(await p.innerText(selector),/ヨーグルト|ごはん/);
  assert.doesNotMatch((await p.locator('#warn .warn').allInnerTexts()).join(' '),/ヨーグルト|ごはん/);
  await p.fill('#wt','-5');
  await p.reload();
  assert.notEqual(await p.inputValue('#wt'),'-5');
  await p.clock.setFixedTime(new Date('2026-12-16T23:59:00+09:00'));
  await p.goto(host+'/pro/');
  await p.check('#stretchList label:first-child input');
  await view('fridge');
  assert.equal(await p.locator('[data-qty]').count(),0);
  await add();await add();
  const chicken='#fullShop [data-shop=chicken]';
  assert.equal(await p.locator(chicken).count(),0);
  p.once('dialog',d=>d.accept());
  await p.click('[data-del="1"]');
  await p.check(chicken);
  await p.click('#undoFood');
  await p.fill('[data-qty="1"]','0');
  await p.press('[data-qty="1"]','Enter');
  assert.equal(await p.isChecked(chicken),false);
  await p.check(chicken);
  await view('today');
  await p.click('#copyShop');
  assert.doesNotMatch(await p.evaluate(()=>window.copied),/鶏むね肉/);
  await p.click('#copyAll');
  assert.match(await p.evaluate(()=>window.copied),/鶏むね肉 300g/);
  await view('profile');
  await p.selectOption('#diet','vegetarian');
  await p.click('#profileForm [type=submit]');
  await view('fridge');
  assert.doesNotMatch(await p.innerText('#fullShop'),/鶏むね肉|鮭/);
  failed=true;
  await add();await p.waitForSelector('#syncWarning');
  failed=false;
  await p.click('#syncAction');await p.waitForSelector('#syncWarning',{state:'hidden'});
  assert.equal(saved.data.inventory.length,3);
  await p.clock.setFixedTime(new Date('2026-12-17T00:05:00+09:00'));
  await view('today');
  assert.equal(await p.isChecked('#stretchList label:first-child input'),false);
  await view('diary');
  assert.equal(await p.inputValue('#mealDate'),'2026-12-17');
  await p.fill('#mealName','テストプロテイン');
  await p.click('#customAdd');
  assert.equal(await p.inputValue('#customName'),'テストプロテイン');
  await p.click('#customSave');
  assert.match(await p.innerText('#customError'),/1項目/);
  await p.fill('#customBase','30');
  await p.fill('#customValue0','120');
  await p.fill('#customValue1','22');
  await p.fill('#customValue5','0');
  await p.locator('#customNutrients summary').filter({hasText:'アミノ酸'}).click();
  await p.fill('#customValue52','300');
  assert(await p.evaluate(()=>customDialog.scrollWidth<=customDialog.clientWidth+1));
  await p.click('#customSave');
  await p.fill('#foodQty','15');
  assert.equal(await p.inputValue('#meal-kcal'),'60');
  assert.equal(await p.inputValue('#meal-protein'),'11');
  assert.equal(await p.inputValue('#meal-fat'),'');
  await p.click('#saveMeal');
  await p.click('#customList');
  await p.click('#customRows section .btn');
  await p.fill('#customValue0','150');
  await p.click('#customSave');
  await p.click('#customClose');
  await p.fill('#mealName','てすとぷろていん 60g');
  await p.locator('.home-choice').first().tap();
  assert.equal(await p.inputValue('#meal-kcal'),'300');
  await p.fill('#mealName','');
  await p.click('#customList');
  await p.click('#customRows section .btn');
  p.once('dialog',d=>d.accept());
  await p.click('#customDelete');
  assert.equal(await p.locator('#customRows section').count(),0);
  await p.click('#customClose');
  await p.click('#loggedMeals [data-edit-meal]');
  assert.equal(await p.inputValue('#meal-kcal'),'60');
  await p.fill('#foodQty','30');
  assert.equal(await p.inputValue('#meal-kcal'),'120');
  await p.click('#foodFacts > summary');
  await p.waitForSelector('#foodValues > dl');
  assert.match(await p.textContent('#foodValues'),/イソロイシン300 mg/);
  p.once('dialog',d=>d.accept());
  await p.click('#removeMeal');
  await p.fill('#mealName','白米 150g');
  await p.locator('.home-choice').first().tap();
  assert.equal(await p.inputValue('#meal-kcal'),'234');
  await p.fill('#foodQty','');
  assert.equal(await p.isVisible('#foodFacts'),false);
  assert.equal(await p.evaluate(()=>document.querySelector('#mealForm').checkValidity()),false);
  await p.fill('#foodQty','200');
  assert.equal(await p.inputValue('#meal-kcal'),'312');
  await p.click('#foodFacts > summary');
  await p.waitForSelector('#foodValues > dl');
  assert.match(await p.innerText('#foodValues'),/カリウム\s*58 mg/);
  await p.getByText('脂肪酸',{exact:true}).first().click();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.click('#saveMeal');
  await p.waitForSelector('#loggedMeals [data-edit-meal]');
  assert.match(await p.textContent('#diaryStats'),/171項目/);
  await p.click('#diaryStats .food-facts > summary');
  await p.waitForSelector('#diaryStats .food-facts > dl');
  assert.match(await p.innerText('#diaryStats'),/カリウム\s*58 mg/);
  await p.click('#loggedMeals [data-edit-meal]');
  assert.equal(await p.inputValue('#foodQty'),'200');
  p.once('dialog',d=>d.accept());
  await p.click('#removeMeal');
  await p.fill('#mealName','オムライス 0.5人前');
  await p.locator('.home-choice').first().tap();
  assert.equal(await p.inputValue('#foodQty'),'0.5');
  assert.match(await p.innerText('#foodExplain'),/推定/);
  await p.fill('#mealName','');
  assert.equal(await p.isVisible('#foodScale'),false);
  assert.equal(await p.locator('#mealBrand option').count(),17);
  for(const brand of await p.locator('#mealBrand option').allTextContents().then(v=>v.slice(1))){
    await p.selectOption('#mealBrand',brand);
    assert((await p.locator('#mealChoices section').count())>0,brand);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),brand);
  }
  await p.selectOption('#mealBrand','すき家');
  await p.getByRole('button',{name:'すき家 牛丼 並盛 695 kcal',exact:true}).click();
  assert.equal(await p.inputValue('#meal-protein'),'21.7');
  assert.match(await p.getAttribute('#mealSourceLink','href'),/zensho/);
  await p.selectOption('#mealBrand','');
  await p.fill('#mealName','マック ビッグマック');
  await p.getByRole('button',{name:'マクドナルド ビッグマック 単品 525 kcal',exact:true}).click();
  assert.equal(await p.inputValue('#meal-fat'),'28.1');
  await p.fill('#mealName','モスバーガー');
  await p.getByRole('button',{name:'モスバーガー モスバーガー 単品 372 kcal',exact:true}).click();
  assert.equal(await p.inputValue('#meal-fiber'),'3.4');
  await p.fill('#mealName','びっくりドンキー');
  assert.equal(await p.locator('#mealChoices button').count(),36);
  await p.fill('#mealName','びくどん ちーずばーぐ Ｍ');
  await p.getByRole('button',{name:'びっくりドンキー チーズバーグディッシュ Mサイズ 955 kcal',exact:true}).click();
  for(const [k,v] of Object.entries({kcal:'955',protein:'41.6',fat:'43.7',carbs:'95.7',fiber:''}))
    assert.equal(await p.inputValue('#meal-'+k),v);
  assert.equal(await p.inputValue('#mealPortion'),'Mサイズ');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.fill('#mealName','レギュラー');
  assert.equal(await p.inputValue('#meal-kcal'),'');
  await p.click('#mealChoices button:first-child');
  assert.equal(await p.inputValue('#meal-kcal'),'723');
  await p.click('#saveMeal');
  await p.waitForSelector('#loggedMeals [data-edit-meal]');
  const stats=await p.innerText('#diaryStats');
  assert.match(stats,/あと [0-9.]+ g/);
  assert.match(stats,/残り不明/);
  assert.match(stats,/取り入れて/);
  assert.doesNotMatch(stats,/鶏むね肉/);
  assert.equal(await p.textContent('#diaryStats .food-tip'),await p.textContent('#macroStats .food-tip'));
  await p.fill('#mealName','レギュラー');
  await p.locator('#mealChoices section').filter({hasText:'履歴'}).locator('button').click();
  assert.equal(await p.inputValue('#meal-kcal'),'723');
  await p.fill('#mealName','おにぎり');
  await p.fill('#meal-kcal','3000');
  await p.click('#saveMeal');
  assert.match(await p.innerText('#diaryStats'),/目安に達し/);
  assert.doesNotMatch(await p.innerText('#diaryStats'),/取り入れて/);
  await p.fill('#mealName','おにぎり');
  await p.fill('#mealDate','2026-12-16');
  await p.locator('#mealDate').blur();
  assert.equal(await p.inputValue('#mealName'),'おにぎり');
  returning=true;
  await p.goto(host+'/pro/?billing=success');
  await p.waitForSelector('#recheck');
  assert.equal(await p.isVisible('#subscribe'),false);
  assert.match(await p.innerText('#memberStatus'),/確認中/);
  refunded=true;
  await p.goto(host+'/pro/');
  await p.waitForSelector('#manage');
  assert.match(await p.innerText('#memberStatus'),/全額返金.*自動更新/);
  assert.equal(await p.isVisible('#subscribe'),false);
  assert.deepEqual(errors,[]);
}
(async()=>{
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch();
    try{await check(browser);console.log(engine.name(),'Kondate UI OK')}
    finally{await browser.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
