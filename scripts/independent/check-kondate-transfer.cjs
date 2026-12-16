// Run against a migration build. Intercept all traffic, including the popup.
const assert = require('node:assert/strict');
const pw = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const old = process.env.FREE_HOST || 'https://kondate.akitosite.com';
const target = process.env.KONDATE_ORIGIN || 'https://aktkondate.com';
assert(target && target !== old);
async function check(engine){
  const browser = await pw[engine].launch();
  try {
    const context = await browser.newContext({serviceWorkers:'block'});
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (![old,target].includes(url.origin) || !['/move/','/transfer/','/assets/move.js','/assets/receive.js'].includes(url.pathname)) return route.abort();
      return route.fulfill({path:'dist/kondate'+url.pathname+(url.pathname.endsWith('/')?'index.html':'')});
    });
    const page = await context.newPage();
    page.setDefaultTimeout(4000);
    await page.goto(old+'/move/');
    const key = 'karada-kondate-v1';
    const data = JSON.stringify({prof:{h:165,w:62},pref:{},logs:{},checked:{}});
    await page.evaluate(([k,v])=>{localStorage.setItem(k,v);localStorage.setItem('other','private')},[key,data]);
    const [popup] = await Promise.all([page.waitForEvent('popup'),page.click('#move')]);
    await popup.waitForSelector('#accept',{timeout:4000});
    assert.equal(new URL(popup.url()).origin,target);
    assert.equal(await popup.evaluate(()=>localStorage.length),0);
    await popup.click('#accept');
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('完了'));
    for (const tab of [page,popup]) assert.equal(await tab.evaluate(k=>localStorage.getItem(k),key),data);
    assert.equal(await popup.evaluate(()=>localStorage.length),1);
    console.log(engine,'transfer OK');
  } finally {await browser.close()}
}
check('chromium').then(()=>check('webkit'));
