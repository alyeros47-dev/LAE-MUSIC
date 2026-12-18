'use strict';
// Owner-approved Ambassador dashboard release. Reuses the proven encrypted backup/restore procedure.
// This script never enables special milestone accrual or disbursements.
// Provider credentials and customer records never enter console output.
const fs=require('node:fs'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{Pool}=require('pg');
const SERVICE='srv-db84s7m89jmc73c7l9rg',OWNER='tea-das55rjbc2fs739ccegg',REPO='alyeros47-dev/LAE-MUSIC';
const {fingerprint}=require('../lib/neon-recovery-rehearsal');
function command(args,{env={},input}={}){return new Promise((resolve,reject)=>{const p=spawn('docker',args,{env:{...process.env,...env},stdio:['pipe','pipe','pipe']}),out=[];let size=0;const timer=setTimeout(()=>p.kill('SIGKILL'),180000);p.stdout.on('data',b=>{size+=b.length;if(size>128*1024*1024)p.kill('SIGKILL');else out.push(b);});p.stderr.resume();p.on('error',()=>{clearTimeout(timer);reject(Error('Private database tool unavailable'));});p.on('close',code=>{clearTimeout(timer);code===0?resolve(Buffer.concat(out)):reject(Error('Private database tool failed: '+String(code)));});p.stdin.on('error',()=>{});p.stdin.end(input);});}
function saveEncrypted(name,data){const key=crypto.randomBytes(32),iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv),encrypted=Buffer.concat([c.update(data),c.final()]),wrapped=crypto.publicEncrypt({key:fs.readFileSync('scripts/prepaid-audit-public.pem'),oaepHash:'sha256',padding:crypto.constants.RSA_PKCS1_OAEP_PADDING},key);fs.mkdirSync('artifacts/production-credit-release',{recursive:true});fs.writeFileSync('artifacts/production-credit-release/'+name+'.encrypted.json',JSON.stringify({key:wrapped.toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),ciphertext:encrypted.toString('base64')}),{mode:0o600});}
let stage='context';
async function main(){
 const mode=process.env.LAE_CREDIT_RELEASE_OPERATION;
 if(process.env.GITHUB_REPOSITORY!==REPO||!['backup','activate','verify'].includes(mode)||!process.env.RENDER_API_KEY||!['refs/heads/main','refs/heads/release/affiliate-ambassadors-production'].includes(process.env.GITHUB_REF))throw Error('Authorized release context required');
 const api=async(path)=>{const r=await fetch('https://api.render.com/v1'+path,{headers:{Authorization:'Bearer '+process.env.RENDER_API_KEY},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Existing service read failed');return r.json();};
 stage='service-identity';const service=await api('/services/'+SERVICE);if(service.ownerId!==OWNER||service.branch!=='main'||!require('./audit-existing-service.cjs').serviceValid(service))throw Error('Production identity mismatch');
 stage='deployment-baseline';const deployments=await api('/services/'+SERVICE+'/deploys?limit=1'),live=deployments[0]?.deploy||deployments[0];
 stage='environment';const env=require('./audit-existing-service.cjs').inventory(await api('/services/'+SERVICE+'/env-vars'));
 if(['LAE_REVIEW_ENVIRONMENT','LAE_REVIEW_TEST_ACCESS'].some(k=>env[k])||!env.DATABASE_URL)throw Error('Production environment did not match release requirements');
 const pool=new Pool({...require('../lib/database').databaseOptions(env),max:3});
 const payout=require('../config/affiliate-payouts.json');if(payout.enabled||payout.merchant_disbursements_confirmed||payout.controlled_live_test_verified)throw Error('Live disbursements must remain disabled');
 const environmentDigest=crypto.createHash('sha256').update(JSON.stringify(Object.entries(env).sort(([a],[b])=>a.localeCompare(b)))).digest('hex');
 const report={environment_sha256:environmentDigest,operation:mode,run:process.env.GITHUB_RUN_ID,source:process.env.GITHUB_SHA,previous_deploy:live?.id,previous_commit:live?.commit?.id,service:SERVICE,at:new Date().toISOString(),disbursements_enabled:false};
 try{
  if(mode==='backup'){
   if(live?.status!=='live'||live.commit?.id!==process.env.LAE_CREDIT_RELEASE_BASELINE)throw Error('Live baseline changed before backup');
   stage='database-version';const major=Number((await pool.query('SHOW server_version_num')).rows[0].server_version_num.slice(0,-4));if(![16,17,18].includes(major))throw Error('Unsupported backup PostgreSQL version');
   const image='postgres:'+major,name='lae-credit-recovery-'+process.env.GITHUB_RUN_ID,password=crypto.randomBytes(24).toString('hex'),u=new URL(env.DATABASE_URL),snapshotDb=await pool.connect();let original,dump;
   try{stage='snapshot';await snapshotDb.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const snapshot=(await snapshotDb.query('SELECT pg_export_snapshot() AS id')).rows[0].id;stage='snapshot-fingerprint';original=await fingerprint(pool,undefined,undefined,undefined,snapshot);
    stage='database-dump';dump=await command(['run','--rm','-i','--mount','type=bind,src=/etc/ssl/certs/ca-certificates.crt,dst=/run/lae-ca.pem,readonly',...['PGHOST','PGPORT','PGUSER','PGPASSWORD','PGDATABASE','PGSSLMODE','PGSSLROOTCERT'].flatMap(k=>['-e',k]),image,'pg_dump','--format=custom','--no-owner','--no-acl','--schema=public','--snapshot='+snapshot],{env:{PGHOST:u.hostname,PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGDATABASE:decodeURIComponent(u.pathname.slice(1)),PGSSLMODE:'verify-full',PGSSLROOTCERT:'/run/lae-ca.pem'}});await snapshotDb.query('COMMIT');
   }catch(e){await snapshotDb.query('ROLLBACK').catch(()=>{});throw e;}finally{snapshotDb.release();}
   if(dump.slice(0,5).toString()!=='PGDMP')throw Error('Invalid custom database backup');
   stage='encrypt-backup';saveEncrypted('database-backup',dump);saveEncrypted('baseline',Buffer.from(JSON.stringify({...report,fingerprint:original,dump_sha256:crypto.createHash('sha256').update(dump).digest('hex')})));
   let local,created=false;try{
    stage='restore-container';await command(['run','-d','--name',name,'-p','127.0.0.1:55439:5432','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=lae_restore',image],{env:{POSTGRES_PASSWORD:password}});created=true;
    local=new Pool({connectionString:'postgres://postgres:'+password+'@127.0.0.1:55439/lae_restore',max:2});let ready=false;for(let n=0;n<30;n++){try{await local.query('SELECT 1');ready=true;break;}catch{await new Promise(r=>setTimeout(r,1000));}}if(!ready)throw Error('Restore database unavailable');
    stage='restore-dump';await command(['exec','-i',name,'pg_restore','--username=postgres','--dbname=lae_restore','--no-owner','--no-acl','--clean','--if-exists','--exit-on-error','--single-transaction'],{input:dump});
    stage='compare-restored-records';if(JSON.stringify(await fingerprint(local))!==JSON.stringify(original))throw Error('Restored records differ from backup');
    const versions=(await local.query('SELECT version FROM platform_migrations ORDER BY version')).rows.map(x=>x.version),policies=(await local.query('SELECT revision FROM partner_policy_revisions ORDER BY revision')).rows.map(x=>x.revision);
    stage='rehearse-migration';report.migrations=await require('../lib/migrations').migrate(local);
    if(JSON.stringify(await fingerprint(local,original.columns,versions,policies))!==JSON.stringify(original))throw Error('Migration changed existing financial or account records');
    if((await require('../lib/migrations').migrate(local)).length)throw Error('Migration replay changed state');
    report.backup_verified=true;report.restore_verified=true;report.historical_records_unchanged=true;report.original_tables=original.data.length;report.original_rows=original.data.reduce((n,x)=>n+x.rows,0);
    stage='rehearse-prospective-policy';await require('../lib/affiliate-upgrade').savePolicy(local,{type:'admin',id:'isolated-release-rehearsal'},{enabled:true,terms_reviewed:true,reason:'Isolated restoration rehearsal of owner-approved prospective policy; no production writes.'},'rehearsal_'+process.env.GITHUB_RUN_ID);report.policy_activation_rehearsed=true;
   }finally{await local?.end();if(created)await command(['rm','-f',name]);}
  }else{
   if(process.env.GITHUB_REF!=='refs/heads/main'||live?.status!=='live'||live.commit?.id!==process.env.GITHUB_SHA)throw Error('Expected production merge is not live');
   const backupRun=process.env.LAE_CREDIT_BACKUP_RUN;if(!/^\d{6,20}$/.test(backupRun||''))throw Error('Verified backup run required');
   const r=await fetch('https://api.github.com/repos/'+REPO+'/actions/runs/'+backupRun,{headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'}});if(!r.ok)throw Error('Backup evidence unavailable');const run=await r.json();if(run.conclusion!=='success'||run.event!=='workflow_dispatch'||run.path!=='.github/workflows/prepaid-inspection.yml')throw Error('Backup evidence not verified');
   const git=require('node:child_process').execFileSync;const tree=sha=>git('git',['rev-parse',sha+'^{tree}'],{encoding:'utf8'}).trim();if(tree(run.head_sha)!==tree(process.env.GITHUB_SHA))throw Error('Production payload differs from the backed-up migration candidate');
   const baseline=JSON.parse(fs.readFileSync('artifacts/backup-evidence/release-summary.json','utf8'));
   if(baseline.operation!=='backup'||baseline.run!==backupRun||baseline.source!==run.head_sha||!baseline.backup_verified||!baseline.restore_verified||!baseline.historical_records_unchanged||baseline.service!==SERVICE)throw Error('Backup report mismatch');
   if(baseline.environment_sha256!==environmentDigest)throw Error('Production environment changed during release');
   report.environment_unchanged=true;report.backup_run=backupRun;
   if(mode==='activate'){
    await require('../lib/affiliate-upgrade').savePolicy(pool,{type:'admin',id:'owner-approved-dashboard-release-'+process.env.GITHUB_RUN_ID},{enabled:true,terms_reviewed:true,reason:'Owner approved production dashboard release and prospective first/repeat affiliate policy; existing lifetime guarantees preserved. Special Ambassador counting and payout rules remain pending owner review.'},'ambassador_release_'+process.env.GITHUB_RUN_ID);
   }
   const regular=await require('../lib/affiliate-upgrade').policy(pool),ambassador=await require('../lib/founding-ambassadors').settings(pool);
   if(ambassador.enabled||ambassador.payout_rules_reviewed)throw Error('Special reward activation requires separate reviewed management rules');
   report.regular_policy_enabled=regular.enabled;report.ambassador_accrual_enabled=ambassador.enabled;report.ambassador_payout_rules_reviewed=ambassador.payout_rules_reviewed;
   report.fingerprint=await fingerprint(pool);
   report.migrations=(await pool.query('SELECT version FROM platform_migrations ORDER BY version')).rows.map(r=>r.version);
   report.environment_checks={monnify:require('../lib/payments/monnify-runtime').adapter(env).configured,music:!!env.MUSICAPI_API_KEY,lyrics:!!env.OPENAI_API_KEY,storage:!!(env.R2_BUCKET&&env.R2_ACCESS_KEY_ID&&env.R2_SECRET_ACCESS_KEY),inspection:false};
  }
  saveEncrypted('report',Buffer.from(JSON.stringify(report)));const {fingerprint:privateFingerprint,...summary}=report;fs.writeFileSync('artifacts/production-credit-release/release-summary.json',JSON.stringify({...summary,completed:true},null,2));console.log(JSON.stringify({...summary,completed:true}));
 }finally{await pool.end();}
}
main().catch(error=>{console.error(JSON.stringify({stage,sqlstate:/^[0-9A-Z]{5}$/.test(error.code||'')?error.code:null,reason:/^(Live baseline|Unsupported backup|Invalid|Unexpected recovery|Recovery dataset|Recovery row|Private database|Restored records|Migration changed|Migration replay|Authorized release|Production identity|Production environment|Existing service|Live disbursements|Restore database)/.test(error.message)?error.message:'Private diagnostic omitted'}));console.error('Production credit release operation failed. Private credentials and records omitted. Inspect the failed stage before continuing.');process.exitCode=1;});
