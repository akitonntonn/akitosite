'use strict';

globalThis.KaradaSync = (() => {
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // Keep just enough operation IDs to distinguish two identical taps from a
  // retry after a lost PUT response. Older snapshots have no quantity history.
  const historyLimit = 32;
  const hundredths = value => Math.round(value * 100);
  function appendSteps(history, steps) {
    const all = [...(history?.steps ?? []), ...steps];
    const after = all.length > historyLimit ? all[all.length-historyLimit-1].id : history?.after ?? null;
    return { after, steps: all.slice(-historyLimit) };
  }

  function setQuantity(item, value, relative = false) {
    if (relative) {
      const delta = hundredths(value) - hundredths(item.qty);
      item.qtyOps = appendSteps(item.qtyOps, [{id:crypto.randomUUID(), delta}]);
    } else {
      // Absolute edits start a new baseline, even if they look like a single tap.
      delete item.qtyOps;
    }
    item.qty = value;
  }

  function stepsSince(before, row) {
    const {qty, qtyOps, ...fields} = row;
    const {qty:oldQty, qtyOps:oldOps, ...oldFields} = before;
    if (!equal(fields, oldFields) || !Array.isArray(qtyOps?.steps)) return null;
    const cursor = oldOps?.steps.at(-1)?.id ?? null;
    const start = qtyOps.after === cursor ? 0 : qtyOps.steps.findIndex(op => op.id === cursor) + 1;
    if (!start && qtyOps.after !== cursor) return null; // History expired: request a manual resolution.
    const steps = qtyOps.steps.slice(start);
    if (!steps.length || !steps.every(op => typeof op.id === 'string' &&
      Number.isInteger(op.delta) && Math.abs(op.delta) <= 100)) return null;
    const total = steps.reduce((n,op) => n + op.delta, hundredths(oldQty));
    return total === hundredths(qty) ? steps : null;
  }

  function mergeQuantity(before, mine, theirs) {
    if (!before || !mine || !theirs) return null;
    const local = stepsSince(before, mine);
    const remote = stepsSince(before, theirs);
    if (!local || !remote) return null;
    const applied = new Set(remote.map(op => op.id));
    const unseen = local.filter(op => !applied.has(op.id));
    if (!unseen.length) return theirs;
    const total = unseen.reduce((n,op) => n + op.delta, hundredths(theirs.qty));
    if (total < 0 || total > 100_000_000) return null;
    return {...theirs, qty:total / 100, qtyOps:appendSteps(theirs.qtyOps, unseen)};
  }

  function merge(base, local, remote) {
    let conflict = false;
    function choose(before, mine, theirs) {
      if (equal(mine, before)) return theirs;
      if (equal(theirs, before) || equal(mine, theirs)) return mine;
      conflict = true;
      return theirs;
    }

    function mergeRecords(before = [], mine = [], theirs = [], combine) {
      const index = rows => new Map(rows.map(row => [row.id, row]));
      const previous = index(before);
      const localRows = index(mine);
      const remoteRows = index(theirs);
      const ids = new Set([...remoteRows.keys(), ...localRows.keys()]);
      return [...ids].map(id => {
        const args = [previous.get(id), localRows.get(id), remoteRows.get(id)];
        return combine?.(...args) ?? choose(...args);
      })
        .filter(row => row !== undefined);
    }

    function mergeChecks(before = [], mine = [], theirs = []) {
      const previous = new Set(before);
      const localChecks = new Set(mine);
      const remoteChecks = new Set(theirs);
      return [...new Set([...remoteChecks, ...localChecks])].filter(key =>
        choose(previous.has(key), localChecks.has(key), remoteChecks.has(key))
      );
    }

    const state = { ...remote };
    for (const key of Object.keys(local)) {
      if (key === 'inventory') state[key] = mergeRecords(base[key], local[key], remote[key], mergeQuantity);
      else if (key === 'workouts' || key === 'meals' || key === 'customFoods') state[key] = mergeRecords(base[key], local[key], remote[key]);
      else if (key === 'checked' || key === 'stretchDone') state[key] = mergeChecks(base[key], local[key], remote[key]);
      else state[key] = choose(base[key], local[key], remote[key]);
    }
    return conflict ? null : state;
  }

  return { merge, setQuantity };
})();
