(() => {
  const site = document.currentScript.dataset.site;
  const freeHost = site === "kondate" && location.origin === "https://akt-kondate.pages.dev";
  const pages = site === "kondate" && !freeHost ? "https://kondate.akitosite.com" : "https://akt-" + site + ".pages.dev";
  const target = site === "kondate" ? "https://aktkondate.com" : "https://akt" + site + ".com";
  if (freeHost) {
    document.querySelector("#previous-host").textContent = location.hostname;
    document.querySelector("#previous-home").href = pages + "/";
  }
  const status = document.querySelector("#status");
  const button = document.querySelector("#move");
  if (location.origin !== pages) {
    const link = document.createElement("a");
    link.href = pages + "/move/";
    link.textContent = "旧URLで引き継ぎを始める";
    status.append(link);
    return;
  }
  const keys = site === "languages" ? ["haru10-v1", "ten-a-day-english-v1"] : ["karada-kondate-v1"];
  let popup, timer, sent;
  button.hidden = false;
  button.onclick = () => {
    clearTimeout(timer);
    popup = null;
    sent = false;
    try {
      if (!keys.some(key => localStorage.getItem(key))) {
        status.textContent = "このブラウザに記録がありません。以前使っていた端末・ブラウザで開いてください。";
        return;
      }
    } catch {
      status.textContent = "ブラウザの保存設定を確認してください。";
      return;
    }
    popup = window.open(target + (freeHost ? "/transfer/#free" : "/transfer/#pages"), "_blank");
    status.textContent = popup ? "新しいタブに接続しています。" : "ポップアップを許可して、もう一度お試しください。";
    if (popup) timer = setTimeout(() => {
      popup = null;
      status.textContent = "接続できませんでした。もう一度お試しください。";
    }, 30000);
  };
  window.addEventListener("message", event => {
    if (!popup || event.source !== popup || event.origin !== target || event.data?.site !== site) return;
    if (!sent && event.data.type === "akt-ready-v1") {
      clearTimeout(timer);
      try {
        const records = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
        popup.postMessage({type:"akt-records-v1",site,records}, target);
        sent = true;
        status.textContent = "新しいタブでコピーを確定してください。";
      } catch {
        popup = null;
        status.textContent = "記録を読み込めませんでした。ブラウザの保存設定を確認してください。";
      }
    } else if (sent && event.data.type === "akt-copied-v1") {
      popup = null;
      status.textContent = "コピーが完了しました。元の記録も残しています。";
    }
  });
})();
