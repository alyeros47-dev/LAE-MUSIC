'use strict';
// Actual package pages and pricing calculations, with isolated identity/rate fixtures.
// This journey never creates an order, account, checkout or provider request.
const assert=require('node:assert/strict'),http=require('node:http');
const {runtime}=require('./runtime.cjs'),{launchBrowser}=require('./browser-engine.cjs');
const {createExchangeRates}=require('../lib/exchange-rates');
(async()=>{
 const app=await runtime(),browser=await launchBrowser();let unavailable=false;
 const now=Date.now(),fx=createExchangeRates({now:()=>now,env:{},fetchImpl:async()=>new Response(JSON.stringify({result:'success',base_code:'USD',time_last_update_unix:Math.floor(now/1000),time_next_update_unix:Math.floor(now/1000)+86400,rates:{USD:1,NGN:1600,GHS:12,KES:130,GBP:.8}}))});
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://lae.test');
  if(url.pathname==='/api/platform/pricing'){
   const rates=unavailable?createExchangeRates({env:{FX_RATE_SOURCE:'disabled'}}):fx;
   const data=await rates.pricing(Object.fromEntries(url.searchParams));
   res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(data));return;
  }
  const r=await app.request(req.url);res.writeHead(r.status,r.headers);res.end(r.body);
 }catch(e){res.writeHead(500);res.end(e.message);}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{for(const width of [393,1440]){
  const context=await browser.newContext({viewport:{width,height:1000},locale:'en-NG'}),page=await context.newPage(),errors=[],writes=[];
  let launch=true,artist=false;
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(()=>{if(!localStorage.getItem('lae-display-currency'))localStorage.setItem('lae-display-currency',JSON.stringify({country:'NG',currency:'NGN'}));localStorage.setItem('lae_listening_preferences_v1',JSON.stringify({version:1,selections:[]}));});
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname,send=x=>route.fulfill({json:x});
   if(url.origin!==origin)return route.abort();
   if(!['GET','HEAD'].includes(req.method())){writes.push(p);return route.abort();}
   if(p==='/api/platform/session')return send({artist:artist?{id:7,email:'currency@fixture.invalid',display_name:'Currency Artist',country:'Nigeria'}:null,listener:null,admin:false,launch:{offer_enabled:launch,affiliate_enabled:true,promotion_enabled:true}});
   if(p==='/api/platform/capabilities')return send({database:true,payments:true,payment_mode:'live'});
   if(p==='/api/platform/payments/capabilities')return send({enabled:true,mode:'live',providers:[{id:'monnify',currencies:['NGN']}],manual_bank:{enabled:false}});
   if(p==='/api/platform/launch/status')return send({places_remaining:100});
   if(p==='/api/platform/social/providers')return send({providers:[]});
   return route.continue();
  });
  const prices=()=>page.locator('#page [data-price-key]');
  const change=async(country,currency)=>{await page.locator('#currency-trigger').click();await page.getByLabel('Your country',{exact:true}).selectOption(country);await page.getByRole('button',{name:'Use this currency',exact:true}).click();await page.waitForFunction(currency=>[...document.querySelectorAll('#page [data-price-key]')].every(n=>n.textContent.includes(currency)),currency);};
  await page.goto(origin+'/start');await page.getByRole('heading',{name:'Music Generation Pack · $6',exact:true}).waitFor();
  await page.getByText('≈ NGN 9,600.00',{exact:true}).waitFor();assert.equal(await prices().count(),1);
  await change('GH','GHS');assert.equal((await prices().innerText()).replace(/\s/g,' '),'≈ GHS 72.00');
  await page.reload();await page.getByText('≈ GHS 72.00',{exact:true}).waitFor();
  for(const [path,count]of [['/external-upload-packages',3],['/premium',6]]){
   await page.goto(origin+path);await page.waitForFunction(count=>document.querySelectorAll('#page [data-price-key]').length===count,count);
   await page.waitForFunction(()=>[...document.querySelectorAll('#page [data-price-key]')].every(n=>n.textContent.includes('GHS')));
   await change('NG','NGN');assert.equal(await prices().count(),count);
   assert((await prices().allTextContents()).every(s=>s.includes('NGN')));
   await change('GH','GHS');
  }
  launch=false;await page.goto(origin+'/start');await page.getByRole('heading',{name:'Choose your artist package.',exact:true}).waitFor();await change('NG','NGN');assert.deepEqual((await prices().allTextContents()).map(s=>s.replace(/\s/g,' ')),['≈ NGN 9,600.00','≈ NGN 16,000.00','≈ NGN 32,000.00']);
  launch=true;artist=true;await page.goto(origin+'/start');await page.locator('#buy-launch-pack').waitFor();await page.locator('#buy-launch-pack').click();await page.getByRole('heading',{name:'10 music generations',exact:true}).waitFor();await page.locator('#action-dialog [data-price-key]').getByText('≈ NGN 9,600.00',{exact:true}).waitFor();assert((await page.locator('#action-dialog').innerText()).includes('6.00'));await page.locator('#action-dialog button[aria-label="Close dialog"]').click();
  unavailable=true;await page.reload();await page.getByText('Local estimate unavailable · USD price applies',{exact:true}).waitFor();assert((await page.locator('#page').innerText()).includes('Music Generation Pack · $6'));unavailable=false;
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);await context.close();
  console.log('PASS package currency at '+width+': generation pack and purchase review, all annual/external/Premium plans, currency changes, persistence, honest outage; no purchase writes.');
 }}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
