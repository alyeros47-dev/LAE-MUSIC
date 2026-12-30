'use strict';
const {Pool}=require('pg');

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
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:2,statement_timeout:20000,options:'-c default_transaction_read_only=on'});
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
async function check(pool,adapter){
 stage='read_only';
 if((await pool.query('SHOW transaction_read_only')).rows[0].transaction_read_only!=='on')throw Error();
 const rows=(await pool.query(select+` AND a.created_at <= $1::timestamptz
 AND a.created_at >= $1::timestamptz - interval '48 hours'
 ORDER BY a.created_at DESC LIMIT 16`,[new Date(cutoff)])).rows;
 if(!rows.length||rows.length>=16)return 'outside_scope';
 const latest=rows[0];
 const flags=new Set();
 const paid=[];
 stage='provider_status';
 for(const a of rows){
  let p;
  try{p=await adapter.retrievePayment(a.reference);}catch{flags.add('unknown');continue;}
  if(p.status!=='paid'){
   const status=['pending','expired','failed','cancelled','reversed','refunded','partially_paid','overpaid','abandoned'].includes(p.status)?p.status:'unconfirmed';
   flags.add(status);
   if(p.amountMinor>0)flags.add('funds_reported');
   if(a===latest)flags.add('latest_'+status);
   continue;
  }
  if(p.reference!==a.reference||p.id!==a.reference||!p.providerTransactionId||p.mode!=='live'||p.merchantId!==adapter.merchantId||a.merchant_id!==adapter.merchantId||p.currency!=='NGN'||p.currency!==a.charge_currency||p.orderId!==a.order_id||p.quoteId!==a.quote_id||p.amountMinor!==Number(a.charge_minor))return 'binding_review';
  paid.push(a);
 }
 const answer={outstanding:[...flags],same_account:rows.every(x=>x.artist_id===latest.artist_id),paid:'none'};
 if(paid.length>1)answer.paid='ambiguous';
 if(paid.length===1){
  const a=paid[0];
  answer.latest_paid=a===latest;
  answer.paid='review';
  if(a.clear&&a.receipt&&a.allocated&&a.correct&&a.state==='paid'&&a.status==='paid'){
   const lot=(await credits.wallet(pool,a.artist_id)).lots.find(l=>l.order_id===a.order_id);
   if(lot&&!lot.expired&&await credits.hasAccess(pool,a.artist_id))answer.paid=lot.remaining_generations>0?'available':'used_or_reserved';
  }
 }
 return JSON.stringify(answer);
}
if(require.main===module)main().catch(()=> 'blocked_'+stage).then(status=>{
 const key=require('node:fs').readFileSync(__dirname+'/verification-return.pub');
 const sealed=require('node:crypto').publicEncrypt({key,oaepHash:'sha256'},Buffer.from(status));
 console.log('::notice::Receipt '+sealed.toString('base64'));
});
module.exports={check,select};
