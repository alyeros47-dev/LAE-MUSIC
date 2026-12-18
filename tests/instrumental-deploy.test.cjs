'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),D=require('../scripts/deploy-instrumental-inspection.cjs');
const commit='a'.repeat(40),env={GITHUB_REPOSITORY:'alyeros47-dev/LAE-MUSIC',GITHUB_REF:'refs/heads/'+D.BRANCH,GITHUB_SHA:commit,RENDER_API_KEY:'fixture-only'};
const service={id:D.TARGET,ownerId:D.OWNER,name:'lae-music-dashboard-inspection',repo:'https://github.com/alyeros47-dev/LAE-MUSIC',type:'web_service',autoDeploy:'no',serviceDetails:{plan:'free',env:'docker',url:D.ORIGIN,envSpecificDetails:{dockerfilePath:'./deploy/creator-inspection.Dockerfile'}}};
test('inspection deploy refuses production, paid plans and incorrect source/runtime',()=>{
 D.validate(service);for(const extra of [{id:D.LIVE},{ownerId:'another-owner'},{autoDeploy:'yes'},{serviceDetails:{...service.serviceDetails,plan:'starter'}},{repo:'https://github.com/other/repository'}])assert.throws(()=>D.validate({...service,...extra}),/mismatch/);
});
test('deployment writes only the existing inspection deploy endpoint and verifies isolation',async()=>{
 const calls=[];let updated=false;
 const r=await D.deploy({env,log:()=>{},wait:async()=>{},fetchImpl:async(url,o={})=>{
  calls.push({url,method:o.method||'GET',body:o.body});let data;
  if(url===D.ORIGIN+'/health')data={source_commit:commit,inspection_only:true,paid_calls_possible:false,database_connected:false};
  else if(url.endsWith('/services/'+D.TARGET))data=service;
  else if(url.includes('/env-vars'))data=[];
  else if(url.includes(D.LIVE))data=[{deploy:{id:'unchanged-production',commit:{id:'b'.repeat(40)}}}];
  else if(o.method==='POST'){assert.deepEqual(JSON.parse(o.body),{commitId:commit,clearCache:'do_not_clear'});updated=true;data={id:'preview'};}
  else data=[{deploy:{id:'preview',commit:{id:updated?commit:'c'.repeat(40)},status:'live'}}];
  return {ok:true,json:async()=>data};
 }});
 assert.equal(r.production_writes,0);assert.equal(r.paid_provider_calls,0);assert.equal(calls.filter(c=>c.method==='POST').length,1);assert.equal(calls.find(c=>c.method==='POST').url,'https://api.render.com/v1/services/'+D.TARGET+'/deploys');
});
test('unapproved branch fails before any network access',async()=>{
 await assert.rejects(D.deploy({env:{...env,GITHUB_REF:'refs/heads/main'},fetchImpl:()=>{throw Error('Must not access network');}}),/authorized instrumental inspection branch/);
});
