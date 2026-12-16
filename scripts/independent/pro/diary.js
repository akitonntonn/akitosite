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
  function hideChoices() {
    get('mealChoices').hidden = true;
    get('mealChoices').replaceChildren();
  }
  function resetChoices() {
    filled = null;
    hideChoices();
    get('mealHint').textContent = '候補から選ぶか、そのまま手入力できます。';
    get('mealSource').hidden = true;
  }
  function chooseMeal(item, official) {
    const keys = ['mealPortion', ...nutrients.map(k=>'meal-'+k)];
    const values = [item.portion,...nutrients.map(k=>item[k] ?? '')];
    if(keys.some((id,i)=>get(id).value && get(id).value!==String(values[i]) && get(id).value!==filled?.[id])
      && !confirm('入力済みの量と栄養値を選んだ食事の内容に置き換えますか？'))return;
    get('mealName').value = item.name;
    filled = {};
    keys.forEach((id,i)=>{get(id).value=values[i];filled[id]=get(id).value});
    hideChoices();
    get('mealSource').hidden = !official;
    if(official){
      get('mealSourceNote').textContent='公式値の目安（2026年12月確認）。'+official.note;
      get('mealSourceLink').href=item.url;
    }
    get('mealHint').textContent = official
      ? item.portion+'・'+item.kcal+' kcal ｜ たんぱく質 '+item.protein+'g・脂質 '+item.fat+'g・炭水化物 '+item.carbs+'g'
      : '過去の記録から量と栄養値を入力しました。';
    get('mealForm').querySelector('details').open = true;
    get('mealName').scrollIntoView({block:'nearest'});
  }
  function searchMeals() {
    const list=get('mealChoices');
    const words=normalize(get('mealName').value.trim()).split(/\s+/);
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
    if(words[0]||brand)for(const menu of menus){
      if(brand && brand!==menu.brand)continue;
      const options=menu.options.filter(o=>words.every(w=>o.terms.some(t=>t.includes(w))));
      if(options.length)found.push({...menu,options});
    }
    // Prefer a dish-name match to a size-only match (e.g. レギュラー).
    const rank=m=>words.filter(w=>normalize(m.name).includes(w)).length;
    found.sort((a,b)=>rank(b)-rank(a));
    const draw=(start=0)=>{
      for(const m of found.slice(start,start+15))row(m.name,m.options,m.chain);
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
    const input=get('mealName');
    const select=get('mealBrand');
    select.length=1;
    for(const brand of Object.keys(catalog))select.add(new Option(brand,brand));
    select.options[0].textContent='すべての店舗（'+Object.keys(catalog).length+'チェーン）';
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
    get('macroStats').innerHTML=stats+note;
    get('diaryStats').innerHTML='<h3>今日の栄養バランス</h3><p>'+get('intakeRemaining').textContent+'</p>'+stats+note;
  }

  function renderEntries() {
    const list = get('loggedMeals');
    const items = entries(get('mealDate').value);
    list.innerHTML = items.length ? items.map(item => {
      const calories = item.kcal == null ? 'カロリー未入力' : nf.format(item.kcal) + ' kcal';
      const portion = item.portion ? ' · ' + escape(item.portion) : '';
      return `<div class="diary-entry"><div><b>${escape(item.name)}</b><p>${slots[item.slot]}${portion} · ${calories}</p></div>
        <button class="btn ghost" type="button" data-edit-meal="${escape(item.id)}">編集</button></div>`;
    }).join('') : '<p class="empty">この日の食事記録はありません</p>';
  }

  function resetForm(slot = 'breakfast') {
    const date = get('mealDate').value || today();
    resetChoices();
    get('mealForm').reset();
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
