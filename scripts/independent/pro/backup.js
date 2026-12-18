'use strict';

globalThis.KaradaBackup = (() => {
  const version = 'akt-karada-backup-v1';
  const maxBytes = 1_800_000;
  const mealSlots = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const isText = (value, max) => typeof value === 'string' && value.length <= max;
  const isDay = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const day = new Date(value + 'T00:00:00Z');
    return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
  };

  function validBasis(b){
    return isObject(b) && ['g','ml','人前','個','食','袋','本','杯','枚'].includes(b.unit) &&
      inRange(b.base,0.01,2000) && isObject(b.values) && Object.keys(b.values).length>0 &&
      Object.entries(b.values).every(([k,v])=>/^(0|[1-9]\d{0,2})$/.test(k) && +k<171 &&
        inRange(v,0,+k===0?10000:+k<5?2000:100000000));
  }

  function validProfile(p) {
    return isObject(p) && ['male','female'].includes(p.sex) &&
      inRange(p.height, 130, 220) && inRange(p.weight, 35, 250) && inRange(p.age, 18, 80) &&
      ['gain','lose','maintain'].includes(p.goal) && [1.2, 1.375, 1.55, 1.725].includes(p.activity) &&
      (p.startMode==null || ['auto','small','regular'].includes(p.startMode)) &&
      (p.cue==null || ['free','brush','home','lunch','bath'].includes(p.cue)) &&
      ['beginner','intermediate','advanced'].includes(p.experience) &&
      ['body','dumbbell','gym'].includes(p.equipment) && [2, 3, 4].includes(p.sessions) &&
      inRange(p.sleep, 0, 14) && [1, 2, 3].includes(p.fatigue) &&
      ['normal','fish','vegetarian'].includes(p.diet) &&
      (p.targetWeight == null || inRange(p.targetWeight, 35, 250)) &&
      (!p.targetDate || isDay(p.targetDate)) &&
      (p.targetDirection == null || ['gain','lose','maintain'].includes(p.targetDirection)) &&
      (p.targetReached == null || typeof p.targetReached === 'boolean');
  }

  function uniqueRows(rows, validRow) {
    const ids = new Set();
    if (!Array.isArray(rows)) return false;
    return rows.every(row => {
      if (!isObject(row) || !row.id || !isText(row.id, 100) || ids.has(row.id) || !validRow(row)) return false;
      ids.add(row.id);
      return true;
    });
  }

  function parse(text) {
    if (new TextEncoder().encode(text).length > maxBytes) throw new Error('このファイルは取り込めるサイズを超えています。');
    let backup;
    try { backup = JSON.parse(text); } catch {}
    const data = backup?.data;
    if (backup?.format !== version || !isObject(data) || !validProfile(data.profile) ||
        !uniqueRows(data.inventory, row => row.name && isText(row.name, 500) &&
          inRange(row.qty, 0, 1_000_000) && isText(row.unit, 16) && (row.fresh == null || isText(row.fresh, 40))) ||
        (data.customFoods!==undefined && !uniqueRows(data.customFoods, row=>row.id.startsWith('C:') &&
          isText(row.name,100) && row.name.trim() && validBasis(row.basis))) ||
        !uniqueRows(data.meals, row => isDay(row.date) && mealSlots.has(row.slot) &&
          row.name && isText(row.name, 100) && isText(row.portion, 80) &&
          (row.nutrition == null || (isObject(row.nutrition) && isText(row.nutrition.id,120) &&
            (row.nutrition.id.startsWith('C:') ? validBasis(row.nutrition.basis) : row.nutrition.basis===undefined) &&
            inRange(row.nutrition.amount,0.01,2000) && Array.isArray(row.nutrition.values) &&
            row.nutrition.values.length===52 && row.nutrition.values.every(v=>v===null || v==='Tr' || inRange(v,0,100000000)))) &&
          ['kcal','protein','fat','carbs','fiber'].every(key => row[key] === null || inRange(row[key], 0, key === 'kcal' ? 10000 : 2000))) ||
        !uniqueRows(data.workouts??[],r=>isDay(r.id)&&isText(r.track,80)&&
          ['easy','steady','hard','small'].includes(r.rating)&&isText(r.summary,500)) ||
        !Array.isArray(data.checked) || !data.checked.every(id => isText(id, 100)) ||
        !Array.isArray(data.stretchDone) || !data.stretchDone.every(index => (Number.isInteger(index) && inRange(index, 0, 10)) || (isText(index,100) && isDay(index.split('|')[0]) && index.includes('|'))) ||
        (data.profileConfirmed != null && typeof data.profileConfirmed !== 'boolean')) {
      throw new Error('AKTからだから書き出した記録ファイルを選んでください。');
    }
    return {
      customFoods: data.customFoods??[], profile: data.profile, inventory: data.inventory, meals: data.meals,
      workouts:data.workouts??[], checked: data.checked, stretchDone: data.stretchDone, profileConfirmed: data.profileConfirmed
    };
  }

  return { stringify: data => JSON.stringify({ format: version, data }), parse, maxBytes };
})();
