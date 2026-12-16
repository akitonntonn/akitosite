// Owner sandbox only. Paid memberships and production keys must stay separate.
function sandboxEnabled(env, user) {
  return user?.plan === 'owner' && /^(sk|rk)_test_[a-zA-Z0-9_]+$/.test(env.KONDATE_STRIPE_TEST_KEY ?? '');
}

async function sandboxBilling(origin,env, user, route, reply, fail) {
  if (!sandboxEnabled(env, user)) return fail(404, '決済テストは利用できません。');
  const yen = 480;
  const label = 'kondate-pro-v1';
  const home = origin + '/pro/?billing=';
  async function stripe(path, form, idempotency) {
    const headers = {Authorization: 'Bearer ' + env.KONDATE_STRIPE_TEST_KEY};
    if (idempotency) headers['Idempotency-Key'] = idempotency;
    const r = await fetch('https://api.stripe.com/v1/' + path, {
      method: form ? 'POST' : 'GET', headers, redirect:'manual',
      body: form ? new URLSearchParams(form) : undefined
    });
    if (!r.ok) throw Error('Stripe sandbox unavailable');
    const result = await r.json();
    if (result.livemode || result.data?.some(item => item.livemode)) throw Error('Unexpected mode');
    return result;
  }
  const db = env.DB;
  let customer = (await db.prepare('SELECT customer FROM sandbox_customers WHERE member_id=?').bind(user.id).first())?.customer;
  const checkout = route === 'POST /pro/api/billing/checkout';
  if (!customer && checkout) {
    const result = await stripe('customers', {'metadata[app]':label}, label+'-customer-'+user.id);
    if (!/^cus_\w+$/.test(result.id)) throw Error('Invalid customer');
    await db.prepare('INSERT INTO sandbox_customers VALUES (?,?) ON CONFLICT(member_id) DO NOTHING').bind(user.id,result.id).run();
    customer = (await db.prepare('SELECT customer FROM sandbox_customers WHERE member_id=?').bind(user.id).first()).customer;
  }
  if (!customer) return route === 'GET /pro/api/billing' ? reply(200,{yen,status:null}) : fail(409,'まだテスト契約がありません。');
  const query = new URLSearchParams({customer,limit:'100',status:'all'});
  const subscriptions = await stripe('subscriptions?' + query);
  if (subscriptions.has_more) return fail(409,'Stripeで契約一覧をご確認ください。');
  const current = subscriptions.data.find(s=>s.metadata?.app===label && !['canceled','incomplete_expired'].includes(s.status));
  if (route === 'GET /pro/api/billing') return reply(200,{yen,status:current?.status??null,cancelAtPeriodEnd:Boolean(current?.cancel_at_period_end)});
  if (route === 'POST /pro/api/billing/portal') {
    const portal = await stripe('billing_portal/sessions',{customer,return_url:home+'return',...(env.KONDATE_PORTAL_CONFIG?{configuration:env.KONDATE_PORTAL_CONFIG}:{})});
    return reply(200,{url:portal.url});
  }
  if (!checkout) return fail(404,'この操作は利用できません。');
  if (current) return fail(409,'契約があります。ページを更新して契約管理を開いてください。');
  query.set('status','open');
  const open = await stripe('checkout/sessions?' + query);
  const pending = open.data.find(s=>s.metadata?.app===label && s.mode==='subscription');
  if (pending) return reply(200,{url:pending.url});
  if (open.has_more) return fail(409,'Stripeで決済状況をご確認ください。');
  const session = await stripe('checkout/sessions',{
    customer,mode:'subscription',locale:'ja',success_url:home+'success',cancel_url:home+'cancel',
    'metadata[app]':label,'subscription_data[metadata][app]':label,
    'line_items[0][quantity]':'1','line_items[0][price_data][currency]':'jpy',
    'line_items[0][price_data][unit_amount]':String(yen),
    'line_items[0][price_data][recurring][interval]':'month',
    'line_items[0][price_data][product_data][name]':'AKT献立 Pro（テスト）'
  },label+'-checkout-'+customer+'-'+Math.floor(Date.now()/60000));
  return reply(200,{url:session.url});
}
