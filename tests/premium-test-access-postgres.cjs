'use strict';
const target=require('./ci-database.cjs').ciDatabase();
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Pool}=require('pg'),{migrate}=require('../lib/migrations'),access=require('../lib/premium-test-access'),{createPremium}=require('../lib/premium-listeners'),{createOffline}=require('../lib/offline-listening'),{createPlayback}=require('../lib/premium-playback');
const {message}=require('../web/offline-protocol');
const actor={type:'owner_operator',id:'isolated-closed-testing-operator'},key=()=>crypto.randomUUID();
test('bounded non-financial Premium test access and actual protected offline pipeline',async t=>{
 const control=new Pool({connectionString:target.href}),schema='premium_test_'+crypto.randomBytes(6).toString('hex');await control.query('CREATE SCHEMA '+schema);
 const pool=new Pool({connectionString:target.href,options:'-c search_path='+schema});let clock=Date.now();
 try{
  await require('./legacy-bootstrap.cjs').bootstrap(pool);await migrate(pool);
  const h=await require('../lib/passwords').hashPassword('IsolatedTestPassword123');
  async function listener(label){return (await pool.query('INSERT INTO listeners(display_name,email,password_salt,password_hash) VALUES($1,$2,$3,$4) RETURNING id',[label,label+'@closed-test.invalid',h.salt,h.hash])).rows[0].id;}
  const owner=await listener('test-owner'),other=await listener('unrelated-listener');
  const artist=(await pool.query('INSERT INTO creators(display_name,email,password_salt,password_hash,country) VALUES($1,$2,$3,$4,$5) RETURNING id',['Isolated artist','artist@closed-test.invalid',h.salt,h.hash,'Liberia'])).rows[0].id;
  const track=(await pool.query("INSERT INTO music_tracks(creator_id,title,genre,audio_key,audio_mime,audio_bytes,status,published_at) VALUES($1,'Test recording','Gospel','isolated/test.mp3','audio/mpeg',3,'published',NOW()) RETURNING id",[artist])).rows[0].id;
  const counts=async()=> (await pool.query('SELECT (SELECT COUNT(*) FROM premium_orders) AS orders,(SELECT COUNT(*) FROM premium_receipts) AS receipts,(SELECT COUNT(*) FROM premium_entitlements) AS paid_terms,(SELECT COUNT(*) FROM premium_commissions) AS commissions,(SELECT COUNT(*) FROM finance_transfers) AS transfers,(SELECT COUNT(*) FROM premium_streams) AS streams')).rows[0];
  const before=await counts();const premium=createPremium({pool,now:()=>clock});let term;
  await t.test('grant is operator-only, retry-safe, private to the chosen listener, and creates no payment records',async()=>{
   await assert.rejects(access.grant(pool,{listenerId:owner,key:key(),actor:{type:'listener',id:String(owner)}}),e=>e.status===403);
   const grants=await Promise.all([access.grant(pool,{listenerId:owner,key:key(),actor}),access.grant(pool,{listenerId:owner,key:key(),actor})]);term=grants[0];assert.equal(term.id,grants[1].id);
   assert.equal(new Date(term.expires_at)-new Date(term.starts_at),14*86400000);assert.equal(term.paid,false);clock=new Date(term.starts_at).getTime()+1000;
   const state=await premium.status(owner);assert.equal(state.active,true);assert.equal(state.current.test_access_id,term.test_access_id);assert.equal(state.orders.length,0);assert.equal(state.entitlements.length,0);
   assert.equal(await premium.active(other),null);assert.equal((await premium.status(other)).active,false);assert.deepEqual(await counts(),before);
   assert.equal((await pool.query("SELECT COUNT(*)::int AS n FROM platform_audit WHERE action='premium.test_access.granted'")).rows[0].n,1);
  });
  const pair=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}),device=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}),deviceId=key();
  const offline=createOffline({pool,now:()=>clock,signingKey:pair.privateKey,mediaSource:async()=>({bytes:Buffer.from([1,2,3]),mime:'audio/mpeg'})});
  async function proof(action,payload){const c=await offline.challenge(owner,{device_id:deviceId,action});return {device_id:deviceId,nonce:c.nonce,payload,signature:crypto.sign('sha256',Buffer.from(message(deviceId,c.nonce,action,payload)),{key:device.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')};}
  let first,second;
  await t.test('real offline register, challenge, grant and one-use media work without a purchased entitlement',async()=>{
   await offline.register(owner,key(),{device_id:deviceId,public_jwk:device.publicKey.export({format:'jwk'}),label:'Isolated Android test'});
   await assert.rejects(offline.register(other,key(),{device_id:key(),public_jwk:device.publicKey.export({format:'jwk'}),label:'Other account'}),e=>e.status===403);
   first=await offline.grant(owner,key(),await proof('grant',{track_id:String(track),include_media:true}));const p=JSON.parse(Buffer.from(first.token.payload,'base64url').toString());assert.equal(p.entitlement_id,term.id);assert(p.until_ms<=new Date(term.expires_at).getTime());assert.equal(p.until_ms-clock,86400000);
   const row=(await pool.query('SELECT entitlement_id,test_access_id FROM offline_grants WHERE id=$1',[p.grant_id])).rows[0];assert.equal(row.entitlement_id,null);assert.equal(row.test_access_id,term.test_access_id);
   const media=await offline.media(owner,{grant_id:p.grant_id,media_ticket:first.media_ticket});assert.deepEqual(media.bytes,Buffer.from([1,2,3]));await assert.rejects(offline.media(owner,{grant_id:p.grant_id,media_ticket:first.media_ticket}),e=>e.status===409||e.status===403);
   second=await offline.grant(owner,key(),await proof('grant',{track_id:String(track),include_media:true}));
  });
  await t.test('test listening syncs in sequence but cannot create paid royalties, commissions, plays or renewal deferrals',async()=>{
   assert.equal((await createPlayback({pool,now:()=>clock}).start(owner,track)).eligible,false);
   const p=JSON.parse(Buffer.from(first.token.payload,'base64url').toString());clock+=31000;
   const event={id:key(),grant_id:p.grant_id,sequence:1,started_ms:clock-31000,ended_ms:clock,listened_ms:31000};const input=await proof('sync',{events:[event]});const result=await offline.sync(owner,key(),input);assert.equal(result.results[0].status,'test_access');assert.equal(result.sequence,1);assert.deepEqual(await counts(),before);
   assert.equal(Number((await pool.query('SELECT plays FROM music_tracks WHERE id=$1',[track])).rows[0].plays),0);
  });
  await t.test('revocation blocks pending media, future device registration, and Premium display',async()=>{
   await access.revoke(pool,{listenerId:owner,actor});assert.equal(await premium.active(owner),null);assert.equal((await premium.status(owner)).active,false);
   const p=JSON.parse(Buffer.from(second.token.payload,'base64url').toString());await assert.rejects(offline.media(owner,{grant_id:p.grant_id,media_ticket:second.media_ticket}),e=>e.status===403||e.status===404);
   await assert.rejects(offline.register(owner,key(),{device_id:key(),public_jwk:device.publicKey.export({format:'jwk'}),label:'Revoked test'}),e=>e.status===403);
   const retry=await access.grant(pool,{listenerId:owner,key:key(),actor});assert.equal(retry.test_access_id,term.test_access_id);assert.equal(await premium.active(owner),null);
  });
  await t.test('test expiry is automatic and source ownership/history constraints remain strict',async()=>{
   const fresh=await access.grant(pool,{listenerId:other,key:key(),actor});assert.equal(await access.active(pool,other,new Date(fresh.expires_at).getTime()),null);
   await assert.rejects(pool.query('UPDATE premium_test_access SET expires_at=expires_at+INTERVAL \'1 day\' WHERE id=$1',[fresh.test_access_id]),/immutable|rewrit|history/i);
   const grant=(await pool.query('SELECT * FROM offline_grants LIMIT 1')).rows[0];
   await assert.rejects(pool.query("INSERT INTO offline_grants(id,listener_id,device_id,track_id,entitlement_id,asset_hash,issued_at,expires_at,token) VALUES($1,$2,$3,$4,NULL,$5,$6,$7,$8)",[key(),owner,deviceId,track,grant.asset_hash,grant.issued_at,grant.expires_at,grant.token]),/offline_grant_access_source/);
   const otherDevice=key();await offline.register(other,key(),{device_id:otherDevice,public_jwk:device.publicKey.export({format:'jwk'}),label:'Other test account'});
   await assert.rejects(pool.query("INSERT INTO offline_grants(id,listener_id,device_id,track_id,entitlement_id,test_access_id,asset_hash,issued_at,expires_at,token) VALUES($1,$2,$3,$4,NULL,$5,$6,$7,$8,$9)",[key(),other,otherDevice,track,term.test_access_id,grant.asset_hash,grant.issued_at,grant.expires_at,grant.token]),/offline_grant_test_owner/);
   assert.deepEqual(await counts(),before);
  });
  await t.test('private in-service operator audits only supplied accounts, encrypts results, and grants only the owner',async()=>{
   const who=await listener('runtime-owner'),digest=x=>crypto.createHash('sha256').update(x).digest('hex'),pair=crypto.generateKeyPairSync('rsa',{modulusLength:3072}),operation=require('../lib/closed-testing-operation');
   function request(mode){return {RENDER_SERVICE_ID:operation.SERVICE,LAE_CLOSED_TESTING_OPERATION:JSON.stringify({id:'isolated_runtime_operator_request',mode,owner_digest:digest('runtime-owner@closed-test.invalid'),wife_digest:digest('artist@closed-test.invalid'),created_at:new Date(clock).toISOString(),expires_at:new Date(clock+3600000).toISOString(),report_public_key:pair.publicKey.export({type:'spki',format:'pem'})})};}
   function decode(line){const b=JSON.parse(line.slice('LAE_CLOSED_TESTING_RESULT '.length)),key=crypto.privateDecrypt({key:pair.privateKey,oaepHash:'sha256'},Buffer.from(b.key,'base64')),d=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(b.iv,'base64'));d.setAAD(Buffer.from(b.context));d.setAuthTag(Buffer.from(b.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(b.ciphertext,'base64')),d.final()]).toString());}
   const logs=[],beforeGrants=(await pool.query('SELECT COUNT(*)::int AS n FROM premium_test_access')).rows[0].n;
   await operation.run({pool,env:request('audit'),now:()=>clock,log:x=>logs.push(x)});assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM premium_test_access')).rows[0].n,beforeGrants);
   const report=decode(logs[0]);assert.equal(report.accounts[0].listener_exists,true);assert.equal(report.accounts[1].artist_exists,true);assert.equal(report.accounts[1].listener_exists,false);assert.equal(report.passwords_read,false);assert.equal(report.grant,null);assert(!logs[0].includes('runtime-owner'));assert(!logs[0].includes('listener_exists'));
   await operation.run({pool,env:request('grant'),now:()=>clock,log:x=>logs.push(x)});assert.equal((await access.active(pool,who,clock)).test_access_id,decode(logs[1]).grant.test_access_id);
   await operation.run({pool,env:request('grant'),now:()=>clock,log:x=>logs.push(x)});assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM premium_test_access')).rows[0].n,beforeGrants+1);assert.deepEqual(await counts(),before);
  });
 }finally{await pool.end();await control.query('DROP SCHEMA '+schema+' CASCADE');await control.end();}
});
