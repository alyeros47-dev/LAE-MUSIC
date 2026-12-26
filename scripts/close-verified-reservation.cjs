'use strict';
const credits=require('../lib/prepaid-credits');
const {createHash}=require('node:crypto');
module.exports=async function close(db,owner,task,result){
 if(result?.type!=='api_error'||result.reason_code!=='upstream_busy'||result.already_refunded!==true||
    Object.keys(result).some(k=>!['type','reason_code','message','already_refunded','retriable'].includes(k)))throw Error('Unconfirmed failure');
 await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
 try{
  await db.query("SET LOCAL lock_timeout='3s'");
  await db.query("SET LOCAL statement_timeout='8s'");
  const keys=[owner,task];
  await db.query('SELECT id FROM creators WHERE id=$1 FOR UPDATE',[owner]);
  const q=await db.query(`SELECT u.reference FROM sonic_test_tasks t
   JOIN prepaid_usage u ON u.artist_id=t.creator_id AND u.task_reference=t.task_id
   JOIN prepaid_lots l ON l.artist_id=t.creator_id AND l.order_id=u.order_id
   WHERE t.creator_id=$1 AND t.task_id=$2 AND t.status='pending' AND NOT t.usable_output_seen
   AND t.created_at<now()-interval '24 hours' AND u.state='reserved' AND l.expires_at>now()
   AND NOT EXISTS(SELECT 1 FROM studio_failure_decisions WHERE task_reference=$2)
   FOR UPDATE OF t,u`,keys);
  if(q.rowCount!==1)throw Error('Reservation changed');
  const before=(await credits.wallet(db,owner)).available;
  await db.query("UPDATE sonic_test_tasks SET status='failed' WHERE creator_id=$1 AND task_id=$2",keys);
  await db.query(`INSERT INTO studio_failure_decisions(artist_id,task_reference,decision,provider_state,response_hash,had_usable_output)
   VALUES($1,$2,'credit_restored','api_error:upstream_busy',$3,false)`,[...keys,createHash('sha256').update(JSON.stringify(result)).digest('hex')]);
  await credits.settle(db,owner,task,'restored');
  const after=(await credits.wallet(db,owner)).available;
  const verify=await db.query(`SELECT t.status,u.state FROM sonic_test_tasks t JOIN prepaid_usage u
    ON u.task_reference=t.task_id AND u.artist_id=t.creator_id WHERE t.creator_id=$1 AND t.task_id=$2`,keys);
  if(after-before!==25||verify.rows[0]?.status!=='failed'||verify.rows[0].state!=='restored')throw Error('Unexpected wallet difference');
  await db.query('COMMIT');
  return {before,after,...verify.rows[0]};
 }catch(e){await db.query('ROLLBACK');throw e;}
};
