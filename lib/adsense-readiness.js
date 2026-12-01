'use strict';
const PUBLISHER='ca-pub-6243429746271166';
const SCRIPT=`<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUBLISHER}"\n     crossorigin="anonymous"></script>`;
const META=`<meta name="google-adsense-account" content="${PUBLISHER}">`;
// Ownership verification is possible through ads.txt/meta without starting any
// advertising script before the publisher's CMP/Auto ads settings are verified.
function head({env={},publicPage=false}={}){
 if(!publicPage||env.NODE_ENV==='staging'||env.LAE_REVIEW_ENVIRONMENT)return {html:'',script:false};
 const script=env.LAE_ADSENSE_SCRIPT_ENABLED==='1';
 return {html:META+(script?SCRIPT:''),script};
}
function csp(script){return script?' https://pagead2.googlesyndication.com https://fundingchoicesmessages.google.com':'';}
function frameCsp(script){return script?' https://fundingchoicesmessages.google.com':'';}
function adsTxt(existing=''){
 const declaration='google.com, pub-6243429746271166, DIRECT, f08c47fec0942fa0';
 const lines=String(existing).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!lines.includes(declaration))lines.push(declaration);
 return lines.join('\n')+'\n';
}
module.exports={PUBLISHER,SCRIPT,META,head,csp,frameCsp,adsTxt};
