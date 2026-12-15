import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from './dist/kondate/_worker.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('schema.sql','utf8'));
const env={DB:{prepare(sql){const s=db.prepare(sql);let params=[];return {bind(...p){params=p;return this},run(){return {meta:s.run(...params)}},first(){return s.get(...params)}}},batch:queries=>queries.map(q=>q.run())}};
const origin='https://kondate.akitosite.com';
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
