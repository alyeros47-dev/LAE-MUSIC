// Local server only. No external requests, recordings or payment credentials.
'use strict';
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const {handle}=require('../lib/recording-studio');
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const member=req.headers.cookie==='test=pro',grant=req.headers.cookie==='test=grant';
 const pool={query:async()=>({rows:grant?[{expires_at:null,complimentary:true}]:member?[{expires_at:new Date(Date.now()+86400000)}]:[]})};
 if(!await handle(req,res,url,{pool,me:async()=>({id:1}),json}))json(res,404,{error:'Unavailable'});
});
async function main(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.LAE_CHROMIUM_PATH||undefined,
   args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--disable-dev-shm-usage']});
 try{
 for(const width of [360,1280]){
  const p=await browser.newPage({viewport:{width,height:850},isMobile:width<600,hasTouch:width<600});
  const errors=[];p.setDefaultTimeout(18000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.context().route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const go=path=>p.goto(origin+path);
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url());
  const click=id=>p.click('#'+id);
  for(const [name,n] of [['basic',5],['professional',11]]){
    await go('/studio/how-to/'+name);await fit();
    assert.equal(await p.locator('section').count(),n);
    assert(await p.evaluate(async()=>{const images=[...document.images];await Promise.all(images.map(i=>{i.loading='eager';return i.decode();}));return images.length>2&&images.every(i=>i.naturalWidth>0);}));
    await fit();
  }
  await go('/studio/stems');assert(await p.isVisible('#stem-notice'));assert(!await p.isVisible('#stem-run'));
  await go('/studio/recording?mode=pro');assert.equal(p.url(),origin+'/studio/upgrade');
  for(const [id,mode] of [["register","register"],["login","signin"]])assert.equal(await p.getAttribute("#"+id,"href"),"/join?role=artist&mode="+mode+"&return=recording");
  assert.equal((await p.request.get(origin+'/web/pro.js')).status(),403);
  assert.equal((await p.request.get(origin+'/web/sounds/bank.json')).status(),403);
  let paid=false,starts=0;
  const id='12345678-1234-4567-8345-123456789012';
  const c={id,order_kind:'recording_month',status:'paid'};
  await p.route('**/api/platform/**',async r=>{
    const url=new URL(r.request().url()).pathname.slice('/api/platform/'.length);
    const send=json=>r.fulfill({json});
    if(url==='payments/capabilities')return send({enabled:true,mode:'live',providers:[{id:'monnify',currencies:['NGN']}]});
    if(url==='purchases')return send({order:{id}});
    if(url==='payments/checkouts')return send({checkouts:[]});
    if(url==='payments/quote')return send({quote:{id,base_currency:'USD',base_minor:200,charge_currency:'NGN',charge_minor:300000}});
    if(url==='checkout'){starts++;return send({checkout:c});}
    if(url==='payments/checkouts/'+id){
      paid=true;await p.context().addCookies([{name:'test',value:'pro',url:origin}]);return send({checkout:c});
    }
    errors.push(url);return r.abort();
  });
  await click('action');await p.waitForFunction(()=>document.querySelector('#action').textContent.includes('3,000'));assert.equal(starts,0);
  await click('action');await p.waitForSelector('#open:visible');assert(paid);assert.equal(starts,1);
  await p.context().clearCookies();
  await p.context().addCookies([{name:'test',value:'grant',url:origin}]);
  await go('/studio/upgrade');
  await p.waitForSelector('#m-add:enabled');assert.equal(p.url(),origin+'/studio/recording?mode=pro');await fit();
  assert.equal((await (await p.request.get(origin+'/api/recording/session')).json()).complimentary,true);
  assert.equal((await p.request.get(origin+'/web/sounds/bank.json')).status(),200);
  assert.equal(starts,1,'complimentary access never starts a payment');
  await p.context().clearCookies();
  await go('/studio/recording');await fit();
  assert(!await p.isVisible('#enhanced'));assert(!await p.isVisible('#master'));
  async function help(name){
    const [tab]=await Promise.all([p.waitForEvent('popup'),click('help')]);
    await tab.waitForLoadState();assert.equal(tab.url(),origin+'/studio/how-to/'+name);await tab.close();await p.bringToFront();
  }
  await help('basic');
  await click('demo');await p.check('#voice-consent');await click('record');
  await p.waitForSelector('#meter:visible');await p.waitForTimeout(1800);await click('stop');
  await p.waitForSelector('#save-mix:enabled');await click('preview');await p.waitForSelector('#preview.playing');await click('stop-all');
  const [d]=await Promise.all([p.waitForEvent('download'),click('save-mix')]);
  const bytes=require('node:fs').readFileSync(await d.path());
  assert.equal(bytes.toString('ascii',0,4),'RIFF');assert(bytes.length>100000);assert.equal(bytes.readUInt16LE(22),2);
  await p.context().addCookies([{name:'test',value:'pro',url:origin}]);
  // Observe real audio at the speaker bus during a microphone overdub.
  await p.addInitScript(()=>{
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(node,...args){
      if(node===this.context.destination&&this instanceof GainNode){
        window.monitor=this.context.createAnalyser();
        connect.call(this,window.monitor);
      }
      return connect.call(this,node,...args);
    };
  });
  await go('/studio/recording?mode=pro');await p.waitForSelector('#m-add:enabled');await help('professional');
  await p.setInputFiles('#m-input',{name:'Practice.wav',mimeType:'audio/wav',buffer:bytes});
  await p.waitForSelector('.m-lane');await p.waitForSelector('#m-add:enabled');await fit();
  await p.selectOption('#m-role','Lead vocal');await click('m-add');await p.check('#m-permission');
  await p.locator('#m-seek').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input'));});
  await click('m-rec');await p.waitForSelector('.capturing');
  await p.waitForFunction(()=>{if(!window.monitor)return false;const a=new Float32Array(2048);window.monitor.getFloatTimeDomainData(a);return a.some(x=>Math.abs(x)>.003);});
  await p.waitForTimeout(1000);await click('m-stop');await p.waitForSelector('#m-export:enabled');
  assert.equal(await p.locator('.m-lane').count(),2);
  await p.click('[data-room=podcast]');await p.waitForSelector('#pod-consent:visible');await fit();
  assert.deepEqual(errors,[]);await p.context().close();console.log('PASS Studio release',width);
 }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
