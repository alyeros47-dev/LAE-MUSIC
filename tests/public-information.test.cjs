'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const publicInfo=require('../lib/public-information'),{runtime}=require('./runtime.cjs');
const htmlWithoutScripts=s=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
const script=(html,id)=>JSON.parse(html.match(new RegExp('<script id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1]);
test('all public information is in the first HTML response without login, cookies, JavaScript or a database',async()=>{
 const app=await runtime(),titles=new Set();
 for(const path of publicInfo.PATHS){
  const r=await app.request(path);assert.equal(r.status,200,path);assert.match(r.headers['content-type'],/^text\/html/);assert.equal(r.headers['set-cookie'],undefined);assert.equal(r.headers['x-robots-tag'],undefined);
  const page=script(r.text,path==='/'?'public-catalog-data':'public-information-data');assert.equal(page.canonical,publicInfo.ORIGIN+path);assert.match(r.text,/<meta name="robots" content="index,follow">/);assert(r.text.includes('<title>'+page.title.replace(/&/g,'&amp;')+'</title>'));
  titles.add(page.title);if(path!=='/'){const visible=htmlWithoutScripts(r.text);assert.match(visible,/<h1>[^<]+<\/h1>/);assert(visible.includes('/affiliate-program'));assert(visible.includes('/how-it-works'));assert(visible.includes(page.html),'SSR keeps literal prices and complete public copy');assert(!/(NaN|undefined)/.test(visible));}
  const head=await app.request(path,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.body.length,0);
 }
 assert.equal(titles.size,publicInfo.PATHS.length);
});
test('public credit pricing describes the current model while existing memberships and listener subscriptions remain unchanged',()=>{
 const artist=publicInfo.page('/how-it-works').html,credits=publicInfo.page('/start').html,affiliate=publicInfo.page('/affiliate-program').html;
 for(const text of ['25 LAE-MUSIC credits','$0.75','$1.50','30 days','Beat / Instrumental','seven full UTC days','50%'])assert(artist.includes(text),text);
 for(const text of ['50 credits — $1.50','75 credits — $2.25','125 credits — $3.75','250 credits — $7.50','500 credits — $15.00','1,250 credits — $37.50'])assert(credits.includes(text),text);
 assert(!/Generation Pack|first 100|quarterly team|Founding Ambassador|15%/.test(credits+affiliate));
 const plans=require('../lib/publishing-policy').packages();assert.equal(plans.starter.studioGenerations,3);assert.equal(plans.growth.studioGenerations,6);assert.equal(plans.professional.studioGenerations,15);
 const pricing=require('../lib/premium-pricing').catalog();for(const p of pricing.plans)assert(publicInfo.page('/premium').html.includes('$'+(p.usd_minor/100).toFixed(2)+' for '+p.days));
});
test('existing publishing and full refund terms remain present and no unapproved extra-generation price is advertised',()=>{
 const policy=require('../lib/financial-policy').disclosure(),publishing=publicInfo.page('/publishing-policy').html;
 for(const key of ['complaints','royalties','artist','premium','studio','currency'])assert(publishing.includes(policy[key].replaceAll('an artist','a Creator').replaceAll('artist','Creator').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')));
 assert(publishing.includes('not automatically copyright-free'));assert(publishing.includes('one-use code'));assert(!/\$2(?:\.00)? per|\$1\.80 per|\$1\.50 per/.test(publicInfo.page('/start').html));
});
test('canonical aliases and tracking query strings do not create duplicate information pages or reflect user input',async()=>{
 const app=await runtime();for(const [path,canonical]of [['/about-us','/about'],['/business','/about'],['/get-started','/start']]){const r=await app.request(path+'?ref=99');assert.equal(script(r.text,'public-information-data').canonical,publicInfo.ORIGIN+canonical);}
 const r=await app.request('/affiliate-program?ref=%22%3E%3Cscript%3Eevil%3C/script%3E',{headers:{host:'evil.invalid','user-agent':'Googlebot'}});assert(!r.text.includes('evil.invalid'));assert(!r.text.includes('<script>evil'));assert.equal(script(r.text,'public-information-data').canonical,publicInfo.ORIGIN+'/affiliate-program');
 const regular=await app.request('/affiliate-program');assert.equal(r.text,regular.text,'same public HTML for crawlers and customers');
});
test('robots, sitemap and noindex rules cover canonical public pages without blocking required public rendering',async()=>{
 const app=await runtime(),sitemap=await app.request('/sitemap.xml'),robots=await app.request('/robots.txt');
 assert.equal(sitemap.status,200);assert.match(sitemap.headers['content-type'],/^application\/xml/);assert.match(robots.text,/Sitemap: https:\/\/lae-music.com\/sitemap.xml/);assert(!/Disallow: \/web\/|Disallow: \/api\/\s/.test(robots.text));
 const urls=[...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);assert.deepEqual(urls,[...publicInfo.PATHS,'/discover','/artists'].map(p=>publicInfo.ORIGIN+p));assert(!/partners|workspace|ref=|business<|about-us/.test(sitemap.text));
 for(const path of ['/account','/workspace','/studio','/partners','/pay','/admin/console'])assert.match((await app.request(path)).headers['x-robots-tag'],/noindex/);
 for(const path of ['/discover','/artists','/listen','/music','/music.html','/creator-agreement'])assert.equal((await app.request(path)).headers['x-robots-tag'],undefined,path);
 assert.equal((await app.request('/api/platform/business')).headers['x-robots-tag'],'noindex');assert.equal((await app.request('/api/platform/business?page=%2Faffiliate-program')).json().canonical,publicInfo.ORIGIN+'/affiliate-program');assert.equal((await app.request('/api/platform/business?page=%2Faccount')).status,404);
 for(const path of ['/robots.txt','/sitemap.xml']){assert.equal((await app.request(path,{method:'HEAD'})).body.length,0);assert.equal((await app.request(path,{method:'POST'})).status,405);}
});
test('structured data is accurate, readable, safely encoded and covered by exact CSP hashes',async()=>{
 const app=await runtime();for(const path of publicInfo.PATHS){const r=await app.request(path),data=script(r.text,'public-information-schema');assert.equal(data['@context'],'https://schema.org');assert.equal(data['@graph'][0]['@type'],'Organization');assert.equal(data['@graph'][0].name,'LAE-MUSIC');assert.equal(data['@graph'][1]['@type'],'WebSite');assert.equal(data['@graph'][2].url,publicInfo.ORIGIN+path);
 assert(!/reviewRating|aggregateRating|sameAs|telephone/.test(JSON.stringify(data)));assert(!r.headers['content-security-policy'].includes('unsafe-inline'));
 for(const id of ['public-information-schema','public-information-data']){const text=r.text.match(new RegExp('<script id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1],hash=crypto.createHash('sha256').update(text).digest('base64');assert(r.headers['content-security-policy'].includes("'sha256-"+hash+"'"));}
 }
});
test('review/staging copies remain noindex and existing business JSON and shell design stay intact',async()=>{
 const app=await runtime({env:{NODE_ENV:'staging'}}),r=await app.request('/about');assert.match(r.headers['x-robots-tag'],/noindex/);assert.equal(script(r.text,'public-information-data').robots,'noindex,follow');assert.match((await app.request('/robots.txt')).text,/Disallow: \/\n/);
 const live=await runtime(),business=(await live.request('/api/platform/business')).json();assert.deepEqual(business,require('../lib/publishing-policy').disclosure());
 const raw=fs.readFileSync('web/index.html','utf8'),rendered=publicInfo.renderShell(raw,new URL(publicInfo.ORIGIN+'/about'),{}).html;
 for(const selector of ['<aside class="sidebar"','<footer class="site-footer"','<audio id="audio"'])assert(rendered.includes(selector));
 assert.equal(rendered.match(/<aside[\s\S]*?<\/aside>/)[0],raw.match(/<aside[\s\S]*?<\/aside>/)[0]);assert.equal(rendered.match(/<footer[\s\S]*?<\/footer>/)[0],raw.match(/<footer[\s\S]*?<\/footer>/)[0]);
});
test('customer royalty and payout copy keeps eligibility and schedule without integration diagnostics or instant-payment promises',()=>{
 for(const path of ['/about','/start','/how-it-works','/affiliate-program','/faq','/terms']){
  const html=publicInfo.page(path).html;
  assert.doesNotMatch(html,/Bank payouts are not enabled|bank payouts are not connected|merchant approval|guaranteed payment for each play|income is not guaranteed|not guaranteed income/i,path);
  assert.doesNotMatch(html,/instant withdrawals|automatic bank payments|guaranteed earnings/i,path);
 }
 const royalties=publicInfo.page('/how-it-works').html;
 for(const text of ['verified, eligible streams','50%','seven full UTC days','verified, settled funds'])assert(royalties.includes(text),text);
 const payout=require('../lib/affiliate-payout-runtime').create({env:{NODE_ENV:'production'}}).capabilities();
 assert.equal(payout.transfers_enabled,false);assert.equal(payout.live_transfers_enabled,false);
 assert.equal(payout.withdrawal_fee_percent,3);assert.equal(payout.admin_review_required,true);
 assert.deepEqual(payout.minimums,{NGN:500000,USD:400});
 assert.doesNotMatch(payout.notice,/merchant approval|not enabled|not connected/i);
});

test('Creator onboarding and the royalty pool explain current benefits without changing the signed agreement',()=>{
 const guide=publicInfo.page('/how-it-works').html;
 assert.match(guide,/role=creator&amp;mode=register/);
 assert.match(guide,/five existing songs/);
 assert.match(guide,/one free generation/);
 assert.match(guide,/every 24 hours/);
 assert.match(guide,/href="\/creator-royalty-pool"/);
 const pool=publicInfo.page('/creator-royalty-pool').html;
 for(const text of ['50% to the Creator Royalty Pool','50% to LAE-MUSIC','qualifying Premium','seven full UTC days','$20 before any adjustments'])assert(pool.includes(text),text);
 for(const path of publicInfo.PATHS)assert.doesNotMatch(publicInfo.page(path).html.replace(/<[^>]+>/g,''),/\bartists?\b/i,path);
 assert.deepEqual(require('../lib/creator-agreement').disclosure().sections,require('../config/music-creator-agreement.json').sections);
});
