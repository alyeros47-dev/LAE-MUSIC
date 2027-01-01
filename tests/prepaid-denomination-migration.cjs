'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{Pool}=require('pg');
(async()=>{
 const target=require('./ci-database.cjs').ciDatabase(),control=new Pool({connectionString:target.href}),schema='denomination_'+crypto.randomBytes(6).toString('hex');
 await control.query('CREATE SCHEMA '+schema);const pool=new Pool({connectionString:target.href,options:'-c search_path='+schema});
 try{
  await require('./legacy-bootstrap.cjs').bootstrap(pool);
  await pool.query('CREATE TABLE platform_migrations(version TEXT PRIMARY KEY,checksum TEXT NOT NULL,applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
  for(const file of fs.readdirSync('migrations').filter(x=>/^\d+.*\.sql$/.test(x)&&x<'047').sort()){
   const sql=fs.readFileSync('migrations/'+file,'utf8');await pool.query(sql);await pool.query('INSERT INTO platform_migrations(version,checksum) VALUES($1,$2)',[file,crypto.createHash('sha256').update(sql).digest('hex')]);
  }
  const id=(await pool.query("INSERT INTO creators(display_name,email,password_salt,password_hash) VALUES('Old credit owner','old-credit@isolated.invalid','fixture','fixture') RETURNING id")).rows[0].id;
  const orders=[];
  for(const [quantity,days,pending] of [[10,10,false],[2,35,false],[3,0,true]]){
   const order=crypto.randomUUID();orders.push(order);
   await require('../lib/transactions').transaction(pool,async db=>{
    await db.query("INSERT INTO commerce_orders(id,artist_id,kind,plan,currency,amount_minor,royalty_percent,direct_referral_percent,status,expires_at,paid_at) VALUES($1,$2,'prepaid_generation_credits','starter','USD',$3,50,0,$4,NOW()+INTERVAL '30 minutes',CASE WHEN $4='paid' THEN NOW()-make_interval(days=>$5) ELSE NULL END)",[order,id,quantity*75,pending?'pending':'paid',days]);
    await db.query('INSERT INTO prepaid_order_terms(order_id,settings_id,quantity,unit_minor,validity_days,direct_percent) VALUES($1,1,$2,75,30,20)',[order,quantity]);
    if(!pending){
     await db.query("INSERT INTO commerce_receipts(order_id,provider,merchant_id,payment_id,reference,currency,amount_minor,verified_at) VALUES($1,'historical_fixture','fixture',$1::uuid::text,$1::uuid::text,'USD',$2,NOW()-make_interval(days=>$3))",[order,quantity*75,days]);
     await db.query("INSERT INTO prepaid_lots(order_id,artist_id,quantity,paid_at,expires_at) SELECT $1,$2,$3,verified_at,verified_at+INTERVAL '30 days' FROM commerce_receipts WHERE order_id=$1",[order,id,quantity]);
    }
   });
  }
  for(const state of ['reserved','completed','restored'])await pool.query('INSERT INTO prepaid_usage(reference,artist_id,order_id,state) VALUES($1,$2,$3,$1)',[state,id,orders[0]]);
  const tables=['commerce_orders','commerce_receipts','prepaid_settings','prepaid_order_terms','prepaid_lots','prepaid_usage'],before={};
  for(const table of tables)before[table]=(await pool.query('SELECT * FROM '+table+' ORDER BY 1')).rows;
  assert.deepEqual(await require('../lib/migrations').migrate(pool),['047-music-credit-denomination.sql','048-credit-processing-charges.sql','049-founding-ambassadors.sql','050-affiliate-first-repeat.sql','051-recording-studio.sql','052-recording-access.sql','053-support-welcome.sql']);
  for(const table of tables){const after=(await pool.query('SELECT * FROM '+table+' ORDER BY 1')).rows.map(row=>{const {customer_credit_quantity,customer_credit_amount,...old}=row;return old;});assert.deepEqual(after,before[table],table+' historical values changed');}
  const wallet=await require('../lib/prepaid-credits').wallet(pool,id);assert.equal(wallet.available,200);assert.equal(wallet.remaining_generations,8);assert.equal(wallet.lots.find(l=>l.order_id===orders[1]).expired,true);
  assert.equal((await pool.query('SELECT customer_credit_quantity FROM prepaid_order_terms WHERE order_id=$1',[orders[2]])).rows[0].customer_credit_quantity,75);
  assert.deepEqual((await pool.query('SELECT DISTINCT customer_credit_amount FROM prepaid_usage')).rows,[{customer_credit_amount:25}]);
  assert.deepEqual(await require('../lib/migrations').migrate(pool),[]);assert.equal((await require('../lib/prepaid-credits').wallet(pool,id)).available,200);
  await pool.query(fs.readFileSync('feature-migrations/053-support-welcome.down.sql','utf8'));await pool.query(fs.readFileSync('feature-migrations/052-recording-access.down.sql','utf8'));await pool.query(fs.readFileSync('feature-migrations/051-recording-studio.down.sql','utf8'));await pool.query(fs.readFileSync('feature-migrations/050-affiliate-first-repeat.down.sql','utf8'));await pool.query(fs.readFileSync('feature-migrations/049-founding-ambassadors.down.sql','utf8'));await pool.query(fs.readFileSync('feature-migrations/048-credit-processing-charges.down.sql','utf8'));await pool.query(fs.readFileSync('feature-migrations/047-music-credit-denomination.down.sql','utf8'));
  for(const table of tables)assert.deepEqual((await pool.query('SELECT * FROM '+table+' ORDER BY 1')).rows,before[table]);
  assert.deepEqual(await require('../lib/migrations').migrate(pool),['047-music-credit-denomination.sql','048-credit-processing-charges.sql','049-founding-ambassadors.sql','050-affiliate-first-repeat.sql','051-recording-studio.sql','052-recording-access.sql','053-support-welcome.sql']);assert.equal((await require('../lib/prepaid-credits').wallet(pool,id)).available,200);
  console.log('PASS old paid, pending, expired, reserved, completed and restored entitlements convert 1:25 exactly once; amounts/expiry/receipts unchanged; lossless rollback and reapply.');
 }finally{await pool.end();await control.query('DROP SCHEMA '+schema+' CASCADE');await control.end();}
})().catch(e=>{console.error(e);process.exitCode=1;});
