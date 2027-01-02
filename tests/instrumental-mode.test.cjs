'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const I=require('../lib/instrumental-mode');
const brief={generationMode:'instrumental',title:'Prayer piano',style:'Gentle worship piano, 70 BPM, soft strings and a resolved ending.',rightsConfirmed:true};
const adapter=import('data:text/javascript;base64,'+fs.readFileSync('web/studio-engine.js').toString('base64'));
test('instrumentals use documented Sonic description mode without lyrics or a persona',()=>{
 const prepared=I.prepare({...brief,lyrics:'stale vocal draft',useVoice:true,persona_id:'stale-profile'});
 const payload=I.providerRequest({...prepared,duration:240});
 assert.equal(payload.task_type,'create_music');assert.equal(payload.mv,'sonic-v6');assert.equal(payload.make_instrumental,true);assert.equal(payload.custom_mode,false);assert.equal(payload.duration,240);
 assert.equal(payload.gpt_description_prompt,I.DIRECTION+brief.style);
 for(const key of ['prompt','persona_id','vocal_gender','auto_lyrics'])assert(!Object.hasOwn(payload,key));
});
test('instrumental limits preserve the complete brief and no-vocals direction within the provider limit',()=>{
 const style='p'.repeat(I.MAX_DESCRIPTION);assert.equal(I.prepare({...brief,style}).style,style);
 assert(!I.providerRequest({title:brief.title,style,duration:360}).gpt_description_prompt.includes("Gospel"));assert(I.providerRequest({title:brief.title,style,duration:360}).gpt_description_prompt.length<=400);
 for(const extra of [{style:'short'},{style:style+'x'},{rightsConfirmed:false},{title:'x'},{generationMode:'unexpected'},{musicDnaStyle:'not-a-gospel-profile'}])assert.throws(()=>I.prepare({...brief,...extra}),e=>e.status===400);
 assert.equal(I.prepare({}),null);assert.equal(I.prepare({generationMode:'vocals'}),null);
});
test('instrumental UI adapter ignores hidden vocal drafts and unready saved voices without a lyrics request',async()=>{
 const {musicRequest}=await adapter;
 const result=musicRequest({generationMode:'instrumental',title:brief.title,instrumentalDescription:brief.style,duration:'4 minutes',rights:'on',lyrics:'hidden lyrics',style:'hidden vocal style',voice:'female',language:'French',useVoice:true},{requestedSavedVoice:true,status:'none'});
 assert.deepEqual(result,{generationMode:'instrumental',title:brief.title,style:brief.style,duration:240,rightsConfirmed:true});
 assert.throws(()=>musicRequest({generationMode:'instrumental',instrumentalDescription:'too short'}),/12–350/);
});
async function replay(body,record){let network=0,queries=0;const source=fs.readFileSync('musicapi-sonic.js','utf8');
 const sandbox={module:{exports:null},require:require('node:module').createRequire(require('node:path').resolve('musicapi-sonic.js')),URL,AbortController,setTimeout,clearTimeout,console,process:{env:{MUSICAPI_API_KEY:'fixture-only'}},fetch(){network++;throw Error('No paid call permitted');}};
 vm.runInNewContext(source,sandbox);
 const req={method:'POST',url:'/api/music/sonic/create',headers:{'idempotency-key':'instrumental_replay_test_123'},async*[Symbol.asyncIterator](){yield JSON.stringify(body);}},res={writeHead(n){this.status=n;},end(s){this.body=JSON.parse(s);}};
 await sandbox.module.exports(req,res,'/api/music/sonic/create',{me:async()=>({id:7}),validOrigin:()=>true,pool:{query:async sql=>{queries++;assert.match(sql,/studio_request_keys/);return {rowCount:record?1:0,rows:record?[record]:[]};}}});return {...res,network,queries};
}
test('instrumental retries replay one task and cannot reuse a vocal request key',async()=>{
 const hash=crypto.createHash('sha256').update(JSON.stringify({generationMode:'instrumental',title:brief.title,style:brief.style,duration:180})).digest('hex');
 const result=await replay(brief,{payload_hash:hash,task_reference:'owned_instrumental_task'});assert.equal(result.status,200);assert.equal(result.body.task_id,'owned_instrumental_task');assert.equal(result.network,0);
 const conflict=await replay(brief,{payload_hash:'vocal-request-hash',task_reference:'owned_vocal_task'});assert.equal(conflict.status,409);assert.equal(conflict.network,0);
});
test('invalid instrumental consent, duration and mode fail before reserving or contacting the provider',async()=>{
 for(const extra of [{rightsConfirmed:false},{duration:900},{generationMode:'invalid'}]){const r=await replay({...brief,...extra});assert.equal(r.status,400);assert.equal(r.network,0);assert.equal(r.queries,0);}
});
