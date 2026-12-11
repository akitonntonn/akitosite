/* 韓国語×英語ミックス復習（プレミアム会員向け）
   韓国語アプリ（haru10-v1）と英語アプリ（ten-a-day-english-v1）で学んだ言葉を、言語をまぜて出題する。
   各言葉の間隔反復とXPは、答えるたびにそれぞれのアプリの記録へ書き戻す。 */
const LANG = {
  ko: {key: "haru10-v1", name: "韓国語", locale: "ko-KR", voice: /^ko/i, app: "../korean/"},
  en: {key: "ten-a-day-english-v1", name: "英語", locale: "en-US", voice: /^en/i, app: "../english/"},
};
const PREM_KEY = "haru10-prem", API = "/api/korean/";
const ROUND = 10;

const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle = a => { a = a.slice(); for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const $ = s => document.querySelector(s);
function TODAY(){ const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); }
function toast(msg, cls){ const el = document.createElement("div"); el.className = "toast " + (cls || ""); el.textContent = msg; $("#toasts").appendChild(el); setTimeout(() => el.remove(), 2200); }

/* ---------- 会員状態（韓国語アプリと同じキーと判定） ---------- */
let PREM = readJSON(PREM_KEY) || {};
const isPremium = () => !!(PREM.key && PREM.active && (!PREM.until || Date.now() < PREM.until + 3 * 86400e3));
async function recheckPremium(){
  if(!PREM.key || Date.now() - (PREM.checkedAt || 0) < 6 * 3600e3) return;
  try {
    const r = await fetch(API + "status", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({key: PREM.key})});
    const j = await r.json().catch(() => ({}));
    if(r.ok) PREM = {key: PREM.key, active: !!j.active, plan: j.plan || null, until: j.until || null, cancelAtEnd: !!j.cancelAtEnd, checkedAt: Date.now()};
    else if(r.status === 401) PREM = {...PREM, active: false};
    else return;
    writeJSON(PREM_KEY, PREM);
    if(!isPremium() && view !== "lock"){ sess = null; view = "lock"; render(); toast("プレミアムの期間が終了しています"); }
  } catch {}
}

/* ---------- 保存：答えるたびに最新の記録を読み直してから書く（ほかのタブで進めた分を消さない） ---------- */
function readJSON(key){ try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function writeJSON(key, value){ try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
const readState = lang => { const s = readJSON(LANG[lang].key); return s && s.v === 1 ? s : null; };
function updateState(lang, fn){
  const s = readState(lang); if(!s) return null;
  s.cards = s.cards || {};
  fn(s);
  if(lang === "ko") s.updatedAt = Date.now();
  if(!writeJSON(LANG[lang].key, s)) toast("記録を保存できませんでした", "bad");
  STATES[lang] = s;
  return s;
}
let STATES = {ko: readState("ko"), en: readState("en")};
const cardOf = it => STATES[it.lang]?.cards?.[it.id];

/* ---------- 言葉のデータ ---------- */
const ITEMS = {ko: new Map(), en: new Map()};
function addItem(lang, id, text, ja, t, theme){ ITEMS[lang].set(id, {key: lang + "|" + id, lang, id, text, ja, t, theme}); }
WORD_GROUPS.forEach(([group, theme, words]) => words.forEach(([en, ja]) => addItem("en", `${group}:${en}`, en, ja, /^[a-z]+$/i.test(en) ? "w" : "p", theme)));
async function loadKorean(){
  // 基本の200件は韓国語アプリのページ内にあるので、そこから読み取る（IDは b0〜 の通し番号）
  try {
    const html = await (await fetch("../korean/", {cache: "no-cache"})).text();
    const m = html.match(/const DAYS = (\[[\s\S]*?\n\]);/);
    let n = 0;
    JSON.parse(m[1]).forEach(([theme, list]) => list.forEach(([ko, ja, t]) => addItem("ko", "b" + n++, ko, ja, t, theme)));
  } catch {}
  try {
    const j = await (await fetch("../korean/words.json", {cache: "force-cache"})).json();
    j.items.forEach(a => { if(!ITEMS.ko.has(a[0])) addItem("ko", a[0], a[1], a[2], a[3], j.themes[a[4]]); });
  } catch {}
  (STATES.ko?.custom || []).forEach(x => { if(x && x.id && x.ko) addItem("ko", x.id, x.ko, x.ja, x.t || "w", x.theme || "追加"); });
}
const itemByKey = key => { const [lang, ...rest] = key.split("|"); return ITEMS[lang]?.get(rest.join("|")); };
const learned = lang => [...ITEMS[lang].values()].filter(it => cardOf(it));
const allLearned = () => learned("ko").concat(learned("en"));
const isDue = it => { const c = cardOf(it); return !!c && c.d <= TODAY(); };

/* ---------- 記憶の強さ（各アプリと同じ式） ---------- */
function cardLevel(c){ if(!c || !c.r) return 0; if(c.i >= 60) return 5; if(c.i >= 21) return 4; if(c.i >= 7) return 3; if(c.i >= 3) return 2; return 1; }
const LV_NAME = ["学習中","覚えたて","なじんできた","安定","定着","マスター"];
const stars = lv => "★".repeat(lv) + "<i>" + "★".repeat(5 - lv) + "</i>";
function schedule(c, grade){
  const t = TODAY();
  if(grade === 0){ c.l = (c.l || 0) + 1; c.e = Math.max(1.3, c.e - 0.2); c.i = 0; c.d = t + 1; c.w = t; return; }
  let ni;
  if(!c.r || c.i === 0) ni = 1;
  else if(c.i === 1) ni = grade === 1 ? 2 : (grade === 3 ? 4 : 3);
  else ni = c.i * (grade === 1 ? 1.2 : (grade === 3 ? c.e * 1.3 : c.e));
  if(grade === 1) c.e = Math.max(1.3, c.e - 0.15);
  if(grade === 3) c.e = Math.min(3.0, c.e + 0.1);
  if(ni > 7) ni = ni * (0.95 + Math.random() * 0.1);
  c.i = Math.max(1, Math.round(ni)); c.r = (c.r || 0) + 1; c.d = t + c.i;
}
function retention(c){ if(!c || !c.r || !c.i) return null; const last = c.d - c.i; return Math.pow(0.9, Math.max(0, TODAY() - last) / c.i); }

/* ---------- 音声 ---------- */
const audioOK = () => "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";
function say(it, slow){
  if(!audioOK()) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(it.text), L = LANG[it.lang];
    const voice = speechSynthesis.getVoices().find(v => L.voice.test(v.lang));
    if(voice) u.voice = voice;
    u.lang = voice?.lang || L.locale;
    u.rate = slow ? 0.72 : 0.95;
    speechSynthesis.speak(u);
  } catch {}
}
const ICON_SPK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const spk = it => audioOK() ? `<button class="play" data-say="${esc(it.key)}" aria-label="発音を聞く">${ICON_SPK}</button>` : "";
const word = it => `<span class="ko" lang="${it.lang}">${esc(it.text)}</span>`;
const langTag = it => `<span class="mix-lang ${it.lang}">${it.lang === "ko" ? "🇰🇷 韓国語" : "🇺🇸 英語"}</span>`;

/* ---------- 出題の組み立て ---------- */
let view = "home", sess = null;
/* 同じ言語が3問以上続かないように並べ替える（交互練習） */
function interleave(list, before = []){
  const out = before.slice(-2), rest = list.slice(), skip = out.length;
  while(rest.length){
    const run = out.length >= 2 && out.at(-1).lang === out.at(-2).lang ? out.at(-1).lang : null;
    const k = rest.findIndex(x => x.lang !== run);
    out.push(rest.splice(k === -1 ? 0 : k, 1)[0]);
  }
  return out.slice(skip);
}
function pickWeighted(n, pool){
  const cand = pool.slice(), out = [];
  while(out.length < n && cand.length){
    const w = cand.map(it => { const c = cardOf(it), r = retention(c); return 0.3 + (r == null ? 0.6 : 1 - r) + Math.min(3, c.l || 0) * 0.35 + (cardLevel(c) <= 1 ? 0.4 : 0); });
    let x = Math.random() * w.reduce((a, b) => a + b, 0), k = 0;
    while(k < w.length - 1 && x > w[k]){ x -= w[k]; k++; }
    out.push(cand.splice(k, 1)[0]);
  }
  return out;
}
function refill(){
  const pend = new Set(sess.q.slice(sess.idx).map(x => x.key));
  const avoid = new Set([...pend, ...sess.recent]);
  const due = shuffle(allLearned().filter(it => isDue(it) && !sess.queuedDue.has(it.key) && !pend.has(it.key))).slice(0, 6);
  due.forEach(it => sess.queuedDue.add(it.key));
  // 復習待ちに加えて、両方の言語から記憶が弱い言葉を混ぜる
  const dueKeys = new Set(due.map(it => it.key));
  let pool = allLearned().filter(it => !avoid.has(it.key) && !dueKeys.has(it.key));
  if(!pool.length) pool = allLearned().filter(it => !pend.has(it.key) && !dueKeys.has(it.key));
  const extra = ["ko", "en"].flatMap(lang => pickWeighted(due.length >= 4 ? 1 : 2, pool.filter(it => it.lang === lang)));
  interleave(shuffle(due.concat(extra)), sess.q.slice(sess.idx)).forEach(it => sess.q.push({key: it.key, lang: it.lang}));
}
function pickMode(it, relearn){
  const lv = cardLevel(cardOf(it));
  if(relearn || lv === 0) return "fwd";
  const opts = lv === 1 ? ["fwd", "rev"] : audioOK() ? ["rev", "listen", "listen"] : ["rev", "fwd"];
  return opts[Math.floor(Math.random() * opts.length)];
}
const glossKey = g => g.replace(/[（(][^）)]*[）)]/g, "").replace(/[\s〜~？?！!。、]/g, "");
const textKey = s => s.toLowerCase().replace(/[\s?!.,~'’]/g, "");
function distinct(a, b){
  if(textKey(a.text) === textKey(b.text)) return false;
  const x = a.ja.split("・").map(glossKey), y = b.ja.split("・").map(glossKey);
  return x.every(p => y.every(q => p !== q && (Math.min(p.length, q.length) < 3 || (!p.includes(q) && !q.includes(p)))));
}
function distractors(it, n){
  // 同じ言語の学習済みと基本の言葉から、同じ種類・同じテーマを優先して選ぶ
  const pool = it.lang === "en" ? [...ITEMS.en.values()] : [...ITEMS.ko.values()].filter(x => x.id.startsWith("b") || cardOf(x));
  const ranked = pool.filter(x => x !== it && distinct(it, x))
    .map(x => ({x, s: (x.t === it.t ? 5 : 0) + (x.theme === it.theme ? 3 : 0) + (cardOf(x) ? 1 : 0) + Math.random()}))
    .sort((a, b) => b.s - a.s);
  const out = [];
  for(const {x} of ranked){ if(out.every(o => distinct(o, x))) out.push(x); if(out.length === n) break; }
  return out;
}

function start(){
  STATES = {ko: readState("ko"), en: readState("en")};
  if(!allLearned().length){ toast("まだ学習した言葉がありません"); return; }
  sess = {q: [], idx: 0, combo: 0, right: 0, wrong: 0, count: 0, xp: {ko: 0, en: 0}, by: {ko: 0, en: 0}, ups: [], firstTry: {}, recent: [], queuedDue: new Set(), answered: false};
  refill();
  view = "session"; render(); autoAudio();
}
const current = () => sess && sess.q[sess.idx];
function autoAudio(){ const cur = current(); if(cur && cur.mode === "listen") say(itemByKey(cur.key)); }
function next(){
  sess.idx++; sess.answered = false; sess.picked = null;
  if(sess.idx >= 40){ sess.q.splice(0, sess.idx); sess.idx = 0; }
  if(sess.q.length - sess.idx < 4) refill();
  if(sess.idx >= sess.q.length){ finish(); return; }
  render(); autoAudio(); window.scrollTo({top: 0});
}
function answer(ok){
  if(sess.answered) return;
  sess.answered = true;
  const cur = current(), it = itemByKey(cur.key), dt = (performance.now() - sess.shownAt) / 1000;
  const first = !(cur.key in sess.firstTry);
  if(ok){ sess.combo++; sess.right++; } else { sess.combo = 0; sess.wrong++; }
  sess.count++; sess.by[it.lang]++;
  sess.recent.push(cur.key); if(sess.recent.length > 12) sess.recent.shift();
  let gain = ok ? 10 + Math.min(sess.combo, 10) * 2 + (cur.mode === "fwd" ? 0 : 5) : 1;
  if(sess.count % ROUND === 0){ gain += 20; toast(`ラウンド ${sess.count / ROUND} クリア！ +20XP`, "gold"); }
  updateState(it.lang, s => {
    const c = s.cards[it.id]; if(!c) return;
    const lvBefore = cardLevel(c), t = TODAY();
    if(first){
      sess.firstTry[cur.key] = ok;
      if(c.d <= t || !c.r || !ok){
        const grade = !ok ? 0 : dt > 9 ? 1 : (dt < 2.5 && lvBefore >= 2) ? 3 : 2;
        schedule(c, grade);
      }
      const lvAfter = cardLevel(c);
      if(lvAfter > lvBefore){ sess.ups.push({key: cur.key, to: lvAfter}); toast(`${it.text}  ${"★".repeat(lvAfter)} ${LV_NAME[lvAfter]}に昇格！`); }
    }
    s.answers = (s.answers || 0) + 1;
    if(ok) s.correct = (s.correct || 0) + 1;
    s.bestCombo = Math.max(s.bestCombo || 0, sess.combo);
    s.xp = (s.xp || 0) + gain;
    if(!s.today || s.today.day !== t) s.today = {day: t, ans: 0, right: 0, xp: 0, secs: 0, ups: [], wrong: []};
    s.today.ans++; s.today.xp += gain; s.today.secs += Math.min(Math.max(dt, 0), 60);
    if(ok) s.today.right++; else if(!s.today.wrong.includes(it.id)){ s.today.wrong.push(it.id); if(s.today.wrong.length > 60) s.today.wrong.shift(); }
  });
  sess.xp[it.lang] += gain;
  if(ok && sess.combo > 0 && sess.combo % 5 === 0) toast(`${sess.combo}連続正解！ 🔥`, "gold");
  // 間違えた言葉は、別の言語の問題をはさんで少しあとにもう一度
  if(!ok) sess.q.splice(Math.min(sess.q.length, sess.idx + 3), 0, {key: cur.key, lang: cur.lang, relearn: true});
  sess.lastOk = ok;
  render();
  say(it);
  const fb = $(".fb"); if(fb && fb.getBoundingClientRect().bottom > innerHeight) fb.scrollIntoView({block: "end", behavior: "smooth"});
}
function finish(){ if(!sess) return; speechSynthesis?.cancel?.(); sess.done = true; view = "summary"; render(); window.scrollTo({top: 0}); }

/* ---------- 画面 ---------- */
function lockHTML(){
  const lapsed = PREM.key && !PREM.active;
  return `<section class="panel mix-lock" style="display:flex;flex-direction:column;gap:14px">
    <div class="eyebrow">👑 プレミアム会員の機能</div>
    <h2 style="margin:0;font-size:20px">韓国語と英語を、まぜて復習</h2>
    <ul>
      <li>2つのアプリで学んだ言葉を、言語をまぜて出題します</li>
      <li>同じ言語が続きすぎないように並べ、毎回思い出し直す練習（交互練習）にします</li>
      <li>復習の間隔・XP・今日の記録は、それぞれのアプリに反映されます</li>
    </ul>
    ${lapsed ? `<p class="hint" style="margin:0;text-align:left">会員期間が終了しています。韓国語アプリで更新するとまた使えます。</p>` : ""}
    <a class="btn big" href="../korean/#premium" style="text-align:center;text-decoration:none">韓国語アプリでプレミアムを見る</a>
    <p class="hint" style="margin:0;text-align:left">月額480円・年額3,800円。登録済みの方は、韓国語アプリの「称号・実績」で会員キーを復元すると、この端末でも使えます。</p>
  </section>`;
}
function homeHTML(){
  const ko = learned("ko"), en = learned("en"), due = allLearned().filter(isDue);
  const dueBy = lang => due.filter(it => it.lang === lang).length;
  const empty = lang => `<a href="${LANG[lang].app}">${LANG[lang].name}アプリで学ぶ</a>`;
  return `<section class="panel hero">
    <div class="eyebrow">👑 プレミアム · 韓国語 × 英語</div>
    <h2>${due.length ? `両方の復習待ち ${due.length} 件から、言語をまぜて出題します` : "学んだ言葉を、言語をまぜて思い出す練習をしよう"}</h2>
    <div class="mix-split">
      <div><b lang="ko">${ko.length}</b><span>韓国語 学習済み<br>復習待ち ${dueBy("ko")}</span>${ko.length ? "" : `<br>${empty("ko")}`}</div>
      <div><b lang="en">${en.length}</b><span>英語 学習済み<br>復習待ち ${dueBy("en")}</span>${en.length ? "" : `<br>${empty("en")}`}</div>
    </div>
    <button class="btn big" id="go" ${ko.length + en.length ? "" : "disabled"}>ミックス復習スタート</button>
    <p class="hint" style="margin:0;text-align:left">新しい言葉はそれぞれのアプリで覚え、ここでは学んだ言葉を復習します。間違えた言葉は、もう一方の言語をはさんでから出し直します。${ko.length && en.length ? "" : "片方だけでも始められますが、両方で学ぶとまざります。"}</p>
  </section>`;
}
function sessionHTML(){
  const cur = current(), it = itemByKey(cur.key);
  if(!cur.mode) cur.mode = pickMode(it, cur.relearn);
  if(!cur.choices) cur.choices = shuffle([it, ...distractors(it, 3)]).map(x => x.key);
  if(!sess.answered) sess.shownAt = sess.shownAt && sess.shownFor === sess.idx ? sess.shownAt : performance.now();
  sess.shownFor = sess.idx;
  const name = LANG[it.lang].name;
  const label = cur.mode === "fwd" ? "意味を選ぼう" : cur.mode === "rev" ? `${name}を選ぼう` : `聞こえた${name}の意味は？`;
  const prompt = cur.mode === "fwd" ? `${word(it)}${spk(it)}`
    : cur.mode === "rev" ? `<span class="ja">${esc(it.ja)}</span>`
    : `<button class="listen-btn" data-say="${esc(it.key)}" aria-label="もう一度聞く">${ICON_SPK}</button><div class="speed"><button data-say="${esc(it.key)}" data-slow="1">🐢 ゆっくり</button></div>`;
  const pct = Math.round(sess.count % ROUND / ROUND * 100);
  return `<div class="sess-top"><button class="x" id="quit" aria-label="終了して結果を見る">×</button><div class="prog"><i style="width:${pct}%"></i></div><div class="combo">${sess.combo >= 2 ? "×" + sess.combo : ""}</div></div>
  <div class="sess-meta"><span>ミックス · ラウンド ${Math.floor(sess.count / ROUND) + 1}</span><span>⭕ ${sess.right}　❌ ${sess.wrong}</span></div>
  <div class="qcard" style="margin-top:10px">
    <div class="qhead"><span class="qkind">${langTag(it)} ${cur.relearn ? "もう一度 · " : ""}${label}</span><span class="stars">${stars(cardLevel(cardOf(it)))}</span></div>
    <div class="prompt">${prompt}</div><div class="spacer"></div>
    <div class="choices">${cur.choices.map((key, k) => { const x = itemByKey(key);
      let cls = ""; if(sess.answered){ if(key === it.key) cls = "right"; else if(key === sess.picked) cls = "wrong"; }
      return `<button class="choice ${cls}" data-pick="${esc(key)}" ${sess.answered ? "disabled" : ""}><span class="k">${k + 1}</span>${cur.mode === "rev" ? word(x) : esc(x.ja)}</button>`; }).join("")}</div>
    ${sess.answered ? feedbackHTML(it) : ""}
  </div>`;
}
function feedbackHTML(it){
  const c = cardOf(it), lv = cardLevel(c), d = c ? c.d - TODAY() : 0;
  const when = d <= 0 ? "今日" : d === 1 ? "明日" : `${d}日後`;
  return `<div class="fb ${sess.lastOk ? "good" : "bad"}" role="status">
    <div class="fb-h">${sess.lastOk ? "正解！" : "惜しい！"}</div>
    <div class="fb-ans">${spk(it)}<div><div>${word(it)}</div><div class="ja">${esc(it.ja)}</div></div></div>
    <div class="note">${sess.lastOk ? `<span class="stars">${stars(lv)}</span> ${LV_NAME[lv]} · 次の復習は${when}` : "もう一方の言語をはさんで、少しあとにもう一度出題します。"}</div>
    <button class="btn" id="next">つぎへ</button></div>`;
}
function summaryHTML(){
  const acc = sess.count ? Math.round(sess.right / sess.count * 100) : 0;
  return `<div class="panel sum">
    <div class="eyebrow">ミックス復習 完了</div>
    <h2>${acc >= 90 ? "완벽! Perfect!" : acc >= 70 ? "잘했어요! Well done!" : "Good practice!"}</h2>
    <div class="sum-grid"><div><b>${sess.count}</b><span>解いた問題</span></div><div><b>${acc}%</b><span>正答率</span></div><div><b>${sess.ups.length}</b><span>昇格した言葉</span></div></div>
    <div class="mix-split">
      <div><b>${sess.by.ko}問</b><span>韓国語 · +${sess.xp.ko}XP</span></div>
      <div><b>${sess.by.en}問</b><span>英語 · +${sess.xp.en}XP</span></div>
    </div>
    <p class="hint" style="margin:0">XPと復習の記録は、それぞれのアプリに反映済みです。</p>
    <div class="btn-row" style="justify-content:center"><button class="btn" id="again">もう少し続ける</button><button class="btn alt" id="home">ホームへ</button></div></div>`;
}
function renderChip(){ $("#dueChip").textContent = allLearned().filter(isDue).length; }
function render(){
  if(view !== "lock" && !isPremium()) view = "lock";
  $("#view").innerHTML = view === "lock" ? lockHTML() : view === "session" ? sessionHTML() : view === "summary" ? summaryHTML() : homeHTML();
  renderChip();
  bind();
}
function bind(){
  const on = (id, fn) => { const el = document.getElementById(id); if(el) el.onclick = fn; };
  document.querySelectorAll("[data-say]").forEach(b => b.onclick = () => say(itemByKey(b.dataset.say), !!b.dataset.slow));
  document.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => {
    if(sess.answered || performance.now() - sess.shownAt < 280) return;
    sess.picked = b.dataset.pick; answer(b.dataset.pick === current().key);
  });
  on("go", start); on("again", start);
  on("next", next); on("quit", finish);
  on("home", () => { sess = null; view = "home"; render(); });
}
document.addEventListener("keydown", e => {
  if(view !== "session" || !sess) return;
  if(/^[1-4]$/.test(e.key) && !sess.answered){ const b = document.querySelectorAll("[data-pick]")[+e.key - 1]; if(b) b.click(); }
  else if((e.key === "Enter" || e.key === " ") && sess.answered){ e.preventDefault(); next(); }
});
// ほかのタブで各アプリを進めたら、ホームの数字を更新する
window.addEventListener("storage", e => {
  if(e.key === PREM_KEY){ PREM = readJSON(PREM_KEY) || {}; if(view !== "session") render(); }
  if((e.key === LANG.ko.key || e.key === LANG.en.key) && view === "home"){ STATES = {ko: readState("ko"), en: readState("en")}; render(); }
});

/* ---------- 起動 ---------- */
view = isPremium() ? "home" : "lock";
loadKorean().then(() => { render(); recheckPremium(); });
