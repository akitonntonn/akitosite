// Never infer an entitlement from a locally edited flag. Keys are scoped by
// product and only become active after the API has checked the subscription.
(() => {
  const apps=["korean","english","meicho","quiz","max"];
  const states=new Map(), pending=new Map(), failures=new Map();
  const storageKey=app=>"akt-sub-v2-"+app;
  function read(app){try{return localStorage.getItem(storageKey(app))||"";}catch{return "";}}
  function has(app){return apps.includes(app)&&(direct(app)||direct("max"));}
  function direct(app){
    const state=states.get(app);
    return !!(state?.active && state.until>Date.now() && state.checked>Date.now()-3600000 && state.key===read(app));
  }
  // A pending check may suppress ads but never grants premium access.
  function uncertain(app){
    return !has(app)&&[app,"max"].some(k=>{
      const key=read(k);
      return key&&failures.get(k)!==401&&(pending.has(k)||failures.has(k)||states.get(k)?.key!==key);
    });
  }
  function changed(app){
    window.dispatchEvent(new CustomEvent("akt-access",{detail:app}));
    banner();
  }
  async function request(action,body){
    const response=await fetch("/api/plans/"+action,{method:"POST",cache:"no-store",redirect:"error",
      headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(35000)});
    return {...await response.json(),ok:response.ok,code:response.status};
  }
  function save(app,key,data,notify=true){
    if(data.app!==app||!data.ok||!key.startsWith("akt2."+app+"."))throw Error("Invalid service");
    localStorage.setItem(storageKey(app),key);
    states.set(app,{...data,key,checked:Date.now()});
    failures.delete(app);
    if(notify)changed(app);
  }
  async function check(app){
    const key=read(app);
    if(!key){states.delete(app);failures.delete(app);return;}
    if(pending.get(app)?.key===key)return pending.get(app).job;
    failures.delete(app);
    const job=request("status",{app,key}).then(data=>{
      if(read(app)!==key)return;
      if(data.ok)save(app,key,data,false);
      else {
        if(data.code===401)states.delete(app);
        failures.set(app,data.code);
      }
      return data;
    }).catch(()=>{
      if(read(app)===key)failures.set(app,0);
      return null;
    }).finally(()=>{
      if(pending.get(app)?.key!==key)return;
      pending.delete(app);
      if(read(app)===key)changed(app);
      else banner();
    });
    pending.set(app,{key,job});
    banner();
    return job;
  }
  const page=location.pathname.split('/')[1];
  const relevant=page==="premium"?[]:page==="mix"?apps:apps.includes(page)?[page,"max"]:["korean","english","max"];
  const refresh=()=>Promise.all(relevant.map(check));
  function banner(){
    if(!document.body||!relevant.length)return;
    const needed=relevant.filter(k=>read(k)&&!has(k)&&(!apps.includes(page)||!has(page)));
    const error=needed.find(k=>failures.has(k));
    let box=document.getElementById("akt-check");
    if(!error&&!needed.some(k=>pending.has(k))){box?.remove();return;}
    if(!box){
      box=document.createElement("div");box.id="akt-check";box.setAttribute("role","status");
      box.style.cssText="padding:10px 12px;text-align:center;color:#124f49;background:#e3f7f0;font:600 14px/1.7 sans-serif";
      document.body.prepend(box);
    }
    box.textContent=error?"契約状況を確認できません。":"契約を確認中です…";
    if(!error)return;
    const invalid=failures.get(error)===401;
    const action=document.createElement(invalid?"a":"button");
    action.textContent=invalid?"会員キーで復元":"再確認";
    action.style.cssText="background:transparent;color:inherit;text-decoration:underline;border:0;padding:4px 10px;cursor:pointer;font:inherit";
    if(invalid)action.href="/premium/?app="+error+"#restore";
    else action.onclick=refresh;
    box.append(action);
  }
  document.addEventListener("DOMContentLoaded",banner);
  window.AKTAccess={has,direct,uncertain,request,read,save,check,refresh};
  window.addEventListener("storage",event=>{
    for(const app of apps)if(!event.key||event.key===storageKey(app)){
      states.delete(app);failures.delete(app);
      if(read(app)&&relevant.includes(app))check(app);
      changed(app);
    }
  });
  refresh();
  window.addEventListener("pageshow",e=>{if(e.persisted)refresh();});
  setInterval(()=>{if(!document.hidden)refresh();},300000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&relevant.some(app=>read(app)&&(!has(app)||states.get(app)?.checked<Date.now()-60000)))refresh();});
})();
