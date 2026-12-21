'use strict';
// Public copy and search metadata only. Financial services remain authoritative.
const crypto=require('node:crypto');
const ORIGIN='https://lae-music.com';
const PATHS=['/','/about','/how-it-works','/creator-royalty-pool','/affiliate-program','/start','/credits','/premium','/publishing-policy','/faq','/privacy','/terms','/contact','/external-upload-packages','/delete-account','/creator-agreement'];
const CONTENT_PATHS=['/about','/about-us','/business','/how-it-works','/creator-royalty-pool','/affiliate-program','/publishing-policy','/faq','/privacy','/privacy-policy','/terms','/terms-of-service','/contact','/contact-us','/delete-account'];
const aliases={'/about-us':'/about','/business':'/about','/get-started':'/start','/index.html':'/','/privacy-policy':'/privacy','/terms-of-service':'/terms','/contact-us':'/contact'};
const PRIVATE_PATHS=new Set(['/pay','/join','/account','/workspace','/dashboard','/earnings','/studio','/music-prompt-studio','/music-prompt-studio.html','/partners','/affiliate','/affiliate/register','/affiliate/login','/affiliate-dashboard','/affiliate-links','/library','/listener/account','/listener/dashboard','/offline','/recover','/verify-email','/referral-demo','/artist','/artist.html','/artist/profile-photo']);
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=value=>JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const link=(href,label)=>`<a class="button secondary" href="${e(href)}" data-nav>${e(label)}</a>`;
const section=(title,body)=>`<section class="panel"><h2>${e(title)}</h2>${body}</section>`;
const p=text=>`<p>${e(text)}</p>`;
const list=items=>`<ul>${items.map(item=>`<li>${e(item)}</li>`).join('')}</ul>`;
// Public display names only. Keep signed terms, their hashes and policy fields unchanged.
const creatorCopy=text=>text.replace(/\ban artist\b/g,'a Creator').replace(/\bartist(s?)\b/gi,'Creator$1');
function page(pathname,{preview=false}={}){
 const path=aliases[pathname]||pathname;if(!PATHS.includes(path))return null;
 const business=require('./publishing-policy').disclosure(),affiliate=require('./affiliate-framework').disclosure();
 const controls=require('./launch-release').publicSettings();
 // The live request supplies the current administrator-configured price and validity.
 // Defaults describe the approved credit model when rendering without a database.
 const prepaid={unit_minor:75,minimum_quantity:2,validity_days:30,referral_days:90,...controls.prepaid};
 const {CREDITS_PER_GENERATION:creditsPerGeneration,QUICK}=require('./prepaid-credits');
 const minimum=prepaid.minimum_quantity*creditsPerGeneration,money=minor=>'$'+(minor/100).toFixed(2);
 const generation=`${creditsPerGeneration} credits per music generation`;
 const pricing=`One standard music generation costs ${money(prepaid.unit_minor)} and uses ${creditsPerGeneration} LAE-MUSIC credits. The minimum purchase is ${money(prepaid.unit_minor*prepaid.minimum_quantity)} for ${minimum} credits.`;
 const validity=`Each credit purchase is valid for ${prepaid.validity_days} days from confirmed payment. Unused credits expire without rollover. A new purchase does not extend earlier expiry dates. There is no compulsory music-generation subscription or automatic renewal.`;
 const currency='USD is the base currency. Where a supported local payment currency is available, the credit store shows its current equivalent. Applicable payment processing charges are added separately, and the exact total is shown before payment confirmation.';
 const publishing='Publish your completed Studio recordings using their account-linked upload codes. Publishing eligibility, Creator membership allowances and rights checks still apply. Music credits pay for generation and do not replace publishing entitlements. Existing purchased benefits retain their recorded terms.';
 const creation='Create original Gospel songs with vocals, or choose Beat / Instrumental for original gospel beats, worship instrumentals, prayer music, piano instrumentals and backing tracks.';
 const paymentNotice='Commissions begin as pending. Available funds depend on verified settlement and payment review. Withdrawal fees and the amount you will receive are shown before confirmation; completed payments appear in your transaction history.';
 const affiliateSteps=['Create or sign in to your account.',`Buy at least ${minimum} music credits and complete a successful music generation.`,...(controls.affiliate_upgrade?.enabled?['Publish the completed recording using your Creator publishing access.']:[]),'Complete the eligibility steps shown in your Affiliate Dashboard and accept the programme terms.','Activate your free affiliate account, then copy or share your unique referral link or code.'];
 // New first/repeat rates and the invitation-only programme are not public offers.
 const referralCopy='Eligible affiliates can earn direct commissions from verified music-credit purchases by customers they introduce. Your Affiliate Dashboard and accepted terms show the applicable rate and eligibility rules. Previously recorded earnings and guaranteed rates are preserved.';
 const royalty=()=>section('Streaming royalties',p('Published music can earn royalties from qualifying Premium listening. After applicable costs and allocations, remaining eligible streaming revenue is split '+affiliate.artist_percent_of_remaining+'% to the Creator Royalty Pool and '+(100-affiliate.artist_percent_of_remaining)+'% to LAE-MUSIC. The pool is shared according to verified, eligible streams.')+p('Statements are calculated at month-end, followed by seven full UTC days for checks. Refunds, disputed activity and adjustments can affect eligible revenue. Payment requires verified, settled funds. There is no fixed payment for every stream.'));
 const creditInfo=()=>section('Music credits',p(pricing)+p(validity)+p(currency)+link('/credits','Buy Credits'));
 const creditPackages=()=>section('Credit prices',p(generation)+list(QUICK.filter(n=>n>=minimum).map(n=>`${n.toLocaleString('en-US')} credits — ${money(n/creditsPerGeneration*prepaid.unit_minor)}.`))+p(`Choose a listed package or a custom quantity of at least ${minimum} credits, in multiples of ${creditsPerGeneration}.`)+p(validity)+p(currency)+link('/credits','Buy Credits'));
 const referrals=()=>section('Affiliate opportunities',p(referralCopy)+p('Participation is free and voluntary. Registration, free credits and recruitment alone do not earn commissions.')+link('/affiliate-program','Affiliate programme'));
 const steps=()=>section('Create and publish',`<ol>${[
  'Create a free creator account or sign in to your existing account.',
  'If you need more generations, buy music credits. Review the quantity, expiry and full payment total before paying.',
  'For a song with vocals, enter your lyrics and style or use the separate Lyrics Studio. For instrumental music, choose Beat / Instrumental and describe your instruments, rhythm and atmosphere.',
  `Review your settings and confirm the ${creditsPerGeneration}-credit music generation. Play or download the completed audio in the Studio.`,
  'Use the matching upload code to publish an eligible recording from your Creator Dashboard. Share your song link with listeners.'
 ].map(t=>`<li>${e(t)}</li>`).join('')}</ol>`+p(publishing));
 let title,description,heading,body='',type='WebPage';
 if(path==='/'){
  title='LAE-MUSIC | Create Songs, Beats and Instrumentals';heading='LAE-MUSIC';description=creation+' Publish eligible music, discover creators and earn eligible streaming royalties.';
 }else if(path==='/about'){
  title='About LAE-MUSIC | Create, Publish and Listen';heading='About LAE-MUSIC';type='AboutPage';description='Create original Gospel songs, beats and instrumentals, publish eligible music and discover independent creators.';
  body=section('Music for creators and listeners',p('LAE-MUSIC helps independent creators make original music, publish eligible recordings and reach listeners. Creating a Creator account is free; joining does not sign you to a record label.')+p(creation))+section('Make music your way',p('Bring your own original lyrics and musical direction, or use Lyrics Studio to prepare them. Instrumental mode does not require lyrics or a singing voice. Lyrics allowances are separate from music-generation credits.')+p(pricing)+link('/studio','Music Studio')+link('/credits','Buy Credits'))+section('Publish and earn',p(publishing)+p('Creators can earn eligible streaming royalties. Earnings depend on verified listening and revenue, rather than uploading alone.')+link('/how-it-works','How it works'))+section('Discover and listen',p('Browse published songs and Creator profiles without registering. Free listeners can stream online. Premium listening and its offline benefits are separate from music-creation credits.')+link('/premium','Premium listening'))+referrals();
 }else if(['/start','/credits','/how-it-works'].includes(path)){
  const guide=path==='/how-it-works';title=guide?'How LAE-MUSIC Works | Songs, Instrumentals and Publishing':path==='/credits'?'LAE-MUSIC Music Credits | Buy Credits':'LAE-MUSIC Music Credits | Prices and Validity';heading=guide?'How LAE-MUSIC works':'Music Credits';description=guide?'Create original music, publish eligible recordings and understand streaming royalties.':pricing;
  body=(guide?section('Choose what to create',p(creation))+steps()+creditInfo()+royalty():creditPackages()+section('Create with your credits',p(creation)+p('Songs with vocals and instrumental requests both use '+creditsPerGeneration+' credits per standard generation, including the versions returned by the provider. Lyrics Studio allowances are separate.')+link('/studio','Music Studio'))+section('Publishing and existing benefits',p(publishing)+link('/creator-agreement','Creator Agreement')))+referrals();
  if(guide)body=section('Start as a Creator',
   p('Register free or use your existing account. You can create Gospel music, publish eligible recordings and earn royalties from qualifying Premium listening. You do not need an invitation code to register.')+
   link('/join?role=creator&mode=register','Register as a Creator')+' '+link('/join?role=creator&mode=signin','Sign in'))+
   section('Check your launch benefits',
    p('Verify your email and open Launch benefits in your Creator Dashboard. The first 100 eligible verified Creators can choose one of these options while places are available.')+
    list(['Upload five existing songs you have the rights to publish.','Use one free generation to create up to two songs for publication.'])+
    p('Choose once. You can publish one promotional song every 24 hours. Review the Creator Agreement before publishing. Your dashboard shows which benefits are available to you.')+
    link('/workspace?tab=growth&view=benefits','Launch benefits')+' '+link('/creator-agreement','Creator Agreement'))+body;
 }else if(path==='/creator-royalty-pool'){
  heading='Creator Royalty Pool';
  title=heading+' | LAE-MUSIC';
  description='Learn how qualifying Premium streams contribute to your monthly earnings.';
  body=royalty()+section('How your share works',
    p('Your share depends on the qualifying streams your published music receives compared with all qualifying streams in the same pool for that month.')+
    p('For example, if the Creator Royalty Pool holds $1,000 and your music accounts for 2% of its qualifying streams, your share would be $20 before any adjustments. This example does not guarantee income.'))+
   section('From publishing to payment',
    list(['Publish music you have the rights to share.','Share your song with listeners. Free plays and artificial activity do not count as qualifying Premium streams.','Open Earnings in your Creator Dashboard and select Royalties to review your statements.'])+
    link('/workspace?tab=earnings&view=royalties','View my royalties')+' '+link('/publishing-policy','Publishing policy'));
 }else if(path==='/affiliate-program'){
  title='LAE-MUSIC Affiliate Programme | Referrals and Eligibility';heading='Affiliate programme';description='Learn how eligible LAE-MUSIC customers activate a free affiliate account and share their referral link.';
  body=section('Activate your affiliate account',`<ol>${affiliateSteps.map(t=>`<li>${e(t)}</li>`).join('')}</ol>`+link('/partners','Affiliate Dashboard'))+section('How referrals work',p(referralCopy)+p(`A referral link can be remembered for ${prepaid.referral_days} days before registration. A valid referral code can also be entered when registering. Once linked to a registered account, the original referral relationship is kept across devices and browsers; later links do not replace it.`))+section('Payments and withdrawals',p('Only verified eligible purchases count. Separate payment processing charges are excluded. Failed payments, refunds, chargebacks, self-referrals and fraudulent transactions do not qualify. Registration and free credits do not earn commissions.')+p(paymentNotice));
 }else if(path==='/premium'){
  const premium=require('./premium-pricing').catalog();title='LAE-MUSIC Premium Listening | Prices and Offline Music';heading='Premium listening';description='Compare fixed-term Premium listening passes, ad-free playback and supported offline listening.';
  body=section('Choose your listening pass',list(premium.plans.map(x=>`${x.name}: ${money(x.usd_minor)} for ${x.days} ${x.days===1?'day':'days'}.`))+p('The checkout shows the payment currency and total before you pay. Premium access starts after payment is confirmed.'))+section('What Premium includes',p('Ad-free playback and in-app offline listening on supported devices while access is active. Offline saves require periodic online verification. They are not unrestricted audio exports or public-performance rights.'))+section('Renewals and music creation',p('Premium passes have a fixed term; automatic renewal is off. Music-generation credits, Creator publishing entitlements and Premium listening are separate. Buying one does not automatically purchase the others.')+link('/credits','Music Credits'));
 }else if(path==='/faq'){
  title='LAE-MUSIC FAQs | Credits, Music Creation and Publishing';heading='Help Centre';description='Answers about music credits, songs and instrumentals, publishing, listening and referrals.';
  const faqs=[
   ['How much does music generation cost?',pricing],
   ['How can I buy credits?',`Select a package or enter a custom quantity of at least ${minimum} credits in multiples of ${creditsPerGeneration}. Confirm the ${prepaid.validity_days}-day validity and review the full payment total. Credits are added after payment is verified. ${currency}`],
   ['When do credits expire?',validity+' Available balances and expiry dates are shown in your account.'],
   ['Can I create music without vocals?','Yes. Select Beat / Instrumental in Music Studio, then enter a title, describe your music and choose a supported duration. Lyrics and a singing voice are not required. '+generation+'.'],
   ['Can I use my own lyrics or voice?','Yes. Enter original lyrics and musical direction directly in Music Studio. You can also select your verified, provider-ready voice persona when available. You must have permission to use the lyrics, voice and other material you supply. Lyrics Studio has its own separate allowance.'],
   ['What happens if generation fails?','A confirmed platform or provider failure restores the reserved music-generation allowance under the existing review process. A request awaiting confirmation stays reserved while its outcome is checked.'],
   ['Can I publish my music and earn royalties?',publishing+' Eligible Premium streams can contribute to royalties. There is no fixed amount for every stream.'],
   ['Can I upload music made elsewhere?','Eligible original recordings and external AI music use the existing separate external-upload packages and account-linked upload codes. You must hold distribution and monetization rights.'],
   ['Do I need a subscription to generate music?','No compulsory music-generation subscription is required. Creator memberships and listener Premium passes retain their separate benefits and recorded terms.'],
   ['How do I become an affiliate?','Buy qualifying music credits, successfully generate music and complete the eligibility steps shown in your Affiliate Dashboard. Accept the terms and activate your free affiliate account to copy or share your link.'],
   ['How do affiliate withdrawals work?',paymentNotice],
   ['Where can I get help?','Use the Help button or Contact page. Include your account email and relevant payment or song reference, never your password.']
  ];
  body=section('Common questions',faqs.map(([q,a])=>`<details><summary>${e(q)}</summary>${p(a)}</details>`).join(''))+link('/credits','Buy Credits')+link('/contact','Contact us');
 }else if(path==='/external-upload-packages'){
  title='LAE-MUSIC External Upload Packages | Prices and Music Rights';heading='External music upload packages';description='Existing annual upload packages for eligible original recordings and music made outside LAE-MUSIC.';
  body=section('For music made outside LAE-MUSIC',list(Object.values(require('../config/external-upload-packages.json').plans).map(x=>`${x.name} — ${money(x.usd_minor)}/year: ${x.songs} songs.`))+p('These packages do not include Studio generations. Each song needs its own account-linked upload code. One upload slot is used only after successful publication. Existing package limits and renewal terms apply.'))+section('Rights and royalties',p('Your license must permit distribution and monetization, and you must hold the necessary rights. Eligible published recordings may earn streaming royalties. Supporting rights documents require approval before the first royalty withdrawal.')+link('/publishing-policy','Publishing policy'));
 }else if(path==='/publishing-policy'){
  title='LAE-MUSIC Publishing Policy | Music Rights, Codes and Refunds';heading='Publishing policy';description='Understand Studio publishing codes, external uploads, music rights, moderation and refunds.';
  body=section('Publish your music',p(publishing)+p(business.publishing_notice)+p('Both vocal songs and instrumentals use the completed generation record and matching audio. A one-use code cannot publish an unrelated recording.'))+section('Rights and moderation',p(business.rights_notice)+p('Use the report option on a song or contact us about a copyright concern. Include the song link, the original work, your contact details and the reason for your complaint. Existing review and takedown procedures apply.')+link('/contact','Contact and copyright support'));
  const policy=require('./financial-policy').disclosure();body+=`<section class="panel" id="refunds"><h2>Refund policy</h2>${['complaints','royalties','artist','premium','studio','currency'].map(k=>p(creatorCopy(policy[k]))).join('')}</section>`;
 }else if(path==='/creator-agreement'){
  const agreement=require('./creator-agreement').disclosure();title=agreement.title+' | LAE-MUSIC';heading='Music Creator Agreement';description='This reading copy uses Creator for your account role. Your membership page shows the original wording for acceptance.';
  // The membership acceptance screen retains the original versioned agreement.
  body=section(agreement.title,p('Version '+agreement.version)+agreement.sections.map(s=>'<h3>'+e(s.title)+'</h3>'+p(creatorCopy(s.text))).join(''));
 }else{
  const legal=require('./site-legal').page(path);if(!legal)return null;title=legal.title;description=legal.description;heading=legal.heading;body=legal.html;type=legal.type||'WebPage';
  if(path==='/terms')body=body.replace(/<section class="panel"><h2>Subscriptions and creation<\/h2>[\s\S]*?<\/section>/,section('Music credits and subscriptions',p(pricing)+p(validity)+p(currency)+p('Both songs with vocals and beats/instrumentals use the same standard generation allowance. Lyrics allowances, Creator publishing memberships and listener subscriptions remain separate. Existing purchased benefits retain their original terms. Confirmed platform or provider errors restore reserved credits under the existing review process.')))+section('Direct referrals',p(referralCopy)+p('Verified payments, permanent account attribution, settlement checks and refund adjustments govern eligibility. '+paymentNotice));
 }
 if(path!=='/')body=`<div class="page-heading"><div><span class="eyebrow">CREATE. PUBLISH. STREAM.</span><h1>${e(heading)}</h1>${p(description)}</div></div>`+body+`<nav class="row-actions" aria-label="Public information">${link('/about','About LAE-MUSIC')}${link('/how-it-works','How it works')}${link('/creator-royalty-pool','Creator Royalty Pool')}${link('/affiliate-program','Affiliate program')}${link('/credits','Music Credits')}${link('/premium','Premium listening')}${link('/publishing-policy','Publishing policy')}${link('/faq','FAQs')}</nav>`;
 const canonical=ORIGIN+path,organization={'@type':'Organization','@id':ORIGIN+'/#organization',name:'LAE-MUSIC',url:ORIGIN+'/',logo:ORIGIN+'/web/lae-logo-wide.png',description:business.business_description};
 const graph=[organization,{'@type':'WebSite','@id':ORIGIN+'/#website',url:ORIGIN+'/',name:'LAE-MUSIC',alternateName:'LAE Music',publisher:{'@id':organization['@id']}},{'@type':type,'@id':canonical+'#page',url:canonical,name:title,description,isPartOf:{'@id':ORIGIN+'/#website'},about:{'@id':organization['@id']}}];
 return {path,requested_path:pathname,title,description,canonical,robots:preview?'noindex,follow':'index,follow',image:ORIGIN+'/web/lae-logo-wide.png',structured_data:{'@context':'https://schema.org','@graph':graph},html:body};
}
function preview(env={}){return !!env.LAE_REVIEW_ENVIRONMENT||env.NODE_ENV==='staging';}
function renderShell(shell,url,env={}){
 if(!require('./launch-release').publicSettings().affiliate_enabled&&!require('./launch-release').publicSettings().prepaid?.enabled)shell=shell.replace('<html ', '<html class="affiliate-paused" ');
 const info=page(url.pathname,{preview:preview(env)});
 if(!info)return {html:shell,hashes:[],private:preview(env)||PRIVATE_PATHS.has(url.pathname)||url.pathname.startsWith('/admin')};
 const data=json(info),structured=json(info.structured_data);
 let html=shell.replace(/<title>[^<]*<\/title>/,()=>`<title>${e(info.title)}</title>`).replace(/<meta name="description" content="[^"]*">/,()=>`<meta name="description" content="${e(info.description)}">`);
 const advertising=require('./adsense-readiness').head({env,publicPage:PATHS.includes(info.path)&&info.path!=='/delete-account'});
 const head=advertising.html+`<link rel="canonical" href="${e(info.canonical)}"><meta name="robots" content="${info.robots}"><meta property="og:type" content="website"><meta property="og:site_name" content="LAE-MUSIC"><meta property="og:title" content="${e(info.title)}"><meta property="og:description" content="${e(info.description)}"><meta property="og:url" content="${e(info.canonical)}"><meta property="og:image" content="${e(info.image)}"><script id="public-information-schema" type="application/ld+json">${structured}</script><script id="public-information-data" type="application/json">${data}</script>`;
 html=html.replace('</head>',()=>head+'</head>');
 if(info.html)html=html.replace(/(<main id="page"[^>]*>)[\s\S]*?(<\/main>)/,(_match,open,close)=>open+`<div class="page-content">${info.html}</div>`+close);
 return {html,hashes:[structured,data].map(s=>"'sha256-"+crypto.createHash('sha256').update(s).digest('base64')+"'"),private:preview(env),adsenseScript:advertising.script};
}
function sitemap(){return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+PATHS.map(path=>`<url><loc>${ORIGIN}${path}</loc></url>`).join('')+'</urlset>\n';}
function robots(env={}){return preview(env)?'User-agent: *\nDisallow: /\n':'User-agent: *\nDisallow: /api/admin/\nDisallow: /api/platform/admin/\nSitemap: '+ORIGIN+'/sitemap.xml\n';}
module.exports={ORIGIN,PATHS,CONTENT_PATHS,page,renderShell,sitemap,robots,preview};
