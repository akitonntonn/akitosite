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
  // A meal carries a copy of its original basis so editing a template never rewrites history.
  function foodFor(snapshot){
    return snapshot?.basis ? snapshot : foods?.items.get(snapshot?.id);
  }
  function setupCustom(){
    const dialog=get('customDialog'),form=get('customForm'),rows=get('customRows');
    const name=get('customName'),base=get('customBase'),unit=get('customUnit');
    const error=get('customError'),container=get('customNutrients');
    let original=null;
    const inputs=[];
    function fieldsFor(group,start,end,title){
      const section=document.createElement(title?'details':'div');
      if(title){
        const summary=document.createElement('summary');
        summary.textContent=title;
        section.append(summary);
      }
      const grid=document.createElement('div');
      grid.className='form-grid';
      for(let j=start;j<end;j++){
        const i=inputs.length;
        const field=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input');
        field.className='field';
        input.type='number';input.inputMode='decimal';input.min=0;input.max=i===0?10000:i<5?2000:100000000;
        input.step='any';input.id='customValue'+i;
        label.htmlFor=input.id;
        label.textContent=group.labels[j]+'（'+group.units[j]+'）';
        inputs.push(input);
        field.append(label,input);grid.append(field);
      }
      section.append(grid);container.append(section);
    }
    function openEditor(item){
      if(!inputs.length){
        fieldsFor(foods,0,6);
        fieldsFor(foods,6,21,'水分・コレステロール・ミネラル');
        fieldsFor(foods,21,35,'ビタミン');
        fieldsFor(foods,35,52,'その他の成分・換算値');
        for(const group of foods.groups)fieldsFor(group,0,group.labels.length,group.title);
      }
      original=item;
      form.reset();
      error.textContent='';
      name.value=item?.name??get('mealName').value.trim();
      const basis=item?.basis;
      base.value=basis?.base??selected?.amount??100;
      unit.value=basis?.unit??selected?.basis?.unit??(selected&&foods.items.get(selected.id)?.parts?'人前':'g');
      inputs.forEach((input,i)=>{
        input.value=basis?(basis.values[i]??''):(i<5?get('meal-'+nutrients[i]).value:'');
      });
      container.querySelectorAll('details').forEach(el=>el.open=false);
      get('customDelete').hidden=!item;
      get('customTitle').textContent=item?'マイ食品を編集':'自分の食品を登録';
      get('customSave').textContent=item?'変更を保存':'登録して食事に使う';
      rows.hidden=true;form.hidden=false;
      if(!dialog.open)dialog.showModal();
      dialog.scrollTop=0;
      name.focus();
    }
    function use(item){
      dialog.close();
      get('mealBrand').value='';
      chooseMeal(foods.calculate(item,item.basis.base),false);
    }
    function openList(){
      hideChoices();
      get('customTitle').textContent='マイ食品';
      form.hidden=true;rows.hidden=false;
      rows.textContent=data.customFoods.length?'食品名を押すと食事に使えます。':'まだ登録がありません。';
      for(const item of data.customFoods){
        const row=document.createElement('section'),pick=document.createElement('button'),edit=document.createElement('button');
        pick.textContent=item.name+'　'+item.basis.base+item.basis.unit;
        pick.onclick=()=>use(item);
        edit.textContent='編集';edit.className='btn ghost';edit.onclick=()=>openEditor(item);
        row.append(pick,edit);rows.append(row);
      }
      const add=document.createElement('button');
      add.className='btn ghost';add.textContent='＋ 自分の食品を登録';add.onclick=()=>openEditor(null);
      rows.append(add);
      if(!dialog.open)dialog.showModal();
      dialog.scrollTop=0;
    }
    function stale(){
      if(!original||JSON.stringify(original)===JSON.stringify(data.customFoods.find(x=>x.id===original.id)))return false;
      error.textContent='ほかの端末で変更されました。マイ食品から開き直してください。';
      return true;
    }
    unit.onchange=()=>{
      if(!original&&base.value==='100'&&!['g','ml'].includes(unit.value))base.value='1';
    };
    get('customAdd').onclick=()=>{hideChoices();openEditor(null)};
    get('customList').onclick=openList;
    get('customClose').onclick=()=>dialog.close();
    get('customDelete').onclick=()=>{
      if(!original||stale()||!confirm('マイ食品から削除しますか？ 記録済みの食事は残ります。'))return;
      data.customFoods=data.customFoods.filter(x=>x.id!==original.id);
      openList();onChange('マイ食品から削除しました');
    };
    form.oninput=()=>{error.textContent=''};
    form.addEventListener('invalid',e=>{
      const section=e.target.closest('details');
      if(section)section.open=true;
    },true);
    form.onsubmit=e=>{
      e.preventDefault();
      if(stale())return;
      if(!name.value.trim()){name.focus();return}
      const values={};
      inputs.forEach((input,i)=>{if(input.value!=='')values[i]=input.valueAsNumber});
      if(!Object.keys(values).length){error.textContent='栄養値を1項目以上入力してください。';return}
      const item={id:original?.id??'C:'+crypto.randomUUID(),name:name.value.trim(),basis:{base:base.valueAsNumber,unit:unit.value,values}};
      if(original){
        data.customFoods=data.customFoods.map(x=>x.id===item.id?item:x);
        openList();
      }else{
        data.customFoods.unshift(item);
        use(item);
      }
      onChange('マイ食品を保存しました');
    };
  }
  function nutrientTable(records,group) {
    const rows=records.map(r=>group?foods.components(foodFor(r.nutrition),r.nutrition?.amount,group):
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
    get('foodValues').replaceChildren();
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
    if(!facts.open)get('foodValues').replaceChildren();
    const refresh=()=>{if(facts.open&&selected)get('foodValues').innerHTML=nutrientRows([{nutrition:selected}])};
    facts.ontoggle=refresh;
    refresh();
    get('foodFacts').hidden=false;
  }
  function showScale(item,food,amount,values){
    selected={id:food.id,basis:food.basis,amount,values:values.slice()};
    const qty=get('foodQty'),unit=food.basis?.unit||(food.parts?'人前':'g');
    get('foodUnit').textContent=unit;
    get('foodScale').hidden=qty.disabled=false;
    get('portionField').hidden=true;
    qty.value=amount;
    qty.max=food.parts?10:2000;
    get('foodPresets').replaceChildren();
    const b=food.basis?.base??food.label?.base;
    for(const n of b?[b/2,b,b*2].filter(x=>x<=2000&&Number(x.toFixed(2))===x):food.parts?[0.5,1,1.5]:[50,100,150]){
      const b=document.createElement('button');
      b.type='button';
      b.textContent=n+unit;
      b.onclick=()=>{qty.value=n;qty.oninput()};
      get('foodPresets').append(b);
    }
    get('foodBreakdown').hidden=!food.parts;
    if(food.basis){
      get('foodExplain').textContent='マイ食品 ｜ 登録時の'+b+unit+'あたりの値から計算します。';
      get('mealSource').hidden=true;
      get('mealHint').textContent='量を変えると登録した栄養値を再計算します。';
      updateFacts();
      return;
    }
    if(food.label){
      get('foodExplain').textContent='メーカー表示の'+b+'gあたりの値から計算。範囲表示の成分は不明としています。';
      get('mealSource').hidden=false;
      get('mealSourceNote').textContent='お手元の商品の表示もご確認ください。';
      get('mealSourceLink').textContent='メーカーの栄養表示 ↗';
      get('mealSourceLink').href=food.label.url;
      get('mealHint').textContent=item.portion+' ・ '+item.kcal+' kcal';
      updateFacts();
      return;
    }
    if(food.parts){
      get('foodExplain').textContent='1人前の材料からの推定です。加熱による変化、残した汁や調味料は反映しません。';
      get('foodParts').textContent='1人前 ｜ '+Object.entries(food.parts).map(([id,g])=>foods.table[id][0]+' '+g+'g').join('、');
    }else get('foodExplain').textContent=(['06015','06016','06017'].includes(food.id)?
      'さやを除いた豆だけの重さを入力してください。':'可食部の重さを入力してください。')+'成分表の食品番号 '+food.id+' ｜ '+foods.table[food.id][0];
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
      const food=foodFor(selected);
      if(!qty.validity.valid){
        get('foodFacts').hidden=true;
        get('mealHint').textContent='食べた量を入力してください。';
        fillValues({portion:''});
        return;
      }
      const item=foods.calculate(food,qty.valueAsNumber);
      fillValues(item);
      selected={id:food.id,basis:food.basis,amount:item.amount,values:item.values};
      get('mealHint').textContent=item.portion+(item.kcal==null?'':' ・ '+item.kcal+' kcal')+'　全項目を再計算しました。';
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
    const amount=weight||food.basis?.base||food.amount;
    const item=foods.calculate(food,amount);
    const section=document.createElement('section'),button=document.createElement('button');
    button.type='button';
    button.className='home-choice';
    button.innerHTML='<span><small>'+(food.basis?'マイ食品':food.label?'メーカー表示':food.parts?'料理・材料から推定':'食品成分表')+'</small><strong>'+escape(food.name)+'</strong></span><span>'+escape(item.portion)+(item.kcal==null?'':'<br>'+item.kcal+' kcal')+'</span>';
    button.onclick=()=>chooseMeal(item,false);
    section.append(button);
    return section;
  }

  function hideChoices() {
    get('quickFoods').hidden=Boolean(get('mealName').value||get('mealBrand').value);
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
    const food=item.foodId?foodFor({...item,id:item.foodId}):foodFor(item.nutrition);
    if(food)showScale(item,food,item.amount??item.nutrition.amount,item.values||item.nutrition.values);
    get('mealForm').querySelector(':scope > details').open = true;
    get('mealName').scrollIntoView({block:'nearest'});
    return true;
  }
  function searchMeals() {
    const list=get('mealChoices');
    const query=get('mealName').value.normalize('NFKC').trim();
    // Only parse counters like 1本 when the name actually matches a saved food.
    const counter=query.match(/(\d+(?:\.\d+)?)\s*(ml|個|食|袋|本|杯|枚)$/i);
    const hasCounter=counter && !get('mealBrand').value && data.customFoods.some(f=>
      f.basis.unit===counter[2].toLowerCase() && normalize(f.name).includes(normalize(query.slice(0,counter.index).trim())));
    const amountMatch=hasCounter?counter:query.match(/(\d+(?:\.\d+)?)\s*(g|グラム|人前)$/i);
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
    const home=brand||hasCounter||!foods?[]:foods.search(term).filter(f=>!amountMatch||(Boolean(f.parts)===onlyRecipes && inputAmount>=0.01 && inputAmount<=(onlyRecipes?10:2000) && Number(inputAmount.toFixed(2))===inputAmount));
    const homeRow=f=>({food:f,amount:inputAmount});
    // Show the best matches from both lists before the rest of a large category.
    const top=home.splice(0,4).map(homeRow);
    // A dish name takes precedence over a match only in a product's variant.
    const best=top[0]?.food;
    const variantOnly=best && words.length===1 && best.name.includes('・') &&
      !foods.fold(best.name.split('・')[0]).includes(foods.fold(term)) &&
      foods.fold(best.name.split('・').slice(1).join('')).includes(foods.fold(term));
    const listStart=found.length && (!best || (rank(found[0])>0 && (best.priority===1||variantOnly)))?1:0;
    found.splice(listStart,0,...top);
    found.splice(18,0,...home.slice(0,12).map(homeRow));
    found.push(...home.slice(12).map(homeRow));
    if(!brand && words[0]){
      const custom=data.customFoods.filter(f=>matches(f.name) && (!amountMatch ||
        (inputAmount>=0.01 && inputAmount<=2000 && +inputAmount.toFixed(2)===inputAmount &&
          f.basis.unit===(hasCounter?counter[2].toLowerCase():onlyRecipes?'人前':'g'))));
      found.unshift(...custom.map(homeRow));
    }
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
  function setupQuickFoods(){
    const root=get('quickFoods');
    root.replaceChildren();
    if(!foods?.quickGroups)return;
    const more=document.createElement('details'),summary=document.createElement('summary');
    const total=foods.quickGroups.reduce((n,[,choices])=>n+choices.length,0);
    const count=total.toLocaleString('ja-JP');
    summary.textContent='定番の食品をもっと見る（全'+count+'品）';
    const filter=document.createElement('input'),family=document.createElement('select'),group=document.createElement('select');
    const status=document.createElement('small'),results=document.createElement('div');
    filter.type='search';
    filter.placeholder='定番'+count+'品を検索（例　枝豆）';
    filter.setAttribute('aria-label','定番食品を検索');
    filter.autocomplete='off';
    filter.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
    family.id='quickFamily';
    family.setAttribute('aria-label','定番食品・料理の種類');
    group.id='quickCategory';
    group.setAttribute('aria-label','食品の分類または料理の主材料');
    status.setAttribute('role','status');
    more.append(summary,filter,family,group,status,results);
    const sections=new Map(foods.quickGroups.map(([title,choices])=>[title,choices.map(([id,label])=>{
      const food=foods.items.get(id);
      const caption=label||food.name;
      return {food,caption,alternate:label?foods.fold(label):''};
    })]));
    const allChoices=Array.from(sections.values()).flat();
    for(const [label] of foods.quickSections)family.add(new Option(label));
    function setGroups(){
      const [,titles]=foods.quickSections[family.selectedIndex];
      group.replaceChildren();
      for(const title of titles){
        const label=title.split('｜').pop();
        group.add(new Option(label+'（'+sections.get(title).length+'品）',title));
      }
    }
    setGroups();
    function shortcut({food,caption}){
      const button=document.createElement('button');
      button.type='button';
      button.dataset.quickId=food.id;
      button.textContent=caption;
      if(food.parts){
        const badge=document.createElement('span');
        badge.className='quick-estimate';
        badge.textContent='推定';
        button.append(badge);
      }
      button.onclick=()=>{
        if(chooseMeal(foods.calculate(food,food.amount),false)){
          more.open=false;
          get('foodScale').scrollIntoView({block:'nearest'});
        }
      };
      return button;
    }
    const pinned=sections.get('').map(shortcut);
    root.append(...pinned,more);
    // Render only the active group or a page of search results on mobile.
    function update(){
      const words=filter.value.trim().split(/\s+/).map(foods.fold).filter(Boolean);
      const searching=words.length>0;
      family.hidden=group.hidden=searching;
      for(const button of pinned)button.hidden=searching;
      const matches=searching ? allChoices.filter(({food,alternate})=>
        words.every(word=>food.search.includes(word)||alternate.includes(word)||food.aliases.some(term=>term.includes(word)))) : sections.get(group.value);
      status.textContent=!searching?'':matches.length?matches.length+'品が見つかりました':'定番にありません。上の検索欄で全食品を検索できます。';
      results.replaceChildren();
      function page(start){
        const end=Math.min(matches.length,start+50);
        for(let i=start;i<end;i++)results.append(shortcut(matches[i]));
        if(end<matches.length){
          const next=document.createElement('button');
          next.type='button';
          next.textContent='さらに表示（残り'+(matches.length-end)+'品）';
          next.onclick=()=>{next.remove();page(end)};
          results.append(next);
        }
      }
      page(0);
    }
    function reset(){
      filter.value='';
      results.replaceChildren();
      for(const button of pinned)button.hidden=false;
      family.hidden=group.hidden=false;
      status.textContent='';
      if(more.open)update();
    }
    family.onchange=()=>{setGroups();update()};
    filter.oninput=group.onchange=update;
    more.ontoggle=()=>more.open?update():reset();
    get('mealForm').onreset=()=>queueMicrotask(()=>{setGroups();reset()});
  }
  function setupCatalog(){
    if(!foods?.catalog)return;
    const dialog=get('foodCatalog'),open=get('openCatalog'),group=get('catalogGroup'),query=get('catalogQuery');
    const rows=get('catalogRows'),prev=get('catalogPrev'),next=get('catalogNext');
    const fmt=n=>n.toLocaleString('ja-JP');
    const total=fmt(foods.catalog.length);
    open.hidden=false;
    open.textContent='登録済みの食品・料理から選ぶ（'+total+'品）';
    group.replaceChildren(new Option('すべての食品・料理',''));
    for(const [title,items] of foods.categories){
      group.add(new Option(title+'（'+fmt(items.length)+'品）',title));
    }
    const size=30;
    let start=0,results=[];
    function draw(){
      rows.replaceChildren();
      const end=Math.min(start+size,results.length);
      prev.disabled=start===0;
      next.disabled=end===results.length;
      get('catalogCount').textContent=end?fmt(start+1)+'〜'+fmt(end)+' / '+fmt(results.length)+'品':'0品';
      if(!end)rows.textContent='該当する食品がありません。分類や検索語を変えてください。';
      for(const food of results.slice(start,end)){
        const meal=foods.calculate(food,food.amount);
        const button=document.createElement('button');
        button.type='button';
        const kind=food.parts?'材料から推定':food.label?'メーカー表示':'食品成分表';
        button.innerHTML='<span><small>'+kind+'</small><strong>'+escape(food.name)+'</strong></span><span>'+
          escape(meal.portion)+'<br>'+meal.kcal+' kcal</span>';
        button.onclick=()=>{
          if(!chooseMeal(meal,false))return;
          get('mealBrand').value='';
          dialog.close();
          get('foodScale').scrollIntoView({block:'nearest'});
        };
        rows.append(button);
      }
      rows.scrollTop=0;
    }
    function filter(){
      const term=query.value.trim();
      results=term?foods.search(term).filter(f=>!group.value||f.category===group.value):
        foods.categories.get(group.value)||foods.catalog;
      start=0;
      draw();
    }
    group.onchange=query.oninput=filter;
    prev.onclick=()=>{start=Math.max(0,start-size);draw()};
    next.onclick=()=>{if(start+size<results.length){start+=size;draw()}};
    open.onclick=()=>{
      hideChoices();
      group.value=query.value='';
      filter();
      dialog.showModal();
    };
    get('catalogClose').onclick=()=>dialog.close();
  }
  function setupSearch(){
    setupCatalog();
    setupQuickFoods();
    setupScale();
    setupCustom();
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
    get('nextMenu').hidden = !unlogged.length || (!energy.unknown && remaining < 0.5);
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
      const recipe=budget===0?'':`<details class="recipe-note" data-recipe="${meal.id}"><summary>材料・作り方・変更</summary>
        <select aria-label="${meal.name}の料理"></select>
        <p>1人分の目安 · ${meal.ingredients.map(r=>escape(r.name)+r.qty+r.unit+(r.unit==="g"||r.unit==="ml"?"":"（約"+r.grams+"g）")).join('、')}</p>
        <p>主な材料の概算 約${meal.kcal} kcal・たんぱく質 ${meal.protein}g（食品成分表を使用。油・調味料を除く）</p>
        <p>${escape(meal.method)}</p><p>調味料は別途。肉・魚介・卵は中心まで火を通してください。</p></details>`;
      const proposal = budget === 0 ? '食事量は空腹感や体調に合わせて調整してください。' : meal.dish;
      return `<div class="meal"><div class="meal-time">${meal.icon}</div><div><h4>${meal.name}</h4><p>${proposal}</p>${budget > 0 ? `<p>配分の目安 約 ${nf.format(budget)} kcal</p>` : ''}${recipe}</div><button class="btn ghost" data-log-slot="${meal.id}">記録</button></div>`;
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
      const info=item.nutrition && foods?'<details class="food-facts"><summary>'+ (item.nutrition.basis?'マイ食品':item.nutrition.id.startsWith('P:')?'メーカー表示':item.nutrition.id.startsWith('R:')?'推定値':'食品成分表')+'・成分の内訳</summary></details>':'';
      return `<div class="diary-entry"><div><b>${escape(item.name)}</b><p>${slots[item.slot]}${portion} · ${calories}</p>${info}</div>
        <button class="btn ghost" type="button" data-edit-meal="${escape(item.id)}">編集</button></div>`;
    }).join('') : '<p class="empty">この日の食事記録はありません</p>';
    list.querySelectorAll('.diary-entry').forEach((el,i)=>expandFacts(el,[items[i]]));
  }

  function resetForm(slot = 'breakfast') {
    const date = get('mealDate').value || today();
    resetChoices();
    get('mealForm').reset();
    get('quickFoods').hidden=false;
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
      get('quickFoods').hidden=true;
      get('mealPortion').value = item.portion;
      for (const key of Object.keys(fields)) get('meal-' + key).value = item[key] ?? '';
      const food=foodFor(item.nutrition);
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
    return get('foodCatalog').open || get('customDialog').open || editing !== null || ['mealName', 'mealPortion', ...Object.keys(fields).map(key => 'meal-' + key)]
      .some(id => get(id).value !== '');
  }

  function rollDay(previous){
    const date=get('mealDate');
    date.max=today();
    if(date.value===previous&&!hasDraft()){date.value=today();renderEntries()}
  }
  return { init, renderToday, enter, today, hasDraft, rollDay, refresh: renderEntries };
})();
