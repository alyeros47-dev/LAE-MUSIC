'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {runtime}=require('./runtime.cjs');
test('public deletion form is available without cookies/database and explains data, verification, retention and app cancellation',async()=>{
 const app=await runtime(),r=await app.request('/delete-account');assert.equal(r.status,200);assert.match(r.text,/Delete your LAE-MUSIC account/);assert.match(r.text,/id="deletion-request"/);assert.match(r.text,/six years/);assert.match(r.text,/30 days/);assert.match(r.text,/30 minutes/);assert.match(r.text,/payment, royalty, withdrawal/);assert.match(r.text,/Google Play subscriptions/);assert.equal(r.headers['referrer-policy'],'no-referrer');assert.equal(r.headers['cache-control'],'no-store');assert.equal((await app.request('/web/account-deletion.js')).status,200);assert((await app.request('/privacy')).text.includes('href="/delete-account"'));assert((await app.request('/sitemap.xml')).text.includes('https://lae-music.com/delete-account'));assert(!r.text.includes('adsbygoogle.js'));
});
test('deletion API refuses cross-site writes and owner review requires the existing protected administrator role',async()=>{
 const app=await runtime();assert.equal((await app.request('/api/platform/account-deletion/request',{method:'POST',headers:{origin:'https://wrong.invalid'},body:{email:'nobody@fixture.invalid'}})).status,403);
 assert.equal((await app.request('/api/platform/admin/account-deletion')).status,401);
 const auth=require('../lib/admin-auth'),url=new URL('https://lae-music.com/api/platform/admin/account-deletion');for(const role of ['finance','support','content','analyst'])assert.equal(auth.routePermission(role,url,'POST').allowed,false);assert.deepEqual(auth.routePermission('owner',url,'POST'),{allowed:true,fresh:true});
});
test('deletion email uses existing secure SMTP delivery and never treats a reset link as deletion',async()=>{
 const email=require('../lib/account-email'),config={enabled:true,provider:'smtp',public_origin:'https://lae-music.com',smtp_host:'smtp.gmail.com',smtp_port:465,sender:'fixture@gmail.com'};let delivery;
 const mailer=email.emailRuntime({env:{NODE_ENV:'production',ACCOUNT_EMAIL_KEY:'a'.repeat(64),SMTP_USER:'fixture@gmail.com',SMTP_PASSWORD:'fixture-only'},config,createTransport:()=>({sendMail:async m=>{delivery=m;return {accepted:[m.to.address]};}})});assert(mailer.enabled());await mailer.send({email:'owned@fixture.invalid',role:'listener',purpose:'delete_account',url:'https://lae-music.com/delete-account#token='+'b'.repeat(64)});assert.match(delivery.subject,/Confirm deletion/);assert.match(delivery.text,/Nothing is deleted just by opening the link/);assert.match(delivery.text,/30 minutes/);await assert.rejects(mailer.send({email:'owned@fixture.invalid',role:'listener',purpose:'delete_account',url:'https://lae-music.com/recover#token='+'b'.repeat(64)}));
});
