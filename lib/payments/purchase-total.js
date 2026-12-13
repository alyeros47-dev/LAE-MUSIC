'use strict';
const {fail}=require('../transactions');
const policy=require('../../config/credit-purchase-charges.json');
const positive=n=>Number.isSafeInteger(n)&&n>0;
const ceil=(n,d)=>(n+d-1n)/d;
// Monnify deducts the collection fee from the entire collected amount. Include
// VAT and solve for the smallest gross amount that preserves the credit value.
// Integer arithmetic rounds at most one minor currency unit upward.
function collectionFee(amount,p=policy){
 if(!positive(amount)||!Number.isSafeInteger(p.basis_points)||p.basis_points<0||p.basis_points>9999||!Number.isSafeInteger(p.vat_basis_points)||p.vat_basis_points<0||p.vat_basis_points>10000||!Number.isSafeInteger(p.cap_minor)||p.cap_minor<0||p.basis_points*(10000+p.vat_basis_points)>=100000000)throw fail(409,'Processing charges are temporarily unavailable.');
 const rate=BigInt(p.basis_points),vat=BigInt(10000+p.vat_basis_points),raw=BigInt(amount)*rate,cap=BigInt(p.cap_minor)*10000n;
 return Number(ceil((raw<cap?raw:cap)*vat,100000000n));
}
function creditCharge(amount,context={},p=policy){
 if(!positive(amount))throw fail(409,'A verified credit value is required.');
 let total=amount;
 const applicable=p.enabled===true&&context.kind===p.kind&&context.provider===p.provider&&context.currency===p.currency&&!context.premium;
 if(applicable){if(p.customer_bears_processing_cost!==true||p.merchant_fee_handling!=='merchant_deduction_verified')throw fail(409,'Processing charges need verification.');let stable=false;for(let n=0;n<100;n++){const next=amount+collectionFee(total,p);if(!positive(next))throw fail(409,'Payment amount is out of range.');if(next===total){stable=true;break;}total=next;}if(!stable)throw fail(409,'Processing charge could not be verified.');}
 return {purchase_minor:amount,service_charge_minor:total-amount,total_payable_minor:total,service_charge_policy:applicable?p.revision:'no_additional_purchase_charge'};
}
// A saved quote uses its immutable snapshot. Older quotes keep their original
// zero-surcharge contract even after the current processing policy changes.
function purchaseTotal(quote,snapshot=null){
 const amount=Number(quote.charge_minor);
 if(!Number.isSafeInteger(amount)||amount<=0)throw fail(409,'A verified payment total is required.');
 const p=snapshot?Number(snapshot.purchase_minor):amount,fee=snapshot?Number(snapshot.service_charge_minor):0;
 if(!positive(p)||!Number.isSafeInteger(fee)||fee<0||p+fee!==amount||snapshot&&Number(snapshot.total_payable_minor)!==amount)throw fail(409,'The saved payment breakdown could not be verified.');
 return {...quote,purchase_minor:p,service_charge_minor:fee,total_payable_minor:amount,service_charge_policy:snapshot?.policy_revision||snapshot?.service_charge_policy||'no_additional_purchase_charge'};
}
module.exports={purchaseTotal,creditCharge,collectionFee};
