(() => {
  if (location.origin !== "https://akitosite.com") return;
  const targets = {
    languages: {origin: "https://akt-languages.pages.dev", keys:["haru10-v1", "ten-a-day-english-v1"]},
    kondate: {origin: "https://akt-kondate.pages.dev", keys:["karada-kondate-v1"]},
  };
  document.querySelectorAll("button[data-site]").forEach(button => {
    const site = button.dataset.site;
    const {origin, keys} = targets[site];
    const status = button.nextElementSibling;
    button.disabled = false;
    let popup = null, sent = false, timer;
    button.addEventListener("click", () => {
      clearTimeout(timer);
      sent = false;
      try {
        if (!keys.some(key => localStorage.getItem(key))) {
          status.textContent = "このブラウザに記録がありません。これまで使っていた端末・ブラウザで開いてください。";
          return;
        }
      } catch {
        status.textContent = "ブラウザの保存設定を確認してください。";
        return;
      }
      popup = window.open(origin + "/transfer/", "_blank");
      if (!popup) {
        status.textContent = "新しいタブを開けません。ポップアップを許可して再度お試しください。";
        return;
      }
      status.textContent = "新しいタブに接続しています。";
      timer = setTimeout(() => {
        if (!sent) {
          popup = null;
          status.textContent = "接続できませんでした。通常のブラウザで開き直してください。";
        }
      }, 30000);
    });
    window.addEventListener("message", event => {
      if (!popup || event.origin !== origin || event.source !== popup || event.data?.site !== site) return;
      if (!sent && event.data.type === "akt-ready-v1") {
        const records = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
        popup.postMessage({type:"akt-records-v1",site,records}, origin);
        sent = true;
        status.textContent = "新しいタブでコピーを確定してください。";
      } else if (sent && event.data.type === "akt-copied-v1") {
        popup = null;
        status.textContent = "コピーが完了しました。元の記録も残しています。";
      }
    });
  });
})();
