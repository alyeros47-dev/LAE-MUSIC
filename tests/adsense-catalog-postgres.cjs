'use strict';
const target=require('./ci-database.cjs').ciDatabase(),{Pool}=require('pg'),assert=require('node:assert/strict'),crypto=require('node:crypto');
(async()=>{const root=new Pool({connectionString:target.href}),schema='public_catalog_'+crypto.randomBytes(5).toString('hex');await root.query('CREATE SCHEMA '+schema);const pool=new Pool({connectionString:target.href,options:'-c search_path='+schema});
 try{await require('./legacy-bootstrap.cjs').bootstrap(pool);await require('../lib/migrations').migrate(pool);const app=await require('./runtime.cjs').runtime({pool,legacyLaunchFixture:false,env:{NODE_ENV:'test',STUDIO_RELEASE_WORKER_ENABLED:'false'}});
 const a=(await pool.query("INSERT INTO creators(display_name,email,password_salt,password_hash,plan,bio) VALUES('Isolated Catalogue Artist','catalogue@isolated-ci.invalid','fixture-salt','fixture-hash','starter','An artist supplied biography.') RETURNING id")).rows[0].id;
 const add=async(title,status)=> (await pool.query("INSERT INTO music_tracks(creator_id,title,genre,description,audio_key,audio_mime,audio_bytes,status,published_at) VALUES($1,$2,'Gospel','An artist supplied song description.',$3,'audio/mpeg',2048,$4,NOW()) RETURNING id",[a,title,'isolated/'+crypto.randomUUID(),status])).rows[0].id;
 const song=await add('Published fixture recording','published'),draft=await add('PRIVATE DRAFT MUST NOT LEAK','pending_upload');
 for(const p of ['/','/discover','/artists','/artists?id='+a,'/discover?track='+song]){const r=await app.request(p);assert.equal(r.status,200,p);assert(r.text.includes('Isolated Catalogue Artist'));assert(!r.text.includes('PRIVATE DRAFT MUST NOT LEAK'));assert.match(r.text,/<main[\s\S]*?<h1>/);assert.equal((await app.request(p,{headers:{'user-agent':'Googlebot'}})).text,r.text);}
 assert.equal((await app.request('/discover?track='+draft)).status,404);assert.equal((await app.request('/artists?id=999999999')).status,404);
 const before=(await app.request('/sitemap.xml')).text;assert(before.includes('/discover?track='+song));assert(!before.includes('/discover?track='+draft));assert(before.includes('/artists?id='+a));
 const data=await app.request('/api/platform/public-page?path='+encodeURIComponent('/discover?track='+song));assert.equal(data.status,200);assert.equal(data.json().canonical,'https://lae-music.com/discover?track='+song);
 await pool.query("UPDATE music_tracks SET status='pending_upload' WHERE id=$1",[song]);assert.equal((await app.request('/discover?track='+song)).status,404);assert(!(await app.request('/sitemap.xml')).text.includes('/discover?track='+song));
 console.log('PASS real disposable PostgreSQL: public HTML, artist/song metadata, Googlebot parity, published-only sitemap, draft privacy and immediate unpublication visibility. No provider requests or production database access.');
 }finally{await pool.end();await root.query('DROP SCHEMA '+schema+' CASCADE');await root.end();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
