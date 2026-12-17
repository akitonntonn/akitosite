// Both independent bundles include this server-only code. These plans have
// one card payment in JPY per invoice. Never infer a refund from an event's
// amount: re-read the current invoice so retries and old refunds are harmless.
async function currentInvoiceRefunded(call, invoice, customer, yen, live) {
  const id = typeof invoice === "string" ? invoice : invoice?.id;
  if (!/^in_[a-zA-Z0-9_]+$/.test(id) || !customer) throw Error("invoice unavailable");
  const params = new URLSearchParams({
    invoice:id, status:"paid", limit:"2",
    "expand[]":"data.payment.payment_intent.latest_charge"
  });
  const list = await call("invoice_payments?" + params);
  const payment = list.data?.[0];
  if (list.has_more || list.data?.length !== 1 || payment.invoice !== id ||
      payment.livemode !== live || payment.status !== "paid" ||
      payment.amount_paid !== yen || payment.currency !== "jpy") throw Error("payment not reconciled");
  const intent = payment.payment?.payment_intent;
  const charge = intent?.latest_charge;
  if (payment.payment?.type !== "payment_intent" || intent?.status !== "succeeded" ||
      intent.customer !== customer || intent.livemode !== live ||
      !/^ch_[a-zA-Z0-9_]+$/.test(charge?.id) || charge.customer !== customer ||
      charge.livemode !== live || charge.payment_intent !== intent.id || !charge.paid ||
      charge.currency !== "jpy" || charge.amount_captured !== yen ||
      !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 ||
      charge.amount_refunded > yen) throw Error("charge not reconciled");
  if (charge.amount_refunded < yen) return false;

  // Pending or failed refunds must not revoke paid time.
  const refunds = await call("refunds?" + new URLSearchParams({charge:charge.id, limit:"100"}));
  if (refunds.has_more || !Array.isArray(refunds.data)) throw Error("ambiguous refunds");
  const seen = new Set();
  let total = 0;
  for (const r of refunds.data) {
    if (!r.id || seen.has(r.id) || r.charge !== charge.id || r.currency !== "jpy" ||
        !Number.isSafeInteger(r.amount) || r.amount <= 0) throw Error("invalid refund");
    seen.add(r.id);
    if (r.status === "succeeded") total += r.amount;
  }
  if (total > yen) throw Error("ambiguous total");
  return total === yen;
}

const paymentChangeEvents = [
  "charge.refunded", "refund.created", "refund.updated", "refund.failed",
  "charge.dispute.created", "radar.early_fraud_warning.created"
];

async function billingCustomer(call, event, live) {
  const obj = event.data.object;
  if (event.type.startsWith("refund.") || event.type === "charge.dispute.created" ||
      event.type === "radar.early_fraud_warning.created") {
    // Our Checkout card payments use PaymentIntents. No Charges read scope
    // is required for notification routing. Never grant access from an event.
    if (!obj.payment_intent) return null;
    if (!/^pi_[a-zA-Z0-9_]+$/.test(obj.payment_intent)) throw Error("bad intent");
    const intent = await call("payment_intents/" + obj.payment_intent);
    if (intent.id !== obj.payment_intent || intent.livemode !== live ||
        (obj.charge && intent.latest_charge !== obj.charge)) return null;
    return intent.customer;
  }
  return obj.customer;
}

// Only a verified, paid Checkout can trigger a comparison. Email is a
// search hint, never a credential or permission to share a portal.
async function checkoutOverlap(call, session, matches) {
  const email = session.customer_details?.email?.trim();
  if (!email || email.length > 254 || !session.subscription) return false;
  const args = new URLSearchParams({
    "customer_details[email]":email, status:"complete", limit:"50",
    "expand[]":"data.subscription"
  });
  for (let page=0; page<4; page++) {
    const list = await call("checkout/sessions?" + args);
    for (const other of list.data) {
      if (other.id === session.id || other.mode !== "subscription" ||
          other.status !== "complete" || other.payment_status !== "paid" ||
          other.livemode !== session.livemode ||
          other.customer_details?.email?.trim().toLowerCase() !== email.toLowerCase()) continue;
      const sub = other.subscription;
      if (typeof sub === "string") throw Error("subscription not expanded");
      if (!sub?.id || sub.id === session.subscription || sub.customer !== other.customer ||
          sub.livemode !== session.livemode ||
          !["active","trialing","past_due","unpaid","paused"].includes(sub.status)) continue;
      if (matches(sub)) return true;
    }
    if (!list.has_more) return false;
    const last = list.data.at(-1)?.id;
    if (!last || last === args.get("starting_after")) break;
    args.set("starting_after",last);
  }
  throw Error("checkout review incomplete");
}

// Fixed empty reads only, during release verification. Return no Stripe data.
async function refundReadCheck(call){
  return Promise.all([
    'invoice_payments?created=1&limit=1&status=paid&expand%5B%5D=data.payment.payment_intent',
    'payment_intents?created=1&limit=1',
    'refunds?created=1&limit=1'
  ].map(async path=>{
    try{
      const r=await call(path);
      return r.object==='list' && r.data?.length===0 && !r.has_more ? 200 : 0;
    }catch(e){return e.stripeStatus || e.diagnostic?.status || 0}
  }));
}
