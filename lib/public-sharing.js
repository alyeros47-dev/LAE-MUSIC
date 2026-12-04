'use strict';
const {ORIGIN}=require('./public-information');
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function render(pool,url,html){if(!pool)return html;let data,canonical;
 const track=url.pathname==='/discover'&&url.searchParams.get('track'),artist=url.pathname==='/artists'&&url.searchParams.get('id');
 if(track&&/^[1-9][0-9]{0,15}$/.test(track)){data=(await pool.query("SELECT t.title,c.display_name AS artist,t.description,$2::text||'/api/music/tracks/'||t.id::text||'/cover-image' AS image FROM music_tracks t JOIN creators c ON c.id=t.creator_id WHERE t.id=$1 AND t.status='published'",[track,ORIGIN])).rows[0];canonical=ORIGIN+'/discover?track='+track;}
 if(artist&&/^[1-9][0-9]{0,15}$/.test(artist)){data=(await pool.query("SELECT display_name AS title,display_name AS artist,bio AS description,CASE WHEN profile_photo IS NOT NULL THEN $2::text||'/api/artist/photo?id='||id::text ELSE $2::text||'/web/lae-logo-wide.png' END AS image FROM creators WHERE id=$1",[artist,ORIGIN])).rows[0];canonical=ORIGIN+'/artists?id='+artist;}
 if(!data)return html;const title=track?data.title+' — '+data.artist+' | LAE-MUSIC':data.title+' | LAE-MUSIC',description=String(data.description||'Discover original music on LAE-MUSIC.').slice(0,240);
 return html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+escape(title)+'</title>').replace(/<meta property="og:[^"]+"[^>]*>/g,'').replace('</head>',()=>`<meta property="og:type" content="${track?'music.song':'profile'}"><meta property="og:site_name" content="LAE-MUSIC"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${escape(canonical)}"><meta property="og:image" content="${escape(data.image)}"><meta name="twitter:card" content="summary_large_image"></head>`);
}
module.exports={render};
