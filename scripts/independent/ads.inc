<aside id="ad-choice" hidden style="border-top:1px solid #bbcfc4;margin-top:36px;padding:18px 0;font-size:.9rem">
<strong>無料版の広告設定</strong>
<p>Googleの広告を許可すると、広告の配信・測定にCookieなどが使われます。許可しなくても無料で利用できます。<a href="/privacy/">詳しく見る</a></p>
<button type="button" data-choice="yes">広告を許可する</button> <button type="button" data-choice="no">許可しない</button>
</aside>
<script>
(async()=>{
  if(location.origin!=='https://kondate.akitosite.com'||location.search||location.hash)return;
  const response=await fetch('/pro/api/account',{cache:'no-store'});
  if(!response.ok||(await response.json()).name)return;
  const box=document.getElementById('ad-choice'), key='akt-ad-consent-v1';
  box.hidden=false;
  const current=localStorage.getItem(key);
  for(const button of box.querySelectorAll('button')){
    button.disabled=button.dataset.choice===current;
    button.style.cssText='padding:10px;margin:4px;border:1px solid #9ab7a6;border-radius:8px';
    button.onclick=()=>{localStorage.setItem(key,button.dataset.choice);location.reload()};
  }
  if(current!=='yes')return;
  const script=document.createElement('script');
  script.async=true;script.crossOrigin='anonymous';
  script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7692472736078099';
  document.head.append(script);
})().catch(()=>{});
</script>
