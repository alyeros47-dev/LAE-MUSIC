'use strict';
const {AccountPool}=require('./runtime.cjs');
const artist={id:'70',display_name:'Public Fixture Artist',bio:''};
const track={id:'701',title:'A Published Song With A Long Title That Must Fit On A Phone',artist_id:artist.id,artist:artist.display_name,genre:'Gospel',description:'An artist-supplied song description. <script>window.injected=true</script>',status:'published',plays:0,published_at:'2026-12-01T00:00:00.000Z',created_at:'2026-12-01T00:00:00.000Z',cursor_at:'2026-12-01T00:00:00.000000Z'};
class PublicPool extends AccountPool{
 async query(sql,args=[]){
  const rows=values=>({rowCount:values.length,rows:values});
  if(sql.startsWith('SELECT id,display_name,bio FROM creators'))return rows(String(args[0])===artist.id?[artist]:[]);
  if(sql.includes("FROM music_tracks t JOIN creators c")&&sql.includes("t.status='published'")&&!sql.includes('GROUP BY'))return rows(sql.includes('WHERE t.id=$1')?(String(args[0])===track.id?[track]:[]):sql.includes('WHERE t.creator_id=$1')?(String(args[0])===artist.id?[track]:[]):[track]);
  if(sql.startsWith('SELECT t.genre,COUNT'))return rows([{genre:'Gospel',tracks:1}]);
  if(sql.includes('FROM creators c JOIN music_tracks t')&&sql.includes("t.status='published'"))return rows([{...artist,tracks:1,track_count:1,plays:0}]);
  if(sql.startsWith("SELECT id FROM music_tracks WHERE status='published'"))return rows([{id:track.id}]);
  if(sql.startsWith("SELECT DISTINCT creator_id AS id FROM music_tracks WHERE status='published'"))return rows([{id:artist.id}]);
  return super.query(sql,args);
 }
}
module.exports={PublicPool,artist,track};
