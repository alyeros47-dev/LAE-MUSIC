'use strict';
// Explicit, read-only production check. Does not submit plays, payments, account
// forms, advertising requests, review requests or paid generation jobs.
const fs=require('node:fs'),info=require('../lib/public-information');
if(process.env.LAE_PUBLIC_HTTP_CHECKS!=='1')throw Error('Set LAE_PUBLIC_HTTP_CHECKS=1 to run read-only requests against lae-music.com.');
const origin=info.ORIGIN,results=[];
async function check(path){
 const started=Date.now();try{
  const response=await fetch(origin+path,{redirect:'follow',signal:AbortSignal.timeout(20000)}),text=await response.text();
  const row={url:origin+path,status:response.status,final_url:response.url,type:response.headers.get('content-type'),milliseconds:Date.now()-started,robots:response.headers.get('x-robots-tag'),adsense_scripts:(text.match(/adsbygoogle\.js/g)||[]).length};
  if(info.PATHS.includes(path)){row.canonical=text.includes('href="'+origin+path+'"');row.public_heading=/<h1>[^<]+<\/h1>/.test(text);row.publisher_meta=text.includes('name="google-adsense-account" content="ca-pub-6243429746271166"');row.script_csp_allows_google=response.headers.get('content-security-policy')?.includes('script-src')&&response.headers.get('content-security-policy')?.includes('https://pagead2.googlesyndication.com');}
  if(path==='/ads.txt')row.correct_declaration=text.split(/\r?\n/).includes('google.com, pub-6243429746271166, DIRECT, f08c47fec0942fa0');
  if(path==='/robots.txt')row.crawling_allowed=!/^Disallow:\s*\/\s*$/m.test(text);
  if(path==='/sitemap.xml')row.contains_all_public_urls=info.PATHS.every(p=>text.includes('<loc>'+origin+p+'</loc>'));
  return row;
 }catch(error){return {url:origin+path,error:error.message};}
}
(async()=>{
 for(const path of [...info.PATHS,'/discover','/artists','/creator-agreement','/ads.txt','/robots.txt','/sitemap.xml'])results.push(await check(path));
 try{const r=await fetch('http://lae-music.com/',{redirect:'follow',signal:AbortSignal.timeout(20000)});results.push({url:'http://lae-music.com/',status:r.status,https_redirect:r.url.startsWith(origin+'/')});await r.body.cancel();}catch(error){results.push({url:'http://lae-music.com/',error:error.message});}
 try{
  const catalog=await fetch(origin+'/api/music/tracks',{signal:AbortSignal.timeout(20000)}).then(r=>r.json()),track=catalog.tracks?.find(t=>t.status==='published');
  if(!track)throw Error('No published track available for a read-only stream check.');
  const url=origin+'/api/music/tracks/'+encodeURIComponent(track.id)+'/audio',r=await fetch(url,{headers:{Range:'bytes=0-1023'},signal:AbortSignal.timeout(20000)}),reader=r.body.getReader(),chunk=await reader.read();await reader.cancel();
  results.push({url,status:r.status,type:r.headers.get('content-type'),range:r.headers.get('content-range'),audio_received:!!chunk.value?.length,play_or_royalty_event_submitted:false});
 }catch(error){results.push({check:'streaming',error:error.message});}
 fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/adsense-production-check.json',JSON.stringify({checked_at:new Date().toISOString(),results},null,2)+'\n');console.log(JSON.stringify(results,null,2));
 if(results.some(r=>r.error||r.status>=400||r.canonical===false||r.public_heading===false||r.publisher_meta===false||r.correct_declaration===false||r.crawling_allowed===false||r.contains_all_public_urls===false||r.https_redirect===false))process.exitCode=1;
})().catch(error=>{console.error(error.message);process.exitCode=1;});
