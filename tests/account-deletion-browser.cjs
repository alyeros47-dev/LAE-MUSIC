'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),AxeBuilder=require('@axe-core/playwright').default;
const {runtime}=require('./runtime.cjs'),{launchBrowser}=require('./browser-engine.cjs');
(async()=>{
 const app=await runtime(),server=http.createServer(async(req,res)=>{const r=await app.request(req.url,{method:req.method});res.writeHead(r.status,r.headers);res.end(r.body);});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await launchBrowser();for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:1000}}),page=await ctx.newPage(),errors=[],writes=[];let confirms=0;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>{const r=route.request(),p=new URL(r.url()).pathname,send=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
   if(p.startsWith('/api/platform/account-deletion/')){writes.push(p);const body=r.postDataJSON();if(p.endsWith('/request')){assert.equal(body.email,'owned@fixture.invalid');return send({message:'If an account matches, we will email a deletion confirmation link. Nothing is deleted until you confirm.'});}assert.equal(body.token,'a'.repeat(64));if(p.endsWith('/preview'))return send({roles:['listener','artist']});if(p.endsWith('/confirm')){assert.equal(body.confirm,true);confirms++;return send({message:'Your account access and active personal data have been deleted.',reference:'fixture-reference',roles:['listener','artist'],members:[]});}}
   if(['/api/platform/business','/api/platform/financial-policy','/api/plans','/api/platform/currencies','/api/platform/premium/plans'].includes(p))return route.continue();
   return send(p==='/api/platform/session'?{artist:null,listener:null,admin:false}:{});
  });
  await page.goto(origin+'/delete-account');await page.getByRole('heading',{name:'Delete your LAE-MUSIC account',exact:true}).waitFor();
  await page.getByLabel('Email address',{exact:true}).fill('owned@fixture.invalid');await page.getByRole('button',{name:'Email my confirmation link'}).click();await page.getByRole('status').filter({hasText:'If an account matches'}).waitFor();assert.equal(confirms,0);
  assert.deepEqual((await new AxeBuilder({page}).analyze()).violations.map(x=>x.id),[]);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.goto(origin+'/delete-account#token='+'a'.repeat(64)+'&role=listener');await page.locator('#deletion-confirm').waitFor({state:'visible'});assert.equal(new URL(page.url()).hash,'');assert.equal(confirms,0,'Opening a link cannot delete');
  await page.getByRole('button',{name:'Permanently delete my account'}).click();assert.equal(confirms,0,'Explicit checkbox consent required');await page.locator('#deletion-accept').check();await page.getByRole('button',{name:'Permanently delete my account'}).click();await page.getByRole('status').filter({hasText:'fixture-reference'}).waitFor();assert.equal(confirms,1);assert.equal(await page.locator('#deletion-confirm').isVisible(),false);assert.deepEqual(errors,[]);assert(writes.every(p=>p.startsWith('/api/platform/account-deletion/')));await ctx.close();
  console.log('Account deletion browser passed at '+width+': accessible form, email request, token removed from address, explicit confirmation, no automatic deletion or unrelated writes.');
 }}finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
