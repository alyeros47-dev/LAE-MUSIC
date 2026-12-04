'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {runtime}=require('./runtime.cjs'),ads=require('../lib/adsense-readiness'),info=require('../lib/public-information');
test('legal and contact pages are public first-response HTML with canonical URLs and mobile footer links',async()=>{
 const app=await runtime();for(const path of ['/privacy','/terms','/contact']){
  const r=await app.request(path);assert.equal(r.status,200);assert.equal(r.headers['set-cookie'],undefined);assert.match(r.text,/<h1>[^<]+<\/h1>/);assert(r.text.includes('href="https://lae-music.com'+path+'"'));assert(!r.headers['x-robots-tag']);
  const footer=r.text.match(/<footer class="site-footer">([\s\S]*?)<\/footer>/)[1];for(const target of ['/about','/how-it-works','/publishing-policy','/privacy','/terms','/contact'])assert(footer.includes('href="'+target+'"'));
  assert.equal((await app.request(path,{method:'HEAD'})).body.length,0);assert.equal((await app.request(path,{method:'POST'})).status,405);
 }
 for(const [alias,target] of [['/privacy-policy','/privacy'],['/terms-of-service','/terms'],['/contact-us','/contact']])assert((await app.request(alias)).text.includes('href="https://lae-music.com'+target+'"'));
 const policy=info.page('/privacy').html;for(const word of ['Google AdSense','cookies','OpenAI','MusicAPI','Monnify','Render','Neon','Cloudflare','retention','deletion','EEA','Switzerland','My Ad Center'])assert(policy.toLowerCase().includes(word.toLowerCase()),word);
 assert(info.page('/contact').html.includes('mailto:laemusic067@gmail.com'));assert(!info.page('/contact').html.includes('wa.me'));
});
test('ads.txt is publicly served as plain text; legitimate seller entries are preserved and declaration is not duplicated',async()=>{
 const app=await runtime(),r=await app.request('/ads.txt');assert.equal(r.status,200);assert.match(r.headers['content-type'],/^text\/plain/);assert.equal(r.headers['set-cookie'],undefined);assert.equal(r.text,'google.com, pub-6243429746271166, DIRECT, f08c47fec0942fa0\n');assert.equal((await app.request('/ads.txt',{method:'HEAD'})).body.length,0);assert.equal((await app.request('/ads.txt',{method:'POST'})).status,405);
 const other='example.com, legitimate-seller, DIRECT, real-id\n';assert(ads.adsTxt(other).startsWith(other));assert.equal(ads.adsTxt(ads.adsTxt(other)),ads.adsTxt(other));
});
test('verification uses the supplied publisher; exact loader is gated until publisher consent/Auto ads settings are confirmed',async()=>{
 const off=await runtime();assert((await off.request('/about')).text.includes(ads.META));assert(!(await off.request('/about')).text.includes('adsbygoogle.js'));
 const on=await runtime({env:{LAE_ADSENSE_SCRIPT_ENABLED:'1'}});
 for(const path of info.PATHS.filter(p=>p!=='/delete-account')){const r=await on.request(path);assert(r.text.includes(ads.SCRIPT));assert.equal((r.text.match(/adsbygoogle\.js/g)||[]).length,1);assert(r.text.indexOf(ads.SCRIPT)<r.text.indexOf('</head>'));assert(r.headers['content-security-policy'].includes(' https://pagead2.googlesyndication.com'));assert(!r.headers['content-security-policy'].includes('unsafe-inline'));assert(r.headers['content-security-policy'].includes("frame-src 'self'"));assert(!r.text.includes('data-ad-slot'));}
 for(const path of ['/studio','/workspace','/account','/pay','/partners','/recover','/admin/console','/discover']){const r=await on.request(path);assert(!r.text.includes('adsbygoogle.js'));assert(!r.headers['content-security-policy'].includes('googlesyndication'));}
 const staging=await runtime({env:{NODE_ENV:'staging',LAE_ADSENSE_SCRIPT_ENABLED:'1'}});assert(!(await staging.request('/about')).text.includes('adsbygoogle.js'));
});
test('current package and publishing copy preserves actual rules without promising free external uploads or completed payouts',()=>{
 const external=info.page('/external-upload-packages').html;for(const plan of Object.values(require('../config/external-upload-packages.json').plans)){assert(external.includes('$'+(plan.usd_minor/100).toFixed(2)+'/year: '+plan.songs+' songs.'));}assert(external.includes('do not include Studio generations'));assert(external.includes('before your first royalty withdrawal'));
 const policy=info.page('/publishing-policy').html;assert(policy.includes('External AI recordings require a separate active external-upload package'));assert(policy.includes('completed generation record'));assert(policy.includes('not automatically copyright-free'));
 assert(info.page('/how-it-works').html.includes('limited one-generation promotion'));assert(info.page('/affiliate-program').html.includes('after bank confirmation'));assert.equal(require('../config/affiliate-payouts.json').enabled,false);
 for(const path of ['/privacy','/terms','/contact','/external-upload-packages'])assert(info.sitemap().includes('<loc>https://lae-music.com'+path+'</loc>'));
 const shell=fs.readFileSync('web/index.html','utf8');assert(!/adsbygoogle\.push|enable_page_level_ads|data-ad-slot/.test(shell));
});
