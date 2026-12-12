'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {runtime}=require('./runtime.cjs'),{PublicPool,artist,track}=require('./public-catalog-fixture.cjs');
test('published catalogue, artist profiles and original descriptions render before JavaScript with matching crawler HTML',async()=>{
 const app=await runtime({pool:new PublicPool()});
 for(const path of ['/','/discover','/artists','/discover?track='+track.id,'/artists?id='+artist.id]){
  const r=await app.request(path);assert.equal(r.status,200,path);assert.match(r.text,/<main[^>]*>[\s\S]*<h1>/);assert(r.text.includes(artist.display_name));assert(!r.text.includes('Finding your next favorite'));
  const meta=JSON.parse(r.text.match(/id="public-catalog-data"[^>]*>([\s\S]*?)<\/script>/)[1]);assert.equal(meta.canonical,'https://lae-music.com'+path);assert(r.text.includes('rel="canonical" href="'+meta.canonical+'"'));
  assert.equal(r.text,(await app.request(path,{headers:{'user-agent':'Googlebot'}})).text);assert.equal(r.text,(await app.request(path,{headers:{'user-agent':'Mediapartners-Google'}})).text);
  if(path!=='/artists'){assert(r.text.includes('An artist-supplied song description. &lt;script&gt;'));assert(!r.text.includes('<script>window.injected=true'));
  }
  for(const id of ['public-catalog-data','public-information-schema']){const text=r.text.match(new RegExp('id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1];assert(r.headers['content-security-policy'].includes("'sha256-"+crypto.createHash('sha256').update(text).digest('base64')+"'"));}
  assert.equal((await app.request(path,{method:'HEAD'})).body.length,0);assert.equal(r.headers['set-cookie'],undefined);assert(!r.text.includes('adsbygoogle.js'));
 }
 const agreement=await app.request('/creator-agreement');for(const s of require('../config/music-creator-agreement.json').sections)assert(agreement.text.includes(s.title));
});
test('missing and private music pages return real 404s without leaking titles; metadata endpoints are bounded public reads',async()=>{
 const app=await runtime({pool:new PublicPool()});for(const path of ['/discover?track=702','/discover?track=0','/artists?id=999','/artists?id=%3Cscript%3E']){const r=await app.request(path);assert.equal(r.status,404);assert.match(r.headers['x-robots-tag'],/noindex/);assert(r.text.includes('not found'));assert(!r.text.includes(track.title));}
 const metadata=await app.request('/api/platform/public-page?path='+encodeURIComponent('/discover?track='+track.id));assert.equal(metadata.status,200);assert.equal(metadata.json().canonical,'https://lae-music.com/discover?track='+track.id);assert.equal(metadata.json().html,undefined);
 for(const path of ['https://evil.invalid/','//evil.invalid/','/workspace','/api/admin'])assert.equal((await app.request('/api/platform/public-page?path='+encodeURIComponent(path))).status,400);
 const sitemap=(await app.request('/sitemap.xml')).text;for(const p of ['/discover','/artists','/creator-agreement','/discover?track='+track.id,'/artists?id='+artist.id])assert(sitemap.includes('<loc>https://lae-music.com'+p+'</loc>'));assert(!sitemap.includes('track=702'));
 const filtered=await app.request('/discover?q=Gospel');assert.match(filtered.headers['x-robots-tag'],/noindex/);
});
