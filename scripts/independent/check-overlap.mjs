// Read-only fixtures. No secrets, external calls, or real customer data.
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
const {overlap}=runInNewContext(readFileSync("invoice-payment.js","utf8")+
  "\n({overlap:checkoutOverlap})",{URLSearchParams});
const s={customer_details:{email:"buyer@example.invalid"},livemode:false,id:"cs_this",subscription:"sub_this"};
const other={...s,id:"cs_other",payment_status:"paid",mode:"subscription",status:"complete",
  customer:"cus_other",subscription:{id:"sub_other",status:"active",livemode:false,customer:"cus_other"}};
const test=diff=>overlap(async()=>({data:[{...other,...diff}]}),s,()=>true);
assert.equal(await test({}),true);
for(const diff of [{id:s.id},{livemode:true},{customer_details:{email:"different@example.invalid"}},
    {payment_status:"unpaid"},{customer:"cus_mismatch"},{subscription:{...other.subscription,id:s.subscription}},
    {subscription:{...other.subscription,status:"canceled"}}])assert.equal(await test(diff),false);
let pages=0;
assert.equal(await overlap(async path=>{
  if(++pages===1)return {data:[{...other,id:s.id}],has_more:true};
  assert.ok(path.includes("starting_after=cs_this"));return {data:[other],has_more:false};
},s,()=>true),true);
console.log("Identity, replay, email matching and pagination OK");
