import {topics,guide,matchQuestion} from './customer-support-guide.js';
const shell=document.getElementById('page');
const root=document.createElement('section');
root.id='customer-support';root.setAttribute('aria-label','LAE-MUSIC support');
root.innerHTML=`<div hidden class="guide-welcome" role="region" aria-label="First song guide">
<p>First time here? Want to create your first song? I can guide you step by step.</p>
<div><button type="button" class="guide-start">Show Me How</button><button type="button" class="guide-later">Maybe Later</button></div></div>
<button class="support-launch button" aria-label="Open customer support" aria-expanded="false"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11a8 8 0 0 1-8 8H7l-5 3 1.5-6A8 8 0 0 1 3 5a8 8 0 0 1 10-2 8 8 0 0 1 8 8Z"/><path d="M7 10h10M7 14h6"/></svg> Help</button>
<section class="support-window" role="dialog" aria-label="Customer support" hidden>
<header><div><strong>LAE-MUSIC support</strong><small>AI support guide</small></div><button type="button" class="guide-home">Guide</button><button type="button" class="support-min" aria-label="Minimize support">−</button><button type="button" class="support-close" aria-label="Close support">×</button></header>
<div class="guide-scroll">
<section class="guide-menu" aria-label="Choose a task"><h2>What would you like to do?</h2></section>
<section class="guide-advice" tabindex="-1" aria-live="polite" hidden></section>
<div class="support-messages" role="log" aria-live="polite" aria-label="Support conversation"></div>
<div class="support-suggestions" aria-label="Suggested questions"></div></div>
<form class="support-form"><label for="support-question">How can we help?</label><textarea id="support-question" rows="2" maxlength="1000" placeholder="Type your question…" required></textarea><div><span class="support-status" role="status"></span><button class="button" type="submit">Send</button></div></form>
<footer><button class="support-new" type="button">New chat</button><div class="support-handoff" hidden><p>Would you like to contact our customer support representative on WhatsApp?</p><label><input type="checkbox" class="support-consent"> Include a short description of the issue</label><p class="support-summary" hidden></p><a class="button" target="_blank" rel="noopener noreferrer">Open WhatsApp</a></div></footer>
</section>`;
if(shell)shell.before(root);else document.body.append(root);
const $=s=>root.querySelector(s),launch=$('.support-launch'),panel=$('.support-window'),log=$('.support-messages'),form=$('form'),field=$('textarea'),send=$('button[type="submit"]'),status=$('.support-status'),handoff=$('.support-handoff');
let conversation='',busy=false,number='',summary='I need help using LAE-MUSIC.',request=null,prior='';
function text(tag,value,className=''){const n=document.createElement(tag);n.textContent=value;if(className)n.className=className;return n;}
const welcome=$('.guide-welcome'),menu=$('.guide-menu'),detail=$('.guide-advice'),scroll=$('.guide-scroll'),suggestions=$('.support-suggestions');
let owner='',controller=null,current='',chatVersion=0;
function dismiss(){welcome.hidden=true;}
function resetGuide(){
 controller?.abort();current='';detail.hidden=true;detail.replaceChildren();
 menu.hidden=false;log.hidden=false;suggestions.hidden=false;scroll.scrollTop=0;
}
function message(value,kind){log.append(text('p',value,'support-message '+kind));scroll.scrollTop=scroll.scrollHeight;}
function open(){
 dismiss();panel.hidden=false;launch.hidden=true;launch.setAttribute('aria-expanded','true');
 if(current)void choose(current);
 else if(!menu.hidden)scroll.scrollTop=0;
 $('.support-close').focus({preventScroll:true});
}
function close(){
 controller?.abort();detail.replaceChildren();
 panel.hidden=true;launch.hidden=false;launch.setAttribute('aria-expanded','false');launch.focus({preventScroll:true});
}
function action(label,path){
 const a=text('a',label,'guide-link');a.href=path;
 if(shell&&!path.startsWith('/studio/'))a.dataset.nav='';
 if(!shell){a.target='_blank';a.rel='noopener';}
 a.onclick=()=>{close();resetGuide();};
 return a;
}
function option(key){
 const b=text('button',topics[key],'guide-option');b.type='button';b.dataset.topic=key;b.onclick=()=>choose(key);return b;
}
for(const key of Object.keys(topics).slice(0,7))menu.append(option(key));
async function choose(key){
 if(busy)return;
 controller?.abort();
 const abort=new AbortController();controller=abort;current=key;
 clearHandoff();menu.hidden=true;log.hidden=true;suggestions.hidden=true;detail.hidden=false;
 detail.replaceChildren(text('h2',topics[key]),text('p','Checking…'));
 scroll.scrollTop=0;detail.focus({preventScroll:true});
 const timer=setTimeout(()=>abort.abort(),12000);
 try{
  const result=await guide(key,abort.signal);
  if(abort.signal.aborted)return;
  detail.replaceChildren(text('h2',topics[key]));
  if(result.note)detail.append(text('p',result.note,'guide-note'));
  const list=document.createElement('ol');
  for(const step of result.steps)list.append(text('li',step));
  if(list.childElementCount)detail.append(list);
  for(const [label,path] of result.actions)detail.append(action(label,path));
  for(const topic of result.more)detail.append(option(topic));
  scroll.scrollTop=0;
 }catch{abort.abort();}
 finally{
  clearTimeout(timer);
  if(abort.signal.aborted&&controller===abort&&!panel.hidden&&current===key)
   detail.replaceChildren(text('p','I could not check that just now. Try again or contact support.'),option(key),action('Contact support','/contact'));
 }
}
$('.guide-home').onclick=()=>{if(!busy){resetGuide();clearHandoff();menu.querySelector('button').focus();}};
$('.guide-start').onclick=()=>{open();choose('music');};
$('.guide-later').onclick=()=>{dismiss();launch.focus({preventScroll:true});};
launch.onclick=open;$('.support-min').onclick=close;$('.support-close').onclick=close;

document.addEventListener('lae-guide-account',async ({detail:account})=>{
 const identity=account?account.role+'-'+account.id:'';
 if(identity===owner){
  if(current==='payment'&&location.pathname==='/studio'){close();resetGuide();}
  return;
 }
 // Initial session discovery can finish after the customer has already
 // opened Help. Keep that interaction intact on the first page load.
 const discovering=!owner&&account&&!panel.hidden;
 owner=identity;
 if(!discovering){
 dismiss();resetGuide();clearHandoff();
 conversation='';request=null;prior='';field.value='';status.textContent='';chatVersion++;
 busy=false;send.disabled=false;field.disabled=false;
 log.replaceChildren(text('p','Keep passwords and private details out of chat.','support-message assistant'));
 if(!panel.hidden)close();
 }
 if(!account?.welcome)return;
 try{
  const response=await fetch('/api/platform/support/welcome',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:account.role,id:account.id})});
  if(response.ok&&(await response.json()).show===true&&owner===identity&&panel.hidden)welcome.hidden=false;
 }catch{/* Help remains available if the prompt cannot be checked. */}
});
document.dispatchEvent(new Event('lae-guide-ready'));
// Never keep account-specific answers on screen when switching tabs or users.
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&current){controller?.abort();detail.replaceChildren();}
 else if(!document.hidden&&current&&!panel.hidden)choose(current);
});
root.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
function handoffLink(){const include=$('.support-consent').checked;$('.support-summary').hidden=!include;$('.support-summary').textContent=summary;handoff.querySelector('a').href='https://wa.me/'+number+'?text='+encodeURIComponent('Hello LAE-MUSIC support.'+(include?' '+summary:''));}
function clearHandoff(){number='';handoff.hidden=true;$('.support-consent').checked=false;$('.support-summary').hidden=true;handoff.querySelector('a').removeAttribute('href');}
function human(){if(!number)return;handoff.hidden=false;handoffLink();handoff.scrollIntoView({block:'nearest'});}
$('.support-consent').onchange=()=>{if(number)handoffLink();};
$('.support-new').onclick=()=>{if(busy)return;resetGuide();conversation='';request=null;prior='';log.replaceChildren();message('How can I help? Please keep passwords and private details out of chat.','assistant');clearHandoff();};
async function submit(question){
 if(busy||!question.trim())return;
 const topic=matchQuestion(question);
 if(topic){field.value='';return choose(topic);}
 const version=chatVersion;
 resetGuide();menu.hidden=true;clearHandoff();busy=true;send.disabled=true;field.disabled=true;status.textContent='Checking…';$('.support-suggestions').hidden=true;
 // An uncertain network response retries the same key, avoiding a second AI charge.
 if(prior!==question||!request)request=crypto.randomUUID();prior=question;
 message(question,'user');field.value='';
 try{
  const r=await fetch('/api/support/chat',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':request},body:JSON.stringify({message:question,conversation}),signal:AbortSignal.timeout(60000)});
  const data=await r.json();if(chatVersion!==version)return;if(!r.ok)throw Error(data.error||'Please try again.');
  message(data.answer,'assistant');conversation=data.conversation||conversation;summary=data.summary||summary;
  if(data.guide){const detail=document.createElement('details');detail.append(text('summary',data.guide.title||'Help guide'),text('p',data.guide.text||''));log.append(detail);}
  const links=document.createElement('div');links.className='support-links';
  for(const item of data.links||[]){if(!/^\/[a-z-]*$/.test(item.path)&&!['/studio/recording','/studio?tab=voice','/studio?tab=music','/workspace?tab=music&view=upload'].includes(item.path))continue;const a=text('a',item.label);a.href=item.path;if(shell&&!item.path.startsWith('/studio/'))a.setAttribute('data-nav','');else{a.target='_blank';a.rel='noopener';}links.append(a);}log.append(links);
  if(data.escalate===true&&data.whatsapp_number){number=data.whatsapp_number;human();}else if(data.escalate===true)log.append(action('Contact support','/contact'));request=null;status.textContent='';scroll.scrollTop=scroll.scrollHeight;
 }catch(error){if(chatVersion!==version)return;message(error.name==='TimeoutError'?'The reply is taking longer than expected. Please retry the same question.':error.message==='Failed to fetch'?'The connection was interrupted. Please check your connection and try again.':error.message,'assistant');status.textContent='Could not get a reply.';log.append(action('Contact support','/contact'));scroll.scrollTop=scroll.scrollHeight;}
 finally{if(chatVersion===version){busy=false;send.disabled=false;field.disabled=false;if(!panel.hidden&&matchMedia('(pointer:fine)').matches)field.focus();}}
}
form.onsubmit=e=>{e.preventDefault();submit(field.value);};
async function loadSupport(){
try{
 const r=await fetch('/api/support/config');if(!r.ok)throw Error();const data=await r.json();if(!log.childElementCount)message(data.greeting,'assistant');
 for(const q of data.suggestions||[]){const b=text('button',q);b.type='button';b.onclick=()=>submit(q);$('.support-suggestions').append(b);}
}catch{message('Live replies are temporarily unavailable. The guide still works.','assistant');}
if(!menu.hidden)scroll.scrollTop=0;
}
void loadSupport();

// Keep Help above the player and clear of the checkout, Generate and record buttons.
let frame=0;
function positionHelp(){
 if(frame)return;
 frame=requestAnimationFrame(()=>{
  frame=0;
  if(launch.hidden||!welcome.hidden)return;
  const box=launch.getBoundingClientRect();
  if(!box.width)return;
  const baseline=box.top+Number(launch.dataset.lift||0);
  const blocked=(x,y)=>document.elementsFromPoint(x,y).some(el=>
   !root.contains(el)&&el.matches('button,a,input,textarea,select,label,summary,[role=button],[role=tab],audio,canvas'));
  let lift=0;
  while(lift<210&&baseline-lift>75&&
    [box.left+6,box.right-6,box.left+box.width/2].some(x=>
      [6,box.height/2,box.height-6].some(dy=>blocked(x,baseline+dy-lift))))lift+=48;
  if(String(lift)!==launch.dataset.lift){
   launch.dataset.lift=lift;
   launch.style.transform='translateY(-'+lift+'px)';
  }
 });
}
window.addEventListener('scroll',positionHelp,{passive:true});
window.addEventListener('resize',positionHelp);
new ResizeObserver(positionHelp).observe(shell||document.body);
new MutationObserver(positionHelp).observe(document.body,{attributes:true,attributeFilter:['class']});
new MutationObserver(positionHelp).observe(launch,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(positionHelp).observe(welcome,{attributes:true,attributeFilter:['hidden']});
positionHelp();
