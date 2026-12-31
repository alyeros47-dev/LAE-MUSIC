'use strict';
// One approved account only. Fail closed and export no account or connection values.
const {Pool}=require('pg'),crypto=require('node:crypto');
const {inventory,serviceValid}=require('./audit-existing-service.cjs');
let stage='context';
async function main(){
 const e=process.env;
 if(e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_ACTOR!=='alyeros47-dev'||e.GITHUB_REPOSITORY!=='alyeros47-dev/LAE-MUSIC'||e.GITHUB_REF!=='refs/heads/ops/recording-access-check'||!e.RENDER_API_KEY||Date.now()>Date.parse('2026-12-31T04:00:00Z'))throw Error();
 if(crypto.createHash('sha256').update(e.ACCOUNT_MATCH).digest('hex')!=='1cd2bacade36afd9cd16c38acd92a37ad8a845b345d7ac48f3c14f0f6da528d9')throw Error();
 const [salt,target,...names]=JSON.parse(e.ACCOUNT_MATCH);
 stage='service';
 const get=async path=>{
  const res=await fetch('https://api.render.com/v1/services/srv-db84s7m89jmc73c7l9rg'+path,{headers:{Authorization:'Bearer '+e.RENDER_API_KEY},signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!res.ok)throw Error();
  return res.json();
 };
 const service=await get('');
 if(!serviceValid(service)||service.ownerId!=='tea-das55rjbc2fs739ccegg'||service.branch!=='main')throw Error();
 const env=inventory(await get('/env-vars'));
 if(!env.DATABASE_URL||env.LAE_REVIEW_ENVIRONMENT||env.LAE_REVIEW_TEST_ACCESS)throw Error();
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:1,statement_timeout:15000,options:'-c default_transaction_read_only=on'});
 try{
  stage='lookup';
  const result=await pool.query(`SELECT id,encode(sha256(convert_to($1::text||regexp_replace(lower(display_name),'[^a-z0-9]','','g'),'UTF8')),'hex')=ANY($3::text[]) AS expected
    FROM creators WHERE deleted_at IS NULL AND created_at<'2026-12-31T01:32:00Z' AND encode(sha256(convert_to($1::text||lower(btrim(email)),'UTF8')),'hex')=$2`,[salt,target,names]);
  stage='unique account';if(result.rowCount!==1)throw Error();
  stage='account name';if(!result.rows[0].expected)throw Error();
  console.log('Requested account confirmed.');
 }finally{await pool.end();}
}
main().catch(()=>{console.log('::error::Unable to verify '+stage);process.exitCode=1;});
