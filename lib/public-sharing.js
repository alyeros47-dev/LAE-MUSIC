'use strict';
// Read-only public rendering. Only published recordings are exposed here.
const crypto=require('node:crypto'),{ORIGIN}=require('./public-information');
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const encode=x=>JSON.stringify(x).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const paths=new Set(['/','/discover','/artists']);
const fields='t.id,t.title,t.genre,t.description,t.published_at,c.id AS artist_id,c.display_name AS artist';
const songUrl=id=>'/discover?track='+encodeURIComponent(id),artistUrl=id=>'/artists?id='+encodeURIComponent(id);
const link=(url,label)=>`<a href="${escape(url)}" data-nav>${escape(label)}</a>`;
const songs=tracks=>tracks.length?`<div class="song-grid">${tracks.map(t=>`<article class="panel"><h2>${link(songUrl(t.id),t.title)}</h2><p>${link(artistUrl(t.artist_id),t.artist)}${t.genre?' · '+escape(t.genre):''}</p>${t.description?`<p>${escape(t.description)}</p>`:''}</article>`).join('')}</div>`:'';
function metadata({path,title,description,html,status=200,noindex=false,image=ORIGIN+'/web/lae-logo-wide.png',type='website'},env={}){
 const robots=noindex||require('./public-information').preview(env)?'noindex,follow':'index,follow',canonical=ORIGIN+path;
 return {path,requested_path:path,title,description,canonical,image,robots,status,html,type,structured_data:{'@context':'https://schema.org','@graph':[{'@type':'Organization',name:'LAE-MUSIC',url:ORIGIN+'/'},{'@type':'WebSite',name:'LAE-MUSIC',url:ORIGIN+'/'},{'@type':'WebPage',url:canonical,name:title,description}]}};
}
async function page(pool,url,env={}){
 if(!paths.has(url.pathname))return null;
 const track=url.pathname==='/discover'&&url.searchParams.has('track'),artist=url.pathname==='/artists'&&url.searchParams.has('id');
 const intro='<p>Discover published music from independent creators on LAE-MUSIC. Browse songs and Creator profiles without registering. Creators can make original Gospel songs with vocals or beats and instrumentals. A standard music generation uses 25 LAE-MUSIC credits. Eligible published music can earn streaming royalties.</p>';
 const nav=`<nav class="row-actions" aria-label="Explore music">${link('/discover','Browse songs')}${link('/artists','Browse Creators')}${link('/credits','Music Credits')}${link('/about','About LAE-MUSIC')}${link('/publishing-policy','Publishing policy')}${link('/contact','Contact and copyright support')}</nav>`;
 const wrap=body=>`<section data-public-catalog>${body}${nav}</section>`;
 const missing=()=>metadata({path:url.pathname,title:(track?'Song':'Creator')+' not found | LAE-MUSIC',description:'This public music page is not available.',status:404,noindex:true,html:wrap('<h1>'+(track?'Song':'Creator')+' not found</h1><p>Browse the published music catalogue to find available recordings.</p>')},env);
 if(track||artist){
  const id=url.searchParams.get(track?'track':'id');if(!/^[1-9][0-9]{0,15}$/.test(id||''))return missing();
  if(!pool)return null; // Offline fixtures cannot establish a recording's publication status.
  if(track){
   const t=(await pool.query(`SELECT ${fields} FROM music_tracks t JOIN creators c ON c.id=t.creator_id WHERE t.id=$1 AND t.status='published'`,[id])).rows[0];if(!t)return missing();
   const description=String(t.description||`${t.title} by ${t.artist}${t.genre?' · '+t.genre:''}. Listen on LAE-MUSIC.`).slice(0,240);
   return metadata({path:songUrl(id),title:t.title+' — '+t.artist+' | LAE-MUSIC',description,type:'music.song',image:ORIGIN+'/api/music/tracks/'+id+'/cover-image',html:wrap(`<h1>${escape(t.title)}</h1><p>${link(artistUrl(t.artist_id),t.artist)}${t.genre?' · '+escape(t.genre):''}</p>${t.description?`<p>${escape(t.description)}</p>`:''}<noscript><audio controls controlslist="nodownload" preload="none" src="/api/music/tracks/${escape(id)}/audio">Your browser does not support audio playback.</audio></noscript><p>${link('/contact','Report a copyright or content concern')}</p>`)},env);
  }
  const a=(await pool.query('SELECT id,display_name,bio FROM creators WHERE id=$1',[id])).rows[0];if(!a)return missing();
  const tracks=(await pool.query(`SELECT ${fields} FROM music_tracks t JOIN creators c ON c.id=t.creator_id WHERE t.creator_id=$1 AND t.status='published' ORDER BY t.published_at DESC,t.id DESC LIMIT 50`,[id])).rows;
  return metadata({path:artistUrl(id),title:a.display_name+' | LAE-MUSIC',description:String(a.bio||'Published music by '+a.display_name+' on LAE-MUSIC.').slice(0,240),type:'profile',noindex:!tracks.length,html:wrap(`<h1>${escape(a.display_name)}</h1>${a.bio?`<p>${escape(a.bio)}</p>`:''}${tracks.length?songs(tracks):'<p>No published songs are available.</p>'}`)},env);
 }
 if(url.pathname==='/artists'){
  const artists=pool?(await pool.query("SELECT c.id,c.display_name,COUNT(t.id)::int AS track_count FROM creators c JOIN music_tracks t ON t.creator_id=c.id AND t.status='published' GROUP BY c.id ORDER BY c.display_name,c.id LIMIT 50")).rows:[];
  return metadata({path:'/artists',title:'Independent Creators | LAE-MUSIC',description:'Explore Creators with published music on LAE-MUSIC and browse their public recordings.',html:wrap('<h1>Creators on LAE-MUSIC</h1><p>Explore independent creators and their published recordings.</p>'+artists.map(a=>`<article class="panel"><h2>${link(artistUrl(a.id),a.display_name)}</h2><p>${escape(a.track_count)} published songs</p></article>`).join(''))},env);
 }
 const params=new URLSearchParams(url.searchParams);if(!params.has('limit'))params.set('limit','50');
 const catalog=pool?await require('./discovery').discover(pool,params):{tracks:[],next_cursor:null};
 const filtered=['q','genre','listening','cursor'].some(key=>url.searchParams.has(key));
 const next=catalog.next_cursor?(()=>{const q=new URLSearchParams(url.searchParams);q.set('cursor',catalog.next_cursor);return '<p>'+link('/discover?'+q,'More published songs')+'</p>';})():'';
 return metadata({path:url.pathname,title:'Discover Independent Music | LAE-MUSIC',description:'Browse published songs and independent Creators on LAE-MUSIC. Listen online without an account.',noindex:filtered,html:wrap('<h1>Discover music on LAE-MUSIC</h1>'+intro+songs(catalog.tracks)+next)},env);
}
async function renderDocument(pool,url,html,env={}){
 const result=await page(pool,url,env);if(!result)return {html,status:200,hashes:[]};
 const {html:body,...meta}=result,data=encode(meta),schema=encode(meta.structured_data);
 html=html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+escape(meta.title)+'</title>').replace(/<meta (?:name="(?:description|robots)"|property="og:[^"]+"|name="twitter:[^"]+")[^>]*>/g,'').replace(/<link rel="canonical"[^>]*>/g,'').replace(/<script id="public-information-schema"[^>]*>[\s\S]*?<\/script>/g,'');
 html=html.replace('</head>',()=>`<meta name="description" content="${escape(meta.description)}"><meta name="robots" content="${meta.robots}"><link rel="canonical" href="${escape(meta.canonical)}"><meta property="og:type" content="${meta.type}"><meta property="og:site_name" content="LAE-MUSIC"><meta property="og:title" content="${escape(meta.title)}"><meta property="og:description" content="${escape(meta.description)}"><meta property="og:url" content="${escape(meta.canonical)}"><meta property="og:image" content="${escape(meta.image)}"><meta name="twitter:card" content="summary_large_image"><script id="public-catalog-data" type="application/json">${data}</script><script id="public-information-schema" type="application/ld+json">${schema}</script></head>`);
 html=html.replace(/(<main id="page"[^>]*>)[\s\S]*?(<\/main>)/,(_match,open,close)=>open+'<div class="page-content">'+body+'</div>'+close);
 return {html,status:meta.status,noindex:meta.robots.startsWith('noindex'),hashes:[data,schema].map(s=>"'sha256-"+crypto.createHash('sha256').update(s).digest('base64')+"'")};
}
async function render(pool,url,html){return (await renderDocument(pool,url,html)).html;}
async function sitemap(pool,xml){
 const extra=['/discover','/artists'];
 if(pool){const [tracks,artists]=await Promise.all([pool.query("SELECT id FROM music_tracks WHERE status='published' ORDER BY id LIMIT 20000"),pool.query("SELECT DISTINCT creator_id AS id FROM music_tracks WHERE status='published' ORDER BY creator_id LIMIT 20000")]);extra.push(...tracks.rows.map(t=>songUrl(t.id)),...artists.rows.map(a=>artistUrl(a.id)));}
 return xml.replace('</urlset>',extra.map(path=>'<url><loc>'+escape(ORIGIN+path)+'</loc></url>').join('')+'</urlset>');
}
module.exports={page,renderDocument,render,sitemap};
