import {demoLink} from './referral-demo.js';
// Public purchase entry. No account, payment, entitlement or commission is
// created here. Guest checkout must be independently verified before signup.
export const ARTIST_PACKAGES = ['starter', 'growth', 'professional'];
export const artistPackageLabel = id => ({starter:'Starter',growth:'Growth',professional:'Premium'})[id] || id;

export function artistPackageBenefits(plan,e){
 return `<ul><li>${e(plan.studioGenerations)} music generations / year</li><li>Up to ${e(plan.uploads)} songs / year</li><li>Create and publish Studio songs</li><li>Earn from eligible streams</li></ul>`;
}

export function packageReferral(url) {
  const value = url.searchParams.get('ref') || '';
  return /^[1-9][0-9]{0,15}$/.test(value) && Number.isSafeInteger(Number(value)) ? value : '';
}

export function artistPackageLink(url, plan) {
  const query = new URLSearchParams();
  const ref = packageReferral(url);
  if (ref) query.set('ref', ref);
  const demoRef=url.searchParams.get('demo_ref');
  if(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(demoRef||''))query.set('demo_ref',demoRef);
  if(url.searchParams.get('demo')==='1')query.set('demo','1');
  if (ARTIST_PACKAGES.includes(plan)) query.set('product', plan);
  return '/start' + (query.size ? '?' + query : '');
}

export function artistPackageEntry(url, session = {}, {onlineCheckout=false}={}) {
  if(session.launch?.offer_enabled&&url.pathname==='/join')return false;
  if(url.pathname==='/join'&&url.searchParams.get('return')==='external'&&ARTIST_PACKAGES.includes(url.searchParams.get('plan')))return false;
  if(onlineCheckout&&url.pathname==='/join'&&url.searchParams.get('return')==='monnify')return false;
  if(url.searchParams.get('return')==='bank-payment')return false;
  if(session.artist_testing_open===true)return false;
  if(session.artist_promotion_open===true&&url.pathname==='/join')return false;
  if (url.hash === '#signin' || url.searchParams.get('social') === 'complete') return false;
  if (['/start', '/get-started'].includes(url.pathname)) return true;
  if (url.pathname !== '/join' || ['signin', 'login'].includes(url.searchParams.get('mode'))) return false;
  const role = url.searchParams.get('role');
  if (role === 'partner' || role === 'listener') return false;
  if (url.searchParams.has('product')) return true;
  return role === 'artist' && url.searchParams.get('mode') === 'register' && !session.artist && !session.listener && !session.review_test_access;
}

export async function artistPackagesPage(view, url, { api, e, heading, notice, currencyDisplay, session={}, manualBank=false, onlineCheckout=false }) {
  const catalogue = await api('/api/plans');
  if (!ARTIST_PACKAGES.every(name => Number.isFinite(catalogue.plans?.[name]?.usd) && catalogue.plans[name].usd > 0)) {
    throw Error('Creator package prices are unavailable. Please try again.');
  }
  const ref = packageReferral(url), requested = url.searchParams.get('product');
  const selected = ARTIST_PACKAGES.includes(requested) ? requested : '';
  const focused=!!ref&&!!selected&&!url.searchParams.has('compare');
  const monnifyLink=plan=>{
    const query=new URLSearchParams({product:plan,return:'monnify'});if(ref)query.set('ref',ref);
    if(session.artist)return '/workspace?tab=plans&checkout_start=1&'+query;
    if(session.listener)return '/account?tab=roles&role=listener&'+query;
    return '/join?role=artist&mode=signin&'+query;
  };
  const invalidRef = url.searchParams.has('ref') && !ref;
  const invalidProduct = url.searchParams.has('product') && !selected;
  const label = artistPackageLabel;
  const chosen = selected ? `${label(selected)} · $${catalogue.plans[selected].usd} USD / year` : 'Choose the Creator package that fits your music.';
  if (!view.set(heading('CREATOR PACKAGES', 'Choose your Creator package.', 'Choose a yearly plan.') +
    (url.searchParams.get('demo')==='1'?notice('Demo referral link. Use demo funds only; no real package or commission is created.',true):'') +
    (session.artist_promotion_open&&!session.artist?`<section class="notice"><p>Verify your email and check Launch benefits in your Creator Dashboard. While places remain, choose five existing-song uploads or one free generation with up to two songs.</p><a class="button" data-nav href="/join?role=artist&amp;mode=register&amp;return=artist-promotion${selected?'&amp;product='+e(selected):''}${ref?'&amp;ref='+e(ref):''}">Try one free generation</a></section>`:'') +
    (ref ? `<p>Referred by partner ${e(ref)}.</p>` : '') +
    (invalidRef ? notice('This referral reference is invalid. Ask the partner for a corrected link before paying.', true) : '') +
    (invalidProduct ? notice('This package was not found. The available Creator packages are shown below.', true) : '') +
    `<div class="price-grid">${(focused?[selected]:ARTIST_PACKAGES).map(name => {
      const plan = catalogue.plans[name];
      return `<article class="price-card ${selected === name ? 'featured' : ''}" aria-labelledby="package-${name}"><span class="eyebrow">ANNUAL CREATOR PACKAGE</span><h2 id="package-${name}">${label(name)}</h2><div class="price">$${e(plan.usd)}<small> / year</small></div>${currencyDisplay.markup('artist_subscription', name)}${artistPackageBenefits(plan,e)}<button class="button ${selected === name ? '' : 'secondary'}" data-package="${name}" aria-pressed="${selected === name}">Choose ${label(name)}</button></article>`;
    }).join('')}</div>${focused?'<p><a data-nav href="'+e(artistPackageLink(url,selected)+'&compare=1')+'">See other Creator packages</a></p>':''}${currencyDisplay.info()}<p><a href="/how-it-works" data-nav>How it works</a> · <a href="/external-upload-packages" data-nav>External music upload packages</a></p><section class="panel" id="package-next-step" tabindex="-1"><span class="eyebrow">YOUR NEXT STEP</span><p id="package-selection">${e(chosen)}</p>${onlineCheckout?'<h2>Pay with Monnify.</h2><p>'+(session.artist?'Continue with your selected package.':'Sign in or create your account to pay securely.')+'</p><a class="button" id="monnify-package-payment" data-nav href="'+e(monnifyLink(selected||'starter'))+'">Continue with Monnify</a>':manualBank&&!session.artist&&!session.listener?'<h2>Pay by bank transfer.</h2><p>See the amount and bank details, then pay.</p><a class="button" id="bank-guest-payment" data-nav href="/pay?kind=artist_subscription&amp;plan='+e(selected||'starter')+(ref?'&amp;ref='+e(ref):'')+'">Continue to bank payment</a>':manualBank&&session.artist?'<h2>Bank transfer is available.</h2><p>Continue with your selected package.</p><a class="button" id="bank-account-payment" data-nav href="/workspace?tab=plans'+(ref?'&amp;ref='+e(ref):'')+'">Continue in my Creator account</a>':'<h2>Payment is currently unavailable.</h2><p>You can compare packages now. You have not been charged, and no Creator account has been created. Account setup in this purchase flow will open only after a verified payment.</p>'}${!onlineCheckout&&catalogue.referralDemoAvailable?`<p>Test the referral journey without real money or paid studio access.</p><a class="button" id="try-demo-payment" data-nav href="${e(demoLink(url,selected||'starter'))}">Try demo payment</a>`:''}</section>`)) return;
  document.querySelectorAll('[data-package]').forEach(button => {
    button.onclick = () => {
      const name = button.dataset.package;
      history.replaceState({}, '', artistPackageLink(url, name));
      const monnify=document.getElementById('monnify-package-payment');if(monnify)monnify.href=monnifyLink(name);
      const guestBank=document.getElementById('bank-guest-payment');if(guestBank)guestBank.href='/pay?kind=artist_subscription&plan='+name+(ref?'&ref='+ref:'');
      const demo=document.getElementById('try-demo-payment');if(demo)demo.href=demoLink(url,name);
      document.querySelectorAll('[data-package]').forEach(choice => {
        const active = choice.dataset.package === name;
        choice.setAttribute('aria-pressed', String(active));
        choice.classList.toggle('secondary', !active);
        choice.closest('.price-card').classList.toggle('featured', active);
      });
      document.getElementById('package-selection').textContent = `${label(name)} · $${catalogue.plans[name].usd} USD / year`;
      const next = document.getElementById('package-next-step');
      next.focus({preventScroll: true});
      next.scrollIntoView({block: 'start', behavior: 'smooth'});
    };
  });
  currencyDisplay.paint();
}
