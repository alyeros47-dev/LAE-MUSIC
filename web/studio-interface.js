// Presentation only. Authenticated generation, ownership, quotas and storage stay on the server.
const mic='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>';
const copy='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/></svg>';
 const duration=[1,2,3,4,5,6].map(n=>`<option value="${n} ${n===1?'minute':'minutes'}" ${n===3?'selected':''}>${n} ${n===1?'minute':'minutes'}</option>`).join('');
function loadStyles(){
 if(!document.querySelector('link[href="/web/studio-interface.css"]')){const css=document.createElement('link');css.rel='stylesheet';css.href='/web/studio-interface.css';document.head.append(css);}
}
export function studioMarkup({e,allowance,capabilities,wallet,history,dnaCatalogue,voiceProfile}){
 loadStyles();
 const options=(items,blank)=>`${blank?'<option value="">'+e(blank)+'</option>':''}${items.map(x=>`<option value="${e(x.id)}">${e(x.name)}</option>`).join('')}`;
 const ready=voiceProfile.hasVoice===true&&voiceProfile.status==='ready';
 const heading=(id,title,balance='')=>`<header class="studio-panel-heading"><h1 id="${id}">${title}</h1>${balance}</header>`;
 const generations=`<span class="studio-credit" id="studio-music-balance">${allowance.unlimited?'Unlimited generations':capabilities.prepaid_enabled?e(allowance.prepaid?.available??allowance.remaining_generations*25)+' credits · '+e(allowance.remaining_generations)+' generations':e(allowance.remaining_generations)+' generations'}</span>`;
 return `<div class="production-studio" id="studio-workshop"><nav class="production-tabs" role="tablist" aria-label="Studio">${[['lyrics','Lyrics'],['music','Music'],['voice','My Voice'],['library','Library']].map(([id,label])=>`<button type="button" role="tab" id="studio-tab-${id}" aria-controls="studio-panel-${id}" aria-selected="${id==='lyrics'}" tabindex="${id==='lyrics'?0:-1}" data-production-tab="${id}">${label}</button>`).join('')}</nav>
 <section role="tabpanel" id="studio-panel-lyrics" aria-labelledby="studio-tab-lyrics" data-production-panel="lyrics">
 ${heading('lyrics-studio-heading','Lyrics Studio',`<span id="studio-lyrics-balance" class="studio-credit">${e(wallet.unlimited?'Unlimited':wallet.credits)} lyrics credits</span>`)}
 <form id="lyrics-studio-form" data-compact-studio="true">
 <label>Song title (optional)<input name="title" minlength="2" maxlength="80" placeholder="Name your song"></label>
 <label>Music department<select name="musicDnaDepartment">${options(dnaCatalogue.departments)}</select></label>
 <label>Music group<select name="musicDnaGroup" aria-describedby="music-dna-group-description" required></select></label>
 <label>Individual music style / Music DNA reference<select name="musicDnaStyle" aria-describedby="music-dna-status" required></select></label>
 <label>Lyrics type<select name="lyricsType" aria-label="Lyrics type"><option value="">Follow my description</option>${options(dnaCatalogue.lyrics_types)}</select></label>
 <label>Voice preference<select name="voice" aria-label="Voice preference"><option value="neutral">Auto</option><option value="male">Male</option><option value="female">Female</option></select></label>
 <details class="studio-languages"><summary>Song languages <span id="studio-language-count">Auto</span></summary><label>Select up to four languages<select name="musicDnaLanguages" multiple size="4">${options(dnaCatalogue.languages)}</select></label><label>Exact language or dialect<input name="nativeLanguage" maxlength="80"></label><label>Supplied phrases & pronunciation<textarea name="nativeLyrics" maxlength="1500" rows="2"></textarea></label></details>
 <div class="studio-idea-field"><label>Describe your song<textarea name="idea" minlength="12" maxlength="1200" rows="3" required placeholder="Your message, story and musical direction"></textarea></label><button class="icon-button" id="studio-dictate" type="button" aria-label="Dictate song description" aria-pressed="false">${mic}</button></div><p id="studio-dictation-status" class="studio-status" role="status"></p>
 <label>Target duration<select name="duration" aria-label="Target duration">${duration}</select></label>
 <div hidden aria-hidden="true"><select name="musicDnaMood"><option value="">Style default</option>${options(dnaCatalogue.moods)}</select><select name="musicFamily"><option value="gospel">Gospel</option></select><select name="musicCountry"></select><select name="musicProfile"></select><input name="genre"><input name="language"><input name="beat"><input name="extraLanguage"><input name="lyricsModel" value="${e((capabilities.lyrics_models||[{id:'gpt-6.1-sol'}]).some(m=>m.id===capabilities.lyrics_model)?capabilities.lyrics_model:'gpt-6.1-sol')}"><p id="active-music-style"></p><p id="music-dna-group-description"></p><p id="music-dna-status"></p><p id="music-dna-mood-description"></p></div>
 <button class="button studio-generate" id="generate-lyrics" type="submit" ${capabilities.lyrics_configured&&(wallet.unlimited||wallet.credits>0)?'':'disabled'}>Generate Lyrics &amp; Style · 1 credit</button><p class="form-status" role="status"></p></form>
 <section class="studio-lyrics-results" aria-label="Generated lyrics and style" hidden><div class="studio-output-heading"><h2>Generated Lyrics</h2><button type="button" class="icon-button" id="copy-studio-lyrics" aria-label="Copy generated lyrics">${copy}</button></div><label class="sr-only" for="lyrics-output">Generated Lyrics</label><textarea class="lyrics" id="lyrics-output" maxlength="5000" rows="8"></textarea><div class="studio-output-heading"><h2>Generated Music Style</h2><button type="button" class="icon-button" id="copy-studio-style" aria-label="Copy generated music style">${copy}</button></div><label class="sr-only" for="style-output">Generated Music Style</label><textarea id="style-output" maxlength="950" rows="4"></textarea><button id="send-to-music" type="button" class="button">Transfer to Music Studio</button></section>
 <details class="studio-help"><summary>Lyrics help</summary><p>Music DNA guides original arrangements, without copying lyrics, recordings or an identifiable voice. Its profile sets mood and energy. Speech dictation may use your browser’s online speech service. Review supplied language phrases before generating.</p></details></section>
 <section role="tabpanel" id="studio-panel-music" aria-labelledby="studio-tab-music" data-production-panel="music" hidden>${heading('music-studio-heading','Music Studio',generations)}${capabilities.prepaid_enabled?'<a class="button secondary small" data-nav href="/credits">Buy Credits</a>':''}
 ${musicFormMarkup(ready,capabilities,allowance)}
 <section id="generation-result" class="studio-generated-audio" hidden></section><details class="studio-help"><summary>Generation &amp; rights</summary><p>Music generation uses your music allowance, independently of lyrics credits. Duration and voice resemblance depend on provider output. A reservation is created before processing; completed songs receive their existing one-use upload codes. Your lyrics and style need no predefined DNA.</p></details></section>
 <section role="tabpanel" id="studio-panel-voice" aria-labelledby="studio-tab-voice" data-production-panel="voice" hidden>${heading('my-voice-heading','My Voice')}<p class="studio-subtitle">Create your personal singing voice.</p><section id="studio-voice" aria-label="Voice recording"><div class="studio-recorder"><button type="button" id="studio-record-voice" class="studio-record" aria-label="Record my singing voice">${mic}</button><output id="studio-recording-timer" aria-live="off">0:00</output><canvas id="studio-voice-waveform" width="480" height="64" aria-label="Live recording waveform"></canvas><div class="row-actions"><button type="button" id="studio-stop-voice" class="button secondary small" disabled>Stop</button><button type="button" id="studio-clear-voice" class="button secondary small">Re-record</button></div></div><audio id="studio-voice-preview" controls preload="none" hidden></audio><label>Upload voice recording<input type="file" id="studio-voice-file" accept=".mp3,.wav,audio/mpeg,audio/wav"></label><label>Persona name<input id="studio-persona-name" maxlength="60" placeholder="My singing voice"></label><label class="check"><input type="checkbox" id="studio-voice-consent"><span>This is my own voice. I consent to secure upload and provider processing to create my persona.</span></label><button type="button" class="button" id="studio-save-voice" disabled>Verify &amp; Create Persona</button><p id="studio-voice-status" class="studio-status" role="status"></p><details class="studio-help"><summary>Recording &amp; privacy</summary><p>Record 15 seconds to 4 minutes of clear solo singing, or upload MP3/WAV up to 12 MB. Recording and preview stay local until you explicitly create a persona. This replaces your current saved voice; the existing provider supports one profile per Creator. Ownership is confirmed by your consent; provider readiness is reported separately. The persona name is saved on this browser.</p></details></section><section aria-label="Saved voice persona"><h2>Saved voice</h2><div class="studio-persona-row"><div><strong id="studio-saved-persona-name">My singing voice</strong><small id="studio-saved-persona-status">${e(voiceProfile.status||'none')}</small></div><button type="button" id="studio-refresh-voice" class="button secondary small">Refresh status</button><button type="button" id="studio-use-persona" class="button secondary small" ${ready?'':'disabled'}>Use in Music</button></div></section></section>
 <section role="tabpanel" id="studio-panel-library" aria-labelledby="studio-tab-library" data-production-panel="library" hidden>${heading('studio-library-heading','My Library')}<nav class="studio-library-menu" aria-label="Studio library">${[['lyrics','Saved lyrics','¶'],['drafts','Saved music styles & drafts','≡'],['songs','Generated songs','♫'],['history','Generation history','◷'],['codes','Upload codes','⌘']].map(([id,label,icon])=>`<button type="button" data-studio-library="${id}"><span aria-hidden="true">${icon}</span>${label}<span aria-hidden="true">›</span></button>`).join('')}</nav><button class="button secondary small" type="button" id="studio-library-back" hidden>Back to Library</button><section data-library-content="lyrics" hidden><h2>Saved lyrics</h2><div id="lyrics-library"></div></section><section data-library-content="drafts" hidden><h2>Saved music styles &amp; drafts</h2><div id="studio-local-drafts"></div></section><section data-library-content="songs" hidden><h2>Generated songs</h2><div id="studio-generated-library"></div></section><section data-library-content="history" hidden><h2>Generation history</h2><div id="studio-history">${history.generations.length?history.generations.map(g=>`<article class="studio-library-row"><div><strong>${e(g.generation_reference)}</strong><small>${e(g.status)}</small></div><button class="button secondary small" type="button" data-generation="${e(g.generation_reference)}">Open</button></article>`).join(''):'<p>No generations yet.</p>'}</div></section><section data-library-content="codes" hidden><h2>Upload codes</h2><p>Open a completed generation to retrieve its recording’s upload code.</p><div class="studio-upload-code"><label>Saved upload code<input id="studio-upload-code" readonly autocomplete="off"></label><button type="button" class="button secondary small" id="copy-studio-code" disabled>Copy upload code</button><a href="/workspace?tab=music&view=upload" data-nav class="button secondary small">Upload song</a><p id="studio-code-status" class="studio-status" role="status"></p></div></section></section></div>`;
}

export function bindStudioInterface({prepaidStudio=false,root,artistId,voiceProfile,musicForm,lyricsForm,lyricsHistory,openGeneration,e}){
 const by=id=>root.querySelector('#'+id),tabs=[...root.querySelectorAll('[data-production-tab]')];
 const open=(tab,focus=false)=>{if(!tabs.some(x=>x.dataset.productionTab===tab))tab='lyrics';root.querySelectorAll('[data-production-panel]').forEach(p=>p.hidden=p.dataset.productionPanel!==tab);tabs.forEach(b=>{const active=b.dataset.productionTab===tab;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;if(active&&focus)b.focus();});const url=new URL(location.href);url.searchParams.set('tab',tab);history.replaceState({},'',url.pathname+url.search);try{sessionStorage.setItem('lae_studio_tab:'+artistId,tab);}catch{}};
 tabs.forEach((b,i)=>{b.onclick=()=>open(b.dataset.productionTab);b.onkeydown=event=>{let next;if(event.key==='ArrowRight')next=(i+1)%tabs.length;if(event.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;if(next!==undefined){event.preventDefault();open(tabs[next].dataset.productionTab,true);}};});
 root.addEventListener('studio-open-tab',event=>open(event.detail));
 let tab=new URL(location.href).searchParams.get('tab');try{tab||=sessionStorage.getItem('lae_studio_tab:'+artistId);}catch{}open(tab||(prepaidStudio?'music':'lyrics'));
 const outputs=()=>{root.querySelector('.studio-lyrics-results').hidden=!by('lyrics-output').value&&!by('style-output').value;by('studio-language-count').textContent=[...lyricsForm.elements.musicDnaLanguages.selectedOptions].map(o=>o.textContent).join(', ')||'Auto';};lyricsForm.addEventListener('input',outputs);lyricsForm.addEventListener('change',outputs);outputs();
 const voiceChoice=by('studio-voice-choice'),persona=by('studio-persona'),name=by('studio-persona-name');
 const isInstrumental=bindMusicMode(root,musicForm,prepaidStudio);
 const nameKey='lae_voice_persona_label:'+artistId;
 try{name.value=localStorage.getItem(nameKey)||'';}catch{}
 const renderVoice=()=>{const ready=voiceProfile.hasVoice===true&&voiceProfile.status==='ready',label=name.value.trim()||'My singing voice';by('studio-saved-persona-name').textContent=label;by('studio-saved-persona-status').textContent=voiceProfile.status==='none'?'No saved persona':voiceProfile.status==='ready'?(voiceProfile.inspection_simulation?'Ready · inspection simulation':'Ready · provider confirmed'):voiceProfile.status||'Unavailable';by('studio-use-persona').disabled=!ready;if(ready&&!persona.querySelector('[value=saved]'))persona.add(new Option(label,'saved'));if(!ready)persona.querySelector('[value=saved]')?.remove();if(persona.querySelector('[value=saved]'))persona.querySelector('[value=saved]').textContent=label;by('studio-persona-picker').hidden=voiceChoice.value!=='persona';by('studio-persona-notice').textContent=voiceChoice.value==='persona'&&!ready?'Your persona is not ready. Open My Voice to create or check it.':'';};
 const voiceChange=()=>{renderVoice();const wanted=voiceChoice.value==='persona',selected=persona.value==='saved';musicForm.elements.useVoice.checked=wanted&&selected;musicForm.elements.voice.value=wanted?'custom':voiceChoice.value;voiceProfile.requestedSavedVoice=wanted;musicForm.elements.useVoice.dispatchEvent(new Event('input',{bubbles:true}));if(wanted&&!selected)voiceProfile.requestedSavedVoice=true;try{localStorage.setItem('lae_studio_voice_choice:'+artistId,voiceChoice.value);}catch{}};
 try{voiceChoice.value=voiceProfile.requestedSavedVoice?'persona':localStorage.getItem('lae_studio_voice_choice:'+artistId)||'male';if(voiceProfile.requestedSavedVoice&&voiceProfile.hasVoice)persona.value='saved';}catch{}
 voiceChoice.onchange=voiceChange;persona.onchange=voiceChange;musicForm.elements.voice.value=voiceChoice.value==='persona'?'custom':voiceChoice.value;name.oninput=()=>{try{localStorage.setItem(nameKey,name.value.trim());}catch{}renderVoice();};renderVoice();
 by('studio-use-persona').onclick=()=>{musicForm.dispatchEvent(new Event('studio-vocal-mode'));renderVoice();if(!voiceProfile.hasVoice||voiceProfile.status!=='ready')return;voiceChoice.value='persona';persona.value='saved';voiceChange();open('music');};
 const observer=new MutationObserver(()=>{if(!root.isConnected){observer.disconnect();return;}renderVoice();});observer.observe(by('studio-voice-status'),{childList:true,characterData:true,subtree:true});
 musicForm.addEventListener('submit',event=>{if(!isInstrumental()&&voiceChoice.value==='persona'&&(!voiceProfile.hasVoice||voiceProfile.status!=='ready'||persona.value!=='saved')){event.preventDefault();event.stopImmediatePropagation();by('studio-persona-notice').textContent='Select your ready persona, or explicitly choose a generic voice. Nothing was sent.';}},true);
 const library=kind=>{root.querySelector('.studio-library-menu').hidden=!!kind;by('studio-library-back').hidden=!kind;root.querySelectorAll('[data-library-content]').forEach(p=>p.hidden=p.dataset.libraryContent!==kind);if(kind==='drafts'){const box=by('studio-local-drafts');box.replaceChildren();const label=document.createElement('p');label.textContent=musicForm.elements.title.value||'Current music draft';const style=document.createElement('textarea');style.readOnly=true;style.setAttribute('aria-label','Saved music style');style.value=isInstrumental()?musicForm.elements.instrumentalDescription.value:musicForm.elements.style.value;const resume=document.createElement('button');resume.type='button';resume.className='button secondary small';resume.textContent='Continue in Music Studio';resume.onclick=()=>open('music');box.append(label,style,resume);for(const record of lyricsHistory.records){const detail=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('textarea');summary.textContent=record.title||'Saved style';text.readOnly=true;text.setAttribute('aria-label','Saved style for '+(record.title||'your song'));text.value=record.detailed_style||record.style||'';detail.append(summary,text);box.append(detail);}}if(kind==='songs'||kind==='codes'){const source=by('studio-history');const target=kind==='songs'?by('studio-generated-library'):by('studio-upload-code').closest('.studio-upload-code');target.querySelectorAll('[data-library-generation]').forEach(x=>x.remove());source.querySelectorAll('[data-generation]').forEach(b=>{const button=document.createElement('button');button.type='button';button.className='button secondary small';button.dataset.libraryGeneration=b.dataset.generation;button.textContent=b.closest('article').querySelector('strong').textContent;button.onclick=()=>{open('music');openGeneration(button.dataset.libraryGeneration);};target.append(button);});if(kind==='songs'&&!source.querySelector('[data-generation]'))target.textContent='No generated songs yet.';}};
 root.querySelectorAll('[data-studio-library]').forEach(b=>b.onclick=()=>library(b.dataset.studioLibrary));by('studio-library-back').onclick=()=>library('');
 if(tab==='library' && new URL(location.href).searchParams.get('view')==='history')library('history');
 const addGeneration=(id,status='pending')=>{const box=by('studio-history');if([...box.querySelectorAll('[data-generation]')].some(b=>b.dataset.generation===id))return;if(!box.querySelector('[data-generation]'))box.replaceChildren();const row=document.createElement('article');row.className='studio-library-row';const label=document.createElement('div'),title=document.createElement('strong'),state=document.createElement('small');title.textContent=id;state.textContent=status;label.append(title,state);const button=document.createElement('button');button.type='button';button.className='button secondary small';button.dataset.generation=id;button.textContent='Open';button.onclick=()=>{open('music');openGeneration(id);};row.append(label,button);box.prepend(row);};
 return {open,outputs,renderVoice,addGeneration};
}

function musicFormMarkup(ready,capabilities,allowance){

 return ` <form id="studio-form" data-compact-studio="true"><fieldset class="studio-mode"><legend class="sr-only">Generation mode</legend><label><input type="radio" name="generationMode" value="vocals" checked><span>Song with Vocals</span></label><label><input type="radio" name="generationMode" value="instrumental"><span>Beat / Instrumental</span></label></fieldset><label><span id="studio-title-label">Song Title</span><input name="title" minlength="2" maxlength="80" required></label><div data-studio-vocals><label>Song Lyrics<textarea name="lyrics" class="lyrics" minlength="20" maxlength="5000" rows="7" required placeholder="Paste personal lyrics or transfer a lyrics draft"></textarea></label><label>Music Style &amp; Arrangement<textarea name="style" minlength="3" maxlength="1000" rows="4" required placeholder="Your instruments, groove, vocals and arrangement"></textarea></label>
 <label>Choose Your Voice<select id="studio-voice-choice" aria-label="Choose Your Voice"><option value="male">Generic male voice</option><option value="female">Generic female voice</option><option value="persona">Use my own voice (Persona)</option></select></label>
 <label id="studio-persona-picker" hidden>Verified provider-ready persona<select id="studio-persona" aria-label="Verified provider-ready persona"><option value="">Choose your saved voice</option>${ready?'<option value="saved">My singing voice</option>':''}</select></label><p id="studio-persona-notice" class="studio-status" role="status"></p>
 </div><label data-studio-instrumental hidden>Describe your beat or instrumental<textarea name="instrumentalDescription" minlength="12" maxlength="350" rows="4" disabled placeholder="Rhythm, instruments, tempo and atmosphere — for example, gentle piano with soft strings and no vocals"></textarea><small id="studio-instrumental-count">0 / 350</small></label>
 <label>Target Duration<select name="duration" aria-label="Target duration">${duration}</select></label><p id="music-length-status" class="studio-status" role="status"></p>
 <input type="hidden" name="ownDirection" value="custom"><input type="hidden" name="musicDnaStyle" value=""><input type="hidden" name="musicDnaMood" value=""><input type="hidden" name="voice" value="male"><select name="musicDnaLanguages" multiple hidden aria-hidden="true"></select><label hidden><input type="checkbox" name="useVoice" ${ready?'':'disabled'}>Use my saved voice profile</label><p id="studio-generation-voice-mode" hidden></p><button id="studio-standard-voice" type="button" hidden>Use standard AI voice instead</button>
 <label class="check studio-rights"><input type="checkbox" name="rights" required><span id="studio-music-rights-text">I have permission to use these lyrics and voice, and authorize spending ${capabilities.prepaid_enabled?'25 LAE-MUSIC credits for 1 music generation':'1 music generation'}.</span></label><button class="button studio-generate" type="submit" ${allowance.active&&(allowance.unlimited||allowance.remaining_generations>0)&&capabilities.music_provider_configured?'':'disabled'}>Generate Music · ${capabilities.prepaid_enabled?'25 credits':'1 generation'}</button><p class="form-status" role="status"></p></form>
`;
}

function bindMusicMode(root,musicForm,prepaidStudio){
 const by=id=>root.querySelector("#"+id);
 const isInstrumental=()=>musicForm.elements.generationMode.value==='instrumental';
 const submit=musicForm.querySelector('[type=submit]'),vocalButton=submit.textContent,rights=by('studio-music-rights-text'),vocalRights=rights.textContent;
 const syncMode=()=>{
  const instrumental=isInstrumental();
  root.querySelector('[data-studio-vocals]').hidden=instrumental;
  root.querySelector('[data-studio-instrumental]').hidden=!instrumental;
  root.querySelectorAll('[data-studio-vocals] input,[data-studio-vocals] textarea,[data-studio-vocals] select').forEach(input=>input.disabled=instrumental);
  for(const key of ['lyrics','style'])musicForm.elements[key].required=!instrumental;
  musicForm.elements.instrumentalDescription.disabled=!instrumental;musicForm.elements.instrumentalDescription.required=instrumental;
  for(const key of ['voice','useVoice','musicDnaLanguages','musicDnaStyle','musicDnaMood','ownDirection'])if(musicForm.elements[key])musicForm.elements[key].disabled=instrumental;
  if(prepaidStudio)musicForm.elements.title.required=instrumental;
  by('studio-title-label').textContent=instrumental?'Music title':prepaidStudio?'Song Title (optional)':'Song Title';
  const label=instrumental?vocalButton.replace('Generate Music','Generate Instrumental'):vocalButton;
  const waiting=submit.textContent==='Please wait…';submit.dataset.originalText=label;if(!waiting)submit.textContent=label;
  rights.textContent=instrumental?vocalRights.replace('these lyrics and voice','this musical direction'):vocalRights;
  by('music-length-status').hidden=instrumental;
  by('studio-instrumental-count').textContent=musicForm.elements.instrumentalDescription.value.length+' / 350';
 };
 musicForm.querySelectorAll('[name=generationMode]').forEach(input=>input.onchange=()=>{musicForm.elements.rights.checked=false;syncMode();musicForm.dispatchEvent(new Event('input',{bubbles:true}));});
 musicForm.elements.instrumentalDescription.addEventListener('input',syncMode);
 musicForm.addEventListener('studio-vocal-mode',()=>{if(isInstrumental())musicForm.elements.rights.checked=false;musicForm.elements.generationMode.value='vocals';syncMode();});
 syncMode();
 return isInstrumental;
}

const guestKey='lae_guest_song_v1';
const songFields=['title','lyrics','style','duration','generationMode','instrumentalDescription'];
function guestSong(){
 try{return JSON.parse(sessionStorage.getItem(guestKey));}catch{return null;}
}
export function guestStudio(view,{navigate,toast}){
 loadStyles();
 if(!view.set(`<div class="production-studio" id="studio-workshop"><section id="studio-panel-music" data-production-panel="music">
 <header class="studio-panel-heading"><h1>Music Studio</h1></header>
 <p>Prepare your music here. Sign in to generate it for 25 credits.</p>
 ${musicFormMarkup(false,{prepaid_enabled:true},{})}</section></div>`))return;
 const root=document.getElementById('studio-workshop'),form=root.querySelector('form');
 // Signing in cannot authorize spending. Only the signed-in form collects consent.
 form.elements.rights.required=false;
 form.querySelector('.studio-rights').hidden=true;
 form.querySelector('[type=submit]').disabled=false;
 const choice=root.querySelector('#studio-voice-choice'),saved=guestSong();
 for(const key of songFields)if(typeof saved?.song?.[key]==='string')form.elements[key].value=saved.song[key];
 choice.value=saved?.choice||'male';
 bindMusicMode(root,form,true);
 const explain=()=>root.querySelector('#studio-persona-notice').textContent=choice.value==='persona'?'After signing in, choose your verified voice or open My Voice to set it up.':'';
 explain();
 function save(id){
  const song=Object.fromEntries(songFields.map(key=>[key,form.elements[key].value]));
  try{sessionStorage.setItem(guestKey,JSON.stringify({song,choice:choice.value,id}));return true;}
  catch{form.querySelector('.form-status').textContent='This browser cannot keep a draft. Copy your words before leaving or allow site storage.';return false;}
 }
 const signIn=document.getElementById('header-signin'),draftId=crypto.randomUUID();
 if(saved?.id)signIn.href='/join?role=artist&mode=signin&return=music&draft='+encodeURIComponent(saved.id);
 function saveForSignIn(){
  if(save(draftId))signIn.href='/join?role=artist&mode=signin&return=music&draft='+draftId;
 }
 form.oninput=saveForSignIn;
 form.onchange=()=>{explain();saveForSignIn();};
 form.onsubmit=event=>{
  event.preventDefault();
  const id=crypto.randomUUID();
  if(save(id))navigate('/join?role=artist&mode=register&return=music&draft='+id);
  else toast('Allow site storage to continue with your song.',true);
 };
}
export function receiveGuestSong(artistId){
 const url=new URL(location.href),id=url.searchParams.get('draft'),saved=guestSong();
 if(!id||id!==saved?.id||!saved.song)return;
 const key='lae_music_studio_draft:'+artistId;
 try{
  const previous=JSON.parse(localStorage.getItem(key));
  if(previous&&['title','style','lyrics','instrumentalDescription'].some(k=>previous[k]&&previous[k]!==saved.song[k])&&
     !confirm('You already have an unfinished song. Replace it with the song you just prepared? Cancel keeps your earlier song.'))return;
  localStorage.setItem(key,JSON.stringify({...saved.song,useVoice:false}));
  localStorage.setItem('lae_studio_voice_choice:'+artistId,saved.choice);
  sessionStorage.removeItem(guestKey);
 }catch{throw Error('Allow site storage and refresh this page to reopen your song.');}
 url.searchParams.delete('draft');
 history.replaceState({},'',url.pathname+url.search);
}
