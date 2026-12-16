(() => {
  const site = document.currentScript.dataset.site;
  const pages = "https://akt-kondate.pages.dev";
  const from = location.hash === "#pages" ? "https://kondate.akitosite.com"
    : location.hash === "#free" ? pages : "https://akitosite.com";
  const legacyTab = location.origin === pages && from === "https://akitosite.com";
  document.querySelector("#back").href = from + (from === "https://akitosite.com" ? "/transfer/" : "/move/");
  const source = window.opener;
  const state = document.querySelector("#status");
  const accept = document.querySelector("#accept");
  const keys = site === "languages"
    ? { "haru10-v1": "韓国語", "ten-a-day-english-v1": "英語" }
    : { "karada-kondate-v1": "献立・体調記録と設定" };
  if (!source || (!legacyTab && location.origin !== "https://aktkondate.com")) return;
  function receive(event) {
    if (event.source !== source || event.origin !== from || event.data?.type !== "akt-records-v1" || event.data.site !== site) return;
    window.removeEventListener("message", receive);
    const rows = [];
    try {
      for (const [key, name] of Object.entries(keys)) {
        const raw = event.data.records[key];
        if (typeof raw !== "string") continue;
        const data = JSON.parse(raw);
        const object = value => !!value && typeof value === "object" && !Array.isArray(value);
        if (!object(data)) throw Error();
        if (site === "languages") {
          if (data.v !== 1 || !object(data.cards) || !Number.isFinite(data.xp)) throw Error();
          if (key === "ten-a-day-english-v1" && !["settings","items","quest","badges"].every(field => object(data[field]))) throw Error();
        } else {
          if (!["prof","pref","logs","checked"].every(field => object(data[field]))) throw Error();
          if (!Number.isFinite(data.prof.h) || !Number.isFinite(data.prof.w)) throw Error();
        }
        rows.push({key, name, raw, before:localStorage.getItem(key)});
      }
      if (!rows.length) throw Error();
    } catch {
      state.textContent = "記録を読み込めませんでした。保存の許可と旧サイトの記録を確認してください。";
      return;
    }
    const existing = rows.filter(r => r.before !== null).map(r => r.name);
    state.textContent = "対象　" + rows.map(r => r.name).join("・") + "。" +
      (existing.length ? "このサイトにある「" + existing.join("・") + "」の記録は上書きされます。統合はできません。" : "このブラウザにコピーします。");
    if (existing.length) accept.textContent = "新サイトの記録を上書きしてコピーする";
    accept.hidden = false;
    accept.onclick = () => {
      const written = [];
      try {
        if (rows.some(r => localStorage.getItem(r.key) !== r.before)) {
          state.textContent = "別のタブで記録が変わったため中止しました。旧サイトからやり直してください。";
          accept.hidden = true;
          return;
        }
        for (const r of rows) {
          localStorage.setItem(r.key, r.raw);
          written.push(r);
        }
      } catch {
        for (const r of written) {
          if (r.before === null) localStorage.removeItem(r.key);
          else localStorage.setItem(r.key, r.before);
        }
        state.textContent = "保存できませんでした。ブラウザの空き容量を確認してください。";
        return;
      }
      state.textContent = "コピーが完了しました。新サイトで記録を確認してください。";
      accept.hidden = true;
      document.querySelector("#back").hidden = true;
      source.postMessage({type:"akt-copied-v1",site}, from);
      window.opener = null;
    };
  }
  window.addEventListener("message", receive);
  source.postMessage({type:"akt-ready-v1",site}, from);
})();
