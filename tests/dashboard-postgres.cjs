'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),{Pool}=require('pg');
const target=require('./ci-database.cjs').ciDatabase();
(async()=>{const root=new Pool({connectionString:target.href}),schema='dashboard_'+crypto.randomBytes(5).toString('hex');await root.query('CREATE SCHEMA '+schema);const pool=new Pool({connectionString:target.href,options:'-c search_path='+schema});
 try{
  await require('./legacy-bootstrap.cjs').bootstrap(pool);await require('../lib/migrations').migrate(pool);await require('../lib/financial-policy').catalog(pool);
  const add=async(name,ref=null)=>(await pool.query("INSERT INTO creators(display_name,email,password_salt,password_hash,plan,referred_by) VALUES($1,$2,'salt','hash','starter',$3) RETURNING id",[name,name+'@dashboard.invalid',ref])).rows[0].id;
  const owner=await add('owner'),direct=await add('direct',owner),indirect=await add('indirect',direct),other=await add('other');
  const listener=(await pool.query("INSERT INTO listeners(display_name,email,password_salt,password_hash,referred_by) VALUES('listener','listener@dashboard.invalid','salt','hash',$1) RETURNING id",[owner])).rows[0].id;
  const linked=(await pool.query("INSERT INTO listeners(display_name,email,password_salt,password_hash,referred_by) VALUES('linked','linked@dashboard.invalid','salt','hash',$1) RETURNING id",[owner])).rows[0].id;
  await pool.query('INSERT INTO account_role_links(artist_id,listener_id) VALUES($1,$2)',[direct,linked]);
  const access=require('../lib/affiliate-access'),data=require('../lib/dashboard-data'),payouts=require('../lib/affiliate-payouts').create({pool,env:{}});
  await pool.query('UPDATE launch_controls SET affiliate_enabled=false WHERE singleton');
  const before=(await pool.query('SELECT COUNT(*)::int AS n FROM creators')).rows[0].n;
  const result=await data.affiliate({pool,artistId:owner,env:{NODE_ENV:'production'},payouts});
  assert.equal(result.enabled,false);assert.equal(result.milestones.unavailable,undefined);assert.equal(result.accounting.unavailable,undefined);assert.equal(result.eligibility.eligible,false);assert.equal(result.eligibility.registration_free,true);
  assert.deepEqual(result.counts,{direct:2,indirect:1,qualified:0});assert.equal(result.links.referral_code,String(owner));assert.equal(new URL(result.links.referral_url).searchParams.get('ref'),String(owner));
  assert.equal(result.wallet.balances.USD.available_minor,0);assert.equal(result.referrals.some(r=>r.display_name==='other'),false);
  const l=await data.affiliate({pool,listenerId:listener,env:{NODE_ENV:'production'},payouts});assert.equal(l.identity,null);assert.equal(l.links,null);
  const linkedResult=await data.affiliate({pool,listenerId:linked,env:{NODE_ENV:'production'},payouts});assert.equal(String(linkedResult.identity),String(direct));assert.equal(linkedResult.counts.direct,1);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM creators')).rows[0].n,before,'GET must not create a partner identity');
  await assert.rejects(data.affiliate({pool,env:{},payouts}),e=>e.status===401);
  const finance=require('../lib/finance');await finance.transfer(pool,'dashboard-test-income','inspection_fixture','USD',711,'platform:inspection',finance.earnedAccount(owner,'USD'),owner);
  const money=await data.creatorMoney(pool,owner),otherMoney=await data.creatorMoney(pool,other);assert.equal(money.currencies.find(c=>c.currency==='USD').available_minor,711);assert.equal(otherMoney.currencies.find(c=>c.currency==='USD').available_minor,0);assert.equal(money.currencies.find(c=>c.currency==='NGN').available_minor,0);
  // Exercise actual production HTTP authentication, including a user-supplied
  // foreign ID and mutation attempts against the read-only pause exception.
  const app=await require('./runtime.cjs').runtime({pool,legacyLaunchFixture:false,env:{NODE_ENV:'test'}});
  assert.equal((await app.request('/api/platform/dashboard/affiliate')).status,401);
  assert.equal((await app.request('/api/platform/creator-summary')).status,401);
  const signup=await app.request('/api/register',{method:'POST',headers:{origin:'http://lae.test'},body:{name:'HTTP Creator',email:'http@dashboard.invalid',password:'Dashboard-test-047!',confirmPassword:'Dashboard-test-047!',country:'NG',plan:'starter'}});
  assert.equal(signup.status,201,signup.text);const cookie=[].concat(signup.headers['set-cookie']).map(c=>c.split(';')[0]).join('; '),headers={cookie,origin:'http://lae.test'};
  const r=await app.request('/api/platform/dashboard/affiliate?artist_id='+owner,{headers});assert.equal(r.status,200,r.text);assert.notEqual(String(r.json().identity),String(owner));assert.deepEqual(r.json().counts,{direct:0,indirect:0,qualified:0});assert.match(r.headers['cache-control'],/no-store/);
  assert.equal((await app.request('/api/platform/dashboard/affiliate',{method:'POST',headers,body:{participating:true}})).status,405);
  assert.equal((await app.request('/api/platform/partners/participation',{method:'POST',headers,body:{participating:true}})).status,403);
  assert.equal((await app.request('/api/platform/creator-summary',{headers})).status,200);
  const listenerSignup=await app.request('/api/listener/register',{method:'POST',headers:{origin:'http://lae.test'},body:{name:'HTTP listener',email:'http-listener@dashboard.invalid',password:'Dashboard-test-048!',confirmPassword:'Dashboard-test-048!'}});
  assert.equal(listenerSignup.status,201,listenerSignup.text);const listenerCookie=[].concat(listenerSignup.headers['set-cookie']).map(c=>c.split(';')[0]).join('; '),listenerHeaders={cookie:listenerCookie,origin:'http://lae.test'};
  const listenerId=(await pool.query("SELECT id FROM listeners WHERE email='http-listener@dashboard.invalid'")).rows[0].id;
  await pool.query('INSERT INTO account_role_links(artist_id,listener_id) VALUES($1,$2)',[owner,listenerId]);
  const listenerOwn=await app.request('/api/platform/dashboard/affiliate?role=listener&artist_id='+other,{headers:listenerHeaders});assert.equal(listenerOwn.status,200,listenerOwn.text);assert.equal(String(listenerOwn.json().identity),String(owner));
  await pool.query('UPDATE launch_controls SET affiliate_enabled=true WHERE singleton');await pool.query('UPDATE affiliate_pause_periods SET ends_at=starts_at WHERE ends_at IS NULL');
  const wallet=await app.request('/api/platform/affiliate-payouts?role=listener&artist_id='+other,{headers:listenerHeaders});assert.equal(wallet.status,200,wallet.text);
  assert.equal((await app.request('/api/platform/affiliate-payouts?role=artist',{headers:listenerHeaders})).status,401);
  assert.equal((await app.request('/api/platform/dashboard/affiliate?role=admin',{headers:listenerHeaders})).status,400);
  const song=(await pool.query("INSERT INTO music_tracks(creator_id,title,genre,audio_key,audio_mime,audio_bytes,status) VALUES($1,'SQL fixture','Gospel','fixture/song','audio/mpeg',2048,'published') RETURNING id",[owner])).rows[0].id;
  for(const [mode,amount] of [['live',1250],['test',999999]]){
    const id=crypto.randomUUID();await pool.query('BEGIN');await pool.query("INSERT INTO royalty_statements(id,month,currency,mode,snapshot_hash,snapshot,review_note,gross_minor,refund_minor,tax_minor,fees_minor,commissions_minor,rounding_minor,net_minor,artist_pool_minor,platform_minor,stream_count,undistributed_minor) VALUES($1,'2026-01','USD',$2,$3,'{}','Disposable dashboard SQL verification', $4,0,0,0,0,0,$4,$4,0,1,0)",[id,mode,'a'.repeat(64),amount]);await pool.query("INSERT INTO royalty_statement_terms(statement_id,policy_revision,release_not_before,reconciliation_days) VALUES($1,$2,lae_royalty_ready_at('2026-01'),7)",[id,require('../lib/financial-policy').disclosure().revision]);await pool.query('COMMIT');
    await pool.query('INSERT INTO royalty_allocations(statement_id,track_id,artist_id,stream_count,amount_minor) VALUES($1,$2,$3,1,$4)',[id,song,owner,amount]);
  }
  const earned=await data.creatorMoney(pool,owner);assert.equal(earned.currencies.find(c=>c.currency==='USD').earned_minor,1250);assert.equal((await data.creatorMoney(pool,other)).currencies.find(c=>c.currency==='USD').earned_minor,0);
  const statements=await pool.query('SELECT COUNT(*)::int AS n FROM affiliate_participation_events');assert.equal(statements.rows[0].n,0);
  console.log('PASS dashboard disposable PostgreSQL: ownership, linked roles deduplicated, genuine-purchase qualification, separate currencies, paused read-only records, protected mutations, no identity creation, actual ledger balance.');
 }finally{await pool.end();await root.query('DROP SCHEMA '+schema+' CASCADE');await root.end();}
})().catch(e=>{console.error(e);process.exitCode=1;});
