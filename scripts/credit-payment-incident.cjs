'use strict';
// Read-only incident inspection. No customer record, identifier or provider response is exported.
// Only non-identifying aggregate counts/booleans reach logs. No artifacts are created.
const {Pool}=require('pg');
const SERVICE='srv-db84s7m89jmc73c7l9rg',OWNER='tea-das55rjbc2fs739ccegg';
async function main(){
 if(process.env.GITHUB_REPOSITORY!=='alyeros47-dev/LAE-MUSIC'||process.env.GITHUB_REF!=='refs/heads/fix/verified-credit-studio-access'||process.env.CREDIT_PAYMENT_INCIDENT!=='inspect'||!process.env.RENDER_API_KEY)throw Error('Read-only incident context required');
 const get=async path=>{const r=await fetch('https://api.render.com/v1'+path,{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Service unavailable');return r.json();};
 const service=await get('/services/'+SERVICE);if(service.ownerId!==OWNER||service.branch!=='main'||!require('./audit-existing-service.cjs').serviceValid(service))throw Error('Service mismatch');
 const env=require('./audit-existing-service.cjs').inventory(await get('/services/'+SERVICE+'/env-vars'));
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:2});let rows,totals;const access=new Map();
 try{const db=await pool.connect();try{
 await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await db.query("SET LOCAL statement_timeout='20s'");
 totals=(await db.query("SELECT COUNT(*)::int AS credit_orders,COUNT(*) FILTER(WHERE o.status='paid')::int AS paid_orders,COUNT(*) FILTER(WHERE r.order_id IS NOT NULL AND l.order_id IS NULL)::int AS receipts_without_lots,COUNT(*) FILTER(WHERE l.order_id IS NOT NULL AND l.artist_id<>o.artist_id)::int AS wrong_owner_lots FROM commerce_orders o LEFT JOIN commerce_receipts r ON r.order_id=o.id LEFT JOIN prepaid_lots l ON l.order_id=o.id WHERE o.kind='prepaid_generation_credits'")).rows[0];
 rows=(await db.query(`SELECT o.id,o.artist_id,o.status,o.amount_minor,o.created_at,o.paid_at,a.reference,a.status AS attempt_status,a.mode,q.charge_currency,q.charge_minor,r.verified_at,l.quantity*25 AS allocated_credits,l.expires_at FROM commerce_orders o JOIN prepaid_order_terms t ON t.order_id=o.id LEFT JOIN payment_checkout_attempts a ON a.order_id=o.id AND a.provider='monnify' LEFT JOIN payment_checkout_quotes q ON q.id=a.quote_id LEFT JOIN commerce_receipts r ON r.order_id=o.id LEFT JOIN prepaid_lots l ON l.order_id=o.id WHERE o.kind='prepaid_generation_credits' AND o.created_at>NOW()-INTERVAL '12 hours' ORDER BY o.created_at DESC LIMIT 30`)).rows;
 for(const id of [...new Set(rows.map(r=>r.artist_id))])access.set(id,{studio:await require('../lib/prepaid-credits').hasAccess(db,id),wallet:await require('../lib/prepaid-credits').wallet(db,id)});
 await db.query('COMMIT');}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 const adapter=require('../lib/payments/monnify-runtime').adapter(env);let reads=0,unavailable=0;
 for(const r of rows){if(!r.reference||r.mode!=='live'||reads>=15)continue;reads++;try{const p=await adapter.retrievePayment(r.reference);r.verified=p.status==='paid'&&p.reference===r.reference&&p.orderId===r.id&&p.merchantId===adapter.merchantId&&p.currency===r.charge_currency&&p.amountMinor===Number(r.charge_minor);}catch{unavailable++;}}
 const today=new Date().toISOString().slice(0,10),from=new Date(today+'T14:40:00Z'),to=new Date(today+'T16:10:00Z'),window=rows.filter(r=>{const at=new Date(r.paid_at||r.verified_at||r.created_at);return at>=from&&at<=to;});
 const summary={operation:'read_only_incident_inspection',credit_orders:totals.credit_orders,paid_credit_orders:totals.paid_orders,receipts_without_credit_lots:totals.receipts_without_lots,wrong_owner_credit_lots:totals.wrong_owner_lots,recent_orders_checked:rows.length,window_orders:window.length,window_server_paid:window.filter(r=>r.status==='paid').length,window_provider_verified:window.filter(r=>r.verified).length,window_allocated_credits:window.reduce((n,r)=>n+Number(r.allocated_credits||0),0),window_studio_access_ready:window.filter(r=>access.get(r.artist_id)?.studio).length,window_available_credits:window.reduce((n,r)=>n+Number(access.get(r.artist_id)?.wallet.available||0),0),verified_payments_without_credits:rows.filter(r=>r.verified&&!r.allocated_credits).length,provider_reads:reads,provider_reads_unavailable:unavailable,production_writes:0,payments_created:0,customer_records_exported:0};
 console.log(JSON.stringify(summary));
 }finally{await pool.end();}
}
main().catch(e=>{console.error(JSON.stringify({inspection_failed:true,sqlstate:/^[A-Z0-9]{5}$/.test(e.code||'')?e.code:null,customer_records_omitted:true}));process.exitCode=1;});
