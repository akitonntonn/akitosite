// The signing secret and API key must refer to the same Stripe environment.
function paymentConfig(env) {
  const mode = env.KONDATE_PAYMENT_MODE;
  if (!['test','live'].includes(mode)) return null;
  const key = mode==='test' ? env.KONDATE_STRIPE_TEST_KEY : env.KONDATE_STRIPE_LIVE_KEY;
  const secret = env.KONDATE_WEBHOOK_SECRET;
  if (!new RegExp('^(sk|rk)_'+mode+'_').test(key) || !secret?.startsWith('whsec_') || !/^price_\w+$/.test(env.KONDATE_PRICE) || !/^bpc_\w+$/.test(env.KONDATE_PORTAL_CONFIG)) return null;
  return {key,secret,mode,verifyRefunds:env.KONDATE_VERIFY_REFUNDS==='1',price:env.KONDATE_PRICE,live:mode==='live',sales:env.KONDATE_SIGNUPS==='open'};
}
const productTag='akt-kondate-monthly-v1';
async function stripeCall(config,path,form,idempotency) {
  const headers={Authorization:'Bearer '+config.key};
  if(idempotency)headers['Idempotency-Key']=idempotency;
  const r=await fetch('https://api.stripe.com/v1/'+path,{
    method:form?'POST':'GET',headers,redirect:'manual',signal:AbortSignal.timeout(8000),
    body:form?new URLSearchParams(form):undefined
  });
  if(!r.ok){
    const detail=await r.json().catch(()=>null);
    const code=detail?.error?.code;
    const reason=/^[a-z_]{1,60}$/.test(code||'')?code:'rejected';
    throw Object.assign(Error('stripe'),{stripeStatus:r.status,reason});
  }
  const result=await r.json();
  if(result.livemode!==undefined && result.livemode!==config.live)throw Error('mode');
  return result;
}
async function validSignature(raw,header,secret){
  const parts=header.split(',').map(s=>s.trim());
  const t=parts.find(s=>/^t=\d+$/.test(s))?.slice(2);
  if(!t || Math.abs(Date.now()/1000-Number(t))>300)return false;
  const enc=new TextEncoder();
  const k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  for(const v of parts.filter(s=>/^v1=[0-9a-f]{64}$/.test(s))){
    const sig=Uint8Array.from(v.slice(3).match(/../g),h=>parseInt(h,16));
    if(await crypto.subtle.verify('HMAC',k,sig,enc.encode(t+'.'+raw)))return true;
  }
  return false;
}
async function syncContract(db,config,row,recheckPayment=false){
  // Read current Stripe state even for retries and out-of-order notifications.
  const q=new URLSearchParams({customer:row.customer,status:'all',limit:'100','expand[]':'data.latest_invoice'});
  const list=await stripeCall(config,'subscriptions?'+q);
  if(list.has_more)throw Error('ambiguous');
  const matches=list.data.filter(s=>s.customer===row.customer && s.livemode===config.live &&
    s.metadata?.app===productTag && s.metadata?.member===row.member_id &&
    !['canceled','incomplete_expired'].includes(s.status));
  const sub=matches.find(s=>s.status==='active')??matches[0];
  const item=sub?.items?.data?.[0],price=item?.price;
  const until=item?.current_period_end??sub?.current_period_end;
  const eligiblePayment=sub?.status==='active' && sub.latest_invoice?.status==='paid' &&
    sub.latest_invoice.amount_paid>=480 && sub.latest_invoice.currency==='jpy' &&
    sub.items.data.length===1 && item.quantity===1 && price?.id===config.price && price.unit_amount===480 &&
    price.currency==='jpy' && price.recurring?.interval==='month' && price.recurring.interval_count===1 &&
    Number.isSafeInteger(until) && until>Date.now()/1000;
  // Once suspended, a login, retry or renewal must not clear the state without rechecking.
  const verify=config.verifyRefunds || recheckPayment ||
    ['refunded','paused','past_due','unpaid'].includes(row.state);
  const refunded=verify && eligiblePayment && await currentInvoiceRefunded(
    path=>stripeCall(config,path),sub.latest_invoice,row.customer,480,config.live);
  const paid=eligiblePayment && !refunded;
  const state=refunded?'refunded':(sub?.status??'none');
  const changes=await db.batch([
    db.prepare("UPDATE members SET plan=?,paid_until=? WHERE id=? AND plan!='owner' AND EXISTS(SELECT 1 FROM subscriptions WHERE member_id=? AND version=?)")
      .bind(paid?'pro':'inactive',paid?until:null,row.member_id,row.member_id,row.version),
    db.prepare('UPDATE subscriptions SET version=version+1,state=?,cancel_pending=? WHERE member_id=? AND version=?')
      .bind(state,Number(Boolean(sub?.cancel_at_period_end||sub?.cancel_at)),row.member_id,row.version)
  ]);
  if(!changes[1].meta.changes)throw Error('retry');
  return {paid:Boolean(paid),current:Boolean(sub),state};
}
async function webhook(request,env,config,reply,fail){
  if(!config)return fail(503,'通知設定が必要です。');
  if(!request.body||!request.headers.has('Stripe-Signature'))return fail(400,'署名がありません。');
  let size=0,raw='';const decoder=new TextDecoder();
  for await(const chunk of request.body){
    if((size+=chunk.length)>524288)return fail(413,'通知が大きすぎます。');
    raw+=decoder.decode(chunk,{stream:true});
  }
  raw+=decoder.decode();
  if(!await validSignature(raw,request.headers.get('Stripe-Signature'),config.secret))return fail(400,'署名が不正です。');
  const event=JSON.parse(raw);
  if(event.livemode!==config.live)return fail(400,'環境が異なります。');
  if(paymentChangeEvents.includes(event.type) ||
     /^(checkout\.session\.(completed|async_payment_succeeded|async_payment_failed)|customer\.subscription\.(created|updated|deleted|paused|resumed)|invoice\.(paid|payment_failed))$/.test(event.type)){
    const customer=await billingCustomer(path=>stripeCall(config,path),event,config.live);
    if(typeof customer==='string'){
      const row=await env.DB.prepare('SELECT * FROM subscriptions WHERE customer=? AND mode=?').bind(customer,config.mode).first();
      if(row){
        const call=path=>stripeCall(config,path);
        await syncContract(env.DB,config,row,refundNotice(event.type)||event.type==='customer.subscription.resumed');
        const s=event.data.object;
        if(event.type.startsWith('checkout.session.') && event.type!=='checkout.session.async_payment_failed' &&
           s.object==='checkout.session' && s.mode==='subscription' && s.livemode===config.live &&
           s.status==='complete' && s.payment_status==='paid' && s.amount_total===480 && s.currency==='jpy' &&
           s.metadata?.app===productTag && s.metadata.member===row.member_id &&
           await checkoutOverlap(call,s,other=>other.metadata?.app===productTag &&
             other.items?.data?.[0]?.price?.id===config.price)){
          console.warn('Kondate subscription overlap: review paid checkouts',s.created);
        }
        if(paymentChangeEvents.includes(event.type))
          console.warn('Kondate billing review',event.type);
      }
    }
  }
  return reply(200,{received:true});
}
async function memberBilling(origin,env,config,user,action,reply,fail){
  const db=env.DB;
  const row=await db.prepare('SELECT * FROM subscriptions WHERE member_id=? AND mode=?').bind(user.id,config.mode).first();
  if(!row)return fail(403,'このアカウントは対象外です。');
  const home=origin+'/pro/?billing=';
  if(action==='portal' && row.customer){
    const portal=await stripeCall(config,'billing_portal/sessions',{customer:row.customer,return_url:home+'return',...(env.KONDATE_PORTAL_CONFIG?{configuration:env.KONDATE_PORTAL_CONFIG}:{})});
    return reply(200,{url:portal.url});
  }
  if(action==='refresh'){
    if(row.customer)await syncContract(db,config,row);
    return reply(200,{});
  }
  if(action!=='checkout'||!config.sales)return fail(403,'新規受付は停止中です。');
  if(!row.customer){
    const c=await stripeCall(config,'customers',{'metadata[app]':productTag,'metadata[member]':user.id},'kondate-customer-'+user.id);
    if(!/^cus_\w+$/.test(c.id))throw Error('customer');
    await db.prepare('UPDATE subscriptions SET customer=? WHERE member_id=? AND customer IS NULL').bind(c.id,user.id).run();
    row.customer=(await db.prepare('SELECT customer FROM subscriptions WHERE member_id=?').bind(user.id).first()).customer;
  }
  const price=await stripeCall(config,'prices/'+config.price);
  if(!price.active || price.livemode!==config.live || price.currency!=='jpy' || price.unit_amount!==480 ||
      price.recurring?.interval!=='month'||price.recurring.interval_count!==1 || price.tax_behavior!=='inclusive')
    return fail(503,'料金設定を確認中です。決済は開始されていません。');
  const pending=await stripeCall(config,'checkout/sessions?'+new URLSearchParams({customer:row.customer,status:'open',limit:'100'}));
  if(pending.has_more)throw Error('ambiguous checkouts');
  if((await syncContract(db,config,row)).current)return fail(409,'契約があります。契約管理を開いてください。');
  const existing=pending.data.find(s=>s.metadata?.member===user.id && s.metadata?.app===productTag);
  if(existing)return reply(200,{url:existing.url});
  const checkout=await stripeCall(config,'checkout/sessions',{
    mode:'subscription',customer:row.customer,locale:'ja',success_url:home+'success',cancel_url:home+'cancel',
    'metadata[member]':user.id,'metadata[app]':productTag,'subscription_data[metadata][member]':user.id,
    'subscription_data[metadata][app]':productTag,'line_items[0][quantity]':'1',
    'line_items[0][price]':config.price,
    'custom_text[submit][message]':'月額480円（税込）で毎月自動更新。次回更新前に契約管理から解約できます。',
    'allowed_payment_method_types[0]':'card'
  },'kondate-checkout-'+user.id+'-'+Math.floor(Date.now()/300000));
  return reply(200,{url:checkout.url});
}
