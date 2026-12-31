'use strict';
const {fail}=require('./transactions');
const KIND='recording_month';
function quote(plan){
  if(plan!=='professional')throw fail(400,'Choose Professional Studio.');
  return {kind:KIND,plan,currency:'USD',amount_minor:200,royalty_percent:50,direct_referral_percent:0};
}
async function access(db,id){
  if(!db||!id)return null;
  const q=await db.query(`SELECT NULL::timestamptz AS expires_at, TRUE AS complimentary
    FROM recording_complimentary_access g JOIN creators c ON c.id=g.artist_id
    WHERE g.artist_id=$1 AND g.revoked_at IS NULL AND g.granted_at<=now() AND c.deleted_at IS NULL
      AND g.email_fingerprint=sha256(convert_to(lower(btrim(c.email)),'UTF8'))
    UNION ALL
    SELECT m.expires_at, FALSE AS complimentary FROM recording_months m
    JOIN commerce_orders o ON o.id=m.order_id
    JOIN payment_presentments p ON p.order_id=o.id
    WHERE m.artist_id=$1 AND o.kind='recording_month' AND o.status='paid'
      AND p.provider='monnify' AND p.mode='live' AND m.starts_at<=now() AND m.expires_at>now()
      AND NOT EXISTS(SELECT 1 FROM payment_product_reversals r WHERE r.order_id=o.id)
      AND NOT EXISTS(SELECT 1 FROM payment_refund_cases c WHERE c.order_id=o.id AND (c.benefit_hold OR c.status='refunded'))
      ORDER BY complimentary DESC, expires_at DESC LIMIT 1`,[id]);
  return q.rows[0]||null;
}
// Caller holds the Creator row lock. Resume the same order across tabs.
async function pending(db,id){
  if(await access(db,id))throw fail(409,'Your Professional Studio is already active. Open the Studio to continue.');
  return (await db.query(`SELECT * FROM commerce_orders WHERE artist_id=$1 AND kind='recording_month'
    AND status='pending' AND expires_at>now() ORDER BY created_at DESC LIMIT 1`,[id])).rows[0];
}
async function fulfill(db,order,evidence){
  if(evidence.provider!=='monnify'||evidence.mode!=='live'||Number(order.amount_minor)!==200||order.currency!=='USD')
    throw fail(409,'Recording access requires verified payment.');
  // Preserve the paid month even if a delayed confirmation arrives after another payment.
  await db.query(`INSERT INTO recording_months(order_id,artist_id,starts_at,expires_at)
    SELECT $1,$2,base,((base AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC'
    FROM (SELECT greatest(now(),max(m.expires_at)) AS base FROM recording_months m
      WHERE m.artist_id=$2 AND NOT EXISTS(SELECT 1 FROM payment_product_reversals r WHERE r.order_id=m.order_id)) s`,
      [order.id,order.artist_id]);
}
module.exports={KIND,quote,pending,access,fulfill};
