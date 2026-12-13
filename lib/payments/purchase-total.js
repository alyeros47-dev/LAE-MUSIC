'use strict';
const {fail}=require('../transactions');
// Existing purchase quotes contain the merchant charge for the product. There is
// no configured extra customer purchase surcharge. Withdrawal fees are separate.
// Expose an explicit breakdown without changing the quoted or collected amount.
function purchaseTotal(quote){
 const amount=Number(quote.charge_minor);
 if(!Number.isSafeInteger(amount)||amount<=0)throw fail(409,'A verified payment total is required.');
 return {...quote,purchase_minor:amount,service_charge_minor:0,total_payable_minor:amount,service_charge_policy:'no_additional_purchase_charge'};
}
module.exports={purchaseTotal};
