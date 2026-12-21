'use strict';
const A=require('./founding-ambassadors'),{fail}=require('./transactions');
function create({pool,artist,admin,body,json}){return {async handler(req,res,url){
 const p=url.pathname,key=req.headers['idempotency-key'];if(!p.startsWith('/api/platform/ambassador')&&!p.startsWith('/api/platform/admin/ambassadors'))return false;
 if(!pool)throw fail(503,'Account services are temporarily unavailable.');
 // Only disclose whether a new invitation can be redeemed. Membership stays private.
 if(req.method==='GET'&&p==='/api/platform/ambassador/enrolment'){
  const s=await A.settings(pool);
  const open=!!(s?.enabled&&s.terms_reviewed&&new Date(s.ends_at)>new Date()&&
   (await pool.query('SELECT 1 FROM ambassador_slots s WHERE NOT EXISTS (SELECT 1 FROM ambassador_members m WHERE m.number=s.number) LIMIT 1')).rowCount);
  json(res,200,{open});return true;
 }
 if(p.startsWith('/api/platform/admin/ambassadors')){
  admin(req);if(req.adminPrincipal?.role!=='owner')throw fail(403,'Owner programme authorization required.');const actor={type:'admin',id:req.adminPrincipal.id};
  if(req.method==='GET'&&p==='/api/platform/admin/ambassadors')json(res,200,await A.adminOverview(pool,{mode:url.searchParams.get('records')||'live'}));
  else if(req.method==='POST'){
   const input=await body(req,5000),action=p.split('/').at(-1),methods={'regular-policy':require('./affiliate-upgrade').savePolicy,settings:A.saveSettings,invitations:A.invite,revoke:A.revoke,risk:A.riskReview,release:A.release};
   if(!methods[action])throw fail(405,'Unsupported programme operation.');json(res,200,await methods[action](pool,actor,input,key));
  }else throw fail(405,'Unsupported programme operation.');return true;
 }
 const user=await artist(req);
 if(req.method==='GET'&&p==='/api/platform/ambassador')json(res,200,await A.overview(pool,user.id));
 else if(req.method==='GET'&&p==='/api/platform/ambassador/network')json(res,200,await A.network(pool,user.id,{level:Number(url.searchParams.get('level')||1),offset:Number(url.searchParams.get('offset')||0),kind:url.searchParams.get('kind')||'customers'}));
 else if(req.method==='GET'&&p==='/api/platform/ambassador/performance')json(res,200,{creators:await A.performance(pool,user.id)});
 else if(req.method==='POST'&&p==='/api/platform/ambassador/activate')json(res,200,await A.activate(pool,user.id,await body(req,2000),key));
 else throw fail(405,'Unsupported programme operation.');return true;
}};}
module.exports={create};
