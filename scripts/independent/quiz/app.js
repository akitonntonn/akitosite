'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=(name,n=20)=>`<svg width="${n}" height="${n}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><use href="#i${name}"/></svg>`;
const btn=(key,label,id='',cls='btn',symbol='')=>`<button class="${cls}" data-do="${key}" data-id="${esc(id)}">${symbol?icon(symbol):''}${label}</button>`;
const ib=(key,symbol,label,id='',cls='')=>`<button class="ib ${cls}" data-do="${key}" data-id="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}">${icon(symbol)}</button>`;
const modal=$('#modal'),main=$('main');
let db, state={decks:samples,days:{},list:false},current='home',draft,round,toastTimer,locked=false;
const day=()=>{let now=new Date();return Math.floor((+now-now.getTimezoneOffset()*60000)/86400000);};
const paid=()=>!!window.AKTAccess?.has('quiz');
const maxQuestions=()=>paid()?1000:LIMIT;
const checking=()=>!!window.AKTAccess?.uncertain?.('quiz');
const tier=()=>checking()?'契約確認待ち':paid()?'プレミアム':'無料プラン';
const quotaLink=()=>checking()?'':'<a href="/premium/?app=quiz">'+(paid()?'契約管理':'1,000問に増やす')+'</a>';
window.addEventListener("akt-access",()=>{
 if(current==='home'&&$('#decks'))refreshNotes();
 if(current==='edit')updateLimit();
});
const used=()=>state.decks.reduce((n,d)=>n+(d.sample?0:d.qs.length),0);
const deck=id=>state.decks.find(d=>d.id===id);
const all=()=>state.decks.flatMap(d=>d.qs.map(item=>({d,item})));
const due=()=>all().filter(x=>x.item.due<=day());
const weak=()=>all().filter(x=>x.item.wrong);
const starred=()=>all().filter(x=>x.item.star);
const streak=()=>{let t=day(),n=0;if(!state.days[t])t--;while(state.days[t--])n++;return n;};
function toast(msg){
 const el=$('#toast');el.textContent=msg;el.classList.add('visible');clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>el.classList.remove('visible'),4000);
}
function popup(title,body){
 modal.innerHTML=`<div class="row"><h2>${title}</h2>${ib('close','X','閉じる')}</div>${body}`;
 if(!modal.open)modal.showModal();
}
const logo=`<svg width="40" height="40" viewBox="0 0 40 40" fill="none"><rect width="40" height="40" rx="12" fill="#008c79"/><path d="M7 11q6-1 12 3v17q-6-4-12-3Zm26 0q-6-1-12 3v17q6-4 12-3Z" fill="#fff"/><path d="M20 4q1 5 5 6-4 1-5 5-1-4-5-5 4-1 5-6" fill="#ffe47c" stroke="#008c79" stroke-width="1.5"/></svg>`;
function header(){
 const n=due().length;
 $('header').innerHTML=`<div class="navwrap">
 ${btn('home',logo+'AKTクイズ','','brand')}
 <nav>${[['home','ホーム','House'],['review','復習'+(n?` <i>${n}</i>`:''),'RotateCcw'],['stats','学習記録','ChartNoAxesColumn']].map(([k,l,s])=>btn(k,l,'',current===k?'active':'',s)).join('')}</nav>
 <div class="tools"><a href="/" class="siteback">← AKT語学</a><span class="streak">${icon('Flame',21)}${streak()}日連続</span>${ib('settings','Settings','設定と使い方')}</div></div>`;
}
function page(name,body){
 current=name;header();main.innerHTML=body;window.scrollTo(0,0);
}
function home(){
 draft=round=null;
 page('home',`<section class="hero">
 <div><h1>ノートの写真を、<em>クイズに</em>。</h1>
 <p>板書や講義ノートから、<wbr>自分だけの問題集を作ろう。</p>
 <div class="actions">${btn('photo','写真から作る','','btn primary','Camera')}${btn('text','テキストから作る','','btn','PenLine')}</div></div>
 ${'<img src="/quiz/owl.svg" alt="" class="owl">'}</section>
 ${draftList()}
 <div class="catalog row"><h2>${icon('BookOpen',26)}マイ問題集</h2>
 <div class="tools"><label class="search">${icon('Search',19)}<input aria-label="問題集を検索" placeholder="問題集を検索" type="search"></label>
 <div class="switch">${ib('grid','LayoutGrid','グリッド表示','',state.list?'':'on')}${ib('list','List','リスト表示','',state.list?'on':'')}</div></div></div>
 <div id="decks"></div>
 <p><a class="mix-link" href="/mix/">ミックス復習でほかの分野と混ぜる →</a></p>
 <div class="quota">${icon('Layers',18)} ${tier()} <span>保存済み <b>${used()}${checking()?'':' / '+maxQuestions()}</b> 問</span><div class="track" ${checking()?'hidden':''}><i style="width:${Math.min(100,used()*100/maxQuestions())}%"></i></div>${ib('limits','CircleHelp','保存上限について')}${quotaLink()}</div>`);
 $('.search input').oninput=showDecks;showDecks();
}
function showDecks(){
 const q=normalize($('.search input').value);
 $('#decks').className=state.list?'list':'grid';
 $('#decks').innerHTML=state.decks.filter(d=>normalize(d.name+d.sub).includes(q)).map(d=>{
  const n=d.qs.filter(x=>x.due<=day()).length, studied=d.qs.filter(x=>x.done).length;
  return `<article class="card ${d.color}"><div class="cardtop"><span class="tile">${icon(d.icon,29)}</span>
  ${d.sample?'<small>サンプル</small>':''}${ib('menu','Ellipsis',d.name+' のメニュー',d.id)}</div>
  <div class="detail"><h3>${esc(d.name)}</h3><p>${esc(d.sub||'自作の問題集')}</p></div>
  <div class="cardfoot">${icon('Layers',17)}${d.qs.length}問 <span class="${n?'teal':''}">${n?'復習 '+n+'問':studied?'学習済み '+studied+'問':'未学習'}</span>
  <button data-do="play" data-id="${d.id}" aria-label="${esc(d.name)}を解く">${icon('ArrowRight',19)}</button></div></article>`;
 }).join('')||`<p class="empty">${q?'一致する問題集がありません。':'写真かテキストから最初の問題集を作ってみましょう。'}</p>`;
}
const back=()=>btn('home','ホーム','','back','ArrowLeft');
function review(){
 page('review',`<section class="narrow">${back()}<h1>復習</h1><p>正解すると、翌日、3日後、7日後、21日後の順に復習できます。</p>
 ${[['due','復習待ち',due(),'Clock3'],['weak','苦手な問題',weak(),'RotateCcw'],['star','お気に入り',starred(),'Bookmark'],['all','全問シャッフル',all(),'Shuffle']].map(([k,t,a,i])=>`<button class="group" data-do="practice" data-id="${k}" ${a.length?'':'disabled'}>${icon(i,24)}${t}<b>${a.length}問</b>${icon('ChevronRight')}</button>`).join('')}</section>`);
}
function stats(){
 const days=Object.entries(state.days).reverse();
 const sum=days.reduce((n,[,s])=>n+s.total,0),ok=days.reduce((n,[,s])=>n+s.ok,0);
 page('stats',`<section class="narrow">${back()}<h1>学習記録</h1><div class="panel"><div class="stats"><div>解いた問題<b>${sum}問</b></div><div>正答率<b>${sum?Math.round(ok*100/sum)+'%':'—'}</b></div><div>連続学習<b>${streak()}日</b></div></div>
 <h3>日別の記録</h3>${days.map(([date,s])=>`<div class="row log">${new Date(date*86400000).toLocaleDateString('ja-JP',{timeZone:'UTC'})}<b>${s.total}問中 ${s.ok}問正解</b></div>`).join('')||'<p>クイズを解くと、ここに学習記録が残ります。</p>'}</div></section>`);
}
function create(kind){
 if(used()>=maxQuestions())return limits();
 draft={name:'',sub:'',icon:'GraduationCap',color:['blue','purple','orange'][used()%3],id:crypto.randomUUID(),draftId:crypto.randomUUID(),base:null,qs:[],text:'',mode:kind};
 editor();
}
function remaining(){return Math.max(0,maxQuestions()-used())+(deck(draft.id)?.qs.length||0);}
const field=(name,label,val,ph='')=>`<label>${label}<input id="${name}" value="${esc(val)}" placeholder="${ph}" maxlength="70"></label>`;
function editor(){
 const d=draft, mode=d.mode;
 page('edit',`<section class="narrow">${back()}<div class="row"><h1>${mode==='photo'?'写真から作る':mode==='text'?'テキストから作る':'問題を確認'}</h1><span id="capacity" class="hint"></span></div>
 <p class="hint">編集中の内容は写真も含めて、このブラウザに下書き保存します。</p><div class="panel"><div class="fields">${field('name','問題集名',d.name,'例　社会心理学')}${field('sub','講義・テーマ（任意）',d.sub,'例　第3回　集団心理')}</div>
 ${mode==='photo'&&!d.photo?`<button class="drop" data-do="upload">${icon('ImagePlus',42)}<b>写真を選ぶ</b>ここにドラッグ、または画像を貼り付け</button><p class="hint">日本語・韓国語・英語の印刷文字に対応。写真は端末内で処理します。手書きや図には「答えを隠す」をお試しください。</p>`:''}
 ${d.photo&&mode!=='check'?`<div class="tabs">${btn('scan','文字を読み取る','',mode==='photo'?'on':'','ScanText')}${btn('mask','答えを隠す','',mode==='mask'?'on':'','Crop')}</div>
 <div id="photoArea"><img alt="取り込んだノート" draggable="false" src="${d.photo}"></div>
 <div class="row"><span id="status" role="status"></span>${btn('upload','写真を変更','','link')}</div>`:''}
 ${mode==='text'||(mode==='photo'&&d.photo)?`<label>${d.photo?'読み取り結果を修正':'講義ノート'}<textarea id="notes" rows="7" placeholder="エピソード記憶：体験や出来事の記憶&#10;意味記憶：言葉の意味や一般的な知識&#10;情報を取り出すことを【検索】という。">${esc(d.text)}</textarea></label>
 <p class="hint">1行に1つ「用語：説明」と書くか、穴埋めにしたい語を【 】で囲みます。1文に複数の語を囲むと、語ごとに1問作ります。</p>
 <div class="actions">${btn('generate','問題を作る','','btn primary','Sparkles')}${btn('manual','1問ずつ入力','','btn','PenLine')}</div>`:''}
 ${mode==='mask'?`<p>答えの部分をドラッグで囲んでください。1か所につき1問、写真をめくって自分で採点します。</p><div class="actions">${btn('masked','問題を確認','','btn primary')}${btn('undo','1つ戻す','','btn','Undo2')}</div>`:''}
 ${mode==='check'?`<div id="questions"></div><div class="actions">${btn('add','問題を追加','','btn','Plus')}${d.from?btn('source','入力に戻る'):''}</div><div class="savebar row"><b id="count"></b>${btn('save','保存する','','btn primary','Check')}</div>`:''}</div></section>`);
 for(const k of ['name','sub','notes']){
   const el=$('#'+k);if(el)el.oninput=()=>{d[k==='notes'?'text':k]=el.value;remember()};
 }
 updateLimit();
 if(mode==='check')questions();
 if(mode==='mask')maskEditor();
 if(d.photo&&mode==='photo')$('#status').textContent=d.status||'';
 if($('.drop')){
  $('.drop').ondragover=e=>e.preventDefault();
  $('.drop').ondrop=e=>{e.preventDefault();loadPhoto(e.dataTransfer.files[0]);};
 }
}
async function loadPhoto(file){
 if(!file||!draft)return;
 const d=draft;
 const url=URL.createObjectURL(file),img=new Image();
 try{
  img.src=url;await img.decode();
  const scale=Math.min(2200/Math.max(img.width,img.height),2);
  const c=document.createElement('canvas');c.width=img.width*scale;c.height=img.height*scale;
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
  if(draft!==d)return;
  d.photo=c.toDataURL('image/jpeg',.91);d.boxes=[];d.mode='photo';d.text='';d.status='文字を読み取り中…';remember();
  editor();
  recognize(d);
 }catch{toast('写真を開けませんでした。JPEGやPNGでお試しください。');}
 finally{URL.revokeObjectURL(url);}
}
async function recognize(d){
  const photo=d.photo;
  const status=s=>{if(draft!==d||photo!==d.photo)return;d.status=s;if(d.mode==='photo'&&$('#status'))$('#status').textContent=s;};
  try{
    const {text,retry}=await readPhoto(photo,status);
    if(draft!==d||photo!==d.photo)return;
    if(!d.text){d.text=text;remember();if($('#notes'))$('#notes').value=text;}
    status(!text?'文字を検出できません。「答えを隠す」も使えます。':retry?
      '誤読の可能性があります。元の写真と見比べて修正するか、文字を大きく撮り直してください。':'誤読があれば修正してください。');
  }catch{status('読み取れませんでした。手入力か「答えを隠す」をお試しください。');}
  if(draft===d)remember();
}
$('#upload').onchange=e=>{loadPhoto(e.target.files[0]);e.target.value='';};
document.addEventListener('paste',e=>{if(draft?.mode==='photo'&&e.clipboardData.files[0])loadPhoto(e.clipboardData.files[0]);});
function cover(box,label='？'){
 const [x,y,w,h]=box;
 return `<span class="cover" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%">${label}</span>`;
}
function maskEditor(){
 const area=$('#photoArea'),boxes=draft.boxes;
 area.className='mask';let first,rect;
 function draw(){
  area.querySelectorAll('.cover').forEach(el=>el.remove());
  area.insertAdjacentHTML('beforeend',boxes.map((b,i)=>cover(b,i+1)).join('')+(rect?cover(rect):''));
  $('#status').textContent=boxes.length+' か所を選択';
 }
 function at(e){
  const r=area.getBoundingClientRect(),clamp=x=>Math.max(0,Math.min(100,x*100));
  return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)];
 }
 area.onpointerdown=e=>{if(!e.isPrimary)return;first=at(e);area.setPointerCapture(e.pointerId);};
 area.onpointermove=e=>{
  if(!first||!e.isPrimary)return;
  const [x,y]=at(e),[a,b]=first;
  rect=[Math.min(x,a),Math.min(y,b),Math.abs(x-a),Math.abs(y-b)];draw();
 };
 area.onpointerup=e=>{
  if(!e.isPrimary)return;
  if(rect&&rect[2]>1&&rect[3]>1){
   if(boxes.length<remaining())boxes.push(rect);else toast('保存上限は合計'+maxQuestions()+'問です。');
  }
  first=rect=null;draw();remember();
 };
 area.onpointercancel=()=>{first=rect=null;draw();};draw();
}
function updateLimit(){
 if($('#capacity'))$('#capacity').textContent=checking()?'契約確認待ち':'あと'+Math.max(0,maxQuestions()-used())+'問';
 if($('#count')){
  $('#count').textContent=draft.qs.length+'問'+(checking()?'':' / 保存可能 '+remaining()+'問');
  $('#count').className=!checking()&&draft.qs.length>remaining()?'red':'';
 }
}
function questions(){
 const d=draft;
 $('#questions').innerHTML=d.qs.map((x,i)=>`<div class="question"><div class="row"><b>問題 ${i+1}</b>${ib('remove','Trash2','問題を削除',i)}</div>
 ${x.box?`<div class="picture"><img src="${d.photo}" alt="ノート">${cover(x.box)}</div>`:''}
 <textarea aria-label="問題文 ${i+1}" placeholder="問題文" data-field="q" data-n="${i}" rows="2">${esc(x.q)}</textarea>
 ${x.box?'':`<input aria-label="正解 ${i+1}" placeholder="正解" data-field="a" data-n="${i}" value="${esc(x.a)}">`}
 <input aria-label="解説 ${i+1}" placeholder="解説・補足（任意）" data-field="note" data-n="${i}" value="${esc(x.note)}"></div>`).join('');
 updateLimit();
 $$('#questions [data-field]').forEach(el=>el.oninput=()=>{
  const x=d.qs[el.dataset.n],field=el.dataset.field;
  if(field==='note'){x.autoNote=false;delete x.noteParts;}
  if(field==='a'&&x.a!==el.value){
   // Migrate older auto-generated notes only when the original still matches.
   if(x.autoNote===undefined&&x.note){
    const original=makeQuestions(x.note).find(v=>v.q===x.q&&v.a===x.a);
    x.autoNote=!!original;
    if(original?.noteParts)x.noteParts=original.noteParts;
   }
   if(x.autoNote){
    x.noteParts??=x.note.split(x.a);
    x.note=x.noteParts.join(el.value);
    el.closest('.question').querySelector('[data-field=note]').value=x.note;
   }else if(x.note){
    let hint=el.closest('.question').querySelector('.check-note');
    if(!hint){hint=document.createElement('p');hint.className='hint check-note';el.closest('.question').append(hint);}
    hint.textContent='正解を変更しました。入力済みの解説も確認してください。';
   }
  }
  x[field]=el.value;remember();
  if(field!=='note'){delete x.done;delete x.due;delete x.wrong;delete x.lv;}
 });
}
function check(qs){
 if(!qs.length)return toast('問題を作れませんでした。「用語：説明」の形にするか、答えを【 】で囲んでください。');
 draft.from=draft.mode;draft.mode='check';draft.qs=qs;editor();remember();
 if(!checking()&&qs.length>remaining())toast('上限を超えています。保存する問題を'+remaining()+'問以内に絞ってください。');
}
async function storeDeck(){
 const d=draft;
 if(!d.qs.length)return toast('問題を1問以上追加してください。');
 if(checking()&&d.qs.length>remaining())return limits();
 if(d.qs.length>remaining())return toast('保存できるのは合計'+maxQuestions()+'問です。'+(d.qs.length-remaining())+'問減らしてください。');
 if(!d.name.trim()){$('#name').focus();return toast('問題集名を入力してください。');}
 const empty=d.qs.findIndex(x=>!x.q.trim()||(!x.a?.trim()&&!x.box));
 if(empty>=0){$$('.question')[empty].scrollIntoView({block:'center'});return toast((empty+1)+'問目の問題文と正解を確認してください。');}
 const {name,sub,icon,color,id,qs,photo}=d;
 clearTimeout(draftTimer);
 savingDraft=d;
 let conflict=false;
 const saved=await updateState((data,store)=>{
  if(editVersion(findDeck(data,id))!==d.base){
   conflict=true;return '別のタブでこの問題集が変更されました。';
  }
  const others=data.decks.filter(v=>v.id!==id);
  const count=others.reduce((n,v)=>n+(v.sample?0:v.qs.length),0);
  const previous=findDeck(data,id)?.qs.length||0;
  if(count+qs.length>maxQuestions()&&qs.length>previous)
   return '保存枠が変わりました。下書きを残してホームから確認してください。';
  data.decks=[{name:name.trim(),sub:sub.trim(),id,revision:crypto.randomUUID(),icon,color,qs,photo:qs.some(x=>x.box)?photo:null},...others];
  store.delete('draft:'+d.draftId);
 });
 savingDraft=null;
 if(saved){clearTimeout(draftTimer);drafts.delete(d.draftId);home();toast(qs.length+'問を保存しました。');return}
 remember();
 if(conflict&&confirm('別のタブで内容が変わったため上書きできません。別の問題集として保存しますか？')){
  d.id=crypto.randomUUID();d.base=null;d.name+='（コピー）';editor();return storeDeck();
 }
}
function limits(){
 if(checking())return popup(tier(),'<p>契約の確認が終わるまで追加の保存枠は使えません。下書きはこのブラウザに残ります。</p>');
 popup(tier(),`<p>このブラウザに自作の問題を合計${maxQuestions()}問まで保存できます。サンプルは含みません。</p><p>現在 ${used()}問を保存中です。保存済みの問題は契約が終了しても解けます。</p>${quotaLink()}`);}
function play(items,title){
 if(!items.length)return;
 round={items:shuffle(items),index:0,title,missed:[],answered:false};
 renderQuiz();
}
function renderQuiz(){
 const r=round,{item:x,d}=r.items[r.index],n=r.items.length;
 const seen=new Set([normalize(x.a||'')]);
 const pool=d.qs.map(v=>v.a).filter(a=>a&&!seen.has(normalize(a))&&seen.add(normalize(a)));
 if(!r.answered)r.options=x.box||!pool.length?[]:shuffle([x.a,...shuffle(pool).slice(0,3)]);
 const input=`<input aria-label="答え" id="response" placeholder="答えを入力" autocomplete="off"><div class="actions">${btn('submit','答え合わせ','','btn primary')}</div>`;
 const photo=x.box?`<div class="picture"><img src="${d.photo}" alt="出題元のノート">${r.answered||r.open?'':cover(x.box)}</div>`:'';
 const choices=r.options.map((a,i)=>{
  const yes=r.answered&&a===x.a,no=r.answered&&a===r.pick&&!r.ok;
  return `<button class="choice ${yes?'yes':no?'no':''}" data-do="pick" data-id="${i}" ${r.answered?'disabled':''}><span>${yes?'✓':no?'×':'ABCD'[i]}</span>${esc(a)}</button>`;
 }).join('');
 const maskGrade=r.open?`<div class="actions">${btn('selfNo','間違えた')}${btn('selfYes','正解した','','btn primary')}</div>`:btn('reveal','答えを見る','','btn primary','Eye');
 page('quiz',`<section class="narrow"><div class="row"><b>${esc(r.title)}</b>${ib('home','X','学習を終える')}</div>
 <div class="track qtrack"><i style="width:${(r.index+Number(r.answered))*100/n}%"></i></div>
 <div class="panel"><div class="row"><b class="teal">第 ${r.index+1} 問 / ${n} 問</b>${ib('bookmark','Bookmark','お気に入り','',x.star?'starred':'')}</div>
 <h2 class="prompt">${esc(x.q)}</h2>${photo}${choices||(!r.answered?(x.box?maskGrade:input):'')}
 ${r.answered?`<div class="feedback ${r.ok?'yes':'no'}" role="status"><b>${icon(r.ok?'CircleCheck':'CircleX')}${r.ok?'正解！':x.box?'もう一度復習しましょう':'正解は「'+esc(x.a)+'」'}</b>${x.note?`<p>${esc(x.note)}</p>`:''}</div>
 ${btn('next',r.index+1===n?'結果を見る':(r.index+1)%10===0?'次のラウンドへ':'次の問題へ','','btn primary wide','ArrowRight')}`:
 !r.open?btn('skip','わからない','','skip'):''}</div></section>`);
 if($('#response'))$('#response').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('[data-do=submit]').click();};
 if(r.answered)$('.feedback').scrollIntoView({block:'nearest'});
}
async function grade(ok,pick){
 const r=round;if(!r||r.answered)return;
 const row=r.items[r.index], x=row.item;
 r.answered=true;r.ok=ok;r.pick=pick;
 if(!ok)r.missed.push(row);
 const writing=updateItem(row,(x,data)=>{
  x.done=true;x.wrong=!ok;
  if(!ok){x.lv=0;x.due=day();}
  else if(!x.due||x.due<=day()){
   x.due=day()+[1,3,7,21][x.lv||0];x.lv=Math.min((x.lv||0)+1,3);
  }
  const s=data.days[day()]??={total:0,ok:0};s.total++;s.ok+=Number(ok);
 });
 if(!ok)await AKTRoundAds.miss(r,Math.min(10,r.items.length-10*Math.floor(r.index/10))>=5);
 await writing;renderQuiz();
}
async function next(){
 const r=round;if(!r?.answered)return;
 r.index++;
 if(r.index%10===0||r.index===r.items.length)await AKTRoundAds.finish(r);
 if(r.index<r.items.length){r.answered=r.open=false;renderQuiz();return;}
 const n=r.items.length,bad=r.missed.length;
 page('result',`<section class="narrow result"><div class="panel"><span class="tile">${icon('GraduationCap',36)}</span><h1>学習結果</h1><p>${esc(r.title)}</p><div class="score">${n-bad}<small> / ${n} 問正解</small></div>
 ${bad?`<p>間違えた${bad}問をもう一度解いてみましょう。</p>${btn('retry','間違えた問題だけ復習','','btn primary wide','RotateCcw')}`:'<p>全問正解です！ 次回は「復習」から練習できます。</p>'}
 <div class="actions">${btn('again','もう一度解く')}${btn('home','ホームへ')}</div></div></section>`);
}
function settings(){
 popup('設定と使い方',`<h3>写真からクイズを作る</h3><p>写真を選ぶと文字を読み取ります。誤読を直し、覚えたい用語を【 】で囲んでください。手書きや図は「答えを隠す」で直接出題できます。</p>
 <h3>復習と記録</h3><p>間違えた問題は「復習」に残ります。学習記録と問題集はこのブラウザに保存され、ブラウザのデータを消すと失われます。写真の文字認識は端末内で行います。作成中の写真や入力内容は、このブラウザの下書きに残ります。ホームから再開・削除できます。<br><a href="/korean/privacy">プライバシー</a> ・ <a href="/quiz/licenses.txt">使用ライブラリ</a></p>
 <h3>${tier()}　${used()}${checking()?'':' / '+maxQuestions()}問</h3><p>サンプルは上限に含みません。無料版では誤答時にスキップ可能な自社広告が表示されます。<br>${quotaLink()}</p>${btn('restore','削除したサンプルを戻す','','btn','RotateCcw')}`);
}
document.addEventListener('click',async e=>{
 const link=e.target.closest('.siteback');
 if(link&&draft?.dirty){
  e.preventDefault();
  if(!locked&&confirm('下書きをこのブラウザに残してAKT語学に戻りますか？')&&await flushDraft())location.assign(link.href);
  return;
 }
 const b=e.target.closest('[data-do]');if(!b||b.disabled||locked)return;
 const {do:k,id}=b.dataset,d=deck(id);
 locked=true;
 try{
 if(['home','stats','review'].includes(k)){
  if(draft?.dirty){
   if(!confirm('編集を中断し、下書きを残して移動しますか？')||!await flushDraft())return;
  }
  if(current==='quiz'&&!confirm('ここまでの記録を残して学習を終えますか？'))return;
  round=draft=null;({home,stats,review})[k]();refreshNotes();return;
 }
 if(k==='continueDraft'){
   draft=structuredClone(drafts.get(id));
   if(draft.photo&&draft.status?.startsWith('文字を読み取り中'))recognize(draft);
   return editor();
 }
 if(k==='discardDraft'){if(confirm('この下書きを削除しますか？')&&await discard(id))home();return}
 if(k==='close')return modal.close();
 if(k==='settings')return settings();
 if(k==='limits')return limits();
 if(k==='restore'){
  if(!await updateState(data=>{data.decks.push(...samples.filter(x=>!findDeck(data,x.id)));}))return;modal.close();if(current==='home')home();else if(current==='review')review();return toast('サンプルを確認しました。');
 }
 if(k==='grid'||k==='list'){
  state.list=k==='list';$$('.switch button').forEach(el=>el.classList.toggle('on',el===b));showDecks();await saveField('list',state.list);refreshNotes();return;
 }
 if(['menu','edit','delete','confirmRemove','play'].includes(k)&&!d){modal.close();refreshNotes();return toast('別のタブで変更されました。問題集を選び直してください。');}
 if(k==='menu')return popup(esc(d.name),`<p>${esc(d.sub)}　${d.qs.length}問</p>${btn('play','クイズを始める',id,'btn primary wide','Play')}${d.sample?'':btn('edit','問題を編集・追加',id,'btn wide','PenLine')}${btn('delete','問題集を削除',id,'btn wide red','Trash2')}`);
 if(k==='delete')return popup('問題集を削除しますか？',`<p>「${esc(d.name)}」の${d.qs.length}問を削除します。</p><div class="actions">${btn('close','キャンセル')}${btn('confirmRemove','削除する',id,'btn red')}</div>`);
 if(k==='confirmRemove'){
  modal.close();
  if(await updateState(data=>{
    if(editVersion(findDeck(data,id))!==editVersion(d))return '別のタブで変更されました。再読み込みしてから削除してください。';
    data.decks=data.decks.filter(v=>v.id!==id);
  }))home();return;
 }
 if(k==='edit'){modal.close();draft={...structuredClone(d),mode:'check',draftId:crypto.randomUUID(),base:editVersion(d)};return editor();}
 if(k==='photo'||k==='text')return create(k);
 if(k==='upload')return $('#upload').click();
 if(k==='scan'||k==='mask'){draft.mode=k==='scan'?'photo':'mask';remember();return editor();}
 if(k==='undo'){remember();draft.boxes.pop();$('#photoArea .cover:last-child')?.remove();$('#status').textContent=draft.boxes.length+' か所を選択';return;}
 if(k==='masked')return draft.boxes.length?check(draft.boxes.map(box=>({q:'隠れた部分は何でしょう？',box}))):toast('写真の答えを囲んでください。');
 if(k==='manual')return check([{q:'',a:''}]);
 if(k==='generate')return check(makeQuestions(draft.text));
 if(k==='source'){if(confirm('問題の編集内容を破棄して入力に戻りますか？')){draft.mode=draft.from;editor();remember();}return;}
 if(k==='remove'){if(!confirm('この問題を削除しますか？'))return;draft.qs.splice(+id,1);remember();return questions();}
 if(k==='add'){
  if(draft.qs.length>=remaining())return limits();
  draft.qs.push({q:'',a:''});remember();questions();$$('.question textarea').at(-1).focus();return;
 }
 if(k==='save')return await storeDeck();
 if(k==='play'){modal.close();return play(d.qs.map(item=>({item,d})),d.name);}
 if(k==='practice')return play({due,weak,star:starred,all}[id](),b.childNodes[1].textContent);
 if(k==='again')return play(round.items,round.title);
 if(k==='retry')return play(round.missed,'間違えた問題');
 if(k==='next')return await next();
 const x=round.items[round.index].item;
 if(k==='bookmark'){if(await updateItem(round.items[round.index],item=>{item.star=!item.star}))b.classList.toggle('starred',x.star);return;}
 if(k==='reveal'){round.open=true;return renderQuiz();}
 if(k==='pick')return await grade(round.options[id]===x.a,round.options[id]);
 if(k==='submit'){const val=$('#response').value;if(!val.trim())return toast('答えを入力してください。');return await grade(normalize(val)===normalize(x.a),val);}
 if(['skip','selfNo','selfYes'].includes(k))return await grade(k==='selfYes');
 }finally{locked=false;}
});
try{ start(); }catch{ home();toast("記録を保存するにはブラウザのストレージを有効にしてください。"); }
