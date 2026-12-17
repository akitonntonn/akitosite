// Read-only fixtures. No secrets, external calls, or real customer data.
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const {verify}=runInNewContext(readFileSync("invoice-payment.js","utf8")+
  "\n({verify:currentInvoiceRefunded})",{URLSearchParams});
const intent={id:"pi_card",customer:"cus_paid",status:"succeeded",amount_received:480,
  currency:"jpy",latest_charge:"ch_card",livemode:false};
const payment={status:"paid",invoice:"in_paid",amount_paid:480,currency:"jpy",livemode:false,
  payment:{type:"payment_intent",payment_intent:intent}};
const first={id:"re_one",payment_intent:"pi_card",charge:"ch_card",currency:"jpy",amount:100,status:"succeeded"};
const rest={...first,id:"re_two",amount:380};
function check(refunds,more=false,payments=[payment]){
  return verify(async path=>{
    const [resource,q]=path.split("?"),params=new URLSearchParams(q);
    if(resource==="invoice_payments"){
      assert.equal(params.get("expand[]"),"data.payment.payment_intent");
      assert.equal(params.get("invoice"),"in_paid");
      return {data:payments,has_more:false};
    }
    assert.equal(resource,"refunds");
    assert.equal(params.get("payment_intent"),intent.id);
    return {data:refunds,has_more:more};
  },"in_paid","cus_paid",480,false);
}
assert.equal(await check([]),false);
assert.equal(await check([first,rest]),true);
for(const status of ["pending","failed","canceled","requires_action"])
  assert.equal(await check([first,{...rest,status}]),false);
for(const diff of [{payment_intent:"pi_old"},{charge:"ch_old"},{currency:"usd"},{id:first.id},{amount:400}])
  await assert.rejects(check([first,{...rest,...diff}]));
await assert.rejects(check([first,rest],true));
await assert.rejects(check([],false,[payment,payment]));
await assert.rejects(check([],false,[{...payment,livemode:true}]));
console.log("Refund amount, identity, status and replay checks OK");
