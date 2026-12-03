'use strict';
// Explicitly owner-authorized smoke test. Creates and deletes ONE disposable
// listener, sends its confirmation to the configured owner's Gmail plus alias,
// and uses READ ONLY database access solely to inspect that test's delivery.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),{inventory}=require('./audit-existing-service.cjs');
const {databaseOptions}=require('../lib/database'),{emailConfiguration,unseal,encryptionKey}=require('../lib/account-email');
let phase='authorization';
async function run(){
 assert.equal(process.env.LAE_DELETION_LIVE_TEST,'true','Explicit live-test authorization required');assert(process.env.RENDER_API_KEY,'Render access required');
 phase='read-service-configuration';
 const r=await fetch('https://api.render.com/v1/services/srv-db84s7m89jmc73c7l9rg/env-vars?limit=100',{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY},redirect:'error',signal:AbortSignal.timeout(30000)});assert(r.ok,'Read existing service configuration');
 phase='validate-email-configuration';
 const env=inventory(await r.json()),config=emailConfiguration(env),key=encryptionKey(env.ACCOUNT_EMAIL_KEY);assert(config.enabled&&key&&env.SMTP_PASSWORD,'Configured secure email required');assert.equal(new URL(config.public_origin).origin,'https://lae-music.com');assert(/^[^@]+@gmail\.com$/i.test(config.sender),'Owner Gmail plus alias required for this bounded test');
 const email=config.sender.replace('@','+deletion-test-'+crypto.randomBytes(8).toString('hex')+'@'),password='Temporary-'+crypto.randomBytes(24).toString('hex'),origin='https://lae-music.com';
 const pool=new(require('pg').Pool)({...databaseOptions(env),max:1});let cookie,id,deleted=false;
 async function inspect(sql,args){assert(/^SELECT\s/i.test(sql));const db=await pool.connect();try{await db.query('BEGIN READ ONLY');await db.query("SET LOCAL statement_timeout='10s'");const result=await db.query(sql,args);await db.query('COMMIT');return result;}catch(error){await db.query('ROLLBACK').catch(()=>{});throw error;}finally{db.release();}}
 async function api(path,body,session){const response=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,...(body===undefined?{}:{'Content-Type':'application/json'}),...(session?{Cookie:session}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(30000)});return {status:response.status,headers:response.headers,data:await response.json()};}
 try{
  phase='public-page';const page=await fetch(origin+'/delete-account',{redirect:'error',signal:AbortSignal.timeout(30000)});assert.equal(page.status,200);assert((await page.text()).includes('id="deletion-request"'));
  phase='disposable-registration';const registered=await api('/api/listener/register',{name:'Disposable deletion verification',email,password,confirmPassword:password});assert.equal(registered.status,201);id=String(registered.data.user.id);cookie=registered.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
  phase='request-email';const requested=await api('/api/platform/account-deletion/request',{email});assert.equal(requested.status,200);let message;
  phase='confirm-smtp-acceptance';for(let n=0;n<15;n++){const row=(await inspect("SELECT o.status,o.sealed_payload,o.token_hash FROM account_email_outbox o JOIN account_action_tokens t ON t.token_hash=o.token_hash WHERE t.listener_id=$1 AND t.purpose='delete_account' ORDER BY o.created_at DESC LIMIT 1",[id])).rows[0];if(row?.status==='sent'){message=unseal(row.sealed_payload,key,row.token_hash);break;}assert(row?.status!=='uncertain','SMTP delivery not confirmed');await new Promise(resolve=>setTimeout(resolve,2000));}
  phase='validate-confirmation-link';assert(message,'SMTP acceptance was not confirmed within the bounded test');assert.equal(message.email,email);assert.equal(message.purpose,'delete_account');const link=new URL(message.url);assert.equal(link.origin,origin);assert.equal(link.pathname,'/delete-account');const token=new URLSearchParams(link.hash.slice(1)).get('token');
  phase='preview-and-confirm';assert.equal((await api('/api/platform/account-deletion/preview',{token})).status,200);const confirmed=await api('/api/platform/account-deletion/confirm',{token,confirm:true},cookie);assert.equal(confirmed.status,200);deleted=true;
  phase='verify-erasure';assert.equal((await api('/api/listener/login',{email,password})).status,401);assert.equal((await api('/api/platform/account-deletion/confirm',{token,confirm:true})).status,400);
  const account=(await inspect('SELECT display_name,email,deleted_at FROM listeners WHERE id=$1',[id])).rows[0];assert(account.deleted_at);assert.equal(account.display_name,'Deleted account');assert(account.email.endsWith('@deleted.invalid'));assert.equal((await inspect('SELECT COUNT(*)::int AS n FROM listener_sessions WHERE listener_id=$1',[id])).rows[0].n,0);
  console.log(JSON.stringify({public_page:true,disposable_listener_only:true,real_smtp_accepted:true,inbox_read_not_verified:true,preview_and_explicit_confirmation:true,account_anonymized:true,sessions_revoked:true,old_login_rejected:true,link_reuse_rejected:true,paid_transactions:0,artist_promotional_allocations:0,existing_customer_accounts_changed:0}));
 }finally{if(id&&!deleted)await api('/api/platform/account-deletion/authenticated',{role:'listener',password,confirm:true},cookie).catch(()=>{});await pool.end();}
}
if(require.main===module)run().catch(error=>{console.error('Account-deletion live verification failed at '+phase+'. No credentials or confirmation links are printed. Error category: '+(/^[A-Z0-9_]{1,25}$/.test(String(error.code))?error.code:'validation'));process.exitCode=1;});
module.exports={run};
