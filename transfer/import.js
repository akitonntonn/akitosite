// 引き継ぎリンク（/transfer/#haru=...）で渡された韓国語の記録を、このブラウザ（akitosite.com）に入れる。
// データは URL の # 以降にあるのでサーバーには送られない。入れた後は既存の「語学の記録をコピーする」で新サイトへ送る。
(() => {
  if (location.origin !== "https://akitosite.com") return;
  const m = location.hash.match(/^#haru=([A-Za-z0-9_-]+)$/);
  if (!m) return;
  const KEY = "haru10-v1";
  const box = document.querySelector("#import");
  if (!box) return;
  const state = box.querySelector("[role=status]");
  const button = box.querySelector("button");
  box.hidden = false;

  const clearHash = () => history.replaceState(null, "", location.pathname + location.search);

  async function decode(text) {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - b64.length % 4) % 4));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return JSON.parse(await new Response(stream).text());
  }

  const xpOf = raw => { try { return JSON.parse(raw).xp || 0; } catch { return 0; } };

  decode(m[1]).then(data => {
    const object = v => !!v && typeof v === "object" && !Array.isArray(v);
    if (!object(data) || data.v !== 1 || !object(data.cards) || !Number.isFinite(data.xp)) throw Error();
    const raw = JSON.stringify(data);
    const words = Object.keys(data.cards).length;
    let before = null;
    try { before = localStorage.getItem(KEY); } catch {
      state.textContent = "ブラウザの保存設定を確認してください。";
      return;
    }
    state.textContent = `韓国語の記録（${data.xp.toLocaleString()} XP・${words}語）を読み込みました。` +
      (before ? `このブラウザにある記録（${xpOf(before).toLocaleString()} XP）は置き換わります。` : "");
    button.hidden = false;
    button.onclick = () => {
      try { localStorage.setItem(KEY, raw); } catch {
        state.textContent = "保存できませんでした。ブラウザの空き容量を確認してください。";
        return;
      }
      button.hidden = true;
      clearHash();
      state.textContent = "このブラウザに入れました。続けて下の「語学の記録をコピーする」を押すと、AKT語学へ送れます。";
      document.querySelector('button[data-site="languages"]')?.scrollIntoView({behavior: "smooth", block: "center"});
    };
  }).catch(() => {
    state.textContent = "引き継ぎリンクを読み込めませんでした。リンクが途中で切れていないか確認してください（iPhoneは iOS 16.4 以降が必要です）。";
  });
})();
