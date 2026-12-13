'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {runtime}=require('./runtime.cjs'),{launchBrowser}=require('./browser-engine.cjs');
(async()=>{const app=await runtime(),browser=await launchBrowser(),folder=fs.mkdtempSync(path.join(os.tmpdir(),'lae-gallery-')),server=http.createServer(async(req,res)=>{const r=await app.request(req.url);res.writeHead(r.status,r.headers);res.end(r.body);});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
try{for(const width of [393,1440])for(const mode of ['invalidated-gallery-file','interrupted-artwork']){
 const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'}),page=await context.newPage(),writes=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 const audio=fs.readFileSync('tests/fixtures/offline-tone.mp3'),png=Buffer.alloc(128);Buffer.from('89504e470d0a1a0a','hex').copy(png);const coverPath=path.join(folder,'1000229174.png');fs.writeFileSync(coverPath,png);let starts=0,coverAttempts=0;
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,u=new URL(req.url()),send=(x,status=200)=>route.fulfill({status,json:x});if(req.method()!=='GET')writes.push({path:p,kind:u.searchParams.get('kind')});
  if(p==='/api/platform/session')return send({artist:{id:7,display_name:'Existing owner fixture'},listener:null,admin:false});
  if(p==='/api/platform/external-uploads')return send({active_subscription:null});
  if(p==='/api/artist/subscription')return send({artist_features_active:true,owner_unlimited:true,agreement_required:false});
  if(p==='/api/music/status')return send({uploadsEnabled:true});
  if(p==='/api/platform/creator-summary')return send({currencies:[]});
  if(p==='/api/platform/artist-overview')return send({tracks:[],activity:[],stats:{published:0,plays:0,followers:0}});
  if(p==='/api/music/upload/start'){starts++;const b=req.postDataJSON();assert.equal(b.uploadCode,'');assert.match(b.audioSha256,/^[a-f0-9]{64}$/);assert.equal(b.audioBytes,audio.length);return send({id:34,resumed:starts>1,audio_already_stored:starts>1},201);}
  if(p==='/api/music/upload/file'){
   if(u.searchParams.get('kind')==='audio'){assert.deepEqual(req.postDataBuffer(),audio);if(mode==='invalidated-gallery-file')fs.writeFileSync(coverPath,Buffer.alloc(190,9));return send({ok:true});}
   coverAttempts++;assert.deepEqual(req.postDataBuffer(),png,'artwork must use original selected bytes even after its gallery backing file changes');
   if(mode==='interrupted-artwork'&&coverAttempts===1)return route.abort('failed');return send({ok:true});
  }
  if(p==='/api/music/upload/finish'){assert.equal(req.postDataJSON().id,34);return send({ok:true,status:'published'});}
  if(p==='/api/platform/social/providers')return send({providers:[]});
  if(p==='/api/support/config')return send({available:false,greeting:'Fixture',suggestions:[]});
  const r=await app.request(req.url().slice(origin.length));return route.fulfill({status:r.status,headers:r.headers,body:r.body});
 });
 await page.goto(origin+'/workspace?tab=music&view=upload');await page.locator('#upload-form').waitFor();await page.locator('[name=title]').fill('Dá Mi Padà (Restore Me)');await page.locator('[name=genre]').fill('Gospel Worship');
 await page.locator('[name=audio]').setInputFiles({name:'Dá Mi Padà (Restore Me) (1).mp3',mimeType:'audio/mpeg',buffer:audio});await page.locator('[name=cover]').setInputFiles(coverPath);await page.locator('[name=rights]').check();
 const publish=page.getByRole('button',{name:'Upload & publish',exact:true});await publish.click();
 if(mode==='interrupted-artwork'){await page.getByText('The artwork upload was interrupted. Your draft is saved. Retry Upload & publish with the same files.',{exact:true}).waitFor();assert(await publish.isEnabled());assert.equal(writes.filter(w=>w.path==='/api/music/upload/finish').length,0);await publish.click();}
 await page.getByRole('heading',{name:'Published songs & uploads',exact:true}).waitFor();assert.equal(starts,mode==='interrupted-artwork'?2:1);assert.equal(writes.filter(w=>w.kind==='audio').length,1,'retry must reuse checksum-verified saved audio');assert.equal(writes.filter(w=>w.path==='/api/music/upload/finish').length,1);assert(!writes.some(w=>/generation|sonic|payments|purchases/.test(w.path)));assert.deepEqual(errors,[]);await context.close();console.log('PASS '+width+' '+mode+': original gallery bytes retained, owner access preserved, one saved audio and publication, no payments/generation.');
}}finally{await browser.close();await new Promise(r=>server.close(r));fs.rmSync(folder,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
