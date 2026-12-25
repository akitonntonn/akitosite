// Run after build.py kondate. Two isolated browser contexts, the real Worker and in-memory SQLite.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { createHash, randomUUID } = require('node:crypto');
const { webkit, chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const origin = 'https://aktkondate.com';
const egg = '[aria-label="卵の在庫（個）"]';
const plus = '[aria-label="卵を増やす"]';
const tick = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const saved = p => p.waitForFunction(() => document.querySelector('#saveStatus').textContent === 'アカウントに保存済み');
const value = (state, id) => state.inventory.find(x => x.id === id).qty;

function checkSteps() {
  require('./dist/kondate/pro/sync.js');
  const {merge,setQuantity} = globalThis.KaradaSync;
  const base = {inventory:[{id:'one',name:'豆腐',unit:'パック',qty:3.25}]};
  const taps = (from, ...changes) => {
    const next = structuredClone(from);
    const row = next.inventory[0];
    for (const change of changes) setQuantity(row, row.qty + change, true);
    return next;
  };
  const a = taps(base,1,1), b = taps(base,-1,-1);
  assert.equal(value(merge(base,a,b),'one'),3.25);
  assert.equal(value(merge(base,b,taps(base,-1)),'one'),0.25);
  assert.equal(merge(base,b,taps(base,-1,-1)),null,'negative total');
  assert.equal(merge(base,a,{inventory:[]}),null,'concurrent deletion');
  const manual = structuredClone(base);
  setQuantity(manual.inventory[0],4.25);
  assert.equal(merge(base,manual,taps(base,1)),null,'manual edit is not a tap');
  const long = taps(base,...Array(40).fill(1));
  assert.equal(merge(base,b,long),null,'cannot prove history overlap');
  const result = merge(long,taps(long,1),taps(long,1));
  assert.equal(value(result,'one'),45.25,'sliding history still merges recent taps');
  assert.equal(value(merge(long,result,taps(result,1)),'one'),46.25,'overlapping retry');
  console.log('Quantity history, bounds, decimal and deletion checks OK');
}

async function pair(browser, scenario) {
  const {default:worker} = await import('./dist/kondate/_worker.js');
  const db = new DatabaseSync(':memory:');
  for (const file of ['schema','credentials','subscriptions','recovery']) db.exec(fs.readFileSync(file+'.sql','utf8'));
  const env = {DB:{prepare(sql) {
    const stmt = db.prepare(sql);
    let params = [];
    return {
      bind(...values) { params = values; return this; },
      first: () => stmt.get(...params),
      run: () => ({meta:stmt.run(...params)})
    };
  }}};
  db.prepare("INSERT INTO members VALUES('test','test','pro',unixepoch()+3600)").run();
  const initial = {profile:{}, inventory:[
    {id:'egg', name:'卵', qty:3, unit:'個'}, {id:'rice', name:'米', qty:5, unit:'g'}
  ], meals:[]};
  db.prepare("INSERT INTO records VALUES('test',1,?)").run(JSON.stringify(initial));
  const errors = [];
  let hold, loseReply = false;
  const api = {
    state: () => JSON.parse(db.prepare("SELECT payload FROM records WHERE member_id='test'").get().payload),
    loseReply: () => { loseReply = true; },
    holdRead() {
      let start, release;
      const requested = new Promise((resolve,reject) => {
        const timer = setTimeout(() => reject(Error('Expected a state read')), 8000);
        start = () => { clearTimeout(timer); resolve(); };
      });
      const gate = new Promise(resolve => { release = resolve; });
      hold = () => { start(); return gate; };
      return { requested, release };
    }
  };
  const clients = [];
  try {
    for (const width of [1280,375]) {
      const p = await browser.newPage({viewport:{width,height:812},isMobile:width===375,
        hasTouch:width===375,serviceWorkers:'block'});
      clients.push(p);
      p.setDefaultTimeout(8000);
      const token = randomUUID()+randomUUID();
      db.prepare("INSERT INTO sessions VALUES(?,'test',unixepoch()+3600)").run(createHash('sha256').update(token).digest('hex'));
      p.on('pageerror',e => errors.push(e.message));
      await p.route('**/*',async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (['/pro/api/account','/pro/api/state'].includes(url.pathname)) {
          const method = req.method();
          if (hold && method === 'GET' && url.pathname.endsWith('/state')) {
            const wait = hold; hold = null; await wait();
          }
          const response = await worker.fetch(new Request(req.url(), {
            method, headers:{Cookie:'__Host-kondate='+token, Origin:origin, 'Content-Type':'application/json'},
            body:req.postData() ?? undefined
          }),env);
          if (method === 'PUT' && loseReply && response.ok) { loseReply = false; return route.abort(); }
          return route.fulfill({status:response.status,json:await response.json()});
        }
        const file = 'dist/kondate'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
        return fs.existsSync(file) ? route.fulfill({path:file}) : route.abort();
      });
      await p.goto(origin+'/pro/');
      await p.click('.nav [data-view="fridge"]');
      assert.equal(await p.inputValue(egg),'3');
    }
    await scenario(...clients,api);
    assert.deepEqual(errors,[]);
  } finally {
    await Promise.all(clients.map(p => p.close()));
    db.close();
  }
}

async function concurrent(a,b,api) {
  await a.click(plus); await saved(a);
  await b.tap(plus); await saved(b);
  assert.equal(value(api.state(),'egg'),5,'3 + 1 + 1');
  assert.equal(await b.inputValue(egg),'5');
  await a.evaluate(() => window.dispatchEvent(new Event('focus')));
  await a.waitForFunction(sel => document.querySelector(sel).value === '5',egg);
  await b.reload(); await b.click('.nav [data-view="fridge"]');
  assert.equal(await b.inputValue(egg),'5');
  await a.click(plus); await saved(a);
  await b.tap('[aria-label="卵を減らす"]'); await saved(b);
  assert.equal(value(api.state(),'egg'),5,'5 + 1 - 1');
}

async function editing(a,b,api) {
  await a.fill('#newFood','豆腐'); await a.click('#addFood'); await saved(a);
  const gate = api.holdRead();
  const response = b.waitForResponse(r => r.url().endsWith('/api/state') && r.request().method()==='GET');
  await b.tap('[aria-label="卵を減らす"]');
  await gate.requested;
  const rice = b.locator('[aria-label="米の在庫（g）"]');
  await rice.fill('1');
  gate.release();
  await (await response).finished(); await tick(b);
  const focused = await rice.evaluate(el => el === document.activeElement);
  await b.keyboard.type('2');
  await b.keyboard.press('Enter');
  await saved(b);
  assert.deepEqual([focused,await rice.inputValue(),value(api.state(),'rice')],[true,'12',12]);
  assert.equal(value(api.state(),'egg'),2);
  assert.equal(await b.inputValue(egg),'2');
  assert.equal(api.state().inventory.at(-1).name,'豆腐');
  await b.reload(); await b.click('.nav [data-view="fridge"]');
  assert.equal(await rice.inputValue(),'12');
}

async function refreshDuringEdit(a,b,api) {
  await a.click(plus); await saved(a);
  const gate = api.holdRead();
  const response = b.waitForResponse(r => r.url().endsWith('/api/state') && r.request().method()==='GET');
  await b.evaluate(() => window.dispatchEvent(new Event('focus')));
  await gate.requested;
  const rice = b.locator('[aria-label="米の在庫（g）"]');
  await rice.fill('1');
  gate.release();
  await (await response).finished(); await tick(b);
  assert.equal(await rice.inputValue(),'1');
  await b.keyboard.press('Escape');
  await b.waitForFunction(sel => document.querySelector(sel).value === '4',egg);
  assert.equal(await rice.inputValue(),'5');
  assert.equal(value(api.state(),'rice'),5);
}

async function retry(a,b,api) {
  api.loseReply();
  await b.tap(plus);
  await b.waitForSelector('#syncWarning');
  assert.equal(value(api.state(),'egg'),4);
  await a.click(plus); await saved(a);
  await b.click('#syncAction'); await saved(b);
  assert.equal(value(api.state(),'egg'),5);
  assert.equal(await b.inputValue(egg),'5');
}

async function absolute(a,b,api) {
  await a.fill(egg,'7'); await a.press(egg,'Enter'); await saved(a);
  await b.fill(egg,'12'); await b.press(egg,'Enter');
  await b.waitForSelector('#syncWarning');
  assert.match(await b.innerText('#syncReason'),/入力 12個.*保存済み 7個/);
  assert.equal(value(api.state(),'egg'),7);
  assert.equal(await b.inputValue(egg),'12');
  await b.fill(egg,'15'); await b.press(egg,'Enter');
  const warning = () => b.innerText('#syncReason');
  assert.match(await warning(),/入力 15個.*保存済み 7個/);
  assert.doesNotMatch(await warning(),/入力 12個/);
  await b.tap(plus);
  assert.match(await warning(),/入力 16個.*保存済み 7個/);
  await b.fill(egg,'7'); await b.press(egg,'Enter');
  assert.doesNotMatch(await warning(),/入力 (12|15|16)個/);
  assert.match(await warning(),/未保存/);
  assert.equal(value(api.state(),'egg'),7);
}

(async()=>{
  checkSteps();
  for (const engine of [webkit,chromium]) {
    const browser = await engine.launch();
    try {
      for (const scenario of [concurrent,editing,refreshDuringEdit,retry,absolute]) {
        try {
          await pair(browser,scenario);
          console.log(engine.name(),scenario.name,'OK');
        } catch (e) {
          console.error(engine.name(),scenario.name,e);
          process.exitCode = 1;
        }
      }
    } finally { await browser.close(); }
  }
})().catch(e => { console.error(e); process.exitCode=1; });
