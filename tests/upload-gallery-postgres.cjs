'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {fixture}=require('./external-upload-fixture.cjs');
(async()=>{const f=await fixture();try{
 const owner=await f.register('Gallery owner'),other=await f.register('Gallery regular');await f.pool.query('INSERT INTO artist_owner_access(artist_id) VALUES($1)',[owner.id]);
 const audio=fs.readFileSync('tests/fixtures/offline-tone.mp3'),art=Buffer.alloc(128);Buffer.from('89504e470d0a1a0a','hex').copy(art);
 const digest=b=>crypto.createHash('sha256').update(b).digest('hex'),key=f.uuid(),input={title:'Dá Mi Padà (Restore Me)',genre:'Gospel Worship',description:'Original rights-holder recording',audioMime:'audio/mpeg',audioBytes:audio.length,coverMime:'image/png',coverBytes:art.length,gospelConfirmed:true,rightsConfirmed:true,audioSha256:digest(audio)};
 // Reproduce the pre-fix production state: the audio reached storage, artwork did not.
 const existing=(await f.pool.query("INSERT INTO music_tracks(creator_id,title,genre,audio_key,audio_mime,audio_bytes,cover_key,cover_mime,rights_confirmed_at) VALUES($1,$2,'Gospel Worship','music/owner/saved.mp3','audio/mpeg',$3,'covers/owner/missing.png','image/png',NOW()) RETURNING id",[owner.id,input.title,audio.length])).rows[0].id;
 f.objects.set('/external-ci/music/owner/saved.mp3',{bytes:audio,type:'audio/mpeg'});
 const wallets=(await f.pool.query('SELECT * FROM generation_wallets ORDER BY creator_id')).rows;
 const start=()=>f.api('/api/music/upload/start',input,owner.cookie,key);
 const attempts=await Promise.all([start(),start()]);for(const r of attempts){assert.equal(r.status,201,r.text);assert.equal(String(r.data().id),String(existing));assert.equal(r.data().resumed,true);assert.equal(r.data().audio_already_stored,true);}
 assert.equal((await f.pool.query('SELECT COUNT(*)::int n FROM music_tracks WHERE creator_id=$1',[owner.id])).rows[0].n,1);
 const missing=await f.api('/api/music/upload/finish',{gospelConfirmed:true,id:existing},owner.cookie);assert.equal(missing.status,400,missing.text);
 assert.equal((await f.pool.query('SELECT status FROM music_tracks WHERE id=$1',[existing])).rows[0].status,'pending_upload');
 const put=await f.api(attempts[1].data().coverUrl,art,owner.cookie,f.uuid(),'PUT',{'content-type':'image/png','content-length':String(art.length)});assert.equal(put.status,200,put.text);
 const finished=await f.api('/api/music/upload/finish',{gospelConfirmed:true,id:existing},owner.cookie);assert.equal(finished.status,200,finished.text);
 const lostResponseRetry=await start();assert.equal(lostResponseRetry.status,201,lostResponseRetry.text);assert.equal(String(lostResponseRetry.data().id),String(existing));assert.equal(lostResponseRetry.data().already_published,true);
 assert.equal((await f.pool.query('SELECT COUNT(*)::int n FROM music_tracks WHERE creator_id=$1',[owner.id])).rows[0].n,1);
 // Same request cannot be repurposed for unrelated audio or another artist.
 const conflict=await f.api('/api/music/upload/start',{...input,audioSha256:'a'.repeat(64)},owner.cookie,key);assert.equal(conflict.status,409,conflict.text);
 const denied=await f.api('/api/music/upload/start',input,other.cookie);assert([400,402,403].includes(denied.status),denied.text);
 await f.pool.query('INSERT INTO artist_owner_access(artist_id) VALUES($1)',[other.id]);
 const wrongTarget=await f.api(attempts[1].data().coverUrl,art,other.cookie,f.uuid(),'PUT',{'content-type':'image/png','content-length':String(art.length)});assert.equal(wrongTarget.status,404,wrongTarget.text);
 const foreign=await f.api('/api/music/upload/finish',{gospelConfirmed:true,id:existing},other.cookie);assert.equal(foreign.status,409,foreign.text);
 assert.deepEqual((await f.pool.query('SELECT * FROM generation_wallets ORDER BY creator_id')).rows,wallets);
 assert.equal((await f.pool.query('SELECT COUNT(*)::int n FROM commerce_orders')).rows[0].n,0);assert.equal((await f.pool.query('SELECT COUNT(*)::int n FROM generation_records')).rows[0].n,0);
 console.log('PASS actual server + disposable PostgreSQL: pre-existing owner audio resumed, missing artwork blocks publication, concurrent retries and lost success response retain one song, no entitlement/credit/payment changes, other artist rejected. Storage transport mocked.');
}finally{await f.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
