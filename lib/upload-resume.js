'use strict';
const crypto=require('node:crypto');
const {fail,idempotent}=require('./transactions');
const codes=require('./music-upload-codes');
function sameAudioFormat(a,b){return ['audio/mpeg','audio/mp4','audio/x-m4a'].includes(a)&&(a===b||['audio/mp4','audio/x-m4a'].includes(a)&&['audio/mp4','audio/x-m4a'].includes(b));}
async function checkCode(pool,artistId,code){
 const hash=crypto.createHash('sha256').update(code).digest('hex');
 const q=await pool.query('SELECT g.id,g.title,g.used_at,g.generated_track_id,t.status AS track_status FROM generation_records g LEFT JOIN music_tracks t ON t.id=g.generated_track_id AND t.creator_id=g.creator_id WHERE g.creator_id=$1 AND g.code_hash=$2',[artistId,hash]);
 if(!q.rowCount)throw fail(404,'Code not found for this artist.');
 const g=q.rows[0];await codes.authorization(pool,artistId,g.id);
 const resumed=!!g.used_at&&g.track_status==='pending_upload',published=g.track_status==='published';
 return {valid:!published&&(!g.used_at||resumed),generated_song_id:g.id,title:g.title,used:!!g.used_at,resumable:resumed,published,track_id:g.generated_track_id||null};
}
// Caller owns the transaction and creator lock. A code reserves exactly one draft;
// retrying resumes that draft, while a published/removed release stays one-use.
async function reserve(db,artistId,data){
 const q=await db.query('SELECT id,title,used_at,generated_track_id FROM generation_records WHERE creator_id=$1 AND code_hash=$2 FOR UPDATE',[artistId,data.codeHash]);
 if(!q.rowCount)throw fail(409,'Upload code is invalid or belongs to another artist.');
 const g=q.rows[0];const permit=await codes.authorization(db,artistId,g.id);
 if(g.title.trim().toLowerCase()!==data.title.trim().toLowerCase())throw fail(400,'Keep the original generated song title.');
 if(g.used_at){
  const previous=await db.query('SELECT id,status,audio_mime,audio_bytes,cover_mime,cover_key,audio_key FROM music_tracks WHERE id=$1 AND creator_id=$2 FOR UPDATE',[g.generated_track_id,artistId]);
  const track=previous.rows[0];
  if(!track||track.status!=='pending_upload')throw fail(409,'This song is already published or no longer has a pending upload. Open your music catalog.');
  await codes.requireUploadAccess(db,artistId,{generationId:g.id,excludeTrackId:track.id});
  // Initial file declarations can be wrong when the first PUT fails. The
  // generation's immutable audio_sha256 remains authoritative: the upload and
  // publication routes verify it before storing/publishing any replacement.
  // A new key isolates older in-flight PUTs when the declaration is corrected.
  const audioChanged=!sameAudioFormat(track.audio_mime,data.audioMime)||Number(track.audio_bytes)!==data.audioBytes;
  const audioMime=audioChanged?data.audioMime:track.audio_mime;
  const audioBytes=audioChanged?data.audioBytes:Number(track.audio_bytes);
  const audioKey=audioChanged?data.audioKey:track.audio_key;
  // Artwork is editable until publication. Keep the existing key when its format
  // matches; otherwise use a fresh key so an old in-flight PUT cannot overwrite it.
  const coverMime=data.coverMime||null;
  const coverKey=coverMime?(track.cover_mime===coverMime&&track.cover_key?track.cover_key:data.coverKey):null;
  await db.query("UPDATE music_tracks SET genre=$3,description=$4,rights_confirmed_at=COALESCE(rights_confirmed_at,NOW()),cover_mime=$5,cover_key=$6,audio_mime=$7,audio_bytes=$8,audio_key=$9 WHERE id=$1 AND creator_id=$2 AND status='pending_upload'",[track.id,artistId,data.genre,data.description,coverMime,coverKey,audioMime,audioBytes,audioKey]);
  return {id:track.id,resumed:true};
 }
 await codes.requireUploadAccess(db,artistId,{generationId:g.id});
 await codes.assertUnpublished(db,artistId,permit.task_id,permit.clip_id);
 const made=await db.query('INSERT INTO music_tracks(creator_id,title,genre,description,audio_key,cover_key,audio_mime,audio_bytes,cover_mime,rights_confirmed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW()) RETURNING id',[artistId,data.title,data.genre,data.description,data.audioKey,data.coverKey,data.audioMime,data.audioBytes,data.coverMime||null]);
 const id=made.rows[0].id;
 await db.query('UPDATE generation_records SET used_at=NOW(),generated_track_id=$1 WHERE id=$2 AND used_at IS NULL',[id,g.id]);
 return {id,resumed:false};
}
// Caller holds the creator lock. Only the existing owner entitlement permits
// this code-free path; never repurpose a generated/code-bound or published song.
async function reserveOwner(db,artistId,data){
 if(!await require('./artist-launch-access').owner(db,artistId))throw fail(403,'External upload access is required.');
 let executed=false;
 const make=async()=>{executed=true;return findOwnerDraft(db,artistId,data);};
 const identity={title:data.title.trim().toLowerCase(),audioMime:data.audioMime==='audio/x-m4a'?'audio/mp4':data.audioMime,audioBytes:data.audioBytes,audioSha256:data.audioSha256||null};
 const saved=data.requestKey?await idempotent(db,'owner-music-upload:'+artistId,data.requestKey,identity,make):await make();
 const t=(await db.query('SELECT id,status FROM music_tracks WHERE id=$1 AND creator_id=$2 FOR UPDATE',[saved.id,artistId])).rows[0];
 if(t?.status==='published')return {id:t.id,resumed:true,published:true};
 if(t?.status!=='pending_upload')throw fail(409,'This upload is no longer pending. Open your music catalog.');
 await db.query("UPDATE music_tracks SET genre=$3,description=$4,cover_mime=$5,cover_key=$6,rights_confirmed_at=NOW() WHERE id=$1 AND creator_id=$2 AND status='pending_upload'",[t.id,artistId,data.genre,data.description,data.coverMime||null,data.coverMime?data.coverKey:null]);
 return {id:t.id,resumed:!executed||saved.resumed};
}
async function findOwnerDraft(db,artistId,data){
 const q=await db.query("SELECT t.id,t.audio_mime,t.cover_key FROM music_tracks t WHERE t.creator_id=$1 AND t.status='pending_upload' AND LOWER(TRIM(t.title))=LOWER(TRIM($2)) AND t.audio_bytes=$3 AND (t.audio_mime=$4 OR t.audio_mime IN ('audio/mp4','audio/x-m4a') AND $4 IN ('audio/mp4','audio/x-m4a')) AND NOT EXISTS(SELECT 1 FROM generation_records g WHERE g.creator_id=$1 AND g.generated_track_id=t.id) AND NOT EXISTS(SELECT 1 FROM external_upload_codes c WHERE c.artist_id=$1 AND c.track_id=t.id) ORDER BY t.created_at DESC,t.id DESC LIMIT 1 FOR UPDATE OF t",[artistId,data.title,data.audioBytes,data.audioMime]);
 if(q.rowCount)return {id:q.rows[0].id,resumed:true};
 const made=await db.query('INSERT INTO music_tracks(creator_id,title,genre,description,audio_key,cover_key,audio_mime,audio_bytes,cover_mime,rights_confirmed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW()) RETURNING id',[artistId,data.title,data.genre,data.description,data.audioKey,data.coverKey,data.audioMime,data.audioBytes,data.coverMime||null]);
 return {id:made.rows[0].id,resumed:false};
}
module.exports={checkCode,reserve,reserveOwner,sameAudioFormat};
