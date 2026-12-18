(()=>{
  if(location.hostname!=='aktkondate.com'||navigator.globalPrivacyControl||navigator.doNotTrack==='1')return;
  try {
    const storage=sessionStorage,key='akt-meal-stats-v1';
    if(localStorage.getItem('akt-stats-off'))return;
    const known=['instagram','x','threads','youtube','google'];
    const tag=(new URLSearchParams(location.search).get('utm_source')||'').toLowerCase();
    const ref=document.referrer?new URL(document.referrer).hostname:'';
    const hosts={'t.co':'x','x.com':'x','instagram.com':'instagram','threads.net':'threads','threads.com':'threads','youtube.com':'youtube','youtu.be':'youtube','google.com':'google','google.co.jp':'google'};
    const domain=Object.keys(hosts).find(h=>ref===h||ref.endsWith('.'+h));
    const via=known.includes(tag)?tag:domain?hosts[domain]:null;
    let data=JSON.parse(storage.getItem(key)||'null');
    const now=Date.now();
    if(!data||now-data.time>1800000||(via&&via!==data.src)){
      data={time:now,src:via||(ref&&ref!==location.hostname?'other':'direct'),seen:[]};
    }
    function count(stage){
      try{
        if(data.seen.includes(stage)||localStorage.getItem('akt-stats-off'))return;
        data.seen.push(stage);data.time=Date.now();
        storage.setItem(key,JSON.stringify(data));
        fetch('/pro/api/count?s='+encodeURIComponent(data.src)+'&e='+stage,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,cache:'no-store'}).catch(()=>{});
      }catch{}
    }
    addEventListener('akt:count',e=>{if(['generate','copy','register','checkout','active_return'].includes(e.detail))count(e.detail)});
    count('visit');
    const stage={'/':'home','/plans/':'plans','/guide/':'guide','/recipes/':'recipes','/guide/chicken/':'chicken','/guide/eggs/':'eggs'}[location.pathname];
    if(stage)count(stage);
    document.addEventListener('input',e=>{if(e.target.id==='qty')count('demo')});
    document.addEventListener('click',e=>{if(e.target.closest('a[href="/pro/#join"]'))count('join')});
  }catch{}
})();
