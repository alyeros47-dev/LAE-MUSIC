'use strict';
const crypto=require('node:crypto');
const {fail,transaction,audit}=require('./transactions');
const {hashPassword,verifyPassword,fingerprint}=require('./passwords');
const {encryptionKey,seal,unseal}=require('./account-email');
const linked=require('./account-roles');
const roles=Object.freeze({artist:{table:'creators',sessions:'sessions',owner:'creator_id',cookie:'lae_session'},listener:{table:'listeners',sessions:'listener_sessions',owner:'listener_id',cookie:'lae_listener'}});
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
function accountRole(role){if(!Object.hasOwn(roles,role))throw fail(400,'Choose a listener or artist account.');return roles[role];}
function sessionToken(req,role){const name=accountRole(role).cookie;const value=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';return /^[a-f0-9]{64}$/.test(value)?value:'';}
function deviceLabel(userAgent=''){const ua=String(userAgent).slice(0,500);const device=/iPad|Tablet/i.test(ua)?'Tablet':/Android|iPhone|Mobile/i.test(ua)?'Phone':'Computer';const browser=/Edg\//.test(ua)?'Edge':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'Browser';return ua?device+' · '+browser:'Unrecognised device';}
function createAccountSecurity({pool,mailer={enabled:()=>false},publicOrigin='',emailKey=''}={}){
 const key=encryptionKey(emailKey);let running=false;
 let origin='';try{const u=new URL(publicOrigin);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash)origin=u.origin;}catch{}
 const capabilities=()=>({email_delivery_enabled:!!origin&&!!key&&mailer.enabled()===true,verification_required_for_streaming:false});
 function emailEnabled(){if(!capabilities().email_delivery_enabled)throw fail(503,'Account email delivery is unavailable. Password recovery and verification need a verified email service.');}
 async function rate(scope,identity,maximum=10,seconds=900){
  const bucket=digest(scope+':'+identity);
  const r=await pool.query("INSERT INTO account_security_rates(bucket,attempts,expires_at) VALUES($1,1,NOW()+$2*INTERVAL '1 second') ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN account_security_rates.expires_at<=NOW() THEN 1 ELSE account_security_rates.attempts+1 END,expires_at=CASE WHEN account_security_rates.expires_at<=NOW() THEN EXCLUDED.expires_at ELSE account_security_rates.expires_at END RETURNING attempts",[bucket,seconds]);
  if(r.rows[0].attempts>maximum)throw fail(429,'Too many security requests. Try again later.');
 }
 async function lockedAccount(db,role,id,token){const r=accountRole(role);const user=await linked.lockAccount(db,role,id);if(token!==undefined){const valid=await db.query('SELECT 1 FROM '+r.sessions+' WHERE '+r.owner+'=$1 AND token_hash=$2 AND expires_at>clock_timestamp()',[id,digest(token)]);if(!token||!valid.rowCount)throw fail(401,'Your session has expired. Sign in again.');}return user;}
 async function sessions(role,id,token){const r=accountRole(role);return transaction(pool,async db=>{const u=await lockedAccount(db,role,id,token);const rows=await db.query('SELECT security_id,client_label,created_at,expires_at,token_hash=$2 AS current FROM '+r.sessions+' WHERE '+r.owner+'=$1 AND expires_at>NOW() ORDER BY (token_hash=$2) DESC,expires_at DESC LIMIT 100',[id,digest(token)]);return {role,email:u.email,email_verified_at:u.email_verified_at,sessions:rows.rows,linked_roles:(await linked.members(db,role,id)).map(m=>m.role),...capabilities()};});}
 async function revoke(role,id,token,input){
  const r=accountRole(role);if(!input||!['one','others','all'].includes(input.action)||input.action==='one'&&!/^[1-9][0-9]{0,15}$/.test(String(input.session_id)))throw fail(400,'Choose a valid session action.');await rate('session-revoke:'+role,String(id));
  return transaction(pool,async db=>{const u=await lockedAccount(db,role,id,token);if(!await verifyPassword(input.password,u))throw fail(403,'Current password is incorrect.');
   let targetHash;if(input.action==='one'){const target=(await db.query('SELECT token_hash FROM '+r.sessions+' WHERE '+r.owner+'=$1 AND security_id=$2',[id,input.session_id])).rows[0];if(!target)throw fail(404,'This session is unavailable.');targetHash=target.token_hash;}
   const group=await linked.members(db,role,id);let count=0,current=false;for(const m of group){const cfg=accountRole(m.role),result=await db.query('DELETE FROM '+cfg.sessions+' WHERE '+cfg.owner+'=$1'+(input.action==='one'?' AND token_hash=$2':input.action==='others'?' AND token_hash<>$2':'')+' RETURNING token_hash',input.action==='all'?[m.id]:[m.id,input.action==='one'?targetHash:digest(token)]);count+=result.rowCount;current=current||result.rows.some(row=>row.token_hash===digest(token));}
   await audit(db,{type:role,id},'account.sessions.revoke',String(id),{action:input.action,count});return {ok:true,reauthentication_required:current,roles:group.map(m=>m.role)};
  });
 }
 async function changePassword(role,id,token,input){
  accountRole(role);await rate('password-change:'+role,String(id));const hashed=await hashPassword(input?.newPassword);
  return transaction(pool,async db=>{const u=await lockedAccount(db,role,id,token);if(!await verifyPassword(input?.currentPassword,u))throw fail(403,'Current password is incorrect.');const group=await linked.password(db,role,id,hashed,role==='artist'?token:null);await audit(db,{type:role,id},'account.password.change',String(id));return {ok:true,reauthentication_required:role==='listener',roles:group};});
 }
 async function issue(role,purpose,email,ip,authenticated){
  const automatic=role===undefined||role===null||role==='';
  if(automatic&&purpose!=='reset_password')throw fail(400,'Choose a listener or artist account.');
  const selected=automatic?['artist','listener']:[role];for(const kind of selected)accountRole(kind);
  emailEnabled();
  if(!['reset_password','verify_email'].includes(purpose)||typeof email!=='string')throw fail(400,'Enter a valid email address.');
  email=email.trim().toLowerCase();if(email.length>254||!/^\S+@[^\s@<>]+\.[^\s@<>]+$/.test(email))throw fail(400,'Enter a valid email address.');
  await rate('email-request-ip',String(ip)+':'+(role||'account')+':'+email,30);await rate('email-request:'+(role||'account')+':'+purpose,email,5);
  await transaction(pool,async db=>{
   // One email request finds either account type. Only proved role links share
   // passwords; same-email profiles that were never linked remain independent.
   const covered=new Set();
   for(const kind of selected){
    if(covered.has(kind))continue;
    const r=accountRole(kind),found=await db.query('SELECT id FROM '+r.table+' WHERE email=$1',[email]);if(!found.rowCount)continue;
    const id=found.rows[0].id,u=await lockedAccount(db,kind,id,authenticated?.token);
    if(authenticated&&String(id)!==String(authenticated.id))throw fail(403,'This verification belongs to another account.');if(purpose==='verify_email'&&u.email_verified_at)continue;
    await db.query('UPDATE account_action_tokens SET consumed_at=NOW() WHERE '+r.owner+'=$1 AND purpose=$2 AND consumed_at IS NULL',[id,purpose]);
    const token=crypto.randomBytes(32).toString('hex'),tokenHash=digest(token);
    await db.query("INSERT INTO account_action_tokens(token_hash,role,"+r.owner+",purpose,credential_fingerprint,expires_at) VALUES($1,$2,$3,$4,$5,NOW()+INTERVAL '30 minutes')",[tokenHash,kind,id,purpose,fingerprint(u)]);
    await audit(db,{type:kind,id},'account.email.request',String(id),{purpose});
    const delivery={email:u.email,purpose,role:kind,url:origin+(purpose==='reset_password'?'/recover':'/verify-email')+'#token='+token+'&role='+kind};
    await db.query('INSERT INTO account_email_outbox(id,token_hash,sealed_payload) VALUES($1,$2,$3)',[crypto.randomUUID(),tokenHash,seal(delivery,key,tokenHash)]);
    if(automatic)for(const member of await linked.members(db,kind,id))covered.add(member.role);
   }
  });
  deliveryWorker.wake();
  return {ok:true,message:purpose==='reset_password'?'If an account matches, a password-reset link will be sent. Check your email.':'If verification is needed, a link will be sent. Check your email.'};
 }
 async function consume(role,purpose,token,newPassword,ip){const r=accountRole(role);if(!['reset_password','verify_email'].includes(purpose)||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw fail(400,'This account link is invalid or expired. Request a new link.');const tokenHash=digest(token);const initial=(await pool.query('SELECT '+r.owner+' AS owner FROM account_action_tokens WHERE token_hash=$1 AND role=$2 AND purpose=$3 AND consumed_at IS NULL AND expires_at>clock_timestamp()',[tokenHash,role,purpose])).rows[0];if(!initial)throw fail(400,'This account link is invalid or expired. Request a new link.');await rate('account-link-confirm',tokenHash,10);const hashed=purpose==='reset_password'?await hashPassword(newPassword):null;
  return transaction(pool,async db=>{const u=await lockedAccount(db,role,initial.owner);const q=await db.query('SELECT *,expires_at>clock_timestamp() AS current FROM account_action_tokens WHERE token_hash=$1 FOR UPDATE',[tokenHash]),link=q.rows[0];if(!link||link.consumed_at||!link.current||link.credential_fingerprint!==fingerprint(u))throw fail(400,'This account link is invalid or expired. Request a new link.');
   const group=await linked.members(db,role,u.id);if(hashed){await linked.password(db,role,u.id,hashed);}else{await db.query('UPDATE '+r.table+' SET email_verified_at=COALESCE(email_verified_at,NOW()) WHERE id=$1',[u.id]);await db.query('UPDATE account_action_tokens SET consumed_at=NOW() WHERE token_hash=$1',[tokenHash]);}
   await audit(db,{type:role,id:u.id},'account.'+(hashed?'password.reset':'email.verify'),String(u.id));return {ok:true,roles:group.map(m=>m.role),reauthentication_required:!!hashed,message:hashed?'Password updated. Sign in with your new password.':'Email address verified.'};
  });
 }
 async function register(role,details,userAgent){
  const r=accountRole(role),password=await hashPassword(details.password);await rate('role-registration-account',details.email,30);return transaction(pool,async db=>{
   await linked.emailLock(db,details.email);const otherRole=role==='artist'?'listener':'artist',otherConfig=accountRole(otherRole),other=(await db.query('SELECT * FROM '+otherConfig.table+' WHERE email=$1 FOR UPDATE',[details.email])).rows[0];
   if(other&&!await verifyPassword(details.password,other))throw fail(409,'This email already has a LAE-MUSIC account. Sign in with its existing password, then add the other role from My account.');
   const referrer=await require('./registration-referral').resolve(db,{email:details.email,ref:details.referrer,...(other?otherRole==='artist'?{artistId:other.id}:{listenerId:other.id}:{})});
   const credential=other?{salt:other.password_salt,hash:other.password_hash}:password,args=[details.name,details.email,credential.salt,credential.hash];
   const user=role==='artist'?(await db.query('INSERT INTO creators(display_name,email,password_salt,password_hash,plan,referred_by,country) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,display_name,email,plan,membership_status,country',[...args,details.plan,referrer,details.country])).rows[0]:(await db.query('INSERT INTO listeners(display_name,email,password_salt,password_hash,referred_by) VALUES($1,$2,$3,$4,$5) RETURNING id,display_name,email',[...args,referrer])).rows[0];
   if(other){await db.query('INSERT INTO account_role_links(artist_id,listener_id) VALUES($1,$2)',role==='artist'?[user.id,other.id]:[other.id,user.id]);await linked.password(db,role,user.id,credential);await audit(db,{type:role,id:user.id},'account.roles.connect',String(user.id),{roles:['artist','listener']});}
   const token=crypto.randomBytes(32).toString('hex'),sessionRoles=await linked.issueSessions(db,role,user.id,token,deviceLabel(userAgent));await audit(db,{type:role,id:user.id},'account.register',String(user.id));return {token,user,sessionRoles};
  });
 }
 async function login(role,email,password,userAgent,ip){const r=accountRole(role);if(typeof email!=='string'||email.length>254||typeof password!=='string'||password.length>128)throw fail(401,'Incorrect email or password.');email=email.trim().toLowerCase();await rate('login-account:'+role,email,30);const u=(await pool.query('SELECT * FROM '+r.table+' WHERE email=$1',[email])).rows[0];if(!await verifyPassword(password,u))throw fail(401,'Incorrect email or password.');return transaction(pool,async db=>{const current=await lockedAccount(db,role,u.id);if(fingerprint(current)!==fingerprint(u))throw fail(401,'Your password changed. Sign in again.');const token=crypto.randomBytes(32).toString('hex');const sessionRoles=await linked.issueSessions(db,role,u.id,token,deviceLabel(userAgent));await audit(db,{type:role,id:u.id},'account.signin',String(u.id),{device:deviceLabel(userAgent)});return {token,sessionRoles,user:{id:u.id,display_name:u.display_name,email:u.email,...(role==='artist'?{plan:u.plan,membership_status:u.membership_status}:{})}};});}
 async function logout(role,id,token){return transaction(pool,async db=>{await linked.lockAccount(db,role,id);const group=await linked.members(db,role,id);for(const m of group){const r=accountRole(m.role);await db.query('DELETE FROM '+r.sessions+' WHERE '+r.owner+'=$1 AND token_hash=$2',[m.id,digest(token)]);}return group.map(m=>m.role);});}
 async function deliverOne(){if(running||!capabilities().email_delivery_enabled)return false;running=true;let job;try{
  job=await transaction(pool,async db=>{await db.query("UPDATE account_email_outbox SET status='uncertain',finished_at=NOW() WHERE status='sending' AND claimed_at<NOW()-INTERVAL '2 minutes'");await db.query("UPDATE account_email_outbox o SET status='skipped',finished_at=NOW() FROM account_action_tokens t WHERE o.token_hash=t.token_hash AND o.status='queued' AND (t.consumed_at IS NOT NULL OR t.expires_at<=NOW())");const q=await db.query("SELECT o.id,o.token_hash,o.sealed_payload FROM account_email_outbox o JOIN account_action_tokens t ON t.token_hash=o.token_hash WHERE o.status='queued' AND t.consumed_at IS NULL AND t.expires_at>NOW() ORDER BY o.created_at LIMIT 1 FOR UPDATE OF o SKIP LOCKED");if(!q.rowCount)return null;await db.query("UPDATE account_email_outbox SET status='sending',claimed_at=NOW() WHERE id=$1",[q.rows[0].id]);return q.rows[0];});
  if(!job)return false;let accepted=false;try{const message=unseal(job.sealed_payload,key,job.token_hash),u=new URL(message.url),fragment=new URLSearchParams(u.hash.slice(1));if(digest(fragment.get('token')||'')!==job.token_hash)throw Error('Email envelope mismatch');await mailer.send(message);accepted=true;}catch{/* Never log recipient, credentials or a reset URL. Uncertain sends are not retried. */}
  await transaction(pool,async db=>{await db.query("UPDATE account_email_outbox SET status=$2,finished_at=NOW() WHERE id=$1 AND status='sending'",[job.id,accepted?'sent':'uncertain']);await db.query('UPDATE account_action_tokens SET delivery_state=$2 WHERE token_hash=$1',[job.token_hash,accepted?'accepted':'uncertain']);});return true;
 }finally{running=false;}}
 const {createBackgroundJob}=require('./background-job');
 const deliveryWorker=createBackgroundJob({run:deliverOne,activeMs:1000,onError:()=>console.error('Account email delivery requires review')});
 const maintenanceWorker=createBackgroundJob({run:cleanup,activeMs:1000,onError:()=>console.error('Account security cleanup requires review')});
 function start(){if(!pool)return;maintenanceWorker.start();if(capabilities().email_delivery_enabled)deliveryWorker.start();}
 function stop(){deliveryWorker.stop();maintenanceWorker.stop();}
 async function report(){const [messages,events]=await Promise.all([pool.query('SELECT status,COUNT(*)::int AS count FROM account_email_outbox GROUP BY status'),pool.query("SELECT actor_type,actor_id,action,resource,created_at FROM platform_audit WHERE action LIKE 'account.%' ORDER BY id DESC LIMIT 200")]);return {delivery_enabled:capabilities().email_delivery_enabled,messages:messages.rows,events:events.rows};}
 async function cleanup(){await pool.query('DELETE FROM social_auth_flows WHERE id IN (SELECT id FROM social_auth_flows WHERE expires_at<NOW() LIMIT 1000)');await pool.query('DELETE FROM account_security_rates WHERE bucket IN (SELECT bucket FROM account_security_rates WHERE expires_at<NOW() LIMIT 1000)');await pool.query("DELETE FROM account_action_tokens WHERE token_hash IN (SELECT token_hash FROM account_action_tokens WHERE expires_at<NOW()-INTERVAL '7 days' LIMIT 1000)");}
 return {wakeDelivery:()=>deliveryWorker.wake(),capabilities,rate,sessions,revoke,changePassword,issue,consume,register,login,logout,cleanup,deliverOne,start,stop,report};
}
module.exports={createAccountSecurity,accountRole,sessionToken,deviceLabel};
