'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const recording=require('../lib/natural-recording'),audio=require('../web/natural-recording-audio'),hosts=require('../lib/studio-output').mediaHosts({});
function buffer(samples,rate=1000){const channels=samples.map(x=>Float32Array.from(x));return {sampleRate:rate,length:channels[0].length,numberOfChannels:channels.length,getChannelData:c=>channels[c]};}
test('Phase 1 and paid separation are disabled by default; only explicit artist IDs may test',()=>{
 assert.equal(recording.enabled({}),false);assert.equal(recording.permitted({},7),false);assert.equal(recording.permitted({LAE_RECORDING_TEST_ARTIST_IDS:'7, 12'},7),true);assert.equal(recording.permitted({LAE_RECORDING_TEST_ARTIST_IDS:'7, 12'},8),false);
});
test('MusicAPI stems adapter sends only documented clip_id using server-side credentials',async()=>{
 let call;const adapter=recording.provider({env:{MUSICAPI_API_KEY:'fixture-key-only'},fetcher:async(url,options)=>{call={url,options};return Response.json({task_id:'provider-task-123'});}});
 await adapter.separate('owned-clip-123');assert.equal(call.url,'https://api.musicapi.ai/api/v1/sonic/stems/basic');assert.deepEqual(JSON.parse(call.options.body),{clip_id:'owned-clip-123'});assert.equal(call.options.headers.Authorization,'Bearer fixture-key-only');
 await adapter.status('provider-task-123');assert.equal(call.url,'https://api.musicapi.ai/api/v1/sonic/task/provider-task-123');assert.equal(call.options.method,'GET');
});
test('only one explicitly identified full instrumental is imported, never a guessed vocal stem or untrusted URL',()=>{
 const url='https://cdn1.suno.ai/instrumental.mp3';
 assert.equal(recording.instrumental({data:[{title:'Song (Instrumental)',audio_url:url},{title:'Song Vocals',audio_url:'https://cdn1.suno.ai/voice.mp3'}]},hosts),url);
 assert.equal(recording.instrumental({data:{instrumental_url:url}},hosts),url);
 for(const data of [[{title:'Song',audio_url:url}],[{title:'Vocals',audio_url:url}],[{title:'Instrumental',audio_url:url},{title:'Instrumental',audio_url:'https://cdn1.suno.ai/other.mp3'}],[{title:'Instrumental',audio_url:'https://untrusted.invalid/audio.mp3'}],[{title:'Bass instrumental',audio_url:url}]])assert.throws(()=>recording.instrumental({data},hosts));
 assert.equal(recording.state({data:[{state:'succeeded'}]}),'succeeded');assert.equal(recording.state({status:'running'}),'running');assert.equal(recording.state({status:'failed'}),'failed');assert.equal(recording.state({code:200}),'pending');
});
test('WAV export preserves stereo, natural voice, sample rate and signed timing alignment',async()=>{
 const music=buffer([[.1,.1,.1,.1],[.2,.2,.2,.2]]),voice=buffer([[.5,0,0,0]]),options={musicGain:1,voiceGain:1,offsetMs:1};
 const before=Array.from(voice.getChannelData(0)),scale=await audio.mixScale(music,voice,options);assert.equal(scale,1);
 const wav=new DataView(audio.wav(music,voice,options,scale));assert.equal(wav.getUint16(22,true),2);assert.equal(wav.getUint32(24,true),1000);assert.equal(wav.getUint32(40,true),20);
 assert(Math.abs(wav.getInt16(44,true)/32767-.1)<.0001);assert(Math.abs(wav.getInt16(48,true)/32767-.6)<.0001);assert(Math.abs(wav.getInt16(50,true)/32767-.7)<.0001);
 assert.equal(audio.mixedSample(music,voice,0,0,{...options,offsetMs:-1}),music.getChannelData(0)[0]);assert.deepEqual(Array.from(voice.getChannelData(0)),before);
 assert.throws(()=>audio.wav(music,voice,{...options,offsetMs:1001},1));
});
test('mixing avoids clipping without altering the original samples or boosting quiet recordings',async()=>{
 const loud=buffer([[.9,-.9]]),options={musicGain:1,voiceGain:1,offsetMs:0},scale=await audio.mixScale(loud,loud,options);assert(scale<.55);const output=new DataView(audio.wav(loud,loud,options,scale));assert(Math.abs(output.getInt16(44,true)/32767-.98)<.0001);assert(Math.abs(output.getInt16(46,true)/32768+.98)<.0001);assert.equal(loud.getChannelData(0)[0],Math.fround(.9));
 const quiet=buffer([[.01,0]]);assert.equal(await audio.mixScale(quiet,quiet,options),1);
});
test('AudioWorklet captures exact timeline frames, stops at limit and never monitors the microphone',()=>{
 let Capture;const sent=[];class Processor{constructor(){this.port={postMessage:message=>sent.push(message)};}}
 const sandbox={AudioWorkletProcessor:Processor,registerProcessor:(_,c)=>{Capture=c;},currentFrame:0,Float32Array,Number};vm.createContext(sandbox);vm.runInContext(fs.readFileSync(require.resolve('../web/natural-recording-worklet'),'utf8'),sandbox);
 const capture=new Capture({processorOptions:{startFrame:50,endFrame:310}}),input=new Float32Array(128).fill(.25),output=new Float32Array(128);
 for(const frame of [0,128,256]){sandbox.currentFrame=frame;capture.process([[input]],[[output]]);}
 const samples=sent.filter(x=>x.type==='samples');assert.equal(samples.reduce((n,x)=>n+x.samples.length,0),260);assert.equal(samples[0].startFrame,50);assert.equal(sent.at(-1).endFrame,310);assert(samples[0].samples.every(x=>x===.25));assert(output.every(x=>x===0));
});
