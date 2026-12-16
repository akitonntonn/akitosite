'use strict';

window.KaradaDiary = (() => {
  const get = id => document.getElementById(id);
  const nf = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });
  const slots = { breakfast:'朝食', lunch:'昼食', dinner:'夕食', snack:'間食' };
  const fields = { kcal:'エネルギー', protein:'たんぱく質', fat:'脂質', carbs:'炭水化物', fiber:'食物繊維' };
  const today = () => KaradaPhase.today();
  const escape = value => String(value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[ch]);
  let data;
  let editing = null;
  let editingOriginal = null;
  let onChange;
  const normalize = s => s.normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
    .replace(/びくどん/g,'どんきー').replace(/かれー/g,'かりー').replace(/はんばーぐ/g,'ばーぐ')
    .replace(/ぎゅうどん/g,'牛丼').replace(/おやこどん/g,'親子丼').replace(/なみもり/g,'並盛')
    .replace(/だぶち/g,'だぶるちーずばーがー').replace(/[・()]/g,'');
  const catalog = {
    ...window.KondateChains,
    'びっくりドンキー': {
      url:'https://www.bikkuri-donkey.com/control-panel/uploads/2026/12/2026_1202_nutrition.pdf#page=2',
      aliases:'びくどん', note:'店内の通常盛り。一部店舗・持ち帰りは異なります。',
      items:Object.entries(window.KondateDishes||{}).flatMap(([name,values])=>
        values.map((v,i)=>[name,'SML'[i]+'サイズ',v]))
    }
  };
  const menus = [];
  for(const [brand,chain] of Object.entries(catalog)){
    const groups=new Map();
    for(const [dish,portion,[kcal,protein,fat,carbs,fiber],url] of chain.items){
      const name=brand+' '+dish;
      if(!groups.has(name))groups.set(name,[]);
      const search=normalize(name+portion).replace(/\s/g,'');
      const terms=[search,...chain.aliases.split(' ').map(alias=>normalize(alias+dish+portion).replace(/\s/g,''))];
      groups.get(name).push({name,portion,kcal,protein,fat,carbs,fiber,terms,url:url||chain.url});
    }
    for(const [name,options] of groups)menus.push({brand,name,options,chain});
  }
  const nutrients = Object.keys(fields);
  let filled = null;
  const foods=window.KondateFoods;
  let selected=null;
  const precise=new Intl.NumberFormat('ja-JP',{maximumFractionDigits:3});
  const readable=v=>v==='Tr'?'微量':v>0&&v<0.001?'0.001未満':precise.format(v);
  const sourceTitle='文部科学省「日本食品標準成分表（八訂）増補2023年」から引用・加工';
  function nutrientTable(records,group) {
    const rows=records.map(r=>group?foods.components(foods.items.get(r.nutrition?.id),r.nutrition?.amount,group):
      r.nutrition?.values||foods.keys.map(k=>r[k]));
    const {labels,units}=group||foods;
    return '<dl>'+labels.map((label,i)=>{
      let total=0,known=0,trace=false;
      for(const row of rows){
        const v=row[i];
        if(v==='Tr'){trace=true;known++}
        else if(Number.isFinite(v)){known++;total+=v}
      }
      const partial=known<records.length;
      const value=!known?'不明':(partial?'判明分 ':'')+(total===0&&trace?'微量':
        readable(total)+' '+units[i]+(trace?'＋微量':''));
      return '<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
    }).join('')+'</dl>';
  }
  function nutrientRows(records){
    return nutrientTable(records)+foods.groups.map(group=>
      '<details><summary>'+group.title+'</summary>'+nutrientTable(records,group)+'</details>'
    ).join('')+'<small>表の数値には推定値を含みます。微量は合計に加えず、未収載・未入力は不明と表示します。内訳や換算値は重複して足さないでください。</small>';
  }
  // Build the long nutrient lists only when a disclosure is opened.
  function expandFacts(container,records){
    const fact=container.querySelector('.food-facts');
    if(!fact)return;
    fact.ontoggle=()=>{
      if(!fact.open)return;
      fact.ontoggle=null;
      fact.insertAdjacentHTML('beforeend',nutrientRows(records));
    };
  }
  function dailyFacts(records){
    if(!foods||!records.some(r=>r.nutrition))return '';
    return '<details class="food-facts"><summary>今日の成分の合計（'+foods.count+'項目）</summary></details>';
  }
  function clearScale(){
    selected=null;
    get('foodScale').hidden=get('foodQty').disabled=get('foodFacts').hidden=true;
    get('foodFacts').open=get('foodBreakdown').open=false;
    get('portionField').hidden=false;
    get('foodQty').setCustomValidity('');
  }
  function updateFacts(){
    const values=selected.values;
    const known=values.filter(v=>v!=null).length;
    get('foodFacts').querySelector('summary').textContent='成分の内訳（基本 '+known+' / '+values.length+' 項目に値あり）';
    const facts=get('foodFacts');
    const refresh=()=>{if(facts.open)get('foodValues').innerHTML=nutrientRows([{nutrition:selected}])};
    facts.ontoggle=refresh;
    refresh();
    get('foodFacts').hidden=false;
  }
  function showScale(item,food,amount,values){
    selected={id:food.id,amount,values:values.slice()};
    const qty=get('foodQty'),unit=food.parts?'人前':'g';
    get('foodUnit').textContent=unit;
    get('foodScale').hidden=qty.disabled=false;
    get('portionField').hidden=true;
    qty.value=amount;
    qty.max=food.parts?10:2000;
    get('foodPresets').replaceChildren();
    for(const n of food.parts?[0.5,1,1.5]:[50,100,150]){
      const b=document.createElement('button');
      b.type='button';
      b.textContent=n+unit;
      b.onclick=()=>{qty.value=n;qty.oninput()};
      get('foodPresets').append(b);
    }
    get('foodBreakdown').hidden=!food.parts;
    if(food.parts){
      get('foodExplain').textContent='1人前の材料からの推定です。加熱による変化、残した汁や調味料は反映しません。';
      get('foodParts').textContent='1人前 ｜ '+Object.entries(food.parts).map(([id,g])=>foods.table[id][0]+' '+g+'g').join('、');
    }else get('foodExplain').textContent='可食部の重さを入力してください。成分表の食品番号 '+food.id+' ｜ '+foods.table[food.id][0];
    get('mealSource').hidden=false;
    get('mealSourceNote').textContent=food.parts?'材料の成分値を合算した推定。':'可食部100gあたりの値から計算。';
    get('mealSourceLink').textContent=sourceTitle+' ↗';
    get('mealSourceLink').href=foods.source;
    get('mealHint').textContent=item.portion+' ・ '+item.kcal+' kcal　量を変えると全項目を再計算します。';
    updateFacts();
  }
  function fillValues(item){
    get('mealPortion').value=item.portion;
    filled={mealPortion:item.portion};
    for(const key of nutrients){
      const id='meal-'+key;
      get(id).value=item[key]??'';
      filled[id]=get(id).value;
    }
  }
  function setupScale(){
    const qty=get('foodQty');
    qty.oninput=()=>{
      if(!selected)return;
      qty.setCustomValidity('');
      const food=foods.items.get(selected.id);
      if(!qty.validity.valid){
        get('foodFacts').hidden=true;
        get('mealHint').textContent='食べた量を入力してください。';
        fillValues({portion:''});
        return;
      }
      const item=foods.calculate(food,qty.valueAsNumber);
      fillValues(item);
      selected={id:food.id,amount:item.amount,values:item.values};
      get('mealHint').textContent=item.portion+' ・ '+item.kcal+' kcal　全項目を再計算しました。';
      updateFacts();
    };
    get('foodManual').onclick=()=>{
      clearScale();
      get('mealSource').hidden=true;
      get('mealHint').textContent='手入力では下の5項目だけを保存します。';
      get('mealPortion').focus();
    };
  }
  function homeChoice(food,weight){
    const amount=weight||food.amount;
    const item=foods.calculate(food,amount);
    const section=document.createElement('section'),button=document.createElement('button');
    button.type='button';
    button.className='home-choice';
    button.innerHTML='<span><small>'+(food.parts?'料理・材料から推定':'食品成分表')+'</small><strong>'+escape(food.name)+'</strong></span><span>'+item.portion+'<br>'+item.kcal+' kcal</span>';
    button.onclick=()=>chooseMeal(item,false);
    section.append(button);
    return section;
  }

  function hideChoices() {
    get('mealChoices').hidden = true;
    get('mealChoices').replaceChildren();
  }
  function resetChoices() {
    clearScale();
    filled = null;
    hideChoices();
    get('mealHint').textContent = '食品はg、料理は人前で量を調整できます。候補にないものは手入力できます。';
    get('mealSource').hidden = true;
  }
  function chooseMeal(item, official) {
    const keys = ['mealPortion', ...nutrients.map(k=>'meal-'+k)];
    const values = [item.portion,...nutrients.map(k=>item[k] ?? '')];
    if(keys.some((id,i)=>get(id).value && get(id).value!==String(values[i]) && get(id).value!==filled?.[id])
      && !confirm('入力済みの量と栄養値を選んだ食事の内容に置き換えますか？'))return;
    get('mealName').value = item.name;
    clearScale();
    fillValues(item);
    hideChoices();
    get('mealSource').hidden = !official;
    if(official){
      get('mealSourceNote').textContent='公式値の目安（2026年12月確認）。'+official.note;
      get('mealSourceLink').textContent='公式の栄養情報 ↗';
      get('mealSourceLink').href=item.url;
    }
    get('mealHint').textContent = official
      ? item.portion+'・'+item.kcal+' kcal ｜ たんぱく質 '+item.protein+'g・脂質 '+item.fat+'g・炭水化物 '+item.carbs+'g'
      : '過去の記録から量と栄養値を入力しました。';
    const food=foods?.items.get(item.foodId||item.nutrition?.id);
    if(food)showScale(item,food,item.amount??item.nutrition.amount,item.values||item.nutrition.values);
    get('mealForm').querySelector(':scope > details').open = true;
    get('mealName').scrollIntoView({block:'nearest'});
  }
  function searchMeals() {
    const list=get('mealChoices');
    const query=get('mealName').value.normalize('NFKC').trim();
    const amountMatch=query.match(/(\d+(?:\.\d+)?)\s*(g|グラム|人前)$/i);
    const term=amountMatch?query.slice(0,amountMatch.index).trim():query;
    const words=normalize(term).split(/\s+/);
    const matches=s=>words.every(w=>normalize(s).replace(/\s/g,'').includes(w));
    hideChoices();
    const seen=new Set();
    function row(title,options,official){
      const section=document.createElement('section');
      section.textContent=title;
      const buttons=document.createElement('div');
      for(const item of options){
        const button=document.createElement('button');
        button.type='button';
        button.setAttribute('aria-label',title+' '+item.portion+' '+(item.kcal==null?'':item.kcal+' kcal'));
        const tag=document.createElement('strong');
        tag.textContent=item.portion||'記録を使う';
        button.append(tag,item.kcal==null?'':item.kcal+' kcal');
        button.onclick=()=>chooseMeal(item,official);
        buttons.append(button);
      }
      section.append(buttons);
      list.append(section);
    }
    const brand=get('mealBrand').value;
    const found=[];
    if(!amountMatch&&(words[0]||brand))for(const menu of menus){
      if(brand && brand!==menu.brand)continue;
      const options=menu.options.filter(o=>words.every(w=>o.terms.some(t=>t.includes(w))));
      if(options.length)found.push({...menu,options});
    }
    // Prefer a dish-name match to a size-only match (e.g. レギュラー).
    const rank=m=>words.filter(w=>normalize(m.name).includes(w)).length;
    found.sort((a,b)=>rank(b)-rank(a));
    const inputAmount=Number(amountMatch?.[1]);
    const onlyRecipes=amountMatch?.[2]==='人前';
    const home=brand||!foods?[]:foods.search(term).filter(f=>!amountMatch||(Boolean(f.parts)===onlyRecipes && inputAmount>=0.01 && inputAmount<=(onlyRecipes?10:2000) && Number(inputAmount.toFixed(2))===inputAmount));
    const homeRow=f=>({food:f,amount:inputAmount});
    // Show the best matches from both lists before the rest of a large category.
    const top=home.splice(0,4).map(homeRow);
    const listStart=found.length && (!top.length || (rank(found[0])>0 && top[0].food.priority===1))?1:0;
    found.splice(listStart,0,...top);
    found.splice(18,0,...home.slice(0,12).map(homeRow));
    found.push(...home.slice(12).map(homeRow));
    const draw=(start=0)=>{
      for(const m of found.slice(start,start+15)){
        if(m.food)list.append(homeChoice(m.food,m.amount));
        else row(m.name,m.options,m.chain);
      }
      if(found.length>start+15){
        const more=document.createElement('button');
        more.type='button';
        more.textContent='さらに表示（残り'+(found.length-start-15)+'品）';
        more.onclick=()=>{more.remove();draw(start+15)};
        list.append(more);
      }
    };
    draw();
    for(let i=data.meals.length-1;i>=0 && seen.size<5;i--){
      const item=data.meals[i],key=item.name+' '+item.portion;
      if((brand&&!item.name.startsWith(brand+' '))||seen.has(key)||!matches(key)||item.id===editing)continue;
      seen.add(key);
      row('履歴 ｜ '+item.name,[item],false);
    }
    list.hidden=!list.childElementCount;
    list.scrollTop=0;
    get('mealSource').hidden=true;
    get('mealHint').textContent=found.length?found.length+'品。量を選んで栄養値を入力し、「記録する」で保存。'
      : seen.size?'履歴から同じ量と栄養値を使えます。':words[0]?'候補がありません。そのまま手入力できます。':'店名や料理名を入力してください。';
  }
  function setupSearch(){
    setupScale();
    const input=get('mealName');
    const select=get('mealBrand');
    select.length=1;
    for(const brand of Object.keys(catalog))select.add(new Option(brand,brand));
    select.options[0].textContent='すべての食材・料理・チェーン店';
    select.onchange=()=>{
      if(filled || Object.hasOwn(catalog,input.value.trim()))input.value='';
      input.oninput();
    };
    input.oninput=()=>{
      if(filled)for(const [id,value] of Object.entries(filled))if(get(id).value===value)get(id).value='';
      resetChoices();
      searchMeals();
    };
    input.onfocus=()=>{if(!filled&&!editing)searchMeals()};
    get('mealForm').onkeydown=e=>{
      if(e.key==='Escape')hideChoices();
      if(e.target===input && !e.isComposing && !get('mealChoices').hidden && ['ArrowDown','Enter'].includes(e.key)){
        e.preventDefault();get('mealChoices').querySelector('button').focus();
      }
    };
    for(const id of ['mealPortion',...nutrients.map(k=>'meal-'+k)]){
      get(id).onfocus=hideChoices;
      get(id).oninput=()=>{
        if(!filled)return;
        delete filled[id];
        if(selected){
          selected.values[nutrients.indexOf(id.slice(5))]=get(id).value===''?null:get(id).valueAsNumber;
          updateFacts();
          get('mealHint').textContent='入力した項目だけ修正しました。量を変えると再計算します。';
          return;
        }
        get('mealHint').textContent='量の変更は栄養値に自動反映されません。実際に食べた分に調整してください。';
      };
    }
  }


  function entries(date) {
    return data.meals.filter(item => item.date === date);
  }

  function summary(items, key) {
    return {
      amount: items.reduce((sum, item) => sum + (item[key] ?? 0), 0),
      unknown: items.filter(item => item[key] == null).length
    };
  }

  function renderToday(target, suggestions) {
    const items = entries(today());
    const energy = summary(items, 'kcal');
    const remaining = Math.max(0, target.kcal - energy.amount);
    get('intakeHeadline').textContent = items.length
      ? `記録した食事 ${items.length}件 · 入力済み ${nf.format(energy.amount)} kcal`
      : '今日の食事記録はまだありません';
    get('intakeRemaining').textContent = energy.unknown
      ? `カロリー不明が${energy.unknown}件あるため、残りは計算できません。`
      : remaining > 0 ? `今日の目安まであと約 ${nf.format(remaining)} kcal`
        : '入力済みの食事で今日の目安に達しています。';

    const unlogged = suggestions.filter(meal => !items.some(item => item.slot === meal.id));
    const totalWeight = unlogged.reduce((sum, meal) => sum + meal.share, 0);
    let allocated = 0;
    get('mealList').innerHTML = suggestions.map(meal => {
      const logged = items.filter(item => item.slot === meal.id);
      if (logged.length) {
        return `<div class="meal"><div class="meal-time">${meal.icon}</div><div><h4>${meal.name} · 記録済み</h4><p>${logged.map(item => escape(item.name)).join('、')}</p></div><button class="btn ghost" data-log-slot="${meal.id}">追加</button></div>`;
      }
      const budget = energy.unknown ? null : meal === unlogged.at(-1)
        ? Math.max(0, Math.round(remaining) - allocated) : Math.floor(remaining * meal.share / totalWeight);
      allocated += budget ?? 0;
      const proposal = budget === 0 ? '食事量は空腹感や体調に合わせて調整してください。' : meal.dish;
      return `<div class="meal"><div class="meal-time">${meal.icon}</div><div><h4>${meal.name}</h4><p>${proposal}</p>${budget > 0 ? `<p>配分の目安 約 ${nf.format(budget)} kcal</p>` : ''}</div><button class="btn ghost" data-log-slot="${meal.id}">記録</button></div>`;
    }).join('');

    const examples = {
      protein: data.profile.diet==='vegetarian'?'豆腐や納豆':data.profile.diet==='fish'?'白身魚や豆腐':'鶏むね肉や豆腐',
      fat:'無塩ナッツやオリーブ油',carbs:'ごはんやいも類',fiber:'野菜やきのこ、豆類'
    };
    const gaps=[];
    const stats=Object.keys(examples).map(key=>{
      const {amount,unknown}=summary(items,key);
      const goal=target[key];
      const gap=goal==null?null:Math.round((goal-amount)*10)/10;
      const known=items.length>unknown;
      const label=fields[key];
      const status=gap==null?'目標未設定':!items.length?'未記録':
        unknown?'残り不明（未入力 '+unknown+'件）':gap>0?'あと '+nf.format(gap)+' g':'目安に到達';
      if(items.length && !unknown && gap>0)gaps.push({key,ratio:gap/goal});
      return '<div class="intake-row"><span>'+label+'</span><b>'+status+'</b><small>'+
        (known?(unknown?'判明分 ':'記録 ')+nf.format(amount)+' g':'—')+
        (goal==null?'':' ／ 目安 '+nf.format(goal)+' g')+'</small></div>';
    }).join('');
    gaps.sort((a,b)=>b.ratio-a.ratio);
    const next=gaps[0]?.key;
    const partial=nutrients.some(k=>summary(items,k).unknown);
    let tip='食事を記録すると、目標までの残りと次の食事のヒントが出ます。';
    if(items.length){
      if(target.protein==null)tip='体格と目標の設定を確認してください。';
      else if(energy.unknown)tip='カロリーが不明な食事があります。分かる範囲で追記しましょう。';
      else if(!remaining)tip=next?'エネルギーの目安に達しました。次回は食事の一部を'+examples[next]+'に替えて、'+fields[next]+'を意識してみましょう。':'エネルギーは今日の目安に達しました。';
      else if(next)tip='次の食事は'+fields[next]+'を意識して、'+examples[next]+'を取り入れてみましょう。';
      else tip=partial?'残りを計算するには、分かる範囲で栄養値を追記しましょう。':'記録した4項目は今日の目安に達しました。';
      if(partial)tip+=' 未公表・未入力の項目は不足と判定しません。';
    }
    const note='<div class="food-tip"><strong>次の食事のヒント</strong><p>'+tip+'</p><small>今日の記録に基づく目安です。アレルギーや食事制限に合う食品を選んでください。</small></div>';
    const details=dailyFacts(items);
    get('macroStats').innerHTML=stats+note+details;
    get('diaryStats').innerHTML='<h3>今日の栄養バランス</h3><p>'+get('intakeRemaining').textContent+'</p>'+stats+note+details;
    for(const id of ['macroStats','diaryStats'])expandFacts(get(id),items);
  }

  function renderEntries() {
    const list = get('loggedMeals');
    const items = entries(get('mealDate').value);
    list.innerHTML = items.length ? items.map(item => {
      const calories = item.kcal == null ? 'カロリー未入力' : nf.format(item.kcal) + ' kcal';
      const portion = item.portion ? ' · ' + escape(item.portion) : '';
      const info=item.nutrition && foods?'<details class="food-facts"><summary>'+ (item.nutrition.id.startsWith('R:')?'推定値':'食品成分表')+'・成分の内訳</summary></details>':'';
      return `<div class="diary-entry"><div><b>${escape(item.name)}</b><p>${slots[item.slot]}${portion} · ${calories}</p>${info}</div>
        <button class="btn ghost" type="button" data-edit-meal="${escape(item.id)}">編集</button></div>`;
    }).join('') : '<p class="empty">この日の食事記録はありません</p>';
    list.querySelectorAll('.diary-entry').forEach((el,i)=>expandFacts(el,[items[i]]));
  }

  function resetForm(slot = 'breakfast') {
    const date = get('mealDate').value || today();
    resetChoices();
    get('mealForm').reset();
    get('mealForm').querySelector(':scope > details').open=false;
    get('mealDate').max = today();
    get('mealDate').value = date;
    get('mealSlot').value = slot;
    editing = null;
    editingOriginal = null;
    get('saveMeal').textContent = '記録する';
    get('cancelMeal').hidden = true;
    get('removeMeal').hidden = true;
  }

  function enter(slot) {
    get('mealDate').value = today();
    resetForm(slot);
    renderEntries();
    get('mealName').focus();
  }

  function init(state, changed) {
    data = state;
    onChange = changed;
    setupSearch();
    resetForm();
    renderEntries();
    get('mealDate').onfocus = () => { get('mealDate').max = today(); };
    get('mealDate').onchange = () => {
      if(editing){
        const original=JSON.parse(editingOriginal);
        if(get('mealDate').value!==original.date&&!confirm('編集中の食事の記録日を変更しますか？'))get('mealDate').value=original.date;
      }
      renderEntries();
    };
    get('mealForm').onsubmit = event => {
      event.preventDefault();
      const name = get('mealName').value.trim();
      if (!name) { get('mealName').focus(); return; }
      const slot = get('mealSlot').value;
      const entry = {
        id: editing ?? crypto.randomUUID(), date: get('mealDate').value, slot, name,
        portion: get('mealPortion').value.trim()
      };
      for (const key of Object.keys(fields)) {
        const input = get('meal-' + key);
        entry[key] = input.value === '' ? null : input.valueAsNumber;
      }
      if(selected)entry.nutrition=selected;
      const index = data.meals.findIndex(item => item.id === editing);
      if (editing && editingOriginal !== JSON.stringify(data.meals[index])) {
        onChange();
        return;
      }
      if (index >= 0) data.meals[index] = entry;
      else data.meals.push(entry);
      resetForm(slot);
      renderEntries();
      onChange('食事を保存しました');
    };
    get('loggedMeals').onclick = event => {
      const button = event.target.closest('[data-edit-meal]');
      if (!button) return;
      if(hasDraft()&&!confirm('入力中の内容を破棄して編集しますか？'))return;
      const item = data.meals.find(row => row.id === button.dataset.editMeal);
      if (!item) return;
      resetChoices();
      get('mealBrand').value='';
      editing = item.id;
      editingOriginal = JSON.stringify(item);
      get('mealSlot').value = item.slot;
      get('mealName').value = item.name;
      get('mealPortion').value = item.portion;
      for (const key of Object.keys(fields)) get('meal-' + key).value = item[key] ?? '';
      const food=foods?.items.get(item.nutrition?.id);
      if(food){
        fillValues(item);
        showScale(item,food,item.nutrition.amount,item.nutrition.values);
      }
      get('saveMeal').textContent = '変更を保存';
      get('cancelMeal').hidden = false;
      get('removeMeal').hidden = false;
      get('mealName').focus();
    };
    get('cancelMeal').onclick = () => resetForm();
    get('removeMeal').onclick = () => {
      if (!editing) return;
      if (editingOriginal !== JSON.stringify(data.meals.find(item => item.id === editing))) {
        onChange();
        return;
      }
      if (!window.confirm('この食事記録を削除しますか？')) return;
      data.meals = data.meals.filter(item => item.id !== editing);
      resetForm();
      renderEntries();
      onChange('食事を削除しました');
    };
  }

  function hasDraft() {
    return editing !== null || ['mealName', 'mealPortion', ...Object.keys(fields).map(key => 'meal-' + key)]
      .some(id => get(id).value !== '');
  }

  function rollDay(previous){
    const date=get('mealDate');
    date.max=today();
    if(date.value===previous&&!hasDraft()){date.value=today();renderEntries()}
  }
  return { init, renderToday, enter, today, hasDraft, rollDay, refresh: renderEntries };
})();
