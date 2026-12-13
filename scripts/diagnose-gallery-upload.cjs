'use strict';
// Owner-requested diagnosis only: no account, entitlement, catalogue or storage writes.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),{Pool}=require('pg');
const service='srv-db84s7m89jmc73c7l9rg';
async function main(){
 if(process.env.GITHUB_REPOSITORY!=='alyeros47-dev/LAE-MUSIC'||!process.env.RENDER_API_KEY)throw Error('Authorized repository context required');
 const api=async path=>{const r=await fetch('https://api.render.com/v1'+path,{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Private service read failed');return r.json();};
 const identity=await api('/services/'+service);if(!require('./audit-existing-service.cjs').serviceValid(identity))throw Error('Service mismatch');
 const env=require('./audit-existing-service.cjs').inventory(await api('/services/'+service+'/env-vars?limit=100'));
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:1});
 const source=fs.readFileSync('server.js','utf8'),context={crypto,URLSearchParams,Buffer};vm.createContext(context);vm.runInContext(source.slice(source.indexOf('function hmac('),source.indexOf('async function headObject(')),context);
 const store={account:env.R2_ACCOUNT_ID,key:env.R2_ACCESS_KEY_ID,secret:env.R2_SECRET_ACCESS_KEY,bucket:env.R2_BUCKET};
 async function head(key){if(!key)return null;const r=await fetch(context.presign(store,key,'head',60),{method:'HEAD',signal:AbortSignal.timeout(15000)});return {status:r.status,bytes:Number(r.headers.get('content-length')),mime:r.headers.get('content-type')};}
 try{await pool.query('BEGIN READ ONLY');await pool.query("SET LOCAL statement_timeout='15s'");const q=await pool.query("SELECT t.id,t.title,t.status,t.created_at,t.audio_bytes,t.audio_key,t.cover_key,t.audio_mime,EXISTS(SELECT 1 FROM artist_owner_access a WHERE a.artist_id=t.creator_id) AS owner_access,EXISTS(SELECT 1 FROM generation_records g WHERE g.generated_track_id=t.id AND g.creator_id=t.creator_id) AS generated_code FROM music_tracks t WHERE t.created_at>NOW()-INTERVAL '1 day' AND (EXISTS(SELECT 1 FROM artist_owner_access a WHERE a.artist_id=t.creator_id) OR t.creator_id IN (SELECT id FROM creators WHERE email IN ('adrielkinah@gmail.com','fnoah047@gmail.com'))) ORDER BY t.created_at DESC LIMIT 12");await pool.query('COMMIT');const tracks=[];for(const t of q.rows)tracks.push({id:t.id,reported_title:/restore me|pad[aà]/i.test(t.title),status:t.status,created_at:t.created_at,declared_bytes:t.audio_bytes,owner_access:t.owner_access,generated_code:t.generated_code,audio:await head(t.audio_key),cover:await head(t.cover_key)});console.log(JSON.stringify({read_only:true,production_writes:0,tracks},null,2));}finally{await pool.end();}
}
main().catch(()=>{console.error('Private upload diagnosis failed; credentials and account data omitted.');process.exitCode=1;});
