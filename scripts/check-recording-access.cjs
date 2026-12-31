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
 stage='live release';
 const row=(await get('/deploys?limit=1'))[0];
 const live=row?.deploy||row;
 if(live?.status!=='live'||live.commit?.id!=='1ae15ee5e2a823dcdfcca332cca1dbb9a49d4f4d')throw Error();
 const env=inventory(await get('/env-vars'));
 if(!env.DATABASE_URL||env.LAE_REVIEW_ENVIRONMENT||env.LAE_REVIEW_TEST_ACCESS)throw Error();
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:1,statement_timeout:15000});
 try{
  const db=await pool.connect();
  try{
   stage='transaction';
   await db.query('BEGIN');
   await db.query("SET LOCAL lock_timeout='4s'");
   stage='lookup';
   const result=await db.query(`SELECT id,encode(sha256(convert_to($1::text||regexp_replace(lower(display_name),'[^a-z0-9]','','g'),'UTF8')),'hex')=ANY($3::text[]) AS expected
    FROM creators WHERE deleted_at IS NULL AND created_at<'2026-12-31T01:32:00Z' AND encode(sha256(convert_to($1::text||lower(btrim(email)),'UTF8')),'hex')=$2 FOR UPDATE`,[salt,target,names]);
  stage='unique account';if(result.rowCount!==1)throw Error();
  stage='account name';if(!result.rows[0].expected)throw Error();
  const id=result.rows[0].id;
  const plan=require('../lib/recording-plan');
  const ref='owner-studio-grant-6e1c322987ce';
  stage='single grant';
  await db.query(`INSERT INTO recording_complimentary_access(artist_id,email_fingerprint,grant_reference)
    SELECT id,sha256(convert_to(lower(btrim(email)),'UTF8')),$2 FROM creators WHERE id=$1 AND deleted_at IS NULL
    ON CONFLICT(artist_id) DO NOTHING`,[id,ref]);
  const verify=async()=>{
    const check=await db.query('SELECT 1 FROM recording_complimentary_access WHERE artist_id=$1 AND grant_reference=$2 AND revoked_at IS NULL',[id,ref]);
    if(check.rowCount!==1||(await plan.access(db,id))?.complimentary!==true)throw Error();
    const pro='/studio/recording?mode=pro';
    for(const path of [pro,'/studio/upgrade','/web/pro.js','/web/sounds/bank.json']){
      let status=0,location;
      const response={setHeader(){},writeHead(code,headers){status=code;location=headers?.Location;},end(){}};
      await require('../lib/recording-studio').handle({method:'HEAD'},response,new URL(path,'https://lae-music.com'),{pool:db,me:async()=>({id}),json:()=>{throw Error();}});
      if(path==='/studio/upgrade'?(status!==302||location!==pro):status!==200)throw Error();
    }
  };
  stage='access checks';
  await verify();
  stage='commit';
  await db.query('COMMIT');
  stage='readback';
  await verify();
  console.log('Confirmed one active complimentary grant and verified Professional Studio access and checkout redirect.');
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error;}
  finally{db.release();}
 }finally{await pool.end();}
}
main().catch(()=>{console.log('::error::Unable to verify '+stage);process.exitCode=1;});
