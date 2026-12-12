'use strict';
// Real frontend, mocked identities/receipts, no gateway or provider consumption.
const assert=require('node:assert/strict'),http=require('node:http');
const AxeBuilder=require('@axe-core/playwright').default;
const {runtime}=require('./runtime.cjs'),{launchBrowser}=require('./browser-engine.cjs');
(async()=>{
 const app=await runtime(),browser=await launchBrowser();
 const server=http.createServer(async(req,res)=>{const r=await app.request(req.url);res.writeHead(r.status,r.headers);res.end(r.body);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:1100},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],writes=[];
  let identity='guest',eligible=false,registered=false,activated=false,milestonesAvailable=true;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname,send=x=>route.fulfill({contentType:'application/json',body:JSON.stringify(x)});
   if(!['GET','HEAD'].includes(req.method())){writes.push(p);assert(['/api/platform/partners/activate','/api/platform/partners/participation'].includes(p));assert.equal(req.postDataJSON().participating,true);assert(req.headers()['idempotency-key']);registered=true;if(p.endsWith('/activate'))activated=true;return send({ok:true,artist_id:7});}
   if(p==='/api/platform/session')return send({artist:identity==='artist'||activated?{id:7,display_name:'Fixture Partner'}:null,listener:identity==='listener'?{id:8,display_name:'Fixture Listener'}:null,admin:false});
   if(p==='/api/platform/dashboard/affiliate')return send(require('./affiliate-dashboard-fixture.cjs').fixture({registered,qualified:eligible,identity:identity==='artist'||activated?'7':null,milestones:milestonesAvailable?{total_indirect_downlines:10000,indirect_premium_listeners:6000,verified_indirect_paying_creators:4000,progress:{stage:2,count:3000,target:10000,reward_minor:900000,complete:false},rewards:[{stage:1,amount_minor:90000,review_required:false}],rewards_earned_minor:90000}:{unavailable:true}}));
   if(p==='/api/platform/partners/eligibility')return send({eligible:eligible&&registered,qualified:eligible,registered,eligibility_expires:false,qualifying_purchase:eligible?{expires_at:null}:null});
   if(p==='/api/platform/partners/creator-milestones'&&!milestonesAvailable)return send({});
   if(p==='/api/platform/partners/creator-milestones')return send({total_indirect_downlines:10000,indirect_premium_listeners:6000,verified_indirect_paying_creators:4000,progress:{stage:2,count:3000,target:10000,reward_minor:900000,complete:false},rewards:[{stage:1,amount_minor:90000,review_required:false}],rewards_earned_minor:90000});
   if(p==='/api/platform/partners/accounting')return send(require('./partner-accounting-browser-fixture.cjs').fixture());
   if(p==='/api/affiliate/product-links')return send({links:{premium:origin+'/premium?plan=quarterly&ref=7',starter:origin+'/start?ref=7&product=starter'}});
   if(p==='/api/affiliate/earnings')return send({totals:[],history:[]});
   if(p==='/api/platform/partners-overview')return send({stats:{},monthly:[]});
   if(p==='/api/platform/affiliate-premium')return send({commissions:[],notice:'Historical and earned records retained.'});
   if(p==='/api/platform/partners/pending-purchases')return send({purchases:[],policy:require('../lib/affiliate-framework').disclosure()});
   if(p==='/api/platform/capabilities')return send({affiliate_allocations_pending:true});
   if(p==='/api/platform/social/providers')return send({providers:[]});
   if(p==='/api/platform/currencies'||p==='/api/platform/pricing')return route.continue();
   return send({});
  });
  await page.goto(origin+'/partners');await page.getByRole('heading',{name:'Affiliate Dashboard',exact:true}).waitFor();await page.getByRole('link',{name:'Create a free affiliate account',exact:true}).click();await page.getByRole('heading',{name:'Create your account.',exact:true}).waitFor();assert(await page.getByLabel('Confirm password',{exact:true}).isVisible());
  identity='artist';await page.goto(origin+'/partners');await page.locator('#affiliate-opt-in').waitFor();assert.equal(await page.getByRole('checkbox').isChecked(),false);await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Activate registration',exact:true}).click();await page.getByText('Awaiting qualifying purchase',{exact:true}).waitFor();assert.equal(await page.getByRole('link',{name:'Withdrawals & statements',exact:true}).count(),0);
  identity='listener';activated=false;eligible=true;registered=false;await page.goto(origin+'/partners?role=listener');await page.locator('#affiliate-opt-in').waitFor();await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Activate registration',exact:true}).click();await page.getByRole('button',{name:'Copy Referral Link',exact:true}).waitFor();await page.getByText('Creator reward progress',{exact:true}).click();await page.getByRole('heading',{name:'Creator milestones',exact:true}).waitFor();assert(await page.getByText('Milestone 2: 3000 / 10000 creators',{exact:false}).isVisible());assert(await page.getByText('Earlier commission reference records',{exact:true}).isVisible());assert.deepEqual(writes,['/api/platform/partners/participation','/api/platform/partners/activate']);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual((await new AxeBuilder({page}).analyze()).violations,[]);
  milestonesAvailable=false;await page.reload();await page.getByRole('button',{name:'Copy Referral Link',exact:true}).waitFor();await page.getByText('Creator reward progress',{exact:true}).click();assert(await page.getByText('Creator progress could not be loaded. Please refresh.',{exact:true}).isVisible());assert(await page.getByRole('button',{name:'Copy Referral Link',exact:true}).isVisible());
  assert.deepEqual(errors,[]);await context.close();
  console.log('Free voluntary opt-in, purchase qualification, approved Premium sharing and same-email access passed at '+width);
 }}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
