const primaryOrigin = 'https://aktkondate.com';
const hash = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))), b=>b.toString(16).padStart(2,'0')).join('');
const eligible = "(plan='owner' OR (plan='pro' AND paid_until>unixepoch()))";
const session = '__Host-kondate';
const sessionAge = remember => (remember ? 90 : 7) * 86400;
const makeToken = remember => (remember ? 'r' : '') + crypto.randomUUID() + crypto.randomUUID();
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = url.origin === 'https://kondate.akitosite.com' ? url.origin : primaryOrigin;
    const headers = new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
    const reply = (status, data) => Response.json(data,{status,headers});
    const fail = (status,error) => reply(status,{error});
    const cookie = (value,age) => headers.set('Set-Cookie',session+'='+value+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age);
    const config=paymentConfig(env);
    const notification=request.method==='POST' && url.pathname==='/pro/api/stripe/webhook';
    if(url.origin !== origin || (!notification && request.method !== 'GET' && request.headers.get('Origin') !== origin))
      return fail(403,new URL(origin).hostname+' から操作してください。');
    const route = request.method+' '+url.pathname;
    try {
      const db = env.DB;
      if(route==="GET /pro/api/account"&&config?.sales&&request.headers.has("X-AKT-Readiness") && Date.now()<1797570760000 &&
         await hash(request.headers.get("X-AKT-Probe")||"")==="5cc6bb5fba94ecbb1ad424945a9a21da38e6a3ba374bf14025381142a4df33be"){
        const call=path=>stripeCall(config,path);
        const ok=await checkSalesRead(request.headers.get("X-AKT-Readiness"),call,config.price);
        return reply(200,{available:ok});
      }
      if(notification)return await webhook(request,env,config,reply,fail);
      const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-kondate=(r?[a-f0-9-]{72})(?:;|$)/)?.[1];
      const digest = token ? await hash(token) : null;
      if(route === 'POST /pro/api/logout'){
        if(digest) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(digest).run();
        cookie('',0);
        return reply(200,{});
      }
      const body = async max => {
        if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json' || !request.body) return null;
        const decoder=new TextDecoder();
        let size=0, text='';
        for await(const chunk of request.body){
          if((size+=chunk.length)>max) return null;
          text+=decoder.decode(chunk,{stream:true});
        }
        try {return JSON.parse(text+decoder.decode())}catch{return null}
      };
      const signup=route==='POST /pro/api/register';
      const passwordLogin=route==='POST /pro/api/password/login';
      if(signup || passwordLogin || route==='POST /pro/api/personal/login'){
        const input=await body(2048);
        const key=input?.key;
        const keep=input?.remember===true;
        if(!passwordLogin && (typeof key!=='string'||!/^karada_[a-zA-Z0-9_-]{43}$/.test(key)))return fail(401,'ログインキーを確認してください。');
        const keyHash=passwordLogin?null:await hash(key);
        let user;
        if(passwordLogin){
          const info=await credentials(input);
          if(!info)return fail(400,'メールアドレスとパスワードを確認してください。');
          if(await throttle(db,request,info.emailHash))return fail(429,'しばらく待ってから再度お試しください。');
          const row=await db.prepare('SELECT member_id,salt,verifier FROM login_credentials WHERE email_hash=?').bind(info.emailHash).first();
          if(!await verifyProof(row,input.proof))return fail(401,'メールアドレスとパスワードを確認してください。');
          user={id:row.member_id};
        }else if(signup){
          if(!config?.sales || digest && await db.prepare('SELECT 1 FROM sessions WHERE token_hash=? AND expires>unixepoch()').bind(digest).first())
            return fail(403,'受付状況またはログイン状態を確認してください。');
          const bucket=await hash((request.headers.get('CF-Connecting-IP')||'local')+':'+Math.floor(Date.now()/3600000));
          await db.prepare('DELETE FROM signup_limits WHERE expires<unixepoch()').run();
          const rate=await db.prepare('INSERT INTO signup_limits VALUES (?,1,unixepoch()+3600) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits').bind(bucket).first();
          if(rate.hits>10)return fail(429,'時間をおいて再度お試しください。');
          const info=await credentials(input);
          if((input.email!==undefined||input.proof!==undefined)&&!info)return fail(400,'登録内容をご確認ください。');
          if(info && await db.prepare('SELECT 1 FROM login_credentials WHERE email_hash=?').bind(info.emailHash).first())
            return fail(409,'このアドレスは登録できません。ログインするか別のアドレスを使用してください。');
          user={id:crypto.randomUUID()};
          await db.batch([
            db.prepare("INSERT INTO members(id,key_hash,plan) VALUES(?,?,'inactive')").bind(user.id,keyHash),
            db.prepare("INSERT INTO subscriptions(member_id,mode) VALUES(?,?)").bind(user.id,config.mode),
            ...(info?[insertLogin(db,user.id,info)]:[])
          ]);
        }else{
          user=await db.prepare('SELECT id FROM members WHERE key_hash=? AND ('+eligible+' OR EXISTS(SELECT 1 FROM subscriptions WHERE member_id=members.id))').bind(keyHash).first();
        }
        if(!user) return fail(401,'ログインキーを確認してください。');
        const value=makeToken(keep);
        await db.batch([db.prepare('DELETE FROM sessions WHERE expires<=unixepoch()'),
          db.prepare('INSERT INTO sessions VALUES (?,?,unixepoch()+?)').bind(await hash(value),user.id,sessionAge(keep))]);
        cookie(value,sessionAge(keep));
        return reply(200,{});
      }
      const user=digest && await db.prepare('SELECT id,plan,paid_until,EXISTS(SELECT 1 FROM login_credentials WHERE member_id=members.id) AS has_password,expires-unixepoch() AS remaining,'+eligible+' AS eligible FROM sessions JOIN members ON members.id=sessions.member_id WHERE token_hash=? AND expires>unixepoch()').bind(digest).first();
      if(route==='POST /pro/api/recovery/send-verification'||route==='POST /pro/api/recovery/request')
        return await requestRecovery(origin,env,request,user,await body(2048),route.endsWith('/send-verification'),ctx,reply,fail);
      if(route==='POST /pro/api/recovery/verify'||route==='POST /pro/api/recovery/reset')
        return await consumeRecovery(db,user,await body(2048),route.endsWith('/verify'),reply,fail);
      const remembered=Boolean(user && token.startsWith('r'));
      if(route==='POST /pro/api/password/set'){
        if(!user)return fail(401,'ログインしてください。');
        const input=await body(2048);
        const info=await credentials(input);
        if(!info)return fail(400,'メールアドレスとパスワードを確認してください。');
        if(await throttle(db,request,user.id))return fail(429,'しばらく待ってから再度お試しください。');
        const current=await db.prepare('SELECT * FROM login_credentials WHERE member_id=?').bind(user.id).first();
        if(current){
          const backup=typeof input.backup==='string' && /^karada_[a-zA-Z0-9_-]{43}$/.test(input.backup) &&
            await db.prepare('SELECT 1 FROM members WHERE id=? AND key_hash=?').bind(user.id,await hash(input.backup)).first();
          if(!backup && !(current.email_hash===info.emailHash && await verifyProof(current,input.previous)))
            return fail(403,'登録済みのメールアドレスと現在のパスワード、または復旧キーを確認してください。');
        }
        if(await db.prepare('SELECT 1 FROM login_credentials WHERE email_hash=? AND member_id<>?').bind(info.emailHash,user.id).first())
          return fail(409,'このアドレスは登録できません。');
        const write=current?db.prepare('UPDATE login_credentials SET email_hash=?,salt=?,verifier=? WHERE member_id=? AND verifier=?')
          .bind(info.emailHash,info.salt,info.verifier,user.id,current.verifier):insertLogin(db,user.id,info);
        const result=await db.batch(current?[write,db.prepare('DELETE FROM sessions WHERE member_id=? AND token_hash<>?').bind(user.id,digest)]:[write]);
        if(!result[0].meta.changes)return fail(409,'設定を更新してから再度お試しください。');
        return reply(200,{});
      }
      if(route==='POST /pro/api/session'){
        if(!user)return fail(401,'再ログインしてください。');
        const keep=(await body(128))?.remember;
        if(typeof keep!=='boolean')return fail(400,'設定を確認してください。');
        const value=makeToken(keep);
        const changed=await db.prepare('UPDATE sessions SET token_hash=?,expires=unixepoch()+? WHERE token_hash=? AND expires>unixepoch()')
          .bind(await hash(value),sessionAge(keep),digest).run();
        if(!changed.meta.changes)return fail(401,'再ログインしてください。');
        cookie(value,sessionAge(keep));
        return reply(200,{remembered:keep});
      }
      // Refresh only when opening Pro, never from the public pages or background sync.
      if(route==='GET /pro/api/account' && remembered && request.headers.get('X-Kondate-Open')==='1' && user.remaining<sessionAge(true)-86400){
        const changed=await db.prepare('UPDATE sessions SET expires=unixepoch()+? WHERE token_hash=? AND expires>unixepoch()')
          .bind(sessionAge(true),digest).run();
        if(changed.meta.changes)cookie(token,sessionAge(true));
      }
      const contract=user && user.plan!=='owner' && await db.prepare('SELECT mode,state,cancel_pending,customer FROM subscriptions WHERE member_id=?').bind(user.id).first();
      const matched=contract && contract.mode===config?.mode;
      const access=Boolean(user?.eligible && (!contract || matched));
      if(route==='GET /pro/api/account')return reply(200,{
        mode:'personal',remembered,mailReady:mailReady(env),
        verified:Boolean(user?.has_password && await db.prepare('SELECT 1 FROM verified_recovery v JOIN login_credentials c ON c.member_id=v.member_id AND c.email_hash=v.email_hash WHERE v.member_id=?').bind(user.id).first()),hasPassword:Boolean(user?.has_password),name:access?(user.plan==='owner'?'オーナー':'Pro会員'):null,local:false,
        billingEnabled:!config?.live && sandboxEnabled(env,user),sales:config?.sales?config.mode:null,
        membership:contract?{active:access,available:Boolean(matched),test:contract.mode==='test',until:user.paid_until,
          customer:Boolean(contract.customer),state:contract.state,cancelPending:Boolean(contract.cancel_pending)}:null
      });
      if(contract && route.startsWith('POST /pro/api/membership/')){
        if(!matched)return fail(503,'契約の接続設定を確認してください。');
        try{return await memberBilling(origin,env,config,user,url.pathname.split('/').pop(),reply,fail)}
        catch(error){
          const code=error.stripeStatus?error.stripeStatus+'_'+error.reason:'connection';
          return reply(424,{error:'Stripeの処理を確認できませんでした。少し待ってから契約状況を更新してください。',code});
        }
      }
      if(!access) return fail(401,'ログインしてください。');
      if(['GET /pro/api/billing','POST /pro/api/billing/checkout','POST /pro/api/billing/portal'].includes(route)){
        if(config?.live)return fail(404,'テストは無効です。');
        try { return await sandboxBilling(origin,env,user,route,reply,fail); }
        catch { return fail(424,'Stripeのテスト設定と接続をご確認ください。'); }
      }
      if(route==='GET /pro/api/state'){
        const row=await db.prepare('SELECT revision,payload FROM records WHERE member_id=?').bind(user.id).first();
        return reply(200,row?{revision:row.revision,data:JSON.parse(row.payload)}:{revision:0,data:null});
      }
      if(route==='PUT /pro/api/state'){
        const {revision,data}=await body(maxStateBytes)??{};
        if(!validState(revision,data))return fail(400,'記録の内容とサイズを確認してください。');
        const payload=JSON.stringify(data);
        const result=await (revision===0 ?
          db.prepare('INSERT INTO records VALUES (?,1,?) ON CONFLICT(member_id) DO NOTHING').bind(user.id,payload):
          db.prepare('UPDATE records SET revision=revision+1,payload=? WHERE member_id=? AND revision=?').bind(payload,user.id,revision)).run();
        return result.meta.changes===1?reply(200,{revision:revision+1}):fail(409,'別の端末で記録が更新されました。');
      }
      return fail(404,'操作を確認してください。');
    } catch {return fail(503,'保存先に接続できません。時間をおいて再度お試しください。')}
  }
};

// Rollout check on the existing availability route only. An exact timestamp
// before Stripe existed keeps customer and payment data out of these reads.
const readinessCache=new Map();
async function checkSalesRead(resource,call,priceId){
  if(!["invoice_payments","payment_intents","charges","refunds","subscriptions","customers","price"].includes(resource))return false;
  const entry=readinessCache.get(resource);
  if(entry?.until>Date.now())return entry.ok;
  let ok=false;
  try{
    if(resource==="price"){
      if(!priceId)return false;
      const price=await call("prices/"+priceId);
      ok=price.active && price.currency==="jpy" && price.unit_amount===480 &&
        price.recurring?.interval==="month" && price.recurring.interval_count===1 && price.tax_behavior==="inclusive";
    }else{
      const expand=resource==="invoice_payments"?"&status=paid&expand%5B%5D=data.payment.payment_intent.latest_charge":"";
      const result=await call(resource+"?created=1&limit=1"+expand);
      ok=result.object==="list"&&result.data?.length===0;
    }
  }catch{}
  readinessCache.set(resource,{ok,until:Date.now()+60000});
  return ok;
}
