const assert = require('node:assert/strict');
global.window = {};
require('./pro/chains.js');
require('./pro/dishes.js');
const ids = new Set();
let fiber = 0;
for (const [brand, {url, items}] of Object.entries(window.KondateChains)) {
  assert(items.length);
  for (const [name,size,values,source] of items) {
    const key = [brand,name,size].join(' ');
    assert.equal(new URL(source || url).protocol,'https:');
    assert(!ids.has(key) && name.length+brand.length+1<=100 && size && name.trim(),key);
    ids.add(key);
    assert([4,5].includes(values.length) && values.every(x=>Number.isFinite(x)&&x>=0),key);
    const [kcal,p,f,c,fib] = values;
    assert(kcal<=10000 && Math.abs(kcal-4*p-9*f-4*c)<=Math.max(30,kcal*.2),key);
    if(fib!=null){assert(fib<=c+0.1,key);fiber++}
  }
}
const dishes=Object.values(window.KondateDishes).flat();
assert(dishes.every(x=>x.length===4 && x.every(Number.isFinite)));
console.log(Object.keys(window.KondateChains).length+1,'chains',ids.size+dishes.length,'portions',fiber,'with fiber');
