'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('verified account deletion: complete database/email/storage workflow with disposable identities only',async t=>{
 const f=await require('./external-upload-fixture.cjs').fixture(),{pool}=f,key='d'.repeat(64),mail=[];
 const accounts=require('../lib/account-security').createAccountSecurity({pool,emailKey:key,publicOrigin:'https://lae-music.com',mailer:{enabled:()=>true,send:async message=>mail.push(message)}});
 const {runtime}=require('./runtime.cjs'),env={...f.env,ACCOUNT_EMAIL_KEY:key},erased=[],objects=new Set();let failStorage=false;
 const app=await runtime({pool,env,accountService:accounts,eraseObject:async k=>{if(failStorage)throw Error('Fixture storage offline');erased.push(k);objects.delete(k);},listObjects:async prefix=>[...objects].filter(k=>k.startsWith(prefix))});
 accounts.stop();
 // Test the same service through actual request handlers and directly for jobs.
 const deletion=require('../lib/account-deletion').create({pool,accounts,env,eraseObject:async k=>{if(failStorage)throw Error('Fixture storage offline');erased.push(k);objects.delete(k);},listObjects:async prefix=>[...objects].filter(k=>k.startsWith(prefix))});
 async function api(path,body,cookie){return app.request(path,{method:body===undefined?'GET':'POST',body,headers:{...(cookie?{cookie}:{}),origin:'https://lae.test'}});}
 const cookies=r=>[r.headers['set-cookie']||[]].flat().map(x=>x.split(';')[0]).join('; '),password='DeletionFixturePassword123';
 async function listener(name){const email=name.toLowerCase().replaceAll(' ','-')+'@deletion.invalid',r=await api('/api/listener/register',{name,email,password,confirmPassword:password});assert.equal(r.status,201,r.text);return {id:r.json().user.id,email,cookie:cookies(r)};}
 async function request(email){const r=await api('/api/platform/account-deletion/request',{email});assert.equal(r.status,200,r.text);await accounts.deliverOne();return mail.filter(m=>m.email===email).at(-1);}
 const token=m=>new URLSearchParams(new URL(m.url).hash.slice(1)).get('token');
 try{
  const owner=await listener('Delete Listener'),other=await listener('Preserve Listener');
  await t.test('generic request does not reveal existence and the email link does not itself delete',async()=>{
   const known=await api('/api/platform/account-deletion/request',{email:owner.email}),unknown=await api('/api/platform/account-deletion/request',{email:'unknown@deletion.invalid'});assert.equal(known.status,200);assert.deepEqual(known.json(),unknown.json());await accounts.deliverOne();assert.equal(mail.length,1);assert.equal(mail[0].purpose,'delete_account');assert.equal(mail[0].url.split('#')[0],'https://lae-music.com/delete-account');
   const p=await api('/api/platform/account-deletion/preview',{token:token(mail[0])});assert.equal(p.status,200);assert.deepEqual(p.json().roles,['listener']);assert.equal((await pool.query('SELECT deleted_at FROM listeners WHERE id=$1',[owner.id])).rows[0].deleted_at,null);
   assert.equal((await api('/api/platform/account-deletion/confirm',{token:token(mail[0]),confirm:false})).status,400);
  });
  await t.test('expired links fail; issuing another revokes the old; password changes invalidate confirmation',async()=>{
   const first=token(mail[0]);await pool.query("UPDATE account_action_tokens SET expires_at=NOW()-INTERVAL '1 second',created_at=NOW()-INTERVAL '31 minutes' WHERE token_hash=$1",[crypto.createHash('sha256').update(first).digest('hex')]);assert.equal((await api('/api/platform/account-deletion/confirm',{token:first,confirm:true})).status,400);
   const second=token(await request(owner.email));const third=token(await request(owner.email));assert.equal((await api('/api/platform/account-deletion/preview',{token:second})).status,400);
   await pool.query('UPDATE listeners SET password_salt=$1 WHERE id=$2',['f'.repeat(32),owner.id]);assert.equal((await api('/api/platform/account-deletion/confirm',{token:third,confirm:true})).status,409);
   const credential=await require('../lib/passwords').hashPassword(password);await pool.query('UPDATE listeners SET password_salt=$1,password_hash=$2 WHERE id=$3',[credential.salt,credential.hash,owner.id]);
  });
  await t.test('authenticated deletion requires current password and cannot select another account ID',async()=>{
   assert.equal((await api('/api/platform/account-deletion/authenticated',{role:'listener',account_id:owner.id,confirm:true,password:'wrong'},other.cookie)).status,403);
   assert.equal((await api('/api/platform/account-deletion/authenticated',{role:'listener',account_id:owner.id,confirm:true,password},'')).status,401);
  });
  await t.test('confirmed listener is erased, replay rejected and another signed-in person is preserved',async()=>{
   await pool.query("INSERT INTO listener_playlists(listener_id,name) VALUES($1,'Private playlist')",[owner.id]);
   await pool.query('DELETE FROM account_security_rates');
   const value=token(await request(owner.email)),r=await api('/api/platform/account-deletion/confirm',{token:value,confirm:true},other.cookie);assert.equal(r.status,200,r.text);assert.equal(r.headers['set-cookie'],undefined,'Another signed-in account must not be logged out');
   const row=(await pool.query('SELECT * FROM listeners WHERE id=$1',[owner.id])).rows[0];assert(row.deleted_at);assert.equal(row.display_name,'Deleted account');assert(row.email.endsWith('@deleted.invalid'));assert(!JSON.stringify(row).includes(owner.email));
   assert.equal((await pool.query('SELECT * FROM listener_sessions WHERE listener_id=$1',[owner.id])).rowCount,0);assert.equal((await pool.query('SELECT * FROM listener_playlists WHERE listener_id=$1',[owner.id])).rowCount,0);
   assert.equal((await api('/api/platform/account-deletion/confirm',{token:value,confirm:true})).status,400);
   assert.equal((await api('/api/listener/login',{email:owner.email,password})).status,401);assert.equal((await api('/api/listener/me',undefined,other.cookie)).status,200);
   const archived=(await pool.query('SELECT retained_identity FROM account_deletion_requests WHERE id=$1',[r.json().reference])).rows[0];assert.equal(archived.retained_identity,null,'No paid records means no six-year identity archive');await deletion.processOne();assert.equal((await pool.query('SELECT status FROM account_deletion_requests WHERE id=$1',[r.json().reference])).rows[0].status,'completed');
  });
  await t.test('concurrent confirmations erase once and cannot replay another deletion',async()=>{
   const x=await listener('Concurrent Deletion'),value=token(await request(x.email));const results=await Promise.all([api('/api/platform/account-deletion/confirm',{token:value,confirm:true}),api('/api/platform/account-deletion/confirm',{token:value,confirm:true})]);assert.deepEqual(results.map(x=>x.status).sort(),[200,400]);assert.equal((await pool.query("SELECT COUNT(*)::int AS n FROM account_deletion_requests WHERE role='listener' AND account_id=$1 AND local_erased_at IS NOT NULL",[x.id])).rows[0].n,1);
  });
  const artist=await f.register('Deletion Artist'),email=(await pool.query('SELECT email FROM creators WHERE id=$1',[artist.id])).rows[0].email;await f.buy(artist,'starter','artist_subscription');
  await t.test('linked artist/listener erasure retains exact financial rows and removes owned audio/lyrics/voice',async()=>{
   const created=await api('/api/listener/register',{name:'Connected Listener',email,password:'ExternalFixturePass123',confirmPassword:'ExternalFixturePass123'});assert.equal(created.status,201,created.text);const listenerId=created.json().user.id;
   const audio='music/'+artist.id+'/owned.mp3',cover='covers/'+artist.id+'/cover.png',orphan='voice-profiles/'+artist.id+'/old.wav';[audio,cover,orphan].forEach(k=>objects.add(k));
   await pool.query("INSERT INTO music_tracks(creator_id,title,genre,description,audio_key,cover_key,audio_mime,audio_bytes,status) VALUES($1,'Private recording','Gospel','Private text',$2,$3,'audio/mpeg',1024,'published')",[artist.id,audio,cover]);
   await pool.query("INSERT INTO generation_records(creator_id,code_hash,model,title,lyrics,style) VALUES($1,$2,'test-model','Personal song','Personal lyrics','Personal style')",[artist.id,crypto.randomBytes(32).toString('hex')]);
   await pool.query('CREATE TABLE IF NOT EXISTS artist_voice_profiles(creator_id BIGINT PRIMARY KEY,object_key TEXT,task_id TEXT,persona_id TEXT,status TEXT)');await pool.query("INSERT INTO artist_voice_profiles VALUES($1,$2,'voice-fixture-task','voice-fixture-persona','ready')",[artist.id,orphan]);
   const device=crypto.randomUUID(),order=crypto.randomUUID(),quote=crypto.randomUUID(),attempt=crypto.randomUUID(),grant=crypto.randomUUID();
   const book=require('../lib/premium-pricing').catalog(require('./premium-fixtures.cjs').approvedPricing());
   await require('../lib/transactions').transaction(pool,async db=>{
    await require('../lib/premium-pricing').recordApproval(db,book);
    await db.query("INSERT INTO premium_orders(id,listener_id,plan,currency,amount_minor,days,expires_at,pricing_revision) VALUES($1,$2,'annual','USD',588,365,NOW()+INTERVAL '1 hour',$3)",[order,listenerId,book.revision]);
    await db.query("INSERT INTO payment_checkout_quotes(id,premium_order_id,provider,base_currency,base_minor,charge_currency,charge_minor,expires_at) VALUES($1,$2,'paystack','USD',588,'USD',588,NOW()+INTERVAL '5 minutes')",[quote,order]);
    await db.query("INSERT INTO premium_attempts(id,order_id,quote_id,provider,merchant_id,mode,reference,status) VALUES($1,$2,$3,'paystack','deletion-fixture','test',$4,'paid')",[attempt,order,quote,crypto.randomUUID()]);
    await db.query("INSERT INTO premium_receipts(order_id,provider,merchant_id,payment_id,mode,currency,amount_minor) VALUES($1,'paystack','deletion-fixture',$2,'test','USD',588)",[order,crypto.randomUUID()]);
    await db.query("INSERT INTO premium_presentments(order_id,quote_id,attempt_id,base_currency,base_minor,charge_currency,charge_minor,usd_equivalent_minor,exchange_rate,conversion_at) SELECT $1,$2,$3,'USD',588,'USD',588,588,'1',created_at FROM payment_checkout_quotes WHERE id=$2",[order,quote,attempt]);
    const ent=(await db.query("INSERT INTO premium_entitlements(order_id,listener_id,starts_at,expires_at) VALUES($1,$2,NOW(),NOW()+INTERVAL '1 year') RETURNING id",[order,listenerId])).rows[0].id;
    await db.query("INSERT INTO offline_devices(id,listener_id,public_jwk,label) VALUES($1,$2,'{\"kty\":\"EC\",\"fixture\":true}','My personal phone')",[device,listenerId]);
    const trackId=(await db.query('SELECT id FROM music_tracks WHERE creator_id=$1',[artist.id])).rows[0].id;
    await db.query("INSERT INTO offline_grants(id,listener_id,device_id,track_id,entitlement_id,asset_hash,issued_at,expires_at,token) VALUES($1,$2,$3,$4,$5,'fixture-hash',NOW(),NOW()+INTERVAL '1 day','{\"signed\":true}')",[grant,listenerId,device,trackId,ent]);
    await db.query("INSERT INTO song_comments(track_id,listener_id,body) VALUES($1,$2,'Personal comment')",[trackId,listenerId]);
   });
   const before=(await pool.query('SELECT * FROM commerce_orders WHERE artist_id=$1 ORDER BY id',[artist.id])).rows;
   const value=token(await request(email)),r=await api('/api/platform/account-deletion/confirm',{token:value,confirm:true});assert.equal(r.status,200,r.text);const ref=r.json().reference;
   assert.equal((await pool.query('SELECT * FROM listeners WHERE id=$1',[listenerId])).rows[0].display_name,'Deleted account');assert.equal((await pool.query('SELECT * FROM creators WHERE id=$1',[artist.id])).rows[0].display_name,'Deleted account');
   assert.deepEqual((await pool.query('SELECT * FROM commerce_orders WHERE artist_id=$1 ORDER BY id',[artist.id])).rows,before);
   const track=(await pool.query('SELECT * FROM music_tracks WHERE creator_id=$1',[artist.id])).rows[0];assert.equal(track.status,'removed');assert.equal(track.title,'Deleted recording');assert.equal((await pool.query('SELECT lyrics,style FROM generation_records WHERE creator_id=$1',[artist.id])).rows[0].lyrics,'');assert.equal((await pool.query('SELECT * FROM artist_voice_profiles WHERE creator_id=$1',[artist.id])).rowCount,0);
   assert((await pool.query('SELECT revoked_at FROM offline_devices WHERE id=$1',[device])).rows[0].revoked_at);assert.equal((await pool.query('SELECT 1 FROM offline_grant_revocations WHERE grant_id=$1',[grant])).rowCount,1);assert.equal((await pool.query('SELECT token FROM offline_grants WHERE id=$1',[grant])).rows[0].token.signed,true,'Past stream verification evidence stays immutable');assert.equal((await pool.query('SELECT body FROM song_comments WHERE listener_id=$1',[listenerId])).rows[0].body,'[deleted]');
   const retained=(await pool.query('SELECT * FROM account_deletion_requests WHERE id=$1',[ref])).rows[0];assert(retained.retained_identity&&!retained.retained_identity.includes(email));assert(retained.financial_retention_until.getUTCFullYear()>=2032);
   await pool.query('UPDATE account_deletion_objects SET next_attempt_at=NOW() WHERE request_id=$1',[ref]);failStorage=true;await deletion.processOne();assert.equal(erased.length,0,'Failed storage deletion must not be marked successful');assert.equal((await pool.query("SELECT COUNT(*)::int AS n FROM account_deletion_objects WHERE request_id=$1 AND status='deleted'",[ref])).rows[0].n,0);failStorage=false;await pool.query('UPDATE account_deletion_objects SET next_attempt_at=NOW() WHERE request_id=$1',[ref]);await pool.query('UPDATE account_deletion_prefixes SET next_attempt_at=NOW() WHERE request_id=$1',[ref]);for(let i=0;i<15;i++)await deletion.processOne();assert.equal(objects.size,0);assert(erased.includes(orphan));
   assert.equal((await pool.query('SELECT status FROM account_deletion_requests WHERE id=$1',[ref])).rows[0].status,'processing','Provider confirmation must not be fabricated');
   for(const task of (await deletion.report()).providers.filter(x=>x.request_id===ref)){await assert.rejects(deletion.providerConfirmed(task.id,'unverified','fixture'));await deletion.providerConfirmed(task.id,'Fixture verified provider deletion reference '+task.id,'fixture-owner');}
   await deletion.processOne();assert.equal((await pool.query('SELECT status FROM account_deletion_requests WHERE id=$1',[ref])).rows[0].status,'completed');
   assert.deepEqual((await pool.query('SELECT * FROM commerce_orders WHERE artist_id=$1 ORDER BY id',[artist.id])).rows,before);
   await pool.query("UPDATE music_tracks SET status='published',title='Late private content' WHERE creator_id=$1",[artist.id]);assert.equal((await pool.query('SELECT status,title FROM music_tracks WHERE creator_id=$1',[artist.id])).rows[0].title,'Deleted recording');
   await assert.rejects(pool.query("INSERT INTO sonic_test_tasks(task_id,creator_id) VALUES('after-deletion-task',$1)",[artist.id]),/account has been deleted/);
  });
 }finally{accounts.stop();deletion.stop();await f.close();}
});
