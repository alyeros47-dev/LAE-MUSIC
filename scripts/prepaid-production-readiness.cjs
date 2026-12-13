'use strict';
// Reads the existing service and provider accounts. Never initializes the app,
// migrates a database, creates a checkout, generates music or moves funds.
const fs=require('node:fs'),crypto=require('node:crypto'),{Pool}=require('pg');
const SERVICE='srv-db84s7m89jmc73c7l9rg',WORKSPACE='tea-das55rjbc2fs739ccegg';
async function main(){
 if(process.env.GITHUB_REPOSITORY!=='alyeros47-dev/LAE-MUSIC'||process.env.GITHUB_REF!=='refs/heads/feature/prepaid-credits-lifetime-affiliates'||!process.env.RENDER_API_KEY)throw Error('Trusted readiness context required');
 const get=async path=>{const r=await fetch('https://api.render.com/v1'+path,{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Existing service unavailable');return r.json();};
 const service=await get('/services/'+SERVICE);if(service.ownerId!==WORKSPACE||service.branch!=='main'||!require('./audit-existing-service.cjs').serviceValid(service))throw Error('Existing service identity mismatch');
 const env=require('./audit-existing-service.cjs').inventory(await get('/services/'+SERVICE+'/env-vars'));
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:1,connectionTimeoutMillis:20000});
 const report={captured_at:new Date().toISOString(),service:SERVICE,source_branch:service.branch,production_writes:0,real_payments_created:0,paid_generations:0};
 let reference;
 try{
  const db=await pool.connect();try{
   await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await db.query("SET LOCAL statement_timeout='20s'");
   if((await db.query('SHOW transaction_read_only')).rows[0].transaction_read_only!=='on')throw Error('Read-only transaction required');
   report.migrations=(await db.query('SELECT version FROM platform_migrations ORDER BY version')).rows.map(r=>r.version);
   report.obligations=await require('../lib/prepaid-credits').migrationReview(db);
   report.paid_monnify=(await db.query("SELECT (SELECT COUNT(*) FROM payment_presentments WHERE provider='monnify' AND mode='live') AS artist_receipts,(SELECT COUNT(*) FROM premium_receipts WHERE provider='monnify' AND mode='live') AS listener_receipts")).rows[0];
   const q=await db.query("SELECT p.reference FROM payment_presentments p WHERE provider='monnify' AND mode='live' UNION ALL SELECT a.reference FROM premium_presentments p JOIN premium_attempts a ON a.id=p.attempt_id JOIN premium_receipts r ON r.order_id=p.order_id WHERE r.provider='monnify' AND r.mode='live' LIMIT 1");reference=q.rows[0]?.reference;
   const found=(await db.query("SELECT to_regclass('prepaid_settings') IS NOT NULL AS present")).rows[0].present;
   if(found){report.settings=await require('../lib/prepaid-credits').settings(db);report.capacity=await require('../lib/prepaid-credits').capacity(db);}else report.prepaid_migrated=false;
   await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
 }finally{await pool.end();}
 const adapter=require('../lib/payments/monnify-runtime').adapter(env);
 report.monnify={configured:adapter.configured,public_approved:require('../lib/payments/monnify-runtime').approved(),verified_receipt_retrieved:false};
 if(adapter.configured&&reference){try{const p=await adapter.retrievePayment(reference);report.monnify.verified_receipt_retrieved=p.status==='paid'&&p.currency==='NGN'&&p.merchantId===adapter.merchantId;report.monnify.receipt_currency=p.currency;report.monnify.receipt_status=p.status;}catch{report.monnify.verification_error=true;}}
 try{report.provider_balance=await require('../lib/prepaid-provider').balance({env});}catch{report.provider_balance={unavailable:true};}
 report.payout_controls=require('../config/affiliate-payouts.json');
 report.payout_readiness=await require('./inspect-monnify-disbursements.cjs').inspect({key:process.env.RENDER_API_KEY});
 const key=crypto.randomBytes(32),iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([cipher.update(JSON.stringify(report)),cipher.final()]),wrapped=crypto.publicEncrypt({key:fs.readFileSync('scripts/prepaid-audit-public.pem'),oaepHash:'sha256',padding:crypto.constants.RSA_PKCS1_OAEP_PADDING},key);
 fs.mkdirSync('artifacts/prepaid-readiness',{recursive:true});fs.writeFileSync('artifacts/prepaid-readiness/report.encrypted.json',JSON.stringify({key:wrapped.toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:data.toString('base64')}));
 console.log('Read-only production readiness check completed. Encrypted report saved; no credentials, personal records or production mutations.');
}
if(require.main===module)main().catch(()=>{console.error('Read-only readiness check could not complete. No production mutation was attempted.');process.exitCode=1;});
