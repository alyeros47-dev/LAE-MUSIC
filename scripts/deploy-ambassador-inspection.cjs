'use strict';
// Exact-commit update of the EXISTING keyless free preview only. No creation,
// configuration changes, production deployment or database access is supported.
const TARGET='srv-dceinh2fngtc73d80oa0',LIVE='srv-db84s7m89jmc73c7l9rg',OWNER='tea-das55rjbc2fs739ccegg';
const REPO='alyeros47-dev/LAE-MUSIC',BRANCH='inspection/affiliate-ambassadors-review',ORIGIN='https://lae-music-dashboard-inspection.onrender.com';
function validate(service){
 if(service.id!==TARGET||service.ownerId!==OWNER||service.name!=='lae-music-dashboard-inspection'||service.repo?.replace(/\.git$/,'')!=='https://github.com/'+REPO||service.type!=='web_service'||service.serviceDetails?.plan!=='free'||service.serviceDetails?.env!=='docker'||service.serviceDetails?.envSpecificDetails?.dockerfilePath!=='./deploy/creator-inspection.Dockerfile'||service.serviceDetails?.url!==ORIGIN||service.autoDeploy!=='no')throw Error('Existing free inspection service identity/configuration mismatch.');
}
async function deploy({env=process.env,fetchImpl=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms)),attempts=60,log=console.log}={}){
 const commit=env.GITHUB_SHA,key=env.RENDER_API_KEY;
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/'+BRANCH||!/^([a-f0-9]{40})$/.test(commit||'')||!key)throw Error('Only the authorized Ambassador inspection branch and existing deployment credentials are accepted.');
 async function api(path,method='GET',body){
  const reads=['/services/'+TARGET,'/services/'+TARGET+'/env-vars?limit=100','/services/'+TARGET+'/deploys?limit=1','/services/'+LIVE+'/deploys?limit=1'];
  if(!(method==='GET'&&reads.includes(path))&&!(method==='POST'&&path==='/services/'+TARGET+'/deploys'))throw Error('Deployment operation refused.');
  const r=await fetchImpl('https://api.render.com/v1'+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+key,Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error('Inspection deploy API returned HTTP '+r.status);return r.json();
 }
 const latest=rows=>rows[0]?.deploy||rows[0];
 validate(await api('/services/'+TARGET));
 const variables=await api('/services/'+TARGET+'/env-vars?limit=100');if(!Array.isArray(variables)||variables.length)throw Error('Preview must remain keyless with no configured environment variables.');
 const production=latest(await api('/services/'+LIVE+'/deploys?limit=1'));
 let current=latest(await api('/services/'+TARGET+'/deploys?limit=1'));
 if(current?.commit?.id!==commit)await api('/services/'+TARGET+'/deploys','POST',{commitId:commit,clearCache:'do_not_clear'});
 for(let n=0;n<attempts;n++){
  current=latest(await api('/services/'+TARGET+'/deploys?limit=1'));
  if(current?.commit?.id!==commit){if(n<3){await wait(10000);continue;}throw Error('Inspection deploy points to an unexpected commit.');}
  if(['build_failed','update_failed','pre_deploy_failed','canceled','deactivated'].includes(current.status))throw Error('Inspection deployment stopped: '+current.status);
  if(current.status==='live'){
   const response=await fetchImpl(ORIGIN+'/health',{redirect:'error',signal:AbortSignal.timeout(30000)}),h=await response.json();
   if(!response.ok||h.source_commit!==commit||h.inspection_only!==true||h.paid_calls_possible!==false||h.database_connected!==false)throw Error('Inspection health verification failed.');
   const after=latest(await api('/services/'+LIVE+'/deploys?limit=1'));
   if(after?.id!==production?.id||after?.commit?.id!==production?.commit?.id)throw Error('Production changed independently during this preview deployment; this job made no production writes.');
   const receipt={url:ORIGIN+'/inspection?role=ambassador&next=ambassador',commit,deploy_id:current.id,production_deploy_unchanged:true,production_writes:0,database_connections:0,paid_provider_calls:0,new_services:0,monthly_service_charge:0};
   log(JSON.stringify(receipt,null,2));return receipt;
  }
  if(n%6===0)log('Waiting for the existing free inspection service.');await wait(10000);
 }
 throw Error('Preview deployment is still pending; inspect the existing deployment before retrying.');
}
module.exports={validate,deploy,TARGET,LIVE,OWNER,ORIGIN,BRANCH};
if(require.main===module)deploy().catch(e=>{console.error(e.message);process.exitCode=1;});
