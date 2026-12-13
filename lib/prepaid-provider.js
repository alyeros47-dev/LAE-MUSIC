'use strict';
const {fail}=require('./transactions');
// The provider's existing read-only endpoint reports API units, not customer generation credits.
async function balance({env=process.env,fetchImpl=fetch}={}){if(!env.MUSICAPI_API_KEY)throw fail(503,'MusicAPI balance access is not configured.');let r,j;try{r=await fetchImpl('https://api.musicapi.ai/api/v1/get-credits',{method:'GET',headers:{Authorization:'Bearer '+env.MUSICAPI_API_KEY},redirect:'error',signal:AbortSignal.timeout(10000)});j=await r.json();}catch{throw fail(503,'Provider balance could not be verified. No provider purchase or upgrade was requested.');}const d=j.data||j;if(!r.ok||!Number.isFinite(d.credits)||d.credits<0||!Number.isFinite(d.extra_credits??0)||(d.extra_credits??0)<0)throw fail(503,'Provider returned an unverifiable balance.');return {subscription_units:d.credits,extra_units:d.extra_credits||0,total_api_units:d.credits+(d.extra_credits||0),unit:'MusicAPI.ai API credits',customer_credit_conversion:'Administrator verification required for the current standard generation model.'};}
async function monitor(pool,options={}){const C=require('./prepaid-credits');if(!(await C.settings(pool)).enabled)return null;
 const policy=require('../config/music-provider-capacity.json');
 return require('./transactions').transaction(pool,async db=>{
  await db.query("SELECT pg_advisory_xact_lock(hashtext('prepaid-provider-capacity'))");
  const recent=(await db.query("SELECT * FROM prepaid_provider_observations WHERE observed_at>NOW()-INTERVAL '15 minutes' ORDER BY id DESC LIMIT 1")).rows[0];
  const capacity=(await db.query('SELECT * FROM prepaid_capacity ORDER BY id DESC LIMIT 1')).rows[0];
  if(recent&&capacity&&new Date(capacity.valid_until)>new Date()&&!options.force)return recent;
  const b=await balance(options);
  // Accepted-but-unsettled calls may not yet appear in the remote balance.
  // Keep them and recent attempts conservatively reserved across snapshots.
  const inFlight=Number((await db.query("SELECT COUNT(*)::int AS n FROM prepaid_capacity_usage WHERE state='reserved' OR created_at>NOW()-INTERVAL '5 minutes'")).rows[0].n);
  const remaining=Math.max(0,Math.floor(b.total_api_units/policy.api_units_per_request)-inFlight);
  await db.query('INSERT INTO prepaid_provider_observations(subscription_units,extra_units) VALUES($1,$2)',[b.subscription_units,b.extra_units]);
  const evidence=JSON.stringify({model:policy.model,api_units_per_request:policy.api_units_per_request,balance:b.total_api_units,in_flight_reserved:inFlight,source:policy.documentation,verified_on:policy.verified_on});
  const row=(await db.query('INSERT INTO prepaid_capacity(remaining_requests,safety_requests,valid_until,evidence,actor) VALUES($1,$2,NOW()+make_interval(mins=>$3),$4,$5) RETURNING id',[remaining,policy.safety_requests,policy.verification_minutes,evidence,'musicapi-balance'])).rows[0];
  await require('./transactions').audit(db,{type:'provider',id:'musicapi-balance'},'prepaid.capacity',row.id,{remaining_requests:remaining,safety_requests:policy.safety_requests});return b;
 });
}
module.exports={balance,monitor};
