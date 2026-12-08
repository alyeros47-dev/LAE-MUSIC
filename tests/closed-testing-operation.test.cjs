'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {configuration,encrypt,run,SERVICE}=require('../lib/closed-testing-operation');
const pair=crypto.generateKeyPairSync('rsa',{modulusLength:3072}),at=Date.now();
const value={id:'isolated_closed_test_operation',mode:'audit',owner_digest:'a'.repeat(64),wife_digest:'b'.repeat(64),created_at:new Date(at).toISOString(),expires_at:new Date(at+3600000).toISOString(),report_public_key:pair.publicKey.export({type:'spki',format:'pem'})};
const env=(change={})=>({RENDER_SERVICE_ID:SERVICE,LAE_CLOSED_TESTING_OPERATION:JSON.stringify({...value,...change})});
test('private Render operation requires an explicit flag, exact service, bounded lifetime and strong public-key encryption',async()=>{
 assert.equal(configuration({},at),null);assert.equal(configuration(env({expires_at:new Date(at-1).toISOString(),created_at:new Date(at-10000).toISOString()}),at),null);
 for(const bad of [{...env(),RENDER_SERVICE_ID:'unrelated-service'},env({expires_at:new Date(at+7200001).toISOString()}),env({wife_digest:value.owner_digest}),env({report_public_key:'invalid'}),env({created_at:new Date(at+120000).toISOString()})])assert.throws(()=>configuration(bad,at));
 let calls=0;assert.deepEqual(await run({env:{},pool:{query(){calls++;}}}),{enabled:false});assert.equal(calls,0);
 assert.equal(configuration(env(),at).mode,'audit');
});
test('encrypted operator result has no readable account data and rejects tampering or another context',()=>{
 const report={synthetic_private_marker:'private-only',accounts:[{account:'wife',listener_exists:false}]};const box=encrypt(report,pair.publicKey,'fixture-operation');assert(!JSON.stringify(box).includes('private-only'));assert(!JSON.stringify(box).includes('wife'));
 function decrypt(x,context=x.context){const key=crypto.privateDecrypt({key:pair.privateKey,oaepHash:'sha256'},Buffer.from(x.key,'base64')),d=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(x.iv,'base64'));d.setAAD(Buffer.from(context));d.setAuthTag(Buffer.from(x.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(x.ciphertext,'base64')),d.final()]).toString());}
 assert.deepEqual(decrypt(box),report);assert.throws(()=>decrypt(box,'other-operation'));const bad=Buffer.from(box.ciphertext,'base64');bad[0]^=1;assert.throws(()=>decrypt({...box,ciphertext:bad.toString('base64')}));
});
