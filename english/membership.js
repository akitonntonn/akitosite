const englishMembership = (() => {
  // A single key works across the English, Korean, and mixed review apps.
  const storageKey = "haru10-prem";
  const base = "/api/korean/";
  const refreshAfter = 3600_000;

  function read(){
    try { return JSON.parse(localStorage.getItem(storageKey)) || {}; }
    catch { return {}; }
  }

  const active = member => !!(member.key && member.active && (!member.until || Date.now() < member.until));

  async function request(action, data = {}){
    const response = await fetch(base + action, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({...data, app: "english"}),
      signal: AbortSignal.timeout(12_000),
    });
    return {...(await response.json()), ok: response.ok, code: response.status};
  }

  function save(key, details){
    const member = {
      key,
      active: !!details.active,
      plan: details.plan || null,
      until: details.until || null,
      cancelAtEnd: !!details.cancelAtEnd,
      checkedAt: Date.now(),
    };
    localStorage.setItem(storageKey, JSON.stringify(member));
    return member;
  }

  async function refresh(force = false){
    const member = read();
    if(!member.key || (!force && Date.now() - member.checkedAt < refreshAfter)) return member;
    try {
      const result = await request("status", {key: member.key});
      if(read().key !== member.key) return read();
      if(result.ok || result.code === 401) return save(member.key, result);
    } catch {}
    return member;
  }

  return {read, save, active, request, refresh};
})();
