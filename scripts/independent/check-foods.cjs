'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('./pro/composition');
require('./pro/foods');
require('./pro/backup');
const {items,search,calculate,groups,components,count}=KondateFoods;
const names=new Set(),recipes=new Set();
assert.equal(count,171);
for(const item of items.values()){
  assert(!names.has(item.name),item.name);
  names.add(item.name);
  if(item.parts){
    const signature=JSON.stringify(Object.entries(item.parts).sort());
    assert(!recipes.has(signature),item.name);
    recipes.add(signature);
  }
  const result=calculate(item,item.amount);
  assert(Number.isFinite(result.kcal),item.name);
  assert.equal(result.values.length,52);
  for(const row of [result.values,...groups.map(g=>components(item,item.amount,g))]){
    assert(row.every(v=>v===null || v==='Tr' || (Number.isFinite(v)&&v>=0)),item.name);
  }
}
assert(items.size>10000);
assert.equal(names.size-recipes.size,2538);
const rice=search('白米')[0];
assert.equal(rice.id,'01088');
const r=calculate(rice,150);
assert.deepEqual(r.values.slice(0,5),[234,3.75,0.45,55.65,2.25]);
assert.equal(r.values[9],43.5);
assert.equal(r.values[23],'Tr');
assert.equal(r.values[40],null);
assert.equal(components(rice,150,groups[0])[1],285);
assert.equal(components(rice,150,groups[1])[1],0.15);
const dish=search('おむらいす')[0];
assert.equal(calculate(dish,0.5).values[0]*2,calculate(dish,1).values[0]);
assert(search('豚バラ 白菜 鍋').length);
const data={profile:{sex:'male',height:170,weight:60,age:30,goal:'gain',activity:1.2,experience:'beginner',equipment:'gym',sessions:2,sleep:8,fatigue:1,diet:'normal'},inventory:[],checked:[],stretchDone:[],
  meals:[{id:'m',slot:'lunch',date:'2026-12-16',name:r.name,portion:r.portion,kcal:r.kcal,protein:r.protein,fat:r.fat,carbs:r.carbs,fiber:r.fiber,nutrition:{id:rice.id,amount:r.amount,values:r.values}}]};
const roundTrip=()=>KaradaBackup.parse(KaradaBackup.stringify(data));
assert.deepEqual(roundTrip().meals,data.meals);
data.meals[0].nutrition.values.pop();
assert.throws(roundTrip);
console.log(items.size,'foods including',recipes.size,'recipes,',count,'components OK');

require('./pro/sync');
const custom={id:'C:test',name:'プロテイン',basis:{base:30,unit:'g',values:{0:120,1:22,5:0,52:300}}};
const half=calculate(custom,15);
assert.equal(half.kcal,60);
assert.equal(half.protein,11);
assert.equal(half.fat,null);
assert.equal(half.values[5],0);
assert.equal(components(custom,15,groups[0])[0],150);
data.customFoods=[custom];
data.meals[0].nutrition={id:custom.id,amount:15,values:half.values,basis:custom.basis};
assert.deepEqual(roundTrip().customFoods,[custom]);
assert.deepEqual(roundTrip().meals,data.meals);
const other={...custom,id:'C:other'};
assert.deepEqual(KaradaSync.merge({},data,{customFoods:[other]}).customFoods,[other,custom]);
custom.basis.base=0;
assert.throws(roundTrip);
console.log('Custom nutrient scaling, backup, merge OK');
