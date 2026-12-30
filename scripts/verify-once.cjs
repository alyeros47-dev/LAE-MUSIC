'use strict';
const {Pool}=require('pg');
const {recoverable}=require('../lib/payments/credit-payment-recovery');
const credits=require('../lib/prepaid-credits');
const {inventory,serviceValid}=require('./audit-existing-service.cjs');
const cutoff=Date.parse('2026-12-30T13:35:00Z');
const current=()=>Date.now()>=cutoff && Date.now()<cutoff+20*60000;
let stage='context';
async function main(){
 const e=process.env;
 if(!current()||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_ACTOR!=='alyeros47-dev'||e.GITHUB_REPOSITORY!=='alyeros47-dev/LAE-MUSIC'||e.GITHUB_REF!=='refs/heads/ops/check-30dec-1335'||!e.RENDER_API_KEY)throw Error();
 stage='connection';
 const get=async path=>{
  const res=await fetch('https://api.render.com/v1/services/srv-db84s7m89jmc73c7l9rg'+path,{headers:{Authorization:'Bearer '+e.RENDER_API_KEY},signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!res.ok)throw Error();
  return res.json();
 };
 const service=await get('');
 if(!serviceValid(service)||service.ownerId!=='tea-das55rjbc2fs739ccegg'||service.branch!=='main')throw Error();
 const env=inventory(await get('/env-vars'));
 if(!env.DATABASE_URL||env.LAE_REVIEW_ENVIRONMENT||env.LAE_REVIEW_TEST_ACCESS)throw Error();
 const adapter=require('../lib/payments/monnify-runtime').adapter(env);
 if(!adapter.configured||!adapter.verified)throw Error();
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:2,statement_timeout:20000});
 try{return await check(pool,adapter,env);}finally{await pool.end();}
}
const select=`SELECT a.id,a.reference,a.quote_id,a.order_id,a.provider,a.mode,a.merchant_id,a.status,a.created_at,
 o.artist_id,o.kind,o.status AS state,q.charge_minor,q.charge_currency,
 r.order_id IS NOT NULL AS receipt,l.order_id IS NOT NULL AS allocated,
 (r.payment_id=a.reference AND r.merchant_id=a.merchant_id AND r.provider=a.provider
 AND l.artist_id=o.artist_id AND l.quantity=t.quantity) AS correct,
 (${credits.VALID.replaceAll('l.order_id','o.id')}) AS clear
 FROM payment_checkout_attempts a JOIN commerce_orders o ON o.id=a.order_id
 JOIN prepaid_order_terms t ON t.order_id=o.id
 JOIN payment_checkout_quotes q ON q.id=a.quote_id AND q.order_id=o.id
 LEFT JOIN commerce_receipts r ON r.order_id=o.id LEFT JOIN prepaid_lots l ON l.order_id=o.id
 WHERE o.kind='prepaid_generation_credits' AND a.provider='monnify' AND a.mode='live'`;
async function check(pool,adapter,env){
 stage='orders';
 const find=async()=> (await pool.query(select+` AND a.created_at <= $1::timestamptz
 AND (a.created_at >= $1::timestamptz - interval '2 hours' OR o.paid_at >= $1::timestamptz - interval '2 hours'
 OR (o.status='pending' AND a.created_at >= now()-interval '48 hours'))
 ORDER BY a.created_at DESC LIMIT 16`,[new Date(cutoff)])).rows;
 const rows=await find();
 const recent=rows.filter(a=>+a.created_at>=cutoff-7200000||a.state==='paid');
 const scope=recent.length?recent:rows;
 if(!scope.length)return 'no_checkout';
 if(rows.length>=16&&(!recent.length||recent.length===16))return 'too_many';
 stage='provider';
 const paid=[];
 let unresolved=false,missing=false;
 for(const a of scope){
  let p;
  try{p=await adapter.retrievePayment(a.reference);}catch(err){
   unresolved=true;
   if(err.message==='Invalid Monnify amount.')missing=true;
   continue;
  }
  if(p.status!=='paid'){
   if(a.receipt||a.allocated||a.state==='paid')return 'status_discrepancy';
   continue;
  }
  if(p.reference!==a.reference||p.id!==a.reference||!p.providerTransactionId||p.mode!=='live'||p.merchantId!==adapter.merchantId||a.merchant_id!==adapter.merchantId||p.currency!=='NGN'||p.currency!==a.charge_currency)return 'binding_review';
  if(p.orderId!==a.order_id||p.quoteId!==a.quote_id)return 'metadata_review';
  if(!Number.isSafeInteger(p.amountMinor)||p.amountMinor<=0||p.amountMinor!==Number(a.charge_minor))return 'amount_review';
  paid.push({a,p});
 }
 if(paid.length>1)return 'multiple_confirmations';
 if(unresolved)return missing?'amount_unavailable':'verification_incomplete';
 if(!paid.length)return recent.length?'no_recent_confirmation':'no_confirmation';
 const [{a,p}]=paid;
 if(!a.clear)return 'review';
 let attempted=false;
 if(!a.allocated&&!a.receipt){
  if(!recoverable({order:{id:a.order_id,kind:a.kind,status:a.state},attempt:a,payment:p,adapter})||!current())return 'outside_recovery';
  stage='recheck';
  const fresh=await find();
  const b=fresh.find(x=>x.id===a.id);
  if(!b||!b.clear||b.artist_id!==a.artist_id||fresh.some(x=>!rows.some(y=>y.id===x.id)))return 'changed';
  if(!b.allocated&&!b.receipt&&b.state==='pending'){
   stage='reconciliation';
   attempted=true;
   try{await require('../lib/payments/monnify-control').create({pool,env}).artistVerify(b.artist_id,b.id);}catch{}
  }
 }
 stage='receipt';
 const final=(await pool.query(select+' AND a.id=$1',[a.id])).rows[0];
 if(!final||final.artist_id!==a.artist_id||!final.clear||!final.receipt||!final.allocated||!final.correct||final.state!=='paid'||final.status!=='paid')return attempted?'confirmed_not_reconciled':'ledger_review';
 stage='wallet';
 const lot=(await credits.wallet(pool,a.artist_id)).lots.find(l=>l.order_id===a.order_id);
 if(!lot||lot.expired||!await credits.hasAccess(pool,a.artist_id))return 'access_review';
 if(lot.remaining_generations<1)return 'allocated_used_or_reserved';
 return attempted?'verified_recovered_available':'verified_already_available';
}
if(require.main===module)main().catch(()=> 'blocked_'+stage).then(status=>{
 const key=require('node:fs').readFileSync(__dirname+'/verification-return.pub');
 const sealed=require('node:crypto').publicEncrypt({key,oaepHash:'sha256'},Buffer.from(status));
 console.log('::notice::Receipt '+sealed.toString('base64'));
});
module.exports={check,select};
