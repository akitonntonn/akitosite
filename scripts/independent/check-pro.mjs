import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from './dist/kondate/_worker.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('schema.sql','utf8'));
db.exec(readFileSync('subscriptions.sql','utf8'));
db.exec(readFileSync('credentials.sql','utf8'));
db.exec(readFileSync('recovery.sql','utf8'));
const env={DB:{prepare(sql){const s=db.prepare(sql);let params=[];return {bind(...p){params=p;return this},run(){return {meta:s.run(...params)}},first(){return s.get(...params)}}},batch:queries=>queries.map(q=>q.run())}};
const origin=process.env.KONDATE_ORIGIN || 'https://aktkondate.com';
const req=(method,path,cookie='',data)=>worker.fetch(new Request(origin+'/pro/api/'+path,{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
async function login(id) {
 const key='karada_'+id.repeat(43);
 db.prepare("INSERT INTO members VALUES(?,?,'pro',unixepoch()+60) ON CONFLICT DO NOTHING").run(id,Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))).toString('hex'));
 const res=await req('POST','personal/login','',{key});
 assert.equal(res.status,200);
 return res.headers.get('set-cookie').split(';')[0];
}
const a=await login('a'),other=await login('b'),phone=await login('a');
const state={revision:0,data:{profile:{},inventory:[],meals:[]}};
assert.equal((await req('GET','state')).status,401);
assert.equal((await req('PUT','state',a,state)).status,200);
assert.equal((await req('PUT','state',phone,state)).status,409);
assert.equal((await (await req('GET','state',phone)).json()).revision,1);
assert.equal((await (await req('GET','state',other)).json()).revision,0);
assert.equal((await req('PUT','state',phone,{...state,revision:1})).status,200);
await req('POST','logout',a);
assert.equal((await req('GET','state',a)).status,401);
db.exec("UPDATE members SET paid_until=0");
assert.equal((await req('GET','state',phone)).status,401);
console.log('D1 contract OK');

// Exercise the sandbox without an external request or a real customer.
db.exec("UPDATE members SET plan='owner' WHERE id='a'");
const billing=(path='',cookie=phone)=>req(path?'POST':'GET','billing'+path,cookie);
const isEnabled=async()=> (await (await req('GET','account',phone)).json()).billingEnabled;
assert.equal(await isEnabled(),false);
env.KONDATE_STRIPE_TEST_KEY='sk_live_placeholder';
assert.equal(await isEnabled(),false);
assert.equal((await billing('/checkout')).status,404);
env.KONDATE_STRIPE_TEST_KEY='sk_test_placeholder';
assert.equal(await isEnabled(),true);
db.exec("UPDATE members SET paid_until=unixepoch()+60 WHERE id='b'");
assert.equal((await billing('/checkout',other)).status,404);
assert.equal((await billing('/checkout','')).status,401);
const originalFetch=globalThis.fetch;
let open=[],subscriptions=[],made=0;
const product={app:'kondate-pro-v1'};
globalThis.fetch=async(url,init)=>{
  const u=new URL(url);
  assert.equal(u.origin,'https://api.stripe.com');
  assert.equal(init.redirect,'manual');
  const form=init.body;
  switch(u.pathname){
    case '/v1/customers':return Response.json({id:'cus_123',livemode:false});
    case '/v1/subscriptions':return Response.json({data:subscriptions});
    case '/v1/checkout/sessions':
      if(!form)return Response.json({data:open});
      assert.equal(form.get('line_items[0][price_data][unit_amount]'),'480');
      assert.equal(form.get('line_items[0][price_data][currency]'),'jpy');
      assert.equal(form.get('line_items[0][price_data][recurring][interval]'),'month');
      assert.equal(form.get('customer'),'cus_123');
      assert.ok(init.headers['Idempotency-Key']);
      made++;
      open=[{metadata:product,mode:'subscription',url:'https://checkout.stripe.com/test'}];
      return Response.json(open[0]);
    case '/v1/billing_portal/sessions':return Response.json({url:'https://billing.stripe.com/test'});
    default:throw Error('unexpected path');
  }
};
try{
  assert.equal((await (await billing()).json()).status,null);
  for(let i=0;i<2;i++)assert.equal((await (await billing('/checkout')).json()).url,'https://checkout.stripe.com/test');
  assert.equal(made,1);
  open=[];subscriptions=[{metadata:product,status:'active',cancel_at_period_end:true}];
  assert.equal((await billing('/checkout')).status,409);
  assert.deepEqual(await (await billing()).json(),{yen:480,status:'active',cancelAtPeriodEnd:true});
  assert.equal((await (await billing('/portal')).json()).url,'https://billing.stripe.com/test');
  assert.equal((await req('GET','state',phone)).status,200);
  console.log('Stripe sandbox mock OK');
}finally{globalThis.fetch=originalFetch}

const testKey='karada_'+'x'.repeat(43);
assert.equal((await req('POST','register','',{key:testKey})).status,403);
Object.assign(env,{KONDATE_PAYMENT_MODE:'test',KONDATE_PORTAL_CONFIG:'bpc_mock',KONDATE_PRICE:'price_mock',KONDATE_WEBHOOK_SECRET:'whsec_fake',KONDATE_SIGNUPS:'open'});
const purchaser={email:'buyer@example.test',proof:'8'.repeat(64)};
const signup=await req('POST','register','',{key:testKey,...purchaser});
assert.equal(signup.status,200);
const member=signup.headers.get('set-cookie').split(';')[0];
const action=name=>req('POST','membership/'+name,member);
const account=async()=> (await (await req('GET','account',member)).json()).membership;
assert.equal((await req('GET','state',member)).status,401);
const memberId=db.prepare('SELECT member_id FROM subscriptions').get().member_id;
const meta={app:'akt-kondate-monthly-v1',member:memberId};
let subs=[],sessions=[];
let invoiceReads=0,overlaps=[], refunds=[],missingPayment=false,createdSessions=0;
globalThis.fetch=async(url,{body,redirect})=>{
  assert.equal(redirect,'manual');
  const path=new URL(url).pathname;
  if(path==='/v1/prices/price_mock')return Response.json({active:true,livemode:false,currency:'jpy',unit_amount:480,recurring:{interval:'month',interval_count:1},tax_behavior:'inclusive'});
  if(path==='/v1/customers')return Response.json({id:'cus_member',livemode:false});
  if(path==='/v1/subscriptions')return Response.json({data:subs});
  if(path==='/v1/invoice_payments'){
    invoiceReads++;
    const id=new URL(url).searchParams.get('invoice');
    if(missingPayment)return Response.json({data:[]});
    assert.equal(new URL(url).searchParams.get('expand[]'),'data.payment.payment_intent');
    return Response.json({has_more:false,data:[{invoice:id,status:'paid',livemode:false,currency:'jpy',
      amount_paid:480,payment:{type:'payment_intent',payment_intent:{id:id==='in_current'?'pi_test':'pi_renewed',customer:'cus_member',
        livemode:false,status:'succeeded',currency:'jpy',amount_received:480,latest_charge:'ch_payment'}}}]});
  }
  if(path==='/v1/payment_intents/pi_test')return Response.json({id:'pi_test',latest_charge:'ch_payment',livemode:false,customer:'cus_member'});
  if(path==='/v1/refunds')return Response.json({data:new URL(url).searchParams.get('payment_intent')==='pi_test'?refunds:[],has_more:false});
  if(path==='/v1/checkout/sessions'){
    if(!body&&new URL(url).searchParams.has('customer_details[email]')){
      assert.equal(new URL(url).searchParams.get('customer_details[email]'),'buyer@example.invalid');
      return Response.json({data:overlaps,has_more:false});
    }
    if(!body)return Response.json({data:sessions});
    createdSessions++;
    assert.equal(body.get('subscription_data[metadata][member]'),memberId);
    assert.equal(body.get('line_items[0][price]'),'price_mock');
    assert.equal(body.get('allowed_payment_method_types[0]'),'card');
    sessions=[{metadata:meta,url:'https://checkout.stripe.com/test'}];
    return Response.json(sessions[0]);
  }
  if(path==='/v1/billing_portal/sessions')return Response.json({url:'https://billing.stripe.com/test'});
  throw Error('unexpected');
};
const {createHmac}=await import('node:crypto');
async function notify(offset=0,bad=false,type='invoice.paid',fields={}){
  const t=Math.floor(Date.now()/1000)+offset;
  const body=JSON.stringify({type,livemode:false,data:{object:{customer:'cus_member',charge:'ch_payment',payment_intent:'pi_test',...fields}}});
  const sig=createHmac('sha256',bad?'wrong':env.KONDATE_WEBHOOK_SECRET).update(t+'.'+body).digest('hex');
  return worker.fetch(new Request(origin+'/pro/api/stripe/webhook',{method:'POST',headers:{'Stripe-Signature':'t='+t+',v1='+sig},body}),env);
}
try{
  assert.equal((await action('checkout')).status,200);
  assert.equal((await action('checkout')).status,200);
  assert.equal((await account()).active,false);
  assert.equal((await notify(0,true)).status,400);
  assert.equal((await notify(-600)).status,400);
  const item={current_period_end:Math.floor(Date.now()/1000)+3600,quantity:1,price:{id:'price_mock',unit_amount:480,currency:'jpy',recurring:{interval:'month',interval_count:1}}};
  assert.equal(createdSessions,1);
  subs=[{customer:'cus_member',livemode:false,metadata:meta,status:'active',latest_invoice:{id:'in_current',status:'paid',amount_paid:480,currency:'jpy'},items:{data:[item]}}];
  for(let i=0;i<2;i++)assert.equal((await notify()).status,200);
  assert.equal((await account()).active,true);
  assert.equal((await req('GET','state',member)).status,200);
  assert.equal((await action('checkout')).status,409);
  assert.equal((await action('portal')).status,200);
  const buyerLogin=async()=>{const r=await req('POST','password/login','',purchaser);assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]};
  const secondDevice=await buyerLogin();
  assert.equal((await (await req('GET','account',secondDevice)).json()).membership.active,true);
  assert.equal((await req('PUT','state',secondDevice,state)).status,200);
  assert.equal((await (await req('GET','state',member)).json()).revision,1);
  await req('POST','logout',secondDevice);
  assert.equal((await req('GET','state',secondDevice)).status,401);
  const returningBuyer=await buyerLogin();
  assert.equal((await (await req('GET','state',returningBuyer)).json()).revision,1);
  const event=type=>notify(0,false,type);
  const checkout={object:'checkout.session',status:'complete',payment_status:'paid',mode:'subscription',id:'cs_paid',subscription:'sub_main',
    livemode:false,amount_total:480,currency:'jpy',metadata:meta,created:234,customer_details:{email:'buyer@example.invalid'}};
  overlaps=[{...checkout,id:'cs_other',customer:'cus_other',subscription:{id:'sub_other',status:'active',metadata:meta,
    customer:'cus_other',livemode:false,items:{data:[item]}}}];
  const warnings=[],warn=console.warn;
  try{
    console.warn=(...args)=>warnings.push(args);
    assert.equal((await notify(0,true,'checkout.session.completed',checkout)).status,400);
    assert.equal(warnings.length,0);
    assert.equal((await notify(0,false,'checkout.session.completed',checkout)).status,200);
    assert.equal(warnings.length,1);assert.ok(!JSON.stringify(warnings).includes('@'));
    overlaps[0].subscription.status='canceled';
    await notify(0,false,'checkout.session.completed',checkout);
    assert.equal(warnings.length,1);
  }finally{console.warn=warn;}
  // Restricted production keys must still allow a paid membership and its portal.
  missingPayment=true;
  for(const type of ['charge.dispute.created','radar.early_fraud_warning.created','invoice.paid','customer.subscription.updated']){
    assert.equal((await event(type)).status,200);
  }
  assert.equal(invoiceReads,0);
  assert.equal((await account()).active,true);
  assert.equal((await action('portal')).status,200);
  missingPayment=false;
  refunds=[{id:'re_first',payment_intent:'pi_test',charge:'ch_payment',currency:'jpy',amount:100,status:'succeeded'}];
  assert.equal((await event('charge.refunded')).status,200);
  assert.equal((await account()).active,true);
  refunds=[{id:'re_first',payment_intent:'pi_test',charge:'ch_payment',currency:'jpy',amount:100,status:'succeeded'},
           {id:'re_last',payment_intent:'pi_test',charge:'ch_payment',currency:'jpy',amount:380,status:'pending'}];

  assert.equal((await event('refund.created')).status,200);
  assert.equal((await account()).active,true);
  refunds[1].status='succeeded';
  assert.equal((await notify(0,true,'refund.updated')).status,400);
  assert.equal((await account()).active,true);
  missingPayment=true;
  assert.equal((await event('refund.updated')).status,503);
  assert.equal((await account()).active,true);
  missingPayment=false;
  for(const type of ['refund.updated','charge.refunded','charge.refunded','invoice.paid']){
    assert.equal((await event(type)).status,200);
    assert.equal((await account()).active,false);
    assert.equal((await account()).state,'refunded');
  }
  await action('refresh');
  assert.equal((await account()).state,'refunded');
  assert.equal((await req('GET','state',member)).status,401);
  assert.equal((await action('portal')).status,200);
  assert.equal((await action('checkout')).status,409);
  subs[0].status='paused';
  assert.equal((await event('customer.subscription.paused')).status,200);
  subs[0].status='active';
  assert.equal((await event('customer.subscription.resumed')).status,200);
  assert.equal((await account()).state,'refunded');
  assert.equal((await account()).active,false);
  subs[0].latest_invoice.id='in_renewed';
  assert.equal((await event('invoice.paid')).status,200);
  assert.equal((await event('charge.refunded')).status,200);
  assert.equal((await account()).active,true);
  assert.equal((await (await req('GET','state',member)).json()).revision,1);
  console.log('Refund reconciliation, stale events, renewal, billing portal and record preservation OK');
  subs[0].cancel_at_period_end=true;
  await action('refresh');assert.equal((await account()).cancelPending,true);
  subs[0].status='past_due';await notify();
  assert.equal((await req('GET','state',member)).status,401);
  subs[0].status='canceled';await notify();
  assert.equal((await req('GET','state',returningBuyer)).status,401);
  assert.equal((await account()).active,false);
  assert.equal((await req('POST','personal/login','',{key:testKey})).status,200);
  assert.equal((await req('GET','state',phone)).status,200);
  console.log('Signup, billing events, expiry and account isolation OK');
}finally{globalThis.fetch=originalFetch}

// Existing sessions can opt in without resubmitting a key. Only Pro opens renew them.
const setKeep=(cookie,remember)=>req('POST','session',cookie,{remember});
const nextCookie=r=>r.headers.get('set-cookie').split(';')[0];
assert.equal((await setKeep('',true)).status,401);
const changed=await setKeep(phone,true);
assert.match(changed.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict; Path=\/; Max-Age=7776000/);
const trusted=nextCookie(changed);
assert.equal((await req('GET','state',phone)).status,401);
assert.equal((await (await req('GET','account',trusted)).json()).remembered,true);
const openPro=cookie=>worker.fetch(new Request(origin+'/pro/api/account',{headers:{Cookie:cookie,'X-Kondate-Open':'1'}}),env);
assert.equal((await openPro(trusted)).headers.has('set-cookie'),false);
db.exec("UPDATE sessions SET expires=unixepoch()+100 WHERE member_id='a'");
assert.equal((await req('GET','account',trusted)).headers.has('set-cookie'),false);
assert.match((await openPro(trusted)).headers.get('set-cookie'),/Max-Age=7776000/);
const reverted=await setKeep(trusted,false);
assert.match(reverted.headers.get('set-cookie'),/Max-Age=604800/);
const permanent=await req('POST','personal/login','',{key:'karada_'+'a'.repeat(43),remember:true});
assert.match(permanent.headers.get('set-cookie'),/Max-Age=7776000/);
await req('POST','logout',nextCookie(permanent));
assert.equal((await req('GET','state',nextCookie(permanent))).status,401);
assert.equal((await req('GET','state',nextCookie(reverted))).status,200);
db.exec("UPDATE sessions SET expires=unixepoch()-1 WHERE member_id='a'");
assert.equal((await setKeep(nextCookie(reverted),true)).status,401);
console.log('Remember, renew, revoke and device isolation OK');

const oldKey='karada_'+'a'.repeat(43);
const ownerCookie=nextCookie(await req('POST','personal/login','',{key:oldKey}));
const creds={email:'Owner@example.test',proof:'1'.repeat(64)};
const setPW=(cookie,data)=>req('POST','password/set',cookie,data);
const usePW=data=>req('POST','password/login','',data);
assert.equal((await setPW('',creds)).status,401);
assert.equal((await setPW(ownerCookie,creds)).status,200);
assert.equal((await usePW({...creds,proof:'a'.repeat(64)})).status,401);
const tablet=nextCookie(await usePW({...creds,email:creds.email.toLowerCase(),remember:true}));
assert.equal((await (await req('GET','account',tablet)).json()).name,'オーナー');
assert.equal((await (await req('GET','state',tablet)).json()).revision,2);
const changedCreds={...creds,proof:'2'.repeat(64)};
assert.equal((await setPW(ownerCookie,changedCreds)).status,403);
assert.equal((await setPW(ownerCookie,{...changedCreds,previous:creds.proof})).status,200);
assert.equal((await req('GET','state',tablet)).status,401);
assert.equal((await usePW(creds)).status,401);
assert.equal((await usePW(changedCreds)).status,200);
assert.equal((await setPW(ownerCookie,{...creds,backup:oldKey})).status,200);
assert.equal((await usePW(creds)).status,200);
const newInfo={email:'new@example.test',proof:'3'.repeat(64)};
const registerPW=await req('POST','register','',{key:'karada_'+'j'.repeat(43),...newInfo});
assert.equal(registerPW.status,200);
const fresh=nextCookie(await usePW(newInfo));
assert.equal((await req('GET','state',fresh)).status,401);
assert.equal((await setPW(fresh,{...creds,backup:'karada_'+'j'.repeat(43)})).status,409);
assert.equal((await usePW(newInfo)).status,200);
console.log('Password setup, recovery, account preservation and paid access OK');

const recovery=(path,data,cookie='')=>req('POST','recovery/'+path,cookie,data);
const email=creds.email;
assert.equal((await recovery('request',{email})).status,503);
env.KONDATE_RESEND_KEY='re_'+'z'.repeat(24);
const inbox=[];
globalThis.fetch=async(url,opts)=>{
  assert.equal(url,'https://api.resend.com/emails');
  assert.equal(opts.redirect,'manual');
  const mail=JSON.parse(opts.body);
  assert.equal(mail.from,'AKT <account@mail.kondate.akitosite.com>');
  assert.deepEqual(mail.to,[email.toLowerCase()]);
  assert.ok(!mail.text.includes(creds.proof));
  const link=new URL(mail.text.split('\n\n')[1]);
  assert.equal(link.origin,origin);assert.equal(link.search,'');
  inbox.push(link.hash.split('=')[1]);
  return Response.json({id:'fake'});
};
try{
  const unknown=await (await recovery('request',{email:'nobody@example.test'})).json();
  assert.deepEqual(await (await recovery('request',{email})).json(),unknown);
  assert.equal(inbox.length,0);
  assert.equal((await recovery('send-verification',{email})).status,401);
  assert.equal((await recovery('send-verification',{email},ownerCookie)).status,200);
  const deliver=globalThis.fetch;
  globalThis.fetch=async()=>new Response('<!DOCTYPE html>',{status:502});
  const failed=await recovery('send-verification',{email},ownerCookie);
  assert.equal(failed.status,424);
  assert.equal((await failed.json()).code,'502_rejected');
  assert.equal(db.prepare("SELECT count(*) AS n FROM recovery_links").get().n,1);
  globalThis.fetch=deliver;
  const verify={token:inbox[0]};
  assert.equal((await recovery('verify',verify,fresh)).status,403);
  assert.equal((await recovery('verify',verify,ownerCookie)).status,200);
  assert.equal((await recovery('verify',verify,ownerCookie)).status,400);
  assert.equal((await (await req('GET','account',ownerCookie)).json()).verified,true);
  assert.deepEqual(await (await recovery('request',{email})).json(),unknown);
  const expired=inbox[1];
  db.exec('UPDATE recovery_links SET expires=unixepoch()-1');
  assert.equal((await recovery('reset',{...changedCreds,token:expired})).status,400);
  assert.deepEqual(await (await recovery('request',{email})).json(),unknown);
  const now=Date.now;
  try{
    Date.now=()=>now()+60000;
    assert.deepEqual(await (await recovery('request',{email})).json(),unknown);
    assert.equal(inbox.length,3);
    db.exec('UPDATE signup_limits SET expires=unixepoch()-1');
    assert.deepEqual(await (await recovery('request',{email})).json(),unknown);
    assert.equal(inbox.length,4);
  }finally{Date.now=now}
  const reset={...changedCreds,token:inbox[2]};
  assert.equal((await recovery('reset',{...reset,email:newInfo.email})).status,400);
  assert.equal((await recovery('reset',reset)).status,200);
  assert.equal((await recovery('reset',reset)).status,400);
  assert.equal((await req('GET','state',ownerCookie)).status,401);
  assert.equal((await usePW(creds)).status,401);
  const resetSession=nextCookie(await usePW(changedCreds));
  assert.equal((await (await req('GET','state',resetSession)).json()).revision,2);
  assert.equal((await setPW(resetSession,{...creds,email:'replacement@example.test',backup:oldKey})).status,200);
  assert.equal((await (await req('GET','account',resetSession)).json()).verified,false);
  assert.equal((await (await req('GET','account',fresh)).json()).hasPassword,true);
  console.log('Recovery verification, generic responses, expiry, single use and revocation OK');
}finally{globalThis.fetch=originalFetch}
