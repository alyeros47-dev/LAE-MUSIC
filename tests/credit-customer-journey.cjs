'use strict';
// Actual customer UI/server/database; only Monnify and MusicAPI responses are fixtures.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),http=require('node:http'),{Pool}=require('pg');
const {runtime}=require('./runtime.cjs'),{launchBrowser}=require('./browser-engine.cjs'),target=require('./ci-database.cjs').ciDatabase(),key=()=>crypto.randomUUID();
(async()=>{
 const control=new Pool({connectionString:target.href}),schema='monnify_public_'+crypto.randomBytes(6).toString('hex');await control.query('CREATE SCHEMA '+schema);const pool=new Pool({connectionString:target.href,options:'-c search_path='+schema});
 const original=global.fetch,policy=require('../config/monnify-payments.json'),savedPolicy={...policy},transactions=new Map();let browser,server,latest,page,submissions=0;
 const previousKey=process.env.MUSICAPI_API_KEY;
 process.env.MUSICAPI_API_KEY='fixture-only';
 const C=require('../lib/prepaid-credits');
 // The upload-code handler normally reads the provider's audio after completion.
 // Keep even that download entirely offline in this dedicated test process.
 const media=require('../lib/media-download'),download=media.createMediaDownloader;
 media.createMediaDownloader=()=>async url=>{
  assert.equal(url,'https://cdn1.suno.ai/fixture-only.mp3');
  return {bytes:Buffer.from('isolated test media')};
 };
 const actor={type:'admin',id:'isolated-owner'};
 global.fetch=async(input,options={})=>{const url=new URL(input);if(url.hostname==='api.musicapi.ai'){
   if(options.method==='POST'){submissions++;return Response.json({task_id:'fixture_song_once'});}
   return Response.json({status:'succeeded',data:[{clip_id:'fixture_song_clip',title:'Our song',audio_url:'https://cdn1.suno.ai/fixture-only.mp3',state:'completed'}]});
  }
  assert.equal(url.hostname,'api.monnify.com');let d;
  if(url.pathname.endsWith('/auth/login'))d={accessToken:'fixture_bearer',expiresIn:3600};
  else if(url.pathname.endsWith('/init-transaction')){latest={...JSON.parse(options.body),transactionReference:'MNFY|public|'+transactions.size,paymentStatus:'PENDING',amountPaid:'0.00',currency:'NGN'};transactions.set(latest.paymentReference,latest);d={...latest,checkoutUrl:'https://sdk.monnify.com/checkout/'+latest.paymentReference};}
  else if(url.pathname.endsWith('/query'))d=transactions.get(url.searchParams.get('paymentReference'));
  else d=[...transactions.values()].find(t=>t.transactionReference===decodeURIComponent(url.pathname.split('/').at(-1)));
  assert(d);return Response.json({requestSuccessful:true,responseCode:'0',responseBody:d});
 };
 try{
  const env={MUSICAPI_API_KEY:'fixture-only',NODE_ENV:'test',ADMIN_KEY:'PublicCheckoutFixtureOwner123',STUDIO_RELEASE_WORKER_ENABLED:'false',MONNIFY_API_KEY:'MK_PROD_fixture_not_real',MONNIFY_SECRET_KEY:'public_fixture_monnify_secret',MONNIFY_CONTRACT_CODE:'1000000001',MONNIFY_BASE_URL:'https://api.monnify.com'};
  let app=await runtime({pool,env});await require('./artist-launch-fixture.cjs').filledPromotion(pool);await pool.query("INSERT INTO currency_rate_snapshots(id,source,as_of,next_update,rates) VALUES($1,'exchangerate-api',NOW()-INTERVAL '1 minute',NOW()+INTERVAL '1 day',$2)",[key(),JSON.stringify({USD:'1',NGN:'1350'})]);
  const api=async(path,body,cookie)=>{const r=await app.request(path,{method:body===undefined?'GET':'POST',body,headers:{...(cookie?{cookie}:{}),'idempotency-key':key(),'content-type':'application/json'}});assert(r.status<300,r.text);return {data:r.json(),cookie:[r.headers['set-cookie']||[]].flat().map(s=>s.split(';')[0]).join('; ')};};
  const buyer=await api('/api/listener/register',{name:'Public Premium Buyer',email:'buyer@public.invalid',password:'PublicFixturePass123',confirmPassword:'PublicFixturePass123'}),admin=await api('/api/admin/login',{password:env.ADMIN_KEY});
  const proof=await api('/api/platform/admin/monnify/checkout',{role:'listener',email:'buyer@public.invalid',plan:'monthly',confirm_real_payment:true},admin.cookie);latest.paymentStatus='PAID';latest.amountPaid=latest.amount;await api('/api/platform/admin/monnify/verify',{role:'listener',attempt_id:proof.data.checkout.id},admin.cookie);
  // The disposable database uses its own genuinely fulfilled fixture receipt.
  Object.assign(policy,{public_enabled:true,live_acceptance_confirmed:true,successful_payment_reference:proof.data.checkout.reference});app=await runtime({pool,env});
  await C.saveSettings(pool,actor,{enabled:true,unit_minor:75,minimum_quantity:2,validity_days:30,direct_percent:20,referral_days:90,reason:'Isolated checkout test policy',transition_approved:true},key());
  await C.saveCapacity(pool,actor,{remaining_requests:10000,safety_requests:0,valid_until:new Date(Date.now()+3600000).toISOString(),evidence:'Simulated capacity only'},key());
  server=http.createServer(async(req,res)=>{try{const chunks=[];for await(const b of req)chunks.push(b);const raw=Buffer.concat(chunks),r=await app.request(req.url,{method:req.method,headers:req.headers,...(raw.length?{body:raw}:{})});res.writeHead(r.status,r.headers);res.end(r.body);}catch{res.writeHead(500);res.end('Fixture failure');}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;browser=await launchBrowser();
  const context=await browser.newContext({viewport:{width:390,height:850},isMobile:true,hasTouch:true,locale:'en-NG',serviceWorkers:'block'});
  const email='new-creator@fixture.invalid',password='NewCreatorFixture2026';
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin)return route.continue();
   if(url.origin==='https://sdk.monnify.com'){
    const tx=transactions.get(url.pathname.split('/').at(-1));assert(tx);
    const cb=new URL(tx.redirectUrl);
    return route.fulfill({contentType:'text/html',body:'<a href="'+origin+cb.pathname+cb.search+'">Return from test checkout</a>'});
   }
   return route.abort();
  });
  page=await context.newPage();page.setDefaultTimeout(25000);
  const errors=[],requests=[];
  page.on('pageerror',e=>{console.log('page error',e.message);errors.push(e.message)});
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  page.on('response',r=>{
   const path=new URL(r.url()).pathname;
   if(r.status()>=400&&/^\/api\/(music\/sonic|platform\/(payments|checkout|credits))/.test(path))errors.push([path,r.status()]);
  });
  const login=async (register,mail=email,resuming=false)=>{
   if(!resuming)await page.goto(origin+'/join?role=artist&mode='+(register?'register':'signin'));
   const form=page.locator('#auth-form');
   if(register){
    await form.locator('[name=name]').fill('New Test Creator');
    const country=form.locator('[name=country]');
    if(await country.evaluate(n=>n.tagName==='SELECT'))await country.selectOption({label:'Nigeria'});else await country.fill('Nigeria');
    await form.locator('[name=confirmPassword]').fill(password);
   }
   await form.locator('[name=email]').fill(mail);
   await form.locator('[name=password]').fill(password);
   await form.locator('button[type=submit],button:not([type])').last().click();
   await page.waitForURL(resuming?'**/studio?tab=music*':'**/workspace*');
   console.log('PASS mobile',register?'registration':'sign in');
  };
  const help=page.locator('#customer-support');
  const detail=help.locator('.guide-advice');
  const ask=async key=>{
   await help.locator('.support-launch').click();
   await help.locator('.guide-menu [data-topic="'+key+'"]').click();
   await detail.locator('a').first().waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  const follow=async path=>{
   const link=detail.locator('a[href="'+path+'"]');
   await link.click();await page.waitForURL(origin+path);
   await help.locator('.support-window').waitFor({state:'hidden'});
  };
  await page.goto(origin+'/');
  await page.locator('.create-pair').waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.locator('.create-pair a').nth(1).getAttribute('href'),'/studio/recording');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator('.create-pair a').first().click();
  await page.waitForURL('**/studio?tab=music');
  const guest=page.locator('#studio-form');
  await guest.locator('[value=instrumental]').check();
  await guest.locator('[name=instrumentalDescription]').fill('Upbeat bass and piano with brass');
  await guest.locator('[value=vocals]').check();
  await guest.locator('[name=title]').fill('Morning');
  await guest.locator('#studio-voice-choice').selectOption('female');
  const lyrics='Thank you for the joyful morning and for the promise of the day',style='Joyful gospel praise with acoustic guitar';
  await guest.locator('[name=lyrics]').fill(lyrics);
  await guest.locator('[name=style]').fill(style);
  await guest.locator('[type=submit]').click();
  await page.waitForURL('**/join?**');
  assert.equal(submissions,0);
  await login(true,email,true);
  await page.waitForSelector('#studio-top-up');
  assert.equal(await guest.locator('[name=lyrics]').inputValue(),lyrics);
  assert.equal(await guest.locator('#studio-voice-choice').inputValue(),'female');
  assert.equal(await guest.locator('[name=rights]').isChecked(),false);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('lae_guest_song_v1')),null);
  console.log('PASS mobile guest song through registration');

  await help.locator('.guide-welcome').waitFor();
  await help.getByText('Show Me How').click();
  await detail.locator('a[href="/credits"]').waitFor();
  assert.match(await detail.innerText(),/25 credits/);
  await follow('/studio?tab=music');
  await page.waitForSelector('#studio-form');
  await context.clearCookies();await login(false);
  await help.locator('.support-launch').waitFor();
  assert(!await help.locator('.guide-welcome').isVisible());
  console.log('PASS one-time first song prompt and direct Studio handoff');
  for(const [key,path,selector] of [
    ['voice','/studio?tab=voice','#studio-panel-voice'],
    ['upload','/workspace?tab=music&view=upload','#page a[href="/credits"]'],
    ['learn','/how-it-works','#page h1'],
    ['other','/faq','#page h1'],
    ['record','/studio/recording','#help']
  ]){
   await ask(key);await follow(path);await page.waitForSelector(selector);
   console.log('PASS guide link',key);
  }
  await page.goto(origin+'/workspace');
  await ask('credits');await follow('/credits');await page.waitForSelector('#credit-purchase');
  await ask('music');await follow('/studio?tab=music');await page.waitForSelector('#studio-form');
  await page.goto(origin+'/workspace');
  assert(!requests.some(p=>p.endsWith('/support/chat')));
  const customer=(await (await page.request.get(origin+'/api/platform/session')).json()).artist;
  assert(customer);assert.equal(customer.email,email);
  const balance=async()=>Number((await C.wallet(pool,customer.id)).available);
  assert.equal(await balance(),0);
  await page.click('#open-menu');await page.click('#sidebar a[href="/studio"]');
  const song=page.locator('#studio-form');
  await song.waitFor();
  assert.equal(await song.locator('[name=lyrics]').inputValue(),lyrics);
  assert.equal(await song.locator('[name=style]').inputValue(),style);
  assert(await song.locator('[type=submit]').isDisabled());
  const packages=async ()=>{
   await page.waitForSelector('#credit-purchase');
   assert(await page.locator('.credit-package').count()>=6);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  assert(await page.isVisible('#studio-top-up'));
  await ask('music');assert.match(await detail.innerText(),/need more available credits/);
  await follow('/credits');await packages();
  const initial=transactions.size;
  assert(!requests.some(p=>p.includes('/payments/checkouts/')||p.endsWith('/credits/purchase')));
  const start=async()=>{
   await page.click('[data-quantity="50"]');await page.click('#credit-purchase [type=submit]');
   await page.check('#credit-consent [name=validity]');await page.click('#credit-consent [type=submit]');
   await page.waitForURL('https://sdk.monnify.com/**');
   assert.equal(await balance(),0);
  };
  await start();
  const abandoned=latest,attempts=requests.filter(p=>p.includes('/payments/checkouts/')).length;
  await page.goto(origin+'/credits');await packages();
  await page.getByText('Purchase History',{exact:true}).click();
  await page.waitForSelector('.finance-back');
  await page.click('.finance-back');await packages();
  assert.equal(requests.filter(p=>p.includes('/payments/checkouts/')).length,attempts);
  await page.getByText('Check an earlier payment').click();
  await page.waitForSelector('#credit-payment-retry');
  await page.getByText('Back to credit packages').click();await packages();
  console.log('PASS abandoned checkout and return to packages');
  await start();
  assert.notEqual(abandoned.paymentReference,latest.paymentReference);
  assert.equal(transactions.size,initial+2);
  const callback=new URL(latest.redirectUrl);
  await page.getByText('Return from test checkout').click();
  await page.waitForSelector('#credit-payment-retry');
  assert.equal(await balance(),0);
  await ask('credits');await detail.locator('[data-topic=payment]').click();
  await detail.locator('a[href^="/credits?checkout="]').waitFor();
  assert.match(await detail.innerText(),/no confirmed payment/);
  await help.locator('.support-close').click();
  latest.paymentStatus='PAID';latest.amountPaid=latest.amount;
  await page.waitForURL('**/studio?tab=music',{timeout:50000});
  await song.waitFor();
  assert.equal(await balance(),50);
  await page.goto(origin+callback.pathname+callback.search);await page.waitForURL('**/studio?tab=music');await song.waitFor();
  assert.equal(await balance(),50);assert.equal(submissions,0);
  await ask('music');
  assert.match(await detail.innerText(),/50 available music credits/);
  assert.equal(await detail.locator('a[href="/credits"]').count(),0);
  await follow('/studio?tab=music');await song.waitFor();
  assert.equal(await song.locator('[name=lyrics]').inputValue(),lyrics);
  assert.equal(await song.locator('[name=style]').inputValue(),style);
  console.log('PASS automatic credit allocation, duplicate callback and draft recovery');
  if(await page.isVisible('#studio-agreement')){
   await page.check('#studio-agreement');await page.waitForSelector('#studio-agreement',{state:'detached'});
  }
  await song.locator('[name=rights]').check();
  await song.locator('[type=submit]').click();
  await page.waitForSelector('#new-generation',{timeout:17000});
  await page.getByLabel('Upload code for Our song').waitFor();
  assert.equal(submissions,1);
  assert.equal(await balance(),25);
  assert.equal((await pool.query("SELECT status FROM sonic_test_tasks WHERE creator_id=$1",[customer.id])).rows[0].status,'succeeded');
  await ask('music');await detail.locator('[data-topic=status]').click();
  await detail.getByText(/latest generation finished/).waitFor();
  await follow('/studio?tab=library&view=history');await page.waitForSelector('#studio-history [data-generation]');
  assert(!requests.some(p=>p.endsWith('/support/chat')));
  await ask('upload');await follow('/workspace?tab=music&view=upload');
  await page.waitForSelector('#upload-form');
  await ask('credits');await detail.locator('[data-topic=payment]').click();
  await detail.getByText(/most recent credit order.*marked paid/).waitFor();
  await follow('/credits?tab=history');await page.waitForSelector('.finance-back');
  for(const [profile,note] of [
    [{status:'ready',hasVoice:true},/saved voice is ready/],
    [{status:'submitting'},/not ready yet/],
    [{status:'failed',failure:{retry_allowed:false}},/needs a review/]
  ]){
   await page.route('**/api/voice/profile',r=>r.fulfill({json:profile}));
   await ask('voice');assert.match(await detail.innerText(),note);
   assert.doesNotMatch(await detail.innerText(),/Verify & Create Persona/);
   // Closing Help keeps the last topic. Return to the menu between profiles.
   await help.locator('.guide-home').click();
   await help.locator('.support-close').click();await page.unroute('**/api/voice/profile');
  }
  assert(!requests.some(p=>p.endsWith('/support/chat')));
  await context.clearCookies();
  await login(true,'new-creator-two@fixture.invalid');
  await help.getByText('Maybe Later').click();
  await page.reload();
  await help.locator('.support-launch').waitFor();
  await page.waitForSelector('.creator-dashboard');
  assert(!await help.locator('.guide-welcome').isVisible());
  assert.equal((await pool.query('SELECT 1 FROM support_welcomes WHERE creator_id IS NOT NULL')).rowCount,2);
  await ask('credits');assert.match(await detail.innerText(),/0 available music credits/);
  assert.deepEqual(errors,[]);
  console.log('PASS single generation, 25 remaining, no browser errors');
 }catch(e){
  if(page)console.log(new URL(page.url()).pathname,(await page.locator('#page').innerText({timeout:1000}).catch(()=>'' )).slice(-510));
  throw e;
 }finally{
  if(previousKey===undefined)delete process.env.MUSICAPI_API_KEY;else process.env.MUSICAPI_API_KEY=previousKey;
  media.createMediaDownloader=download;
  Object.assign(policy,savedPolicy);global.fetch=original;await browser?.close();if(server)await new Promise(r=>server.close(r));await pool.end();await control.query('DROP SCHEMA '+schema+' CASCADE');await control.end();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
