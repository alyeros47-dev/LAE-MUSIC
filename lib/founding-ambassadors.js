'use strict';
const crypto=require('node:crypto');
const {fail,transaction,idempotent,audit}=require('./transactions');
const TERMS='founding-ambassador-first-repeat-v2';
const STAGES=Object.freeze([1000,10000,100000].map((target,i)=>({stage:i+1,target})));
const stages=s=>s.milestone_targets.map((target,i)=>({stage:i+1,target}));
const hash=value=>crypto.createHash('sha256').update(String(value)).digest('hex');
const int=value=>{const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw fail(400,'Use a valid whole amount.');return n;};
async function settings(db){return (await db.query('SELECT * FROM ambassador_program_settings ORDER BY id DESC LIMIT 1')).rows[0];}
async function hasRiskHold(db,id){return ['hold','exclude'].includes((await db.query('SELECT decision FROM ambassador_risk_reviews WHERE artist_id=$1 ORDER BY id DESC LIMIT 1',[id])).rows[0]?.decision);}
async function member(db,id){return (await db.query('SELECT * FROM ambassador_members WHERE artist_id=$1',[id])).rows[0]||null;}
// An invitation is a separate free authorization. Ordinary affiliate activation is unchanged.
async function referralActive(db,id){return !!await member(db,id)&&!((await db.query("SELECT decision FROM ambassador_risk_reviews WHERE artist_id=$1 ORDER BY id DESC LIMIT 1",[id])).rows[0]?.decision||'clear').match(/^(hold|exclude)$/);}
function progress(count,milestones=[],targets=STAGES){const next=targets.find(s=>!milestones.some(m=>Number(m.stage)===s.stage));return next?{...next,count:Math.min(count,next.target),remaining:Math.max(0,next.target-count),percent:Math.min(100,100*count/next.target),complete:false}:{...targets[2],count,remaining:0,percent:100,complete:true};}
async function saveSettings(pool,actor,input,key){
 const starts=new Date(input.starts_at),ends=new Date(input.ends_at);
 if(!Number.isFinite(+starts)||!Number.isFinite(+ends)||starts>=ends||typeof input.enabled!=='boolean'||typeof input.terms_reviewed!=='boolean'||String(input.reason||'').trim().length<10)throw fail(400,'Provide programme dates, explicit approval switches and an audit reason.');
 if(input.enabled&&(!input.terms_reviewed||input.counting_rules_reviewed!==true))throw fail(409,'Programme terms and counting rules require approval before activation.');
 return transaction(pool,db=>idempotent(db,'ambassador-settings',key,input,async()=>{
  await db.query("SELECT pg_advisory_xact_lock(hashtext('founding-100-members'))");
  const mode=input.counting_mode||'purchases',targets=input.milestone_targets||STAGES.map(x=>x.target);if(!['purchases','unique_customers'].includes(mode)||!Array.isArray(targets)||targets.length!==3||targets.some((n,i)=>!Number.isSafeInteger(n)||n<1||n>10000000||(i&&n<=targets[i-1])))throw fail(400,'Choose a counting rule and three increasing milestone targets.');
  const s=(await db.query('INSERT INTO ambassador_program_settings(enabled,starts_at,ends_at,terms_reviewed,terms_version,actor,reason,counting_mode,milestone_targets,counting_rules_reviewed,payout_rules_reviewed) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',[input.enabled,starts,ends,input.terms_reviewed,TERMS,actor.id,input.reason,mode,targets,input.counting_rules_reviewed===true,input.payout_rules_reviewed===true])).rows[0];
  await audit(db,actor,'ambassador.settings',String(s.id),{enabled:s.enabled,starts_at:s.starts_at,ends_at:s.ends_at,terms_reviewed:s.terms_reviewed,prospective:true});return s;
 }));
}
async function invite(pool,actor,input,key){
 const email=String(input.email||'').trim().toLowerCase(),expires=new Date(input.expires_at);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!Number.isFinite(+expires)||+expires<=Date.now())throw fail(400,'Enter the invited account email and a future invitation expiry.');
 const raw='LAE27-'+crypto.randomBytes(24).toString('hex');let created=false;
 const result=await transaction(pool,db=>idempotent(db,'ambassador-invite',key,{email_hash:hash(email),expires_at:expires.toISOString()},async()=>{
  await db.query("SELECT pg_advisory_xact_lock(hashtext('founding-100-members'))");
  if(Number((await db.query('SELECT COUNT(*) AS n FROM ambassador_members')).rows[0].n)>=100)throw fail(409,'All 100 Founding Ambassador positions are occupied.');
  const id=crypto.randomUUID();await db.query('INSERT INTO ambassador_invitations(id,code_hash,email_hash,expires_at,created_by) VALUES($1,$2,$3,$4,$5)',[id,hash(raw),hash(email),expires,actor.id]);
  await audit(db,actor,'ambassador.invitation.create',id,{email_hash:hash(email),expires_at:expires.toISOString()});created=true;return {id,expires_at:expires.toISOString()};
 }));return {...result,code:created?raw:null,shown_once:true};
}
async function revoke(pool,actor,input,key){return transaction(pool,db=>idempotent(db,'ambassador-revoke',key,input,async()=>{
 if(String(input.reason||'').trim().length<10)throw fail(400,'Provide the revocation reason.');
 await db.query("SELECT pg_advisory_xact_lock(hashtext('founding-100-members'))");
 await db.query('SELECT id FROM ambassador_invitations WHERE id=$1 FOR UPDATE',[input.id]);
 if((await db.query('SELECT 1 FROM ambassador_members WHERE invitation_id=$1',[input.id])).rowCount)throw fail(409,'This invitation has already been redeemed.');
 await db.query('INSERT INTO ambassador_invitation_revocations(invitation_id,actor,reason) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[input.id,actor.id,input.reason]);await audit(db,actor,'ambassador.invitation.revoke',input.id,{reason:input.reason});return {revoked:true};
}));}
async function activate(pool,id,input,key){return transaction(pool,db=>idempotent(db,'ambassador-activate:'+id,key,input,async()=>{
 await db.query("SELECT pg_advisory_xact_lock(hashtext('founding-100-members'))");
 const old=await member(db,id);if(old)return {member:old,already_active:true};
 const s=await settings(db);if(!s.enabled||!s.terms_reviewed||new Date(s.ends_at)<=new Date())throw fail(409,'Ambassador enrolment is not open.');
 if(input.accepted!==true||input.terms_version!==s.terms_version)throw fail(400,'Accept the current Founding Ambassador programme terms.');
 const invitation=(await db.query('SELECT * FROM ambassador_invitations WHERE code_hash=$1 FOR UPDATE',[hash(String(input.code||'').trim())])).rows[0];
 if(!invitation||new Date(invitation.expires_at)<=new Date()||(await db.query('SELECT 1 FROM ambassador_invitation_revocations WHERE invitation_id=$1',[invitation.id])).rowCount||(await db.query('SELECT 1 FROM ambassador_members WHERE invitation_id=$1',[invitation.id])).rowCount)throw fail(400,'This invitation is invalid, expired or already used.');
 const person=(await db.query('SELECT email,email_verified_at FROM creators WHERE id=$1',[id])).rows[0];
 if(!person||hash(person.email.trim().toLowerCase())!==invitation.email_hash)throw fail(403,'Use the account invited by LAE-MUSIC.');
 const slot=(await db.query('SELECT number FROM ambassador_slots WHERE NOT EXISTS(SELECT 1 FROM ambassador_members m WHERE m.number=ambassador_slots.number) ORDER BY number LIMIT 1')).rows[0];if(!slot)throw fail(409,'All 100 Founding Ambassador positions are occupied.');
 const m=(await db.query('INSERT INTO ambassador_members(number,artist_id,invitation_id,settings_id,terms_version) VALUES($1,$2,$3,$4,$5) RETURNING *',[slot.number,id,invitation.id,s.id,s.terms_version])).rows[0];
 await audit(db,{type:'artist',id},'ambassador.activate',String(m.number),{invitation_id:invitation.id,terms_version:s.terms_version,fee_minor:0});return {member:m};
}));}
async function reconcileOrder(db,orderId,eventKey){
 const a=(await db.query('SELECT * FROM ambassador_allocations WHERE order_id=$1',[orderId])).rows[0];if(!a)return {recorded:false};
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['ambassador-rewards:'+a.ambassador_id+':'+a.mode]);
 if((await db.query('SELECT 1 FROM ambassador_reward_entries WHERE order_id=$1 AND event_key=$2',[orderId,eventKey])).rowCount)return {recorded:false};
 const valid=(await db.query('SELECT 1 FROM lae_ambassador_purchase($1)',[orderId])).rowCount>0;
 const current=Number((await db.query('SELECT COALESCE(SUM(amount_usd_minor),0) AS n FROM ambassador_reward_entries WHERE order_id=$1',[orderId])).rows[0].n),target=valid?Number(a.reward_usd_minor):0;
 if(current!==target)await db.query('INSERT INTO ambassador_reward_entries(order_id,event_key,amount_usd_minor,reason) VALUES($1,$2,$3,$4)',[orderId,eventKey,target-current,eventKey==='purchase'?'purchase':'adjustment']);
 return {recorded:current!==target};
}
async function recordPurchase(db,orderId){
 const s=await settings(db);if(!s.enabled||!s.terms_reviewed||!s.counting_rules_reviewed)return {recorded:false};
 const e=(await db.query('SELECT * FROM lae_ambassador_purchase($1)',[orderId])).rows[0];if(!e||new Date(e.verified_at)<new Date(s.starts_at)||new Date(e.verified_at)>=new Date(s.ends_at))return {recorded:false};
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['ambassador-rewards:'+e.ambassador_id+':'+e.mode]);
 if((await db.query('SELECT 1 FROM ambassador_milestones WHERE ambassador_id=$1 AND mode=$2 AND stage=3',[e.ambassador_id,e.mode])).rowCount)return {recorded:false,graduated:true};
 const amount=Number((BigInt(e.purchase_usd_minor)*10n+50n)/100n);
 // Preserve the database receipt timestamp, including sub-millisecond precision.
 await db.query('INSERT INTO ambassador_allocations(order_id,ambassador_id,direct_id,creator_id,settings_id,mode,purchase_usd_minor,reward_usd_minor,verified_at) SELECT $1,e.ambassador_id,e.direct_id,e.creator_id,$2,e.mode,e.purchase_usd_minor,$3,e.verified_at FROM lae_ambassador_purchase($1) e ON CONFLICT DO NOTHING',[orderId,s.id,amount]);
 await reconcileOrder(db,orderId,'purchase');await achieve(db,e.ambassador_id,e.mode);return {recorded:true};
}
async function achieve(db,id,mode){
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['ambassador-rewards:'+id+':'+mode]);
 const t=(await db.query('SELECT * FROM lae_ambassador_totals($1,$2)',[id,mode])).rows[0];
 const policy=await settings(db);for(const stage of stages(policy))if(Number(t.qualifying)>=stage.target){await db.query('INSERT INTO ambassador_milestones(ambassador_id,mode,stage,qualifying_creators,cumulative_reward_usd_minor,settings_id,target_count) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',[id,mode,stage.stage,t.qualifying,t.reward,policy.id,stage.target]);}
}
async function riskReview(pool,actor,input,key){
 if(!['hold','exclude','clear'].includes(input.decision)||String(input.evidence||'').trim().length<10)throw fail(400,'Provide a fraud-review decision and supporting evidence.');
 return transaction(pool,db=>idempotent(db,'ambassador-risk',key,input,async()=>{
  const r=(await db.query('INSERT INTO ambassador_risk_reviews(artist_id,decision,evidence_hash,actor) VALUES($1,$2,$3,$4) RETURNING id',[input.artist_id,input.decision,hash(input.evidence),actor.id])).rows[0];
  const orders=(await db.query('SELECT order_id,creator_id FROM ambassador_allocations WHERE creator_id=$1 OR direct_id=$1 OR ambassador_id=$1 ORDER BY ambassador_id,mode,order_id',[input.artist_id])).rows;
  for(const o of orders){if(String(o.creator_id)===String(input.artist_id))await require('./prepaid-credits').risk(db,o.order_id,'ambassador-risk:'+r.id,input.decision==='exclude'?'fraud':input.decision==='hold'?'hold':'cleared',input.evidence);await reconcileOrder(db,o.order_id,'risk-review:'+r.id);const n=(await db.query("SELECT n.* FROM ambassador_native_rewards a JOIN affiliate_native_earnings n ON n.id=a.earning_id WHERE a.order_id=$1 AND n.status<>'reversed'",[o.order_id])).rows[0];if(input.decision==='exclude'&&n&&!(await db.query('SELECT 1 FROM lae_ambassador_purchase($1)',[o.order_id])).rowCount)await require('./affiliate-native').reverseEarning(db,n);}
  await audit(db,actor,'ambassador.risk.review',String(input.artist_id),{decision:input.decision,evidence_hash:hash(input.evidence)});return {reviewed:true,affected:orders.length};
 }));
}
async function recordNative(db,orderId){
 const x=(await db.query(`SELECT a.*,p.charge_currency,p.charge_minor,p.quote_id,p.payment_id,p.provider,p.merchant_id,COALESCE(c.purchase_minor,p.charge_minor) AS credit_value FROM ambassador_allocations a JOIN payment_presentments p ON p.order_id=a.order_id LEFT JOIN credit_checkout_charges c ON c.quote_id=p.quote_id WHERE a.order_id=$1 AND EXISTS(SELECT 1 FROM lae_ambassador_purchase(a.order_id))`,[orderId])).rows[0];if(!x)return;
 const amount=require('./affiliate-upgrade').commission(Number(x.credit_value),10),id=crypto.randomUUID();if(!amount)return;
 const n=(await db.query(`INSERT INTO affiliate_native_earnings(id,artist_id,order_id,source_kind,source_id,mode,currency,gross_minor,amount_minor,usd_reference_minor,exchange_rate,quote_id,payment_id,provider,merchant_id,policy_revision,payable_minor) VALUES($1,$2,$3,'ambassador_indirect',$3::uuid::text,$4,$5,$6,$7,$8,'receipt',$9,$10,$11,$12,$13,$7) ON CONFLICT(source_kind,source_id,mode) DO NOTHING RETURNING id`,[id,x.ambassador_id,orderId,x.mode,x.charge_currency,x.charge_minor,amount,x.reward_usd_minor,x.quote_id,x.payment_id,x.provider,x.merchant_id,TERMS])).rows[0];if(!n)return;
 await db.query('INSERT INTO ambassador_native_rewards(order_id,earning_id,currency,credit_value_minor,reward_minor) VALUES($1,$2,$3,$4,$5)',[orderId,id,x.charge_currency,x.credit_value,amount]);
 await require('./finance').transfer(db,'native-commission:'+id,'ambassador_indirect_reward',x.charge_currency,amount,'platform:affiliate_native_expense:'+x.mode+':'+x.charge_currency,require('./affiliate-native').account(x.ambassador_id,'pending',x.mode,x.charge_currency),x.ambassador_id);
}
async function nativeEligible(db,n){return !!(await db.query(`SELECT 1 FROM ambassador_native_rewards r JOIN ambassador_release_earnings e ON e.earning_id=r.earning_id JOIN prepaid_payment_reviews v ON v.order_id=r.order_id WHERE r.earning_id=$1 AND EXISTS(SELECT 1 FROM lae_ambassador_purchase(r.order_id))`,[n.id])).rowCount;}
async function release(pool,actor,input,key){
 const mode=input.mode||'live',stage=Number(input.stage);if(!['live','test'].includes(mode)||![1,2,3].includes(stage)||input.fraud_verified!==true||input.settlement_verified!==true||String(input.evidence||'').trim().length<20)throw fail(400,'Choose a milestone and record settlement/fraud review evidence.');
 return transaction(pool,db=>idempotent(db,'ambassador-release',key,input,async()=>{
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['ambassador-rewards:'+input.artist_id+':'+mode]);
  if(!(await settings(db)).payout_rules_reviewed)throw fail(409,'Milestone withdrawal conditions require management approval.');
  const milestone=(await db.query('SELECT * FROM ambassador_milestones WHERE ambassador_id=$1 AND mode=$2 AND stage=$3',[input.artist_id,mode,stage])).rows[0];if(!milestone)throw fail(409,'This milestone has not been achieved.');
  const rows=(await db.query(`SELECT a.order_id,a.reward_usd_minor,r.earning_id,r.currency,r.reward_minor FROM ambassador_allocations a JOIN ambassador_native_rewards r ON r.order_id=a.order_id JOIN affiliate_native_earnings n ON n.id=r.earning_id JOIN ambassador_milestones m ON m.ambassador_id=a.ambassador_id AND m.mode=a.mode AND m.stage=$3 WHERE a.ambassador_id=$1 AND a.mode=$2 AND a.created_at<=m.achieved_at AND n.status='pending' AND NOT EXISTS(SELECT 1 FROM ambassador_release_earnings e WHERE e.earning_id=r.earning_id) AND EXISTS(SELECT 1 FROM lae_ambassador_purchase(a.order_id)) ORDER BY a.created_at,a.order_id FOR UPDATE OF n`,[input.artist_id,mode,stage])).rows;
  if(!rows.length)throw fail(409,'There are no unreleased eligible rewards for this milestone.');
  const amount=rows.reduce((n,r)=>n+Number(r.reward_usd_minor),0),id=crypto.randomUUID(),amounts={};
  await db.query('INSERT INTO ambassador_reward_releases(id,ambassador_id,mode,stage,amount_usd_minor,settlement_evidence_hash,actor,request_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,input.artist_id,mode,stage,amount,hash(input.evidence),actor.id,key]);
  for(const r of rows){await db.query('INSERT INTO ambassador_release_earnings(earning_id,release_id) VALUES($1,$2)',[r.earning_id,id]);await db.query('INSERT INTO prepaid_payment_reviews(order_id,fraud_verified,evidence_hash,actor) VALUES($1,TRUE,$2,$3) ON CONFLICT DO NOTHING',[r.order_id,hash(input.evidence),actor.id]);amounts[r.currency]=(amounts[r.currency]||0)+Number(r.reward_minor);}
  await audit(db,actor,'ambassador.reward.approve',id,{stage,amounts,amount_usd_reference_minor:amount,provider_settlement_still_required:true,funds_sent:false});return {id,amounts,amount_usd_reference_minor:amount,status:'approved_for_settlement_review',funds_sent:false};
 }));
}
async function overview(db,id,{mode='live'}={}){
 if(!['live','test'].includes(mode))throw fail(400,'Choose a valid accounting book.');
 const m=await member(db,id),raw=await settings(db),s={id:raw.id,enabled:raw.enabled,starts_at:raw.starts_at,ends_at:raw.ends_at,terms_version:raw.terms_version,counting_mode:raw.counting_mode,milestone_targets:raw.milestone_targets,payout_rules_reviewed:raw.payout_rules_reviewed};if(!m)return {member:null,settings:s,terms_version:TERMS,stages:stages(raw)};
 const totals=(await db.query('SELECT * FROM lae_ambassador_totals($1,$2)',[id,mode])).rows[0];
 const milestones=(await db.query('SELECT * FROM ambassador_milestones WHERE ambassador_id=$1 AND mode=$2 ORDER BY stage',[id,mode])).rows;
 const released=Number((await db.query('SELECT COALESCE(SUM(amount_usd_minor),0) AS n FROM ambassador_reward_releases WHERE ambassador_id=$1 AND mode=$2',[id,mode])).rows[0].n);
 const counts=(await db.query(`WITH network AS(SELECT artist_id,1 AS level FROM prepaid_referrals WHERE referrer_id=$1 UNION ALL SELECT i.artist_id,2 FROM prepaid_referrals i JOIN prepaid_referrals d ON d.artist_id=i.referrer_id WHERE d.referrer_id=$1 AND i.artist_id<>$1 AND i.artist_id<>d.artist_id) SELECT COUNT(*) FILTER(WHERE level=1)::int AS direct,COUNT(*) FILTER(WHERE level=2)::int AS indirect,COUNT(*) FILTER(WHERE level=1 AND EXISTS(SELECT 1 FROM prepaid_affiliates f WHERE f.artist_id=network.artist_id))::int AS recruited_affiliates,COUNT(*) FILTER(WHERE level=1 AND EXISTS(SELECT 1 FROM prepaid_affiliates f WHERE f.artist_id=network.artist_id) AND EXISTS(SELECT 1 FROM prepaid_lots l WHERE l.artist_id=network.artist_id AND ${require('./prepaid-credits').VALID}))::int AS active_affiliates,COUNT(*) FILTER(WHERE EXISTS(SELECT 1 FROM prepaid_lots l JOIN payment_presentments p ON p.order_id=l.order_id WHERE l.artist_id=network.artist_id AND p.mode=$2 AND ${require('./prepaid-credits').VALID}))::int AS active_paying FROM network`,[id,mode])).rows[0];
 const networkSales=Number((await db.query(`SELECT COALESCE(SUM(o.amount_minor),0) AS n FROM prepaid_lots l JOIN commerce_orders o ON o.id=l.order_id JOIN payment_presentments p ON p.order_id=o.id WHERE p.mode=$2 AND ${require('./prepaid-credits').VALID} AND (EXISTS(SELECT 1 FROM prepaid_referrals d WHERE d.artist_id=l.artist_id AND d.referrer_id=$1) OR EXISTS(SELECT 1 FROM prepaid_referrals i JOIN prepaid_referrals d ON d.artist_id=i.referrer_id WHERE i.artist_id=l.artist_id AND d.referrer_id=$1))`,[id,mode])).rows[0].n);
 const direct=(await db.query("SELECT currency,SUM(amount_minor)::bigint AS amount_minor FROM affiliate_native_earnings WHERE artist_id=$1 AND mode=$2 AND source_kind='credit_direct' AND status IN('pending','available') GROUP BY currency",[id,mode])).rows;
 const reward=Number(totals.reward),ceiling=milestones.reduce((n,r)=>Math.max(n,Number(r.cumulative_reward_usd_minor)),0);
 const risks=Number((await db.query("SELECT COUNT(*) AS n FROM (SELECT DISTINCT ON(artist_id) decision FROM ambassador_risk_reviews WHERE artist_id=$1 ORDER BY artist_id,id DESC) x WHERE decision<>'clear'",[id])).rows[0].n);
 const cash=await cashOverview(db,id,mode);return {...cash,member:m,settings:s,terms_version:TERMS,stages:stages(raw),mode,counts:{...counts,qualifying_indirect:Number(totals.qualifying)},network_sales_usd_minor:networkSales,indirect_sales_usd_minor:Number(totals.sales),direct_earnings:direct,accumulated_usd_minor:reward,released_usd_minor:released,outstanding_usd_minor:Math.max(0,reward-released),overreleased_usd_minor:Math.max(0,released-reward),release_available_usd_minor:risks?0:Math.max(0,Math.min(reward,ceiling)-released),milestones,progress:progress(Number(totals.qualifying),milestones,stages(raw)),status:milestones.some(m=>Number(m.stage)===3)?'graduate':new Date()>=new Date(s.ends_at)?'completed':new Date()<new Date(s.starts_at)?'upcoming':s.enabled?'active':'paused',referral_code:String(id),referral_link:'https://lae-music.com/join?role=artist&mode=register&ref='+id,bank_disbursements_enabled:false};
}
async function network(db,id,{level=1,offset=0,mode='live',kind='customers'}={}){
 level=Number(level);offset=int(offset);if(!['customers','affiliates'].includes(kind)||![1,2].includes(level)||offset>1000000||!['live','test'].includes(mode))throw fail(400,'Choose a valid network page.');
 if(!await member(db,id))throw fail(403,'Founding Ambassador membership required.');
 const rows=(await db.query(`SELECT c.id,c.display_name,r.created_at,${level===1?'c.id':'r.referrer_id'} AS direct_creator_id,COALESCE(s.sales,0)::bigint AS eligible_sales_usd_minor,COALESCE(s.sales,0)>=150 AS qualifying,EXISTS(SELECT 1 FROM prepaid_affiliates f WHERE f.artist_id=c.id) AND COALESCE(s.sales,0)>=150 AS affiliate_active
 FROM prepaid_referrals r JOIN creators c ON c.id=r.artist_id
 LEFT JOIN LATERAL(SELECT SUM(o.amount_minor) AS sales FROM prepaid_lots l JOIN commerce_orders o ON o.id=l.order_id JOIN payment_presentments p ON p.order_id=l.order_id WHERE l.artist_id=c.id AND p.mode=$2 AND ${require('./prepaid-credits').VALID}) s ON TRUE
 WHERE ${level===1?'r.referrer_id=$1':'EXISTS(SELECT 1 FROM prepaid_referrals d WHERE d.artist_id=r.referrer_id AND d.referrer_id=$1) AND c.id<>$1'}
 AND (${kind==='affiliates'?"EXISTS(SELECT 1 FROM prepaid_affiliates f WHERE f.artist_id=c.id)":'TRUE'}) ORDER BY c.id LIMIT 50 OFFSET $3`,[id,mode,offset])).rows;
 // Only the ambassador sees aggregate network sales. No email, phone, bank, receipt or private customer balance.
 return {level,offset,next_offset:rows.length===50?offset+50:null,creators:rows};
}
async function performance(db,id,mode='live'){
 if(!await member(db,id))throw fail(403,'Founding Ambassador membership required.');
 return (await db.query(`SELECT c.id,c.display_name,COUNT(DISTINCT i.artist_id)::int AS indirect_creators,COUNT(DISTINCT a.creator_id)::int AS paying_creators,COALESCE(SUM(a.purchase_usd_minor),0)::bigint AS sales_usd_minor
 FROM prepaid_referrals d JOIN creators c ON c.id=d.artist_id LEFT JOIN prepaid_referrals i ON i.referrer_id=d.artist_id AND i.artist_id<>$1
 LEFT JOIN ambassador_allocations a ON a.creator_id=i.artist_id AND a.ambassador_id=$1 AND a.mode=$2 AND EXISTS(SELECT 1 FROM lae_ambassador_purchase(a.order_id))
 WHERE d.referrer_id=$1 GROUP BY c.id ORDER BY sales_usd_minor DESC,c.id LIMIT 100`,[id,mode])).rows;
}
async function cashOverview(db,id,mode){
 const cash_balances={};for(const currency of ['USD','NGN']){const account=state=>require('./affiliate-native').account(id,state,mode,currency),f=require('./finance');const held=await hasRiskHold(db,id)||!!(await db.query('SELECT 1 FROM affiliate_wallet_holds WHERE artist_id=$1 AND mode=$2 AND currency=$3 LIMIT 1',[id,mode,currency])).rowCount;cash_balances[currency]={available_minor:held?0:await f.balance(db,account('available')),pending_minor:await f.balance(db,account('pending')),reserved_minor:await f.balance(db,account('reserved')),review_required:held};}
 const rewards=(await db.query("SELECT n.currency,n.status,SUM(n.amount_minor)::bigint AS amount_minor FROM ambassador_native_rewards a JOIN affiliate_native_earnings n ON n.id=a.earning_id WHERE n.artist_id=$1 AND n.mode=$2 AND n.status IN('pending','available') AND EXISTS(SELECT 1 FROM lae_ambassador_purchase(a.order_id)) GROUP BY n.currency,n.status",[id,mode])).rows;
 const transactions=(await db.query("SELECT id,source_kind,currency,amount_minor,status,created_at FROM affiliate_native_earnings WHERE artist_id=$1 AND mode=$2 AND source_kind IN('credit_direct','ambassador_indirect') ORDER BY created_at DESC,id DESC LIMIT 100",[id,mode])).rows;
 const withdrawals=(await db.query('SELECT w.id,w.currency,w.gross_minor,w.fee_minor,w.net_minor,d.state,w.created_at FROM finance_withdrawals w JOIN affiliate_disbursements d ON d.withdrawal_id=w.id WHERE w.artist_id=$1 AND d.mode=$2 ORDER BY w.created_at DESC LIMIT 100',[id,mode])).rows;
 return {cash_balances,reward_balances:rewards,transactions,withdrawals};
}
async function adminOverview(db,{mode='live'}={}){
 if(!['live','test'].includes(mode))throw fail(400,'Choose a valid accounting book.');
 const members=(await db.query('SELECT m.*,c.display_name FROM ambassador_members m JOIN creators c ON c.id=m.artist_id ORDER BY m.number')).rows;
 const summaries=[];for(const m of members){const x=await overview(db,m.artist_id,{mode});const calculations=(await db.query(`SELECT n.id,n.order_id,n.source_kind,n.mode,n.currency,n.amount_minor,n.gross_minor,n.status,n.created_at,n.provider,n.payment_id,COALESCE(c.rate,pc.rate,CASE WHEN n.source_kind='ambassador_indirect' THEN 10 END) AS rate,COALESCE(c.purchase_number,seq.purchase_number) AS purchase_number,COALESCE(ch.purchase_minor,p.charge_minor) AS credit_value_minor FROM affiliate_native_earnings n JOIN payment_presentments p ON p.order_id=n.order_id LEFT JOIN credit_checkout_charges ch ON ch.quote_id=p.quote_id LEFT JOIN affiliate_upgrade_calculations c ON c.order_id=n.order_id LEFT JOIN prepaid_commissions pc ON pc.earning_id=n.id LEFT JOIN affiliate_purchase_sequence seq ON seq.order_id=n.order_id WHERE n.artist_id=$1 AND n.mode=$2 AND n.source_kind IN('credit_direct','ambassador_indirect') ORDER BY n.created_at DESC LIMIT 100`,[m.artist_id,mode])).rows;summaries.push({number:m.number,artist_id:m.artist_id,display_name:m.display_name,counts:x.counts,progress:x.progress,commissions:calculations,cash_balances:x.cash_balances,sales_usd_minor:x.network_sales_usd_minor,accumulated_usd_minor:x.accumulated_usd_minor,released_usd_minor:x.released_usd_minor,outstanding_usd_minor:x.outstanding_usd_minor,overreleased_usd_minor:x.overreleased_usd_minor,status:x.status});}
 return {mode,regular_policy:await require('./affiliate-upgrade').policy(db),settings:await settings(db),positions:100,occupied:members.length,available:100-members.length,members:summaries,invitations:(await db.query('SELECT i.id,i.expires_at,i.created_at,EXISTS(SELECT 1 FROM ambassador_members m WHERE m.invitation_id=i.id) AS used,EXISTS(SELECT 1 FROM ambassador_invitation_revocations v WHERE v.invitation_id=i.id) AS revoked FROM ambassador_invitations i ORDER BY i.created_at DESC LIMIT 100')).rows,risk_reviews:(await db.query('SELECT id,artist_id,decision,created_at FROM ambassador_risk_reviews ORDER BY id DESC LIMIT 100')).rows,bank_disbursements_enabled:false};
}
module.exports={TERMS,STAGES,hasRiskHold,stages,cashOverview,recordNative,nativeEligible,hash,settings,member,referralActive,progress,saveSettings,invite,revoke,activate,recordPurchase,reconcileOrder,achieve,riskReview,release,overview,network,performance,adminOverview};
