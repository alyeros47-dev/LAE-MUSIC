'use strict';
// Real disposable PostgreSQL and business services; every provider operation is synthetic.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{Pool}=require('pg'),C=require('../lib/prepaid-credits');
const key=()=>crypto.randomUUID();
test('Professional Studio activates once from the verified local-currency checkout',{skip:process.env.LAE_DB_TESTS!=='true',timeout:120000},async t=>{
 const control=new Pool({connectionString:require('./ci-database.cjs').ciDatabase().href}),schema='recording_plan_'+crypto.randomBytes(5).toString('hex');await control.query('CREATE SCHEMA '+schema);const pool=new Pool({connectionString:require('./ci-database.cjs').ciDatabase().href,options:'-c search_path='+schema});
 try{
 await require('./legacy-bootstrap.cjs').bootstrap(pool);await require('../lib/migrations').migrate(pool);
 const s=await C.saveSettings(pool,{type:'admin',id:'fixture-owner'},{enabled:true,unit_minor:75,minimum_quantity:2,validity_days:30,direct_percent:20,referral_days:90,transition_approved:true,reason:'Isolated expired payment recovery fixture'},key());
 await C.saveCapacity(pool,{type:'admin',id:'fixture-owner'},{remaining_requests:100,safety_requests:0,valid_until:new Date(Date.now()+3600000).toISOString(),evidence:'Synthetic provider capacity; no external API calls'},key());
 const owner=(await pool.query("INSERT INTO creators(display_name,email,password_salt,password_hash) VALUES('Recovery','recovery@fixture.invalid','salt','hash') RETURNING id")).rows[0].id;
 const stranger=(await pool.query("INSERT INTO creators(display_name,email,password_salt,password_hash) VALUES('Other','other@fixture.invalid','salt','hash') RETURNING id")).rows[0].id;
 const fx=key();await pool.query("INSERT INTO currency_rate_snapshots(id,source,as_of,next_update,rates) VALUES($1,'exchangerate-api',NOW()-INTERVAL '1 hour',NOW()+INTERVAL '1 day',$2)",[fx,JSON.stringify({USD:'1',NGN:'1500'})]);
 const payments=new Map(),callbacks=[];let starts=0;
 const adapter={name:'monnify',configured:true,verified:true,mode:'live',merchantId:'fixture-merchant',currencies:['NGN'],verifyEvent:async raw=>JSON.parse(raw),retrievePayment:async id=>payments.get(id),retrieveByReference:async id=>payments.get(id),initializeCheckout:async x=>{starts++;callbacks.push(x.callback);return {reference:x.reference,url:'https://sdk.monnify.com/fixture'};}};
 const service=require('../lib/payments/checkout').createCheckoutService({pool,adapters:{monnify:adapter},mode:'live',callbackOrigin:'https://lae-music.com',rates:{snapshot:async()=>({id:fx,rates:{USD:'1',NGN:'1500'}})}});
 const commerce=require('../lib/commerce').createCommerce({pool});
 const plan=require('../lib/recording-plan');
 const buy=()=>commerce.create(owner,key(),{kind:plan.KIND,plan:'professional',amount_minor:1});
 const [o,again]=await Promise.all([buy(),buy()]);
 assert.equal(o.id,again.id);
 assert.equal(Number(o.amount_minor),200);
 const q=await service.prepare(owner,{order_id:o.id,provider:'monnify',currency:'NGN'});
 assert.equal(Number(q.charge_minor),300000);
 const a=await service.start(owner,key(),{quote_id:q.id});
 assert.equal(callbacks[0],'https://lae-music.com/studio/upgrade?checkout='+a.id);
 assert.equal(await plan.access(pool,owner),null);
 const p={id:a.reference,reference:a.reference,mode:'live',merchantId:adapter.merchantId,orderId:o.id,quoteId:q.id,status:'paid',currency:'NGN',amountMinor:1};
 payments.set(a.reference,p);
 await service.reconcile(owner,a.id);
 assert.equal(await plan.access(pool,owner),null);
 await assert.rejects(service.reconcile(stranger,a.id));
 await pool.query("UPDATE platform_requests SET created_at=now()-interval '30 seconds' WHERE scope=$1",['checkout-lookup:'+a.id]);
 p.amountMinor=300000;
 await Promise.all([service.reconcile(owner,a.id),service.reconcile(owner,a.id)]);
 assert.equal((await service.status(owner,a.id)).status,'paid');
 const end=await plan.access(pool,owner);
 assert.ok(new Date(end)>Date.now()+27*86400000);
 assert.equal(await plan.access(pool,stranger),null);
 assert.equal((await pool.query("SELECT 1 FROM recording_months")).rowCount,1);
 assert.equal((await C.wallet(pool,owner)).available,0);
 await assert.rejects(buy(),/already active/);
 assert.equal(starts,1);
 }finally{await pool.end();await control.query('DROP SCHEMA '+schema+' CASCADE');await control.end();}
});
