'use strict';
// A quote deadline stops NEW checkout initiation. It must not strand money
// independently confirmed as paid against the original immutable credit quote.
// Recovery is bounded, live-Monnify-only, and never changes an amount or account.
function recoverable({order,attempt,payment,adapter},now=Date.now()){
 const created=new Date(attempt?.created_at).getTime();
 return ['prepaid_generation_credits','recording_month'].includes(order?.kind)&&order.status==='pending'&&
  attempt?.provider==='monnify'&&attempt.mode==='live'&&adapter?.name==='monnify'&&adapter.mode==='live'&&
  ['ready','review','initializing'].includes(attempt.status)&&Number.isFinite(created)&&created<=now&&created>=now-48*3600000&&
  payment?.status==='paid'&&payment.mode==='live'&&payment.id===attempt.reference&&payment.reference===attempt.reference&&
  payment.orderId===order.id&&payment.quoteId===attempt.quote_id&&
  payment.merchantId===adapter.merchantId&&attempt.merchant_id===adapter.merchantId&&
  payment.currency===attempt.charge_currency&&Number.isSafeInteger(payment.amountMinor)&&payment.amountMinor>0&&payment.amountMinor===Number(attempt.charge_minor);
}
module.exports={recoverable};
