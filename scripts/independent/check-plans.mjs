import assert from 'node:assert/strict';
import api from './dist/languages/_worker.js';
const origin="https://aktlanguages.com";
import {createHmac} from "node:crypto";
const kv=new Map(),env={AKT_STRIPE_SECRET_KEY:"sk_live_mock",AKT_BILLING:{
 async get(k,t){const v=kv.get(k);return t==="json"&&v?JSON.parse(v):v;},
 async put(k,v){kv.set(k,v);}
}};
async function notify(session,type="checkout.session.completed",bad=false){
 const t=Math.floor(Date.now()/1000);
 const body=JSON.stringify({id:'evt_'+type.replaceAll('.','_'),type,created:123,livemode:true,data:{object:session}});
 const sig=createHmac("sha256",bad?"bad":"test-hook").update(t+"."+body).digest("hex");
 return (await api.fetch(new Request(origin+"/api/plans/webhook",{method:"POST",body,headers:{"Stripe-Signature":"t="+t+",v1="+sig}}),env)).status;
}
async function post(action,payload,config=env,base=origin){
 const request=new Request(base+'/api/plans/'+action,{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(payload)});
 const res=await api.fetch(request,config);
 return {code:res.status,...await res.json()};
}
const calls=[],prices=new Map(),sessions=new Map(),subs=new Map();
const products=new Map();
let refundedYen=0,refundState='succeeded',invalidCustomer=false,overlapApp=null,deniedRefund=false;
let portal=null,accountReady=true,accountId="acct_1UiTEoRhoO8huRmL";
const original=global.fetch;
global.fetch=async(input,opts)=>{
 const u=new URL(input),path=u.pathname.replace('/v1/',''),f=opts.body,params=f?Object.fromEntries(f):{};
 calls.push(path);
 assert.equal(u.origin,'https://api.stripe.com');
 assert.equal(opts.redirect,'manual');
 assert.equal(opts.headers.Authorization,'Bearer sk_live_mock');
 let data;
 if(path==='account')data={id:accountId,charges_enabled:accountReady,capabilities:{card_payments:'active'}};
 else if(path.startsWith("webhook_endpoints")){
   data={id:"we_test",secret:"test-hook",livemode:true,status:"enabled",url:origin+"/api/plans/webhook",
     enabled_events:["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed"]};
 }else if(path==='billing_portal/configurations'){
   if(f){
    assert.equal(params['features[subscription_cancel][mode]'],'at_period_end');
    portal={metadata:{app:params['metadata[app]']},active:true,livemode:true,id:'bpc_mock',features:{subscription_cancel:{enabled:true,mode:'at_period_end'},payment_method_update:{enabled:true}}};
    data=portal;
   }else data={data:portal?[portal]:[]};
 }else if(path==='products'){
   data={id:params.id,active:true,livemode:true,metadata:{service:params['metadata[service]']}};
   products.set(data.id,data);
 }else if(path.startsWith('products/')){
   data=products.get(path.split('/')[1]);
   if(!data)return Response.json({}, {status:404});
 }else if(path==='prices'){
   if(!f)data={data:[...prices.values()].filter(v=>v.lookup_key===u.searchParams.get('lookup_keys[]'))};
   else{
    assert.equal(params.tax_behavior,'inclusive');assert.ok(products.has(params.product));
    data={product:params.product,id:'price_'+prices.size,lookup_key:params.lookup_key,unit_amount:+params.unit_amount,currency:params.currency,active:true,livemode:true,recurring:{interval:params['recurring[interval]'],interval_count:+params['recurring[interval_count]'],usage_type:'licensed'}};
    prices.set(data.id,data);
   }
 }else if(path==='checkout/sessions'&&!f){
   assert.equal(u.searchParams.get('customer_details[email]'),'buyer@example.invalid');
   assert.equal(u.searchParams.get('expand[]'),'data.subscription');
   const other={id:'sub_previous',customer:'cus_previous',livemode:true,status:'active',metadata:{service:overlapApp,billing:'v2'},
      items:{data:[{price:{product:'akt_languages_'+overlapApp+'_v1'}}]}};
   data={has_more:false,data:[{id:'cs_other',payment_status:'paid',status:'complete',mode:'subscription',livemode:true,
     customer_details:{email:'buyer@example.invalid'},customer:'cus_previous',subscription:other}]};
 }else if(path==='checkout/sessions'){
   const id='cs_live_'+sessions.size,sub='sub_'+sessions.size;
   const metadata={};
   for(const k of ['service','plan','proof_hash','portal','billing']){
     metadata[k]=params['metadata['+k+']'];
     assert.equal(params['subscription_data[metadata]['+k+']'],metadata[k]);
   }
   assert.equal(params.mode,'subscription');
   const customer='cus_'+sessions.size;
   data={metadata,id,object:'checkout.session',amount_total:prices.get(params['line_items[0][price]']).unit_amount,currency:'jpy',customer,livemode:true,mode:'subscription',status:'open',payment_status:'unpaid',subscription:sub,url:'https://checkout.stripe.com/mock'};
   sessions.set(id,data);
   subs.set(sub,{metadata,id:sub,livemode:true,customer,latest_invoice:'in_'+sub,status:'active',items:{data:[{quantity:1,current_period_end:Math.floor(Date.now()/1000)+3000,price:prices.get(params['line_items[0][price]'])}]}});
 }else if(path==='invoice_payments'){
   const invoice=u.searchParams.get('invoice');
   const sub=subs.get(invoice.slice(3)),yen=sub.items.data[0].price.unit_amount;
   data={has_more:false,data:[{status:'paid',amount_paid:yen,currency:'jpy',invoice,livemode:true,
     payment:{type:'payment_intent',payment_intent:{id:'pi_test',status:'succeeded',customer:invalidCustomer?'cus_other':sub.customer,
       livemode:true,amount_received:yen,currency:'jpy',latest_charge:'ch_test'}}}]};
 }else if(path==='refunds'){
   if(deniedRefund)return Response.json({},{status:403});
   assert.equal(u.searchParams.get('payment_intent'),'pi_test');
   data={has_more:false,data:refundedYen?[{id:'re_test',payment_intent:'pi_test',charge:'ch_test',amount:refundedYen,status:refundState,currency:'jpy'}]:[]};
 }else if(path==='payment_intents/pi_test'){
   data={id:'pi_test',latest_charge:'ch_test',customer:'cus_0',livemode:true};
 }else if(path==='subscriptions'){
   const customer=u.searchParams.get('customer');
   data={has_more:false,data:[...subs.values()].filter(s=>s.customer===customer)};
 }else if(path.startsWith('checkout/sessions/')){
   data=sessions.get(path.split('/')[2]);if(path.endsWith('/expire'))data.status='expired';
 }else if(path.startsWith('subscriptions/'))data=subs.get(path.split('/')[1]);
 else if(path==='billing_portal/sessions'){
   assert.equal(params.configuration,'bpc_mock');data={url:'https://billing.stripe.com/mock'};
 }else throw Error('unexpected request');
 return Response.json(data);
};
try{
 assert.equal((await post("availability",{},{})).available,false);
 assert.equal((await post("availability",{},{AKT_STRIPE_SECRET_KEY:'sk_test_mock'})).available,false);
 assert.equal((await post("availability",{},env,"https://akt-languages.pages.dev")).code,403);
 assert.equal((await post('checkout',{app:'bad',plan:'month'})).code,400);
 assert.equal((await post('checkout',{app:'quiz',plan:'bad'})).code,400);
 assert.equal(calls.length,0);
 const intended=accountId;
 accountId='acct_other';
 assert.equal((await post('availability',{})).available,false);
 assert.equal((await post('checkout',{app:'quiz',plan:'year',proof:'a'.repeat(64)})).code,503);
 accountId=intended;
 assert.equal((await post('availability',{})).available,true);
 accountReady=false;assert.equal((await post('availability',{})).available,false);accountReady=true;
 for(const app of ['korean','english','meicho','quiz','max'])for(const plan of ['month','year']){
   const proof=crypto.randomUUID().replaceAll('-','').repeat(2);
   const o=await post('checkout',{app,plan,proof});
   assert.equal(o.code,200);
   const session=sessions.get(o.session),sub=subs.get(session.subscription);
   assert.equal(sub.items.data[0].price.unit_amount,app==='max'?(plan==='month'?1280:9800):(plan==='month'?480:3800));
   assert.equal(sub.items.data[0].price.recurring.interval,plan);
   const claim={app,proof,session_id:o.session};
   assert.equal((await post('claim',claim)).code,402);
   session.status='complete';session.payment_status='paid';
   assert.equal((await post('claim',{...claim,proof:'a'.repeat(64)})).code,401);
   assert.equal((await post('claim',claim)).code,409);
   assert.equal(await notify(session,undefined,true),400);
   assert.equal(await notify({...session,amount_total:1}),200);
   assert.equal((await post('claim',claim)).code,409);
   assert.equal(await notify(session,plan==='year'?'checkout.session.async_payment_succeeded':undefined),200);
   assert.equal(await notify(session),200);
   assert.ok(!kv.get("stripe-hook-v1").includes("test-hook"));
   const c=await post('claim',claim);
   assert.equal(c.active,true);assert.equal(c.plan,plan);
   const key=c.key;
   if(app==='korean'&&plan==='month'){
     const count=prefix=>[...kv.keys()].filter(k=>k.startsWith(prefix)).length;
     const paid={...session,customer_details:{email:'buyer@example.invalid'},created:123};
     assert.equal(await notify(paid),200);
     assert.equal((await post('status',{app,key})).active,true);
     assert.ok(!calls.some(path=>['invoice_payments','charges','refunds','customers'].includes(path)));

     overlapApp='english';await notify(paid);
     assert.equal(count('review-overlap:'),0);
     overlapApp='max';assert.equal(await notify(paid),200);await notify(paid);
     assert.equal(count('review-overlap:'),1);
     assert.ok(!JSON.stringify([...kv]).includes('buyer@example.invalid'));
     for(const type of ['invoice.paid','invoice.payment_failed','customer.subscription.updated','customer.subscription.deleted','charge.refunded','refund.created','refund.updated','refund.failed','charge.dispute.created','radar.early_fraud_warning.created','customer.subscription.created','customer.subscription.paused','customer.subscription.resumed']){
       const event={customer:session.customer,charge:'ch_test',payment_intent:'pi_test'};
       const n=count('billing-event:');
       assert.equal(await notify(event,type,true),400);
       assert.equal(await notify(event,type),200);
       assert.equal(await notify(event,type),200);
       assert.equal(count('billing-event:'),n+1);
     }
     const refund={charge:'ch_test',payment_intent:'pi_test'};
     refundedYen=session.amount_total;
     deniedRefund=true;
     assert.equal(await notify(refund,'refund.created'),503);
     assert.equal((await post('status',{app,key})).active,true);
     deniedRefund=false;
     sub.status='paused';
     assert.equal(await notify(refund,'refund.updated'),200);
     sub.status='active';
     assert.equal(await notify({customer:session.customer},'customer.subscription.resumed'),200);
     assert.equal((await post('status',{app,key})).refunded,true);
     assert.equal(await notify(refund,'refund.updated'),200);
     assert.equal(await notify(refund,'refund.updated'),200);
     assert.equal(count('refund-check:'),1);
     assert.equal((await post('status',{app,key})).refunded,true);
     assert.equal((await post('claim',claim)).active,false);
     assert.equal((await post('portal',{app,key})).code,200);
     sub.latest_invoice='in_renewed';
     assert.equal((await post('status',{app,key})).active,true);
     sub.latest_invoice='in_'+sub.id;
     refundedYen=0;
     env.AKT_VERIFY_REFUNDS='1';
     invalidCustomer=true;
     assert.equal((await post('status',{app,key})).code,503);
     invalidCustomer=false;
   }
   const yen=session.amount_total;
   refundedYen=yen-1;
   assert.equal((await post('status',{app,key})).active,true);
   refundedYen=yen;
   for(const state of ['pending','failed','succeeded']){
     refundState=state;
     const m=await post('status',{app,key});
     assert.equal(m.active,state!=='succeeded');
     assert.equal(m.refunded,state==='succeeded');
   }
   assert.equal((await post('claim',claim)).active,false);
   assert.equal((await post('portal',{app,key})).code,200);
   refundedYen=0;
   assert.equal((await post('status',{app,key})).active,true);
   if(app==='max'){
     const price=sub.items.data[0].price,original=price.unit_amount;
     price.unit_amount=480;assert.equal((await post('status',{app,key})).code,401);
     price.unit_amount=original;
   }
   const other=app==='english'?'quiz':'english';
   assert.equal((await post('status',{app:other,key})).code,401);
   assert.equal((await post('status',{app:other,key:key.replace(app,other)})).code,401);
   assert.equal((await post('portal',{app:other,key})).code,401);
   assert.equal((await post('portal',{app,key})).code,200);
   sub.cancel_at_period_end=true;
   assert.equal((await post('status',{app,key})).cancelAtEnd,true);
   sub.status='past_due';assert.equal((await post('status',{app,key})).active,false);
   sub.status='canceled';assert.equal((await post('status',{app,key})).active,false);
   sub.status='active';sub.items.data[0].current_period_end=1;
   assert.equal((await post('status',{app,key})).active,false);
 }
 assert.equal(prices.size,10);assert.equal(products.size,5);
 const proof='a'.repeat(64);
 const o=await post('checkout',{app:'quiz',proof,plan:'month'});
 assert.equal((await post('cancel',{app:'quiz',proof,session_id:o.session})).cancelled,true);
 assert.equal(sessions.get(o.session).status,'expired');
 assert.equal((await post('checkout',{app:'quiz',proof,plan:'month'},{...env,AKT_SALES_PAUSED:'1'})).code,503);
 console.log('4 services + MAX × monthly/yearly checkout, receipts, portal, cancellations, scope, expiration and closed sales OK (mock Stripe)');
}finally{global.fetch=original;}
