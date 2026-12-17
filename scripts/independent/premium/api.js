// Separate subscriptions on aktlanguages.com. Stripe is the source of truth.
// The browser keeps a 256-bit proof. Stripe metadata only contains its digest.
// A checkout session id alone is never sufficient to obtain a subscription key.
const PRODUCTS = Object.freeze({korean:"韓国語",english:"英語",meicho:"名著クイズ",quiz:"AKTクイズ",max:"MAX（全4サービス）"});
const PRICES = Object.freeze({month:480, year:3800});
// Public account identifier, never an API credential. Block sales on another account.
const ACCOUNT_ID = "acct_1UiTEoRhoO8huRmL";
const accountReadyForSales=(account,live)=> (!live || account.id===ACCOUNT_ID) &&
  account.charges_enabled===true && account.capabilities?.card_payments==="active";
const amount=(app,plan)=>(app==="max"?{month:1280,year:9800}:PRICES)[plan];
const productId=app=>"akt_languages_"+app+"_v1";
const DOMAIN = "https://aktlanguages.com";
const sendPlan = (value,status=200) => new Response(JSON.stringify(value),{
  status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store"}
});
async function digest(value){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
}
const lookup=(app,plan)=>"akt-v1-"+app+"-"+plan+"-"+amount(app,plan);
function validPrice(p,app,plan,live){
  return p?.livemode===live && p.product===productId(app) && p.currency==="jpy" && p.unit_amount===amount(app,plan) &&
    p.recurring?.interval===plan && p.recurring.interval_count===1 &&
    p.recurring.usage_type==="licensed" && p.lookup_key===lookup(app,plan);
}
function stripeClient(key){
  return async (path,form,idempotency)=>{
    const headers={Authorization:"Bearer "+key,"Stripe-Version":"2026-11-18.endive"};
    if(idempotency)headers["Idempotency-Key"]=idempotency;
    const resp=await fetch("https://api.stripe.com/v1/"+path,{
      method:form?"POST":"GET",headers,body:form?new URLSearchParams(form):undefined,
      // Pages with our compatibility date rejects redirect:"error" before sending.
      // Keep the bearer token on the Stripe origin and reject 3xx via resp.ok.
      redirect:"manual",signal:AbortSignal.timeout(8000)
    });
    if(!resp.ok){
      const err=Error(resp.status===404?"missing":"unavailable");
      const detail=(await resp.json().catch(()=>null))?.error;
      const step=path.split(/[/?]/)[0];
      const allowed=["account","webhook_endpoints","billing_portal","prices","products","checkout"];
      const fields=["integration_identifier","api_version","id","url","mode","payment_method_types","currency","line_items","metadata","lookup_key","features","subscription_data","custom_text"];
      const issues=["api_key_expired","parameter_unknown","parameter_missing","permission_error","invalid_api_key","resource_missing","invalid_request_error","account_invalid","idempotency_error","rate_limit"];
      err.diagnostic={step:allowed.includes(step)?step:"other",write:!!form,status:resp.status,
        field:fields.find(f=>detail?.param?.split?.("[")[0]===f),
        issue:issues.find(c=>detail?.code===c||detail?.type===c),
        permissions:String(detail?.message||"").match(/\brak_[a-z_]{2,48}_(?:read|write)\b/g)?.slice(0,5),
        version:/invalid stripe version|invalid api version/i.test(detail?.message||"")};
      throw err;
    }
    return resp.json();
  };
}
async function priceFor(call,app,plan,live){
  const code=lookup(app,plan);
  const list=await call("prices?lookup_keys%5B%5D="+code);
  let price=list.data?.[0];
  if(!price){
    const id=productId(app);
    let product;
    try{product=await call("products/"+id);}
    catch(e){
      if(e.message!=="missing")throw e;
      product=await call("products",{id,name:"AKT語学 "+PRODUCTS[app]+" プレミアム","metadata[service]":app},"product-"+id);
    }
    if(product.id!==id||!product.active||product.livemode!==live||product.metadata?.service!==app)throw Error("product mismatch");
    price=await call("prices",{
      lookup_key:code, currency:"jpy",unit_amount:String(amount(app,plan)),
      "recurring[interval]":plan,"recurring[interval_count]":"1",
      product:id,tax_behavior:"inclusive",
      "metadata[service]":app
    },"price-"+code);
  }
  if(!price.active||!validPrice(price,app,plan,live))throw Error("price mismatch");
  return price.id;
}
async function portalConfig(call,live){
  const tag="akt-languages-portal-v1";
  const list=await call("billing_portal/configurations?active=true&limit=100");
  let config=list.data.find(c=>c.metadata?.app===tag);
  if(!config){
    config=await call("billing_portal/configurations",{
      "metadata[app]":tag,
      "business_profile[privacy_policy_url]":DOMAIN+"/korean/privacy",
      "business_profile[terms_of_service_url]":DOMAIN+"/korean/terms",
      "features[invoice_history][enabled]":"true",
      "features[payment_method_update][enabled]":"true",
      "features[subscription_cancel][enabled]":"true",
      "features[subscription_cancel][mode]":"at_period_end",
      "features[subscription_update][enabled]":"false"
    },tag);
  }
  const options=config.features;
  if(!config.active || config.livemode!==live || !options?.subscription_cancel?.enabled ||
     options.subscription_cancel.mode!=="at_period_end" || options.subscription_update?.enabled ||
     !options.payment_method_update?.enabled) throw Error("portal unavailable");
  return config.id;
}
async function plansAPI(request,env,action){
  const base=new URL(request.url);
  const local=["localhost","127.0.0.1"].includes(base.hostname) && base.protocol==="http:";
  const live=base.origin===DOMAIN;
  if((!live&&!local)||request.headers.get("Origin")!==base.origin ||
     !request.headers.get("Content-Type")?.startsWith("application/json"))return sendPlan({error:"forbidden"},403);
  const key=(live?env.AKT_STRIPE_SECRET_KEY:env.AKT_STRIPE_TEST_KEY)?.trim();
  const enabled=live?/^(sk|rk)_live_[a-zA-Z0-9_]+$/.test(key):/^(sk|rk)_test_[a-zA-Z0-9_]+$/.test(key);
  const bad=()=>sendPlan({error:"invalid"},400);
  const unavailable=()=>sendPlan({error:"unavailable"},503);
  const denied=()=>sendPlan({error:"invalid_key"},401);
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=="object")return bad();
  const {app,plan,proof}=body;
  const call=stripeClient(key);
  const sales=enabled && env.AKT_SALES_PAUSED!=="1" && (!live||!!env.AKT_BILLING);
  try{
    if(action==="availability"){
      if(!sales)return sendPlan({available:false});
      if(request.headers.has("X-AKT-Readiness") && Date.now()<1797571790000 &&
         await digest(request.headers.get("X-AKT-Probe")||"")==="4aa78bcd1920552e364991db17d7acbf25b478df159f2feb94638e97ac0b7402"){
        const result=await checkSalesRead(request.headers.get("X-AKT-Readiness"),call);
        return sendPlan(result);
      }
      const account=await call("account");
      return sendPlan({available:accountReadyForSales(account,live)});
    }
    if(typeof app!=="string"||!Object.hasOwn(PRODUCTS,app))return bad();
    if(!enabled)return unavailable();
    const home=base.origin+"/premium/?app="+app;
    if(action==="checkout"){
      if(!sales)return unavailable();
      if(typeof plan!=="string"||!Object.hasOwn(PRICES,plan)||typeof proof!=="string"||!/^[a-f0-9]{64}$/.test(proof))return bad();
      const account=await call("account");
      if(!accountReadyForSales(account,live))return unavailable();
      if(live)await prepareBillingEvents(env,call);
      const hash=await digest(proof);
      // Ensure cancellation is available before offering a checkout session.
      const config=await portalConfig(call,live);
      const price=await priceFor(call,app,plan,live);
      const params={
        mode:"subscription",locale:"ja",integration_identifier:"akt_languages_checkout_rkawspen",
        "line_items[0][price]":price,"line_items[0][quantity]":"1",
        success_url:home+"&session_id={CHECKOUT_SESSION_ID}",cancel_url:home+"&cancelled=1",
        "custom_text[submit][message]":PRODUCTS[app]+"の契約です。初回と更新日に"+(plan==="year"?"年額":"月額")+amount(app,plan).toLocaleString("ja-JP")+"円（税込）が請求されます。解約まで自動更新されます。"
      };
      for(const [name,value] of Object.entries({service:app,plan,proof_hash:hash,portal:config,billing:"v2"})){
        params["metadata["+name+"]"]=value;
        params["subscription_data[metadata]["+name+"]"]=value;
      }
      const session=await call("checkout/sessions",params,"akt-subscribe-"+app+"-"+hash);
      if(session.livemode!==live || !session.url || !session.id)return unavailable();
      return sendPlan({url:session.url,session:session.id});
    }
    let subId,secret,session;
    if(action==="claim"||action==="cancel"){
      if(typeof body.session_id!=="string"||typeof proof!=="string"||!/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(body.session_id)||!/^[a-f0-9]{64}$/.test(proof))return bad();
      session=await call("checkout/sessions/"+body.session_id);
      if(session.livemode!==live||session.mode!=="subscription"||session.metadata?.service!==app||
        session.metadata?.proof_hash!==await digest(proof))return denied();
      if(action==="cancel"){
        if(session.status==="open"){
          const expired=await call("checkout/sessions/"+body.session_id+"/expire",{});
          if(expired.status!=="expired")return unavailable();
        }else if(session.status!=="expired")return bad();
        return sendPlan({cancelled:true});
      }
      if(session.status!=="complete" || session.payment_status!=="paid")
        return sendPlan({error:session.status==="expired"?"expired":"not_paid",url:session.status==="open"?session.url:null},402);
      subId=session.subscription;secret=proof;
    }else{
      const m=/^akt2\.([a-z]+)\.(sub_[a-zA-Z0-9]+)\.([a-f0-9]{64})$/.exec(String(body.key||""));
      if(!m||m[1]!==app)return denied();
      [, ,subId,secret]=m;
    }
    if(!/^sub_[a-zA-Z0-9]+$/.test(subId))return denied();
    if(action==="claim"&&live&&session.metadata?.billing==="v2"){
      const claimKey=await receiptKey(session);
      if(!await env.AKT_BILLING.get(claimKey))return sendPlan({error:"confirming"},409);
    }
    const sub=await call("subscriptions/"+subId);
    const meta=sub.metadata||{},item=sub.items?.data?.[0];
    if(sub.livemode!==live || sub.id!==subId || meta.service!==app || meta.proof_hash!==await digest(secret) ||
      !Object.hasOwn(PRICES,meta.plan) || sub.items?.data?.length!==1 || item?.quantity!==1 ||
      !validPrice(item.price,app,meta.plan,live) || (session&&(session.customer!==sub.customer||meta.plan!==session.metadata.plan)))return denied();
    if(action==="portal"){
      const config=await portalConfig(call,live);
      const portal=await call("billing_portal/sessions",{customer:sub.customer,configuration:config,return_url:home,locale:"ja"});
      return sendPlan({url:portal.url});
    }
    const until=(item.current_period_end??sub.current_period_end??0)*1000;
    const current=sub.status==="active"&&until>Date.now()&&!sub.pause_collection;
    let refunded=false;
    if(current && env.AKT_VERIFY_REFUNDS==="1"){
      try{refunded=await currentInvoiceRefunded(call,sub.latest_invoice,sub.customer,amount(app,meta.plan),live);}
      catch{return unavailable();}
    }
    const active=current&&!refunded;
    // A refunded customer still needs their verified key to stop renewals.
    if(action==="claim"&&!current)return sendPlan({error:"not_paid"},402);
    return sendPlan({app,active,refunded,until,plan:meta.plan,cancelAtEnd:!!(sub.cancel_at_period_end||sub.cancel_at),
      paymentIssue:refunded||["past_due","unpaid","incomplete","paused"].includes(sub.status)||Boolean(sub.pause_collection),
      ...(action==="claim"?{key:"akt2."+app+"."+subId+"."+secret}:{})});
  }catch(error){
    if(live&&env.AKT_BILLING&&sales&&["availability","checkout"].includes(action)){
      const data=error.diagnostic||{step:"internal",timeout:error.name==="TimeoutError"};
      const k="setup-error-v1-"+action;
      try{
        if(!await env.AKT_BILLING.get(k))await env.AKT_BILLING.put(k,JSON.stringify(data),{expirationTtl:120});
      }catch{}
    }
    if(error.message==="missing"&&["status","claim","portal"].includes(action))return denied();
    return unavailable();
  }
}

// Rollout check on the existing availability route only. An exact timestamp
// before Stripe existed keeps customer and payment data out of these reads.
async function checkSalesRead(resource,call){
  const queries={
    invoice_payments:"invoice_payments?created=1&limit=1&status=paid&expand%5B%5D=data.payment.payment_intent",
    payment_intents:"payment_intents?created=1&limit=1",
    refunds:"refunds?created=1&limit=1",
    checkout:"checkout/sessions?customer_details%5Bemail%5D=akt-overlap-check%40example.invalid&status=complete&limit=1&expand%5B%5D=data.subscription"
  };
  if(!Object.hasOwn(queries,resource))return {available:false};
  try{
    const result=await call(queries[resource]);
    return {available:result.object==="list"&&result.data?.length===0};
  }catch(e){
    return {available:false,status:e.stripeStatus||e.diagnostic?.status||0,
      permission:e.diagnostic?.permissions?.[0]||e.readScope||null};
  }
}
