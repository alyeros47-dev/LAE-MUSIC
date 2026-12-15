'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),links=require('../lib/android-app-links');
// A deliberately synthetic certificate is used only in isolated route tests.
const fixture=()=>[{relation:[links.RELATION],target:{namespace:'android_app',package_name:links.PACKAGE,sha256_cert_fingerprints:[Array(32).fill('A1').join(':')]}}];
function response(){return {status:0,headers:{},body:null,writeHead(status,headers){this.status=status;this.headers=headers;},end(body){this.body=body;}};}
test('shipped association pins the owner-provided Play app-signing identity, not the upload certificate',()=>{
 const actual=links.read();assert.equal(actual[0].target.package_name,'com.laemusic.listener');
 assert.deepEqual(actual[0].target.sha256_cert_fingerprints,['46:BA:61:5A:60:15:CF:D6:E9:B5:2A:8E:E0:78:4A:CD:9D:41:24:A0:CC:0B:09:A2:6C:DD:04:DC:E0:70:8E:F4']);
 assert(!actual[0].target.sha256_cert_fingerprints.includes('57:BF:80:CE:98:DE:ED:A0:F8:76:42:6C:30:B5:51:86:00:36:59:CF:C6:B5:CB:5D:FA:33:95:9F:8C:F1:59:A2'));
});
test('public Android association uses the production package and full SHA-256 certificate fingerprints',()=>{
 assert.deepEqual(links.validate(fixture()),fixture());
 for(const change of [x=>x.target.package_name='com.laemusic.listener.preview.preferences',x=>x.target.sha256_cert_fingerprints=[],x=>x.target.sha256_cert_fingerprints=['not-a-certificate'],x=>x.target.sha256_cert_fingerprints.push(x.target.sha256_cert_fingerprints[0]),x=>x.relation=['delegate_permission/common.get_login_creds']]){const s=fixture();change(s[0]);assert.throws(()=>links.validate(s));}
 for(const invalid of [null,[],{},[...fixture(),...fixture()]])assert.throws(()=>links.validate(invalid));
});
test('both production hostnames serve direct unauthenticated JSON, GET and HEAD',()=>{
 for(const hostname of ['lae-music.com','lae-music.onrender.com'])for(const method of ['GET','HEAD']){
  const res=response();assert.equal(links.handle({method,headers:{}},res,new URL('https://'+hostname+'/.well-known/assetlinks.json'),{load:fixture}),true);assert.equal(res.status,200);assert.match(res.headers['Content-Type'],/^application\/json/);assert.equal(res.headers.Location,undefined);assert.equal(res.headers['Set-Cookie'],undefined);assert.equal(method==='HEAD'?res.body:JSON.stringify(JSON.parse(res.body)),method==='HEAD'?undefined:JSON.stringify(fixture()));
 }
});
test('unconfigured identities fail closed, unrelated pages and methods stay separate',()=>{
 const res=response();links.handle({method:'GET'},res,new URL('https://lae-music.com/.well-known/assetlinks.json'),{load:()=>[]});assert.equal(res.status,503);assert.equal(res.headers['Cache-Control'],'no-store');assert(!res.body.includes('certificate'));
 assert.equal(links.handle({method:'GET'},response(),new URL('https://lae-music.com/discover')),false);
 const post=response();links.handle({method:'POST'},post,new URL('https://lae-music.com/.well-known/assetlinks.json'),{load:fixture});assert.equal(post.status,405);
});
test('actual backend routes the association before authentication and never renders HTML',async()=>{
 const app=await require('./runtime.cjs').runtime();const r=await app.request('/.well-known/assetlinks.json');
 assert.equal(r.status,200);assert.match(r.headers['content-type'],/^application\/json/);assert(!r.text.includes('<html'));assert.equal(r.headers.location,undefined);assert.deepEqual(r.json(),links.read());
});
