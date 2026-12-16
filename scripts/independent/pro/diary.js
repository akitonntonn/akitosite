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

    get('macroStats').innerHTML = Object.entries(fields).filter(([key]) => key !== 'kcal')
      .map(([key, label]) => {
        const actual = summary(items, key);
        const value = items.length > actual.unknown ? nf.format(actual.amount) + ' g' : '—';
        const coverage = actual.unknown ? ` · 不明 ${actual.unknown}件` : '';
        return `<div class="intake-row"><span>${label}</span><b>${value}</b><small>${target[key]==null?'目標設定を見直してください':'目安 '+nf.format(target[key])+' g'}${coverage}</small></div>`;
      }).join('');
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
