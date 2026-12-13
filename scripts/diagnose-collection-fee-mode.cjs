'use strict';
// Owner explicitly approved this read-only check. Never log credentials,
// customer data, references, account identifiers or transaction amounts.
const {Pool}=require('pg');
async function main(){
 if(process.env.GITHUB_REPOSITORY!=='alyeros47-dev/LAE-MUSIC'||!process.env.RENDER_API_KEY)throw Error();
 const id='srv-db84s7m89jmc73c7l9rg',read=async path=>{const r=await fetch('https://api.render.com/v1'+path,{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error();return r.json();};
 if(!require('./audit-existing-service.cjs').serviceValid(await read('/services/'+id)))throw Error();
 const env=require('./audit-existing-service.cjs').inventory(await read('/services/'+id+'/env-vars?limit=100'));
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:1});
 try{
  await pool.query('BEGIN READ ONLY');await pool.query("SET LOCAL statement_timeout='10s'");
  const reference=require('../config/monnify-payments.json').successful_payment_reference;
  const rows=await pool.query("SELECT q.charge_minor FROM payment_checkout_attempts a JOIN payment_checkout_quotes q ON q.id=a.quote_id WHERE a.reference=$1 AND a.status='paid' UNION ALL SELECT q.charge_minor FROM premium_attempts a JOIN payment_checkout_quotes q ON q.id=a.quote_id WHERE a.reference=$1 AND a.status='paid'",[reference]);
  await pool.query('COMMIT');if(rows.rowCount!==1)throw Error();
  let details;const adapter=require('../lib/payments/monnify').createMonnify({apiKey:env.MONNIFY_API_KEY,secretKey:env.MONNIFY_SECRET_KEY,contractCode:env.MONNIFY_CONTRACT_CODE,baseUrl:env.MONNIFY_BASE_URL,mode:'live',reviewed:true,fetchImpl:async(url,options)=>{const r=await fetch(url,options);if(String(url).includes('/api/v2/transactions/'))details=(await r.clone().json()).responseBody;return r;}});
  const verified=await adapter.retrievePayment(reference);if(verified.status!=='paid'||verified.amountMinor!==Number(rows.rows[0].charge_minor))throw Error();
  const minor=v=>{if(!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(String(v)))return null;const [a,b='']=String(v).split('.');const n=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));return n<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n):null;};
  const base=Number(rows.rows[0].charge_minor),settled=minor(details?.settlementAmount),total=minor(details?.totalPayable);
  const mode=settled!==null&&settled<base?'merchant':settled!==null&&settled>=base&&total!==null&&total>base?'gateway_customer':'unknown';
  const standardFee=Math.round(Math.min(base*0.015,200000)*1.075);
  console.log(JSON.stringify({read_only:true,new_payments:0,fee_handling:mode,matches_published_local_tariff:settled!==null&&Math.abs(base-settled-standardFee)<=1,customer_total_exceeds_requested:total!==null&&total>base,private_records_logged:false}));
 }finally{await pool.end();}
}
main().catch(()=>{console.error('Fee handling could not be verified; private diagnostic details omitted.');process.exitCode=1;});
