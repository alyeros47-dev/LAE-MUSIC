'use strict';
// A short-lived, private Render operator request. No public endpoint, external
// credential access, email/reset, or production data in GitHub Actions.
const crypto=require('node:crypto');
const SERVICE='srv-db84s7m89jmc73c7l9rg';
function configuration(env,at){
 if(!env.LAE_CLOSED_TESTING_OPERATION)return null;
 if(env.RENDER_SERVICE_ID!==SERVICE)throw Error('Unexpected closed-testing service');
 const c=JSON.parse(env.LAE_CLOSED_TESTING_OPERATION),start=Date.parse(c.created_at),end=Date.parse(c.expires_at);
 if(!['audit','grant'].includes(c.mode)||![c.owner_digest,c.wife_digest].every(v=>/^[a-f0-9]{64}$/.test(v||''))||c.owner_digest===c.wife_digest||!/^[a-zA-Z0-9_-]{16,100}$/.test(c.id||'')||![start,end].every(Number.isFinite)||end<=start||end-start>7200000||start>at+60000)throw Error('Invalid private closed-testing request');
 if(at>=end)return null;
 if(typeof c.report_public_key!=='string'||!c.report_public_key.startsWith('-----BEGIN PUBLIC KEY-----')||c.report_public_key.length>5000)throw Error('A public report key is required');
 const publicKey=crypto.createPublicKey(c.report_public_key);if(publicKey.asymmetricKeyType!=='rsa'||publicKey.asymmetricKeyDetails.modulusLength<3072)throw Error('Strong report encryption is required');
 return {...c,publicKey};
}
function encrypt(value,publicKey,context){
 const key=crypto.randomBytes(32),iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(context));
 const bytes=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return {version:1,context,key:crypto.publicEncrypt({key:publicKey,oaepHash:'sha256'},key).toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:bytes.toString('base64')};
}
async function run({pool,env=process.env,now=Date.now,log=console.log}={}){
 const c=configuration(env,now());if(!c)return {enabled:false};if(!pool)throw Error('Closed-testing database unavailable');
 let db;const accounts=[],rowsByLabel={};
 try{
  db=await pool.connect();await db.query('BEGIN READ ONLY');await db.query("SET LOCAL statement_timeout='15s'");
  for(const [label,digest] of [['owner',c.owner_digest],['wife',c.wife_digest]]){
   const roles={};for(const [role,table] of [['listener','listeners'],['artist','creators']]){
    const rows=await db.query("SELECT id,email=lower(btrim(email)) AS email_normalized,email_verified_at IS NOT NULL AS email_verified,password_hash ~ '^[a-f0-9]{128}$' AND password_salt ~ '^[a-f0-9]{32,64}$' AS password_record_present,COALESCE((SELECT attempts FROM account_security_rates r WHERE r.bucket=encode(sha256(convert_to('login-account:"+role+":'||lower(btrim(email)),'UTF8')),'hex') AND r.expires_at>NOW()),0) AS recent_login_attempts FROM "+table+" WHERE encode(sha256(convert_to(lower(btrim(email)),'UTF8')),'hex')=$1 LIMIT 2",[digest]);
    if(rows.rowCount>1)throw Error('Ambiguous closed-testing account');roles[role]=rows.rows[0]||null;
   }
   rowsByLabel[label]=roles;
   const linked=roles.listener&&roles.artist?(await db.query('SELECT 1 FROM account_role_links WHERE listener_id=$1 AND artist_id=$2',[roles.listener.id,roles.artist.id])).rowCount===1:false;
   const providers=(await db.query('SELECT DISTINCT provider,role FROM social_identities WHERE listener_id=$1 OR creator_id=$2 ORDER BY provider,role',[roles.listener?.id||null,roles.artist?.id||null])).rows;
   const last=(await db.query("SELECT MAX(created_at) AS last_successful_signin FROM platform_audit WHERE action='account.signin' AND ((actor_type='listener' AND actor_id=$1) OR (actor_type='artist' AND actor_id=$2))",[roles.listener?String(roles.listener.id):'',roles.artist?String(roles.artist.id):''])).rows[0].last_successful_signin;
   accounts.push({account:label,listener_exists:!!roles.listener,artist_exists:!!roles.artist,roles_linked:linked,listener_password_record_present:roles.listener?.password_record_present||false,listener_recent_login_attempts:roles.listener?.recent_login_attempts||0,artist_recent_login_attempts:roles.artist?.recent_login_attempts||0,listener_email_normalized:roles.listener?.email_normalized??null,artist_email_normalized:roles.artist?.email_normalized??null,listener_email_verified:roles.listener?.email_verified||false,social_providers:providers,last_successful_signin:last});
  }
  await db.query('COMMIT');db.release();db=null;
  let grant=null,blocked=null;
  if(c.mode==='grant'){
   if(!rowsByLabel.owner.listener)blocked='owner_listener_missing';
   else{
    const access=require('./premium-test-access');grant=await access.grant(pool,{listenerId:rowsByLabel.owner.listener.id,key:c.id,actor:{type:'owner_operator',id:'render-closed-testing:'+c.id}});
    const active=await access.active(pool,rowsByLabel.owner.listener.id,now());if(!active||active.test_access_id!==grant.test_access_id)blocked='test_access_not_active';
    const status=await require('./premium-listeners').createPremium({pool,now}).status(rowsByLabel.owner.listener.id);if(!status.active)blocked='premium_status_not_active';
   }
  }
  const report={operation:c.id,mode:c.mode,payment_charges:0,passwords_read:false,password_resets:0,roles_changed:false,accounts,grant,blocked};
  log('LAE_CLOSED_TESTING_RESULT '+JSON.stringify(encrypt(report,c.publicKey,c.id)));
  return {enabled:true,completed:!blocked};
 }catch(e){if(db)await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db?.release();}
}
module.exports={configuration,encrypt,run,SERVICE};
