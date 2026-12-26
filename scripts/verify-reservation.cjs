'use strict';
// Single owner-requested diagnostic. No task or account identifiers in reports.
const {inventory,serviceValid}=require('./audit-existing-service.cjs');
const {publicEncrypt}=require('node:crypto');
const service='/services/srv-db84s7m89jmc73c7l9rg';
const digest='8668f4eff57290f507b16570be15cc6423a7480dc050906e20374349721e89b3';
let stage='context';
async function inspect(){
 if(process.env.GITHUB_REPOSITORY!=='alyeros47-dev/LAE-MUSIC'||process.env.GITHUB_REF!=='refs/heads/ops/verify-studio-reservation'||!process.env.RENDER_API_KEY) throw Error();
 const get=async path=>{
  const r=await fetch('https://api.render.com/v1'+service+path,{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error();return r.json();
 };
 stage='service';
 const s=await get('');
 if(!serviceValid(s)||s.ownerId!=='tea-das55rjbc2fs739ccegg'||s.branch!=='main')throw Error();
 stage='configuration';
 const env=inventory(await get('/env-vars'));
 if(!env.DATABASE_URL||env.LAE_REVIEW_ENVIRONMENT||env.LAE_REVIEW_TEST_ACCESS)throw Error();
 stage='connection';
 const db=new (require('pg').Client)(require('../lib/database').databaseOptions(env));
 await db.connect();
 try{
  stage='lookup';
  await db.query('BEGIN READ ONLY');
  await db.query("SET LOCAL statement_timeout='10s'");
  const q=await db.query(`SELECT t.task_id,t.status,t.usable_output_seen,t.created_at<now()-interval '24 hours' AS overdue,
   u.state, l.expires_at>now() AS active, l.quantity,
   (SELECT count(*)::int FROM prepaid_usage p WHERE p.order_id=u.order_id AND p.state='completed') AS spent
   FROM sonic_test_tasks t LEFT JOIN prepaid_usage u ON u.artist_id=t.creator_id AND u.task_reference=t.task_id
   LEFT JOIN prepaid_lots l ON l.order_id=u.order_id AND l.artist_id=t.creator_id
   WHERE sha256(convert_to(t.task_id,'UTF8'))=decode($1,'hex')`,[digest]);
  await db.query('COMMIT');
  if(q.rowCount!==1)return {matches:q.rowCount};
  const {task_id,...report}=q.rows[0];
  if(!['pending','running','verification_required'].includes(report.status)||!env.MUSICAPI_API_KEY)return report;
  stage='provider';
  const r=await fetch('https://api.musicapi.ai/api/v1/sonic/task/'+encodeURIComponent(task_id),{headers:{Authorization:'Bearer '+env.MUSICAPI_API_KEY},redirect:'error',signal:AbortSignal.timeout(20000)});
  const j=await r.json().catch(()=>({}));
  const result={http:r.status,audio:/audio[_-]?url.{1,8}https/i.test(JSON.stringify(j))};
  const scan=(x,p='')=>{
    if(!x||typeof x!=='object'||p.length>40)return;
    if(Array.isArray(x))return scan(x[0],p+'[]');
    for(const [k,v] of Object.entries(x)){
      if(!/^[a-z_]{1,20}$/i.test(k))continue;
      if(/^(task_)?(status|code|state|error_type|type|success|fail_reason)$/i.test(k)&&/^[a-z_0-9 -]{1,32}$/i.test(String(v)))result[p+k]=v;
      if(v&&typeof v==='object')scan(v,p+k+'.');
    }
  };
  scan(j);
  result.fields=Object.keys(j).filter(k=>/^[a-z_]{1,20}$/i.test(k)).join(',').slice(0,100);
  return result;
 }finally{await db.end();}
}
inspect().then(report=>{
 const key=require('fs').readFileSync(__dirname+'/reservation-receipt.pub');
 console.log('::notice::Receipt '+publicEncrypt({key,oaepHash:'sha256'},Buffer.from(JSON.stringify(report).slice(0,310))).toString('base64'));
}).catch(()=>{console.error('::error::Unable to complete '+stage);process.exitCode=1;});
