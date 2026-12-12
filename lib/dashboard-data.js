'use strict';
// Presentation read models only. Commission allocation, eligibility, settlement
// and withdrawals continue to use their existing services and ledgers.
const finance = require('./finance');
const access = require('./affiliate-access');
const {fail} = require('./transactions');

function productLinks(id, env = process.env) {
  const base = require('./review-testing').enabled(env)
    ? 'https://lae-music-review-sandbox.onrender.com' : 'https://lae-music.com';
  return {
    affiliate_id: id, referral_code: String(id),
    referral_url: base + '/join?ref=' + encodeURIComponent(id),
    external_packages: Object.entries(require('../config/external-upload-packages.json').plans).map(([code,p]) => ({...p,code,url:base+'/external-upload-packages?plan='+code+'&ref='+id})),
    premium_packages: require('./premium-pricing').catalog().plans.map(p => ({code:p.code,name:p.name,amount_minor:p.amount_minor,url:base+'/premium?plan='+p.code+'&ref='+id})),
    links: {premium:base+'/premium?plan=quarterly&ref='+id,starter:base+'/start?ref='+id+'&product=starter',growth:base+'/start?ref='+id+'&product=growth',professional:base+'/start?ref='+id+'&product=professional',studio:base+'/music-prompt-studio?ref='+id},
    notice:'Copy a link to invite someone to a package.'
  };
}

async function creatorMoney(pool, artistId) {
  const earnings = (await pool.query(`SELECT s.currency,COALESCE(SUM(a.amount_minor),0)::bigint AS amount_minor
    FROM royalty_allocations a JOIN royalty_statements s ON s.id=a.statement_id
    WHERE a.artist_id=$1 AND s.mode='live' GROUP BY s.currency`,[artistId])).rows;
  const currencies = await Promise.all(['USD','NGN'].map(async currency => ({
    currency, earned_minor:Number(earnings.find(r=>r.currency===currency)?.amount_minor||0),
    adjustments_minor:Number((await pool.query("SELECT COALESCE(SUM(h.amount_minor),0)::bigint AS amount_minor FROM royalty_recovery_holds h JOIN royalty_statements s ON s.id=h.statement_id WHERE h.artist_id=$1 AND s.mode='live' AND s.currency=$2",[artistId,currency])).rows[0].amount_minor),
    available_minor:await finance.balance(pool,finance.earnedAccount(artistId,currency))
  })));
  return {currencies:currencies.map(c=>({...c,earned_minor:c.earned_minor-c.adjustments_minor})), earnings_scope:'Finalized streaming royalties less recorded adjustments; estimates and affiliate commissions excluded.'};
}

async function affiliate({pool, artistId, listenerId, env, payouts, report={}}) {
  if (!artistId && !listenerId) throw fail(401,'Sign in to view your affiliate dashboard.');
  // Resolve a listener through an explicit account link, never a matching email.
  const identity = artistId || (await pool.query('SELECT artist_id FROM account_role_links WHERE listener_id=$1',[listenerId])).rows[0]?.artist_id;
  const mode = access.modeForEnv(env);
  const [enabled, eligibility] = await Promise.all([
    require('./launch-release').affiliateAllowed(pool),
    access.status(pool,identity,{listenerId,mode})
  ]);
  const result = {enabled,eligibility,identity:identity||null,links:null,referrals:[],counts:{direct:0,indirect:0,qualified:0},wallet:null,commissions:[],reference_history:[],totals:[],milestones:null,accounting:null,policy:require('./affiliate-framework').disclosure()};
  if (!identity) return result;
  const [referrals, commissions, totals, wallet, references, milestones, accounting] = await Promise.all([
    // Reuse the genuine-purchase eligibility predicate in a single read query.
    // Explicitly linked roles count once; an email address never links identities.
    pool.query(`WITH people AS (
      SELECT 'artist:'||c.id AS identity,c.id AS artist_id,ar.listener_id,c.display_name,c.created_at,
        COALESCE(c.referred_by,l.referred_by) AS referred_by
        FROM creators c LEFT JOIN account_role_links ar ON ar.artist_id=c.id LEFT JOIN listeners l ON l.id=ar.listener_id
      UNION ALL SELECT 'listener:'||l.id,NULL::bigint,l.id,l.display_name,l.created_at,l.referred_by FROM listeners l
        WHERE NOT EXISTS(SELECT 1 FROM account_role_links ar WHERE ar.listener_id=l.id)
    ), candidates AS (
      SELECT p.*,CASE WHEN p.referred_by=$1 THEN 1 ELSE 2 END AS level
        FROM people p WHERE p.referred_by=$1 OR p.referred_by IN(SELECT id FROM creators WHERE referred_by=$1)
    ), qualified AS (
      SELECT candidate.*,EXISTS(${access.QUALIFYING.replace(/\$1\b/g,'candidate.artist_id').replace(/\$2\b/g,'NOW()').replace(/\$3\b/g,'$2').replace(/\$4\b/g,'candidate.listener_id').replace(/\$5\b/g,'TRUE')}) AS qualified FROM candidates candidate
    ) SELECT identity,display_name,created_at,level,qualified,
      COUNT(*) FILTER(WHERE level=1) OVER()::int AS direct_count,
      COUNT(*) FILTER(WHERE level=2) OVER()::int AS indirect_count,
      COUNT(*) FILTER(WHERE qualified) OVER()::int AS qualified_count
      FROM qualified ORDER BY created_at DESC LIMIT 100`,[identity,mode]),
    pool.query(`SELECT id,source_kind,currency,amount_minor,status,created_at FROM affiliate_native_earnings
      WHERE artist_id=$1 AND mode=$2 ORDER BY created_at DESC LIMIT 100`,[identity,mode]),
    pool.query(`SELECT currency,COALESCE(SUM(COALESCE(payable_minor,amount_minor)) FILTER(WHERE status='available'),0)::bigint AS earned_minor
      FROM affiliate_native_earnings WHERE artist_id=$1 AND mode=$2 GROUP BY currency`,[identity,mode]),
    payouts.wallet(identity),
    pool.query(`SELECT 'Artist package' AS product,amount_cents AS amount_minor,status,created_at FROM affiliate_subscription_commissions WHERE referrer_id=$1
      UNION ALL SELECT 'Premium listening',pc.amount_minor,CASE WHEN EXISTS(SELECT 1 FROM premium_reversals rev WHERE rev.order_id=pc.order_id) THEN 'reversed' WHEN EXISTS(SELECT 1 FROM premium_payment_reviews review WHERE review.order_id=pc.order_id) THEN 'under_review' ELSE 'recorded_reference' END,pc.created_at FROM premium_commissions pc JOIN premium_receipts r ON r.order_id=pc.order_id WHERE pc.beneficiary_id=$1 AND r.mode=$2
      ORDER BY created_at DESC LIMIT 100`,[identity,mode]),
    require('./transactions').transaction(pool,async db=>{await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');return require('./creator-milestones').overview(db,identity,{mode});}).catch(()=>({unavailable:true})),
    require('./partner-accounting').create({pool}).overview(identity,report).catch(()=>({unavailable:true}))
  ]);
  const counts=referrals.rows[0];
  return {...result,links:productLinks(identity,env),referrals:referrals.rows,
    counts:{direct:counts?.direct_count||0,indirect:counts?.indirect_count||0,qualified:counts?.qualified_count||0},
    commissions:commissions.rows,reference_history:references.rows,totals:totals.rows,wallet,milestones,accounting};
}
module.exports={productLinks,creatorMoney,affiliate};
