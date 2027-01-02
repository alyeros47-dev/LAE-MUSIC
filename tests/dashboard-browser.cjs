'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),AxeBuilder=require('@axe-core/playwright').default;
const {launchBrowser}=require('./browser-engine.cjs'),{createServer}=require('../scripts/creator-inspection-server.cjs');
const output=process.env.LAE_DASHBOARD_ARTIFACTS||'/tmp/lae-dashboard-screenshots';
(async()=>{fs.mkdirSync(output,{recursive:true});const server=createServer({prepaid:false});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await launchBrowser();
 try{for(const width of [393,1440]){
  const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],failed=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',r=>{if(r.status()>=400&&!r.url().includes('/api/platform/public-page'))failed.push([r.status(),new URL(r.url()).pathname]);});
  await context.route('**/api/music/tracks/71/play',route=>route.request().method()==='POST'?route.fulfill({json:{ok:true}}):route.continue());
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  const check=async()=>{await page.locator('.skeleton-page').waitFor({state:'detached'});assert(!/This page is taking a moment|Sign in to continue|\bNaN\b|\bundefined\b/.test(await page.locator('#page').innerText()));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow at '+page.url());};
  await page.goto(origin+'/inspection?role=artist');await page.locator('.dashboard-stats').waitFor();await check();
  assert.equal(await page.locator('.creator-nav a').count(),8);assert.equal(await page.locator('.dashboard-stats .dashboard-stat').count(),4);assert.equal(await page.locator('#page h1').count(),1);
  assert.equal(await page.locator('#header-signin').getAttribute('href'),'/workspace');
  assert(!/Make your next move|Your music\. Your audience|A space of your own|Open your workspace/.test(await page.locator('#page').innerText()));
  assert((await page.locator('.dashboard-stats').innerText()).includes('$12.50'));
  assert.deepEqual((await new AxeBuilder({page}).analyze()).violations,[]);await page.screenshot({path:output+'/creator-overview-'+width+'.png',fullPage:true});
  await context.route('**/api/platform/artist-overview',async r=>{const response=await r.fetch(),data=await response.json();data.tracks.push({id:'72',title:'Private pending upload',artist_id:'7',genre:'Gospel',status:'pending_upload',plays:0});return r.fulfill({json:data});});await page.reload();await page.locator('.dashboard-stats').waitFor();
  await page.locator('[data-dashboard-play]').click();await page.waitForFunction(()=>document.querySelector('#audio').currentTime>0.1);assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('lae_playback_v2')).tracks.every(t=>String(t.id)!=='72')),'draft uploads must never enter the playback queue');await context.unroute('**/api/platform/artist-overview');await page.evaluate(()=>{window.__inspectionAudio=document.querySelector('#audio');window.__inspectionSource=window.__inspectionAudio.src;});
  if(width<700){assert((await page.locator('#player').boundingBox()).height<=90);await page.locator('#player-art-button').click();await page.locator('#expanded-player[open]').waitFor();await page.locator('#expanded-player [data-close]').click();}
  for(const section of ['music','analytics','earnings','affiliate','growth','subscription','settings','overview']){
    if(width<700)await page.locator('[data-creator-menu]').click();
    await page.locator('.creator-nav a').filter({hasText:new RegExp('^'+({'music':'My Music','analytics':'Analytics','earnings':'Earnings & Withdrawals','affiliate':'Affiliate Dashboard','growth':'Creator Growth','subscription':'Subscription & Purchases','settings':'Account Settings','overview':'Overview'}[section])+'$')}).click();await check();
    assert(await page.evaluate(()=>window.__inspectionAudio===document.querySelector('#audio')&&document.querySelector('#audio').src===window.__inspectionSource),'player remounted at '+section);if(section==='settings')await page.locator('.artist-back').click();
  }
  const details=['music&view=drafts','music&view=external','music&view=comments','music&view=upload','earnings&view=withdrawals','growth&view=opportunities','subscription&view=packages','subscription&view=purchases','settings&view=account','settings&view=security','settings&view=roles','settings&view=preferences','notifications'];
  for(const section of details){await page.goto(origin+'/workspace?tab='+section);await check();}
  await page.goto(origin+'/workspace?tab=catalog');await page.locator('.compact-catalog,.creator-content .song-row').first().waitFor();assert(new URL(page.url()).searchParams.get('tab')==='music');
  await page.goto(origin+'/account?tab=roles&role=artist&return=premium&plan=quarterly&ref=824');await page.locator('#account-roles-form').waitFor();for(const [key,value] of [['return','premium'],['plan','quarterly'],['ref','824']])assert.equal(new URL(page.url()).searchParams.get(key),value,'role linking must retain purchase/referral context');
  await page.goto(origin+'/account?role=artist');await page.locator('.dashboard-stats').waitFor();assert.equal(new URL(page.url()).pathname,'/workspace');
  if(width<700)await page.locator('#open-menu').click();await page.locator('.account-link').click();await page.locator('#password-form').waitFor();await page.goBack();await page.locator('.dashboard-stats').waitFor();assert.equal(new URL(page.url()).pathname,'/workspace','Back must leave settings, without an account redirect loop');
  await page.getByRole('link',{name:'AI Music Generation',exact:true}).click();await page.locator('#studio-form').waitFor();assert.equal(new URL(page.url()).pathname,'/studio');assert(await page.locator('#music-studio-form').count()||await page.locator('#page textarea[name=lyrics]').count());
  for(const persona of ['affiliate','inactive-affiliate','paused-affiliate']){
   await page.goto(origin+'/inspection?role='+persona);await page.locator('.dashboard-stats').waitFor();if(width<700)await page.locator('[data-creator-menu]').click();await page.locator('.creator-nav a').filter({hasText:'Affiliate Dashboard'}).click();await page.locator('#affiliate-copy').waitFor();await check();
   await page.locator('#affiliate-copy').click();await page.waitForFunction(()=>document.querySelector('#affiliate-share-status').textContent.includes('copied'));assert.match(await page.locator('#affiliate-share-status').innerText(),/copied/);
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://lae-music-dashboard-inspection.onrender.com/join?ref=7');
   if(persona==='paused-affiliate'){assert(await page.getByText('Programme paused',{exact:true}).isVisible());assert.equal(await page.locator('#affiliate-opt-in').count(),0);}
   if(persona==='affiliate')await page.screenshot({path:output+'/affiliate-'+width+'.png',fullPage:true});
  }
  for(const persona of ['listener','premium','listener-affiliate']){
   await page.goto(origin+'/inspection?role='+persona);await page.getByRole('heading',{name:'My Music',exact:true}).waitFor();await check();assert.equal(await page.locator('#header-signin').getAttribute('href'),'/library');
   await page.screenshot({path:output+'/'+persona+'-'+width+'.png',fullPage:true});
   await page.locator('.listener-nav a').filter({hasText:'Premium'}).click();await page.getByRole('heading',{name:'A little more music. A direct connection.',exact:true}).waitFor();await check();await page.goto(origin+'/library');await page.locator('.listener-nav').waitFor();
   await page.locator('.listener-nav a').filter({hasText:'Affiliate Dashboard'}).click();await page.locator('.affiliate-link-panel').waitFor();await check();assert.equal(await page.locator('#affiliate-share-link').count(),persona==='listener-affiliate'?1:0,'only an explicitly connected affiliate has a link');if(persona==='listener-affiliate'){await page.getByRole('link',{name:'Withdrawals & statements',exact:true}).click();await page.locator('#affiliate-withdraw').waitFor();await check();}
   await page.locator('.listener-nav a').filter({hasText:'Account Settings'}).click();await page.locator('#listener-profile-form').waitFor();await check();
   await page.goto(origin+'/account?role=listener');await page.getByRole('heading',{name:'My Music',exact:true}).waitFor();assert.equal(new URL(page.url()).pathname,'/library');
  }
  await page.goto(origin+'/inspection?role=visitor');await page.locator('.skeleton-page').waitFor({state:'detached'});assert.equal(await page.locator('#header-signin').getAttribute('href'),'/join');await page.locator('#header-signin').click();await page.locator('#page input[type=password]').first().waitFor();
  for(const path of ['/about','/how-it-works','/publishing-policy','/faq','/privacy','/terms','/contact']){await page.goto(origin+path);await page.locator('#page h1').waitFor();assert(!/Information unavailable/.test(await page.locator('#page').innerText()));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);await context.close();console.log('PASS '+width+': visitor, free/Premium listeners, creator, active/inactive/paused affiliates; canonical routes, settings, Studio/upload, real rendered values, referral copy, responsive layout and persistent expandable mini-player.');
 }}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
