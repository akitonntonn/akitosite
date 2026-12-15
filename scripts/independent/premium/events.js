// The only stored fulfillment data is a digest of a verified, paid checkout.
// Live subscription status (including renewals, pauses and cancellations) is
// always checked against Stripe again before the browser gets access.
const hookTarget=DOMAIN+"/api/plans/webhook";
const eventTypes=["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed"];
async function receiptKey(s){
  return "paid:"+await digest([s.id,s.subscription,s.customer,s.metadata.proof_hash,s.metadata.service,s.metadata.plan].join("|"));
}
async function sealingKey(env){
  const bytes=new TextEncoder().encode("akt-languages:stripe-hook:v1:"+env.AKT_STRIPE_SECRET_KEY);
  return crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",bytes),"AES-GCM",false,["encrypt","decrypt"]);
}
async function openSigningSecret(env,record){
  const decoded=await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(record.iv)},await sealingKey(env),new Uint8Array(record.enc));
  return new TextDecoder().decode(decoded);
}
async function prepareBillingEvents(env,call){
  if(env.AKT_STRIPE_WEBHOOK_SECRET)return;
  const kv=env.AKT_BILLING;
  let record=await kv.get("stripe-hook-v1","json");
  if(record){
    await openSigningSecret(env,record);
    const current=await call("webhook_endpoints/"+record.id);
    if(!current.livemode||current.url!==hookTarget||current.status!=="enabled"||
       !eventTypes.every(type=>current.enabled_events?.includes(type)))throw Error("webhook disabled");
    return;
  }
  const form={url:hookTarget,description:"AKT語学 プレミアム・MAX",api_version:"2026-11-18.endive"};
  eventTypes.forEach((type,i)=>{form["enabled_events["+i+"]"]=type;});
  const created=await call("webhook_endpoints",form,"akt-languages-billing-hooks-v1");
  if(!created.livemode||created.status!=="enabled"||!created.secret||created.url!==hookTarget)throw Error("webhook unavailable");
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const enc=await crypto.subtle.encrypt({name:"AES-GCM",iv},await sealingKey(env),new TextEncoder().encode(created.secret));
  await kv.put("stripe-hook-v1",JSON.stringify({id:created.id,iv:[...iv],enc:[...new Uint8Array(enc)]}));
}
async function billingEvent(request,env){
  if(request.method!=="POST"||new URL(request.url).origin!==DOMAIN)return sendPlan({error:"forbidden"},403);
  const signature=request.headers.get("Stripe-Signature");
  if(!signature)return sendPlan({error:"signature"},400);
  try{
    const kv=env.AKT_BILLING;
    const secret=env.AKT_STRIPE_WEBHOOK_SECRET||await openSigningSecret(env,await kv.get("stripe-hook-v1","json"));
    const raw=await request.text();
    if(!await verifyStripeSignature(secret,signature,raw))return sendPlan({error:"signature"},400);
    const event=JSON.parse(raw),s=event.data?.object,meta=s?.metadata;
    if(!event.livemode||!eventTypes.includes(event.type)||s?.object!=="checkout.session"||
       !s.livemode||s.mode!=="subscription"||meta?.billing!=="v2"||!Object.hasOwn(PRODUCTS,meta.service)||
       !Object.hasOwn(PRICES,meta.plan)||!s.id||!s.subscription||!s.customer||!meta.proof_hash)return sendPlan({ignored:true});
    if(event.type!=="checkout.session.async_payment_failed"&&s.payment_status==="paid"&&s.status==="complete"&&
       s.currency==="jpy"&&s.amount_total===amount(meta.service,meta.plan)){
      const key=await receiptKey(s);
      if(!await kv.get(key))await kv.put(key,"1");
    }
    return sendPlan({received:true});
  }catch{return sendPlan({error:"retry"},503);}
}
