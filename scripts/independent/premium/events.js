// Receipts unlock claim only. Audit markers never grant or revoke access.
const hookTarget=DOMAIN+"/api/plans/webhook";
const checkoutEvents=["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed"];
const eventTypes=[...checkoutEvents,...paymentChangeEvents,
  "invoice.paid","invoice.payment_failed","customer.subscription.created","customer.subscription.updated",
  "customer.subscription.deleted","customer.subscription.paused","customer.subscription.resumed"];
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
       !checkoutEvents.every(type=>current.enabled_events?.includes(type)))throw Error("webhook disabled");
    // Existing endpoints are extended separately by the operator.
    if(!eventTypes.every(type=>current.enabled_events.includes(type)))console.warn("AKT billing: incomplete lifecycle events");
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
// A matching email is only a signal for the operator. It is NOT proof of
// ownership and must never expose a different customer's portal or key.
async function reviewOverlap(s,env){
  const call=stripeClient(env.AKT_STRIPE_SECRET_KEY);
  const review=await checkoutOverlap(call,s,sub=>{
    const app=sub.metadata?.service;
    return sub.metadata?.billing==="v2" && Object.hasOwn(PRODUCTS,app) &&
      sub.items?.data?.[0]?.price?.product===productId(app) &&
      (app===s.metadata.service||app==="max"||s.metadata.service==="max");
  });
  if(review){
    const key="review-overlap:"+await digest(s.id);
    if(!await env.AKT_BILLING.get(key)){
      await env.AKT_BILLING.put(key,JSON.stringify({service:s.metadata.service,created:s.created}),{expirationTtl:2592000});
      console.warn("AKT subscription overlap: review paid checkouts",s.metadata.service,s.created);
    }
  }
}
async function refundKey(sub){
  return "refund-check:"+await digest(JSON.stringify([sub.id,sub.customer,sub.latest_invoice]));
}
async function recordBillingChange(event,env){
  const call=stripeClient(env.AKT_STRIPE_SECRET_KEY);
  const customer=await billingCustomer(call,event,true);
  if(!customer)return sendPlan({ignored:true});
  const list=await call("subscriptions?"+new URLSearchParams({customer,status:"all",limit:"100"}));
  if(list.has_more)throw Error("ambiguous customer");
  const related=list.data.filter(sub=>sub.customer===customer && sub.livemode &&
    sub.metadata?.billing==="v2" && Object.hasOwn(PRODUCTS,sub.metadata.service) &&
    sub.items?.data?.[0]?.price?.product===productId(sub.metadata.service));
  if(!related.length)return sendPlan({ignored:true});
  if(!/^evt_[a-zA-Z0-9_]+$/.test(event.id))throw Error("missing event");
  // Bind the marker to one invoice. Never infer money or access from
  // the event payload, replay count, or an eventually consistent KV value.
  if(refundNotice(event.type)||event.type==="customer.subscription.resumed"){
    if(related.length>10)throw Error("billing review required");
    for(const sub of related){
      const {service,plan}=sub.metadata;
      if(!["active","paused"].includes(sub.status)||!sub.latest_invoice||!Object.hasOwn(PRICES,plan)||
         !validPrice(sub.items.data[0].price,service,plan,true))continue;
      const full=await currentInvoiceRefunded(call,sub.latest_invoice,customer,amount(service,plan),true);
      if(full){
        const key=await refundKey(sub);
        if(!await env.AKT_BILLING.get(key))await env.AKT_BILLING.put(key,"1",{expirationTtl:34560000});
      }
    }
  }
  const auditKey="billing-event:"+await digest(event.id);
  if(!await env.AKT_BILLING.get(auditKey)){
    if(paymentChangeEvents.includes(event.type))console.warn("AKT billing review",event.type);
    await env.AKT_BILLING.put(auditKey,JSON.stringify({type:event.type,created:event.created}),{expirationTtl:2592000});
  }
  return sendPlan({received:true});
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
    if(!event.livemode||!eventTypes.includes(event.type))return sendPlan({ignored:true});
    if(!checkoutEvents.includes(event.type))return await recordBillingChange(event,env);
    if(s?.object!=="checkout.session"||
       !s.livemode||s.mode!=="subscription"||meta?.billing!=="v2"||!Object.hasOwn(PRODUCTS,meta.service)||
       !Object.hasOwn(PRICES,meta.plan)||!s.id||!s.subscription||!s.customer||!meta.proof_hash)return sendPlan({ignored:true});
    if(event.type!=="checkout.session.async_payment_failed"&&s.payment_status==="paid"&&s.status==="complete"&&
       s.currency==="jpy"&&s.amount_total===amount(meta.service,meta.plan)){
      const key=await receiptKey(s);
      if(!await kv.get(key))await kv.put(key,"1");
      // Store the receipt first so retrying a review cannot block claim.
      if(env.AKT_REVIEW_EMAIL_OVERLAP!=="0")await reviewOverlap(s,env);
    }
    return sendPlan({received:true});
  }catch{return sendPlan({error:"retry"},503);}
}
