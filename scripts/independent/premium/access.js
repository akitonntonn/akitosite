// Never infer an entitlement from a locally edited flag. Keys are scoped by
// product and only become active after the API has checked the subscription.
(() => {
  const apps=["korean","english","meicho","quiz","max"];
  const states=new Map(), pending=new Map();
  const storageKey=app=>"akt-sub-v2-"+app;
  function read(app){try{return localStorage.getItem(storageKey(app))||"";}catch{return "";}}
  function has(app){return apps.includes(app)&&(direct(app)||direct("max"));}
  function direct(app){
    const state=states.get(app);
    return !!(state?.active && state.until>Date.now() && state.checked>Date.now()-3600000 && state.key===read(app));
  }
  async function request(action,body){
    const response=await fetch("/api/plans/"+action,{method:"POST",cache:"no-store",redirect:"error",
      headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(35000)});
    return {...await response.json(),ok:response.ok,code:response.status};
  }
  function save(app,key,data){
    if(data.app!==app||!data.ok||!key.startsWith("akt2."+app+"."))throw Error("Invalid service");
    localStorage.setItem(storageKey(app),key);
    states.set(app,{...data,key,checked:Date.now()});
    window.dispatchEvent(new CustomEvent("akt-access",{detail:app}));
  }
  async function check(app){
    const key=read(app);
    if(!key){states.delete(app);return;}
    if(pending.get(app)?.key===key)return pending.get(app).job;
    const job=request("status",{app,key}).then(data=>{
      if(read(app)!==key)return;
      if(data.ok)save(app,key,data);
      else if(data.code===401){states.delete(app);window.dispatchEvent(new CustomEvent("akt-access",{detail:app}));}
      return data;
    }).catch(()=>null).finally(()=>{if(pending.get(app)?.key===key)pending.delete(app);});
    pending.set(app,{key,job});
    return job;
  }
  const page=location.pathname.split('/')[1];
  const relevant=page==="premium"?[]:page==="mix"?apps:apps.includes(page)?[page,"max"]:["korean","english","max"];
  const refresh=()=>Promise.all(relevant.map(check));
  window.AKTAccess={has,direct,request,read,save,check,refresh};
  window.addEventListener("storage",event=>{
    for(const app of apps)if(!event.key||event.key===storageKey(app)){
      states.delete(app);window.dispatchEvent(new CustomEvent("akt-access",{detail:app}));
      if(read(app))check(app);
    }
  });
  refresh();
  window.addEventListener("pageshow",e=>{if(e.persisted)refresh();});
  setInterval(()=>{if(!document.hidden)refresh();},1800000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&relevant.some(app=>read(app)&&!has(app)))refresh();});
})();
