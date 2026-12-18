/* Mix one round across the selected subjects. Each owns its review history. */
const LANG = {
  ko: {key: "haru10-v1", name: "韓国語", locale: "ko-KR", voice: /^ko/i, app: "../korean/"},
  en: {key: "ten-a-day-english-v1", name: "英語", locale: "en-US", voice: /^en/i, app: "../english/"},
};

const subjects={ko:"korean",en:"english",book:"meicho",note:"quiz"};
const names={ko:"韓国語",en:"英語",book:"名著クイズ",note:"AKTクイズ"};
const kinds=Object.keys(subjects);
const allowed=k=>AKTAccess.has(subjects[k]);
const bilingual=()=>allowed("ko")||allowed("en");
const isPremium=()=>kinds.some(allowed);
const prefsKey="akt-mix-v2";

const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle = a => { a = a.slice(); for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const $ = s => document.querySelector(s);
function TODAY(){ const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); }
function toast(msg, cls){ const el = document.createElement("div"); el.className = "toast " + (cls || ""); el.textContent = msg; $("#toasts").appendChild(el); setTimeout(() => el.remove(), 2200); }

/* ---------- 保存：答えるたびに最新の記録を読み直してから書く（ほかのタブで進めた分を消さない） ---------- */
function readJSON(key){ try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function writeJSON(key, value){ try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
const readState = lang => { const s = readJSON(LANG[lang].key); return s && s.v === 1 ? s : null; };
function updateState(lang, fn){
  const s = readState(lang) || (lang==="ko"?new_korean():new_english());
  s.cards = s.cards || {};
  fn(s);
  if(lang === "ko") s.updatedAt = Date.now();
  if(!writeJSON(LANG[lang].key, s)){sess.failed++;toast("記録を保存できませんでした","bad");}
  STATES[lang] = s;
  return s;
}
let STATES = {ko: readState("ko"), en: readState("en")};
const cardOf = it => it.lang==="note"?it.item:STATES[it.lang]?.cards?.[it.id];

/* ---------- 言葉のデータ ---------- */
const ITEMS = {ko:new Map(),en:new Map(),book:new Map(),note:new Map()};
MIX_BOOKS.forEach((book,id)=>ITEMS.book.set(String(id),{lang:"book",id,key:"book|"+id,book}));
function addItem(lang, id, text, ja, t, theme, pro=false){ ITEMS[lang].set(id, {key: lang + "|" + id, lang, id, text, ja, t, theme, pro}); }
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
    const basic=new Set([...ITEMS.ko.values()].map(x=>x.text.replace(/[\s?!.,~]/g,"")));
    j.items.forEach(a => { if(!basic.has(a[1].replace(/[\s?!.,~]/g,""))&&!ITEMS.ko.has(a[0])) addItem("ko", a[0], a[1], a[2], a[3], j.themes[a[4]], a[5]===1); });
  } catch {}
  (STATES.ko?.custom || []).forEach(x => { if(x && x.id && x.ko) addItem("ko", x.id, x.ko, x.ja, x.t || "w", x.theme || "追加"); });
}
const itemByKey = key => { const [lang, ...rest] = key.split("|"); return ITEMS[lang]?.get(rest.join("|")); };

let notesDB, notesError=false;
function notesTransaction(fn){
  return new Promise((resolve,reject)=>{
    const tx=notesDB.transaction('data',fn?'readwrite':'readonly');
    const store=tx.objectStore('data'),request=store.get('state');
    let result;
    request.onsuccess=()=>{
      result=request.result;
      if(fn){
        if(!fn(result)){tx.abort();return;}
        store.put(result,'state');
      }
    };
    tx.onabort=()=>reject(new Error("notes unavailable"));
    tx.oncomplete=()=>resolve(result);
  });
}
async function loadNotes(){
  ITEMS.note.clear();notesError=false;
  if(!allowed("note"))return;
  try{
    notesDB??=await new Promise((resolve,reject)=>{
      const req=indexedDB.open("akt-lecture-quiz",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("data");
      req.onsuccess=()=>resolve(req.result);req.onerror=reject;
    });
    const data=await notesTransaction();
    for(const deck of data?.decks||[])if(!deck.sample)deck.qs.forEach((item,i)=>{
      const id=deck.id+":"+i;
      ITEMS.note.set(id,{id,key:"note|"+id,lang:"note",item,deck,i});
    });
  }catch{notesError=true;}
}
function noteGrade(it,ok){
  return notesTransaction(data=>{
    const d=data?.decks.find(d=>d.id===it.deck.id),x=d?.qs[it.i];
    if(!x||x.q!==it.item.q||x.a!==it.item.a||JSON.stringify(x.box)!==JSON.stringify(it.item.box)||
       (x.box && d.photo!==it.deck.photo))return false;
    d.activity=crypto.randomUUID();
    x.done=true;x.wrong=!ok;
    if(!ok){x.lv=0;x.due=TODAY();}
    else if(!x.due||x.due<=TODAY()){
      x.due=TODAY()+[1,3,7,21][x.lv||0];x.lv=Math.min((x.lv||0)+1,3);
    }
    const stats=data.days[TODAY()]??={total:0,ok:0};
    stats.total++;stats.ok+=Number(ok);
    Object.assign(it.item,x);
    return true;
  });
}
function bookGrade(it,ok,record){
  const s=record||{xp:0,total:0,correct:0,best:0,dayStreak:0,cards:{}};
  const now=Date.now(),day=t=>{const d=new Date(t);return [d.getFullYear(),d.getMonth()+1,d.getDate()].join("-");};
  if(s.lastDay!==day(now)){
    s.dayStreak=s.lastDay===day(now-86400000)?(s.dayStreak||0)+1:1;s.lastDay=day(now);
  }
  const c=s.cards[it.id]??={b:0,d:0,s:0,c:0};
  c.lastMiss=!ok;c.s++;s.total++;
  if(ok){
    c.c++;s.correct++;sess.bookStreak++;
    s.best=Math.max(s.best||0,sess.bookStreak);
    const gain=10+Math.min((sess.bookStreak-1)*2,20);
    s.xp+=gain;sess.xp.book+=gain;
  }else sess.bookStreak=0;
  if(!ok||c.d<=now){
    c.b=ok?Math.min(c.b+1,6):Math.max(c.b-1,0);
    c.d=now+[0,1,3,7,16,35,75][c.b]*86400000;
  }
  return s;
}
const known=it=>it.lang==="note"?!!it.item.done:!!cardOf(it);
function daysLeft(it){
  const c=cardOf(it);
  if(!known(it))return 0;
  return it.lang==="book"?Math.ceil((c.d-Date.now())/86400000):(it.lang==="note"?c.due:c.d)-TODAY();
}
const isDue=it=>known(it)&&daysLeft(it)<=0;
const weak=it=>{const c=cardOf(it);return !!(c?.wrong||c?.lastMiss||c?.l&&c?.i===0);};
const allOf=k=>{
  const withPro=k!=="ko"||allowed("ko");
  return [...ITEMS[k].values()].filter(it=>withPro||!it.pro);
};
const eligible=(k,mode)=>allOf(k).filter(it=>mode==="shuffle"||known(it)||k==="note");
const choices=readJSON(prefsKey)||{};
let selected=new Set(Array.isArray(choices.selected)?choices.selected:kinds);
let mode=choices.mode==="shuffle"?"shuffle":"due";
let size=[5,10,20].includes(choices.size)?choices.size:10;
const selection=()=>kinds.filter(k=>allowed(k)&&selected.has(k));
function makeQueue(fields,style){
  const bins=fields.map(k=>{
    const pool=shuffle(eligible(k,style));
    if(style==="due")pool.sort((a,b)=>priority(b)-priority(a));
    return {k,pool};
  });
  const queue=[];
  while(queue.length<size){
    let batch=shuffle(bins.filter(x=>x.pool.length));
    if(!batch.length)break;
    if(batch.length>1&&batch[0].k===queue.at(-1)?.lang)batch.push(batch.shift());
    for(const bin of batch){
      const it=bin.pool.shift();queue.push({key:it.key,lang:it.lang});
      if(queue.length>=size)break;
    }
  }
  return queue;
}
function priority(it){
  return (isDue(it)?100:0)+(weak(it)?20:0)+(!known(it)?5:0)-Math.min(15,Math.max(-15,daysLeft(it)||0));
}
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
  const pool = it.lang === "en" ? allOf("en") : allOf("ko").filter(x => x.id.startsWith("b") || cardOf(x));
  const ranked = pool.filter(x => x !== it && distinct(it, x))
    .map(x => ({x, s: (x.t === it.t ? 5 : 0) + (x.theme === it.theme ? 3 : 0) + (cardOf(x) ? 1 : 0) + Math.random()}))
    .sort((a, b) => b.s - a.s);
  const out = [];
  for(const {x} of ranked){ if(out.every(o => distinct(o, x))) out.push(x); if(out.length === n) break; }
  return out;
}

const current = () => sess && sess.q[sess.idx];
function autoAudio(){ const cur = current(); if(cur && cur.mode === "listen") say(itemByKey(cur.key)); }
function next(){
  if(!sess?.answered||sess.saving||!checkScope())return;
  sess.idx++; sess.answered = false; sess.picked = null;

  if(sess.idx >= sess.q.length){ finish(); return; }
  render(); autoAudio(); window.scrollTo({top: 0});
}
async function answer(ok){
  if(sess.answered||sess.saving||!checkScope()) return;
  sess.answered = true;
  const cur = current(), it = itemByKey(cur.key), dt = (performance.now() - sess.shownAt) / 1000;
  const first = !(cur.key in sess.firstTry);
  if(ok){ sess.combo++; sess.right++; } else { sess.combo = 0; sess.wrong++; }
  sess.count++; sess.by[it.lang]++;
  if(it.lang==="book"||it.lang==="note"){
    const active=sess;
    sess.saving=true;
    try{if(it.lang==="book"){
      const result=await AKTBooks.update(record=>sess===active && checkScope()?bookGrade(it,ok,record):null);
      if(!result.saved)throw Error("book update interrupted");
      STATES.book=result.record;
    }
    else await noteGrade(it,ok);}
    catch{active.failed++;toast("保存できません。元の問題や保存設定を確認してください。","bad");}
    active.saving=false;
    if(sess!==active||view!=="session")return;
  }else{
  let gain = ok ? 10 + Math.min(sess.combo, 10) * 2 + (cur.mode === "fwd" ? 0 : 5) : 1;

  updateState(it.lang, s => {
    if(!s.cards[it.id]){
      s.seq=(s.seq||0)+1;s.cards[it.id]={e:2.5,i:0,d:TODAY(),r:0,l:0,s:TODAY(),n:s.seq};
    }
    const c=s.cards[it.id];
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
  }
  if(ok && sess.combo > 0 && sess.combo % 5 === 0) toast(`${sess.combo}連続正解！ 🔥`, "gold");
  // 間違えた言葉は、別の言語の問題をはさんで少しあとにもう一度
  if(!ok&&!cur.relearn){
    let at=Math.min(sess.q.length,sess.idx+3);
    if(sess.q[at-1]?.lang===cur.lang&&sess.q[at]&&sess.q[at].lang!==cur.lang)at++;
    sess.q.splice(at,0,{key:cur.key,lang:cur.lang,relearn:true});
  }
  sess.lastOk = ok;
  if(!ok && sess.legacy && window.AKTRoundAds){
    const round = sess;
    round.saving = true;
    try { await AKTRoundAds.miss(round, false, false, subjects[it.lang]); }
    finally { round.saving = false; }
    if(sess !== round || view !== "session" || !checkScope()) return;
  }
  render();
  if(LANG[it.lang])say(it);
  const fb = $(".fb"); if(fb && fb.getBoundingClientRect().bottom > innerHeight) fb.scrollIntoView({block: "end", behavior: "smooth"});
}
function finish(){ if(!sess||sess.saving) return; window.speechSynthesis?.cancel?.(); sess.done = true; view = "summary"; render(); window.scrollTo({top: 0}); }

/* ---------- 画面 ---------- */

function checkScope(){
  if(sess&&(sess.legacy?bilingual():sess.fields.every(allowed)))return true;
  sess=null;view="home";render();return false;
}
function start(legacy=false){
  const fields=legacy?["ko","en"]:selection();
  if(legacy&&!bilingual()||!fields.length)return;
  // An empty language should not silently turn a bilingual round into a single-language one.
  const useNew=legacy && mode==="due" && fields.some(k=>!eligible(k,"due").length);
  const q=makeQueue(fields,useNew?"shuffle":mode);
  if(!q.length){toast("先に各サービスで学習するか、シャッフルを選んでください。");return;}
  if(useNew)toast("復習できる言葉がないため、初めての言葉も混ぜます。");
  sess={q,fields,legacy,idx:0,count:0,combo:0,right:0,wrong:0,failed:0,bookStreak:0,
    by:{ko:0,en:0,book:0,note:0},xp:{ko:0,en:0,book:0},ups:[],firstTry:{},answered:false};
  view="session";render();autoAudio();window.scrollTo(0,0);
}
function lockHTML(){
  if(Object.values(subjects).some(k=>AKTAccess.uncertain(k)))return '<section class="panel hero"><h2>ミックス復習</h2><p>契約を確認できると、学習を始められます。</p></section>';
  return `<section class="panel hero mix-offer">
    <div class="eyebrow">AKT MAX</div>
    <h2>4つの分野を、ひとつのクイズに。</h2>
    <p>昨日の英単語、読み終えた本の要点、講義ノートの問題をまとめて復習。間違えた問題は、少しあとでもう一度出てきます。</p>
    <div class="field-grid">${kinds.map(k=>`<a href="/premium/?app=${subjects[k]}">${names[k]} <span>↗</span></a>`).join("")}</div>
    <a class="btn big" href="/premium/?app=max">MAXの料金と特典を見る</a>
    <p class="hint">個別プランでも、契約中の分野を組み合わせて使えます。英韓ミックスは韓国語または英語の契約で利用できます。</p>
    <a href="/premium/?app=max#restore">契約を復元する</a>
  </section>`;
}
function homeHTML(){
  const fields=selection();
  const count=fields.reduce((n,k)=>n+eligible(k,mode).length,0);
  return `<section class="panel hero">
  <div class="eyebrow">${AKTAccess.has("max")?"AKT MAX":"プレミアム"} ・ 分散学習</div>
  <h2>今日は何を混ぜる？</h2>
  <div class="field-grid">${kinds.map(k=>{
    if(!allowed(k))return `<a href="/premium/?app=${subjects[k]}">${names[k]}<small>プランを見る ↗</small></a>`;
    const n=eligible(k,mode).length,due=allOf(k).filter(isDue).length;
    return `<button data-field="${k}" aria-pressed="${selected.has(k)}">${names[k]}<small>${n.toLocaleString()}問<span>復習待ち ${due}</span></small></button>`;
  }).join("")}</div>
  <div class="method">${[["due","復習優先"],["shuffle","シャッフル"]].map(([k,label])=>`<button data-mode="${k}" aria-pressed="${mode===k}">${label}</button>`).join("")}</div>
  <p class="hint">${mode==="due"?"学習済みの言葉・本と自作問題から、復習日が来たものや苦手な問題を優先します。":"初めての単語や名著も含めて、分野が偏らないように出題します。"}</p>
  ${fields.filter(k=>!eligible(k,mode).length).map(k=>`<a class="missing" href="/${subjects[k]}/">${k==="note"?(notesError?"保存領域を確認する":"自作問題を追加する"):(names[k]+"で学習する")} →</a>`).join("")}
  <div class="amount"><b>問題数</b>${[5,10,20].map(n=>`<button data-size="${n}" aria-pressed="${size===n}">${n}問</button>`).join("")}</div>
  <button class="btn big" id="go" ${count?"":"disabled"}>${count?Math.min(size,count)+"問でスタート":fields.length?"対象の問題がありません":"分野を選んでください"}</button>
  ${bilingual()?'<button class="btn alt" id="legacy">英韓ミックスを始める</button>':""}
  ${bilingual() && !(allowed("ko") && allowed("en")) ? '<p class="hint">英韓ミックスでは未契約の言語を間違えたときに広告が表示されます。</p>' : ""}
  ${AKTAccess.has("max")?"":'<a href="/premium/?app=max">MAXで全4分野を自由に混ぜる →</a>'}
  <p class="hint">間違えた問題は追加でもう一度。結果はこのブラウザの各サービスに保存します。</p></section>`;
}
const normal=t=>String(t).normalize("NFKC").replace(/\s+/g,"").toLowerCase();
function specialHTML(cur,it){
  const book=it.book,x=it.item,graded=sess.answered;
  const right=book?book.t:x.a;
  if(!cur.answers){
    const other=book?MIX_BOOKS.filter(b=>b.c===book.c).map(b=>b.t):it.deck.qs.filter(y=>!y.box).map(y=>y.a);
    const seen=new Set([normal(right)]);
    const pool=shuffle(other).filter(a=>a&&!seen.has(normal(a))&&seen.add(normal(a)));
    cur.answers=x?.box||!pool.length?[]:shuffle([right,...pool.slice(0,3)]);
  }
  let content="";
  if(x?.box){
    const [a,b,w,h]=x.box.map(Number);
    const cover=cur.open||graded?"":`<span style="left:${a}%;top:${b}%;width:${w}%;height:${h}%">？</span>`;
    content=`<div class="mask"><img alt="自作問題のノート" src="${esc(it.deck.photo)}">${cover}</div>`;
    if(!graded)content+=cur.open?'<div class="btn-row"><button class="btn alt" id="miss">間違えた</button><button class="btn" id="yes">正解した</button></div>':'<button class="btn" id="reveal">答えを見る</button>';
  }else if(cur.answers.length){
    content=`<div class="choices">${cur.answers.map((a,i)=>`<button data-option="${i}" class="choice ${graded?a===right?"right":cur.picked===i?"wrong":"":""}" ${graded?"disabled":""}><span class="k">${i+1}</span>${esc(a)}</button>`).join("")}</div>`;
  }else if(!graded)content='<form id="typed"><input id="response" autocomplete="off" aria-label="答え" required placeholder="答えを入力"><button class="btn">答え合わせ</button></form>';
  return `<div class="qcard specials">
  <div class="qhead"><span class="mix-lang">${names[it.lang]}</span> ${cur.relearn?"もう一度":book?"この考え方を紹介した本は？":esc(it.deck.name)}</div>
  <h2>${esc(book?book.idea:x.q)}</h2>${content}
  ${graded?feedbackHTML(it):cur.open?"":'<button class="skip" id="miss">わからない</button>'}</div>`;
}
function sessionHTML(){
  const cur=current(),it=itemByKey(cur.key);
  if(!sess.answered&&!cur.started)cur.started=performance.now();
  sess.shownAt=cur.started;
  const pct=100*(sess.idx+Number(sess.answered))/sess.q.length;
  const top=`<div class="sess-top"><button class="x" id="quit" aria-label="終了して結果を見る">×</button><div class="prog"><i style="width:${pct}%"></i></div><div class="combo">${sess.combo>=2?"×"+sess.combo:""}</div></div>
    <div class="sess-meta"><span>第 ${sess.idx+1} 問 / ${sess.q.length} 問</span><span>正解 ${sess.right}　不正解 ${sess.wrong}</span></div>`;
  if(!LANG[it.lang])return top+specialHTML(cur,it);
  if(!cur.mode) cur.mode = pickMode(it, cur.relearn);
  if(!cur.choices) cur.choices = shuffle([it, ...distractors(it, 3)]).map(x => x.key);
  const name = LANG[it.lang].name;
  const label = cur.mode === "fwd" ? "意味を選ぼう" : cur.mode === "rev" ? `${name}を選ぼう` : `聞こえた${name}の意味は？`;
  const prompt = cur.mode === "fwd" ? `${word(it)}${spk(it)}`
    : cur.mode === "rev" ? `<span class="ja">${esc(it.ja)}</span>`
    : `<button class="listen-btn" data-say="${esc(it.key)}" aria-label="もう一度聞く">${ICON_SPK}</button><div class="speed"><button data-say="${esc(it.key)}" data-slow="1">🐢 ゆっくり</button></div>`;
  return top+`  <div class="qcard" style="margin-top:10px">
    <div class="qhead"><span class="qkind">${langTag(it)} ${cur.relearn ? "もう一度 · " : ""}${label}</span><span class="stars">${stars(cardLevel(cardOf(it)))}</span></div>
    <div class="prompt">${prompt}</div><div class="spacer"></div>
    <div class="choices">${cur.choices.map((key, k) => { const x = itemByKey(key);
      let cls = ""; if(sess.answered){ if(key === it.key) cls = "right"; else if(key === sess.picked) cls = "wrong"; }
      return `<button class="choice ${cls}" data-pick="${esc(key)}" ${sess.answered ? "disabled" : ""}><span class="k">${k + 1}</span>${cur.mode === "rev" ? word(x) : esc(x.ja)}</button>`; }).join("")}</div>
    ${sess.answered ? feedbackHTML(it) : ""}
  </div>`;
}

function feedbackHTML(it){
  const cur=current(),days=daysLeft(it),when=days<=0?"今日":days===1?"明日":days+"日後";
  const back=!sess.lastOk&&!cur.relearn?"このセットでもう一度出題します。":"";
  const details=it.book?`<b>『${esc(it.book.t)}』</b>　${esc(it.book.a)}<p>${esc(it.book.one)}</p>`:
    it.item?`<b>${it.item.box?"":esc(it.item.a)}</b><p>${esc(it.item.note||"")}</p>`:
    `<div class="fb-ans">${spk(it)}<div>${word(it)}<div class="ja">${esc(it.ja)}</div></div></div>`;
  return `<div class="fb ${sess.lastOk?"good":"bad"}" role="status">
    <div class="fb-h">${sess.lastOk?"正解！":"もう一度確認しよう"}</div>${details}
    <div class="note">${back} 次の復習は${when}</div>
    <button class="btn" id="next">${sess.idx+1===sess.q.length?"結果を見る":"次の問題へ"}</button></div>`;
}
function summaryHTML(){
  const acc=sess.count?Math.round(sess.right/sess.count*100):0;
  return `<section class="panel hero">
    <div class="eyebrow">ミックス復習の結果</div>
    <h2>${sess.count}問中 ${sess.right}問正解 ・ ${acc}%</h2>
    <div class="mix-split">${kinds.filter(k=>sess.by[k]).map(k=>`<div><b>${sess.by[k]}問</b><span>${names[k]} ${sess.xp[k]?"+"+sess.xp[k]+"XP":""}</span></div>`).join("")}</div>
    <p class="hint">${sess.failed?sess.failed+"件の記録を保存できませんでした。":"各サービスに回答と次の復習日を記録しました。"}</p>
    <button class="btn" id="again">同じ設定でもう一度</button><button class="btn alt" id="home">分野を選び直す</button></section>`;
}
function renderChip(){
  $("#dueChip").textContent=selection().reduce((n,k)=>n+allOf(k).filter(isDue).length,0);
}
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
  function savePrefs(){
    choices.mode=mode;writeJSON(prefsKey,{mode,selected:[...selected],size});render();
  }
  document.querySelectorAll("[data-field]").forEach(b=>b.onclick=()=>{
    const k=b.dataset.field;selected.has(k)?selected.delete(k):selected.add(k);savePrefs();
  });
  document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{mode=b.dataset.mode;savePrefs();});
  document.querySelectorAll("[data-size]").forEach(b=>b.onclick=()=>{size=Number(b.dataset.size);savePrefs();});
  document.querySelectorAll("[data-option]").forEach(b=>b.onclick=()=>{
    if(sess.answered||performance.now()-sess.shownAt<250)return;
    const cur=current(),it=itemByKey(cur.key);
    cur.picked=Number(b.dataset.option);
    answer(cur.answers[cur.picked]===(it.book?it.book.t:it.item.a));
  });
  if($("#typed"))$("#typed").onsubmit=e=>{
    e.preventDefault();answer(normal($("#response").value)===normal(itemByKey(current().key).item.a));
  };
  on("reveal",()=>{current().open=true;render();});
  on("yes",()=>answer(true));on("miss",()=>answer(false));
  on("go",()=>start());on("legacy",()=>start(true));on("again",()=>start(sess.legacy));
  on("next", next); on("quit", finish);
  on("home", () => { sess = null; view = "home"; render(); });
}
document.addEventListener("keydown", e => {
  if(view!=="session"||!sess||e.target.tagName==="INPUT"||e.isComposing)return;
  if(/^[1-4]$/.test(e.key) && !sess.answered){ const b = document.querySelectorAll("[data-pick],[data-option]")[+e.key - 1]; if(b) b.click(); }
  else if((e.key === "Enter" || e.key === " ") && sess.answered){ e.preventDefault(); next(); }
});

async function updateAccess(){
  if(view==="session"){checkScope();return;}
  STATES={ko:readState("ko"),en:readState("en"),book:await AKTBooks.read().catch(()=>readJSON("meicho_v2"))};
  await loadNotes();
  if(view==="session")return;
  if(!choices.mode&&mode==="due"&&!selection().some(k=>allOf(k).some(known))){
    mode="shuffle";choices.mode=mode;
  }
  if(!isPremium()){sess=null;view="lock";}
  else if(view==="lock")view="home";
  render();
}
Promise.all([loadKorean(),AKTAccess.refresh()]).then(()=>{
  window.addEventListener("akt-access",updateAccess);
  window.addEventListener("storage",e=>{
    if([LANG.ko.key,LANG.en.key,"meicho_v2"].includes(e.key)&&view==="home")updateAccess();
  });
  window.addEventListener("pageshow",e=>{if(e.persisted)updateAccess();});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&view==="home")updateAccess();});
  return updateAccess();
});
