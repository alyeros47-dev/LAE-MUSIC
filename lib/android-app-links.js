'use strict';
const fs=require('node:fs'),path=require('node:path');
const PACKAGE='com.laemusic.listener',RELATION='delegate_permission/common.handle_all_urls';
const FINGERPRINT=/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;
function validate(statements){
 if(!Array.isArray(statements)||statements.length!==1)throw Error('Verified Play App Signing certificate required');
 const statement=statements[0],target=statement?.target;
 if(!Array.isArray(statement.relation)||statement.relation.length!==1||statement.relation[0]!==RELATION||target?.namespace!=='android_app'||target.package_name!==PACKAGE||!Array.isArray(target.sha256_cert_fingerprints)||!target.sha256_cert_fingerprints.length||!target.sha256_cert_fingerprints.every(x=>typeof x==='string'&&FINGERPRINT.test(x))||new Set(target.sha256_cert_fingerprints).size!==target.sha256_cert_fingerprints.length)throw Error('Invalid Android website association');
 return [{relation:[RELATION],target:{namespace:'android_app',package_name:PACKAGE,sha256_cert_fingerprints:[...target.sha256_cert_fingerprints]}}];
}
function read(){return validate(JSON.parse(fs.readFileSync(path.join(__dirname,'../web/assetlinks.json'),'utf8')));}
function handle(req,res,url,{load=read}={}){
 if(url.pathname!=='/.well-known/assetlinks.json')return false;
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Content-Type':'application/json; charset=utf-8',Allow:'GET, HEAD','Cache-Control':'no-store'});res.end(JSON.stringify({error:'Method not allowed'}));return true;}
 let statements;try{statements=validate(load());}catch{res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:JSON.stringify({error:'Website association unavailable'}));return true;}
 const body=JSON.stringify(statements)+'\n';
 res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','Content-Length':Buffer.byteLength(body)});
 res.end(req.method==='HEAD'?undefined:body);return true;
}
module.exports={PACKAGE,RELATION,FINGERPRINT,validate,read,handle};
