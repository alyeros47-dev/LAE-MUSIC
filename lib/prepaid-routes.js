'use strict';
const credits=require('./prepaid-credits'),{fail,transaction,idempotent,audit}=require('./transactions');
function create({pool,artist,admin,body,json,commerce,rates,env=process.env}){
 async function affiliate(id){const [status,identity,counts,totals,referrals,history,wallet]=await Promise.all([
 credits.activation(pool,id),pool.query('SELECT code,terms_version,accepted_at FROM prepaid_affiliates WHERE artist_id=$1',[id]),
 pool.query(`SELECT COUNT(*)::int AS direct,COUNT(*) FILTER(WHERE EXISTS(SELECT 1 FROM prepaid_lots l WHERE l.artist_id=r.artist_id AND ${credits.VALID}))::int AS paying FROM prepaid_referrals r WHERE r.referrer_id=$1`,[id]),
 pool.query("SELECT n.currency,n.status,SUM(n.amount_minor)::bigint AS amount_minor FROM affiliate_native_earnings n WHERE n.artist_id=$1 GROUP BY n.currency,n.status",[id]),
 pool.query('SELECT c.display_name,r.created_at,EXISTS(SELECT 1 FROM prepaid_lots l WHERE l.artist_id=r.artist_id) AS paying FROM prepaid_referrals r JOIN creators c ON c.id=r.artist_id WHERE r.referrer_id=$1 ORDER BY r.created_at DESC LIMIT 100',[id]),
 pool.query("SELECT n.id,n.currency,n.amount_minor,n.status,n.created_at FROM affiliate_native_earnings n WHERE n.artist_id=$1 ORDER BY n.created_at DESC LIMIT 100",[id]),
 Promise.resolve(null)
 ]);
 const commission_policy=await require('./affiliate-upgrade').disclosure(pool);const s=await credits.settings(pool),code=status.active?identity.rows[0]?.code:null;return {enabled:s.enabled,terms_version:commission_policy.terms_version,commission_policy,rate:s.direct_percent,eligibility:status,code:code||null,link:code?'https://lae-music.com/join?role=artist&mode=register&ref='+code:null,counts:counts.rows[0],totals:totals.rows,referrals:referrals.rows,commissions:history.rows,marketing:[{title:'Music generation credits',text:'Create original Gospel music with LAE-MUSIC. Prepaid music credits start at '+(s.unit_minor*s.minimum_quantity/100).toFixed(2)+' USD. Valid for '+s.validity_days+' days.'}],historical_records_preserved:true};
 }
 return {affiliate,async handler(req,res,url){const p=url.pathname;if(!p.startsWith('/api/platform/credits')&&!p.startsWith('/api/platform/direct-affiliate')&&!p.startsWith('/api/platform/admin/prepaid'))return false;if(!pool)throw fail(503,'Account services are temporarily unavailable.');
 const key=req.headers['idempotency-key'];
 if(p.startsWith('/api/platform/admin/prepaid')){admin(req);if(req.adminPrincipal?.role!=='owner')throw fail(403,'Owner financial authorization is required.');const actor={type:'admin',id:req.adminPrincipal.id||'session'};
 if(req.method==='GET')json(res,200,await credits.report(pool));
 else if(req.method==='POST'&&p.endsWith('/settings'))json(res,200,await credits.saveSettings(pool,actor,await body(req,5000),key));
 else if(req.method==='POST'&&p.endsWith('/payment-review'))json(res,200,await credits.reviewPayment(pool,actor,await body(req,5000),key));
 else if(req.method==='POST'&&p.endsWith('/provider-balance'))json(res,200,await require('./prepaid-provider').monitor(pool,{env,force:true}));
 else if(req.method==='POST'&&p.endsWith('/capacity'))json(res,200,await credits.saveCapacity(pool,actor,await body(req,5000),key));
 else throw fail(405,'This financial operation is not supported.');return true;}
 if(p==='/api/platform/credits/estimate'&&req.method==='GET'){const s=await credits.settings(pool),q=credits.price(s,Number(url.searchParams.get('quantity'))),money=require('./currency'),currency=money.currencyCode(url.searchParams.get('currency')||'USD'),snapshot=currency==='USD'?null:await rates.snapshot();if(snapshot&&!snapshot.rates[currency])throw fail(503,'A current exchange rate is unavailable.');const amount=currency==='USD'?q.amount_minor:money.convertUsd(q.amount_minor,snapshot.rates[currency],currency);const charges=require('./payments/purchase-total').creditCharge(amount,{kind:credits.KIND,provider:'monnify',currency});json(res,200,require('./payments/purchase-total').purchaseTotal({currency,charge_minor:charges.total_payable_minor,amount_minor:amount,formatted:money.format(charges.total_payable_minor,currency),estimate_only:true,as_of:snapshot?.as_of||null},charges));return true;}
 if(p==='/api/platform/credits/referral'&&req.method==='GET'){const code=String(url.searchParams.get('code')||'');const s=await credits.settings(pool),valid=s.enabled&&/^[1-9][0-9]{0,15}$/.test(code)&&(!!(await pool.query('SELECT 1 FROM prepaid_affiliates WHERE code=$1',[code])).rowCount&&(await credits.activation(pool,code)).active||await require('./founding-ambassadors').referralActive(pool,code));json(res,200,{valid,days:s.referral_days});return true;}
 if(p==='/api/platform/credits/catalogue'&&req.method==='GET'){const s=await credits.settings(pool),cap=await credits.capacity(pool);json(res,200,credits.catalogue(s,cap));return true;}
 const a=await artist(req);
 if(p==='/api/platform/credits'&&req.method==='GET'){await credits.reminders(pool,a.id);json(res,200,{wallet:await credits.wallet(pool,a.id),purchases:(await pool.query('SELECT o.id,o.status,o.amount_minor,o.created_at,l.expires_at,t.quantity,t.unit_minor FROM prepaid_order_terms t JOIN commerce_orders o ON o.id=t.order_id LEFT JOIN prepaid_lots l ON l.order_id=o.id WHERE o.artist_id=$1 ORDER BY o.created_at DESC LIMIT 100',[a.id])).rows.map(credits.creditTerms)});}
 else if(p==='/api/platform/credits/purchase'&&req.method==='POST'){const b=await body(req,2000);if(b.validity_accepted!==true)throw fail(400,'Confirm the credit validity before payment.');if(String(b.settings_id)!==String((await credits.settings(pool)).id))throw fail(409,'Credit purchase terms changed. Refresh this page to review the current price and validity before paying.');const o=await commerce.create(a.id,key,{kind:credits.KIND,quantity:b.quantity,settings_id:b.settings_id,validity_accepted:b.validity_accepted});json(res,201,{...o,credit_terms:credits.creditTerms((await pool.query('SELECT quantity,unit_minor,validity_days FROM prepaid_order_terms WHERE order_id=$1',[o.id])).rows[0])});}
 else if(p==='/api/platform/direct-affiliate'&&req.method==='GET')json(res,200,await affiliate(a.id));
 else if(p==='/api/platform/direct-affiliate/activate'&&req.method==='POST')json(res,200,await credits.activate(pool,a.id,await body(req,2000),key));
 else throw fail(405,'This operation is not supported.');return true;}
 };
}
module.exports={create};
