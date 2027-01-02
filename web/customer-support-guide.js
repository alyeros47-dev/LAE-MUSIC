// Read-only guide. No balances, recordings, drafts or checkout details are sent to the chat model.
import {previousCreditCheckout, CREDIT_PURCHASE} from './credit-payment-return.js';

const music='/studio?tab=music',voice='/studio?tab=voice',history='/studio?tab=library&view=history';
const song=['Open Music Studio',music],buy=['Buy Credits','/credits'],contact=['Contact support','/contact'];
const generation=['Generation history',history],purchaseHistory=['Purchase history','/credits?tab=history'];
const createSteps=[
 'Choose Song with Vocals. Add a title and paste your lyrics. For music without singing, choose Beat / Instrumental instead.',
 'Describe the sound you want, for example “joyful Gospel praise with lively drums”. For a vocal song, choose a voice.',
 'Choose a length, read the agreement and tick the permissions that apply. Tap Generate Music once.'
];
export const topics={
 music:'Create music with AI',
 voice:'Use my own voice to generate music',
 record:'Record and produce my own song',
 credits:'Buy music credits',
 upload:'Upload and publish music',
 learn:'How to use LAE-MUSIC',
 other:'Something else',
 payment:'Check a credit payment',
 status:'Check a song or a generation error'
};
export function matchQuestion(value){
 const q=value.trim().toLowerCase().replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 const exact=Object.keys(topics).find(k=>topics[k].toLowerCase()===q);
 if(exact)return exact;
 if(/^(?:(?:how (?:do i|can i|to)|where (?:do|can) i|i want to) )?(?:buy|get|purchase|top up) (?:music )?credits?$|^(?:how much (?:is|are|does)|what is the price of) (?:a song|music credits?|one generation|a generation|50 credits)(?: cost)?$|^(?:my |check my )?(?:music )?credit balance$|^how many credits do i have$/.test(q))return 'credits';
 if(/^(?:how (?:can i|do i|to) |i want to )?(?:make|generate|create) (?:my first song|a song|music)(?: with ai)?$|^where is (?:the )?(?:ai )?music studio$/.test(q))return 'music';
 if(/^(?:how (?:can i|do i|to) )?(?:use my (?:own )?voice|create a voice profile)(?: to (?:create|generate) (?:a song|music))?$|^is my (?:voice|persona|voice profile) ready$/.test(q))return 'voice';
 if(/^(?:how (?:can i|do i|to) )?record (?:a song|my voice|vocals)$/.test(q))return 'record';
 if(/^(?:how (?:can i|do i|to) )?(?:upload|publish) (?:music|a song|my song)$/.test(q))return 'upload';
 if(/^(?:i (?:already )?paid(?: but (?:no credits|my credits are missing))?|(?:my )?(?:credit )?payment (?:pending|status|failed|not confirmed)|is my payment confirmed|where are my credits)$/.test(q))return 'payment';
 if(/^(?:my )?(?:(?:song|generation) (?:is )?(?:pending|stuck|failed|queued|status)|generate (?:music )?button (?:is )?(?:disabled|not working))$/.test(q))return 'status';
}

async function read(path,signal){
 try{
  const r=await fetch(path,{signal,cache:'no-store',credentials:'same-origin'});
  return r.ok?await r.json():null;
 }catch{return null;}
}
function advice(note,steps,actions,more=[]){return {note,steps,actions,more};}
function creatorEntry(key){
 const target=key==='upload'||key==='voice'?key:'music';
 return advice('You need a Creator account for this step.',[
  'Already registered? Sign in with the email you used before. Otherwise, choose Create a Creator account.'
 ],[['Sign in as Creator','/join?role=artist&mode=signin&return='+target],['Create a Creator account','/join?role=artist&mode=register&return='+target],['Forgot password','/recover']]);
}
function pricing(cat){
 if(!cat?.enabled||cat.currency!=='USD'||![cat.credits_per_generation,cat.generation_unit_minor,cat.minimum_quantity].every(x=>Number.isSafeInteger(x)&&x>0))return '';
 const cost=cat.generation_unit_minor/100;
 return 'One generation uses '+cat.credits_per_generation+' credits ($'+cost.toFixed(2)+'). Packages start at '+cat.minimum_quantity+' credits ($'+(cost*cat.minimum_quantity/cat.credits_per_generation).toFixed(2)+') before fees.';
}
function latestSong(item){
 const state=item?.status;
 if(['reserved','pending','running','processing'].includes(state))return 'Your latest song is waiting or being made. Open it in Generation history and tap Check again. Avoid submitting it twice.';
 if(state==='failed')return 'Your latest request failed. Check your available balance before retrying. Contact support if credits are missing.';
 if(state==='succeeded')return 'Your latest generation finished. Open it in Generation history to listen.';
 return '';
}
function paymentAdvice(checkout,id,credits){
 const purchase=credits?.purchases?.find(p=>p.id===checkout?.order_id);
 const valid=id&&checkout?.id===id&&checkout.order_kind===CREDIT_PURCHASE&&checkout.order_id;
 const warning='If money left your account, do not pay again. Keep the reference and contact support if the payment stays unresolved.';
 if(valid&&checkout.status==='paid'){
  if(purchase?.status==='paid'&&purchase.expires_at)return advice('This credit payment is confirmed.',[
   'Open Music Studio to see your available balance and continue your song.'
  ],[song,purchaseHistory,contact]);
  return advice('Payment is confirmed. I could not verify the credit allocation.',[warning],[purchaseHistory,contact]);
 }
 if(valid&&['ready','review','initializing'].includes(checkout.status)&&checkout.quote_current!==false)
  return advice('This checkout has no confirmed payment yet. Opening checkout alone does not mean you paid.',[
   'If you paid, tap Check payment. Once verified, the site takes you back to Music Studio.',warning,
   'If you never paid, you can choose a package again.'
  ],[['Check payment','/credits?checkout='+id],buy,contact]);
 if(valid)return advice('This checkout is closed or expired.',[warning,'If you did not pay, choose a package again.'],[purchaseHistory,buy,contact]);
 const last=credits?.purchases?.[0];
 if(!id&&last?.status==='paid'&&last.expires_at&&Number.isSafeInteger(last.quantity)){
  return advice('The most recent credit order in your purchase history is marked paid ('+last.quantity+' credits).',[
   'Match the order in Purchase history. Your available balance may differ if you have used credits or they have expired.',
   'For a different payment, check its own reference. If you were charged and credits are missing, contact support before paying again.'
  ],[song,purchaseHistory,contact]);
 }
 return advice('I could not verify a specific checkout here.',[
  'Open Purchase history on the Creator account you used to pay. Match the date and amount.',warning
 ],[purchaseHistory,contact,song]);
}
export async function guide(key,signal){
 if(key==='record')return advice('Use the Recording Studio to keep your real performance.',[
  'Start in free Basic mode. Import your instrumental, plug in headphones and practise.',
  'Allow microphone access, record your voice, then listen and balance the two volumes. Download your mix before closing.'
 ],[['Open Recording Studio','/studio/recording'],['Basic tutorial','/studio/how-to/basic'],['Professional tutorial','/studio/how-to/professional']]);
 if(key==='learn')return advice('Start with what you want to do.',[
  'Choose Discover to listen. To make a song, sign in as a Creator and open Music Studio.',
  'Use your Creator Dashboard to manage your releases. You can reopen Help whenever you need it.'
 ],[['How it works','/how-it-works'],['Discover music','/discover'],['Creator Dashboard','/workspace']],['music']);
 if(key==='other')return advice('Type your question below or open the Help Centre.',[
  'Tell us which button you tapped and what happened. Keep passwords, bank details and verification codes private.'
 ],[['Help Centre','/faq'],contact],['payment','status']);
 const get=path=>read(path,signal);
 const session=await get('/api/platform/session');
 const owner=session?.artist?.id;
 if(!owner&&key!=='credits'){
  if(!session)return advice('I could not check your sign-in. Reconnect and try again.',[],[['My account','/account'],contact]);
  if(key==='payment')return advice('Use the Creator account that opened checkout. If you paid, do not pay again.',[],[['Sign in to check credits','/join?role=artist&mode=signin&return=credits'],contact]);
  if(key==='music'&&!session.listener)return advice('Try the Music Studio before signing in.',['Choose a song or instrumental and describe your music. Sign in when you are ready to generate.'],[['Open Music Studio','/studio?tab=music']]);
  return creatorEntry(key);
 }
 if(key==='upload')return advice('Only publish Gospel music you have the rights to share.',[
  'If you see a credits or agreement screen, complete the required step first. Music made outside LAE-MUSIC needs separate upload access.',
  'For a generated song, open it in Generation history and choose Upload this song. For your own file, open Upload Music and check your upload access.',
  'Add the song details, follow the rights checks and review the release before publishing.'
 ],[['Upload Music','/workspace?tab=music&view=upload'],generation,['Publishing policy','/publishing-policy']]);
 const query=new URL(location.href);
 const current=query.pathname==='/credits'?query.searchParams.get('checkout'):null;
 const id=current&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(current)?current:previousCreditCheckout(owner);
 const wantsMusic=['music','status'].includes(key);
 const [credits,allowance,cat,profile,records,checkout,caps]=await Promise.all([
  owner&&['credits','payment'].includes(key)&&get('/api/platform/credits'),
  (wantsMusic||key==='voice')&&get('/api/artist/studio-allowance'),
  (wantsMusic||key==='credits')&&get('/api/platform/credits/catalogue'),
  key==='voice'&&get('/api/voice/profile'),
  wantsMusic&&get('/api/artist/studio-history'),
  key==='payment'&&id&&get('/api/platform/payments/checkouts/'+id),
  (wantsMusic||key==='voice')&&get('/api/platform/capabilities')
 ]);
 if(owner&&(await get('/api/platform/session'))?.artist?.id!==owner)
  return advice('Your session changed or could not be checked. Reopen Help after signing in.',[],[['My account','/account']]);
 if(key==='payment')return paymentAdvice(checkout?.checkout,id,credits);
 const n=credits?.wallet?.available??allowance?.prepaid?.available;
 const balance=Number.isSafeInteger(n)&&n>=0?'You have '+n+' available music credits. ':'';
 const ready=allowance?.active===true&&(allowance.unlimited===true||allowance.remaining_generations>0);
 const low=!ready&&session?.prepaid_enabled&&allowance?.remaining_generations===0;
 if(key==='credits'){
  if(cat?.enabled===false||cat?.sales_available===false)return advice(balance+'Credit sales are temporarily unavailable.',[],[buy,contact],['payment']);
  return advice(balance+pricing(cat),[
   ...(!owner?['Sign in as a Creator to purchase credits.']:[]),
   'Choose a package and currency. Check the total, fees and expiry before confirming.',
   'Complete payment using the checkout options shown. Return in the same browser to continue your song after verification.'
  ],[buy,...(owner?[purchaseHistory,song]:[['Creator sign-in','/join?role=artist&mode=signin&return=credits']])],['payment']);
 }
 if(key==='voice'){
  const openVoice=['Open My Voice',voice];
  if(profile?.hasVoice===true&&profile.status==='ready')
   return advice('Your saved voice is ready.',[
    'Open My Voice and tap Use in Music. Enter your song details and check the saved voice before generating.',
    ...(low?['You need more available music credits before you generate.']:[])
   ],[openVoice,...(low?[buy]:[]),contact]);
  if(profile?.failure?.retry_allowed===false||profile?.status==='verification_required')
   return advice('Your voice needs a review. Do not send another recording.',[
    'Open My Voice and tap Refresh status. If it stays the same, contact support.'
   ],[openVoice,contact]);
  if(!['none','failed'].includes(profile?.status)){
   const waiting=['pending','submitting','training','processing','uncertain','uploading'].includes(profile?.status);
   return advice(waiting?'Your saved voice is not ready yet.':'I could not verify your voice profile.',[
    'Open My Voice and tap Refresh status. Do not submit another recording while a request is in progress.'
   ],[openVoice,contact]);
  }
  if(!caps?.voice_upload_available&&!caps?.voice_upload_verified)
   return advice('I could not confirm that new voice uploads are available. You can still record your natural voice.',[],[openVoice,['Open Recording Studio','/studio/recording'],contact]);
  return advice(profile.status==='failed'?'Your profile was not accepted. Check the message in My Voice before trying again.':'Start with a clear recording of your own singing.',[
   'In My Voice, record yourself singing alone or upload your own MP3 or WAV. Listen back and confirm permission.',
   'Tap Verify & Create Persona. When ready, tap Use in Music. A generated voice may sound different from your recording.'
  ],[openVoice,...(low?[buy]:[]),contact]);
 }
 const latest=latestSong(records?.generations?.[0]);
 if(key==='status')return advice(latest||(records?.generations?.length===0?'No generations appear in your history yet.':'I could not confirm your latest song status.'),[
  balance+'If Generate Music is unavailable, check your credits, song details, voice choice and permission boxes.',
  'If the problem continues, share the generation reference with support.'
 ],[generation,...(low?[buy]:[]),song,contact]);
 if(low&&cat?.sales_available===false)return advice('You need more available credits. Credit sales are temporarily unavailable.',[latest||'You can still write your lyrics in Music Studio.'],[song,contact],['payment']);
 if(caps?.music_provider_configured===false)return advice('Music generation is temporarily unavailable.',[latest||'Try again later.'],[generation,contact]);
 const note=balance+(ready?'You have access to generate music.':low?pricing(cat)+' You need more available credits to generate.':'Check your available generations in Music Studio before submitting.');
 return advice(note,[...(latest&&records.generations[0].status!=='succeeded'?[latest]:[]),...createSteps],
  low?[buy,['Write my song first',music]]:[song],['status','payment']);
}
