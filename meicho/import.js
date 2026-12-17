(() => {
  const byId=id=>document.getElementById(id);
  const file=byId("oldRecord"),status=byId("importInfo"),confirm=byId("applyRecord");
  const summary=s=>(s?.total||0)+"問（正解"+(s?.correct||0)+"問）";
  let preview;
  function number(n,max=1000000000){
    if(!Number.isSafeInteger(n)||n<0||n>max)throw Error("invalid count");
    return n;
  }
  function decode(raw){
    const {type,record:r}=JSON.parse(raw);
    if(type!=="akt-books-1"||!r?.cards||typeof r.cards!=="object"||Array.isArray(r.cards))throw Error();
    const total=number(r.total),correct=number(r.correct,total);
    const cards={};
    let seen=0,right=0;
    for(const [id,c] of Object.entries(r.cards)){
      if(!/^(0|[1-9]\d{0,2})$/.test(id))throw Error();
      cards[id]={b:number(c.b,6),s:number(c.s,total),c:number(c.c,c.s),d:number(c.d,8640000000000000)};
      seen+=c.s;right+=c.c;
    }
    if(seen>total||right>correct||seen-right>total-correct)throw Error();
    return {total,correct,cards,best:number(r.best||0),xp:number(r.xp||0),dayStreak:number(r.dayStreak||0),
      lastDay:typeof r.lastDay==="string"&&/^\d{4}-\d{1,2}-\d{1,2}$/.test(r.lastDay)?r.lastDay:null};
  }
  // Keep the current schedule for overlapping books. Merge counters by
  // high-water marks, never by adding two possibly overlapping histories.
  function merge(current,old){
    if(!current)return old;
    const cards={...old.cards};
    for(const [id,c] of Object.entries(current.cards)){
      const incoming=cards[id];
      cards[id]=!incoming||c.s>=incoming.s?c:{...c,s:incoming.s,c:Math.max(c.c,incoming.c)};
    }
    const values=Object.values(cards);
    const correct=Math.max(current.correct,old.correct,values.reduce((n,c)=>n+c.c,0));
    const total=Math.max(current.total,old.total,correct+values.reduce((n,c)=>n+c.s-c.c,0));
    return {...current,total,correct,cards,xp:Math.max(current.xp||0,old.xp),best:Math.max(current.best||0,old.best)};
  }
  file.onchange=async()=>{
    preview=null;confirm.hidden=true;status.textContent="";
    const selected=file.files[0];
    if(!selected)return;
    try{
      if(selected.size>1024*1024)throw Error();
      const incoming=decode(await selected.text()),current=await AKTBooks.read();
      if(file.files[0]!==selected)return;
      const next=merge(current,incoming);
      preview={before:JSON.stringify(current),next};
      status.textContent="今の記録　"+summary(current)+"\n旧記録　　"+summary(incoming)+"\n取り込み後 "+summary(next)+
        "\n"+(bookMember()?"契約中は回答数の制限がありません。":"無料枠は残り"+Math.max(0,FREE_ANSWERS-next.total)+"問です。");
      confirm.hidden=false;
    }catch{status.textContent="ファイルを読み込めません。旧サイトで保存したAKT-meicho.jsonを選び直してください。";}
  };
  confirm.onclick=async()=>{
    if(!preview||confirm.disabled)return;
    file.disabled=confirm.disabled=true;
    try{
      const result=await AKTBooks.update(current=>JSON.stringify(current)===preview.before?preview.next:null);
      if(!result.saved)throw Error();
      Object.assign(st,result.record,{cats:st.cats});
      renderHome();
      status.textContent="引き継ぎました。累計"+summary(st)+"。旧サイトの記録も残っています。";
    }catch{status.textContent="引き継ぎを中止しました。別のタブでの変更や空き容量を確認し、ファイルを選び直してください。";}
    finally{preview=null;file.value="";confirm.hidden=true;confirm.disabled=file.disabled=false;}
  };
  function showImport(){if(location.hash==="#import"){byId("import").open=true;byId("import").scrollIntoView();}}
  window.addEventListener("hashchange",showImport);showImport();
})();
