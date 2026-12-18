const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(file,'utf8');
function part(source, start, end) {
  const i = source.indexOf(start), j = source.indexOf(end,i);
  assert(i>=0 && j>i,start);
  return source.slice(i,j);
}
const {catalog,meals,workout,exercises,available,shopping}=vm.runInNewContext(
  read('pro/composition.js')+';'+read('pro/rotation.js')+';KaradaRotation',{window:{}});
const date=i=>new Date(Date.UTC(2026,11,28+i)).toISOString().slice(0,10);
assert.equal(catalog.length,100);
assert.equal(new Set(catalog.map(d=>d.dish)).size,100);
assert.equal(exercises.length,100);
assert.equal(new Set(exercises.map(e=>e.name)).size,100);
for(const d of catalog){
  assert(d.method && d.ingredients.length && d.kcal>0 && d.protein>=0,d.dish);
  assert(d.ingredients.every(r=>r.qty>0 && r.grams>0 && r.unit));
}
const dishes=new Set(),moves=new Set();
for(const diet of ['normal','fish','vegetarian']){
  for(let i=0;i<60;i++){
    const menu=meals(date(i),diet);
    assert.equal(menu.reduce((sum,m)=>sum+m.share,0),100);
    assert.equal(new Set(menu.map(m=>m.dish)).size,4);
    for(const meal of menu){
      dishes.add(meal.dish);
      if(diet!=='normal')assert.notEqual(meal.group,'chicken');
      if(diet==='vegetarian')assert.notEqual(meal.group,'fish');
      const variants=[0,1,2,3].map(a=>meals(date(i),diet,a).find(m=>m.id===meal.id).dish);
      assert.equal(new Set(variants).size,4);
      assert(!variants.includes(meals(date(i+1),diet).find(m=>m.id===meal.id).dish));
    }
  }
}
assert.equal(dishes.size,100);
assert.equal(shopping([0,1,2].map(i=>meals(date(i),'normal'))).find(r=>r.id==='chicken').qty,600);
const stock=r=>r.name==='木綿豆腐'?1:0;
assert.equal(meals(date(0),'normal',0,stock)[1].group,'plant');
const plan=(i,kcal,logged=[])=>meals(date(i),'normal',0,undefined,0,{kcal},logged);
assert(Array.from({length:20},(_,i)=>plan(i,2700)[1].kcal>plan(i,1500)[1].kcal).some(Boolean));
assert(Array.from({length:20},(_,i)=>plan(i,2300)[1].kcal>plan(i,2300,[{slot:'breakfast',kcal:1500}])[1].kcal).some(Boolean));
for(const equipment of ['body','gym','dumbbell']){
 for(const experience of ['beginner','intermediate','advanced']){
  for(const sessions of [2,3,4]){
    const profile={equipment,sessions,fatigue:2,experience},history={};
    const week={2:'-f--f--',3:'f-u-l--',4:'ul-ul--'}[sessions];
    const pool=available(profile);
    for(let i=0;i<210;i++){
      const w=workout(date(0),profile,i);
      assert.equal(JSON.stringify(w),JSON.stringify(workout(date(i),profile)));
      assert.equal(w.type==='recovery'?'-':w.type[0],week[i%7]);
      assert.equal(workout(date(i),{...profile,fatigue:3}).exercises.length,0);
      if(w.type==='recovery')continue;
      const last=history[w.type]??=[];
      last.push(w.label);
      assert.equal(new Set(last.slice(-3)).size,Math.min(last.length,3));
      assert.equal(new Set(w.exercises.map(e=>e[0])).size,5);
      assert(w.exercises.every(e=>e.length===3 && /[回秒] × [23]$/.test(e[1])));
      assert.equal(new Set([0,1,2].map(a=>workout(date(i),profile,0,a).exercises.map(e=>e[0]).join('/'))).size,3);
      for(const [name] of w.exercises){
        moves.add(name);
        const e=pool.find(x=>x.name===name);
        assert(e && ['body',equipment].includes(e.equipment));
        if(experience==='beginner')assert.equal(e.level,0);
      }
    }
  }
 }
}
assert.equal(moves.size,100);
const free=read('../../kondate/index.html');
const {R,cookingOptions,changeCooking}=vm.runInNewContext(
  part(free,'const R=[','/* ---------- state')+part(free,'const cookingOptions=', 'function gen(seed)')+
  ';({R,cookingOptions,changeCooking})');
assert.equal(Object.keys(cookingOptions).length,12);
for(const id of Object.keys(cookingOptions)){
  const d=R.find(x=>x.id===id);
  const options=[0,1].map(seed=>changeCooking(d,seed,()=>false));
  assert.equal(new Set(options.map(x=>x.n)).size,2);
  for(const other of options){
    for(const key of ['id','ing','k','p','f','c','fb','y'])assert.equal(other[key],d[key]);
    assert(other.st.length>=1);
  }
  for(const seed of [0,1])assert.equal(changeCooking(d,seed,()=>true),d);
}
console.log('Meal, cooking and workout rotation OK');
const context={window:{}};
for(const file of ['composition','rotation','habit','sync','backup'])vm.runInNewContext(read('pro/'+file+'.js'),context);
const h=context.KaradaHabit;
const beginner={experience:'beginner',equipment:'gym',startMode:'auto',sessions:3,fatigue:1};
const log=[];
const rate=(day,rating)=>log.push({id:date(day),rating,track:h.track(beginner),summary:'テスト'});
const level=i=>h.progress(log,beginner,date(i)).level;
assert.equal(h.plan(date(0),beginner,log,0,0).exercises.length,1);
rate(0,'easy');rate(2,'easy');
assert.equal(level(2),0);
assert.equal(level(3),1);
assert.equal(level(10),1);
rate(10,'small');rate(12,'steady');
assert.equal(level(13),1);
rate(14,'hard');
assert.equal(level(15),0);
for(let i=16;i<95;i+=2)rate(i,'easy');
assert.equal(level(99),15);
assert.equal(h.plan(date(0),{...beginner,fatigue:3},log,0,0).exercises.length,0);
assert.equal(h.plan(date(0),{...beginner,startMode:'regular'},log,0,0).exercises.length,5);
assert.equal(h.plan(date(0),{...beginner,startMode:'small',experience:'advanced'},log,0,0).exercises.length,1);
assert.equal(context.KaradaSync.merge({},{workouts:[log[0]]},{workouts:[log[1]]}).workouts.length,2);
assert.equal(context.KaradaSync.merge({},{workouts:[log[0]]},{workouts:[{...log[0],rating:'hard'}]}),null);
console.log('Habit stages, rest, bounds, sync and conflict checks OK');
const {guides,videos}=vm.runInNewContext(read('pro/form-guide.js')+';KaradaGuide');
assert.equal(guides.size,100);
for(const {name} of exercises){
  assert(guides.has(name),name);
  const steps=guides.get(name);
  assert.equal(steps.length,3);
  assert(steps.every(s=>s.length>=10),name);
}
for(const [name,path] of Object.entries(videos)){
  assert(guides.has(name));
  assert.match(path,/^[a-z-]+\/vid-\d+$/);
}
console.log(guides.size,'exercise guides and',Object.keys(videos).length,'video mappings OK');
