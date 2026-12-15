'use strict';
// Public GETs only. Uses the independently verified Play certificate in the shipped statement.
const assert=require('node:assert/strict'),links=require('../lib/android-app-links');
async function verify({fetcher=fetch}={}){
 const expected=links.read(),checks=[];
 for(const host of ['lae-music.com','lae-music.onrender.com']){
  const url='https://'+host+'/.well-known/assetlinks.json';
  const r=await fetcher(url,{redirect:'manual',signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});
  assert.equal(r.status,200,url+' must return 200 without redirects');
  assert.match(r.headers.get('content-type')||'',/^application\/json(?:\s*;|$)/i,url+' must serve JSON');
  assert.equal(r.headers.get('location'),null,url+' must not redirect');
  assert.deepEqual(links.validate(await r.json()),expected,url+' does not match the approved Play identity');
  const head=await fetcher(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(30000)});assert.equal(head.status,200);assert.match(head.headers.get('content-type')||'',/^application\/json/i);
  checks.push({url,status:r.status,content_type:r.headers.get('content-type'),redirect:false,package_name:links.PACKAGE,statements_match:true});
 }
 return {checks,website_statements_verified:true,android_device_verification:'Requires a Play-signed installed app; website checks alone do not establish device verification.'};
}
module.exports={verify};
if(require.main===module)verify().then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
