'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{purchaseTotal}=require('../lib/payments/purchase-total');
test('existing purchase-charge policy exposes the exact payable total without changing credit prices or using withdrawal fees',()=>{
 for(const [currency,amount]of [['USD',150],['NGN',221435],['USD',7500]]){const q=purchaseTotal({id:'verified-server-quote',charge_currency:currency,charge_minor:amount,base_minor:150});assert.equal(q.purchase_minor,amount);assert.equal(q.service_charge_minor,0);assert.equal(q.total_payable_minor,amount);assert.equal(q.charge_minor,amount);}
 for(const charge_minor of [0,-1,1.1,Infinity,NaN,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>purchaseTotal({charge_minor}),e=>e.status===409);
 const q=purchaseTotal({charge_minor:150,service_charge_minor:9999,total_payable_minor:10149});assert.equal(q.service_charge_minor,0);assert.equal(q.total_payable_minor,150);
});
const {creditCharge,collectionFee}=require('../lib/payments/purchase-total');
const context={kind:'prepaid_generation_credits',provider:'monnify',currency:'NGN'};
test('customer processing fees include VAT on the collected total and preserve every credit purchase value',()=>{
 for(const amount of [1,150000,221435,225000,337500,562500,1125000,2250000,5625000,11250000,20000000]){
  const q=creditCharge(amount,context);assert(q.service_charge_minor>0);assert.equal(q.purchase_minor,amount);assert.equal(q.total_payable_minor-q.service_charge_minor,amount);assert.equal(collectionFee(q.total_payable_minor),q.service_charge_minor);assert(q.total_payable_minor-1-collectionFee(q.total_payable_minor-1)<amount,'use the smallest sufficient customer total');
 }
 assert.deepEqual(creditCharge(221435,context),{purchase_minor:221435,service_charge_minor:3630,total_payable_minor:225065,service_charge_policy:'credit-processing-2026-12-13-v1'});
 assert.equal(creditCharge(20000000,context).service_charge_minor,215000,'cap plus VAT');
 for(const changes of [{kind:'artist_subscription'},{kind:'studio_generation'},{premium:true},{provider:'paystack'},{currency:'USD'}])assert.equal(creditCharge(150000,{...context,...changes}).service_charge_minor,0);
});
test('new immutable charge snapshots are honored without retroactively repricing old quotes',()=>{
 const q=creditCharge(221435,context),snap={...q,policy_revision:q.service_charge_policy};assert.equal(purchaseTotal({charge_minor:q.total_payable_minor},snap).purchase_minor,221435);
 assert.equal(purchaseTotal({charge_minor:221435}).service_charge_minor,0);
 for(const bad of [{...snap,service_charge_minor:0},{...snap,purchase_minor:-1},{...snap,total_payable_minor:1}])assert.throws(()=>purchaseTotal({charge_minor:q.total_payable_minor},bad),e=>e.status===409);
});
