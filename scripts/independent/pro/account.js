'use strict';

window.KaradaAccount = (() => {
  const get = id => document.getElementById(id);
  let revision = 0;
  let pending = null;
  let writing = null;
  let conflict = false;
  let conflictStock = null;
  let startApp;
  let applyRemote;
  let canRefresh;
  let baseState;
  let refreshing = false;
  let cloudMode = false;

  async function request(route, method = 'GET', data) {
    const response = await fetch('/pro/api/' + route, {
      method, cache: 'no-store', credentials: 'same-origin',
      ...(data === undefined ? (route==='account'?{headers:{'X-Kondate-Open':'1'}}:{}) : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
    });
    const result = await response.json().catch(()=>null);
    if(!result || typeof result!=='object'){
      const message=route==='recovery/send-verification'
        ?'確認メールの送信結果を確認できませんでした。受信箱を確認し、届いていなければもう一度お試しください。'
        :'通信に失敗しました。時間をおいてもう一度お試しください。';
      throw Object.assign(new Error(message),{status:response.status});
    }
    if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
    return result;
  }

  function showAuth(account) {
    get('auth').hidden = false;
    get('appShell').hidden = true;
    if (account.mode === 'personal') return showPersonalAuth();
    if (account.mode === 'cloud') return showEmailAuth();
    get('authForm').hidden = !account.local && account.setupRequired;
    if (get('authForm').hidden) {
      get('authTitle').textContent = 'Macで初回登録してください';
      get('authHint').textContent = 'アカウントを作成したらこのページを再読み込みしてください。';
      return;
    }
    const setup = account.setupRequired;
    get('authTitle').textContent = setup ? 'アカウントを作成' : 'ログイン';
    get('authHint').textContent = setup ? 'MacとiPhoneで使うアカウントを1つ作成します。' : 'Macで作成した名前とパスワードを入力してください。';
    get('authSubmit').textContent = setup ? '作成して始める' : 'ログイン';
    get('authPassword').autocomplete = setup ? 'new-password' : 'current-password';
    get('authForm').onsubmit = async event => {
      event.preventDefault();
      get('authError').textContent = '';
      get('authSubmit').disabled = true;
      try {
        await request(setup ? 'setup' : 'login', 'POST', {
          name: get('authName').value,
          password: get('authPassword').value
        });
        get('authForm').reset();
        await open(await request('account'));
      } catch (error) {
        get('authError').textContent = error.status ? error.message : '接続を確認してください。';
      } finally {
        get('authSubmit').disabled = false;
      }
    };
  }

  async function deriveProof(email,password){
    const enc=new TextEncoder();
    const base=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,
      salt:enc.encode('kondate-login-v1:'+email.trim().toLowerCase())},base,256);
    return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
  }

  async function passwordFields(prefix){
    const email=get(prefix+'Email').value.trim().toLowerCase();
    const password=get(prefix+'Pass').value;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('メールアドレスを確認してください。');
    if(password.length<12 || password.length>128)throw Error('パスワードは12〜128文字で入力してください。');
    if(prefix!=='login' && password!==get(prefix+'Repeat').value)throw Error('パスワードが一致しません。');
    return {email,proof:await deriveProof(email,password)};
  }

  function bindForm(id,status,action){
    const form=get(id);
    form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector('button[type="submit"]');
      if(button.disabled)return;
      button.disabled=true;
      get(status).textContent='確認中…';
      try{await action(form);form.reset()}
      catch(error){get(status).textContent=error instanceof TypeError?'接続を確認して再度お試しください。':error.message}
      finally{button.disabled=false}
    };
  }

  function recoveryPage(){
    const match=location.hash.match(/^#(verify|reset)=([a-f0-9-]{72})$/);
    if(!match)return false;
    history.replaceState(null,'',location.pathname);
    const [,kind,token]=match;
    const verifying=kind==='verify';
    get('authTitle').textContent=verifying?'メールアドレスの確認':'パスワードの再設定';
    get('availability').hidden=true;
    get('authHint').textContent=verifying?'このアカウントでパスワードの再設定メールを受け取れるようにします。':'メールを受け取ったアドレスと、新しいパスワードを入力してください。変更すると全端末でログアウトします。';
    get('resetFields').hidden=verifying;
    get('resetFields').disabled=verifying;
    get('finishRecovery').hidden=false;
    get('finishButton').textContent=verifying?'このメールアドレスを確認する':'新しいパスワードを保存';
    get('backToLogin').hidden=false;
    bindForm('finishRecovery','finishNote',async()=>{
      const fields=verifying?{}:await passwordFields('reset');
      await request('recovery/'+kind,'POST',{token,...fields});
      get('finishRecovery').hidden=true;
      get('authHint').textContent=verifying?'メールアドレスを確認しました。今後はメールでパスワードを再設定できます。':'パスワードを変更しました。新しいパスワードでログインしてください。';
    });
    return true;
  }

  function configureRecovery(account){
    const available=account.mailReady && account.hasPassword;
    get('verifyPanel').hidden=!available;
    const shortcut=get('verifyShortcut');
    shortcut.hidden=!available||account.verified;
    shortcut.onclick=()=>{
      get('login-settings').open=true;
      get('verifyAddress').focus();
    };
    get('verificationState').textContent=account.verified?'確認済みです。パスワードを忘れたときにメールで再設定できます。':'登録したアドレスにAKTから確認メールを送ります。リンクはこのブラウザで開いてください。';
    get('verifyForm').hidden=Boolean(account.verified);
    if(available)bindForm('verifyForm','verifyNote',async()=>{
      const result=await request('recovery/send-verification','POST',{email:get('verifyAddress').value});
      get('verifyNote').textContent=result.message;
    });
  }
  function configurePassword(account){
    configureRecovery(account);
    const panel=get('login-settings');
    const update=exists=>{
      get('checkExisting').hidden=!exists;
      get('passwordLabel').textContent=exists?'パスワード・メールアドレスを変更':'メールアドレスとパスワードを登録';
    };
    update(account.hasPassword);
    if(account.membership && !account.name)get('membership').append(get('verifyShortcut'),panel);
    if(account.name && account.mailReady && account.hasPassword && !account.verified){
      const link=document.createElement('button');
      link.className='btn ghost';
      link.textContent='再設定用メールを確認する';
      link.style.marginBottom='12px';
      link.onclick=()=>{document.querySelector('.nav [data-view="profile"]').click();get('verifyShortcut').click()};
      get('view-today').prepend(link);
    }
    bindForm('savePassword','passwordNote',async()=>{
      const fields=await passwordFields('set');
      if(get('oldPass').value)fields.previous=await deriveProof(fields.email,get('oldPass').value);
      fields.backup=get('resetKey').value.trim();
      await request('password/set','POST',fields);
      get('passwordNote').textContent='保存しました。次回からメールアドレスとパスワードでログインできます。';
      update(true);
      configureRecovery(await request('account'));
      get('verifyAddress').value=fields.email;
      if(!get('verifyPanel').hidden && !get('verifyForm').hidden)get('verifyPanel').scrollIntoView({block:'center'});
    });
    if(location.hash==='#login-settings'){
      panel.open=true;
      requestAnimationFrame(()=>{
        if(account.name)document.querySelector('.nav [data-view="profile"]').click();
        panel.scrollIntoView({block:'start'});
      });
    }
  }

  function showPersonalAuth() {
    get('keyOption').hidden=false;
    get('keyOption').open=['#login-settings','#personalAuthForm'].includes(location.hash);
    get('passwordLogin').hidden=false;
    bindForm('passwordLogin','passwordError',async()=>{
      await request('password/login','POST',{...await passwordFields('login'),remember:get('keepPassword').checked});
      location.replace('/pro/');
    });
    const form = get('personalAuthForm');
    const input = get('ownerKey');
    const button = get('ownerLogin');
    const errorBox = get('ownerLoginError');
    get('authForm').hidden = true;
    get('emailAuthForm').hidden = true;
    form.hidden = false;
    get('authTitle').textContent = 'AKT献立 Pro';
    get('authHint').textContent = '食事・体重・筋トレ・冷蔵庫の記録をMacとiPhoneで同期します。';
    form.onsubmit = async event => {
      event.preventDefault();
      button.disabled = true;
      errorBox.textContent = '';
      try {
        await request('personal/login', 'POST', { key: input.value.trim(), remember:get('rememberLogin').checked });
        form.reset();
        await open(await request('account'));
      } catch (error) {
        errorBox.textContent = error.status ? error.message : '接続を確認してください。';
      } finally {
        button.disabled = false;
      }
    };
  }

  function showEmailAuth() {
    const form = get('emailAuthForm');
    const email = get('authEmail');
    const code = get('authCode');
    const submit = get('emailAuthSubmit');
    const edit = get('editEmail');
    const errorBox = get('emailAuthError');
    let sentTo = '';
    get('authForm').hidden = true;
    form.hidden = false;
    get('authTitle').textContent = 'メールで登録・ログイン';

    function setStep(address) {
      sentTo = address;
      const verifying = Boolean(address);
      email.readOnly = verifying;
      code.disabled = !verifying;
      code.required = verifying;
      code.value = '';
      get('authCodeField').hidden = !verifying;
      edit.hidden = !verifying;
      submit.textContent = verifying ? '確認して始める' : '確認コードを送る';
      get('authHint').textContent = verifying
        ? 'メールに届いた確認コードを入力してください。'
        : '初めての方も、登録済みの方もメールの確認コードで入れます。';
    }
    setStep('');
    edit.onclick = () => {
      setStep('');
      errorBox.textContent = '';
      email.focus();
    };
    form.onsubmit = async event => {
      event.preventDefault();
      submit.disabled = true;
      edit.disabled = true;
      errorBox.textContent = '';
      try {
        if (sentTo) {
          await request('email/verify', 'POST', { email: sentTo, code: code.value.trim() });
          form.reset();
          await open(await request('account'));
        } else {
          const address = email.value.trim().toLowerCase();
          await request('email/start', 'POST', { email: address });
          setStep(address);
          code.focus();
        }
      } catch (error) {
        errorBox.textContent = error.status ? error.message : '接続を確認してください。';
      } finally {
        submit.disabled = false;
        edit.disabled = false;
      }
    };
  }

  function showMembership(account) {
    const m=account.membership;
    get('availability').textContent=account.sales==='test' || m?.test ? 'テストモードです。実際の請求はありません。'
      : account.sales ? '月額480円（税込）・毎月自動更新' : '新規受付は現在停止中です。';
    get('join').hidden=Boolean(!account.sales || m || account.name);
    if(!get('join').hidden){
      const key='karada_'+btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
      get('newKey').value=key;
      get('copyKey').onclick=async()=>{
        try{await navigator.clipboard.writeText(key);get('joinNote').textContent='コピーしました。安全な場所に保存してください。'}
        catch{get('newKey').select();get('joinNote').textContent='選択したキーをコピーしてください。'}
      };
      bindForm('signupForm','joinNote',async()=>{
        await request('register','POST',{key,remember:get('rememberSignup').checked,...await passwordFields('signup')});
        window.dispatchEvent(new CustomEvent('akt:count',{detail:'register'}));
        location.replace('/pro/');
      });
      if(location.hash==='#join')get('join').open=true;
    }
    if(!m)return;
    const panel=get('membership');
    panel.hidden=false;
    if(m.active)get('testBilling').before(panel);
    get('memberTitle').textContent=m.test?'Pro 契約テスト（請求なし）':'Pro 契約管理';
    get('memberStatus').textContent=!m.available?'契約先に接続できません。運営者にお問い合わせください。':
      m.active?(m.cancelPending?'解約予約済み・利用期限 ':'契約中・次回更新予定 ')+new Date(m.until*1000).toLocaleDateString('ja-JP'):
      m.state==='refunded'?'今期分は全額返金され、Proの利用は停止中です。'+(m.cancelPending?'解約予約済みです。':'自動更新は停止していません。「支払い方法・解約」で確認してください。'):
      ['none','new'].includes(m.state)?'現在、有効な契約はありません。':'お支払い状況をご確認ください。';
    get('offer').hidden=!account.sales || !m.available || !['none','new'].includes(m.state);
    get('manage').hidden=get('recheck').hidden=!m.customer || !m.available;
    if(account.awaitingBilling){
      get('offer').hidden=true;
      get('recheck').hidden=false;
      get('memberStatus').textContent='決済結果を確認中です。再度申し込まず、「契約状況を更新」を押してください。';
    }
    get('memberLogout').hidden=m.active;
    get('memberLogout').onclick=()=>get('logout').click();
    async function visit(action,button){
      button.disabled=true;
      try{
        if(m.active && !await flush())return;
        const result=await request('membership/'+action,'POST');
        if(action==='refresh'){
          const current=account.awaitingBilling && (await request('account')).membership;
          if(account.awaitingBilling && !current?.active && current?.state!=='refunded'){
            get('memberStatus').textContent='契約の反映を待っています。時間をおいて再度更新してください。';
            return;
          }
          location.replace('/pro/');return
        }
        const target=new URL(result.url);
        if(target.origin!==(action==='checkout'?'https://checkout.stripe.com':'https://billing.stripe.com'))throw Error('決済先を確認できません。');
        if(action==='checkout'&&!m.test)window.dispatchEvent(new CustomEvent('akt:count',{detail:'checkout'}));
        location.assign(target.href);
      }catch(e){get('memberStatus').textContent=e.message}
      finally{button.disabled=false}
    }
    for(const [id,action] of [['subscribe','checkout'],['manage','portal'],['recheck','refresh']]){
      get(id).onclick=()=>visit(action,get(id));
    }
  }

  async function open(account) {
    const returning=new URLSearchParams(location.search).has('billing');
    if(account.membership && returning){
      const success=new URLSearchParams(location.search).get('billing')==='success';
      try{
        await request('membership/refresh','POST');
        account=await request('account');
        if(success&&account.membership?.active&&!account.membership.test)window.dispatchEvent(new CustomEvent('akt:count',{detail:'active_return'}));
        account.awaitingBilling=success&&!account.membership?.active&&account.membership?.state!=='refunded';
      }catch{account.awaitingBilling=true}
      if(!account.awaitingBilling)history.replaceState(null,'',location.pathname);
    }
    get('forgot').hidden=Boolean(account.name||account.membership);
    get('forgotForm').hidden=!account.mailReady;
    get('forgotHelp').textContent=account.mailReady
      ?'事前に受信確認を済ませたメールアドレスを入力してください。未確認の方は復旧キーでログインできます。'
      :'メール送信の準備中です。下の「ログインキー・復旧キーを使う」でログインし、からだ設定でパスワードを変更してください。';
    if(!get('forgot').hidden){
      get('forgot').open=location.hash==='#forgot';
      bindForm('forgotForm','forgotNote',async()=>{
        const result=await request('recovery/request','POST',{email:get('forgotEmail').value});
        get('forgotNote').textContent=result.message;
      });
    }
    showMembership(account);
    if(account.name || account.membership){
      get('passwordLogin').hidden=true;
      get('keyOption').hidden=true;
      configurePassword(account);
    }
    if(account.membership && !account.name){
      get('auth').hidden=false;
      get('appShell').hidden=true;
      get('personalAuthForm').hidden=true;
      get('authHint').textContent='ログイン済みです。契約の確認と管理ができます。';
      return;
    }
    cloudMode = account.mode === 'cloud' || account.mode === 'personal';
    if (!account.name) return showAuth(account);
    const result = await request('state');
    revision = result.revision;
    get('ownerName').textContent = account.name;
    const pref=get('rememberDevice');
    pref.checked=Boolean(account.remembered);
    pref.onchange=async()=>{
      pref.disabled=true;
      const wanted=pref.checked;
      const note=get('deviceStatus');
      note.textContent='設定を保存しています…';
      try{
        const result=await request('session','POST',{remember:wanted});
        pref.checked=result.remembered;
        note.textContent=result.remembered?'この端末のログインを維持します。':'7日間のログインに戻しました。';
      }catch(error){
        pref.checked=!wanted;
        note.textContent=error.status?error.message:'接続を確認してもう一度お試しください。';
      }finally{pref.disabled=false}
    };
    get('iphoneSetup').hidden = cloudMode;
    if (cloudMode) {
      get('storageHint').textContent = account.mode === 'personal'
        ? '記録は個人アカウントに保存されます。MacとiPhoneで同期できます。'
        : '記録はアカウントに保存されます。同じメールアドレスで別の端末から利用できます。';
      get('saveStatus').textContent = 'アカウントに保存';
    }
    get('auth').hidden = true;
    get('appShell').hidden = false;
    const { data, importLegacy } = startApp(result.data, account.local);
    baseState = structuredClone(result.data ?? data);
    if (importLegacy) save(data);
    get('importRecords').hidden = !cloudMode || result.revision !== 0;
    if (account.iphoneUrl) {
      const link = get('iphoneUrl');
      link.href = account.iphoneUrl;
      link.textContent = account.iphoneUrl;
      get('iphoneUrlRow').hidden = false;
      get('iphoneSetupHint').hidden = true;
    }
    if (account.membership && returning) document.querySelector('.nav [data-view="profile"]').click();
    if (account.billingEnabled) {
      get('testBilling').hidden = false;
      loadBilling();
      if (new URLSearchParams(location.search).has('billing')) {
        history.replaceState(null, '', location.pathname);
        document.querySelector('.nav [data-view="profile"]').click();
      }
    }
  }

  async function refresh() {
    if (!baseState || refreshing || writing || pending || document.hidden || !canRefresh()) return;
    refreshing = true;
    try {
      const latest = await request('state');
      if (latest.revision > revision) await finishQuantityEdit();
      if (latest.revision > revision && !writing && !pending && canRefresh()) {
        revision = latest.revision;
        baseState = structuredClone(latest.data);
        applyRemote(latest.data);
        get('saveStatus').textContent = '最新データに同期済み';
      }
    } catch {
      // Saves report connection errors and retain the pending edit.
    } finally {
      refreshing = false;
    }
  }

  async function loadBilling() {
    try {
      const result = await request('billing');
      const statuses = {
        active:'契約中', trialing:'トライアル中', incomplete:'決済待ち', past_due:'支払い遅延',
        unpaid:'未払い', paused:'停止中', incomplete_expired:'決済期限切れ', canceled:'解約済み'
      };
      const amount = Intl.NumberFormat('ja-JP').format(result.yen);
      get('billingNote').textContent = `月額 ${amount}円（テスト） · ${statuses[result.status] ?? '契約なし'}`
        + (result.cancelAtPeriodEnd ? ' · 期間終了時に解約予定' : '');
      get('testCheckout').hidden = Boolean(result.status);
      get('testPortal').hidden = !result.status;
    } catch (error) {
      get('billingNote').textContent = error.status ? error.message : '決済情報を取得できませんでした。';
    }
  }

  async function goToStripe(action, button) {
    button.disabled = true;
    try {
      if (!await flush()) return;
      const { url } = await request('billing/' + action, 'POST');
      const target = new URL(url);
      if (target.protocol !== 'https:' || !['checkout.stripe.com', 'billing.stripe.com'].includes(target.hostname)) {
        throw new Error('決済ページのURLを確認できませんでした。');
      }
      location.assign(url);
    } catch (error) {
      get('billingNote').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  // A 409 can arrive between keystrokes. Replacing the inventory DOM dispatches
  // change inconsistently across browsers. Wait for the real commit or Escape,
  // then merge the newest pending snapshot, including edits made during the GET.
  async function finishQuantityEdit() {
    while (document.activeElement?.matches('#inventoryBody [data-qty]')) {
      await new Promise(resolve => {
        document.activeElement.addEventListener('blur', () => setTimeout(resolve, 0), {once:true});
      });
    }
  }

  function renderSyncWarning() {
    const lines = ['未保存 · ' + get('saveStatus').textContent];
    if (conflictStock) {
      for (const item of pending.inventory) {
        const saved = conflictStock.get(item.id);
        if (!saved || item.qty === saved.before || item.qty === saved.qty) continue;
        const remote = saved.qty == null ? '削除済み' : saved.qty + saved.unit;
        lines.push(item.name + '　入力 ' + item.qty + item.unit + ' ／ 保存済み ' + remote);
      }
    }
    get('syncReason').textContent = lines.join('\n');
  }

  function flush() {
    if (writing) return writing;
    if (conflict) return Promise.resolve(false);
    writing = (async () => {
      let retries = 0;
      while (pending) {
        const data = pending;
        try {
          const result = await request('state', 'PUT', { revision, data });
          revision = result.revision;
          baseState = data;
          if (pending === data) pending = null;
        } catch (error) {
          conflictStock = null;
          if (error.status === 409 && retries < 3) {
            retries += 1;
            try {
              const latest = await request('state');
              await finishQuantityEdit();
              const merged = KaradaSync.merge(baseState, pending, latest.data);
              if (!merged) {
                // Keep only remote changes. Local quantities can still change while saving is blocked.
                const remote = new Map(latest.data.inventory.map(row => [row.id, row]));
                conflictStock = new Map();
                for (const before of baseState.inventory) {
                  const other = remote.get(before.id);
                  if (other?.qty !== before.qty) {
                    conflictStock.set(before.id, { before: before.qty, qty: other?.qty, unit: other?.unit });
                  }
                }
              } else {
                revision = latest.revision;
                baseState = latest.data;
                pending = merged;
                applyRemote(merged);
                continue;
              }
            } catch (readError) {
              error = readError;
            }
          }
          conflict = error.status === 409 || error.status === 401;
          get('saveStatus').textContent = error.status === 401
            ? 'ログイン期限が切れました。再読み込みしてログインしてください。'
            : error.status === 409
              ? 'ほかの端末で同じ項目が更新されました。入力を控え、最新データを取り込んでから再入力してください。'
              : error.status ? error.message : '保存できませんでした。接続を確認して再試行してください。';
          renderSyncWarning();
          get('syncAction').textContent=conflict?'最新データを取り込む':'保存を再試行';
          get('syncAction').onclick=()=>conflict?get('syncReload').click():flush();
          get('syncWarning').hidden=false;
          get('saveRetry').hidden = conflict;
          get('syncReload').hidden = !conflict;
          return false;
        }
      }
      get('saveStatus').textContent = cloudMode ? 'アカウントに保存済み' : 'Macに保存済み';
      get('syncWarning').hidden=true;
      get('saveRetry').hidden = true;
      return true;
    })().finally(() => { writing = null; });
    return writing;
  }

  async function downloadRecords() {
    const status = get('backupStatus');
    try {
      if (!await flush()) throw new Error('未保存の変更を解決してから書き出してください。');
      const latest = await request('state');
      const text = KaradaBackup.stringify(latest.data ?? baseState);
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'akt-karada-' + KaradaPhase.today() + '.json';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status.textContent = '記録ファイルをダウンロードしました。';
    } catch (error) {
      status.textContent = error.message;
    }
  }

  async function importRecords(event) {
    event.preventDefault();
    const status = get('backupStatus');
    const button = get('importSubmit');
    const file = get('recordFile').files[0];
    if (!cloudMode || !file || pending || writing || revision !== 0) {
      status.textContent = '保存済みの記録がないアカウントに取り込めます。';
      return;
    }
    if (file.size > KaradaBackup.maxBytes) {
      status.textContent = 'このファイルは取り込めるサイズを超えています。';
      return;
    }
    button.disabled = true;
    try {
      const data = KaradaBackup.parse(await file.text());
      const saved = await request('state', 'PUT', { revision: 0, data });
      revision = saved.revision;
      baseState = data;
      applyRemote(data);
      event.target.reset();
      event.target.hidden = true;
      status.textContent = 'Mac版の記録を取り込みました。';
    } catch (error) {
      status.textContent = error.status === 409 ? 'このアカウントにはすでに記録があります。' : error.message;
    } finally {
      button.disabled = false;
    }
  }

  function save(data) {
    pending = structuredClone(data);
    if (conflictStock) renderSyncWarning();
    if (!conflict) get('saveStatus').textContent = '保存中…';
    return flush();
  }

  async function init({ start, update, clean }) {
    window.addEventListener('hashchange',()=>{
      if(/^#(?:verify|reset)=[a-f0-9-]{72}$/.test(location.hash))location.reload();
      else if(location.hash==='#forgot'&&!get('forgot').hidden)get('forgot').open=true;
    });
    if(recoveryPage())return;
    startApp = start;
    applyRemote = update;
    canRefresh = clean;
    get('exportRecords').onclick = downloadRecords;
    get('importRecords').onsubmit = importRecords;
    get('saveRetry').onclick = flush;
    get('syncReload').onclick = () => {
      if (window.confirm('この画面の未保存の変更を破棄して、最新データを取り込みますか？')) {
        pending = null;
        location.reload();
      }
    };
    get('testCheckout').onclick = event => goToStripe('checkout', event.currentTarget);
    get('testPortal').onclick = event => goToStripe('portal', event.currentTarget);
    get('logout').onclick = async () => {
      if (!await flush()) return;
      try {
        await request('logout', 'POST');
        location.reload();
      } catch {
        get('saveStatus').textContent = 'ログアウトできませんでした。接続を確認してください。';
      }
    };
    window.addEventListener('beforeunload', event => {
      if (pending) event.preventDefault();
    });
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    setInterval(refresh, 10_000);
    const loopback = ['localhost', '127.0.0.1'].includes(location.hostname);
    if (!loopback && location.protocol !== 'https:') {
      get('authHint').textContent = 'MacのローカルURLか、設定したiPhone用のHTTPSアドレスを開いてください。';
      return;
    }
    try {
      await open(await request('account'));
    } catch (error) {
      get('authHint').textContent = error.status ? error.message : 'AKTからだのサーバーに接続できません。接続先を確認してください。';
    }
  }

  return { init, save };
})();
