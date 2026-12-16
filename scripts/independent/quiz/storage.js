// Keep the v1 "state" record shared with Mix. Each writer reads the latest
// snapshot and changes only its own fields in one IndexedDB transaction.
const drafts=new Map();
const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('akt-notes-changes'):null;
const initial=()=>({days:{},decks:structuredClone(samples)});
const findDeck=(data,id)=>data.decks.find(d=>d.id===id);
const revision=d=>d?d.revision||'original':null;
const editVersion=d=>d?revision(d)+':'+(d.activity||''):null;
const storageError='端末に保存できません。空き容量とブラウザの設定を確認してください。';
function start(){
 const req=indexedDB.open('akt-lecture-quiz',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('data');
 req.onerror=()=>{home();toast('保存領域を開けません。ブラウザの設定を確認してください。');};
 req.onsuccess=()=>{
  db=req.result;
  db.onversionchange=()=>db.close();
  refreshNotes(true);
 };
}
function refreshNotes(first=false){
 if(!db||(!first&&current!=='home'&&current!=='review'&&current!=='stats'))return;
 const tx=db.transaction('data'),store=tx.objectStore('data');
 const latest=store.get('state'),view=store.get('list'),keys=store.getAllKeys(IDBKeyRange.bound('draft:','draft;'));
 const records=[];
 keys.onsuccess=()=>{for(const key of keys.result)records.push(store.get(key))};
 tx.onabort=()=>{if(first)main.textContent='記録を開けません。ページを再読み込みしてください。'};
 tx.oncomplete=()=>{
  if(draft||locked||round&&current==='quiz')return;
  state=latest.result||initial();
  state.list=view.result??state.list??false;
  drafts.clear();
  for(const record of records)if(record.result)drafts.set(record.result.draftId,record.result);
  if(current==='home'&&!first&&$('#decks')){
   const input=$('.search input'),focus=document.activeElement===input,y=scrollY;
   const {value,selectionStart,selectionEnd}=input;
   home();
   const next=$('.search input');next.value=value;showDecks();
   if(focus){next.focus({preventScroll:true});next.setSelectionRange(selectionStart,selectionEnd);}
   window.scrollTo(0,y);
  }else if(first||current==='home')home();
  else if(current==='review')review();
  else if(current==='stats')stats();
 };
}
if(changes)changes.onmessage=()=>refreshNotes();
window.addEventListener('pageshow',e=>{if(e.persisted)refreshNotes()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshNotes();else flushDraft()});
async function updateState(change){
 let message=storageError;
 try{
  const data=await new Promise((resolve,reject)=>{
   const tx=db.transaction('data','readwrite'),store=tx.objectStore('data'),read=store.get('state');
   let value;
   read.onsuccess=()=>{
    value=read.result||initial();
    const error=change(value,store);
    if(error){message=error;tx.abort();return}
    store.put(value,'state');
   };
   tx.onabort=reject;tx.oncomplete=()=>resolve(value);
  });
  state={...data,list:state.list};
  changes?.postMessage('saved');
  return true;
 }catch{toast(message);return false}
}
function updateItem(row,apply){
 const index=row.d.qs.indexOf(row.item);
 return updateState(data=>{
  const deck=findDeck(data,row.d.id),x=deck?.qs[index],item=row.item;
  if(!x||revision(deck)!==revision(row.d)||x.q!==item.q||x.a!==item.a)
   return '別のタブで問題が編集されたため記録できません。ホームから開き直してください。';
  deck.activity=crypto.randomUUID();
  apply(x,data);
  Object.assign(item,x);
 });
}
function saveField(key,value){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('data','readwrite'),store=tx.objectStore('data');
  if(value===undefined)store.delete(key);else store.put(value,key);
  tx.oncomplete=()=>resolve(true);tx.onabort=reject;
 }).catch(()=>{toast(storageError);return false});
}
let draftTimer,savingDraft;
function remember(){
 if(!draft)return;
 draft.dirty=true;
 clearTimeout(draftTimer);draftTimer=setTimeout(flushDraft,250);
}
function flushDraft(){
 clearTimeout(draftTimer);
 if(!draft?.dirty||savingDraft===draft)return Promise.resolve(true);
 const d=draft;
 drafts.set(d.draftId,d);
 return saveField('draft:'+d.draftId,d);
}
window.addEventListener('pagehide',flushDraft);
async function discard(id){
 clearTimeout(draftTimer);
 if(!await saveField('draft:'+id,undefined))return false;
 drafts.delete(id);
 return true;
}
function draftList(){
 return [...drafts.values()].map(d=>`<div class="draft-row"><span>下書き　${esc(d.name||'名称未設定')}</span>
  ${btn('continueDraft','編集を再開',d.draftId,'btn')}${ib('discardDraft','Trash2','下書きを削除',d.draftId)}</div>`).join('');
}
