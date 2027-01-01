'use strict';
const fs=require('node:fs'),path=require('node:path');
const plan=require('./recording-plan');
const root=path.join(__dirname,'../web');
const basic=new Set(['natural-recording.css','natural-recording.js','natural-recording-worklet.js','natural-recording-audio.js','natural-studios.js','pro.css','studio-upgrade.js','studio-guide.css','vendor/lamejs-license.txt']);
const pro=new Set(['natural-recording-process.js','natural-recording-demo.js','natural-podcast.js','vendor/lamejs-1.2.7.js','pro.js','pro-capture.js','pro-audio.js','pro-store.js','pro-keys.js','pro-timeline.js']);
const types={'.css':'text/css','.js':'application/javascript','.json':'application/json','.mp3':'audio/mpeg','.txt':'text/plain','.webp':'image/webp','.html':'text/html'};
const pages=new Map([['/studio/recording','natural-recording.html'],['/studio/podcast','natural-recording.html'],['/studio/stems','natural-recording.html'],['/studio/upgrade','studio-upgrade.html'],['/studio/how-to/basic','guide-basic.html'],['/studio/how-to/professional','guide-professional.html']]);
async function handle(req,res,url,{pool,me,json}){
 const p=url.pathname;
 const file=p.startsWith('/web/')?p.slice(5):'';
 const paid=pro.has(file)||/^sounds\/(bank\.json|[a-z0-9_-]+\.mp3)$/.test(file);
 const page=pages.get(p);
 const session=p==='/api/recording/session';
 if(!page&&!session&&!paid&&!basic.has(file)&&!/^studio-guide\/[a-z0-9-]+\.webp$/.test(file))return false;
 if(!['HEAD','GET'].includes(req.method)){json(res,405,{error:'Read only.'});return true;}
 const studio=page==='natural-recording.html';
 const upgrade=p==='/studio/upgrade';
 const user=(session||paid||studio||upgrade)?await me(req):null;
 const access=user?await plan.access(pool,user.id):null;
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(session){
   json(res,200,{signed_in:!!user,professional_until:access?.expires_at||null,complimentary:access?.complimentary===true,sources:[],jobs:[],local_separation:false,paid_separation_enabled:false});
   return true;
 }
 if(upgrade&&access?.complimentary){
   res.writeHead(302,{Location:'/studio/recording?mode=pro'});res.end();return true;
 }
 if(paid&&!access){json(res,403,{error:'Professional Studio access required.'});return true;}
 if(!access&&(p==='/studio/podcast'||(p==='/studio/recording'&&url.searchParams.get('mode')==='pro'))){
   res.writeHead(302,{Location:'/studio/upgrade'});res.end();return true;
 }
 const name=page||file;
 if(page)res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; media-src 'self' blob:; img-src 'self' data:");
 let data;
 try{data=await fs.promises.readFile(path.join(root,name));}catch{json(res,404,{error:'Studio file unavailable.'});return true;}
 if(page){
   data=Buffer.from(data.toString().replace('</head>','<link rel="stylesheet" href="/web/customer-support.css"><script type="module" src="/web/customer-support.js"></script></head>'));
 }
 if(studio){
   const owner=user?String(user.id):'guest';
   if(!/^(guest|[0-9]+)$/.test(owner))throw Error('Invalid studio account');
   let html=data.toString().replace('<body>',`<body data-owner="${owner}" data-tier="${access?'pro':'basic'}">`);
   if(!access)html=html.replace(/<script[^>]*src="\/web\/([^"]+)"[^>]*><\/script>/g,(s,f)=>pro.has(f)?'':s)
      .replace('Simple Mode</button>','Basic · Free</button>').replace('Professional Mode</button>','Professional · $2/mo</button>')
      .replace('04</b> Mix &amp; master','03</b> Mix &amp; download');
   data=Buffer.from(html);
 }
 res.writeHead(200,{'Content-Type':types[path.extname(name)],'Content-Length':data.length});
 res.end(req.method==='HEAD'?undefined:data);return true;
}
module.exports={handle};
