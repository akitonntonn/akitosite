// Google H5 must be separately approved. Only the consent handler on an eligible
// web page may call enable(true) once the official tag has been configured.
(() => {
  let ready=false, generation=0, pending=null, index=0;
  function enable(allowed){
    const token=++generation;
    ready=false;
    if(!allowed || location.protocol!=="https:" || typeof window.adConfig!=="function" ||
        typeof window.adBreak!=="function")return;
    window.adConfig({preloadAdBreaks:"on",sound:"off",onReady(){ready=token===generation;}});
  }
  // Call only from the site consent manager, after the H5 application
  // for this origin has been approved. Never initialized by the local build.
  function configure({origin,client,approved,consent,premium=member()}){
    if(!approved || !consent || premium || member() || location.origin!==origin ||
       location.protocol!=="https:" || !/^ca-pub-\d{16}$/.test(client)){
      enable(false);
      return;
    }
    if(!window.adBreak && !window.adConfig){
      window.adsbygoogle=window.adsbygoogle||[];
      window.adBreak=window.adConfig=o=>window.adsbygoogle.push(o);
      const tag=document.createElement("script");
      tag.async=true;
      tag.crossOrigin="anonymous";
      tag.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+client;
      tag.onerror=()=>enable(false);
      document.head.append(tag);
    }
    enable(true);
  }
  function member(subject){
    const service=location.pathname.split("/")[1];
    const language=document.querySelector('.drilltop [aria-pressed="true"]')?.dataset.lang;
    const app=service==="mix" ? subject :
      ["quiz","english","korean","meicho"].includes(service) ? service :
      language==="en" ? "english" : "korean";
    if(!app)return true;
    return !!(window.AKTAccess?.has(app)||window.AKTAccess?.uncertain?.(app));
  }

  // No external assets, click tracking, or third-party scripts for house ads.
  const spots=[
    ["旅先のカフェで、どう頼む？","韓国語と英語の会話を、音声で練習。","カフェ","/lessons/cafe/"],
    ["次の旅に、ひとこと。","電車からホテルまで、6つの場面で会話練習。","旅行","/lessons/"],
    ["耳で覚える、旅の会話。","韓国語と英語を切り替えて、聞き比べよう。","リスニング","/lessons/train/"]
  ];
  function house(){
    const box=document.createElement("dialog");
    if(!box.showModal)return Promise.resolve();
    const [title,copy,theme,path]=spots[index++%spots.length];
    box.setAttribute("aria-label","広告 AKT語学");
    box.className="akt-spot";
    box.innerHTML=`<style>
    .akt-spot{border:0;padding:0;border-radius:22px;color:#133e43;width:min(390px,90vw);margin:auto;box-shadow:0 18px 65px #00202933;background:#fff;overflow:auto;font:600 14px/1.6 system-ui,sans-serif;text-align:left}
    .akt-spot::backdrop{background:rgba(10,33,40,.72)}
    .akt-spot .spot-head{display:flex;align-items:center;justify-content:space-between;padding:10px 18px;color:#566b71}
    .akt-spot button{background:#f2f5f5;border:0;border-radius:10px;padding:9px 14px;font:inherit;color:#164549;cursor:pointer}
    .akt-spot section{padding:28px 16px 32px;background:#ddf7ed;text-align:center;margin:0}
    .akt-spot b{display:block;font-size:22px;letter-spacing:-.04em;margin:12px 0 6px;color:#103f41}
    .akt-spot strong{color:#006c5b;font-size:16px}
    .akt-spot small{display:block;margin-top:16px;color:#34746a;letter-spacing:.04em;font-size:13px}
    .akt-spot progress{display:block;height:5px;width:100%;border:0;accent-color:#008876}
    @media(prefers-reduced-motion:no-preference){
      .akt-spot b{animation:spot-in .5s ease-out both}
      @keyframes spot-in{from{opacity:0;transform:translateY(9px)}}
    }</style>
    <div class="spot-head"><span>広告</span><button autofocus>スキップ　×</button></div>
    <section><strong>AKT語学　/　${theme}</strong><b>${title}</b>${copy}<small><a href="https://aktlanguages.com${path}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">会話を別タブで開く ↗</a></small></section>
    <progress max="3000" value="0" aria-label="広告の再生時間"></progress>`;
    document.body.append(box);
    box.onkeydown=e=>e.stopPropagation();
    box.querySelector("button").onclick=()=>box.close();
    try{box.showModal();}catch{box.remove();return Promise.resolve();}
    const start=performance.now(), bar=box.querySelector("progress");
    return new Promise(resolve=>{
      const timer=setInterval(()=>{
        bar.value=performance.now()-start;
        if(bar.value>=3000)box.close();
      },60);
      box.onclose=()=>{clearInterval(timer);box.remove();resolve();};
    });
  }
  function request(){
    return new Promise(resolve=>{
      let started=false;
      // Only a confirmed no-fill may trigger a fallback. A late response must
      // never result in two overlays or hold up studying when the SDK stalls.
      const timeout=setTimeout(()=>{if(!started)resolve(true);},3500);
      function done(shown){clearTimeout(timeout);resolve(shown);}
      try{
        window.adBreak({
          type:"next",name:"round-review",
          beforeAd(){started=true;window.speechSynthesis?.cancel();},
          afterAd(){done(true);},
          adBreakDone(info){done(started || ["dismissed","viewed"].includes(info?.breakStatus));}
        });
      }catch{done(started);}
    });
  }
  function run(useGoogle){
    if(pending)return pending;
    pending=(async()=>{
      if(useGoogle && ready && !document.hidden && await request())return;
      await house();
    })().catch(()=>{}).finally(()=>{pending=null;});
    return pending;
  }
  // A mistake is consumed once: house spot now, or a single eligible H5
  // opportunity at the end of the round, never both.
  function miss(round,eligible=true,premium=false,subject){
    if(premium||member(subject))return;
    if(round.deferAd || (ready && eligible)){round.deferAd=true;return;}
    return run(false);
  }
  function finish(round,premium=member()){
    if(!round.deferAd)return;
    round.deferAd=false;
    if(!premium&&!member())return run(true);
  }
  window.AKTRoundAds={configure,enable,miss,finish};
})();
