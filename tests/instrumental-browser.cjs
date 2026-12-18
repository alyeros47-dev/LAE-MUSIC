'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),AxeBuilder=require('@axe-core/playwright').default;
const {createServer}=require('../scripts/creator-inspection-server.cjs'),{launchBrowser}=require('./browser-engine.cjs');
const out=process.env.LAE_INSTRUMENTAL_ARTIFACTS||path.resolve('artifacts/instrumental');
(async()=>{
 fs.mkdirSync(out,{recursive:true});let server;
 const origin=process.env.LAE_INSTRUMENTAL_INSPECTION_URL||await(async()=>{server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+server.address().port;})();
 const browser=await launchBrowser();
 try{for(const width of [320,393,1440]){
  const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'}),page=await context.newPage(),writes=[],errors=[],external=[];
  await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin||['blob:','data:'].includes(u.protocol))return r.continue();external.push(u.origin);return r.abort();});
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST')writes.push({path:new URL(r.url()).pathname,body:r.postDataJSON()});});
  const music=page.locator('#studio-form');
  const choose=async value=>{await music.locator('[name=generationMode][value='+value+']').check();};
  await page.goto(origin+'/inspection?role=artist&next=studio');await page.getByRole('tab',{name:'Music',exact:true}).click();
  await music.locator('[name=title]').fill('My vocal worship draft');await music.locator('[name=lyrics]').fill('These are my original words of worship, hope and gratitude for Your faithful love.');await music.locator('[name=style]').fill('Warm Gospel piano and gentle percussion with a complete ending.');await page.locator('#studio-voice-choice').selectOption('persona');
  await choose('instrumental');await music.locator('[name=title]').fill('Prayer piano instrumental');
  const description='Peaceful Gospel prayer piano, 70 BPM, warm pads, soft strings, gentle rhythm, reflective atmosphere and a complete resolved ending.';
  await music.locator('[name=instrumentalDescription]').fill(description);await music.locator('[name=duration]').selectOption('4 minutes');
  assert.equal(await music.locator('[name=lyrics]').isVisible(),false);assert.equal(await page.locator('#studio-voice-choice').isVisible(),false);assert.equal(await page.locator('#studio-persona').isVisible(),false);assert.equal(await music.locator('[name=musicDnaLanguages]').isVisible(),false);
  assert.equal(await music.locator('[name=lyrics]').isDisabled(),true);assert.equal(await music.locator('[name=lyrics]').evaluate(n=>n.required),false);
  assert.equal(await music.locator('[name=instrumentalDescription]').getAttribute('maxlength'),'350');
  await music.getByRole('button',{name:'Generate Instrumental · 25 credits',exact:true}).click();assert.equal(writes.length,0);assert(await music.locator('[name=rights]').evaluate(n=>!n.validity.valid));
  await choose('vocals');assert((await music.locator('[name=lyrics]').inputValue()).startsWith('These are my original'));assert.equal(await page.locator('#studio-voice-choice').inputValue(),'persona');await music.locator('[name=rights]').check();await music.getByRole('button',{name:'Generate Music · 25 credits',exact:true}).click();await page.getByText('Select your ready persona, or explicitly choose a generic voice. Nothing was sent.',{exact:true}).waitFor();assert.equal(writes.length,0);
  await choose('instrumental');assert.equal(await music.locator('[name=instrumentalDescription]').inputValue(),description);
  await page.reload();await page.locator('#studio-panel-music').waitFor();assert.equal(await music.locator('[name=generationMode]:checked').inputValue(),'instrumental');assert.equal(await music.locator('[name=instrumentalDescription]').inputValue(),description);assert.equal(await music.locator('[name=rights]').isChecked(),false);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.locator('#toast').waitFor({state:'hidden'});await page.screenshot({path:out+'/instrumental-'+width+'.png',fullPage:true});assert.deepEqual((await new AxeBuilder({page}).analyze()).violations,[]);
  const lyricsBefore=await(await context.request.get(origin+'/api/generation/wallet')).json();
  const before=await(await context.request.get(origin+'/api/platform/credits')).json();
  await music.locator('[name=rights]').check();await music.getByRole('button',{name:'Generate Instrumental · 25 credits',exact:true}).click();await page.locator('#generation-result audio').waitFor();await page.locator('[aria-label^="Upload code for"]').waitFor();await page.waitForFunction(()=>document.querySelector('#studio-music-balance').textContent.includes('150 credits'));
  const instrument=writes.find(x=>x.path==='/api/music/sonic/create').body;assert.equal(instrument.generationMode,'instrumental');assert.equal(instrument.style,description);assert.equal(instrument.duration,240);assert.equal(instrument.rightsConfirmed,true);for(const key of ['lyrics','useVoice','voice','persona_id','language'])assert(!Object.hasOwn(instrument,key));
  assert.equal(writes.filter(x=>x.path==='/api/music/lyrics-generate').length,0);
  await page.locator('#generation-result audio').evaluate(async n=>{n.muted=true;await n.play();});await page.waitForFunction(()=>document.querySelector('#generation-result audio').currentTime>.1);
  const downloaded=page.waitForEvent('download');await page.getByRole('link',{name:'Download my MP3 ↓',exact:true}).click();const download=await downloaded;await download.saveAs(out+'/instrumental-'+width+'.mp3');assert.deepEqual(fs.readFileSync(out+'/instrumental-'+width+'.mp3'),fs.readFileSync('tests/fixtures/offline-tone.mp3'));
  const after=await(await context.request.get(origin+'/api/platform/credits')).json();assert.equal(before.wallet.available-after.wallet.available,25);
  const createCount=writes.filter(x=>x.path==='/api/music/sonic/create').length;await music.getByRole('button',{name:'Generate Instrumental · 25 credits',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#studio-form [type=submit]').disabled);assert.equal(writes.filter(x=>x.path==='/api/music/sonic/create').length,createCount+1);assert.equal((await(await context.request.get(origin+'/api/platform/credits')).json()).wallet.available,after.wallet.available);
  await choose('vocals');await page.locator('#studio-voice-choice').selectOption('female');await music.locator('[name=rights]').check();await music.getByRole('button',{name:'Generate Music · 25 credits',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#studio-music-balance').textContent.includes('125 credits'));
  const vocal=writes.filter(x=>x.path==='/api/music/sonic/create').at(-1).body;assert.equal(vocal.generationMode,undefined);assert.equal(vocal.useVoice,false);assert(vocal.lyrics.startsWith('These are my original'));assert(vocal.style.includes('generic female voice'));
  assert.equal((await(await context.request.get(origin+'/api/generation/wallet')).json()).credits,lyricsBefore.credits);
  await page.getByRole('tab',{name:'Library',exact:true}).click();await page.getByRole('button',{name:'Generation history',exact:true}).click();assert.equal(await page.locator('#studio-history [data-generation]').count(),2);
  // An explicit Lyrics transfer must return to vocal mode; the independent
  // instrumental brief survives that transfer and future tab switches.
  await page.getByRole('tab',{name:'Music',exact:true}).click();await choose('instrumental');await page.getByRole('tab',{name:'Lyrics',exact:true}).click();
  const lyricsForm=page.locator('#lyrics-studio-form');await lyricsForm.locator('[name=musicDnaGroup]').selectOption('gospel-g1');await lyricsForm.locator('[name=musicDnaStyle]').selectOption('G1-01');await lyricsForm.locator('[name=idea]').fill('A joyful original Gospel worship song about hope and gratitude.');
  await lyricsForm.getByRole('button',{name:'Generate Lyrics & Style · 1 credit',exact:true}).click();await page.locator('#lyrics-output').waitFor();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Transfer to Music Studio',exact:true}).click();await page.locator('#studio-panel-music').waitFor();assert.equal(await music.locator('[name=generationMode]:checked').inputValue(),'vocals');assert((await music.locator('[name=lyrics]').inputValue()).includes('Inspection simulation'));await choose('instrumental');assert.equal(await music.locator('[name=instrumentalDescription]').inputValue(),description);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await context.close();
  console.log('PASS '+width+': compact instrumental mode, hidden lyrics/voice/persona, preserved drafts, consent, 25-credit debit, replay without double spend, no lyrics charge, playback/download, automatic code, history and vocal regression. Synthetic provider/audio only.');
 }}finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
