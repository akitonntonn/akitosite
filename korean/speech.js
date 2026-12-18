// Each attempt owns its recognizer. Late events must never grade the next card.
function createSpeechInput(locale, matches, onIntro, dictation = null) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition && !dictation) return null;

  const messages = {
    "not-allowed": "ブラウザのサイト設定でマイクを許可してから、もう一度押してください。",
    "service-not-allowed": "音声認識が許可されていません。端末とブラウザの設定を確認してください。",
    "audio-capture": "マイクを使えません。ほかのアプリで使用中か、入力先を確認してください。",
    "network": "音声認識に接続できません。通信環境を確認してもう一度押してください。",
    "no-speech": "声を拾えませんでした。もう一度押し、「聞いています」が出たら話してください。",
    "aborted": "音声入力が中断されました。もう一度押してください。",
    "timeout": "音声入力がタイムアウトしました。マイクの許可を確認してもう一度押してください。"
  };
  let active = null;
  function display(label, message, listening = false) {
    const button = document.getElementById("mic");
    if (!button) return;
    button.classList.toggle("on", listening);
    button.setAttribute("aria-pressed", String(listening));
    button.querySelector("span").textContent = label;
    document.getElementById("heard").textContent = message;
  }

  function cancel() {
    if (!active) return;
    const previous = active;
    active = null;
    clearTimeout(previous.timer);
    previous.dispose?.();
    display(previous.label, "");
  }

  function toggle() {
    if (active) {
      active.stop();
      return;
    }
    const card = current();
    if (!card || sess.answered || sess.done) return;
    const item = itemById(card.id);
    const intro = card.kind === "intro";
    const label = intro ? "声に出して言ってみる" : "声で答える";
    window.speechSynthesis?.cancel();
    sess.heard = "";
    function listen(retry) {
      const attempt = {label, stop:cancel};
      active = attempt;
      let partial = "";
      let final = "";
      let stopping = false;
      let started = performance.now();
      const valid = () => active === attempt && current() === card && !sess.answered && !sess.done;
      const timeout = ms => {
        clearTimeout(attempt.timer);
        attempt.timer = setTimeout(() => finish("timeout"), ms);
      };
      function ready() {
        if (!valid() || stopping) return;
        started = performance.now();
        display("聞いています… タップで終了", partial, true);
        timeout(20000);
      }
      function finish(error) {
        if (!valid()) return;
        const text = (final || partial).trim();
        cancel();
        if (!error && text && matches(text, item)) {
          sess.heard = text;
          display("もう一度言ってみる", "✓ "+text);
          if (intro) onIntro();
          else answer(true, {spoken:true});
          return;
        }
        if (!error && text) {
          sess.heard = "「"+text+"」と聞こえました。もう一度試せます。";
          display(label, sess.heard);
          return;
        }
        if (stopping && !error) return;
        if (!retry && !stopping && !text && (!error || error === "no-speech") &&
            performance.now()-started < 3000 && !document.hidden) {
          display("もう一度準備しています…", "聞き直します。");
          const pending = {label, stop:cancel};
          active = pending;
          pending.timer = setTimeout(() => {
            if (active === pending && current() === card && !document.hidden) listen(true);
            else if (active === pending) cancel();
          }, 350);
          return;
        }
        display(label, messages[error || "no-speech"] || "音声入力を開始できません。ブラウザのマイク設定を確認してください。");
      }
      function result(text, complete) {
        if (!valid()) return;
        partial = text.trim();
        if (complete) final = partial;
        if (complete && final && matches(final, item)) finish();
        else display(stopping ? "判定中…" : "聞いています… タップで終了", partial, !stopping);
      }
      display("マイクを準備中…", "「聞いています」が出たら話してください。");
      timeout(15000);
      if (dictation) {
        const off = [
          dictation.onPartial(({text}) => result(text, false)),
          dictation.onFinal(({text}) => result(final + text, true)),
          dictation.onState(({state,reason}) => {
            if (state === "listening") ready();
            if (state === "idle") finish(reason === "upstream_error" ? "network" : null);
          })
        ];
        attempt.dispose = () => {
          off.forEach(unsubscribe => unsubscribe());
          dictation.stop().catch(() => {});
        };
        attempt.stop = () => dictation.stop().catch(cancel);
        dictation.start({language:"ko"}).catch(error => finish(error.code === "not_granted" ? "not-allowed" : "unavailable"));
        return;
      }
      try {
        const rec = new Recognition();
        rec.lang = locale;
        rec.interimResults = true;
        rec.continuous = false;
        rec.onstart = ready;
        rec.onresult = event => {
          const parts = Array.from(event.results);
          result(parts.map(part => part[0].transcript).join(" "), parts.every(part => part.isFinal));
        };
        rec.onerror = event => finish(event.error);
        rec.onend = () => finish();
        attempt.dispose = () => {
          rec.onstart = rec.onresult = rec.onerror = rec.onend = null;
          try { rec.abort(); } catch {}
        };
        attempt.stop = () => {
          if (stopping) return;
          stopping = true;
          display("判定中…", partial);
          clearTimeout(attempt.timer);
          attempt.timer = setTimeout(() => finish(), 1800);
          try { rec.stop(); } catch { finish(); }
        };
        rec.start();
      } catch {
        finish("unavailable");
      }
    }
    listen(false);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); });
  window.addEventListener("pagehide", cancel);
  return {toggle, cancel};
}
