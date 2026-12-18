const LS_KEY = "ten-a-day-english-v1";
const SPEECH_LOCALE = "en-US";
const BANK = WORD_GROUPS.flatMap(([group, theme, words]) => words.map(([en, ja]) => ({
  id: `${group}:${en}`,
  en,
  ja,
  t: /^[a-z]+$/i.test(en) ? "w" : "p",
  theme,
})));
const itemIndex = new Map(BANK.map(item => [item.id, item]));
const itemById = id => itemIndex.get(id);

const freshState = () => ({
  v: 1, xp: 0, streak: 0, lastGoalDay: null, bestCombo: 0,
  correct: 0, answers: 0, cards: {}, settings: {auto: true, slow: false},
  quest: {day: null, combo: 0}, today: null, items: {hint: 0, boost: 0, freeze: 0},
  boostLeft: 0, badges: {}, title: null, rewardedLv: 1,
});
let S = freshState();
let view = "home", sess = null, bookFilter = "all", bookQuery = "", confirmReset = false;
let dict = webSpeechDict();

function TODAY(){
  const now = new Date();
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
}

const learnedItems = () => BANK.filter(it => S.cards[it.id]);
const newPool = () => BANK.filter(it => !S.cards[it.id]);

const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shuffle = a => {a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};

function loadLocal(){
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY));
    if(saved?.v === 1) S = saved;
  } catch {}
}
function persist(){
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(S));
  } catch {
    $(".save-note").textContent = "学習記録を保存できません。このページを閉じると今回の記録が消える場合があります";
  }
}

/* 1日の上限はなし。日付が変わったらデイリークエストだけリセット */
function dailyUnlock(){
  const t = TODAY();
  if(S.quest.day !== t){ S.quest = {day:t, combo:0}; }
  todayStats();
  applyFreeze();
}
/* 今日の記録（日付が変わったら新しくする）。結果画面「今日の結果」で使う */
function todayStats(){
  const t = TODAY();
  if(!S.today || S.today.day !== t) S.today = {day:t, ans:0, right:0, xp:0, secs:0, ups:[], wrong:[]};
  return S.today;
}
const addStudyTime = sec => { if(sec>0) todayStats().secs += Math.min(sec, 60); };

/* ================= 間隔反復（SM-2系 + 想起率推定） ================= */
function cardLevel(c){ if(!c || !c.r) return 0; if(c.i>=60) return 5; if(c.i>=21) return 4; if(c.i>=7) return 3; if(c.i>=3) return 2; return 1; }
const LV_NAME = ["学習中","覚えたて","なじんできた","安定","定着","マスター"];
function stars(lv){ return "★".repeat(lv)+"<i>"+"★".repeat(5-lv)+"</i>" }
/* grade: 0=不正解, 1=正解(時間かかった), 2=正解, 3=即答 */
function schedule(c, grade){
  const t = TODAY();
  if(grade===0){ c.l=(c.l||0)+1; c.e=Math.max(1.3,c.e-0.2); c.i=0; c.d=t+1; c.w=t; return; }
  let ni;
  if(!c.r || c.i===0) ni = 1;
  else if(c.i===1) ni = grade===1?2:(grade===3?4:3);
  else ni = c.i * (grade===1?1.2:(grade===3?c.e*1.3:c.e));
  if(grade===1) c.e=Math.max(1.3,c.e-0.15);
  if(grade===3) c.e=Math.min(3.0,c.e+0.1);
  if(ni>7) ni = ni*(0.95+Math.random()*0.1);
  c.i = Math.max(1,Math.round(ni)); c.r=(c.r||0)+1; c.d=t+c.i;
}
/* 忘却曲線：前回の間隔で想起率90%になるよう R = 0.9^(経過日/間隔) */
function retention(c){ if(!c || !c.r || !c.i) return null; const last = c.d - c.i; const el = Math.max(0, TODAY()-last); return Math.pow(0.9, el / c.i); }

function dueItems(){ const t=TODAY(); return learnedItems().filter(it=>S.cards[it.id].d<=t); }
function weakItems(){ return learnedItems().filter(it=>{const c=S.cards[it.id]; return (c.l||0)>0 && cardLevel(c)<3}); }
function masteredCount(){ return learnedItems().filter(it=>cardLevel(S.cards[it.id])>=4).length }
function learnedToday(){ return learnedItems().filter(it=>S.cards[it.id].s===TODAY()).length }

/* ================= レベル ================= */
/* 称号：レベルで解放。解放済みの中から好きなものを付けられる */
const TITLES = [
  [1,"Seedling","新芽","はじめの一歩"],[3,"Explorer","探検家","英語の音に慣れてきた"],[5,"Chatterbox","おしゃべり","あいさつはばっちり"],
  [8,"Traveler","旅人","旅先のひとことを練習"],[12,"Word Hunter","語彙ハンター","新しい言葉を集めるのが得意"],
  [16,"Conversation Starter","会話のきっかけ役","自分から話しかける練習"],[20,"Regular","常連","すっかり習慣に"],
  [25,"Word Nerd","英語好き","英語の表現を集めるのが楽しい"],[30,"Storyteller","語り手","体験を英語で話す練習"],
  [40,"Wordsmith","言葉の職人","使える表現が増えてきた"],[50,"Master","マスター","積み重ねた学習の証"],
  [70,"Legend","伝説","コツコツ続けた証"],[100,"Hall of Fame","殿堂入り","レベル100達成"]
];
const TIER_COLORS = ["var(--jade)","var(--jade)","var(--cobalt)","var(--cobalt)","var(--gold)","var(--gold)","var(--verm)","var(--verm)","var(--ink)","var(--ink)","var(--gold)","var(--verm)","var(--ink)"];
const xpNeed = lv => 80 + lv*20;
function levelInfo(xp){ let lv=1, rest=xp; while(rest >= xpNeed(lv)){ rest-=xpNeed(lv); lv++; } return {lv, rest, need:xpNeed(lv)}; }
function titleIndexFor(lv){ let k=0; TITLES.forEach((x,i)=>{ if(lv>=x[0]) k=i; }); return k; }
function equippedTitle(){ const lv=levelInfo(S.xp).lv; const k = (S.title!=null && TITLES[S.title] && TITLES[S.title][0]<=lv) ? S.title : titleIndexFor(lv); return {k, t:TITLES[k]}; }

/* アイテム：💡ヒント（選択肢を2つ消す／文字を1つ置く）・⚡XPブースト（10問XP2倍）・🛡️ストリーク守り（休んだ日を1日守る） */
const ITEMS = {hint:["💡","ヒント","選択肢を2つ消す／正しいタイルを1つ置く"], boost:["⚡","XPブースト","使うと10問のあいだXPが2倍"], freeze:["🛡️","ストリーク守り","学習できなかった日を1日分守る（自動で使用）"]};
function rewardsFor(lv){
  const r={hint:2};
  if(lv%3===0) r.freeze=1;
  if(lv%5===0) r.boost=1;
  if(lv%10===0) r.hint=5;
  const t = TITLES.find(x=>x[0]===lv);
  return {items:r, title:t||null};
}
function grantLevels(to, silent){
  const from = (S.rewardedLv||1)+1; const got={hint:0,boost:0,freeze:0}; const titles=[];
  for(let lv=from; lv<=to; lv++){ const r=rewardsFor(lv); for(const k in r.items){ got[k]+=r.items[k]; S.items[k]=(S.items[k]||0)+r.items[k]; } if(r.title) titles.push(r.title); }
  if(to>=from) S.rewardedLv = to;
  if(silent && to>=from) toast("これまでのレベル報酬を受け取りました");
  return {got, titles};
}
function addXP(n){
  if(n>0 && S.boostLeft>0 && view==="session") n*=2;
  const before = levelInfo(S.xp).lv; S.xp += n; const after = levelInfo(S.xp).lv;
  if(n>0) todayStats().xp += n;
  renderBar();
  if(after>before){ const g=grantLevels(after); showLevelUp(after, g); }
  return n;
}

/* 実績（バッジ）：達成するとボーナスXP */
const BADGES = [
  ["first","はじめての一語","最初の言葉を学ぶ",20,()=>learnedItems().length>=1],
  ["learn10","10語コレクター","10件学ぶ",50,()=>learnedItems().length>=10],
  ["learn50","50語の壁","50件学ぶ",100,()=>learnedItems().length>=50],
  ["learn100","100語マスター","100件学ぶ",200,()=>learnedItems().length>=100],
  ["learn200","教材コンプリート","200件学ぶ",300,()=>learnedItems().length>=200],
  ["combo10","コンボ職人","10連続正解",50,()=>S.bestCombo>=10],
  ["combo25","止まらない","25連続正解",120,()=>S.bestCombo>=25],
  ["combo50","パーフェクトマシン","50連続正解",250,()=>S.bestCombo>=50],
  ["ok100","正解100","累計100問正解",80,()=>S.correct>=100],
  ["ok500","正解500","累計500問正解",200,()=>S.correct>=500],
  ["ok1000","正解1000","累計1000問正解",400,()=>S.correct>=1000],
  ["star4","はじめての定着","★4（定着）の言葉が1件",80,()=>masteredCount()>=1],
  ["star4x20","定着の達人","★4以上の言葉が20件",250,()=>masteredCount()>=20],
  ["marathon","マラソン","1回で100問解く",150,()=>sess && sess.count>=100],
  ["streak3","3日坊主卒業","3日連続でゴール達成",60,()=>S.streak>=3],
  ["streak7","1週間皆勤","7日連続でゴール達成",150,()=>S.streak>=7],
  ["streak30","習慣の力","30日連続でゴール達成",500,()=>S.streak>=30]
];
function checkBadges(){
  let any=false;
  for(const [id,name,,xp,test] of BADGES){
    if(S.badges[id]) continue;
    let ok=false; try{ ok=test() }catch(e){}
    if(ok){ S.badges[id]=TODAY(); any=true; toast(`🏅 実績解除「${name}」 +${xp}XP`, "gold"); const g=addXP(xp); if(sess && !sess.done) sess.xp+=g; }
  }
  return any;
}
/* ストリーク守り：休んだ日数ぶん自動で消費 */
function applyFreeze(){
  const t=TODAY(); if(S.lastGoalDay==null || S.streak<=0) return;
  const missed = t-1-S.lastGoalDay;
  if(missed>0 && (S.items.freeze||0)>=missed){ S.items.freeze-=missed; S.lastGoalDay=t-1; toast(`🛡️ ストリーク守りを${missed}個使って、${S.streak}日連続を守りました`); persist(); }
}

/* ================= 音声 ================= */
const ICON_SPK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const ICON_MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const audioOK = () => "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";
function englishVoice(){
  const voices = speechSynthesis.getVoices();
  return voices.find(voice => /^en[-_]US$/i.test(voice.lang))
    || voices.find(voice => /^en(?:[-_]|$)/i.test(voice.lang));
}
function say(text, slow){
  if(!audioOK()) return;
  try {
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = englishVoice();
    if(voice) utterance.voice = voice;
    utterance.lang = voice?.lang || SPEECH_LOCALE;
    utterance.rate = (slow ?? S.settings.slow) ? 0.72 : 0.95;
    utterance.onerror = event => {
      if(!["canceled", "interrupted", "not-allowed"].includes(event.error)){
        toast("英語の音声を再生できませんでした");
      }
    };
    speechSynthesis.speak(utterance);
  } catch {
    toast("英語の音声を再生できませんでした");
  }
}

const normalize = text => text.toLowerCase().replace(/’/g, "'").replace(/[^a-z0-9' -]/g, "").replace(/\s+/g, " ").trim();
function normalizeSpeech(text){
  return normalize(text)
    .replace(/\bcan't\b/g, "cannot")
    .replace(/n't\b/g, " not")
    .replace(/'m\b/g, " am")
    .replace(/'re\b/g, " are")
    .replace(/'ll\b/g, " will")
    .replace(/'d like\b/g, " would like")
    .replace(/\b(it|what)'s\b/g, "$1 is")
    .replace(/\blet's\b/g, "let us");
}

/* ================= セッション ================= */
function pickMode(it, relearn){
  if(relearn) return "en2ja";
  const lv = cardLevel(S.cards[it.id]);
  const a = audioOK();
  const opts = lv===0 ? ["en2ja"]
    : lv===1 ? (a?["ja2en","listen"]:["ja2en","en2ja"])
    : lv===2 ? (a?["listen","tiles"]:["tiles","ja2en"])
    : ["tiles", a?"listen":"tiles", "tiles"];
  return opts[Math.floor(Math.random()*opts.length)];
}
/* セッションの種類
   endless : 復習待ち → 新しい言葉 → 学習済みシャッフル を混ぜて、自分で終えるまで無限に続く
   shuffle : 学習済みの言葉すべてをシャッフルして出し続ける（分散・交互練習）
   weak    : 間違えたことのある言葉を中心に出し続ける */
const ROUND = 10;
function startSession(kind,theme){
  if(kind==="theme" && (!AKTAccess.has("english") || !BANK.some(x=>x.theme===theme)))return;
  dailyUnlock();
  if(kind!=="theme" && kind!=="endless" && !learnedItems().length){ toast("まだ学習した言葉がありません"); return; }
  sess = {kind,theme,q:[],idx:0,combo:0,firstTry:{},right:0,wrong:0,xp:0,ups:[],news:0,answered:false,count:0,recent:[],queuedDue:new Set(),soldOutTold:false};
  refill();
  if(!sess.q.length){ toast("出題できる言葉がありません"); sess=null; return; }
  view="session"; render(); autoAudio();
}
function pendingIds(){ return new Set(sess.q.slice(sess.idx).map(x=>x.id)); }
/* 学習済みから重み付きでランダムに選ぶ（記憶率が低い・よく間違える・最近出ていない言葉ほど出やすい） */
function pickLearned(n, pool){
  const avoid = new Set([...sess.recent.slice(-12), ...pendingIds()]);
  let cand = (pool || learnedItems()).filter(it=>!avoid.has(it.id));
  if(!cand.length) cand = (pool || learnedItems()).filter(it=>!pendingIds().has(it.id));
  const out=[];
  while(out.length<n && cand.length){
    const w = cand.map(it=>{ const c=S.cards[it.id]; const r=retention(c); return 0.3 + (r==null?0.6:1-r) + Math.min(3,(c.l||0))*0.35 + (cardLevel(c)<=1?0.4:0); });
    let x=Math.random()*w.reduce((a,b)=>a+b,0), k=0; while(k<w.length-1 && x>w[k]){ x-=w[k]; k++; }
    out.push(cand[k]); cand.splice(k,1);
  }
  return out;
}
function refill(){
  const block=[]; const pend=pendingIds();
  if(sess.kind==="theme"){
    if(!AKTAccess.has("english"))return;
    const words=shuffle(BANK.filter(it=>it.theme===sess.theme&&!pend.has(it.id)));
    for(const it of words.slice(0,5)){
      if(!S.cards[it.id])sess.q.push({id:it.id,kind:"intro"});
      sess.q.push({id:it.id,kind:"quiz",fresh:!S.cards[it.id]});
    }
    return;
  }
  if(sess.kind==="endless"){
    // 1) 復習時期が来た言葉（まだこのセッションで出していないもの）
    const due = shuffle(dueItems().filter(it=>!sess.queuedDue.has(it.id) && !pend.has(it.id))).slice(0,6);
    due.forEach(it=>{ sess.queuedDue.add(it.id); block.push({id:it.id,kind:"quiz"}); });
    // 学習済みが STOCK 件たまるまでは新しい言葉を多めに出し、同じ言葉ばかりにならないようにする
    const STOCK = 10;
    const pendingNew = sess.q.slice(sess.idx).filter(x=>x.kind==="intro").length;
    const short = STOCK - learnedItems().length - pendingNew;
    const nNew = short > 2 ? Math.min(4, short) : 2;
    // 2) 学習済みのシャッフル（分散・交互練習）
    const nMix = short > 2 ? 1 : (due.length>=4 ? 1 : 4);
    const dueIds = new Set(due.map(it => it.id));
    pickLearned(nMix, learnedItems().filter(it => !dueIds.has(it.id))).forEach(it=>block.push({id:it.id,kind:"quiz"}));
    // 3) 新しい言葉（紹介 → 少しあとに確認テスト）
    const fresh = newPool().filter(it=>!pend.has(it.id)).slice(0,nNew);
    const mixed = shuffle(block.slice(due.length));
    fresh.forEach(it=>{
      const pos = Math.floor(Math.random()*(mixed.length+1));
      mixed.splice(pos,0,{id:it.id,kind:"intro"});
      mixed.splice(Math.min(mixed.length,pos+3),0,{id:it.id,kind:"quiz",fresh:true});
    });
    if(!newPool().length && !sess.soldOutTold){
      sess.soldOutTold = true;
      toast("すべての言葉を学習しました。シャッフル復習を続けます");
    }
    sess.q.push(...block.slice(0, due.length), ...mixed);
  } else {
    const pool = sess.kind==="weak" ? (weakItems().length ? weakItems() : null) : null;
    pickLearned(8, pool).forEach(it=>sess.q.push({id:it.id,kind:"quiz"}));
  }
}
function current(){ return sess && sess.q[sess.idx] }
function nextItem(){
  stopMic(); sess.idx++; sess.answered=false; sess.picked=null; sess.heard="";
  if(sess.idx >= 40){ sess.q.splice(0, sess.idx); sess.idx = 0; sess.shownIdx = null; }
  if(sess.q.length - sess.idx < 4 || (sess.kind==="endless" && learnedItems().length < 10 && !sess.q.slice(sess.idx).some(x=>x.kind==="intro"))) refill();
  if(sess.idx >= sess.q.length) return finishSession();
  render(); autoAudio();
  const qc=document.querySelector(".sess-top"); if(qc && qc.getBoundingClientRect().top<0) window.scrollTo({top:0});
}
function autoAudio(){
  const cur=current(); if(!cur) return; const it=itemById(cur.id);
  if(cur.kind==="intro" && S.settings.auto) say(it.en);
  else if(cur.mode==="listen") say(it.en);
}
async function answer(ok, opts={}){
  if(sess.answered) return; stopMic(); sess.answered=true;
  const cur=current(), it=itemById(cur.id); const dt=(performance.now()-sess.shownAt)/1000;
  const first = !(cur.id in sess.firstTry);
  if(!S.cards[it.id]){ S.seq=(S.seq||0)+1; S.cards[it.id]={e:2.5,i:0,d:TODAY(),r:0,l:0,s:TODAY(),n:S.seq}; }
  const c = S.cards[it.id];
  const lvBefore = cardLevel(c);
  const wasDue = c.d <= TODAY() || !c.r;
  S.answers++; sess.count++; sess.recent.push(it.id);
  if(sess.recent.length > 12) sess.recent.shift();
  { const T=todayStats(); T.ans++; if(ok) T.right++; else if(!T.wrong.includes(it.id)){ T.wrong.push(it.id); if(T.wrong.length>60) T.wrong.shift(); } addStudyTime(dt); }
  if(ok){
    sess.combo++; sess.right++; S.correct++; S.quest.combo=Math.max(S.quest.combo,sess.combo); S.bestCombo=Math.max(S.bestCombo,sess.combo);
    let gain = 10 + Math.min(sess.combo,10)*2 + (cur.mode==="tiles"||cur.mode==="listen"?5:0) + (opts.spoken?5:0);
    if(cur.hinted) gain = Math.ceil(gain/2);
    sess.xp+=addXP(gain);
    if(sess.combo>0 && sess.combo%5===0) toast(`${sess.combo}連続正解！ 🔥`, "gold");
  } else { sess.combo=0; sess.wrong++; sess.xp+=addXP(1); }
  if(first){
    sess.firstTry[cur.id]=ok;
    // 復習時期が来ている言葉は通常どおり間隔を更新。まだ先の言葉は、間違えたときだけ間隔を短く戻す
    if(wasDue || !ok){
      const slowT = cur.mode==="tiles" ? 18 : 9, fastT = cur.mode==="tiles" ? 6 : 2.5;
      const grade = !ok ? 0 : (dt>slowT || cur.hinted) ? 1 : (dt<fastT && lvBefore>=2) ? 3 : 2;
      schedule(c, grade);
    }
    const lvAfter = cardLevel(c);
    if(lvAfter>lvBefore){ sess.ups.push({id:it.id,from:lvBefore,to:lvAfter}); { const T=todayStats(); if(!T.ups.includes(it.id)){ T.ups.push(it.id); if(T.ups.length>100) T.ups.shift(); } } toast(`${it.en}  ${"★".repeat(lvAfter)} ${LV_NAME[lvAfter]}に昇格！`); }
  }
  if(!ok){
    // 同じセッション内で再テスト（間隔をあけた再学習）
    const at = Math.min(sess.q.length, sess.idx+3);
    sess.q.splice(at,0,{id:cur.id,kind:"quiz",relearn:true});
  }
  if(sess.count % ROUND === 0){ const g=addXP(20); sess.xp+=g; toast(`ラウンド ${sess.count/ROUND} クリア！ +${g}XP`, "gold"); }
  if(S.boostLeft>0){ S.boostLeft--; if(!S.boostLeft) toast("⚡ XPブーストが終わりました"); }
  checkBadges();
  sess.lastOk = ok;
  persist();
  if(!ok && window.AKTRoundAds){
    const round = sess;
    round.showingSpot = true;
    try { await window.AKTRoundAds.miss(round, true, AKTAccess.has("english")); }
    finally { round.showingSpot = false; }
    if(sess !== round || view !== "session" || round.done) return;
  }
  render();
  // スマホで「つぎへ」が画面の外に隠れないようにする
  const fb=document.querySelector(".fb"); if(fb){ const r=fb.getBoundingClientRect(); if(r.bottom>innerHeight) fb.scrollIntoView({block:"end",behavior:"smooth"}); }
  if(S.settings.auto) say(it.en);
}
/* 「今日はここまで」：いまのセッションを締めて、今日の結果を表示 */
function endDay(){
  if(sess && !sess.done && sess.count+sess.news>0) finishSession();
  closeLevelUp(); stopMic(); sess=null; view="today"; render(); window.scrollTo({top:0});
}
function finishSession(){
  if(sess.done) return;
  const t=TODAY();
  const goal = sess.count>0 && dueItems().length===0;
  let bonus = sess.count>=5 ? 20 : 0;
  if(goal && S.lastGoalDay!==t){ S.streak = (S.lastGoalDay===t-1) ? S.streak+1 : 1; S.lastGoalDay=t; bonus+=50; }
  if(bonus){ sess.xp += addXP(bonus); }
  checkBadges();
  stopMic(); sess.done=true; sess.goal=goal; persist(); render();
}

/* ================= 描画 ================= */
const $ = s => document.querySelector(s);
function toast(msg, cls){ const el=document.createElement("div"); el.className="toast "+(cls||""); el.textContent=msg; $("#toasts").appendChild(el); setTimeout(()=>el.remove(),2200); }
/* レベルアップ画面：連続で上がったら1枚にまとめる。背景タップ・Enter・Escで閉じられる */
let luPending=null;
function closeLevelUp(){ const w=document.querySelector(".levelup"); if(w) w.remove(); luPending=null; }
function showLevelUp(lv, g){
  if(luPending){ // すでに開いているなら報酬を合算して描き直す
    for(const k in g.got) luPending.got[k]=(luPending.got[k]||0)+g.got[k];
    luPending.titles.push(...g.titles); luPending.lv=lv; g=luPending;
  } else { luPending={lv, got:Object.assign({},g.got), titles:g.titles.slice()}; g=luPending; }
  let w=document.querySelector(".levelup");
  if(!w){ w=document.createElement("div"); w.className="levelup"; document.body.appendChild(w);
    w.addEventListener("click",e=>{ if(e.target===w) closeLevelUp(); }); }
  const t = g.titles.length ? g.titles[g.titles.length-1] : null;
  const items = Object.entries(g.got).filter(([,n])=>n>0).map(([k,n])=>`<li><span>${ITEMS[k][0]} ${ITEMS[k][1]}</span><b>×${n}</b></li>`).join("");
  const nextT = TITLES.find(x=>x[0]>lv);
  w.innerHTML=`<div class="levelup-box" role="dialog" aria-modal="true" aria-label="レベルアップ"><div class="eyebrow">LEVEL UP</div><div class="n">${lv}</div>
    ${t?`<div class="newtitle"><span class="eyebrow">新しい称号を獲得</span><div class="ko" lang="en">${esc(t[1])}</div><div class="t">${esc(t[2])}</div><div class="hint">${esc(t[3])}</div></div>`:""}
    ${items?`<ul class="loot">${items}</ul>`:""}
    ${nextT?`<div class="hint">次の称号「${esc(nextT[1])}」は Lv.${nextT[0]} で解放</div>`:""}
    <button class="btn gold" id="luOk">受け取る</button></div>`;
  const b=w.querySelector("#luOk"); b.onclick=closeLevelUp; b.focus({preventScroll:true});
}
function renderBar(){
  const L=levelInfo(S.xp), {t:[,en,ja]}=equippedTitle();
  $("#lvlN").textContent=L.lv; $("#lvlTitle").textContent=en; $("#lvlTitleJa").textContent=ja;
  $("#lvlN").style.background = TIER_COLORS[titleIndexFor(L.lv)];
  $("#xpText").textContent=`${L.rest} / ${L.need} XP`; $("#xpFill").style.width=(L.rest/L.need*100)+"%";
  const alive = S.lastGoalDay!=null && TODAY()-S.lastGoalDay<=1;
  $("#streakN").textContent = alive ? S.streak : 0;
  $("#dueChip").textContent = dueItems().length;
  document.querySelectorAll("#tabs button").forEach(b=>b.setAttribute("aria-selected", String(b.dataset.v===view)));
  $("#tabs").hidden = view==="session";
}
/* 問題が切り替わった直後の連打（前の「つぎへ」の2回目）で誤答しないようにする */
const tooSoon = () => sess && sess.shownAt && performance.now()-sess.shownAt < 280;
let lastHTML="";
function render(){
  if(sess?.showingSpot) return;
  renderBar();
  const v=$("#view");
  const html = view==="home" ? homeHTML() : view==="book" ? bookHTML() : view==="how" ? howHTML() : view==="me" ? meHTML() : view==="today" ? todayHTML()
    : view==="session" ? (sess.done ? summaryHTML() : sessionHTML()) : "";
  // 中身が変わらないときは差し替えない（押している最中のボタンが消えてタップが無効になるのを防ぐ）
  if(html!==lastHTML || !v.firstElementChild){ v.innerHTML=html; lastHTML=html; bind(); }
  if(view==="session" && !sess.done && !sess.answered && sess.shownIdx!==sess.idx+":"+sess.q.length){ sess.shownIdx=sess.idx+":"+sess.q.length; sess.shownAt=performance.now(); }
}
function spkBtn(en, lg){ return audioOK() ? `<button class="play${lg?' lg':''}" data-say="${esc(en)}" aria-label="発音を聞く">${ICON_SPK}</button>` : "" }
function tag(t){ return t==="p" ? '<span class="tag p">フレーズ</span>' : '<span class="tag w">単語</span>' }

function homeHTML(){
  const due=dueItems(), weak=weakItems(), learned=learnedItems(), pool=newPool();
  const lt = learnedToday();
  const recent = learned.slice().sort((a,b)=>(S.cards[b.id].n||0)-(S.cards[a.id].n||0)).slice(0,10);
  const quests = [
    {t:"新しい言葉を10件学ぶ", done: lt>=10, pg:`${Math.min(lt,10)}/10`},
    {t:"復習待ちを0にする", done: due.length===0, pg:`残り${due.length}`},
    {t:"5連続正解する", done: S.quest.combo>=5, pg:`最高${S.quest.combo}`}
  ];
  const newLabel = `未学習 ${pool.length} / ${BANK.length} 件`;
  return `${audioOK()?"":`<div class="banner"><span>このブラウザでは読み上げを利用できません</span><button class="btn alt" id="goHow">音声を設定</button></div>`}
  <section class="panel hero">
    <div class="hero-heading"><div class="eyebrow">${esc(newLabel)}</div><a href="premium.html">プレミアム</a></div>
    <h2>${due.length ? `復習待ち ${due.length} 件。今日の復習から始めよう。` : "毎日使える英語を、クイズで覚えよう。"}</h2>
    <div class="stats">
      <div class="stat new"><b>${learned.length}</b><span>学習済み</span></div>
      <div class="stat due"><b>${due.length}</b><span>復習待ち</span></div>
      <div class="stat weak"><b>${weak.length}</b><span>苦手</span></div>
      <div class="stat ok"><b>${masteredCount()}</b><span>定着 ★4+</span></div>
    </div>
    <button class="btn alt" id="myPhrases">マイフレーズ・テーマ別練習 ${S.phrases?.length ? "（"+S.phrases.length+"）" : ""}</button>
    <button class="btn big" id="go">エンドレス学習スタート </button>
    <div class="btn-row">
      <button class="btn alt" id="goShuffle" ${learned.length?"":"disabled"}>学習済みを全部シャッフル（${learned.length}）</button>
      <button class="btn alt" id="goWeak" ${weak.length?"":"disabled"}>苦手だけ（${weak.length}）</button>
    </div>
    <p class="hint" style="margin:0;text-align:left">10問ごとにボーナスXP。好きなタイミングで終了できます。</p>
    ${(S.today && S.today.day===TODAY() && S.today.ans) ? `<button class="btn alt" id="goToday">🌙 今日の結果を見る（${S.today.ans}問・+${S.today.xp}XP）</button>` : ""}
    ${invHTML()}
  </section>
  ${AKTAccess.has("english")?`<section class="panel" style="display:grid;gap:12px"><label for="study-theme">テーマ別の集中練習</label><select id="study-theme" style="font:inherit;padding:12px;border-radius:10px">${[...new Set(BANK.map(it=>it.theme))].map(t=>"<option>"+esc(t)+"</option>").join("")}</select><button class="btn" id="themeStart">選んだテーマで学ぶ</button></section>`:""}
  <div class="banner"><span>🔀 韓国語アプリの言葉とまぜて復習する「ミックス復習」（プレミアム会員向け）</span><a class="btn alt" href="../mix/" style="text-decoration:none">開く</a></div>
  <section class="panel" style="display:flex;flex-direction:column;gap:12px">
    <div class="eyebrow">デイリークエスト</div>
    <ul class="quests">${quests.map(q=>`<li class="${q.done?"done":""}"><span class="qbox">${q.done?"✓":""}</span><span class="t">${q.t}</span><span class="pg">${q.pg}</span></li>`).join("")}</ul>
  </section>
  <section class="panel" style="display:flex;flex-direction:column;gap:12px">
    <div class="eyebrow">最近学んだ言葉</div>
    ${recent.length ? `<div class="today-list">${recent.map(it=>`
      <div class="wcard"><div class="txt"><span class="ko" lang="en">${esc(it.en)}</span><span class="ja">${esc(it.ja)}</span></div>${spkBtn(it.en)}</div>`).join("")}</div>`
      : `<p class="empty">まだありません。「エンドレス学習スタート」で最初の言葉を学びましょう。</p>`}
  </section>`;
}

function sessionHTML(){
  const cur=current(), it=itemById(cur.id);
  if(cur.kind==="quiz" && !S.cards[cur.id]){ cur.kind="intro"; cur.mode=undefined; }
  if(cur.kind==="quiz" && !cur.mode) cur.mode = pickMode(it, cur.relearn || cur.fresh);
  const inRound = sess.count % ROUND, pct = Math.round(inRound / ROUND * 100);
  const label = {endless:"エンドレス",shuffle:"全部シャッフル",weak:"苦手",theme:esc(sess.theme||"")}[sess.kind];
  let body="";
  if(cur.kind==="intro") body = introHTML(it);
  else if(cur.mode==="en2ja") body = mcHTML(it, "en2ja");
  else if(cur.mode==="ja2en") body = mcHTML(it, "ja2en");
  else if(cur.mode==="listen") body = mcHTML(it, "listen");
  else body = tilesHTML(it);
  return `<div class="sess-top"><button class="x" id="quit" aria-label="終了して結果を見る">×</button><div class="prog" title="ラウンドの進み具合"><i style="width:${pct}%"></i></div><div class="combo">${sess.combo>=2?"×"+sess.combo:""}</div></div>
  <div class="sess-meta"><span>${label} · ラウンド ${Math.floor(sess.count/ROUND)+1}${S.boostLeft>0?` · <b class="boost">⚡×2 残り${S.boostLeft}問</b>`:""}</span><span>⭕ ${sess.right}　❌ ${sess.wrong}${sess.answered?"":`　<button class="skip" id="skip">スキップ ›</button>`}</span></div>
  <div class="qcard" style="margin-top:10px">${body}${sess.answered?feedbackHTML(it):""}</div>
  <button class="endday" id="endDay">🌙 今日はここまでにする</button>`;
}
function introHTML(it){
  return `<span class="intro-badge">NEW · ${esc(it.theme)}</span>
  <div class="prompt"><span class="ko" lang="en">${esc(it.en)}</span><span class="ja">${esc(it.ja)}</span>${tag(it.t)}</div>
  <div style="display:flex;justify-content:center;gap:12px;align-items:center">${spkBtn(it.en,true)}${audioOK()?`<button class="play" data-say="${esc(it.en)}" data-slow="1" aria-label="ゆっくり聞く" title="ゆっくり">🐢</button>`:""}</div>
  ${dict?`<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><button class="mic" id="mic">${ICON_MIC}<span>声に出して言ってみる</span></button><div class="heard" id="heard">${esc(sess.heard||"")}</div></div>`:""}
  <div class="spacer"></div>
  <p class="hint">発音を聞いて、声に出して読んでみましょう。</p>
  <button class="btn big" id="gotIt">覚えた！ 次へ</button>`;
}
/* 同じテーマや同じ種類の問題を優先し、意味や綴りが重なる選択肢を除外する。 */
const glossKey = gloss => gloss.replace(/[（(][^）)]*[）)]/g, "").replace(/[\s〜~？?！!。、]/g, "");
function distinctChoices(a, b){
  const left = a.ja.split("・").map(glossKey);
  const right = b.ja.split("・").map(glossKey);
  return normalize(a.en) !== normalize(b.en) && left.every(x => right.every(y => (
    x !== y && (Math.min(x.length, y.length) < 3 || (!x.includes(y) && !y.includes(x)))
  )));
}
function distractors(it, count){
  const ranked = BANK.filter(other => other !== it && distinctChoices(it, other)).map(other => ({
    other,
    score: (other.t === it.t ? 5 : 0) + (other.theme === it.theme ? 3 : 0)
      + (other.en.endsWith("?") === it.en.endsWith("?") ? 1 : 0)
      + (S.cards[other.id] ? 1 : 0) + Math.random(),
  })).sort((a,b) => b.score - a.score);
  const choices = [];
  for(const {other} of ranked){
    if(choices.every(choice => distinctChoices(choice, other))) choices.push(other);
    if(choices.length === count) break;
  }
  return choices;
}
function mcHTML(it, mode){
  const cur=current();
  if(!cur.choices) cur.choices = shuffle([it, ...distractors(it,3)]).map(x=>x.id);
  const label = mode==="en2ja"?"意味を選ぼう":mode==="ja2en"?"英語を選ぼう":"聞こえた言葉の意味は？";
  const prompt = mode==="en2ja" ? `<span class="ko" lang="en">${esc(it.en)}</span>${spkBtn(it.en)}`
    : mode==="ja2en" ? `<span class="ja">${esc(it.ja)}</span>`
    : `<button class="listen-btn" data-say="${esc(it.en)}" aria-label="もう一度聞く">${ICON_SPK}</button><div class="speed"><button data-say="${esc(it.en)}" data-slow="1">🐢 ゆっくり</button></div>`;
  return `<div class="qhead"><span class="qkind">${cur.relearn?"もう一度 · ":""}${label}</span><span class="stars">${stars(cardLevel(S.cards[it.id]))}</span></div>
  <div class="prompt">${prompt}</div><div class="spacer"></div>
  <div class="choices">${cur.choices.map((id,k)=>{const x=itemById(id); const txt = mode==="ja2en" ? `<span class="ko" lang="en">${esc(x.en)}</span>` : esc(x.ja);
    let cls=""; if(sess.answered){ if(id===it.id) cls="right"; else if(id===sess.picked) cls="wrong"; }
    const gone = !sess.answered && cur.gone && cur.gone.includes(id);
    return `<button class="choice ${cls}${gone?" gone":""}" data-pick="${esc(id)}" ${sess.answered||gone?"disabled":""}><span class="k">${k+1}</span>${txt}</button>`}).join("")}</div>
  ${hintBtn(cur)}`;
}
function tilesFor(it){
  const text = normalize(it.en);
  return text.includes(" ") ? text.split(" ") : [...text];
}
function tilesHTML(it){
  const cur = current();
  const target = tilesFor(it);
  const unit = normalize(it.en).includes(" ") ? "単語" : "文字";
  if(!cur.tiles){
    const extras = unit === "単語"
      ? [...new Set(BANK.filter(entry => entry.theme === it.theme).flatMap(entry => normalize(entry.en).split(" ")))]
      : [..."abcdefghijklmnopqrstuvwxyz"];
    const decoys = shuffle(extras.filter(token => !target.includes(token))).slice(0, 2);
    cur.tiles = shuffle([...target, ...decoys]).map((token, i) => ({token, i}));
    cur.built = [];
  }
  const builtSet=new Set(cur.built);
  return `<div class="qhead"><span class="qkind">${unit}を並べて答えよう</span><span class="stars">${stars(cardLevel(S.cards[it.id]))}</span></div>
  <div class="prompt"><span class="ja">${esc(it.ja)}</span>${tag(it.t)}</div>
  <div class="slots" id="slots">${cur.built.map(i=>`<button class="tile" data-unt="${i}" lang="en" ${sess.answered?"disabled":""}>${esc(cur.tiles[i].token)}</button>`).join("")}</div>
  <div class="pool">${cur.tiles.map(t=>`<button class="tile ${builtSet.has(t.i)?"used":""}" data-tile="${t.i}" lang="en" ${sess.answered || builtSet.has(t.i)?"disabled":""}>${esc(t.token)}</button>`).join("")}</div>
  ${dict && !sess.answered ? `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><button class="mic" id="mic">${ICON_MIC}<span>声で答える</span></button><div class="heard" id="heard">${esc(sess.heard||"")}</div></div>`:""}
  <div class="spacer"></div>
  ${hintBtn(cur)}
  ${sess.answered?"":`<div class="btn-row"><button class="btn alt" id="giveUp">わからない</button><button class="btn" id="check" ${cur.built.length?"":"disabled"}>答え合わせ</button></div>`}`;
}
function hintBtn(cur){
  if(sess.answered) return "";
  const n=S.items.hint||0, used = cur.mode!=="tiles" && cur.gone;
  return `<div style="display:flex;justify-content:center"><button class="hintbtn" id="useHint" ${n&&!used?"":"disabled"}>💡 ヒントを使う <b>${n}</b></button></div>`;
}
function feedbackHTML(it){
  const ok=sess.lastOk, c=S.cards[it.id], lv=cardLevel(c);
  const next = c && c.d ? (c.d-TODAY()<=0?"今日":c.d-TODAY()===1?"明日":`${c.d-TODAY()}日後`) : "";
  return `<div class="fb ${ok?"good":"bad"}" role="status">
    <div class="fb-h">${ok?"正解！":"惜しい！"}</div>
    <div class="fb-ans">${spkBtn(it.en)}<div><div class="ko" lang="en">${esc(it.en)}</div><div class="ja">${esc(it.ja)}</div></div></div>
    <div class="note">${ok ? `<span class="stars">${stars(lv)}</span> ${LV_NAME[lv]} · 次の復習は${next}` : "少しあとでもう一度出題します。間違えた言葉ほど、思い出し直すことで記憶が強くなります。"}</div>
    <button class="btn" id="next">${sess.count % ROUND === 0 ? "次のラウンドへ" : "つぎへ"}</button></div>`;
}
function summaryHTML(){
  const acc = sess.right+sess.wrong ? Math.round(sess.right/(sess.right+sess.wrong)*100) : 0;
  return `<div class="panel sum">
    <div class="eyebrow">セッション完了</div>
    <h2>${acc>=90?"Excellent!":acc>=70?"Well done!":"Good practice!"}</h2>
    <div class="sum-grid"><div><b>${sess.count}</b><span>解いた問題</span></div><div><b>${acc}%</b><span>正答率</span></div><div><b>${sess.news}</b><span>新しい言葉</span></div></div>
    <p style="margin:0;font-weight:800;color:var(--gold)">+${sess.xp} XP</p>
    ${sess.goal?`<p style="margin:0;font-weight:800;color:var(--verm)">🔥 今日のゴール達成！ 連続 ${S.streak} 日目</p>`:""}
    ${sess.ups.length?`<div class="eyebrow">レベルが上がった言葉</div><div class="ups">${sess.ups.map(u=>{const it=itemById(u.id);return `<div><span class="ko" lang="en">${esc(it.en)}</span><span class="stars">${stars(u.to)}</span></div>`}).join("")}</div>`:""}
    <button class="btn big" id="endDay2">🌙 今日はここまでにする（今日の結果）</button>
    <div class="btn-row" style="justify-content:center"><button class="btn alt" id="again">もう少し続ける</button><button class="btn alt" id="home">ホームへ</button></div></div>`;
}

/* 今日の結果 */
function todayHTML(){
  const T=todayStats(), t=TODAY();
  const learned = learnedItems().filter(it=>S.cards[it.id].s===t).sort((a,b)=>(S.cards[a.id].n||0)-(S.cards[b.id].n||0));
  const acc = T.ans ? Math.round(T.right/T.ans*100) : 0;
  const mins = T.secs<=0 ? "0" : T.secs<60 ? "&lt;1" : String(Math.round(T.secs/60));
  const goal = S.lastGoalDay===t, due = dueItems().length;
  const tomorrow = learnedItems().filter(it=>S.cards[it.id].d===t+1).length + due;
  const ups = T.ups.map(itemById).filter(Boolean), wrong = T.wrong.map(itemById).filter(Boolean);
  const head = !T.ans && !learned.length ? "まだ今日の学習はありません" : acc>=90 ? "Excellent!" : acc>=70 ? "Well done!" : "Good practice!";
  const words = (list, max) => list.length ? `<div class="today-list">${list.slice(0,max).map(it=>`<div class="wcard"><div class="txt"><span class="ko" lang="en">${esc(it.en)}</span><span class="ja">${esc(it.ja)}</span></div>${spkBtn(it.en)}</div>`).join("")}</div>${list.length>max?`<p class="hint" style="margin:0">ほか ${list.length-max} 件</p>`:""}` : "";
  const quests = [
    ["新しい言葉を10件学ぶ", learned.length>=10],
    ["復習待ちを0にする", due===0],
    ["5連続正解する", S.quest.combo>=5]
  ];
  return `<section class="panel sum today-sum">
    <div class="eyebrow">${new Date().toLocaleDateString("ja-JP",{month:"long",day:"numeric",weekday:"short"})} · 今日の結果</div>
    <h2>${head}</h2>
    <div class="sum-grid four"><div><b>${T.ans}</b><span>解いた問題</span></div><div><b>${acc}%</b><span>正答率</span></div><div><b>${learned.length}</b><span>新しい言葉</span></div><div><b>${mins}<small>分</small></b><span>学習時間</span></div></div>
    <p style="margin:0;font-weight:800;color:var(--gold)">今日の獲得 +${T.xp} XP</p>
    <p style="margin:0;font-weight:800;color:${goal?"var(--verm)":"var(--ink-2)"}">${goal?`🔥 今日のゴール達成！ 連続 ${S.streak} 日目`:`問題に答えて、復習待ちを0にすると連続記録が伸びます（残り ${due} 件）`}</p>
    <ul class="quests" style="text-align:left">${quests.map(([q,d])=>`<li class="${d?"done":""}"><span class="qbox">${d?"✓":""}</span><span class="t">${q}</span></li>`).join("")}</ul>
    <p class="hint" style="margin:0">明日の復習予定：<b>${tomorrow}</b> 件。忘れかけたころにまた出題します。</p>
  </section>
  ${learned.length?`<section class="panel" style="display:flex;flex-direction:column;gap:12px"><div class="eyebrow">今日覚えた言葉（${learned.length}）</div>${words(learned,40)}</section>`:""}
  ${ups.length?`<section class="panel" style="display:flex;flex-direction:column;gap:12px"><div class="eyebrow">星が上がった言葉（${ups.length}）</div><div class="ups">${ups.slice(0,30).map(it=>`<div><span class="ko" lang="en">${esc(it.en)}</span><span class="stars">${stars(cardLevel(S.cards[it.id]))}</span></div>`).join("")}</div></section>`:""}
  ${wrong.length?`<section class="panel" style="display:flex;flex-direction:column;gap:12px"><div class="eyebrow">間違えた言葉（${wrong.length}）· 近いうちにまた出題します</div>${words(wrong,20)}</section>`:""}
  <section class="panel" style="display:flex;flex-direction:column;gap:8px">
    <button class="btn big" id="home">ホームへ</button>
    <button class="btn alt" id="again">やっぱりもう少し続ける</button>
  </section>`;
}

function invHTML(){
  return `<div class="inv">${Object.entries(ITEMS).map(([k,[ic,name]])=>`<span class="inv-i" title="${esc(ITEMS[k][2])}">${ic} ${name} <b>${S.items[k]||0}</b></span>`).join("")}
    ${S.boostLeft>0?`<span class="inv-i boost">⚡ 発動中 残り${S.boostLeft}問</span>`:(S.items.boost?`<button class="btn gold sm" id="useBoost">⚡ ブーストを使う</button>`:"")}</div>`;
}
function meHTML(){
  const L=levelInfo(S.xp), eq=equippedTitle().k;
  const got = Object.keys(S.badges).length;
  const nextLv = L.lv+1, nr = rewardsFor(nextLv);
  const nextItems = Object.entries(nr.items).map(([k,n])=>`${ITEMS[k][0]}${ITEMS[k][1]}×${n}`).join("・");
  return `<section class="panel" style="display:flex;flex-direction:column;gap:12px">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><h2 style="font-size:18px">称号</h2><span class="hint">タップで付け替え</span></div>
    <div class="next-reward"><span class="eyebrow">次のレベル Lv.${nextLv} の報酬</span><div>${nextItems}${nr.title?` ＋ 称号「${esc(nr.title[1])}」`:""}</div><div class="hint" style="text-align:left">あと ${L.need-L.rest} XP</div></div>
    <div class="titles">${TITLES.map((t,i)=>{ const open=L.lv>=t[0]; return `<button class="ttl ${open?"":"locked"} ${i===eq?"on":""}" ${open?`data-title="${i}"`:"disabled"} aria-pressed="${i===eq}">
      <span class="lv" style="background:${open?TIER_COLORS[i]:"var(--line)"}">${t[0]}</span><span class="txt"><span class="ko" lang="en">${open?esc(t[1]):"？？？"}</span><span class="ja">${open?esc(t[2])+" · "+esc(t[3]):"Lv."+t[0]+" で解放"}</span></span>${i===eq?'<span class="eq">装備中</span>':""}</button>`}).join("")}</div>
  </section>
  <section class="panel" style="display:flex;flex-direction:column;gap:12px">
    <h2 style="font-size:18px">アイテム</h2>
    <div class="items">${Object.entries(ITEMS).map(([k,[ic,name,desc]])=>`<div class="item"><span class="ic">${ic}</span><div class="txt"><b>${name}</b><span>${desc}</span></div><span class="cnt">×${S.items[k]||0}</span></div>`).join("")}</div>
    ${S.boostLeft>0?`<p class="hint" style="margin:0">⚡ ブースト発動中：残り${S.boostLeft}問</p>`:(S.items.boost?`<button class="btn gold" id="useBoost">⚡ XPブーストを使う（10問のあいだXP2倍）</button>`:"")}
    <p class="hint" style="margin:0;text-align:left">毎レベル：💡×2　3レベルごと：🛡️×1　5レベルごと：⚡×1　10レベルごと：💡×5</p>
  </section>
  <section class="panel" style="display:flex;flex-direction:column;gap:12px">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h2 style="font-size:18px">実績</h2><span class="hint">${got} / ${BADGES.length}</span></div>
    <div class="badges">${BADGES.map(([id,name,desc,xp])=>{ const on=!!S.badges[id]; return `<div class="badge ${on?"on":""}"><span class="medal">${on?"🏅":"🔒"}</span><b>${esc(name)}</b><span>${esc(desc)}</span><em>+${xp}XP</em></div>`}).join("")}</div>
  </section>`;
}
function useHint(){
  const cur=current(), it=itemById(cur.id); if(sess.answered || !(S.items.hint>0)) return;
  if(cur.mode==="tiles"){
    const target=tilesFor(it); let k=0; while(k<cur.built.length && cur.tiles[cur.built[k]].token===target[k]) k++;
    if(k>=target.length) return;
    cur.built=cur.built.slice(0,k); const used=new Set(cur.built);
    const t=cur.tiles.find(x=>x.token===target[k] && !used.has(x.i)); if(!t) return; cur.built.push(t.i);
  } else {
    if(cur.gone) return;
    cur.gone = shuffle(cur.choices.filter(id=>id!==it.id)).slice(0,2);
  }
  S.items.hint--; cur.hinted=true; persist(); render();
}
function useBoost(){ if(!(S.items.boost>0) || S.boostLeft>0) return; S.items.boost--; S.boostLeft=10; persist(); toast("⚡ XPブースト発動！ 10問のあいだXP2倍","gold"); render(); }

function bookHTML(){
  let items = learnedItems();
  if(bookFilter==="w") items=items.filter(i=>i.t==="w");
  if(bookFilter==="p") items=items.filter(i=>i.t==="p");
  if(bookFilter==="weak") items=items.filter(i=>(S.cards[i.id].l||0)>0);
  if(bookQuery){ const q=bookQuery.trim().toLowerCase(); items=items.filter(i=>i.en.toLowerCase().includes(q)||i.ja.toLowerCase().includes(q)); }
  items.sort((a,b)=>S.cards[a.id].d-S.cards[b.id].d);
  const total = learnedItems().length;
  const f=(k,l)=>`<button data-f="${k}" aria-pressed="${bookFilter===k}">${l}</button>`;
  return `<section class="panel" style="display:flex;flex-direction:column;gap:12px">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h2 style="font-size:18px">単語帳</h2><span class="hint">${total} 件たまっています</span></div>
    <div class="tools"><input id="q" type="search" placeholder="英語・日本語で検索" value="${esc(bookQuery)}" aria-label="検索"></div>
    <div class="seg">${f("all","すべて")}${f("w","単語")}${f("p","フレーズ")}${f("weak","間違えたことがある")}</div>
    <div class="rows">${items.length?items.map(it=>{const c=S.cards[it.id]; const r=retention(c); const lv=cardLevel(c);
      const dd=c.d-TODAY(); const nx = dd<=0?"今日":dd===1?"明日":`${dd}日後`;
      const rc = r==null?"":r>=.85?"hi":r>=.7?"mid":"lo";
      return `<div class="row">${spkBtn(it.en)||"<span></span>"}<div class="txt"><span class="ko" lang="en">${esc(it.en)}</span><span class="ja">${esc(it.ja)}</span></div>
      <div class="meta"><span class="stars">${stars(lv)}</span><br>記憶率 <span class="ret ${rc}">${r==null?"—":Math.round(r*100)+"%"}</span><br>次回 ${nx}</div></div>`}).join("")
      : `<p class="empty">${total?"条件に合う言葉はありません":"まだ単語がありません。ホームから学習をはじめましょう。"}</p>`}</div>
  </section>`;
}

function howHTML(){
  // 忘却曲線の図：復習ごとに曲線がゆるやかになる様子（間隔 1→3→8→20日, R=0.9^(t/S) と同形の模式図）
  const W=520,H=190,pl=36,pb=26,pt=12,pr=10, days=30;
  const x=d=>pl+(d/days)*(W-pl-pr), y=r=>pt+(1-r)*(H-pt-pb);
  const reviews=[0,1,4,12,30]; const S0=[0.8,2.2,6,16];
  let path=""; for(let k=0;k<4;k++){ const a=reviews[k], b=reviews[k+1]; for(let d=a; d<=b; d+=0.25){ const r=Math.exp(-(d-a)/S0[k]*Math.log(1/0.5)/1.6); path+=(d===a?(k===0?"M":"L"):"L")+x(d).toFixed(1)+" "+y(Math.max(r,0.02)).toFixed(1)+" "; } if(k<3) path+=`L${x(b).toFixed(1)} ${y(1).toFixed(1)} `; }
  let noRev=""; for(let d=0; d<=days; d+=0.25){ const r=Math.exp(-d/0.8*Math.log(2)/1.6); noRev+=(d===0?"M":"L")+x(d).toFixed(1)+" "+y(Math.max(r,0.02)).toFixed(1)+" "; }
  const grid=[0,.5,1].map(r=>`<line x1="${pl}" x2="${W-pr}" y1="${y(r)}" y2="${y(r)}" stroke="var(--line)" stroke-width="1"/><text x="${pl-6}" y="${y(r)+4}" text-anchor="end" font-size="10" fill="var(--ink-3)">${r*100}%</text>`).join("");
  const ticks=[0,4,12,30].map(d=>`<text x="${x(d)}" y="${H-8}" text-anchor="middle" font-size="10" fill="var(--ink-3)">${d}日</text>`).join("");
  const items = [
    ["復", "var(--verm)", "復習の間隔", "正解した言葉は次の復習までの間隔が伸びます。間違えた言葉はその日のうちに再出題し、翌日も復習に回します。"],
    ["混", "var(--jade)", "シャッフル復習", "新しい言葉と学んだ言葉を混ぜて出題します。思い出しにくくなった言葉や間違えた言葉は、復習に出やすくなります。"],
    ["声", "var(--cobalt)", "聞き取りと並べ替え", "復習が進むと、意味を選ぶ問題に加えて、音を聞いたり英語を組み立てたりする問題が出ます。"],
  ];
  return `<section class="panel" style="display:flex;flex-direction:column;gap:14px">
    <h2 style="font-size:18px">記憶が定着するしくみ</h2>
    <figure style="margin:0;overflow-x:auto"><svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="復習するたびに忘れるスピードがゆるやかになる模式図">${grid}${ticks}
      <path d="${noRev}" fill="none" stroke="var(--ink-3)" stroke-width="2" stroke-dasharray="4 4"/>
      <path d="${path}" fill="none" stroke="var(--jade)" stroke-width="2.5" stroke-linejoin="round"/>
      ${[1,4,12].map(d=>`<circle cx="${x(d)}" cy="${y(1)}" r="4" fill="var(--jade)"/>`).join("")}
      <text x="${x(6)}" y="${y(0.08)}" font-size="11" fill="var(--ink-3)">復習しない場合</text>
      <text x="${x(18)}" y="${y(0.62)}" font-size="11" fill="var(--jade)" font-weight="700">復習するたびにゆるやかに</text>
    </svg><figcaption class="hint" style="text-align:left">記憶の残り具合（模式図）。● が復習のタイミング。</figcaption></figure>
    <div class="sci">${items.map(([k,c,h,p])=>`<article><div class="ico" style="background:${c}">${k}</div><div><h3>${h}</h3><p>${p}</p></div></article>`).join("")}</div>
  </section>
  <section class="panel" style="display:flex;flex-direction:column;gap:6px">
    <h2 style="font-size:16px;margin-bottom:4px">設定</h2>
    <div class="set-row"><label for="sAuto">自動で発音を再生<small>新出語の表示時と答え合わせのあと</small></label><input class="switch" type="checkbox" id="sAuto" ${S.settings.auto?"checked":""}></div>
    <div class="set-row"><label for="sSlow">ゆっくり読み上げ<small>聞き取りに慣れるまでおすすめ</small></label><input class="switch" type="checkbox" id="sSlow" ${S.settings.slow?"checked":""}></div>
    <div class="set-row" style="flex-direction:column;align-items:stretch;gap:10px">
      <div class="diag">
        <div><span>英語の読み上げ</span><b>${audioOK()?"端末の音声を使用":"このブラウザでは利用できません"}</b></div>
        <div><span>音声入力</span><b>${dict?"対応ブラウザ・マイクの許可が必要":"このブラウザでは利用できません"}</b></div>
      </div>
      ${audioOK()?`<button class="btn alt" data-say="Hello! Nice to meet you.">英語の音声を試す</button>`:""}
    </div>
    <div class="set-row"><label>進捗をリセット<small>すべての学習記録を消して最初から</small></label>${confirmReset?"":`<button class="btn alt" id="reset" style="padding:8px 14px;font-size:13px">リセット</button>`}</div>
    ${confirmReset?`<div class="confirm">本当に消しますか？ 元に戻せません。<span class="spacer"></span><button class="btn alt" id="resetNo" style="padding:6px 12px;font-size:13px">やめる</button><button class="btn" id="resetYes" style="padding:6px 12px;font-size:13px;background:var(--bad)">消す</button></div>`:""}
  </section>`;
}

/* ================= イベント ================= */
function bind(){
  document.querySelectorAll("[data-say]").forEach(b=>b.onclick=()=>say(b.dataset.say, b.dataset.slow?true:undefined));
  const on=(id,fn)=>{const el=document.getElementById(id); if(el) el.onclick=fn};
  on("go",()=>startSession("endless")); on("goWeak",()=>startSession("weak"));
  on("themeStart",()=>startSession("theme",$("#study-theme").value));
  on("goShuffle",()=>startSession("shuffle"));
  on("skip",()=>{
    if(sess.answered) return;
    const {id, kind, fresh, relearn} = current();
    const deferred = [{id, kind, fresh, relearn}];
    if(kind === "intro"){
      const quiz = sess.q.findIndex((item, i) => i > sess.idx && item.id === id && item.fresh);
      if(quiz !== -1) deferred.push(...sess.q.splice(quiz, 1));
    }
    sess.q.splice(Math.min(sess.q.length, sess.idx + 6), 0, ...deferred);
    nextItem();
  });
  on("useHint",useHint); on("useBoost",useBoost);
  document.querySelectorAll("[data-title]").forEach(b=>b.onclick=()=>{ S.title=+b.dataset.title; persist(); toast(`称号「${TITLES[S.title][1]}」を付けました`); render(); });
  on("quit",()=>finishSession());
  on("home",()=>{ sess=null; view="home"; render(); });
  on("endDay",endDay); on("endDay2",endDay); on("goToday",endDay);
  on("again",()=>{ sess=null; startSession("endless"); });
  on("gotIt",()=>{ if(tooSoon()) return; stopMic(); const cur=current(); const it=itemById(cur.id);
    addStudyTime((performance.now()-(sess.shownAt||performance.now()))/1000);
    if(!S.cards[it.id]){ S.seq=(S.seq||0)+1; S.cards[it.id]={e:2.5,i:0,d:TODAY(),r:0,l:0,s:TODAY(),n:S.seq}; sess.news++; }
    sess.xp+=addXP(3); checkBadges(); persist(); nextItem(); });
  on("next",async()=>{
    const round = sess;
    if(!round?.answered || round.advancing) return;
    round.advancing = true;
    if(round.count % ROUND === 0 && window.AKTRoundAds){
      await window.AKTRoundAds.finish(round, AKTAccess.has("english"));
    }
    round.advancing = false;
    if(sess === round && !round.done && view === "session") nextItem();
  });
  document.querySelectorAll("[data-pick]").forEach(b=>b.onclick=()=>{ if(sess.answered || tooSoon()) return; sess.picked=b.dataset.pick; answer(b.dataset.pick===current().id); });
  document.querySelectorAll("[data-tile]").forEach(b=>b.onclick=()=>{ if(tooSoon()) return; const cur=current(); const i=+b.dataset.tile; if(!cur.built.includes(i)){ cur.built.push(i); render(); } });
  document.querySelectorAll("[data-unt]").forEach(b=>b.onclick=()=>{ const cur=current(); const i=+b.dataset.unt; cur.built=cur.built.filter(x=>x!==i); render(); });
  on("check",()=>{ const cur=current(), it=itemById(cur.id); const target=tilesFor(it); const built=cur.built.map(i=>cur.tiles[i].token); answer(built.length === target.length && built.every((token,i) => token === target[i])); });
  on("giveUp",()=>answer(false));
  on("mic",toggleMic);
  document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{ bookFilter=b.dataset.f; render(); });
  const q=document.getElementById("q"); if(q){ q.oninput=()=>{ bookQuery=q.value; const pos=q.selectionStart; render(); const nq=document.getElementById("q"); nq.focus(); try{nq.setSelectionRange(pos,pos)}catch(e){} }; }
  on("goHow",()=>{ view="how"; render(); window.scrollTo({top:0}); });
  const sa=document.getElementById("sAuto"); if(sa) sa.onchange=()=>{ S.settings.auto=sa.checked; persist(); };
  const ss=document.getElementById("sSlow"); if(ss) ss.onchange=()=>{ S.settings.slow=ss.checked; persist(); };
  on("reset",()=>{ confirmReset=true; render(); }); on("resetNo",()=>{ confirmReset=false; render(); });
  on("resetYes",()=>{ confirmReset=false; const st=S.settings; S=freshState(); S.settings=st; dailyUnlock(); persist(); toast("リセットしました"); view="home"; render(); });
}
document.getElementById("tabs").addEventListener("click",e=>{ const b=e.target.closest("button[data-v]"); if(!b) return; view=b.dataset.v; confirmReset=false; render(); window.scrollTo({top:0}); });
document.addEventListener("keydown",e=>{
  if(document.querySelector(".levelup")){ if(e.key==="Enter"||e.key==="Escape"){ e.preventDefault(); closeLevelUp(); } return; }
  if(view!=="session"||!sess||sess.done) return; if(e.target.tagName==="INPUT") return;
  if(/^[1-4]$/.test(e.key)){ const b=document.querySelectorAll("[data-pick]")[+e.key-1]; if(b && !sess.answered) b.click(); }
  if(e.key==="Enter" && !e.target.closest("button, a")){ const b=document.getElementById("next")||document.getElementById("gotIt")||document.getElementById("check"); if(b && !b.disabled){ e.preventDefault(); b.click(); } }
});

let micOn = false;
let micUnsubs = [];
function stopMic(){
  micUnsubs.forEach(unsubscribe => unsubscribe());
  micUnsubs = [];
  if(micOn) dict?.cancel();
  micOn = false;
}
function toggleMic(){
  if(!dict) return;
  if(micOn){ dict.stop(); return; }
  const cur = current();
  const it = itemById(cur.id);
  let heard = "";
  stopMic();
  const show = text => { const el = $("#heard"); if(el) el.textContent = text; };
  micUnsubs.push(dict.onPartial(({text}) => { if(text) show(text); }));
  micUnsubs.push(dict.onFinal(({text}) => {
    heard = text;
    sess.heard = heard;
    show(heard);
    if(normalizeSpeech(heard) === normalizeSpeech(it.en)){
      stopMic();
      if(cur.kind === "intro"){
        const button = $("#mic");
        button.classList.remove("on");
        button.querySelector("span").textContent = "もう一度言ってみる";
        toast("英語を聞き取れました");
      } else {
        answer(true, {spoken:true});
      }
    }
  }));
  micUnsubs.push(dict.onState(({state,reason}) => {
    micOn = state !== "idle";
    const button = $("#mic");
    if(button){
      button.classList.toggle("on", micOn);
      button.querySelector("span").textContent = micOn ? "聞いています… タップで終了"
        : cur.kind === "intro" ? "声に出して言ってみる" : "声で答える";
    }
    if(state === "idle" && heard) toast(`「${heard}」と聞こえました。もう一度試せます`);
    if(state === "idle" && reason === "upstream_error") toast("音声入力に接続できませんでした");
  }));
  if(audioOK()) speechSynthesis.cancel();
  dict.start().catch(error => {
    if(current() !== cur || !micUnsubs.length) return;
    stopMic();
    if(error.code === "not_granted") toast("マイクの使用を許可すると音声入力が使えます");
    else if(error.code === "unavailable") toast("この環境では音声入力を使えません");
  });
}

/* ブラウザの音声認識イベントをクイズ画面へ渡す。 */
function webSpeechDict(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if(!SR) return null;
  let rec=null, state="idle"; const hp=new Set(), hf=new Set(), hs=new Set();
  const emit=(set,x)=>set.forEach(f=>{ try{ f(x) }catch(e){} });
  const setS=(st,reason)=>{ state=st; emit(hs, reason?{state:st,reason}:{state:st}); };
  const sub=set=>f=>{ set.add(f); return ()=>set.delete(f); };
  return {
    start(){
      return new Promise((resolve,reject)=>{
        try{
          rec=new SR(); rec.lang = SPEECH_LOCALE;
          rec.interimResults=true; rec.continuous=false; rec.maxAlternatives=1;
          rec.onstart=()=>{ setS("listening"); resolve(); };
          rec.onresult=e=>{ let interim=""; for(let i=e.resultIndex;i<e.results.length;i++){ const r=e.results[i]; if(r.isFinal) emit(hf,{text:r[0].transcript}); else interim+=r[0].transcript; } emit(hp,{text:interim}); };
          rec.onerror=e=>{ const code = (e.error==="not-allowed"||e.error==="service-not-allowed") ? "not_granted" : (e.error==="no-speech"||e.error==="aborted") ? "stopped" : "upstream_error";
            if(state==="starting") reject({code}); setS("idle",code); };
          rec.onend=()=>{ if(state!=="idle") setS("idle","stopped"); };
          setS("starting"); rec.start();
        }catch(err){ setS("idle","unavailable"); reject({code:"unavailable"}); }
      });
    },
    stop(){ try { rec?.stop(); } catch {} },
    cancel(){
      const active = rec;
      rec = null;
      if(!active) return;
      active.onstart = active.onresult = active.onerror = active.onend = null;
      state = "idle";
      try { active.abort(); } catch {}
    },
    onPartial:sub(hp), onFinal:sub(hf), onState:sub(hs)
  };
}

/* ミックス復習や別タブで進めた記録を、学習中でなければ読み込み直す */
window.addEventListener("storage", event => {
  if(event.key !== LS_KEY || !event.newValue || view === "session") return;
  loadLocal(); grantLevels(levelInfo(S.xp).lv, true); render();
});

loadLocal();
grantLevels(levelInfo(S.xp).lv, true);
dailyUnlock();
render();

window.addEventListener("akt-access",()=>{if(view==="home")render();});
