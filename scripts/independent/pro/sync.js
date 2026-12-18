'use strict';

globalThis.KaradaSync = (() => {
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function merge(base, local, remote) {
    let conflict = false;
    function choose(before, mine, theirs) {
      if (equal(mine, before)) return theirs;
      if (equal(theirs, before) || equal(mine, theirs)) return mine;
      conflict = true;
      return theirs;
    }

    function mergeRecords(before = [], mine = [], theirs = []) {
      const index = rows => new Map(rows.map(row => [row.id, row]));
      const previous = index(before);
      const localRows = index(mine);
      const remoteRows = index(theirs);
      const ids = new Set([...remoteRows.keys(), ...localRows.keys()]);
      return [...ids].map(id => choose(previous.get(id), localRows.get(id), remoteRows.get(id)))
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
      if (key === 'workouts' || key === 'inventory' || key === 'meals' || key === 'customFoods') state[key] = mergeRecords(base[key], local[key], remote[key]);
      else if (key === 'checked' || key === 'stretchDone') state[key] = mergeChecks(base[key], local[key], remote[key]);
      else state[key] = choose(base[key], local[key], remote[key]);
    }
    return conflict ? null : state;
  }

  return { merge };
})();
