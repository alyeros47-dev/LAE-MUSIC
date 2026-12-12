'use strict';
// Isolated, per-session UI examples. No provider, production storage or database access.
const fail=message=>Object.assign(Error(message),{status:400});
async function input(req,limit=16000){let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>limit)throw fail('Inspection file is too large.');chunks.push(c);}return Buffer.concat(chunks);}
function read(p,state,data){
 if(p==='/api/platform/session'&&data?.artist&&state.artistProfile)return {...data,artist:{...data.artist,...state.artistProfile}};
 if(p==='/api/platform/artist-profile'&&state.artistProfile)return {artist:{...data.artist,...state.artistProfile}};
 if(p==='/api/platform/artist-overview'&&state.uploadedTracks?.length)return {...data,tracks:[...state.uploadedTracks,...data.tracks],stats:{...data.stats,published:data.stats.published+state.uploadedTracks.length}};
 return data;
}
async function mutate(req,p,url,state){
 if(req.method==='PUT'&&p==='/api/music/upload/file'){
  const upload=state.musicUpload;if(!upload||String(upload.id)!==url.searchParams.get('id'))throw fail('No matching preview upload.');const kind=url.searchParams.get('kind');if(!['audio','cover'].includes(kind))throw fail('Choose audio or cover.');const bytes=await input(req,kind==='audio'?30*1024*1024:3*1024*1024);if(!require('../lib/file-signatures').matches(bytes,kind==='audio'?upload.audioMime:upload.coverMime))throw fail('The selected file content does not match its type.');upload[kind+'Stored']=true;return {ok:true,inspection_simulation:true};
 }
 if(req.method!=='POST'||!['/api/platform/profile','/api/artist/photo','/api/generation/code/check','/api/music/upload/start','/api/music/upload/finish'].includes(p))return null;
 const b=JSON.parse((await input(req,p==='/api/artist/photo'?1100000:16000)).toString()||'{}');
 if(p==='/api/platform/profile'){
  const name=String(b.display_name||'').trim(),bio=String(b.bio||'').trim();if(name.length<2||name.length>100||bio.length>1200)throw fail('Use a name of 2–100 characters and biography up to 1,200 characters.');state.artistProfile={id:'7',display_name:name,bio};return {ok:true,inspection_simulation:true};
 }
 if(p==='/api/artist/photo'){
  const bytes=Buffer.from(String(b.data||''),'base64');if(!['image/jpeg','image/png','image/webp'].includes(b.mime)||bytes.length<100||bytes.length>700000||!require('../lib/file-signatures').matches(bytes,b.mime))throw fail('Choose a valid JPEG, PNG or WebP photo up to 700 KB.');state.artistPhoto={bytes,mime:b.mime};return {ok:true,inspection_simulation:true};
 }
 const check=code=>{const title=code==='A'.repeat(36)?'Inspection recording':code==='F'.repeat(36)?state.jobs[0]?.title:null;return title?{valid:true,title,external:false,used:!!state.musicUpload,published:state.musicUpload?.published===true,resumable:!!state.musicUpload,inspection_simulation:true}:{valid:false,inspection_simulation:true};};
 if(p==='/api/generation/code/check')return check(b.code);
 if(p==='/api/music/upload/start'){
  const code=check(b.uploadCode);if(!code.valid||code.published||b.title!==code.title)throw fail('Use the matching preview code and original title.');if(b.rightsConfirmed!==true)throw fail('Confirm your publishing rights.');if(!['audio/mpeg','audio/mp4','audio/x-m4a'].includes(b.audioMime)||b.audioBytes<1024||b.audioBytes>30*1024*1024)throw fail('Choose an MP3/M4A file of 1 KB–30 MB.');if(b.coverBytes&&(!['image/jpeg','image/png','image/webp'].includes(b.coverMime)||b.coverBytes>3*1024*1024))throw fail('Choose valid artwork up to 3 MB.');const previous=state.musicUpload;state.musicUpload={...b,id:901,audioStored:previous?.audioStored===true};return {id:901,resumed:!!previous,audio_already_stored:state.musicUpload.audioStored,inspection_simulation:true};
 }
 const upload=state.musicUpload;if(!upload||b.id!==upload.id||!upload.audioStored||(upload.coverBytes&&!upload.coverStored))throw fail('Complete the preview files before publishing.');upload.published=true;state.uploadedTracks=[{id:String(upload.id),title:upload.title,genre:upload.genre,description:upload.description,status:'published',artist_id:'7',plays:0}];return {ok:true,status:'published',inspection_simulation:true};
}
module.exports={read,mutate};
