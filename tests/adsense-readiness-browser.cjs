'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
const AxeBuilder=require('@axe-core/playwright').default,{runtime}=require('./runtime.cjs'),{launchBrowser}=require('./browser-engine.cjs'),ads=require('../lib/adsense-readiness');
(async()=>{
 const disabled=await runtime(),enabled=await runtime({env:{LAE_ADSENSE_SCRIPT_ENABLED:'1'}});let verification=false;
 const server=http.createServer(async(req,res)=>{const r=await(verification?enabled:disabled).request(req.url,{method:req.method});res.writeHead(r.status,r.headers);res.end(r.body);});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;try{browser=await launchBrowser();}catch(error){await new Promise(r=>server.close(r));throw error;}
 const origin='http://127.0.0.1:'+server.address().port;
 try{for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[],writes=[];let googleLoads=0;
  page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>{window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.violatedDirective));});
  await page.route('https://pagead2.googlesyndication.com/**',route=>{googleLoads++;assert(route.request().url().includes(ads.PUBLISHER));return route.fulfill({contentType:'application/javascript',body:'/* Isolated verification fixture: no Google network requests or ads. */'});});
  await page.route('**/api/**',route=>{const req=route.request(),p=new URL(req.url()).pathname,send=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
   if(req.method()!=='GET'){writes.push(p);return send({});}
   if(['/api/platform/business','/api/platform/financial-policy','/api/plans','/api/platform/currencies','/api/platform/premium/plans'].includes(p))return route.continue();
   if(p==='/api/platform/session')return send({artist:null,listener:null,admin:false});if(p==='/api/platform/capabilities')return send({payments:false});if(p==='/api/platform/offline/capabilities')return send({enabled:false});return send({});
  });
  verification=false;await page.goto(origin+'/about');await page.getByRole('heading',{name:'About LAE-MUSIC',exact:true}).waitFor();await page.evaluate(()=>{window.__samePlayer=document.getElementById('audio');});
  for(const [name,heading,path] of [['Privacy Policy','Privacy Policy','/privacy'],['Terms of Service','Terms of Service','/terms'],['Contact us','Contact LAE-MUSIC','/contact']]){
   await page.locator('.site-footer').getByRole('link',{name,exact:true}).click();await page.getByRole('heading',{name:heading,exact:true}).waitFor();assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://lae-music.com'+path);assert(await page.evaluate(()=>window.__samePlayer===document.getElementById('audio')));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const audit=await new AxeBuilder({page}).analyze();assert.deepEqual(audit.violations.map(v=>v.id),[]);assert.equal(await page.locator('script[src*="adsbygoogle.js"]').count(),0);
  }
  assert.equal(googleLoads,0);assert.equal(await page.locator('a[href^="https://wa.me"]').count(),0);assert(await page.locator('.site-footer a[href="/privacy"]').evaluate(node=>parseFloat(getComputedStyle(node).fontSize)>=14&&node.getBoundingClientRect().height>=32));
  if(width===390){await page.getByRole('button',{name:'Open navigation',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Open navigation',exact:true}).getAttribute('aria-expanded'),'true');await page.getByRole('button',{name:'Close navigation',exact:true}).first().click();}
  await page.locator('.site-footer').getByRole('link',{name:'Privacy Policy',exact:true}).click();await page.getByRole('heading',{name:'Privacy Policy',exact:true}).waitFor();
  fs.mkdirSync('artifacts',{recursive:true});await page.screenshot({path:'artifacts/adsense-privacy-'+width+'.png',fullPage:true});
  verification=true;await page.goto(origin+'/about');await page.getByRole('heading',{name:'About LAE-MUSIC',exact:true}).waitFor();assert.equal(await page.locator('script[src*="adsbygoogle.js"]').count(),1);assert.equal(googleLoads,1);
  await page.locator('.site-footer').getByRole('link',{name:'Privacy Policy',exact:true}).click();await page.getByRole('heading',{name:'Privacy Policy',exact:true}).waitFor();assert.equal(googleLoads,1,'SPA navigation cannot duplicate the verification loader');
  assert.deepEqual(await page.evaluate(()=>window.__csp),[]);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  console.log('AdSense readiness browser passed at '+width+': legal navigation, preserved audio element, readable mobile footer, accessibility, no default ad traffic, one fixture loader and scoped CSP.');await ctx.close();
 }}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
