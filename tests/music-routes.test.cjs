'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const {Readable}=require('node:stream');const {createRequire}=require('node:module');const path=require('node:path');
const source=fs.readFileSync('server.js','utf8'),start=source.indexOf('const music=(function()'),end=source.indexOf('})().create({pool,me,authAdmin});',start)+'})().create({pool,me,authAdmin});'.length;
const PLANS=require('../lib/plans');
function provenance(sql,args=[]){
 if(sql.startsWith('SELECT 1 FROM launch_generation_usage')||sql.startsWith('SELECT 1 WHERE EXISTS(SELECT 1 FROM launch_claims'))return {rowCount:0,rows:[]};
 const row=x=>({rowCount:1,rows:[x]});
 if(sql.startsWith('SELECT 1 FROM artist_owner_access')||sql.startsWith('SELECT 1 FROM artist_free_music_usage'))return {rowCount:0,rows:[]};
 if(sql.startsWith('SELECT id FROM generation_records'))return row({id:19});
 if(sql.startsWith('SELECT r.result'))return row({result:{generation_id:'19',task_id:'task_fixture_123',clip_id:'clip_fixture_123',audio_sha256:'a'.repeat(64)}});
 if(sql.startsWith('SELECT task_id FROM sonic_test_tasks'))return row({task_id:args[0]});
}

function load({pool,member={id:7,plan:'starter',membership_status:'active'},fetcher=async()=>{throw Error('No storage call expected');}}){const sandbox={require:createRequire(path.resolve('server.js')),console,process:{env:{R2_ACCOUNT_ID:'isolated-test',R2_ACCESS_KEY_ID:'isolated-test-key',R2_SECRET_ACCESS_KEY:'isolated-test-secret',R2_BUCKET:'isolated-test'}},pool,PLANS,me:async()=>member,authAdmin:()=>false,URL,URLSearchParams,AbortSignal,Buffer,fetch:fetcher,ensureCoinTables:async()=>{},sendReleasePush:async()=>{}};vm.runInNewContext(source.slice(start,end)+';globalThis.musicHandler=music.handler;',sandbox);return async(p,{method='GET',body={},headers={}}={})=>{const req=Readable.from([Buffer.from(JSON.stringify(body))]);req.url=p;req.method=method;req.headers={host:'lae.test',...headers};req.socket={remoteAddress:'isolated'};const res=new (require('node:events').EventEmitter)();const chunks=[];Object.assign(res,{writeHead(n,h={}){this.status=n;this.headers=h;},write(b){chunks.push(Buffer.from(b));return true;},end(s){this.body=chunks.length?Buffer.concat(chunks):s?JSON.parse(String(s)):Buffer.alloc(0);},destroy(error){this.failure=error;}});await sandbox.musicHandler(req,res,new URL(p,'https://lae.test'));return res;};}
test('public streaming signs a real platform object without requiring a listener account (storage mocked)',async()=>{let authQueries=0;const call=load({member:null,pool:{query:async(sql,args)=>{assert.equal(args[0],1);assert.match(sql,/SELECT \* FROM music_tracks/);return {rows:[{id:1,creator_id:8,status:'published',audio_key:'music/8/original.mp3'}],rowCount:1};}}});const r=await call('/api/music/tracks/1/stream');assert.equal(r.status,200);const url=new URL(r.body.url);assert.equal(url.hostname,'isolated-test.r2.cloudflarestorage.com');assert.match(url.pathname,/music\/8\/original.mp3/);assert(url.searchParams.has('X-Amz-Signature'));assert.equal(authQueries,0);});
test('upload proxy rejects another artist’s pending target before reaching storage',async()=>{let calls=0;const call=load({pool:{query:async(sql,args)=>{assert.match(sql,/creator_id=\$2/);assert.equal(args[1],7);return {rowCount:0,rows:[]};}},fetcher:async()=>{calls++;}});const r=await call('/api/music/upload/file?id=12&kind=audio',{method:'PUT',headers:{'content-length':'1024','content-type':'audio/mpeg'}});assert.equal(r.status,404);assert.equal(calls,0);});
test('publication rejects forged audio bytes even if stored MIME and length match',async()=>{let published=false;const track={id:1,creator_id:7,status:'pending_upload',audio_key:'music/7/test.mp3',audio_bytes:1024,audio_mime:'audio/mpeg'};const call=load({pool:{query:async sql=>{const permit=provenance(sql);if(permit)return permit;if(sql.startsWith('UPDATE'))published=true;return {rowCount:1,rows:[track]};}},fetcher:async(_url,options)=>options?.method==='HEAD'?new Response(null,{headers:{'Content-Length':'1024','Content-Type':'audio/mpeg'}}):new Response('<html>not an audio file</html>')});const r=await call('/api/music/upload/finish',{method:'POST',body:{gospelConfirmed:true,id:1}});assert.equal(r.status,415);assert.equal(published,false);});
test('concurrent upload reservations respect the final annual slot inside a transaction (serialized mock)',async()=>{let used=5,id=20,tail=Promise.resolve();const pool={async query(sql,args=[]){const permit=provenance(sql,args);if(permit)return permit;if(sql.startsWith('SELECT id,title,used_at'))return {rowCount:1,rows:[{id:19,title:'Original upload',used_at:null}]};if(sql.startsWith('SELECT id FROM studio_releases')||sql.startsWith('SELECT g.id FROM platform_requests'))return {rowCount:0,rows:[]};if(sql.startsWith('UPDATE generation_records'))return {rowCount:1,rows:[]};if(sql.startsWith('SELECT expires_at'))return {rowCount:1,rows:[{expires_at:'2099-01-01'}]};if(sql.includes('membership_generation_terms'))return {rowCount:1,rows:[{n:0}]};if(sql.startsWith('SELECT COUNT(*)::int AS n'))return {rowCount:1,rows:[{n:used}]};if(sql.startsWith('SELECT id,plan,starts_at'))return {rowCount:1,rows:[{id:1,plan:'starter',starts_at:'2026-01-01'}]};if(sql.startsWith('INSERT INTO music_tracks')){used++;return {rowCount:1,rows:[{id:++id}]};}if(sql.startsWith('SELECT id FROM creators')||['BEGIN','COMMIT','ROLLBACK'].includes(sql))return {rowCount:1,rows:[{id:7}]};throw Error('Unexpected music SQL: '+sql);},async connect(){let release;const previous=tail;tail=new Promise(resolve=>{release=resolve;});await previous;const before=used;return {query:async(sql,args)=>{if(sql==='ROLLBACK')used=before;return pool.query(sql,args);},release};}};const call=load({pool});const payload={gospelConfirmed:true,rightsConfirmed:true,uploadCode:'A'.repeat(36),title:'Original upload',genre:'Highlife',description:'Original',audioMime:'audio/mpeg',audioBytes:1024};const results=await Promise.all([call('/api/music/upload/start',{method:'POST',body:payload}),call('/api/music/upload/start',{method:'POST',body:payload})]);assert.equal(results.filter(r=>r.status===201).length,1);assert.equal(used,6);const good=results.find(r=>r.status===201);assert.match(good.body.audioUrl,/^\/api\/music\/upload\/file\?id=/);assert(!good.body.audioUrl.includes('X-Amz'));});

test('lost finish responses can be safely confirmed again for the owned published track',async()=>{let storage=0;const call=load({pool:{query:async(sql,args)=>{assert(sql.includes('creator_id=$2'));assert.equal(args[1],7);return {rowCount:1,rows:[{id:12,creator_id:7,status:'published'}]};}},fetcher:async()=>{storage++;throw Error('No storage operation expected');}});const r=await call('/api/music/upload/finish',{method:'POST',body:{gospelConfirmed:true,id:12}});assert.equal(r.status,200);assert.equal(r.body.already_published,true);assert.equal(storage,0);});
test('reserving an interrupted upload verifies existing audio before skipping its PUT (actual handler, mocked storage)',async()=>{
 const crypto=require('node:crypto'),audio=Buffer.alloc(2048);audio.write('ID3');
 for(const mode of ['stored','corrupt','missing']){
  const queries=[],network=[];
  const row=x=>({rowCount:1,rows:[x]});
  const pool={query:async(sql,args=[])=>{
   if(sql.startsWith('SELECT 1 FROM launch_generation_usage'))return {rowCount:0,rows:[]};
   if(sql.startsWith('SELECT * FROM external_upload_codes'))return {rowCount:0,rows:[]};
   queries.push(sql);
   if(sql.startsWith('SELECT 1 FROM artist_owner_access')||sql.startsWith('SELECT 1 FROM artist_free_music_usage'))return {rowCount:0,rows:[]};
   if(['BEGIN','COMMIT','ROLLBACK'].includes(sql)||sql.startsWith('SELECT id FROM creators')||sql.startsWith('UPDATE music_tracks'))return row({id:7});
   if(sql.startsWith('SELECT expires_at'))return row({expires_at:'2099-01-01'});
   if(sql.includes('membership_generation_terms'))return row({n:0});if(sql.startsWith('SELECT COUNT(*)'))return row({n:sql.includes('$3::bigint')?6:7});
   if(sql.startsWith('SELECT id,plan,starts_at'))return row({id:1,plan:'starter',starts_at:'2026-01-01',publish_track_limit:7,included_generations:2});
   if(sql.startsWith('SELECT id,title,used_at'))return row({id:19,title:'Resume original',used_at:new Date(),generated_track_id:12});
   if(sql.startsWith('SELECT result FROM platform_requests')||sql.startsWith('SELECT r.result FROM platform_requests'))return row({result:{generation_id:'19',task_id:'task_resume_123',clip_id:'clip_resume_123',audio_sha256:crypto.createHash('sha256').update(audio).digest('hex')}});
   if(sql.startsWith('SELECT task_id FROM sonic_test_tasks'))return row({task_id:args[0]});
   if(sql.startsWith('SELECT 1 FROM artist_test_generations'))return {rowCount:0,rows:[]};
   if(sql.startsWith('SELECT id,status,audio_mime'))return row({id:12,status:'pending_upload',audio_mime:'audio/mpeg',audio_bytes:audio.length,audio_key:'music/7/original.mp3',cover_mime:'image/png'});
   if(sql.startsWith('SELECT audio_key,audio_bytes'))return row({audio_key:'music/7/original.mp3',audio_bytes:audio.length,audio_mime:'audio/mpeg'});
   if(sql.startsWith('SELECT id FROM generation_records'))return row({id:19});
   throw Error('Unexpected resume query: '+sql);
  },connect:async()=>({query:pool.query,release(){}})};
  const call=load({pool,fetcher:async(_url,opt={})=>{
   network.push(opt.method||'GET');
   if(opt.method==='HEAD')return new Response(null,{status:mode==='missing'?404:200,headers:{'Content-Length':String(audio.length),'Content-Type':'audio/mpeg'}});
   assert.equal(opt.method,undefined);return new Response(mode==='corrupt'?Buffer.alloc(audio.length,9):audio);
  }});
  const r=await call('/api/music/upload/start',{method:'POST',body:{gospelConfirmed:true,rightsConfirmed:true,uploadCode:'A'.repeat(36),title:'Resume original',genre:'Gospel',audioMime:'audio/mpeg',audioBytes:audio.length,coverMime:'image/png',coverBytes:1024}});
  assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(r.body.id,12);assert.equal(r.body.resumed,true);assert.equal(r.body.audio_already_stored,mode==='stored');
  assert(!queries.some(sql=>sql.startsWith('INSERT')));assert(!network.includes('PUT'));
 }
});
test('next-song audio buffering serves only published originals to all listeners and never writes a play or account record',async()=>{
 const audio=Buffer.from('same-original-audio');
 for(const status of ['published','pending_upload','removed']){
  let reads=0,fetches=0;const call=load({member:null,pool:{query:async(sql,args)=>{assert.match(sql,/^SELECT \* FROM music_tracks/);assert.equal(args[0],12);reads++;return {rowCount:1,rows:[{id:12,status,audio_key:'music/7/original.mp3',audio_mime:'audio/mpeg',audio_bytes:audio.length}]};}},fetcher:async(_url,init)=>{fetches++;assert.equal(init.method,'GET');return new Response(audio,{headers:{'Content-Type':'audio/mpeg','Content-Length':String(audio.length)}});}});
  const response=await call('/api/music/tracks/12/audio?url=https://untrusted.invalid/ignored');assert.equal(response.status,status==='published'?200:404);assert.equal(reads,1);assert.equal(fetches,status==='published'?1:0);if(status==='published')assert.deepEqual(response.body,audio);
 }
});
test('published M4A recordings use the native audio route without changing bytes, play counts or account state',async()=>{
 const audio=Buffer.from('original-m4a-container-bytes'),ranges=[undefined,'bytes=0-7'];
 for(const range of ranges){
  let reads=0,fetches=0;
  const call=load({member:null,pool:{query:async(sql,args)=>{
   assert.match(sql,/^SELECT \* FROM music_tracks/);assert.equal(args[0],33);reads++;
   return {rowCount:1,rows:[{id:33,status:'published',audio_key:'music/49/existing.m4a',audio_mime:'audio/x-m4a',audio_bytes:audio.length}]};
  }},fetcher:async(_url,init)=>{
   fetches++;assert.equal(init.headers.Range,range);
   const data=range?audio.subarray(0,8):audio;
   return new Response(data,{status:range?206:200,headers:{'Content-Type':'audio/x-m4a','Content-Length':String(data.length),...(range?{'Content-Range':`bytes 0-7/${audio.length}`}:{})}});
  }});
  const response=await call('/api/music/tracks/33/audio',{headers:range?{range}:{}});
  assert.equal(response.status,range?206:200);assert.equal(response.headers['Content-Type'],'audio/mp4');
  assert.deepEqual(response.body,range?audio.subarray(0,8):audio);
  assert.equal(reads,1);assert.equal(fetches,1);
 }
});
