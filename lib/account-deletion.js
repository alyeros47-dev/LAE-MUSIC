'use strict';
const crypto=require('node:crypto'),{fail,transaction,audit}=require('./transactions');
const linked=require('./account-roles'),security=require('./account-security'),{verifyPassword,fingerprint}=require('./passwords');
const {encryptionKey,seal}=require('./account-email');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const NOTICE='If an account matches, we will email a deletion confirmation link. Nothing is deleted until you confirm. Check your inbox and spam folder.';
const groupHash=group=>hash(JSON.stringify(group.map(m=>[m.role,String(m.id),m.fingerprint]).sort((a,b)=>a[0].localeCompare(b[0]))));
function create({pool,accounts,env=process.env,eraseObject,listObjects}={}){
 const key=encryptionKey(env.ACCOUNT_EMAIL_KEY||'');
 async function members(db,role,id){const group=await linked.members(db,role,id),result=[];for(const m of group){const u=(await db.query('SELECT * FROM '+linked.roleConfig(m.role).table+' WHERE id=$1',[m.id])).rows[0];result.push({...m,fingerprint:fingerprint(u)});}return result;}
 async function issue(email,ip){
  if(typeof email!=='string'||email.length>254||!/^\S+@[^\s@<>]+\.[^\s@<>]+$/.test(email))throw fail(400,'Enter your account email.');email=email.trim().toLowerCase();
  if(!pool||!key||!accounts.capabilities().email_delivery_enabled)throw fail(503,'Deletion email is temporarily unavailable. Email laemusic067@gmail.com for help.');
  await accounts.rate('deletion-ip',String(ip),20);await accounts.rate('deletion-email',email,3);
  await transaction(pool,async db=>{
   await linked.emailLock(db,email);const covered=new Set();
   for(const role of ['listener','artist']){
    if(covered.has(role))continue;const r=linked.roleConfig(role),found=(await db.query('SELECT * FROM '+r.table+' WHERE email=$1 AND deleted_at IS NULL',[email])).rows[0];if(!found)continue;
    const u=await linked.lockAccount(db,role,found.id),group=await members(db,role,u.id);group.forEach(x=>covered.add(x.role));
    await db.query("UPDATE account_action_tokens SET consumed_at=NOW() WHERE "+r.owner+"=$1 AND purpose='delete_account' AND consumed_at IS NULL",[u.id]);
    const token=crypto.randomBytes(32).toString('hex'),digest=hash(token),id=crypto.randomUUID();
    await db.query("INSERT INTO account_action_tokens(token_hash,role,"+r.owner+",purpose,credential_fingerprint,expires_at) VALUES($1,$2,$3,'delete_account',$4,NOW()+INTERVAL '30 minutes')",[digest,role,u.id,fingerprint(u)]);
    await db.query('INSERT INTO account_deletion_requests(id,role,account_id,token_hash,member_snapshot) VALUES($1,$2,$3,$4,$5)',[id,role,u.id,digest,JSON.stringify(group)]);
    const message={email:u.email,purpose:'delete_account',role,url:'https://lae-music.com/delete-account#token='+token+'&role='+role};
    await db.query('INSERT INTO account_email_outbox(id,token_hash,sealed_payload) VALUES($1,$2,$3)',[crypto.randomUUID(),digest,require('./account-email').seal(message,key,digest)]);
   }
  });accounts.wakeDelivery?.();return {ok:true,message:NOTICE};
 }
 async function tokenRecord(db,token,{lock=false}={}){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail(400,'This deletion link is invalid or expired. Request a new link.');
  const row=(await db.query("SELECT d.*,t.credential_fingerprint,t.expires_at,t.consumed_at,t.expires_at>clock_timestamp() AS fresh FROM account_deletion_requests d JOIN account_action_tokens t ON t.token_hash=d.token_hash WHERE d.token_hash=$1 AND t.purpose='delete_account'"+(lock?' FOR UPDATE OF d,t':''),[hash(token)])).rows[0];
  if(!row||!row.fresh||row.consumed_at||row.status!=='awaiting_confirmation')throw fail(400,'This deletion link is invalid, expired or already used. Request a new link.');return row;
 }
 async function preview(token){const row=await tokenRecord(pool,token);return {reference:row.id,roles:row.member_snapshot.map(m=>m.role),message:'Deletion includes these connected roles, personal listening data and owned published songs. Financial records are retained as explained below.'};}
 async function confirm(token,accepted){
  if(accepted!==true)throw fail(400,'Confirm that you want to delete the account and its connected roles.');
  const initial=await tokenRecord(pool,token);await accounts.rate('deletion-confirm',initial.id,10);
  const result=await transaction(pool,async db=>{const u=await linked.lockAccount(db,initial.role,initial.account_id),row=await tokenRecord(db,token,{lock:true});
   if(u.deleted_at||fingerprint(u)!==row.credential_fingerprint||groupHash(await members(db,row.role,row.account_id))!==groupHash(row.member_snapshot))throw fail(409,'The account changed. Request a new deletion link.');
   return erase(db,row);
  });worker.wake();return result;
 }
 async function authenticated(role,id,token,input){
  if(input?.confirm!==true)throw fail(400,'Confirm account deletion.');if(!key)throw fail(503,'Secure deletion storage is unavailable.');await accounts.rate('deletion-auth:'+role,String(id),5);
  const result=await transaction(pool,async db=>{
   const u=await linked.lockAccount(db,role,id),r=linked.roleConfig(role);
   if(u.deleted_at||!token||!(await db.query('SELECT 1 FROM '+r.sessions+' WHERE '+r.owner+'=$1 AND token_hash=$2 AND expires_at>clock_timestamp()',[id,hash(token)])).rowCount)throw fail(401,'Sign in again.');
   if(!await verifyPassword(input.password,u))throw fail(403,'Your current password is incorrect.');
   const request={id:crypto.randomUUID(),role,account_id:id,member_snapshot:await members(db,role,id)};
   await db.query('INSERT INTO account_deletion_requests(id,role,account_id,member_snapshot) VALUES($1,$2,$3,$4)',[request.id,role,id,JSON.stringify(request.member_snapshot)]);return erase(db,request);
  });worker.wake();return result;
 }
 async function queue(db,id,key){if(typeof key==='string'&&key&&!key.startsWith('erased/'))await db.query("INSERT INTO account_deletion_objects(request_id,object_key,next_attempt_at) VALUES($1,$2,NOW()+INTERVAL '15 minutes') ON CONFLICT DO NOTHING",[id,key]);}
 async function providerTask(db,id,provider,refs){if(refs.length)await db.query('INSERT INTO account_deletion_provider_tasks(request_id,provider,references_json) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,provider,JSON.stringify(refs)]);}
 async function erase(db,row){
  let financiallyRequired=false;const identities=[];for(const m of row.member_snapshot){const cfg=linked.roleConfig(m.role);identities.push({role:m.role,id:m.id,...(await db.query('SELECT display_name,email FROM '+cfg.table+' WHERE id=$1',[m.id])).rows[0]});}
  for(const m of row.member_snapshot){
   const q=await db.query(m.role==='artist'?"SELECT EXISTS(SELECT 1 FROM commerce_orders WHERE artist_id=$1 AND status='paid') OR EXISTS(SELECT 1 FROM artist_subscriptions WHERE artist_id=$1 AND status='paid') OR EXISTS(SELECT 1 FROM royalty_allocations WHERE artist_id=$1) OR EXISTS(SELECT 1 FROM affiliate_native_earnings WHERE artist_id=$1) OR EXISTS(SELECT 1 FROM finance_withdrawals WHERE artist_id=$1) OR EXISTS(SELECT 1 FROM gift_transactions WHERE artist_id=$1) OR EXISTS(SELECT 1 FROM external_rights_documents WHERE artist_id=$1) AS needed":"SELECT EXISTS(SELECT 1 FROM premium_orders o JOIN premium_receipts r ON r.order_id=o.id WHERE o.listener_id=$1) OR EXISTS(SELECT 1 FROM coin_purchases WHERE listener_id=$1 AND status='paid') OR EXISTS(SELECT 1 FROM gift_transactions WHERE listener_id=$1) AS needed",[m.id]);financiallyRequired=financiallyRequired||q.rows[0].needed;
  }
  await db.query("UPDATE account_deletion_requests SET status='processing',confirmed_at=NOW(),retained_identity=$2,financial_retention_until=CASE WHEN $3 THEN date_trunc('year',NOW())+INTERVAL '7 years' ELSE NULL END,updated_at=NOW() WHERE id=$1",[row.id,financiallyRequired?seal(identities,key,row.id):null,financiallyRequired]);
  for(const m of row.member_snapshot){
   const cfg=linked.roleConfig(m.role);
   await db.query('UPDATE '+cfg.table+' SET deleted_at=NOW() WHERE id=$1',[m.id]);
   await db.query('DELETE FROM '+cfg.sessions+' WHERE '+cfg.owner+'=$1',[m.id]);
   await db.query('DELETE FROM social_identities WHERE '+cfg.owner+'=$1',[m.id]);
   await db.query('DELETE FROM social_auth_flows WHERE role=$1 AND link_owner_id=$2',[m.role,m.id]);
   await db.query('DELETE FROM account_action_tokens WHERE '+cfg.owner+'=$1',[m.id]); // cascades encrypted outbound reset/deletion emails
   if(m.role==='listener'){
    await db.query("UPDATE song_comments SET body='[deleted]',status='removed',guest_hash=NULL,guest_name=NULL WHERE listener_id=$1",[m.id]);
    for(const table of ['song_likes','listener_history','listener_favorite_artists','listener_push_subscriptions','listener_notifications','listener_notification_preferences','comment_restrictions'])await db.query('DELETE FROM '+table+' WHERE listener_id=$1',[m.id]);
    await db.query('DELETE FROM listener_playlist_tracks WHERE playlist_id IN(SELECT id FROM listener_playlists WHERE listener_id=$1)',[m.id]);await db.query('DELETE FROM listener_playlists WHERE listener_id=$1',[m.id]);
    await db.query('DELETE FROM premium_playback_active WHERE listener_id=$1',[m.id]);
    await db.query("UPDATE offline_devices SET revoked_at=COALESCE(revoked_at,NOW()),label='Deleted device' WHERE listener_id=$1",[m.id]);
    await db.query('INSERT INTO offline_grant_revocations(grant_id) SELECT id FROM offline_grants WHERE listener_id=$1 ON CONFLICT DO NOTHING',[m.id]);
   }else{
    for(const table of ['artist_growth_weeks','artist_visit_days','artist_launch_onboarding','artist_announcement_reads','artist_announcement_recipients'])await db.query('DELETE FROM '+table+' WHERE artist_id=$1',[m.id]);
    for(const prefix of ['music/','covers/','studio-releases/','voice-profiles/'])await db.query('INSERT INTO account_deletion_prefixes(request_id,prefix) VALUES($1,$2) ON CONFLICT DO NOTHING',[row.id,prefix+m.id+'/']);
    const tracks=(await db.query('SELECT audio_key,cover_key FROM music_tracks WHERE creator_id=$1 FOR UPDATE',[m.id])).rows;
    for(const t of tracks){await queue(db,row.id,t.audio_key);await queue(db,row.id,t.cover_key);}
    const releases=(await db.query('SELECT audio_key,cover_key FROM studio_releases WHERE artist_id=$1 FOR UPDATE',[m.id])).rows;
    for(const t of releases){await queue(db,row.id,t.audio_key);await queue(db,row.id,t.cover_key);}
    await db.query("UPDATE studio_releases SET status='failed',title='Deleted recording',description='',audio_key=NULL,cover_key=NULL,warnings='[]',failure_code='account_deleted',lease_token=NULL,lease_until=NULL WHERE artist_id=$1",[m.id]);
    await db.query("UPDATE music_tracks SET status='removed',title='Deleted recording',description='',genre='',audio_key='erased/'||id::text,cover_key=NULL WHERE creator_id=$1",[m.id]);
    const tasks=(await db.query('SELECT task_id FROM sonic_test_tasks WHERE creator_id=$1',[m.id])).rows.map(x=>x.task_id);
    if((await db.query("SELECT to_regclass('artist_voice_profiles') AS name")).rows[0].name){const v=(await db.query('SELECT object_key,task_id,persona_id FROM artist_voice_profiles WHERE creator_id=$1 FOR UPDATE',[m.id])).rows[0];if(v){await queue(db,row.id,v.object_key);tasks.push(...[v.task_id,v.persona_id].filter(Boolean));}await db.query('DELETE FROM artist_voice_profiles WHERE creator_id=$1',[m.id]);}
    await providerTask(db,row.id,'MusicAPI',tasks);
    const generated=(await db.query('SELECT id,model FROM generation_records WHERE creator_id=$1',[m.id])).rows;
    await providerTask(db,row.id,'OpenAI',generated.map(x=>({local_generation_id:x.id,model:x.model})));
    await db.query("UPDATE generation_records SET title='Deleted',lyrics='',style='' WHERE creator_id=$1",[m.id]);
    await db.query("UPDATE music_dna_generations SET profile_snapshot='{}' WHERE artist_id=$1",[m.id]);
    await db.query("UPDATE studio_request_keys SET result=NULL WHERE artist_id=$1",[m.id]);
    await db.query('DELETE FROM platform_requests WHERE scope=ANY($1::text[])',[['lyrics:','music-upload:','studio-release:','studio-publish:','description-owner:'].map(x=>x+m.id)]);
    // Notifications contain fixed financial/status text only; preserve their immutable audit history.
    await db.query("INSERT INTO affiliate_participation_events(id,artist_id,mode,participating,policy_revision) VALUES($2,$1,'live',FALSE,'account-deletion'),($3,$1,'test',FALSE,'account-deletion')",[m.id,crypto.randomUUID(),crypto.randomUUID()]);
   }
   await db.query('UPDATE '+cfg.table+" SET display_name='Deleted account',email=$2,password_salt=$3,password_hash=$4,email_verified_at=NULL,deleted_at=NOW()"+(m.role==='artist'?",country=NULL,bio='',profile_photo=NULL,profile_photo_mime=NULL":'')+' WHERE id=$1',[m.id,'deleted+'+crypto.randomUUID()+'@deleted.invalid',crypto.randomBytes(32).toString('hex'),crypto.randomBytes(64).toString('hex')]);
  }
  await db.query("UPDATE account_deletion_requests SET member_snapshot=(SELECT jsonb_agg(x-'fingerprint') FROM jsonb_array_elements(member_snapshot) x),local_erased_at=NOW(),updated_at=NOW() WHERE id=$1",[row.id]);
  await audit(db,{type:row.role,id:row.account_id},'account.deleted',row.id,{roles:row.member_snapshot.map(x=>x.role),financial_records_preserved:true});
  return {ok:true,reference:row.id,status:'processing',roles:row.member_snapshot.map(x=>x.role),members:row.member_snapshot.map(x=>({role:x.role,id:String(x.id)})),message:'Your account access and active personal data have been deleted. Stored-file and provider cleanup is tracked under this reference. Required financial records remain protected.'};
 }
 async function processOne(){
  const job=await transaction(pool,async db=>{const q=await db.query("SELECT * FROM account_deletion_objects WHERE status<>'deleted' AND next_attempt_at<=NOW() AND (lease_until IS NULL OR lease_until<NOW()) ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED");if(!q.rowCount)return null;await db.query("UPDATE account_deletion_objects SET status='deleting',attempts=attempts+1,lease_until=NOW()+INTERVAL '2 minutes' WHERE id=$1",[q.rows[0].id]);return q.rows[0];});
  if(job){try{
   const shared=(await pool.query("SELECT EXISTS(SELECT 1 FROM music_tracks WHERE (audio_key=$1 OR cover_key=$1) AND status='published') OR EXISTS(SELECT 1 FROM studio_releases WHERE (audio_key=$1 OR cover_key=$1) AND status IN ('ready','published')) AS needed",[job.object_key])).rows[0].needed;
   if(shared||!eraseObject)throw Error('Storage deletion requires review');await eraseObject(job.object_key);await pool.query("UPDATE account_deletion_objects SET status='deleted',object_key='erased/'||id::text,deleted_at=NOW(),lease_until=NULL WHERE id=$1",[job.id]);
  }catch{await pool.query("UPDATE account_deletion_objects SET status='pending',next_attempt_at=NOW()+INTERVAL '15 minutes',lease_until=NULL WHERE id=$1",[job.id]);}}
  let scanned=false;
  if(!job){const prefix=(await pool.query("SELECT * FROM account_deletion_prefixes p WHERE NOT done AND next_attempt_at<=NOW() AND NOT EXISTS(SELECT 1 FROM account_deletion_objects o WHERE o.request_id=p.request_id AND o.status<>'deleted') ORDER BY next_attempt_at LIMIT 1")).rows[0];if(prefix){try{
   if(!listObjects)throw Error('Storage listing unavailable');const keys=await listObjects(prefix.prefix);if(!Array.isArray(keys)||keys.some(k=>typeof k!=='string'||!k.startsWith(prefix.prefix)))throw Error('Unexpected storage key');
   if(keys.length){for(const key of keys)await pool.query('INSERT INTO account_deletion_objects(request_id,object_key,next_attempt_at) VALUES($1,$2,NOW()) ON CONFLICT(request_id,object_key) DO UPDATE SET status=\'pending\',next_attempt_at=NOW()',[prefix.request_id,key]);}
   else await pool.query('UPDATE account_deletion_prefixes SET done=TRUE WHERE request_id=$1 AND prefix=$2',[prefix.request_id,prefix.prefix]);scanned=true;
  }catch{await pool.query("UPDATE account_deletion_prefixes SET next_attempt_at=NOW()+INTERVAL '15 minutes' WHERE request_id=$1 AND prefix=$2",[prefix.request_id,prefix.prefix]);}}}
  await pool.query("UPDATE account_deletion_requests d SET status='completed',completed_at=NOW(),updated_at=NOW() WHERE status='processing' AND NOT EXISTS(SELECT 1 FROM account_deletion_prefixes p WHERE p.request_id=d.id AND NOT p.done) AND NOT EXISTS(SELECT 1 FROM account_deletion_objects o WHERE o.request_id=d.id AND o.status<>'deleted') AND NOT EXISTS(SELECT 1 FROM account_deletion_provider_tasks p WHERE p.request_id=d.id AND p.status<>'confirmed')");
  await pool.query("UPDATE account_deletion_requests SET retained_identity=NULL,updated_at=NOW() WHERE retained_identity IS NOT NULL AND financial_retention_until<NOW() AND NOT legal_hold");
  await pool.query("UPDATE account_deletion_requests SET status='expired',member_snapshot='[]' WHERE status='awaiting_confirmation' AND created_at<NOW()-INTERVAL '7 days'");
  return !!job||scanned;
 }
 async function report(){return {requests:(await pool.query("SELECT id,role,account_id,status,created_at,confirmed_at,completed_at,financial_retention_until,(SELECT COUNT(*)::int FROM account_deletion_objects o WHERE o.request_id=d.id AND o.status<>'deleted') AS remaining_files FROM account_deletion_requests d ORDER BY created_at DESC LIMIT 100")).rows,providers:(await pool.query("SELECT p.* FROM account_deletion_provider_tasks p JOIN account_deletion_requests d ON d.id=p.request_id WHERE p.status='pending' ORDER BY p.id LIMIT 200")).rows};}
 async function providerConfirmed(id,evidence,actor){if(!/^[1-9][0-9]*$/.test(String(id))||typeof evidence!=='string'||evidence.trim().length<12||evidence.length>500)throw fail(400,'Record the provider’s verified deletion or retention response reference.');await pool.query("UPDATE account_deletion_provider_tasks SET status='confirmed',evidence_reference=$2,confirmed_at=NOW(),confirmed_by=$3 WHERE id=$1 AND status='pending'",[id,evidence.trim(),String(actor)]);worker.wake();return {ok:true};}
 const worker=require('./background-job').createBackgroundJob({run:processOne,activeMs:1000,onError:()=>console.error('Account deletion cleanup requires review')});
 return {issue,preview,confirm,authenticated,processOne,report,providerConfirmed,start(){if(pool)worker.start();},stop(){worker.stop();}};
}
module.exports={create,NOTICE};
