(() => {
  if(location.pathname==="/" && ["#lessons","#practice"].includes(location.hash)){
    location.replace("/lessons/"+location.search+location.hash);
    return;
  }
  const one = (selector, root=document) => root.querySelector(selector);
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const speech = window.speechSynthesis;
  let active = null;
  function stop() {
    if (active) {
      active.textContent = "聞く";
      active = null;
      speech.cancel();
    }
  }
  function speaker(btn, phrase) {
    if (!speech || !window.SpeechSynthesisUtterance) return;
    btn.hidden = false;
    btn.onclick = () => {
      const self = active === btn;
      stop();
      if (self) return;
      const utter = new SpeechSynthesisUtterance(phrase.textContent);
      utter.lang = phrase.lang === "ko" ? "ko-KR" : "en-US";
      utter.rate = 0.87;
      const voices = speech.getVoices();
      const voice = voices.find(v => v.lang.replace("_","-")===utter.lang) ||
        voices.find(v => v.lang.startsWith(phrase.lang));
      const unavailable = () => {
        btn.textContent = "音声なし";
        btn.disabled = true;
        const note = make("small","この端末で音声を再生できません。","audio-error");
        note.setAttribute("role","status");
        btn.after(note);
      };
      if (!voice && voices.length) return unavailable();
      if (voice) utter.voice = voice;
      active = btn;
      btn.textContent = "停止";
      utter.onend = () => {
        if (active===btn) { active=null; btn.textContent="聞く"; }
      };
      utter.onerror = () => {
        if (active===btn) {active=null; unavailable();}
      };
      speech.speak(utter);
    };
  }
  window.addEventListener("pagehide",stop);
  document.querySelectorAll(".phrase").forEach(el=>speaker(one("button",el), one("[lang]",el)));
  function toggle(root, change) {
    if (!root) return;
    root.hidden=false;
    root.querySelectorAll("button").forEach(btn=>btn.onclick=()=>{
      if (btn.getAttribute("aria-pressed")==="true") return;
      stop();
      root.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
      change(btn);
    });
  }
  document.querySelectorAll(".dialogue li").forEach(row=>{
    const show=make("button","答えを見る","show-line");
    show.hidden=true;
    show.onclick=()=>{
      stop();
      const hidden=one(".phrase",row).hidden;
      row.querySelectorAll(".phrase").forEach(p=>p.hidden=!hidden);
      show.textContent=hidden?"隠す":"答えを見る";
      show.setAttribute("aria-expanded",String(hidden));
    };
    row.append(show);
  });
  toggle(one(".tools .toggle"),btn=>{
    const show=btn.dataset.show;
    document.querySelectorAll(".show-line").forEach(b=>{
      b.hidden=show!=="ja"; b.textContent="答えを見る"; b.setAttribute("aria-expanded","false");
    });
    if (show==="en" || show==="ko") one('[data-lang="'+show+'"]').click();
    document.querySelectorAll(".phrase").forEach(p=>p.hidden=show!=="both" && p.dataset.code!==show);
  });
  const search=one(".search");
  if(search) {
    search.hidden=false;
    const field=one("input",search), found=one("#found");
    const normalize=s=>s.normalize("NFKC").toLowerCase().replace(/[\s.,、。?!’']/g,"");
    const rows=Array.from(document.querySelectorAll(".scene"), a=>[a,normalize(a.textContent+a.dataset.text)]);
    field.oninput=()=>{
      const q=normalize(field.value);
      let count=0;
      for(const [a,key] of rows) {
        a.hidden=!key.includes(q);
        if(!a.hidden) count++;
      }
      found.hidden=!q;
      found.textContent=count ? count+"件の会話" : "一致する会話がありません。短い言葉で試してください。";
    };
    field.oninput();
  }
  const root=one(".drill");
  if(!root)return;
  const all=JSON.parse(root.dataset.questions), box=one(".challenge",root), count=one(".count",root);
  let round={};
  const progress=all.some(q=>q.english) ? new Map() : null;
  let lang="ko", queue=all, index=0, missed=[], picked=null;
  const home=!!one(".opening");
  const subject=()=>lang==="en"?"english":"korean";
  const label=()=>lang==="en"?"英語":"韓国語";
  const planUrl=()=>"/premium/?app="+subject();
  function updatePlanLinks(){
    if(home)return;
    for(const link of document.querySelectorAll(".sf-nav a[href^='/premium/'], .sf-links a[href^='/premium/']")){
      link.href=planUrl();
      link.textContent=label()+"の料金";
    }
  }
  function updateOffer(){
    const links=one(".study-links",box);
    if(!links)return;
    const access=window.AKTAccess;
    const offer=one(".study-offer",links);
    if(!access || access.has(subject()) || access.uncertain(subject())){
      offer?.remove();
      return;
    }
    if(offer)return;
    const benefit=lang==="en"?"テーマ別に英語を練習":"韓国語の上級単語・表現を練習";
    const link=make("a","","study-offer");
    link.append(make("span",benefit),make("span","個別プランを見る（月額480円・税込）"));
    link.href=planUrl();
    links.append(link);
  }
  window.addEventListener("akt-access",updateOffer);
  updatePlanLinks();
  toggle(one(".drilltop .toggle"),btn=>{
    // Different prompts must not share selected answers or retry queues.
    if(progress){
      progress.set(lang,{queue,index,missed,picked,round});
      ({queue,index,missed,picked,round}=progress.get(btn.dataset.lang) ||
        {queue:all,index:0,missed:[],picked:null,round:{}});
    }
    lang=btn.dataset.lang;
    updatePlanLinks();
    if(index===queue.length) {queue=all;index=0;missed=[];picked=null;}
    render();
  });
  function render(focus=false) {
    stop();
    box.replaceChildren();
    const entry=queue[index];
    const q=lang==="en" && entry?.english ? {...entry,...entry.english} : entry;
    const title=make("h2",q ? q.prompt : queue.length+"問中 "+(queue.length-missed.length)+"問正解");
    title.tabIndex=-1;
    count.textContent=q ? (index+1)+" / "+queue.length : "結果";
    if(!q) {
      box.append(title,make("p",missed.length?"もう一度、言い方を選んでみましょう。":"今度はもう一つの言語でも挑戦してみましょう。"));
      const again=make("button",missed.length?"間違えた問題をやり直す":"もう一度練習する","next");
      again.onclick=()=>{queue=missed.length?missed:all; missed=[];index=0;picked=null;render(true);};
      const links=make("div","","study-links");
      const basic=make("a",label()+"の基本単語を無料で練習する →");
      basic.href="/"+subject()+"/";
      links.append(basic);
      box.append(again,links);
      updateOffer();
      if(focus)title.focus();
      return;
    }
    box.append(title);
    q.options.forEach((row,i)=>{
      const b=make("button","","option");
      const label=make("span",row[lang==="ko"?1:2]);
      label.lang=lang;
      const key=make("span",String.fromCharCode(65+i),"letter");
      if(picked!==null){
        b.disabled=true;
        if(i===q.correct){b.classList.add("right");key.textContent="✓";}
        else if(i===picked){b.classList.add("wrong");key.textContent="×";}
      }
      b.append(key,label);
      b.onclick=async()=>{
        if(picked!==null)return;
        picked=i;
        if(i!==q.correct){
          missed.push(entry);
          await window.AKTRoundAds?.miss(round,queue.length>=5);
        }
        render(true);
      };
      box.append(b);
    });
    if(picked===null){
      if(focus)title.focus();
      return;
    }
    const ok=picked===q.correct;
    const result=make("div","","result");
    const reply=make("strong",ok?"正解！":"正解は "+String.fromCharCode(65+q.correct)+" です");
    result.tabIndex=-1; result.append(reply);
    if(!ok)result.append(make("p","選んだ表現の意味は「"+q.options[picked][0]+"」です。"));
    result.append(make("p",q.hint));
    const hear=make("button","聞く","listen");
    hear.hidden=true;
    hear.setAttribute("aria-label","正解を聞く");
    speaker(hear,one(".right [lang]",box));
    reply.after(hear);
    box.append(result);
    const actions=make("div","","actions");
    if(home) {
      const link=make("a",q.title+" ↗");
      link.href="/lessons/"+q.slug+"/";
      actions.append(link);
    }
    const next=make("button",index+1===queue.length?"結果を見る":"次の問題へ →","next");
    next.onclick=async()=>{
      if(next.disabled)return;
      next.disabled=true;
      if(index+1===queue.length)await window.AKTRoundAds?.finish(round);
      index++;picked=null;render(true);
    };
    actions.append(next);
    box.append(actions);
    if(focus)result.focus({preventScroll:true});
  }
  render();
  if(new URLSearchParams(location.search).get("lang")==="en") one('[data-show="en"]')?.click();
})();
