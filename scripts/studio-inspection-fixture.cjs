'use strict';
// In-memory UI simulation only. No credentials, database, provider SDK or outbound requests.
const crypto=require('node:crypto');
const sessions=new Map();
function session(id){if(!sessions.has(id)){if(sessions.size>=256)sessions.delete(sessions.keys().next().value);sessions.set(id,{credits:2,generations:2,records:[],jobs:[],voice:false,voiceUploaded:false,keys:new Map()});}return sessions.get(id);}
async function body(req,limit=16000){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit)throw Object.assign(Error('Inspection input is too large.'),{status:413});chunks.push(chunk);}return Buffer.concat(chunks);}
function read(p,url,state,origin){
 if(p==='/api/platform/capabilities')return {inspection_only:true,music_provider_configured:true,lyrics_configured:true,lyrics_model:'gpt-6.1-sol',lyrics_models:[{id:'gpt-6.1-sol'}],voice_upload_available:true,voice_upload_verified:false,studio_release_import:false,payments:false,payouts:false,offline_listening:false};
 if(p==='/api/generation/wallet')return {credits:state.credits,inspection_simulation:true};
 if(p==='/api/generation/history')return {records:state.records,inspection_simulation:true};
 if(p==='/api/artist/studio-allowance')return {active:true,included_generations:2,remaining_generations:state.generations,inspection_simulation:true};
 if(p==='/api/artist/studio-history')return {generations:state.jobs.map(j=>({generation_reference:j.task_id,status:'succeeded',created_at:j.created_at})),inspection_simulation:true};
 if(['/api/voice/profile','/api/voice/status'].includes(p))return {hasVoice:state.voice,status:state.voice?'ready':'none',inspection_simulation:true};
 if(p==='/api/music/sonic/status'){const job=state.jobs.find(j=>j.task_id===url.searchParams.get('id'));return job?{...job,status:'succeeded',inspection_simulation:true,songs:[{clip_id:'inspection-clip',title:job.title,audio_url:origin+'/api/music/sonic/output?task='+job.task_id+'&kind=audio'}]}:{status:'failed',error:'No matching inspection generation.'};}
 return null;
}
async function mutate(req,p,url,state){
 if(req.method==='PUT'&&p==='/api/voice/sample'&&url.searchParams.get('reference')===state.voiceReference){const bytes=await body(req,12000000);if(bytes.length<10000)throw Object.assign(Error('Choose a voice sample of at least 10 KB.'),{status:400});state.voiceUploaded=true;return {saved:true,inspection_simulation:true};}
 const allowed=['/api/music/lyrics-generate','/api/music/sonic/create','/api/music/sonic/upload-code','/api/voice/upload','/api/voice/train'];
 if(req.method!=='POST'||!allowed.includes(p))return null;
 const b=JSON.parse((await body(req)).toString()||'{}');
 const key=p+':'+req.headers['idempotency-key'];if(req.headers['idempotency-key']&&state.keys.has(key))return state.keys.get(key);
 let result;
 if(p==='/api/music/lyrics-generate'){
  if(!state.credits)throw Object.assign(Error('The two inspection lyrics examples have been used. Reset samples on the inspection page.'),{status:402});
  const catalogue=require('../lib/studio-launch').catalogue();const style=catalogue.styles.find(s=>s.id===b.musicDnaStyle);if(!style||String(b.idea||'').length<12)throw Object.assign(Error('Select a Gospel style and describe your song.'),{status:400});
  state.credits--;result={title:b.title||'Inspection praise',lyrics:'[Inspection simulation — original preview text]\n[Verse]\nWe lift our hearts in grateful praise\nYour faithful love lights all our days\n[Chorus]\nTogether we sing, together we rise\nWith hope and joy beneath Your skies',style:style.description+' Original Gospel arrangement with a complete ending; follow the supplied lyric languages.',inspection_simulation:true};state.records.unshift({...result,id:String(state.records.length+1),created_at:new Date().toISOString()});
 }else if(p==='/api/music/sonic/create'){
  if(!state.generations)throw Object.assign(Error('The two inspection music examples have been used. Reset samples on the inspection page.'),{status:402});
  const instrumental=require('../lib/instrumental-mode').prepare(b);
  if(!instrumental&&b.useVoice&&!state.voice)throw Object.assign(Error('No ready inspection persona is available.'),{status:409});
  if(!instrumental)require('../lib/studio-limits').validateLyrics(String(b.lyrics||''),b.duration||180);if(!b.title||String(b.style||'').length<3)throw Object.assign(Error('Enter a title and music style.'),{status:400});
  state.generations--;result={task_id:'inspection-'+crypto.randomUUID(),title:b.title,...(instrumental?{generationMode:'instrumental'}:{}),created_at:new Date().toISOString(),status:'succeeded',inspection_simulation:true};state.jobs.unshift(result);
 }else if(p==='/api/music/sonic/upload-code'){
  const job=state.jobs.find(j=>j.task_id===b.task_id);if(!job)throw Object.assign(Error('No matching inspection recording.'),{status:404});result={uploadCode:'F'.repeat(36),title:job.title,inspection_simulation:true};
 }else if(p==='/api/voice/upload'){
  if(b.consent!==true||!['audio/mpeg','audio/wav'].includes(b.type)||b.bytes<10000||b.bytes>12000000)throw Object.assign(Error('Confirm ownership and select MP3/WAV up to 12 MB.'),{status:400});state.voiceReference=crypto.randomUUID();state.voiceUploaded=false;result={url:'/api/voice/sample?reference='+state.voiceReference,inspection_simulation:true};
 }else if(p==='/api/voice/train'){
  if(!state.voiceUploaded)throw Object.assign(Error('Upload your consented voice sample first.'),{status:409});state.voice=true;result={status:'ready',inspection_simulation:true};
 }
 if(req.headers['idempotency-key'])state.keys.set(key,result);return result;
}
module.exports={session,read,mutate,reset:id=>sessions.delete(id)};
