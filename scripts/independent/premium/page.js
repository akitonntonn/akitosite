(async()=>{
 const services={
  korean:["韓国語","上級の単語や表現に挑戦","基本の単語・フレーズ、発音と復習","上級教材と英語とのミックス復習。韓国語の広告を非表示。"],
  english:["英語","練習したいテーマを選んで学ぶ","英単語・フレーズ、発音と復習","テーマ別の集中練習と韓国語とのミックス復習。英語の広告を非表示。"],
  meicho:["名著クイズ","読みたい本を選んで復習","1,000冊の要点と分野別の4択クイズ","書名・著者名から検索して出題。前回間違えた本だけの復習。"],
  quiz:["AKTクイズ","自作問題を1,000問まで保存","写真やテキストから作成し、合計50問まで保存","このブラウザで合計1,000問まで保存。AKTクイズの広告を非表示。"]
 };
 const query=new URLSearchParams(location.search);
 const app=Object.hasOwn(services,query.get("app"))?query.get("app"):"korean";
 const [name,title,free,paid]=services[app];
 const get=id=>document.getElementById(id);
 const access=window.AKTAccess;
 const store="akt-order-v2-"+app;
 const sid=query.get("session_id");
 const order=()=>JSON.parse(localStorage.getItem(store)||"null");
 let busy=false,plan,enabled=false,pendingURL;
 const prices={month:"月額480円",year:"年額3,800円"};
 function note(message){
   const box=get("notice");box.textContent=message;
   if(box.getBoundingClientRect().bottom<0)box.scrollIntoView({block:"center"});
 }
 function buttons(){
   for(const b of document.querySelectorAll(".planbox button"))b.disabled=busy||!!(b.dataset.interval&&!enabled);
 }
 function route(url,host){
  const target=new URL(url);
  if(target.origin!=="https://"+host+".stripe.com")throw Error("untrusted redirect");
  location.assign(target.href);
 }
 async function lock(fn){
  if(busy)return;
  busy=true;buttons();
  try{await fn();}
  catch{note("手続きを確認できません。通信状態とブラウザの保存設定を確認し、再読み込みしてください。");}
  finally{busy=false;buttons();}
 }
 function show(member){
  const active=access.has(app);
  get("confirmBox").hidden=true;
  get("pending").hidden=true;
  get("account").hidden=!member?.ok;
  get("rates").hidden=active||!!member?.paymentIssue;
  get("restore").hidden=active;
  get("terms").hidden=active;
  if(member?.ok){
   get("saved").value=access.read(app);
   get("saved").type="password";
   get("reveal").textContent="表示する";
   const end=new Date(member.until).toLocaleDateString("ja-JP",{timeZone:"Asia/Tokyo"});
   if(active)return note(name+" プレミアム契約中　"+prices[member.plan]+"（税込）　"+(member.cancelAtEnd?"終了日 ":"次回更新日 ")+end+"。会員キーを控えてください。");
   if(member.paymentIssue)return note("お支払いを確認できません。「支払い方法・解約」でご確認ください。");
  }
  note(enabled?"契約する期間を選んでください。":"新規申し込みの準備中です。今は無料版をご利用いただけます。");
 }
 get("chooser").innerHTML=Object.entries(services).map(([k,[label]])=>`<a href="?app=${k}" ${k===app?'aria-current="page"':""}>${label}</a>`).join("");
 get("selected").textContent=name+" プレミアム";
 get("planTitle").textContent=title;
 get("comparison").innerHTML=`<p><b>無料</b>${free}</p><p><b>プレミアム</b>${paid}</p>`;
 get("goApp").href="/"+app+"/";
 get("goApp").textContent=name+"を開く →";
 document.title=name+" プレミアム｜AKT語学";
 if(sid)history.replaceState(null,"","?app="+app);
 async function checkOrder(){
  const o=order();
  if(!o?.session)return note("購入時のブラウザから、もう一度このページを開いてください。");
  get("rates").hidden=get("confirmBox").hidden=true;
  get("pending").hidden=false;get("resume").hidden=true;get("restore").hidden=true;
  note("決済状況を確認中です…");
  const result=await access.request("claim",{app,proof:o.proof,session_id:o.session});
  if(result.ok){
   access.save(app,result.key,result);
   localStorage.removeItem(store);show(result);
  }else if(result.code===402 && result.error==="expired"){
   localStorage.removeItem(store);location.replace("?app="+app);
  }else if(result.url){
   pendingURL=result.url;get("resume").hidden=false;
   note(prices[o.plan]+"の手続きは未完了です。決済を再開するか、決済画面の戻るリンクから取り消せます。");
  }else note("決済を確認できませんでした。再度購入せず、決済状況を再確認してください。");
 }
 get("resume").onclick=()=>route(pendingURL,"checkout");
 get("retry").onclick=()=>lock(checkOrder);
 get("back").onclick=()=>show();
 for(const b of document.querySelectorAll("[data-interval]"))b.onclick=()=>{
   if(busy||!enabled||access.has(app))return;
   plan=b.dataset.interval;
   get("rates").hidden=true;get("confirmBox").hidden=false;
   get("summary").textContent=name+" プレミアムのみ　"+prices[plan]+"（税込）を今すぐお支払い。解約まで"+(plan==="month"?"毎月":"毎年")+"、同額で自動更新します。";
   note("まだ契約は確定していません。");
   get("purchase").focus();
 };
 get("purchase").onclick=()=>lock(async()=>{
   if(!enabled||!plan||access.has(app))return;
   if(order()?.session)return checkOrder();
   if(access.read(app)){
    const m=await access.check(app);
    if(!m?.ok||m.active||m.paymentIssue){note("契約状況を再確認してください。");return;}
   }
   const proof=(order()?.plan===plan&&order()?.proof)||Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
   localStorage.setItem(store,JSON.stringify({proof,plan}));
   note("決済画面を準備しています…");
   const data=await access.request("checkout",{app,proof,plan});
   if(!data.ok){note("現在、決済を開始できません。時間を置いて再度お試しください。");return;}
   localStorage.setItem(store,JSON.stringify({proof,plan,session:data.session}));
   route(data.url,"checkout");
 });
 get("portal").onclick=()=>lock(async()=>{
  const data=await access.request("portal",{app,key:access.read(app)});
  if(data.ok)route(data.url,"billing");else note("管理画面を開けませんでした。お問い合わせからご連絡ください。");
 });
 get("recover").onsubmit=e=>{
  e.preventDefault();lock(async()=>{
   const key=get("entered").value.trim();
   const data=await access.request("status",{app,key});
   if(!data.ok)return note(data.code===401?"サービスの選択と会員キーを確認してください。":"契約を確認できません。時間を置いてお試しください。");
   if(!data.active&&!data.paymentIssue)return note("この契約は終了しています。");
   access.save(app,key,data);get("entered").value="";show(data);
  });
 };
 get("reveal").onclick=()=>{
  const hidden=get("saved").type==="password";
  get("saved").type=hidden?"text":"password";get("reveal").textContent=hidden?"隠す":"表示する";
 };
 get("copy").onclick=()=>lock(async()=>{await navigator.clipboard.writeText(get("saved").value);note("会員キーをコピーしました。安全な場所に保管してください。");});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 window.addEventListener("storage",e=>{if(e.key===store||e.key==="akt-sub-v2-"+app)location.reload();});
 await lock(async()=>{
  const o=order();
  if(sid&&o?.session!==sid){get("rates").hidden=true;return note("決済を始めたブラウザで契約を確認してください。");}
  if(o?.session&&query.has("cancelled")){
    const result=await access.request("cancel",{app,proof:o.proof,session_id:o.session});
    if(result.ok){localStorage.removeItem(store);location.replace("?app="+app);return;}
  }
  if(o?.session)return checkOrder();
  const [config,m]=await Promise.all([access.request("availability",{}).catch(()=>({ok:false})),access.check(app)]);
  enabled=!!(config.ok&&config.available&&(!access.read(app)||m?.ok));
  for(const b of document.querySelectorAll("[data-interval]"))if(!enabled)b.querySelector(".action").textContent="受付準備中";
  show(m);
  if(access.read(app)&&!m?.ok)note("保存中の契約を確認できません。再読み込みするか、会員キーで復元してください。");
 });
})();
