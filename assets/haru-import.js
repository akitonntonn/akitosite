// 韓国語アプリ（/korean/）の「引き継ぎコード」読み込み。
// iPhone のホーム画面アプリは Safari と保存場所が別なので、アプリの中でコードを貼り付けて記録を入れられるようにする。
// コードは「JSON → deflate-raw 圧縮 → base64url」。https://akitosite.com/transfer/#haru=<コード> 形式のリンクごと貼っても読める。
// 必ずアプリ本体のスクリプトより前に、<head> で同期読み込みすること（defer / async を付けない）。
(() => {
  const KEY = "haru10-v1";
  const PENDING = "akt-import-haru10-v1";

  // 1) 前回確定した記録を、アプリ本体が読み込む前に反映する。
  //    確定 → 再読み込みの間にアプリ本体が古い状態を保存しても、ここで上書きされる。
  try {
    const pending = localStorage.getItem(PENDING);
    if (pending) {
      localStorage.setItem(KEY, pending);
      localStorage.removeItem(PENDING);
      sessionStorage.setItem("akt-import-done", "1");
    }
  } catch {}

  const object = v => !!v && typeof v === "object" && !Array.isArray(v);

  function extract(text) {
    const s = String(text || "").replace(/\s+/g, "");
    const m = s.match(/#haru=([A-Za-z0-9_-]+)/);
    if (m) return m[1];
    const runs = s.match(/[A-Za-z0-9_-]{40,}/g) || [];
    return runs.sort((a, b) => b.length - a.length)[0] || null;
  }

  async function decode(code) {
    const b64 = code.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - b64.length % 4) % 4));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const data = JSON.parse(await new Response(stream).text());
    if (!object(data) || data.v !== 1 || !object(data.cards) || !Number.isFinite(data.xp)) throw Error("invalid");
    return data;
  }

  const xpOf = raw => { try { return JSON.parse(raw).xp || 0; } catch { return 0; } };

  function css() {
    const st = document.createElement("style");
    st.textContent = `
#akt-import{border:0;border-radius:16px;padding:0;max-width:min(92vw,440px);width:100%;color:#202b33;background:#fff;font:15px/1.6 system-ui,sans-serif}
#akt-import::backdrop{background:rgba(0,0,0,.5)}
#akt-import form{padding:20px;display:grid;gap:12px}
#akt-import h2{margin:0;font-size:18px}
#akt-import p{margin:0}
#akt-import textarea{width:100%;box-sizing:border-box;min-height:110px;font:13px/1.4 ui-monospace,monospace;border:1px solid #c9d1d9;border-radius:10px;padding:10px;word-break:break-all}
#akt-import .row{display:flex;gap:8px;flex-wrap:wrap}
#akt-import button{flex:1;min-height:44px;border-radius:10px;border:1px solid #c9d1d9;background:#f3f5f7;font:600 15px system-ui,sans-serif;color:#202b33}
#akt-import button.primary{background:#bd2852;border-color:#bd2852;color:#fff}
#akt-import [role=status]{font-size:14px;color:#4b5a66}
.akt-import-open{display:block;margin:18px auto;padding:10px 16px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;font:600 14px system-ui,sans-serif;opacity:.85}
`;
    document.head.appendChild(st);
  }

  function build() {
    css();
    const dlg = document.createElement("dialog");
    dlg.id = "akt-import";
    dlg.innerHTML = `
<form method="dialog">
  <h2>記録の引き継ぎコード</h2>
  <p>受け取った引き継ぎコード（またはリンク）を貼り付けてください。</p>
  <textarea aria-label="引き継ぎコード" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
  <div class="row"><button type="button" data-act="paste">貼り付け</button><button type="button" data-act="read" class="primary">読み込む</button></div>
  <p role="status"></p>
  <div class="row"><button type="button" data-act="apply" class="primary" hidden>この記録で上書きする</button></div>
  <div class="row"><button value="close">閉じる</button></div>
</form>`;
    document.body.appendChild(dlg);
    const ta = dlg.querySelector("textarea");
    const status = dlg.querySelector("[role=status]");
    const apply = dlg.querySelector('[data-act="apply"]');
    let raw = null;

    async function read(text) {
      apply.hidden = true; raw = null;
      const code = extract(text);
      if (!code) { status.textContent = "引き継ぎコードが見つかりません。全部コピーできているか確認してください。"; return; }
      status.textContent = "読み込んでいます…";
      try {
        const data = await decode(code);
        raw = JSON.stringify(data);
        let before = null;
        try { before = localStorage.getItem(KEY); } catch {}
        status.textContent = `韓国語の記録：${data.xp.toLocaleString()} XP・学習済み ${Object.keys(data.cards).length} 語。` +
          (before ? `このアプリにある記録（${xpOf(before).toLocaleString()} XP）は置き換わります。` : "");
        apply.hidden = false;
      } catch {
        status.textContent = "読み込めませんでした。コードが途中で切れていないか確認してください（iOS 16.4 以降が必要です）。";
      }
    }

    dlg.querySelector('[data-act="paste"]').onclick = async () => {
      try { ta.value = await navigator.clipboard.readText(); read(ta.value); }
      catch { status.textContent = "自動で貼り付けできませんでした。入力欄を長押しして「ペースト」してください。"; }
    };
    dlg.querySelector('[data-act="read"]').onclick = () => read(ta.value);
    apply.onclick = () => {
      if (!raw) return;
      try {
        localStorage.setItem(PENDING, raw);
        localStorage.setItem(KEY, raw);
      } catch {
        status.textContent = "保存できませんでした。端末の空き容量を確認してください。";
        return;
      }
      status.textContent = "引き継ぎました。再読み込みします…";
      location.replace(location.pathname + location.search);
    };

    const open = document.createElement("button");
    open.type = "button";
    open.className = "akt-import-open";
    open.textContent = "引き継ぎコードを入力";
    open.onclick = () => { status.textContent = ""; apply.hidden = true; dlg.showModal(); };
    (document.querySelector("footer") || document.body).before(open);

    if (sessionStorage.getItem("akt-import-done")) {
      sessionStorage.removeItem("akt-import-done");
      setTimeout(() => alert("記録の引き継ぎが完了しました。"), 300);
    }
    // Safari でリンク（/korean/#haru=...）を直接開いた場合も読み込む
    if (/^#haru=/.test(location.hash)) {
      ta.value = location.hash;
      history.replaceState(null, "", location.pathname + location.search);
      dlg.showModal();
      read(ta.value);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
