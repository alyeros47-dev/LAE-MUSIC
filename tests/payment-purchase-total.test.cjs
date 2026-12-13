'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{purchaseTotal}=require('../lib/payments/purchase-total');
test('existing purchase-charge policy exposes the exact payable total without changing credit prices or using withdrawal fees',()=>{
 for(const [currency,amount]of [['USD',150],['NGN',221435],['USD',7500]]){const q=purchaseTotal({id:'verified-server-quote',charge_currency:currency,charge_minor:amount,base_minor:150});assert.equal(q.purchase_minor,amount);assert.equal(q.service_charge_minor,0);assert.equal(q.total_payable_minor,amount);assert.equal(q.charge_minor,amount);}
 for(const charge_minor of [0,-1,1.1,Infinity,NaN,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>purchaseTotal({charge_minor}),e=>e.status===409);
 const q=purchaseTotal({charge_minor:150,service_charge_minor:9999,total_payable_minor:10149});assert.equal(q.service_charge_minor,0);assert.equal(q.total_payable_minor,150);
});
