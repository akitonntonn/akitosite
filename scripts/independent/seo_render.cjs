// Isolated, read-only rendering of final production HTML routes supplied by seo_audit.py.
const fs = require('node:fs');
const {chromium} = require('playwright');

async function run() {
  const {urls, allowed} = JSON.parse(fs.readFileSync(0, 'utf8'));
  const browser = await chromium.launch();
  const results = {};
  try {
    for (const target of urls) {
      const context = await browser.newContext({serviceWorkers:'block'});
      const origin = new URL(target).origin;
      await context.route('**/*', route => {
        const req = route.request();
        const u = new URL(req.url());
        const script = req.resourceType() === 'script' && /^[a-z0-9/_-]+\.js$/i.test(u.pathname) && !u.search;
        const document = req.resourceType() === 'document' && u.href === target;
        if (req.method() !== 'GET' || u.origin !== origin || /\/api\//.test(u.pathname) || !(script || document))
          return route.abort();
        return route.continue();
      });
      try {
        const page = await context.newPage();
        const response = await page.goto(target,{waitUntil:'load',timeout:15000});
        const source = await response.text();
        results[target] = await page.evaluate(({html,allowed}) => {
          const initial = new DOMParser().parseFromString(html,'text/html');
          function inspect(doc) {
            const values = (sel,attr) => [...doc.querySelectorAll(sel)].map(el => attr ? el.getAttribute(attr) : el.textContent.trim());
            return {title:doc.title,h1:values('h1'),canonical:values('link[rel~=canonical i]','href'),
              robots:values('meta[name=robots i]','content'),googlebot:values('meta[name=googlebot i]','content')};
          }
          const before = inspect(initial), after = inspect(document);
          const changed = Object.keys(before).filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));
          const hrefs = doc => [...new Set([...doc.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')))];
          if (JSON.stringify(hrefs(initial))!==JSON.stringify(hrefs(document))) changed.push('links');
          const paths = new Set(allowed);
          const links = [...new Set([...document.querySelectorAll('a[href]')].map(a=>{
            const url = new URL(a.href);
            url.hash='';
            return url.href;
          }).filter(url=>paths.has(url)))];
          return {links,changes:changed.join(' ') || '差異なし', selected:document.querySelector('#chooser [aria-current=page]')?.textContent || '',
            unsafeCanonical:after.canonical.some(h=>h!==location.origin+location.pathname),
            excluded:[...after.robots,...after.googlebot].some(s=>/(^|[,\s])(none|noindex)([,\s]|$)/i.test(s))};
        },{html:source,allowed});
      } catch {
        results[target]={changes:'未確認'};
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  process.stdout.write(JSON.stringify(results));
}
run().catch(error=>{console.error(error.name);process.exitCode=2;});
