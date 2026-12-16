const mailReady=env=>/^re_[A-Za-z0-9_-]{15,}$/.test(env.KONDATE_RESEND_KEY??'');
const recoveryNotice='確認済みの登録アドレスに該当する場合は、再設定リンクを送信します。15分以内に開いてください。';
async function requestRecovery(origin,env,request,user,input,verify,ctx,reply,fail){
  if(!mailReady(env))return fail(503,'メール送信の準備中です。ログインキーも利用できます。');
  if(verify&&!user)return fail(401,'ログインしてください。');
  const email=typeof input?.email==='string'?input.email.trim().toLowerCase():'';
  if(email.length>254||!/^[-a-z0-9_+.]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))return fail(400,'メールアドレスを確認してください。');
  const db=env.DB, emailHash=await hash('kondate-email-v1:'+email);
  const purpose=verify?'verify':'reset';
  const count=async who=>(await db.prepare('INSERT INTO signup_limits VALUES (?,1,unixepoch()+900) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits')
    .bind(await hash('mail:'+purpose+':'+who)).first()).hits;
  const generic=()=>reply(200,{message:recoveryNotice});
  await db.prepare('DELETE FROM signup_limits WHERE expires<=unixepoch()').run();
  if(await count(request.headers.get('CF-Connecting-IP')||'local')>15||await count(emailHash)>3)
    return verify?fail(429,'15分ほど待って再度お試しください。'):generic();
  const send=async()=>{
    const row=await db.prepare('SELECT c.member_id,c.salt FROM login_credentials c WHERE c.email_hash=? AND '+(verify?'c.member_id=?':'EXISTS(SELECT 1 FROM verified_recovery v WHERE v.member_id=c.member_id AND v.email_hash=c.email_hash)'))
      .bind(emailHash,...(verify?[user.id]:[])).first();
    if(!row)return false;
    const token=crypto.randomUUID()+crypto.randomUUID(),digest=await hash(token);
    await db.batch([
      db.prepare('DELETE FROM recovery_links WHERE expires<=unixepoch()'),
      db.prepare('INSERT INTO recovery_links VALUES (?,?,?,?,?,unixepoch()+900)').bind(digest,row.member_id,emailHash,row.salt,purpose)
    ]);
    const link=origin+'/pro/#'+purpose+'='+token;
    const title=verify?'再設定用メールアドレスの確認':'パスワードの再設定';
    const instruction=verify?'このメールを申請した端末で、ログインしたままリンクを開いて確認してください。':'リンクを開いて新しいパスワードを設定してください。';
    const notice='リンクは15分間有効で、一度だけ使用できます。心当たりがなければリンクを開かず破棄してください。';
    try{
      const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'manual',
        headers:{'User-Agent':'AKT-Kondate/1.0',Authorization:'Bearer '+env.KONDATE_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'kondate-'+digest},
        body:JSON.stringify({from:'AKT <account@mail.kondate.akitosite.com>',to:[email],subject:'【AKT献立】'+title,
          text:[instruction,link,notice].join('\n\n'),html:'<h2>AKT献立 Pro</h2><p>'+instruction+'</p><p><a href="'+link+'">'+title+'</a></p><p>'+notice+'</p>'})});
      if(!response.ok){
        const details=await response.json().catch(()=>null);
        const reason=/^[a-z_]{1,50}$/.test(details?.name||'')?details.name:'rejected';
        throw Object.assign(Error('delivery'),{code:response.status+'_'+reason});
      }
      return true;
    }catch(error){
      await db.prepare('DELETE FROM recovery_links WHERE token_hash=?').bind(digest).run();
      throw Object.assign(Error('delivery'),{code:error.code||(error instanceof TypeError?'fetch_type':'fetch_failed')});
    }
  };
  if(!verify){
    const job=send().catch(()=>console.error('kondate_reset_delivery_failed'));
    if(ctx?.waitUntil)ctx.waitUntil(job);else await job;
    return generic();
  }
  try{
    if(!await send())return fail(400,'このアカウントに登録したメールアドレスを入力してください。');
    return reply(200,{message:'AKTから確認メールを送りました。15分以内にこのブラウザでリンクを開いてください。'});
  }catch(error){
    const code=/^(?:\d{3}_[a-z_]+|fetch_type|fetch_failed)$/.test(error.code)?error.code:'storage';
    return reply(424,{error:'確認メールを送れませんでした。時間をおいてもう一度お試しください。',code});
  }
}
async function consumeRecovery(db,user,input,verify,reply,fail){
  const invalid=()=>fail(400,'リンクが無効か期限切れです。メールを再度リクエストしてください。');
  if(typeof input?.token!=='string'||!/^[a-f0-9-]{72}$/.test(input.token))return invalid();
  const digest=await hash(input.token);
  const row=await db.prepare('SELECT r.member_id,r.email_hash,r.credential_salt FROM recovery_links r JOIN login_credentials c ON c.member_id=r.member_id AND c.salt=r.credential_salt AND c.email_hash=r.email_hash WHERE token_hash=? AND purpose=? AND expires>unixepoch()').bind(digest,verify?'verify':'reset').first();
  if(!row)return invalid();
  if(verify){
    if(user?.id!==row.member_id)return fail(403,'確認を申し込んだブラウザでログインしてから、メールのリンクを開き直してください。');
    const result=await db.batch([
      db.prepare("INSERT OR REPLACE INTO verified_recovery SELECT member_id,email_hash FROM recovery_links WHERE token_hash=? AND purpose='verify' AND expires>unixepoch()").bind(digest),
      db.prepare("DELETE FROM recovery_links WHERE member_id=? AND purpose='verify'").bind(row.member_id)
    ]);
    return result[0].meta.changes?reply(200,{}):invalid();
  }
  const info=await credentials(input);
  if(!info||info.emailHash!==row.email_hash)return invalid();
  // Changing the salt consumes all links via the trigger. Only one concurrent update can win.
  const result=await db.batch([
    db.prepare("UPDATE login_credentials SET salt=?,verifier=? WHERE member_id=? AND salt=? AND EXISTS(SELECT 1 FROM recovery_links WHERE token_hash=? AND purpose='reset' AND expires>unixepoch()) AND EXISTS(SELECT 1 FROM verified_recovery WHERE member_id=? AND email_hash=?)")
      .bind(info.salt,info.verifier,row.member_id,row.credential_salt,digest,row.member_id,row.email_hash),
    db.prepare('DELETE FROM sessions WHERE member_id=? AND EXISTS(SELECT 1 FROM login_credentials WHERE member_id=? AND salt=?)').bind(row.member_id,row.member_id,info.salt)
  ]);
  return result[0].meta.changes?reply(200,{}):invalid();
}
