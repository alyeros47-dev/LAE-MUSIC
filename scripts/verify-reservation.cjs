'use strict';
// Owner-approved, single verified repair. No task or account identifiers in reports.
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
  const q=await db.query(`SELECT t.task_id,t.creator_id,t.status,t.usable_output_seen,t.created_at<now()-interval '24 hours' AS overdue,
   u.state, l.expires_at>now() AS active, l.quantity,
   (SELECT count(*)::int FROM prepaid_usage p WHERE p.order_id=u.order_id AND p.state='completed') AS spent
   FROM sonic_test_tasks t LEFT JOIN prepaid_usage u ON u.artist_id=t.creator_id AND u.task_reference=t.task_id
   LEFT JOIN prepaid_lots l ON l.order_id=u.order_id AND l.artist_id=t.creator_id
   WHERE sha256(convert_to(t.task_id,'UTF8'))=decode($1,'hex')`,[digest]);
  if(q.rowCount!==1)throw Error();
  const {task_id,creator_id,...report}=q.rows[0];
  const wallet=await require('../lib/prepaid-credits').wallet(db,creator_id);
  const history=await db.query(`SELECT
    count(*)::int AS matched,count(distinct p.order_id)::int AS packs,count(p.order_id)::int AS paid,
    count(a.artist_id)::int AS complimentary,count(f.artist_id)::int AS launch,count(r.artist_id)::int AS grant,
    count(b.artist_id)::int AS subscription
    FROM sonic_test_tasks t
    LEFT JOIN prepaid_usage p ON p.task_reference=t.task_id AND p.artist_id=t.creator_id AND p.state='completed'
    LEFT JOIN artist_test_generations a ON a.task_reference=t.task_id AND a.artist_id=t.creator_id
    LEFT JOIN artist_free_music_usage f ON f.task_reference=t.task_id AND f.artist_id=t.creator_id
    LEFT JOIN launch_generation_usage r ON r.task_reference=t.task_id AND r.artist_id=t.creator_id
    LEFT JOIN artist_studio_usage b ON b.generation_reference=t.task_id AND b.artist_id=t.creator_id
    WHERE t.creator_id=$1 AND t.status='succeeded' AND encode(sha256(convert_to(t.task_id,'UTF8')),'hex')=ANY($2::text[])`,[creator_id,['9a0729d1431c0e893ab2286e141c98dab1bd23ed0acb1930090d8f544b39dade', 'a3d56143c626b20d19ec4a158db747527955cab591a0b105d77b768eab4eff01', '0d7f17cf5748a168985ce74e4c7a338b28b3bbd5840dff894dc47dbcfecc25db', '5cb6aa6f1d5b7cb99466f69f43ba9786bf30c452250505b785e01720395c69f5', '1ca46511dd447718547cb7174587417f6ac5d393c77b95f96c3108440912ffc6']]);
  const audit=await db.query("SELECT 1 FROM studio_failure_decisions WHERE artist_id=$1 AND task_reference=$2 AND decision='credit_restored'",[creator_id,task_id]);
  await db.query('COMMIT');
  return {...report,available:wallet.available,audit:audit.rowCount,...history.rows[0],auto:s.autoDeploy,production:env.NODE_ENV==='production'};
 }finally{await db.end();}
}
inspect().then(report=>{
 const key=require('fs').readFileSync(__dirname+'/reservation-receipt.pub');
 console.log('::notice::Receipt '+publicEncrypt({key,oaepHash:'sha256'},Buffer.from(JSON.stringify(report).slice(0,310))).toString('base64'));
}).catch(()=>{console.error('::error::Unable to complete '+stage);process.exitCode=1;});
