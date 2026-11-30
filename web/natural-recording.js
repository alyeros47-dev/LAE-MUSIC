(function(){
 'use strict';
 const $=id=>document.getElementById(id),audio=window.NaturalRecordingAudio;
 const state={context:null,instrument:null,voice:null,job:null,jobs:[],sources:[],playing:[],stream:null,node:null,input:null,recording:false,starting:false,busy:false,waiting:false,worklet:false,position:0,clock:0,playStart:0,destroyed:false,poll:null,epoch:0,raw:null,captured:0};
 const text=(id,message)=>{$(id).textContent=message;};
 const fmt=seconds=>{seconds=Math.max(0,seconds);return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');};
 const options=()=>({offsetMs:Number($('offset').value),musicGain:Number($('music-volume').value)/100,voiceGain:Number($('voice-volume').value)/100});
 async function request(url,body){const r=await fetch(url,{credentials:'same-origin',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Error(data.error||'This request could not be completed.');return data;}
 function controls(){
  const locked=state.busy||state.recording||state.starting||state.waiting;
  $('generation').disabled=locked;$('song').disabled=locked||!$('generation').value;
  $('rights').disabled=locked;$('voice-consent').disabled=state.recording||state.starting;
  $('separate').disabled=locked||!state.paid||!$('song').value||!$('rights').checked||!!state.instrument;
  $('record').disabled=locked||!state.instrument||!$('voice-consent').checked;
  $('listen').disabled=locked||!state.instrument;
  for(const id of ['preview','save-mix','save-voice'])$(id).disabled=locked||!state.voice;
  $('stop').disabled=!state.recording&&!state.playing.length;
  $('position').disabled=locked||!state.instrument;
  for(const id of ['music-volume','voice-volume','offset'])$(id).disabled=locked;
 }
 function context(){
  if(!state.context){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('This browser cannot record audio. Try the latest Chrome.');state.context=new Audio();}
  return state.context;
 }
 function draw(id,buffer){
  const canvas=$(id),pen=canvas.getContext('2d');pen.clearRect(0,0,canvas.width,canvas.height);pen.fillStyle=id==='music-wave'?'#cf9cff':'#ffce74';
  if(!buffer)return;const samples=buffer.getChannelData(0),stride=Math.max(1,Math.floor(samples.length/canvas.width));
  for(let x=0;x<canvas.width;x++){let peak=0;for(let i=x*stride;i<Math.min(samples.length,(x+1)*stride);i+=Math.max(1,Math.floor(stride/40)))peak=Math.max(peak,Math.abs(samples[i]));const h=Math.max(1,peak*(canvas.height-4));pen.fillRect(x,(canvas.height-h)/2,1,h);}
 }
 function stopPlayback(){
  if(state.playing.length)state.position=Math.max(0,Math.min(state.instrument?.duration||0,state.playStart+context().currentTime-state.clock));
  for(const entry of state.playing){entry.source.onended=null;try{entry.source.stop();}catch{}entry.source.disconnect();entry.gain.disconnect();}
  state.playing=[];controls();
 }
 function updateTime(){
  if(state.recording)state.position=Math.max(0,Math.min(state.instrument.duration,context().currentTime-state.captureAt));
  else if(state.playing.length)state.position=Math.max(0,Math.min(state.instrument.duration,state.playStart+context().currentTime-state.clock));
  $('position').value=String(state.position);text('time',fmt(state.position)+' / '+fmt(state.instrument?.duration||0));
  if(!state.destroyed)requestAnimationFrame(updateTime);
 }
 async function play(withVoice){
  stopPlayback();state.busy=true;controls();
  try{
   const ctx=context();await ctx.resume();const o=options(),scale=withVoice?await audio.mixScale(state.instrument,state.voice,o):1;
   if(state.position>=state.instrument.duration-.05)state.position=0;
   const at=ctx.currentTime+.05,start=state.position,total=withVoice?audio.frames(state.instrument,state.voice,o)/ctx.sampleRate:state.instrument.duration;let last=null,lastEnd=0;
   function channel(buffer,gain,delay){
    const source=ctx.createBufferSource(),level=ctx.createGain();source.buffer=buffer;level.gain.value=gain*scale;source.connect(level).connect(ctx.destination);
    const offset=start-delay,when=at+Math.max(0,-offset),from=Math.max(0,offset);
    if(from>=buffer.duration){source.disconnect();level.disconnect();return null;}
    const end=Math.min(at+total-start,when+buffer.duration-from);
    if(end<=when){source.disconnect();level.disconnect();return null;}
    source.start(when,from);source.stop(end);state.playing.push({source,gain:level});if(end>=lastEnd){last=source;lastEnd=end;}return source;
   }
   channel(state.instrument,o.musicGain,0);
   if(withVoice)channel(state.voice,o.voiceGain,audio.offset(o.offsetMs));
   state.clock=at;state.playStart=start;
   // The whole mix may include a short delayed vocal tail; use the shared bound.
   if(last)last.onended=()=>{stopPlayback();state.position=0;};
   text('mix-status',withVoice?'Playing your natural recording.':'Playing the instrumental.');
  }catch(error){stopPlayback();text('mix-status',error.message);}
  finally{state.busy=false;controls();}
 }
 function cleanupCapture(){
  if(state.node){state.node.port.onmessage=null;state.node.disconnect();state.node=null;}
  state.input?.disconnect();state.input=null;state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;
  stopPlayback();
 }
 function finishCapture(){
  if(!state.recording)return;
  state.recording=false;cleanupCapture();
  if(state.captured>context().sampleRate/2){state.voice=context().createBuffer(1,state.captured,context().sampleRate);state.voice.copyToChannel(state.raw.subarray(0,state.captured),0);draw('voice-wave',state.voice);text('recording-status','Recording ready. Listen below or record again.');}
  else text('recording-status','The recording was too short. Please try again.');
  state.raw=null;state.position=0;controls();
 }
 async function record(){
  if(!state.instrument||!$('voice-consent').checked)return;
  stopPlayback();state.starting=true;controls();text('recording-status','Opening your microphone…');
  try{
   const ctx=context();await ctx.resume();
   if(!navigator.mediaDevices?.getUserMedia||!ctx.audioWorklet)throw Error('Microphone recording needs HTTPS and a current browser.');
   if(!state.worklet){await ctx.audioWorklet.addModule('/web/natural-recording-worklet.js');state.worklet=true;}
   state.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1},video:false});
   if(state.destroyed){cleanupCapture();return;}
   state.input=ctx.createMediaStreamSource(state.stream);
   const startFrame=Math.ceil((ctx.currentTime+.15)*ctx.sampleRate),length=Math.min(state.instrument.length,Math.round(audio.MAX_SECONDS*ctx.sampleRate));
   state.raw=new Float32Array(length);state.captured=0;state.captureAt=startFrame/ctx.sampleRate;state.recording=true;state.position=0;
   state.node=new AudioWorkletNode(ctx,'lae-natural-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{startFrame,endFrame:startFrame+length}});
   state.node.port.onmessage=event=>{
    if(!state.recording)return;const message=event.data;
    if(message.type==='done'){finishCapture();return;}
    if(message.type==='samples'){
     const offset=message.startFrame-startFrame;
     if(offset>=0&&offset<length){const chunk=message.samples.subarray(0,length-offset);state.raw.set(chunk,offset);state.captured=Math.max(state.captured,offset+chunk.length);}
    }
   };
   state.input.connect(state.node).connect(ctx.destination);
   for(const track of state.stream.getAudioTracks())track.onended=()=>{if(state.recording)state.node?.port.postMessage('stop');};
   const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=state.instrument;gain.gain.value=options().musicGain;source.connect(gain).connect(ctx.destination);source.start(state.captureAt);state.playing=[{source,gain}];
   // No microphone monitoring: the raw capture is never sent to the speakers.
   text('recording-status','Recording… Use headphones and keep this page open.');
  }catch(error){state.recording=false;cleanupCapture();text('recording-status',error.name==='NotAllowedError'?'Microphone access was denied. Allow it in your browser and try again.':error.message);}
  finally{state.starting=false;controls();}
 }
 function resetSong(){stopPlayback();state.instrument=null;state.voice=null;state.position=0;state.job=null;state.waiting=false;clearTimeout(state.poll);state.epoch++;draw('music-wave');draw('voice-wave');$('position').max=audio.MAX_SECONDS;text('recording-status','Your instrumental will appear here after separation.');controls();}
 async function importInstrument(job,epoch){
  state.busy=true;controls();text('separation-status','Adding the instrumental to your timeline…');
  try{
   const response=await fetch(job.instrumental,{credentials:'same-origin'});
   if(!response.ok){const error=await response.json().catch(()=>({}));throw Error(error.error||'The instrumental could not be loaded.');}
   const decoded=await context().decodeAudioData(await response.arrayBuffer());
   if(epoch!==state.epoch)return;
   if(decoded.duration>audio.MAX_SECONDS)throw Error('This recording test supports songs up to four minutes. Your original song is unchanged.');
   state.instrument=decoded;state.position=0;draw('music-wave',decoded);$('position').max=decoded.duration;
   text('separation-status','Instrumental added to your timeline.');text('recording-status','Ready. Confirm your voice consent, then record.');
  }catch(error){text('separation-status',error.message);}
  finally{state.busy=false;controls();}
 }
 async function followJob(job,epoch){
  if(epoch!==state.epoch)return;state.job=job;
  const waiting=['pending','running','submitting'].includes(job.status);state.waiting=waiting;controls();
  if(job.status==='succeeded'){await importInstrument(job,epoch);return;}
  text('separation-status',job.message||(waiting?'Separating your song… You can return to this request later.':'This separation needs review.'));
  if(waiting)state.poll=setTimeout(async()=>{try{await followJob(await request('/api/recording/jobs/'+job.id),epoch);}catch(error){if(epoch===state.epoch){state.waiting=false;controls();text('separation-status',error.message+' Reload this page to resume the same request.');}}},20000);
 }
 async function chooseSong(){
  resetSong();const existing=state.jobs.find(j=>j.source_task_id===$('generation').value&&j.clip_id===$('song').value);
  if(existing)await followJob(existing,state.epoch);
  else text('separation-status',state.paid?'Choose your song and confirm permission.':'Paid stem separation is awaiting authorization. No API credits will be used.');controls();
 }
 async function chooseGeneration(){
  resetSong();$('song').replaceChildren(new Option('Choose a song',''));
  if(!$('generation').value)return;
  state.busy=true;controls();
  try{const result=await request('/api/recording/songs?task='+encodeURIComponent($('generation').value));for(const song of result.songs)$('song').add(new Option(song.title,song.clip_id));}
  catch(error){text('separation-status',error.message);}
  finally{state.busy=false;controls();}
 }
 async function separate(){
  state.busy=true;controls();text('separation-status','Submitting your separation request…');
  try{
   const job=await request('/api/recording/separate',{source_task_id:$('generation').value,clip_id:$('song').value,rightsConfirmed:$('rights').checked});
   state.jobs=[job,...state.jobs.filter(j=>j.id!==job.id)];await followJob(job,state.epoch);
  }catch(error){text('separation-status',error.message+' Reload to check this request before trying again.');}
  finally{state.busy=false;controls();}
 }
 async function save(voiceOnly){
  stopPlayback();state.busy=true;controls();text('mix-status','Preparing your WAV…');
  try{
   const o=voiceOnly?{offsetMs:0,musicGain:0,voiceGain:1}:options(),music=voiceOnly?state.voice:state.instrument;
   const scale=await audio.mixScale(music,state.voice,o),bytes=audio.wav(music,state.voice,o,scale);
   const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'})),link=document.createElement('a');link.href=url;link.download=voiceOnly?'LAE-MUSIC-my-natural-voice.wav':'LAE-MUSIC-my-recording.wav';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
   text('mix-status','WAV prepared. Check your device downloads.');
  }catch(error){text('mix-status',error.message);}
  finally{state.busy=false;controls();}
 }
 $('generation').addEventListener('change',chooseGeneration);$('song').addEventListener('change',chooseSong);
 for(const id of ['rights','voice-consent'])$(id).addEventListener('change',controls);
 $('separate').addEventListener('click',separate);$('record').addEventListener('click',record);
 $('listen').addEventListener('click',()=>play(false));$('preview').addEventListener('click',()=>play(true));
 $('stop').addEventListener('click',()=>{if(state.recording)state.node.port.postMessage('stop');else stopPlayback();});
 $('position').addEventListener('input',()=>{stopPlayback();state.position=Number($('position').value);});
 for(const id of ['music-volume','voice-volume','offset'])$(id).addEventListener('input',()=>{stopPlayback();text('offset-label',$('offset').value+' ms');});
 $('save-mix').addEventListener('click',()=>save(false));$('save-voice').addEventListener('click',()=>save(true));
 window.addEventListener('beforeunload',event=>{if(state.voice||state.recording){event.preventDefault();event.returnValue='';}});
 window.addEventListener('pagehide',()=>{state.destroyed=true;clearTimeout(state.poll);cleanupCapture();state.context?.close();});
 async function init(){
  controls();requestAnimationFrame(updateTime);
  try{const data=await request('/api/recording/session');state.paid=data.paid_separation_enabled;state.jobs=data.jobs;state.sources=data.sources;
   for(const source of data.sources)$('generation').add(new Option(new Date(source.created_at).toLocaleString(),source.task_id));
   text('separation-status',!data.sources.length?'No completed Studio songs were found.':state.paid?'Choose a completed generation and song.':'Paid stem separation is awaiting authorization. No API credits will be used.');
  }catch(error){text('separation-status',error.message);}
  controls();
 }
 init();
})();
