(async()=>{
 const services={
  max:["MAX","4つの分野を、ひとつのクイズに","英語と韓国語の基本学習、名著クイズは復習を含め累計50問、自作問題は合計50問まで保存","韓国語の上級教材、英語のテーマ別練習、名著クイズの回答数制限なし・検索・苦手な本の復習、自作問題1,000問。全4分野を混ぜて分散学習でき、広告も非表示。"],
  korean:["韓国語","上級の単語や表現に挑戦","基本の単語・フレーズ、発音と復習","上級教材と英語とのミックス復習。韓国語の広告を非表示。"],
  english:["英語","練習したいテーマを選んで学ぶ","英単語・フレーズ、発音と復習","テーマ別の集中練習と韓国語とのミックス復習。英語の広告を非表示。"],
  meicho:["名著クイズ","1,000冊の名著を何度でも復習","このブラウザで累計50問まで。復習・解き直しも1回答に含みます。要点を読むだけでは減りません。","回答数の制限なし。書名・著者名での検索、前回間違えた本だけの復習もできます。"],
  quiz:["AKTクイズ","自作問題を1,000問まで保存","写真やテキストから作成し、合計50問まで保存","このブラウザで合計1,000問まで保存。AKTクイズの広告を非表示。"]
 };
 const query=new URLSearchParams(location.search);
 const app=Object.hasOwn(services,query.get("app"))?query.get("app"):"max";
 const [name,title,free,paid]=services[app];
 const get=id=>document.getElementById(id);
 const access=window.AKTAccess;
 const store="akt-order-v2-"+app;
 const sid=query.get("session_id");
 const order=()=>JSON.parse(localStorage.getItem(store)||"null");
 let busy=false,plan,enabled=false,pendingURL,polls=0,orderTimer,lastMember;
 const max=app==="max";
 const label=max?"AKT MAX":name+" プレミアム";
 const prices=max?{month:"月額1,280円",year:"年額9,800円"}:{month:"月額480円",year:"年額3,800円"};
 function note(message){
   const box=get("notice");box.textContent=message;
   if(box.getBoundingClientRect().bottom<0)box.scrollIntoView({block:"center"});
 }
 function buttons(){
   for(const b of document.querySelectorAll(".planbox button"))b.disabled=busy||!!(b.dataset.interval&&!enabled);
   get("purchase").disabled=busy||!enabled||!get("noOverlap").checked;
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
 function unavailable(message="申し込み状況を取得できませんでした。通信状態を確認して再度お試しください。"){
  enabled=false;
  get("confirmBox").hidden=true;
  get("recheck").hidden=false;
  for(const el of document.querySelectorAll(".action"))el.textContent="確認できません";
  note(message);
 }
 function show(member){
  lastMember=member;
  get("recheck").hidden=true;
  const active=access.direct(app);
  get("confirmBox").hidden=true;
  get("pending").hidden=true;
  get("account").hidden=!member?.ok;
  get("rates").hidden=active||!!member?.paymentIssue;
  get("restore").hidden=active;
  get("terms").hidden=active;
  if(member?.ok){
   const ended=!active&&!member.paymentIssue;
   get("portal").textContent=ended?"過去の請求書を見る":"支払い方法・解約";
   get("account").querySelector("details").hidden=ended;
   get("saved").value=ended?"":access.read(app);
   get("saved").type="password";
   get("reveal").textContent="表示する";
   const end=new Date(member.until).toLocaleDateString("ja-JP",{timeZone:"Asia/Tokyo"});
   if(active)return note(label+" 契約中　"+prices[member.plan]+"（税込）　"+(member.cancelAtEnd?"終了日 ":"次回更新日 ")+end+"。会員キーを控えてください。");
   if(member.refunded)return note("今期分は全額返金され、利用は停止中です。"+(member.cancelAtEnd?"解約予約済みです。":"自動更新は停止していません。「支払い方法・解約」で確認してください。"));
   if(member.paymentIssue)return note("お支払いを確認できません。「支払い方法・解約」でご確認ください。");
   return note("以前の契約は終了しています。"+(enabled?"再開するには期間を選んでください。":"新規申し込みの準備中です。"));
  }
  note(enabled?"契約する期間を選んでください。":"新規申し込みの準備中です。今は無料版をご利用いただけます。");
 }
 get("chooser").innerHTML=Object.entries(services).map(([k,[label]])=>`<a href="?app=${k}" ${k===app?'aria-current="page"':""}>${label}</a>`).join("");
 get("selected").textContent=label;
 if(max){
   get("monthly").textContent="1,280";get("yearly").textContent="9,800";
   get("discount").textContent="月払いより年5,560円お得";
 }
 // Show amounts only after resolving individual vs MAX prices.
 get("rates").hidden=false;
 get("bundle").innerHTML=max?'4分野の個別プランの合計と比べて、MAXなら月払いで<b>月640円</b>、年払いで<b>年5,400円</b>お得です。':'契約中の分野を組み合わせてミックス復習できます。<a href="?app=max">4分野をまとめるMAXを見る →</a>';
 if(location.hash==="#restore")get("restore").open=true;
 if(!max)get("restore").insertAdjacentHTML("beforeend",'<p><a href="?app=max#restore">MAXの会員キーをお持ちの方はこちら</a></p>');
 get("planTitle").textContent=title;
 get("comparison").innerHTML=`<p><b>無料</b>${free}</p><p><b>プレミアム</b>${paid}</p>`;
 get("goApp").href=max?"/mix/":"/"+app+"/";
 get("goApp").textContent=max?"ミックス復習を開く →":name+"を開く →";
 document.title=label+"｜AKT語学";
 if(sid)history.replaceState(null,"","?app="+app);
 async function checkOrder(){
  clearTimeout(orderTimer);
  const o=order();
  if(!o?.session)return note("購入時のブラウザから、もう一度このページを開いてください。");
  get("rates").hidden=get("confirmBox").hidden=true;
  get("pending").hidden=false;get("resume").hidden=true;get("restore").hidden=true;
  note("決済状況を確認中です…");
  const result=await access.request("claim",{app,proof:o.proof,session_id:o.session});
  if(result.ok){
   access.save(app,result.key,result);
   localStorage.removeItem(store);show(result);
  }else if(result.error==="confirming"||result.error==="not_paid"&&!result.url){
   note("Stripeからのお支払い確認を待っています。再購入せず、この画面で決済状況を再確認できます。");
   if(++polls<=12)orderTimer=setTimeout(()=>lock(checkOrder),5000);
  }else if(result.code===402 && result.error==="expired"){
   localStorage.removeItem(store);location.replace("?app="+app);
  }else if(result.url){
   pendingURL=result.url;get("resume").hidden=false;
   note(prices[o.plan]+"の手続きは未完了です。決済を再開するか、決済画面の戻るリンクから取り消せます。");
  }else note("決済を確認できませんでした。再度購入せず、決済状況を再確認してください。");
 }
 get("resume").onclick=()=>route(pendingURL,"checkout");
 get("retry").onclick=()=>lock(checkOrder);
 get("back").onclick=()=>show(lastMember);
 get("noOverlap").onchange=buttons;
 get("restoreFirst").onclick=()=>{
   show(lastMember);get("restore").open=true;get("entered").focus();
 };
 get("checkLabel").textContent=max?"別端末を含め、個別プラン・MAXの契約や申込途中の手続きはありません。":
   "別端末を含め、"+name+"・MAXの契約や申込途中の手続きはありません。";
 for(const b of document.querySelectorAll("[data-interval]"))b.onclick=()=>{
   if(busy||!enabled||access.has(app))return;
   plan=b.dataset.interval;
   get("rates").hidden=true;get("confirmBox").hidden=false;
   get("summary").textContent=label+"　"+prices[plan]+"（税込）を今すぐお支払い。解約まで"+(plan==="month"?"毎月":"毎年")+"、同額で自動更新します。";
   note("まだ契約は確定していません。");
   get("noOverlap").checked=false;buttons();get("noOverlap").focus();
 };
 // A MAX contract and individual subscriptions must not silently overlap.
 const others=max?Object.keys(services).filter(k=>k!=="max"):["max"];
 async function overlap(){
   for(const k of others){
     const open=JSON.parse(localStorage.getItem("akt-order-v2-"+k)||"null")?.proof;
     if(!open&&!access.read(k))continue;
     const state=open?null:await access.check(k);
     if(!open&&!state?.ok&&state?.code!==401){
       unavailable(services[k][0]+"の契約を確認できません。通信状態を確認して再度お試しください。");
       return true;
     }
     if(open||!state?.ok||state.active||state.paymentIssue){
       enabled=false;get("rates").hidden=true;get("confirmBox").hidden=true;
       const box=get("overlap");box.hidden=false;
       box.innerHTML=`重複申し込みを防ぐため、<a href="?app=${k}">${services[k][0]}の契約状況を確認</a>してください。契約中の場合は期間終了後に切り替えられます。`;
       if(!access.direct(app))note(state?.active&&!max?"MAXでこのサービスを利用できます。":"契約または手続きが残っています。");
       return true;
     }
   }
   return false;
 }
 async function startPurchase(){
   if(!enabled||!plan||access.has(app)||!get("noOverlap").checked||get("confirmBox").hidden)return;
   if(order()?.session)return checkOrder();
   if(order()?.proof && order().plan!==plan)return note("前回の申込状況が未確認です。前回と同じ期間を選び直してください。");
   if(await overlap())return;
   if(access.read(app)){
    const m=await access.check(app);
    if(!m?.ok){unavailable("契約状況を再確認してください。");return;}
    if(m.active||m.paymentIssue)return show(m);
   }
   const proof=(order()?.plan===plan&&order()?.proof)||Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
   if(!order()?.proof)localStorage.setItem(store,JSON.stringify({proof,plan}));
   note("決済画面を準備しています…");
   const data=await access.request("checkout",{app,proof,plan}).catch(()=>null);
   if(!data?.ok){
     // No redirect has been issued. Never erase an order already opened
     // in another tab. Unsent requests must not lock out MAX indefinitely.
     if(order()?.proof===proof&&!order()?.session)localStorage.removeItem(store);
     note("決済画面を開けませんでした。時間を置いて再度お試しください。");return;
   }
   if(order()?.proof!==proof)return note("別のタブの申込状況を確認してください。");
   localStorage.setItem(store,JSON.stringify({proof,plan,session:data.session}));
   route(data.url,"checkout");
 }
 get("purchase").onclick=()=>lock(()=>navigator.locks
   ?navigator.locks.request("akt-checkout",{ifAvailable:true},held=>
       held?startPurchase():note("別のタブで手続き中です。そのタブで申込状況をご確認ください。"))
   :startPurchase());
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
   access.save(app,key,data);get("entered").value="";get("overlap").hidden=true;show(data);
  });
 };
 get("reveal").onclick=()=>{
  const hidden=get("saved").type==="password";
  get("saved").type=hidden?"text":"password";get("reveal").textContent=hidden?"隠す":"表示する";
 };
 get("copy").onclick=()=>lock(async()=>{await navigator.clipboard.writeText(get("saved").value);note("会員キーをコピーしました。安全な場所に保管してください。");});
 window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 window.addEventListener("storage",e=>{if([app,...others].some(k=>e.key==="akt-order-v2-"+k||e.key==="akt-sub-v2-"+k))location.reload();});
 async function loadPage(){
  get("recheck").hidden=get("overlap").hidden=get("confirmBox").hidden=true;
  enabled=false;
  note("申込状況を確認しています…");
  const o=order();
  if(sid&&o?.session!==sid){get("rates").hidden=true;return note("決済を始めたブラウザで契約を確認してください。");}
  if(o?.session&&query.has("cancelled")){
    const result=await access.request("cancel",{app,proof:o.proof,session_id:o.session});
    if(result.ok){localStorage.removeItem(store);location.replace("?app="+app);return;}
  }
  if(o?.session)return checkOrder();
  const [config,m]=await Promise.all([access.request("availability",{}).catch(()=>({ok:false})),access.check(app)]);
  if(m?.active||m?.paymentIssue)return show(m);
  if(access.read(app)&&!m?.ok){
   get("restore").open=m?.code===401;
   return unavailable(m?.code===401?"会員キーを確認できません。契約中のサービスを選び、会員キーで復元してください。":"保存中の契約を確認できません。通信状態を確認して再度お試しください。");
  }
  if(await overlap())return;
  enabled=config.ok&&config.available===true;
  for(const b of document.querySelectorAll("[data-interval]")){
   b.querySelector(".action").textContent=enabled?(b.dataset.interval==="month"?"月額":"年額")+"を選ぶ":"受付準備中";
  }
  show(m);
  if(o?.proof&&enabled)note("前回の申込状況が未確認です。"+prices[o.plan]+"を選び、同じ手続きを再開してください。");
  if(!config.ok||typeof config.available!=="boolean")unavailable();
 }
 get("recheck").onclick=()=>lock(loadPage);
 await lock(loadPage);
})();
