'use strict';
const crypto=require('node:crypto');
const {transaction,audit,fail,requestKey}=require('./transactions');
const CAMPAIGN='android_closed_testing_2026_12',DAYS=14;
function principal(actor){if(!actor||!['admin','owner_operator'].includes(actor.type)||typeof actor.id!=='string'||!actor.id.trim()||actor.id.length>160)throw fail(403,'An authorized operator is required.');return actor;}
function publicTerm(row){return row?{id:'test:'+row.id,test_access_id:row.id,starts_at:row.starts_at,expires_at:row.expires_at,plan:'temporary_test',mode:'test',source:'closed_testing',testing:true,paid:false,automatic_renewal:false}:null;}
async function active(db,listenerId,at=Date.now()){
 const r=await db.query('SELECT a.* FROM premium_test_access a WHERE a.listener_id=$1 AND a.starts_at<=$2 AND a.expires_at>$2 AND NOT EXISTS(SELECT 1 FROM premium_test_access_revocations v WHERE v.access_id=a.id) ORDER BY a.expires_at DESC LIMIT 1',[listenerId,new Date(at)]);
 return publicTerm(r.rows[0]);
}
async function grant(pool,{listenerId,key,actor}){
 principal(actor);requestKey(key);if(!/^[1-9][0-9]{0,15}$/.test(String(listenerId)))throw fail(400,'Choose the authorized listener account.');
 return transaction(pool,async db=>{
  const listener=await db.query('SELECT id FROM listeners WHERE id=$1 FOR UPDATE',[listenerId]);if(listener.rowCount!==1)throw fail(404,'Listener account not found.');
  const old=await db.query('SELECT * FROM premium_test_access WHERE listener_id=$1 AND campaign=$2',[listenerId,CAMPAIGN]);
  // Retries never extend the test period or manufacture another grant.
  if(old.rowCount)return publicTerm(old.rows[0]);
  const row=(await db.query("INSERT INTO premium_test_access(id,listener_id,campaign,request_key,starts_at,expires_at,actor_id) VALUES($1,$2,$3,$4,statement_timestamp(),statement_timestamp()+INTERVAL '14 days',$5) RETURNING *",[crypto.randomUUID(),listenerId,CAMPAIGN,key,actor.id])).rows[0];
  await audit(db,actor,'premium.test_access.granted',row.id,{campaign:CAMPAIGN,expires_at:row.expires_at,days:DAYS,paid:false,automatic_renewal:false});
  return publicTerm(row);
 });
}
async function revoke(pool,{listenerId,actor}){
 principal(actor);return transaction(pool,async db=>{
  const r=await db.query('SELECT a.id FROM premium_test_access a WHERE a.listener_id=$1 AND a.campaign=$2 FOR SHARE',[listenerId,CAMPAIGN]);if(!r.rowCount)return {revoked:false};
  const id=r.rows[0].id,done=await db.query('INSERT INTO premium_test_access_revocations(access_id,actor_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING access_id',[id,actor.id]);
  if(done.rowCount)await audit(db,actor,'premium.test_access.revoked',id,{paid:false});return {revoked:true};
 });
}
module.exports={active,grant,revoke,CAMPAIGN,DAYS};
