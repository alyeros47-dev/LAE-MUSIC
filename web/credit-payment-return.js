// A payment return resumes its owned checkout. Browser success flags never grant credits.
export const CREDIT_PURCHASE='prepaid_generation_credits';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const STORAGE='lae_pending_credit_checkout_v1';
export function rememberCreditCheckout(checkout,artistId){if(!UUID.test(checkout?.id||''))return;try{localStorage.setItem(STORAGE,JSON.stringify({id:checkout.id,artistId:String(artistId),at:Date.now()}));}catch{}}
function remembered(artistId){try{const x=JSON.parse(localStorage.getItem(STORAGE)||'null');return x&&UUID.test(x.id)&&x.artistId===String(artistId)&&Date.now()-x.at<72*3600000?x.id:null;}catch{return null;}}
function forget(id){try{const x=JSON.parse(localStorage.getItem(STORAGE)||'null');if(x?.id===id)localStorage.removeItem(STORAGE);}catch{}}
export async function creditPaymentReturn(view,url,ctx){
 const {api,e,session,navigate,refreshSession,toast}=ctx;
 const id=url.searchParams.get('checkout')||(url.pathname==='/credits'&&session.artist?remembered(session.artist.id):null);
 if(!id)return false;
 const render=(title,message,action='')=>view.set(`<section class="prepaid-page"><h1>${e(title)}</h1><p role="status">${e(message)}</p>${action}</section>`);
 if(!UUID.test(id)){render('Check your payment link.','Use the original payment return link. You do not need to pay again.');return true;}
 if(!session.artist){render('Sign in to use your purchase.','Use the same account that made the payment. You do not need another account or another payment.',`<a class="button" data-nav href="/join?role=artist&amp;mode=signin&amp;return=artist-checkout&amp;checkout=${id}">Sign in to my paid account</a>`);return true;}
 let running=false,tries=0;
 const check=async()=>{
  if(running||!view.active())return;running=true;tries++;
  render('Checking your credit payment…','We are checking your original payment reference. You do not need to pay again.');
  try{
   let c=tries===1&&ctx.initialCheckout?ctx.initialCheckout:(await api('/api/platform/payments/checkouts/'+id)).checkout;
   if(c.order_kind&&c.order_kind!==CREDIT_PURCHASE){forget(id);navigate('/workspace?tab=purchases&checkout='+id);return;}
   if(c.status!=='paid')c=(await api('/api/platform/payments/checkouts/'+id+'/verify','POST',{})).checkout;
   if(!view.active())return;
   if(c.status==='paid'){
    const [credits,subscription]=await Promise.all([api('/api/platform/credits'),api('/api/artist/subscription')]);
    const purchase=credits.purchases.find(p=>p.id===c.order_id&&p.status==='paid'&&p.expires_at);
    if(!purchase||subscription.prepaid_studio_access!==true)throw Error('Your payment is verified. Your credit activation is being checked. Do not pay again.');
    if(!await refreshSession())throw Error('Your payment is verified. Reconnect to refresh your signed-in account; do not pay again.');
    if(!view.active())return;forget(id);toast('Payment verified. Your music credits are ready.');navigate('/studio?tab=music');return;
   }
   throw Error('Your payment is awaiting confirmation. Keep this payment reference and check again. Do not pay again.');
  }catch(error){
   if(!view.active())return;
   render(error.status===404?'Use the account that paid.':'Checking your credit payment',error.status===404?'This payment belongs to a different account. Sign in to the account used for payment; do not pay again.':error.message||'Payment verification is temporarily unavailable. Keep your reference and do not pay again.',error.status===404?'<a class="button" data-nav href="/account?role=artist">Open My account</a>':'<button type="button" class="button" id="credit-payment-retry">Check payment again</button>');
   const button=document.getElementById('credit-payment-retry');if(button)button.onclick=()=>check();
   if(error.status!==404&&tries<4)setTimeout(()=>{if(view.active())check();},5000);
  }finally{running=false;}
 };
 await check();return true;
}
