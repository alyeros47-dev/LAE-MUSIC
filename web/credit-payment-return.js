// Only an explicit return link can open payment verification. A browser bookmark
// can offer a way back, but never decides whether a customer has paid.
export const CREDIT_PURCHASE='prepaid_generation_credits';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const STORAGE='lae_pending_credit_checkout_v1';
export function rememberCreditCheckout(checkout,artistId){
 if(!artistId||!UUID.test(checkout?.id||''))return;
 try{localStorage.setItem(STORAGE,JSON.stringify({id:checkout.id,artistId:String(artistId),at:Date.now()}));}catch{}
}
export function previousCreditCheckout(artistId){
 try{
  const x=JSON.parse(localStorage.getItem(STORAGE)||'null');
  if(artistId&&x&&UUID.test(x.id)&&x.artistId===String(artistId)&&Date.now()-x.at<72*3600000)return x.id;
 }catch{}
 return null;
}
function forget(id){try{const x=JSON.parse(localStorage.getItem(STORAGE)||'null');if(x?.id===id)localStorage.removeItem(STORAGE);}catch{}}
export async function creditPaymentReturn(view,url,ctx){
 const {api,e,session,navigate,refreshSession,toast}=ctx;
 const id=url.searchParams.get('checkout');
 if(!id||!UUID.test(id))return false;
 const back='<a class="button secondary" href="/credits" data-nav>Back to credit packages</a>';
 const render=(title,message,action='')=>view.set(`<section class="prepaid-page"><h1>${e(title)}</h1><p role="status">${e(message)}</p><div class="row-actions">${action}${back}</div></section>`);
 if(!session.artist){
  render('Sign in to check this purchase.','Use the same Creator account that opened checkout.',`<a class="button" data-nav href="/join?role=artist&amp;mode=signin&amp;return=artist-checkout&amp;checkout=${id}">Sign in to my paid account</a>`);
  return true;
 }
 const path='/api/platform/payments/checkouts/'+id;
 let running=false,tries=0,timer;
 const check=async()=>{
  if(running||!view.active())return;
  clearTimeout(timer);
  running=true;tries++;
  let owned=false;
  try{
   let c=tries===1&&ctx.initialCheckout?ctx.initialCheckout:(await api(path)).checkout;
   if(!view.active())return;
   if(c?.id!==id||!c.order_id||!c.order_kind)throw Error('We could not find this checkout.');
   if(c.order_kind!==CREDIT_PURCHASE){forget(id);navigate('/workspace?tab=purchases&checkout='+id);return;}
   owned=true;
   if(c.status!=='paid'){
    if(!['ready','review','initializing'].includes(c.status)){
     forget(id);render('Checkout closed','If you did not pay, return to the packages. If you were debited, check your purchase history before trying again.');return;
    }
    render('Checking your credit payment…','We are checking this checkout with the payment provider.');
    const verified=(await api(path+'/verify','POST',{})).checkout;
    if(!view.active())return;
    if(verified?.id!==id||verified.order_id!==c.order_id||verified.order_kind!==CREDIT_PURCHASE)throw Error('We could not verify this payment reference.');
    c=verified;
   }
   if(c.status==='paid'){
    const [credits,subscription]=await Promise.all([api('/api/platform/credits'),api('/api/artist/subscription')]);
    const purchase=credits.purchases.find(p=>p.id===c.order_id&&p.status==='paid'&&p.expires_at);
    if(!purchase||subscription.prepaid_studio_access!==true)throw Error('Your payment is verified. Your credit activation is being checked. Do not pay again.');
    if(!await refreshSession())throw Error('Your payment is verified. Reconnect to refresh your signed-in account. Do not pay again.');
    if(!view.active())return;
    forget(id);toast('Payment verified. Your music credits are ready.');navigate('/studio?tab=music');return;
   }
   const expired=c.quote_current===false||c.status==='expired';
   const message=expired?'This checkout has expired.':'No payment has been confirmed.';
   throw Error(message+' If you did not pay, return to the packages. If money left your account, do not pay again. Check this payment below.'+(c.reference?' Reference '+c.reference:''));
  }catch(error){
   if(!view.active())return;
   if(error.status===404&&!owned){
    forget(id);render('Use the account that paid.','We could not find this checkout on this account.','<a class="button" data-nav href="/account?role=artist">Open My account</a>');return;
   }
   render('Credit purchase',error.message||'We could not confirm your payment. If you paid, check again before making another payment.','<button type="button" class="button" id="credit-payment-retry">Check payment again</button>');
   const button=document.getElementById('credit-payment-retry');if(button)button.onclick=check;
   if(owned&&tries<4)timer=setTimeout(check,5000);
  }finally{running=false;}
 };
 await check();return true;
}
