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
assert.equal(names.size-recipes.size,2540);
for(const q of ['枝豆','えだまめ','エダマメ','ゆで枝豆','茹で枝豆'])assert.equal(search(q)[0].id,'06016',q);
// Match the same foods in the same order, including multi-ingredient searches.
for(const [canonical,...variants] of [
  ['鮭 キャベツ','しゃけ キャベツ','シャケ きゃべつ','ｼｬｹ　ｷｬﾍﾞﾂ','さけ キャベツ'],
  ['鮭おにぎり','しゃけおにぎり'],['タラ','鱈'],['ホタテ','帆立'],['イカ','烏賊'],['あさり','浅蜊'],
  ['長ねぎ','長葱','ながねぎ'],['まいたけ','舞茸'],['れんこん','蓮根'],['ごぼう','牛蒡'],
  ['ニラ','韮'],['チンゲン菜','青梗菜'],['じゃがいも','馬鈴薯','ジャガ芋'],
  ['木綿豆腐','もめんどうふ'],['厚揚げ','あつあげ'],['油揚げ','あぶらあげ'],['牛ひき肉','ぎゅうひきにく']
]){
  const expected=search(canonical).map(item=>item.id);
  assert(expected.length,canonical);
  for(const query of variants)assert.deepEqual(search(query).map(item=>item.id),expected,query);
}
assert.equal(search('冷凍枝豆')[0].id,'06017');
assert.equal(search('生枝豆')[0].id,'06015');
assert.equal(calculate(search('枝豆')[0],50).kcal,59);
assert.equal(calculate(search('プロテイン')[0],14).kcal,54);
assert.equal(calculate(search('プロテインバー')[0],42).kcal,199);
assert.equal(calculate(search('プロテインバー')[0],42).fiber,null);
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

const {catalog,categories}=KondateFoods;
const grouped=[...categories.values()].flat();
assert.equal(catalog.length,items.size);
assert.equal(grouped.length,items.size);
assert.equal(new Set(catalog).size,items.size);
assert.equal(new Set(grouped).size,items.size);
assert.equal(categories.get('野菜')[0].id,'06016');
for(const [title,rows] of categories){
  assert(title && rows.length);
  for(const food of rows){
    assert.equal(food.category,title);
    assert.equal(food,items.get(food.id));
  }
}
console.log(categories.size,'catalog categories OK');

const quick=KondateFoods.quickGroups.flatMap(([,entries])=>entries);
assert.equal(quick.length,10000);
assert.equal(new Set(quick.map(([id])=>id)).size,10000);
const captions=quick.map(([id,label])=>{
  const food=items.get(id);
  assert(food,id);
  assert(Number.isFinite(calculate(food,food.amount).kcal));
  return label||food.name;
});
assert.equal(new Set(captions).size,10000);
assert.equal(quick.filter(([id])=>items.get(id).parts).length,7887);
assert.equal(new Set(KondateFoods.quickSections.map(([title])=>title)).size,KondateFoods.quickSections.length);
console.log('10000 unique shortcuts OK');

const groupNames=KondateFoods.quickGroups.slice(1).map(([name])=>name);
assert.deepEqual(KondateFoods.quickSections.flatMap(([,names])=>names).sort(),groupNames.sort());
assert.equal(new Set(groupNames).size,groupNames.length);
for(const [id] of quick.slice(500,2200)){
  assert.match(id,/^\d{5}$/);
  assert(KondateFoods.table[id]);
  assert.equal(calculate(items.get(id),100).kcal,KondateFoods.table[id][1][0]);
}

for(const [id] of quick.slice(2200)){
  const food=items.get(id);
  assert(food.parts && food.style && food.amount===1,id);
  const one=calculate(food,1),half=calculate(food,0.5);
  assert(one.kcal>0 && Math.abs(one.values[0]-half.values[0]*2)<0.001,id);
}
assert(KondateFoods.quickGroups.every(([,choices])=>choices.length<=50));
