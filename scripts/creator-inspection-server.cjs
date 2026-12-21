'use strict';
// Keyless, read-only inspection of the production frontend. Sample personas
// are clearly labelled and never enter the production application or database.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {fixture:studioFixture}=require('./gospel-inspection-server.cjs');
const root=path.resolve(__dirname,'..');
const prepaidSimulation=require('./prepaid-inspection-fixture.cjs');
const ambassadorSimulation=require('./ambassador-inspection-fixture.cjs');
const simulation=require('./studio-inspection-fixture.cjs'),artistSimulation=require('./artist-inspection-fixture.cjs'),crypto=require('node:crypto');
const personas=['ambassador','ambassador-invitee','ambassador-graduate','admin','visitor','listener','premium','artist','affiliate','inactive-affiliate','paused-affiliate','listener-affiliate'];
const artist={id:'7',display_name:'Inspection Artist',email:'artist@inspection.invalid',country:'NG',bio:''};
const recording={id:'71',title:'Inspection recording',artist:artist.display_name,artist_id:artist.id,genre:'Gospel Praise',description:'Sample recording for interface inspection only.',plays:1248,status:'published',published_at:'2026-12-01',created_at:'2026-12-01'};
const agreement=require('../lib/creator-agreement').disclosure();
function inspectionLinks(){return JSON.parse(JSON.stringify(require('../lib/dashboard-data').productLinks(artist.id)).replaceAll('https://lae-music.com','https://lae-music-dashboard-inspection.onrender.com'));}
function fixture(p,url,persona='artist') {
 const hasArtist=['ambassador','ambassador-invitee','ambassador-graduate','artist','affiliate','inactive-affiliate','paused-affiliate'].includes(persona),hasListener=['listener','premium','listener-affiliate'].includes(persona);
 const eligible=['affiliate','paused-affiliate','listener-affiliate'].includes(persona),paused=persona==='paused-affiliate';
 const listener={id:'17',display_name:'Inspection Listener',email:'listener@inspection.invalid',...(persona==='premium'?{premium:{expires_at:'2099-01-01'}}:{})};
 const sub={artist_features_active:true,plan:'starter',uploads_used:1,upload_limit:6,additional_generation_usd:1,studio_generations_included:2,subscription:{expires_at:'2099-01-01'}};
 switch(p){
 case '/api/platform/session':return {artist:hasArtist?artist:null,listener:hasListener?listener:null,admin:false,launch:{offer_enabled:true,affiliate_enabled:!paused}};
 case '/api/site':return {site:{},config:{}};
 case '/api/platform/offline/capabilities':return {enabled:false,supported:false};
 case '/api/platform/capabilities':return {...studioFixture(p),offline_listening:false};
 case '/api/platform/artist-overview':return {artist,stats:{published:1,plays:1248,followers:18},tracks:[recording],activity:[]};
 case '/api/platform/creator-summary':return {currencies:[{currency:'USD',earned_minor:1250,available_minor:700},{currency:'NGN',earned_minor:0,available_minor:0}]};
 case '/api/artist/subscription':return sub;
 case '/api/platform/artist-profile':return {artist};
 case '/api/platform/discover':return {tracks:[recording],artists:[artist],genres:['Gospel Praise'],next_cursor:null};
 case '/api/platform/editorial':return {promotions:[],featured_tracks:[recording],featured_artists:[]};
 case '/api/music/artists':return {artists:[{...artist,tracks:1,track_count:1,plays:1248}]};
 case '/api/music/artist':return {artist,tracks:[recording]};
 case '/api/platform/library':return {playlists:[],likes:[recording],history:[recording]};
 case '/api/listener/favorites':return {artists:[]};
 case '/api/listener/comments':return {comments:[]};
 case '/api/listener/song-engagement':return {likes:3,liked:false};
 case '/api/listener/notifications':return {notifications:[]};
 case '/api/listener/push/key':return {enabled:false};
 case '/api/platform/artist-analytics':return {days:30,summary:{recorded_plays:1248,audience_identities:346,listener_plays:1000,guest_plays:248},daily:[{day:'2026-12-01',plays:600,audience_identities:170},{day:'2026-12-02',plays:648,audience_identities:176}],tracks:[{...recording,period_plays:1248,audience_identities:346,lifetime_plays:1248}],notice:'Sample analytics for interface inspection.'};
 case '/api/platform/studio/releases':return {imports_available:false,releases:[]};
 case '/api/platform/external-upload-packages':return require('../config/external-upload-packages.json');
 case '/api/platform/external-uploads':return {plans:require('../config/external-upload-packages.json').plans,active_subscription:null,remaining_uploads:0,launch_uploads_remaining:0,codes:[],history:[],rights:{approved:false,documents:[],declaration:'I hold the rights to distribute this recording.'},notice:''};
 case '/api/platform/membership':return {status:'active',active_subscription:{plan:'starter',starts_at:'2026-01-01',expires_at:'2099-01-01'},history:[],available_royalties_usd_minor:700,agreement,acceptance:{version:agreement.version,accepted_at:'2026-01-01'}};
 case '/api/artist/agreement':return agreement;
 case '/api/plans':return {plans:require('../lib/publishing-policy').packages()};
 case '/api/music/status':return {uploadsEnabled:true};
 case '/api/artist/comment-moderation':return {comments:[]};
 case '/api/platform/purchases':return {orders:[],purchases:[]};
 case '/api/platform/payments/capabilities':return {enabled:false};
 case '/api/platform/payments/checkouts':return {checkouts:[]};
 case '/api/platform/payments/refunds':return {cases:[]};
 case '/api/platform/manual-payments':return {payments:[]};
 case '/api/support/config':return {enabled:false};
 case '/api/platform/premium/plans':return {...require('../lib/premium-pricing').catalog(),price_status:require('../lib/premium-pricing').catalog().status,providers:[],live_payments:false};
 case '/api/platform/premium/status':return {active:persona==='premium',current:{starts_at:'2026-01-01',expires_at:'2099-01-01'},activity:{premium_streams:0},orders:[],entitlements:[]};
 case '/api/platform/premium/complaints':return {complaints:[]};
 case '/api/platform/financial-policy':return require('../lib/financial-policy').disclosure();
 case '/api/platform/finance':return {balances:{USD:{available_minor:700,held_minor:0},NGN:{available_minor:0,held_minor:0}},withdrawals:[],history:[],legacy_gift_kobo:0,payouts_enabled:false};
 case '/api/platform/artist-royalties':return {counts:{total_plays:1248,qualifying_premium_plays:1000,free_plays:248},estimated_minor:150,lifetime_finalized_minor:1250,lifetime_adjustments_minor:0,previous_month_finalized_minor:100,available_minor:700,estimate_issues:0,songs:[],finalized:[],adjustments:[],withdrawals:[],notice:'Sample records; no money is connected.'};
 case '/api/platform/notifications':return {unread:1,next_before:null,notifications:[{id:'1',kind:'studio',title:'Your recording is ready',message:'Review your saved Studio draft.',event_at:'2026-12-10',destination:'/workspace?tab=releases',read_at:null}]};
 case '/api/platform/launch/announcements':return {unread:1,announcements:[{id:'sample-announcement',title:'Creator update',message:'This is a sample announcement for the combined notification centre.',published_at:'2026-12-09',read_at:null}]};
 case '/api/platform/launch/state':return {onboarded:true,claim:null,slot:null,promotion_enabled:false,generations:{free:0,paid:2},growth:{}};
 case '/api/platform/launch/growth':return {visit_days:1,checked:[],week:'2026-12-07'};
 case '/api/platform/launch/status':return {remaining:0,enabled:false};
 case '/api/platform/account/security':return {email:hasArtist?artist.email:listener.email,email_verified_at:'2026-01-01',email_delivery_enabled:false,linked_roles:[],sessions:[{security_id:'sample-session',current:true,client_label:'Inspection browser',created_at:'2026-12-01',expires_at:'2099-01-01'}]};
 case '/api/platform/account/roles':return {artist:hasArtist?artist:null,listener:hasListener?listener:null,linked:false,available_roles:['artist','listener']};
 case '/api/platform/social/connections':return {connections:[],providers:[]};
 case '/api/platform/social/providers':return {providers:[]};
 case '/api/platform/partners/eligibility':return {eligible,qualified:eligible,registered:eligible,registration_free:true};
 case '/api/platform/dashboard/affiliate':return {enabled:!paused,identity:hasArtist||persona==='listener-affiliate'?artist.id:null,eligibility:{eligible,qualified:eligible,registered:eligible},
   links:hasArtist||persona==='listener-affiliate'?inspectionLinks():null,
   policy:require('../lib/affiliate-framework').disclosure(),accounting:require('../tests/partner-accounting-browser-fixture.cjs').fixture(url.searchParams.get('quarter')||undefined,url.searchParams.get('records')||'live'),milestones:{total_indirect_downlines:2,indirect_premium_listeners:1,verified_indirect_paying_creators:0,progress:require('../lib/creator-milestones').progress(0),rewards:[],rewards_earned_minor:0},counts:{direct:eligible?3:0,indirect:eligible?2:0,qualified:eligible?2:0},totals:[{currency:'USD',earned_minor:eligible?500:0}],
   wallet:hasArtist||persona==='listener-affiliate'?{balances:{USD:{available_minor:eligible?300:0,withdrawable_minor:eligible?300:0,pending_minor:eligible?200:0},NGN:{available_minor:0,withdrawable_minor:0,pending_minor:0}},requests:[]}:null,
   referrals:eligible?[{display_name:'Sample referral',level:1,qualified:true,created_at:'2026-12-01'}]:[],commissions:eligible?[{source_kind:'premium_direct',currency:'USD',amount_minor:500,status:'available',created_at:'2026-12-01'}]:[]};
 case '/api/platform/affiliate-payouts':return {minimums:{USD:400,NGN:500000},bank_verification_available:false,mode:'live',balances:{USD:{available_minor:300,withdrawable_minor:300,pending_minor:200,reserved_minor:0},NGN:{available_minor:0,withdrawable_minor:0,pending_minor:0,reserved_minor:0}},requests:[]};
 case '/api/platform/affiliate-payouts/banks':return {banks:[]};
 case '/api/platform/business':return url.searchParams.has('page')?require('../lib/public-information').page(url.searchParams.get('page'),{preview:true}):require('../lib/publishing-policy').disclosure();
 }
 if(p==='/api/platform/currencies'||p==='/api/platform/pricing')return studioFixture(p);
 if(p.startsWith('/api/music/track/'))return {track:recording};
 if(p==='/api/platform/public-page')return null;
 return studioFixture(p);
}
function tone(){const count=8000*12,b=Buffer.alloc(44+count*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(count*2,40);for(let i=0;i<count;i++)b.writeInt16LE(Math.round(Math.sin(2*Math.PI*330*i/8000)*1500),44+i*2);return b;}
function createServer({prepaid=true,prepaidRates}={}){return http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://inspection.invalid'),p=url.pathname;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 const send=(status,data,type='application/json')=>{res.writeHead(status,{'Content-Type':type});res.end(req.method==='HEAD'?undefined:Buffer.isBuffer(data)||typeof data==='string'?data:JSON.stringify(data));};
 const cookie=req.headers.cookie||'',sessionId=cookie.match(/(?:^|;\s*)lae_inspection_session=([a-f0-9-]{36})/)?.[1]||crypto.randomUUID();
 const state=simulation.session(sessionId),origin=(req.headers['x-forwarded-proto']==='https'?'https':'http')+'://'+req.headers.host;
 const selected=(p==='/inspection'?url.searchParams.get('role'):null)||cookie.match(/(?:^|;\s*)lae_inspection_role=([a-z-]+)/)?.[1],persona=personas.includes(selected)?selected:'artist';
 if(!cookie.includes('lae_inspection_session='))res.setHeader('Set-Cookie','lae_inspection_session='+sessionId+'; Path=/; SameSite=Strict; HttpOnly');
 if(p==='/inspection'){
  if(url.searchParams.has('reset'))simulation.reset(sessionId);
  if(url.searchParams.has('role')){res.writeHead(302,{'Set-Cookie':['lae_inspection_role='+persona+'; Path=/; SameSite=Strict; HttpOnly','lae_inspection_session='+sessionId+'; Path=/; SameSite=Strict; HttpOnly'],Location:({ambassador:'/ambassador',ambassadorAdmin:'/admin/console?section=ambassadors',credits:'/credits',affiliate:'/partners',admin:'/admin/console?section=prepaid',profile:'/workspace?tab=settings&view=profile',upload:'/workspace?tab=music&view=upload',studio:'/studio','music-studio':'/studio?tab=music'})[url.searchParams.get('next')]||(['visitor'].includes(persona)?'/':['listener','premium','listener-affiliate'].includes(persona)?'/library':'/workspace')});return res.end();}
  return send(200,'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>LAE-MUSIC inspection controls</title><link rel="stylesheet" href="/web/ui.css"><link rel="stylesheet" href="/inspection.css"></head><body class="inspection-controls"><main><h1>Inspection controls</h1><p>Sample accounts and figures only. No production database, payments or paid API calls are connected. Generation examples and persona results are simulated and labelled. Audio is a synthetic tone. Voice uploads are discarded after validation; no voice training occurs here. Profile edits and photos are held only in this preview session’s memory. Music upload files are validated and discarded; publishing is simulated. To test publishing, use code AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA and title Inspection recording with your own permitted MP3/M4A.</p><p><a href="/inspection?role=ambassador&amp;next=ambassador">Founding Ambassador sample</a> · <a href="/inspection?role=ambassador-graduate&amp;next=ambassador">Graduate sample</a> · <a href="/inspection?role=ambassador-invitee&amp;next=ambassador">Invitation sample (DEMO-FOUNDING-2027)</a> · <a href="/inspection?role=admin&amp;next=ambassadorAdmin">Ambassador management</a></p><p><a href="/studio">Open Studio</a> · <a href="/workspace">Open approved dashboard</a> · <a href="/workspace?tab=settings&amp;view=profile">Artist Profile</a> · <a href="/workspace?tab=music&amp;view=upload">Upload Music</a> · <a href="/inspection?reset=1">Reset sample allowances</a></p><nav aria-label="Sample accounts">'+personas.map(role=>'<p><a href="/inspection?role='+role+'">'+role.replaceAll('-',' ')+'</a></p>').join('')+'</nav></main></body></html>','text/html; charset=utf-8');
 }
 if(!['GET','HEAD'].includes(req.method)){
  if(!['ambassador','ambassador-invitee','ambassador-graduate','admin','artist','affiliate','inactive-affiliate','paused-affiliate','listener-affiliate'].includes(persona))return send(403,{error:'Open the artist sample on the inspection controls page.'});
  try{if(prepaid&&p==='/api/music/sonic/create')prepaidSimulation.beforeGeneration(state,persona);const mock=await ambassadorSimulation.mutate(req,p,state,persona)||(prepaid?await prepaidSimulation.mutate(req,p,url,state,persona,prepaidRates):null)||await artistSimulation.mutate(req,p,url,state)||await simulation.mutate(req,p,url,state);if(prepaid&&p==='/api/music/sonic/create')prepaidSimulation.afterGeneration(state,persona);return send(mock?200:405,mock||{error:'This action is not connected in inspection.'});}catch(error){return send(error.status||400,{error:error.message});}
 }
 if(p==='/health')return send(200,{status:'ok',inspection_only:true,paid_calls_possible:false,database_connected:false,source_commit:process.env.RENDER_GIT_COMMIT||null,groups:14,styles:70,lyrics_types:require('../lib/studio-launch').catalogue().lyrics_types.length});
 if(p==='/robots.txt')return send(200,'User-agent: *\nDisallow: /\n','text/plain');
 if(p==='/inspection-init.js')return send(200,"localStorage.setItem('lae_listening_preferences_v1',JSON.stringify({version:1,selections:[]}));",'text/javascript');
 if(p==='/inspection.css')return send(200,'.inspection-controls main{max-width:720px;margin:40px auto;padding:20px;line-height:1.7}.inspection-controls a{color:#f5cc6d}', 'text/css');
 if(p==='/api/music/sonic/output'){res.setHeader('Content-Disposition','attachment; filename=inspection-synthetic-tone.mp3');return send(200,fs.readFileSync(path.join(root,'tests/fixtures/offline-tone.mp3')),'audio/mpeg');}
 if(p==='/api/music/tracks/71/stream')return send(200,{url:'http'+(req.headers['x-forwarded-proto']==='https'?'s':'')+'://'+req.headers.host+'/api/music/stream/71'});
 if(p==='/api/artist/photo')return state.artistPhoto?send(200,state.artistPhoto.bytes,state.artistPhoto.mime):send(200,fs.readFileSync(path.join(root,'web/artwork.svg')),'image/svg+xml');
 if(p.endsWith('/cover-image'))return send(200,fs.readFileSync(path.join(root,'web/artwork.svg')),'image/svg+xml');
 if(p==='/api/music/tracks/71/audio'||p==='/api/music/stream/71')return send(200,tone(),'audio/wav');
 if(p==='/api/platform/public-page')return send(404,{error:'No production metadata in inspection.'});
 if(p.startsWith('/api/')){try{let data=ambassadorSimulation.read(p,url,state,persona,origin)||(prepaid?await prepaidSimulation.read(p,url,state,persona,origin,prepaidRates):null)||artistSimulation.read(p,state,simulation.read(p,url,state,origin)||fixture(p,url,persona));if(p==='/api/platform/session')data={...data,ambassador_member:ambassadorSimulation.isMember(state,persona),prepaid_enabled:prepaid,...(persona==='admin'?{admin:true,admin_user:{role:'owner',source:'shared_key'},artist}:{} )};return send(data?200:503,data||{error:'This action is not connected in the read-only inspection.'});}catch(error){console.error('Inspection fixture failed:',p,error.message);return send(500,{error:'Inspection fixture unavailable.'});}}
 if(p.startsWith('/web/')){let name;try{name=path.resolve(root,'.'+decodeURIComponent(p));}catch{return send(400,{});}if(!name.startsWith(path.join(root,'web')+path.sep)||!fs.existsSync(name)||!fs.statSync(name).isFile())return send(404,{});const type={'.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.woff2':'font/woff2'}[path.extname(name)]||'application/octet-stream';return send(200,fs.readFileSync(name),type);}
 if(p==='/favicon.ico')return send(204,'');
 return send(200,fs.readFileSync(path.join(root,'web/index.html'),'utf8').replace('</head>','<script src="/inspection-init.js"></script></head>'),'text/html; charset=utf-8');
});}
module.exports={createServer,fixture,personas};
if(require.main===module)createServer().listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('Read-only creator dashboard inspection on port '+(Number(process.env.PORT)||3000)));
