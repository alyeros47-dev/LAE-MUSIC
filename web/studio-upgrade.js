'use strict';
const el=id=>document.getElementById(id);
const message=s=>{el('message').textContent=s;};
const show=(...ids)=>ids.forEach(id=>el(id).hidden=false);
const session=()=>api('/api/recording/session');
const kind='recording_month';
const ref=new URLSearchParams(location.search).get('checkout');
async function api(path,body,key){
 const res=await fetch(path,{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',
   headers:{'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},
   body:body?JSON.stringify(body):undefined});
 const data=await res.json();
 if(!res.ok)throw Error(data.error||'Check your connection and try again.');
 return data;
}
function button(label,fn){
 const b=el('action');
 b.textContent=label;b.hidden=false;b.disabled=false;
 b.onclick=async()=>{
   b.disabled=true;
   try{await fn();}catch(error){problem(error);}
 };
}
function problem(error){
 message(error.message+' If you have paid, check your purchase before trying again.');
 show('records');
 button('Check access again',init);
}
function active(info){
 if(info.complimentary===true){
   location.replace('/studio/recording?mode=pro');
   return true;
 }
 if(!info.professional_until)return false;
 el('action').hidden=true;
 message('Your Professional Studio is active until '+new Date(info.professional_until).toLocaleString()+'.');
 show('open','pod');return true;
}
async function verify(id){
 if(!/^[0-9a-f-]{36}$/.test(id))throw Error('Open your original payment link.');
 const path='/api/platform/payments/checkouts/'+id;
 const {checkout}=await api(path);
 if(checkout.order_kind!==kind)throw Error('This payment is for another product.');
 show('records');
 message('Checking this payment with Monnify. Please do not pay again.');
 for(let i=0;i<5;i++){
   if(i)await new Promise(resolve=>setTimeout(resolve,5000));
   if(i%3===0&&checkout.status!=='paid')await api(path+'/verify',{});
   if(active(await session()))return;
 }
 message('We are still waiting for confirmation. Keep your reference '+checkout.reference+' and do not pay again.');
 button('Check payment again',()=>verify(id));
}
function payLink(c){
 const url=new URL(c.checkout_url);
 if(c.order_kind!==kind||c.mode!=='live'||c.provider!=='monnify'||url.protocol!=='https:'||
    !['sdk.monnify.com','checkout.monnify.com'].includes(url.hostname)||url.username||url.password||url.port)
   throw Error('Open your purchase records to check this payment.');
 location.assign(url.href);
}
async function review(){
 const caps=await api('/api/platform/payments/capabilities');
 if(!caps.enabled||caps.mode!=='live'||!caps.providers.some(p=>p.id==='monnify'&&p.currencies.includes('NGN')))
   throw Error('Checkout is unavailable right now.');
 const {order}=await api('/api/platform/purchases',{kind,plan:'professional'},crypto.randomUUID());
 const {checkouts}=await api('/api/platform/payments/checkouts');
 const existing=checkouts.find(c=>c.order_id===order.id);
 if(existing){
   if(existing.status!=='ready'||!existing.checkout_url)return verify(existing.id);
   message('Your existing checkout is open for '+price(existing)+'. Only continue if you have not paid.');
   show('records');
   return button('Continue existing payment',()=>payLink(existing));
 }
 const {quote}=await api('/api/platform/payments/quote',{order_id:order.id,provider:'monnify',currency:'NGN'});
 const total=price(quote);
 message('One month of Professional Studio costs $2 USD. You will pay '+total+' through Monnify. Access starts when payment is confirmed.');
 button('Pay '+total,async()=>{
   const {checkout}=await api('/api/platform/checkout',{quote_id:quote.id},quote.id);
   if(checkout.status==='ready'&&checkout.checkout_url)return payLink(checkout);
   return verify(checkout.id);
 });
}
function price(q){
 const charge=Number(q.charge_minor);
 if(Number(q.base_minor)!==200||q.base_currency!=='USD'||q.charge_currency!=='NGN'||!Number.isSafeInteger(charge)||charge<1)
   throw Error('We could not confirm the total.');
 return new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(charge/100);
}
async function init(){
 const info=await session();
 if(!info.signed_in){
   el('action').hidden=true;
   message('Sign in with your Creator account to continue.');
   if(ref)el('login').href+='&checkout='+encodeURIComponent(ref);
   return show('login','register');
 }
 if(active(info))return;
 if(ref)return verify(ref);
 message('Check your exact local payment amount before you decide.');
 button('Review payment',review);
}
init().catch(problem);
