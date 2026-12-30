'use strict';
const assert=require('node:assert/strict'),{createServer}=require('../scripts/creator-inspection-server.cjs'),{launchBrowser}=require('./browser-engine.cjs');
(async()=>{const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await launchBrowser(),id='c838492a-e980-4dc7-9227-bcb273bfb895',order='92600339-d126-47d6-8ae1-a56114d61cc6';
try{for(const width of [393,1440])for(const scenario of ['paid','verify-paid','pending','wrong-account','paid-without-lot','signed-out','expired','remembered']){
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),writes=[];
 await page.route('**/api/**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;if(req.method()!=='GET')writes.push(path);if(path==='/api/platform/payments/checkouts/'+id){if(scenario==='wrong-account')return route.fulfill({status:404,json:{error:'Your checkout reference was not found.'}});return route.fulfill({json:{checkout:{id,order_id:order,order_kind:'prepaid_generation_credits',status:['verify-paid','pending','expired'].includes(scenario)?'review':'paid'}}});}if(path.endsWith('/verify'))return route.fulfill({json:{checkout:{id,order_id:order,order_kind:'prepaid_generation_credits',status:['expired','pending'].includes(scenario)?'review':'paid',quote_current:scenario!=='expired'}}});if(path==='/api/platform/credits')return route.fulfill({json:{wallet:{available:50},purchases:scenario==='paid-without-lot'?[]:[{id:order,status:'paid',expires_at:'2099-01-01'}]}});if(path==='/api/artist/subscription')return route.fulfill({json:{prepaid_studio_access:true}});throw Error('Unexpected payment test request '+path);});
 await page.goto(origin+'/inspection.css');
 await page.evaluate(async({id,scenario})=>{
  document.body.innerHTML='<main id="result"></main>';window.active=true;window.destination=null;window.refreshed=0;window.notices=[];
  const mod=await import('/web/credit-payment-return.js'),api=async(path,method='GET')=>{const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},...(method==='POST'?{body:'{}'}:{})});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error),{status:r.status});return data;};
  const view={active:()=>window.active,set:html=>{document.getElementById('result').innerHTML=html;return true;}};
  if(scenario==='remembered')mod.rememberCreditCheckout({id},7);
  await mod.creditPaymentReturn(view,new URL(location.origin+'/credits'+(scenario==='remembered'?'':'?checkout='+id)),{api,e:x=>String(x).replaceAll('<','&lt;'),session:{artist:scenario==='signed-out'?null:{id:7}},navigate:url=>{window.destination=url;window.active=false;},refreshSession:async()=>{window.refreshed++;return true;},toast:x=>window.notices.push(x)});
 },{id,scenario});
 if(scenario==='remembered'){
  assert.equal(await page.evaluate(()=>window.destination),null);
  assert.equal(await page.locator('main').innerText(),'');
  assert.deepEqual(writes,[]);
 }else if(['paid','verify-paid'].includes(scenario)){assert.equal(await page.evaluate(()=>window.destination),'/studio?tab=music');assert.equal(await page.evaluate(()=>window.refreshed),1);}
 else {assert.equal(await page.evaluate(()=>window.destination),null);assert(!(await page.locator('main').innerText()).includes('Buy Credits'));if(scenario==='signed-out')assert(await page.getByRole('link',{name:'Sign in to my paid account'}).isVisible());if(scenario==='wrong-account')assert(await page.getByRole('heading',{name:'Use the account that paid.'}).isVisible());}
 if(scenario==='expired'){
  assert.match(await page.locator('main').innerText(),/checkout has expired/);
  assert.equal(await page.locator('a[data-nav]').getAttribute('href'),'/credits');
 }
 assert(writes.every(p=>p==='/api/platform/payments/checkouts/'+id+'/verify'));assert(writes.length<=1);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await context.close();console.log('PASS '+width+' '+scenario+': server-confirmed owned credits only; no new payment or generation.');
}}finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
