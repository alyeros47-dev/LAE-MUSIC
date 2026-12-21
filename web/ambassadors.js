const sections=[['overview','Overview'],['network','My Affiliate Network'],['commissions','Commissions and Rewards'],['marketing','Marketing Materials'],['withdrawals','Withdrawals']];
const money=(value,currency='USD')=>new Intl.NumberFormat('en-US',{style:'currency',currency}).format(Number(value||0)/100);
const count=value=>Number(value||0).toLocaleString();
const date=value=>value?new Date(value).toLocaleDateString():'';
const card=(label,value)=>`<article class="amb-stat"><span>${label}</span><strong>${value}</strong></article>`;
const programmes=`
<h1><span>LAE-MUSIC</span> Founding Ambassador Programme</h1>

<section>
  <h2><span>1</span> Who is a Founding Ambassador?</h2>
  <p>A Founding Ambassador is a special partner who helps LAE-MUSIC grow by building and leading a team of affiliate marketers.</p>
  <p>Only <strong>100 Founding Ambassador positions</strong> are available.</p>
  <p>Joining is free. You need a special invitation code from LAE-MUSIC management. If you already have a LAE-MUSIC account, you can use it to join.</p>
</section>

<section>
  <h2><span>2</span> What is your responsibility?</h2>
  <ul>
    <li>Introduce people to LAE-MUSIC.</li>
    <li>Build a team of affiliate marketers.</li>
    <li>Teach your team how to promote LAE-MUSIC.</li>
    <li>Help your team attract paying customers.</li>
    <li>Help your team grow.</li>
  </ul>
</section>

<section>
  <h2><span>3</span> How do you earn money?</h2>
  <p>You have two ways to earn as a Founding Ambassador.</p>
  <h3>A. 20% Lifetime Direct Commission</h3>
  <p>When a customer you introduce directly to LAE-MUSIC buys music credits, you earn <strong>20%</strong>. You keep earning 20% every time they buy credits again.</p>
  <p>Each customer stays linked to the first person who successfully referred them.</p>
  <div class="amb-example">
    <h4>Direct commission examples</h4>
    <ul>
      <li>Your customer spends $10. You earn <strong>$2</strong>.</li>
      <li>Your customer spends $50. You earn <strong>$10</strong>.</li>
      <li>Your customer spends $100. You earn <strong>$20</strong>.</li>
    </ul>
  </div>
  <h3>B. 10% Team Sales Reward</h3>
  <p>When an affiliate you recruit directly introduces a customer who buys music credits, you earn a <strong>10% team sales reward</strong>.</p>
  <div class="amb-example">
    <h4>How you and John earn</h4>
    <p>You recruit John as an affiliate marketer. John introduces Mary to LAE-MUSIC.</p>
    <p><strong>Mary buys $100 worth of music credits for the first time.</strong></p>
    <ul>
      <li>John earns $20.</li>
      <li>You earn $10 as John’s Founding Ambassador.</li>
    </ul>
    <p><strong>Mary buys another $100 worth of credits.</strong></p>
    <ul>
      <li>John earns $15.</li>
      <li>You earn $10.</li>
    </ul>
  </div>
  <p>Your 10% team sales reward is temporary and follows the milestone rules below.</p>
  <p>You cannot earn both rewards on the same purchase. Team rewards apply only to customers referred by affiliates you recruited directly.</p>
</section>

<section>
  <h2><span>4</span> How do regular affiliates earn?</h2>
  <p>Regular affiliates earn <strong>20%</strong> on a customer’s first successful credit purchase and <strong>15%</strong> on every eligible repeat purchase for life.</p>
  <h3>How to become an active regular affiliate</h3>
  <ol>
    <li>Buy at least 50 music credits.</li>
    <li>Create a song using LAE-MUSIC.</li>
    <li>Publish that song on LAE-MUSIC.</li>
    <li>Accept the affiliate programme terms.</li>
  </ol>
  <p>These steps help affiliates understand the product they promote. Previously guaranteed commission rates and earnings remain protected.</p>
</section>

<section>
  <h2><span>5</span> Understanding your milestone rewards</h2>
  <p>Your 10% team sales reward grows as customers referred by your affiliates buy music credits. These are your team’s indirect purchases.</p>
  <p>There are three milestones based on qualifying indirect purchases.</p>
  <ol class="amb-targets">
    <li>First milestone<strong>1,000</strong> purchases</li>
    <li>Second milestone<strong>10,000</strong> purchases</li>
    <li>Final milestone<strong>100,000</strong> purchases</li>
  </ol>
  <p>The targets are cumulative. Your first 1,000 purchases count towards 10,000, and all 10,000 count towards 100,000. You never start again from zero.</p>
  <div class="amb-teamwork">
    <h3>Building a Team That Makes Your Milestones Easier</h3>
    <p>You don’t have to make 100,000 sales yourself. As a Founding Ambassador, your main role is to build, train and motivate a strong team of affiliate marketers.</p>
    <p>Aim to build a team of <strong>1,000 active affiliates during 2027</strong>. Grow at your own pace.</p>
    <figure>
      <figcaption>Imagine 1,000 affiliates working together</figcaption>
      <ul>
        <li><span>1 purchase each</span><span aria-hidden="true">→</span><strong>1,000 <span>team purchases</span></strong></li>
        <li><span>10 purchases each</span><span aria-hidden="true">→</span><strong>10,000 <span>team purchases</span></strong></li>
        <li><span>100 purchases each</span><span aria-hidden="true">→</span><strong>100,000 <span>team purchases</span></strong></li>
      </ul>
    </figure>
    <p>Customers can buy music credits repeatedly. Under the standard counting rule, an affiliate can generate 100 purchases without finding 100 different customers.</p>
    <p>For example, if each of your 1,000 affiliates generates 100 qualifying purchases in two or three months, your team can reach the final milestone in that time.</p>
    <p>That’s the power of teamwork, effective leadership and mentorship.</p>
    <p>While building your team, you can also introduce your own customers to LAE-MUSIC and keep earning your <strong>20% lifetime direct commission</strong>.</p>
    <p>The special milestone programme runs until <strong><time datetime="2027-12-31">December 31, 2027</time></strong>. Start early, build gradually and help your team succeed.</p>
  </div>
  <div class="amb-gift">
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <rect x="9" y="24" width="46" height="10" rx="2"/>
      <path d="M13 34v19a2 2 0 0 0 2 2h34a2 2 0 0 0 2-2V34M28 24v31m8 0V24M32 24C29 5 15 6 17 16c1 5 7 8 15 8Zm0 0C35 5 49 6 47 16c-1 5-7 8-15 8Z"/>
      <path d="M8 9v6m-3-3h6m44-6v8m-4-4h8"/>
    </svg>
    <h3>Special Graduation Gift</h3>
    <p>Reaching <strong>100,000 qualifying purchases</strong> is a remarkable achievement. It shows your leadership, commitment and contribution to the growth of LAE-MUSIC.</p>
    <p>To celebrate, LAE-MUSIC will present you with a Special Graduation Gift in addition to your earned commissions and milestone rewards.</p>
    <p>Management will decide the value of your gift based on your team’s total sales throughout your milestone journey. Gifts may vary from one Ambassador to another.</p>
    <p>We’ll reveal your gift package when you complete the final milestone.</p>
  </div>
</section>

<section>
  <h2><span>6</span> How much can you earn from milestones?</h2>
  <table>
    <caption>Example with an average of $10 per qualifying purchase</caption>
    <thead><tr><th scope="col">Milestone</th><th scope="col">Total team sales</th><th scope="col">Total 10% reward</th></tr></thead>
    <tbody>
      <tr><th scope="row">1,000 purchases</th><td>$10,000</td><td>$1,000</td></tr>
      <tr><th scope="row">10,000 purchases</th><td>$100,000</td><td>$10,000</td></tr>
      <tr><th scope="row">100,000 purchases</th><td>$1,000,000</td><td>$100,000</td></tr>
    </tbody>
  </table>
  <p>These figures are examples. Your actual reward depends on the total value of your team’s qualifying purchases.</p>
  <p>Each total includes earlier milestones. Rewards already approved will not be paid twice.</p>
</section>

<section>
  <h2><span>7</span> What counts towards your milestone?</h2>
  <p>Only genuine, successful and verified credit purchases count towards earnings and milestones. Signing up or recruiting people alone earns no reward.</p>
  <p>Under the standard rule, repeat purchases count. For example, if one customer makes five separate successful purchases, that counts as five purchases.</p>
  <p>If your programme uses a different counting rule, you’ll see it on your dashboard before you start earning rewards.</p>
  <p>Fake purchases, duplicate transactions, self-referrals and refunded payments do not count. Refunds may reduce your milestone progress.</p>
</section>

<section>
  <h2><span>8</span> When does the 10% reward end?</h2>
  <p>Your team sales reward ends when you complete the final milestone or when the approved programme period ends, whichever comes first.</p>
  <p>After you complete the final milestone, a refund may lower your purchase count, but it cannot restart the 10% reward.</p>
  <p><strong>Your 20% lifetime direct commission continues.</strong> Your account keeps a record of all rewards you legitimately earned.</p>
</section>

<section>
  <h2><span>9</span> How do you withdraw your money?</h2>
  <p>Your dashboard shows your direct commissions, team rewards and available balance.</p>
  <p>When you reach a milestone, your reward becomes eligible for review under the programme’s withdrawal rules. We check and confirm payments before you can withdraw rewards.</p>
  <p>We record earnings in the original payment currency. Dollar sales figures on your dashboard do not mean your earnings have been converted into dollars.</p>
  <p>You’ll see any withdrawal charge before you confirm your withdrawal.</p>
  <p>Refunds or reversed payments may change your earnings. We review any rewards already paid or set aside before making adjustments.</p>
</section>

<section>
  <h2><span>10</span> Promote LAE-MUSIC honestly</h2>
  <p>Explain LAE-MUSIC’s services, prices and earning opportunities truthfully. Tell people you earn commissions through your referral link.</p>
  <p>Respect other people’s privacy and intellectual property. Avoid misleading income promises, unwanted messages and pretending to represent management.</p>
</section>`;
function style(){if(!document.querySelector('link[href="/web/ambassadors.css"]')){const l=document.createElement('link');l.rel='stylesheet';l.href='/web/ambassadors.css';document.head.append(l);}}
async function copy(text,toast){try{await navigator.clipboard.writeText(text);toast('Copied.');}catch{toast('Select the referral text to copy it.');}}
function rows(list,render,empty){return list?.length?list.map(render).join(''):`<p class="amb-empty">${empty}</p>`;}
function nativeSum(list,currency){return (list||[]).filter(r=>r.currency===currency&&r.status!=='reversed').reduce((n,r)=>n+Number(r.amount_minor||0),0);}
function milestoneCards(x){return `<div class="amb-milestones">${x.stages.map(s=>{const achieved=x.milestones.some(m=>Number(m.stage)===s.stage);return `<article><div><span>Milestone ${s.stage}${achieved?' · Achieved':''}</span><strong>${count(s.target)} ${x.settings.counting_mode==='unique_customers'?'indirect customers':'indirect purchases'}</strong></div><progress aria-label="Milestone ${s.stage} progress" max="${s.target}" value="${Math.min(s.target,x.counts.qualifying_indirect)}"></progress><small>${count(Math.min(s.target,x.counts.qualifying_indirect))} / ${count(s.target)}</small></article>`;}).join('')}</div>`;}
export async function ambassadorPage(view,url,ctx){
 style();const {api,e,session,toast,keyFor,clearKey,route}=ctx;
 if(url.pathname==='/ambassador/terms'){view.set(`<section class="amb-page amb-terms"><a data-nav href="/ambassador">← Ambassador Dashboard</a>${programmes}</section>`);return;}
 if(!session.artist&&!session.listener){
  const status=await api('/api/platform/ambassador/enrolment').catch(()=>null);
  if(!view.active())return;
  view.set(`<section class="amb-page amb-enrol"><h1>Founding Ambassadors</h1>
   <p>Sign in to track referrals, commissions and milestones.</p>
   <p>${status?.open===false?'New invitation activations are currently closed. Existing members can still sign in.':'To activate an invitation, sign in with the email that received it. Enter your code on the next screen.'}</p>
   <div class="row-actions"><a class="button" data-nav href="/join?role=creator&amp;mode=signin&amp;return=ambassador">Sign in</a>
   <a class="button secondary" data-nav href="/join?role=creator&amp;mode=register&amp;return=ambassador">Create a free account</a></div>
   <p><a data-nav href="/ambassador/terms">Read the programme terms</a></p></section>`);return;
 }
 const x=await api('/api/platform/ambassador');if(!view.active())return;
 if(!x.member){if(!view.set(`<section class="amb-page amb-enrol"><h1>Founding Ambassadors</h1><p>Invitation-only membership.</p><form id="amb-activate"><label>Invitation code<input name="code" autocomplete="off" maxlength="100" required></label><label class="check"><input name="accepted" type="checkbox" required><span>I accept the <a data-nav href="/ambassador/terms">programme terms</a>.</span></label><button class="button" ${x.settings.enabled?'':'disabled'}>Activate free membership</button><p class="form-status" role="status">${x.settings.enabled?'':'Enrolment is not open.'}</p></form></section>`))return;const f=document.getElementById('amb-activate');f.onsubmit=async ev=>{ev.preventDefault();if(!f.reportValidity())return;const b={code:f.elements.code.value.trim(),accepted:true,terms_version:x.terms_version};await submit(f,'/api/platform/ambassador/activate',b,'amb-activate',ctx);};return;}
 const section=sections.some(([id])=>id===url.searchParams.get('section'))?url.searchParams.get('section'):'overview';let currency=url.searchParams.get('currency')==='NGN'?'NGN':'USD';const available=x.cash_balances?.[currency]?.available_minor||0;
 const link=(id,label,extra='')=>`<a data-nav href="/ambassador?section=${id}&currency=${currency}${extra}" ${id===section?'aria-current="page"':''}>${label}</a>`;
 const header=`<header class="amb-header"><div><span class="amb-kicker">LAE-MUSIC</span><h1>Founding Ambassador</h1></div><span class="amb-number" aria-label="Membership number ${x.member.number}">#${String(x.member.number).padStart(3,'0')}</span></header><nav class="amb-nav" aria-label="Ambassador sections">${sections.map(([id,label])=>link(id,label)).join('')}</nav>`;
 const currencyControl=`<label class="amb-currency-label">Currency<select id="amb-currency" aria-label="Commission balance currency"><option ${currency==='USD'?'selected':''}>USD</option><option ${currency==='NGN'?'selected':''}>NGN</option></select></label>`;
 let body='';
 if(section==='overview'){
  const status=x.status==='graduate'?'<div class="amb-recognition"><strong>Founding Ambassador Graduate</strong><span>Lifetime direct commissions continue.</span></div>':'';
  body=`${status}<section class="amb-hero"><div><span>Available commission balance</span>${currencyControl}</div><strong>${e(money(available,currency))}</strong><a class="button" data-nav href="/ambassador?section=withdrawals&currency=${currency}">Withdraw earnings <span aria-hidden="true">›</span></a></section><div class="amb-stats">${card('Direct commission earned',e(money(nativeSum(x.direct_earnings,currency),currency)))}${card('Milestone rewards so far',e(money(nativeSum(x.reward_balances,currency),currency)))}${card('Affiliates you recruited',count(x.counts.recruited_affiliates))}${card('Active affiliates',count(x.counts.active_affiliates))}${card('Direct customers',count(x.counts.direct))}${card('Indirect customers',count(x.counts.indirect))}${card('Qualifying indirect purchases',count(x.counts.qualifying_indirect))}${card('Network sales in USD for reference',e(money(x.network_sales_usd_minor)))}</div><section class="amb-progress"><h2>Milestone progress</h2><span>${x.progress.complete?'Programme complete':count(x.progress.remaining)+' to Milestone '+x.progress.stage}</span></section>${milestoneCards(x)}<section class="amb-link"><h2>Your referral link</h2><input id="amb-link" aria-label="Your Ambassador referral link" readonly value="${e(x.referral_link)}"><div><button class="button secondary" id="amb-copy">Copy Link</button><button class="button secondary" id="amb-share">Share Link</button></div><p class="amb-code">Referral code <strong>${e(x.referral_code)}</strong><button type="button" id="amb-copy-code" aria-label="Copy referral code">⧉</button></p></section>`;
 }
 if(section==='network'){
  const level=url.searchParams.get('level')==='2'?2:1,kind=url.searchParams.get('kind')==='affiliates'?'affiliates':'customers',offset=Math.max(0,Number(url.searchParams.get('offset'))||0);
  const n=await api('/api/platform/ambassador/network?level='+level+'&offset='+offset+'&kind='+kind);if(!view.active())return;
  body=`<h2>My Affiliate Network</h2><nav class="amb-filters" aria-label="Network filter">${[['affiliates',1,'Direct affiliates'],['customers',1,'Direct customers'],['customers',2,'Indirect customers']].map(([k,l,label])=>`<a data-nav href="/ambassador?section=network&currency=${currency}&kind=${k}&level=${l}" ${k===kind&&l===level?'aria-current="page"':''}>${label}</a>`).join('')}</nav><section class="amb-records">${rows(n.creators,c=>`<article><div><strong>${e(c.display_name)}</strong><small>${c.affiliate_active?'Active affiliate':c.qualifying?'Paying customer':'No qualifying purchase'}</small></div><span>${date(c.created_at)}</span></article>`,'No referrals in this section yet.')}<div class="amb-pages">${offset?link('network','Previous',`&kind=${kind}&level=${level}&offset=${Math.max(0,offset-50)}`):''}${n.next_offset!==null?link('network','Next',`&kind=${kind}&level=${level}&offset=${n.next_offset}`):''}</div></section>`;
 }
 if(section==='commissions')body=`<h2>Commissions and Rewards</h2><div class="amb-stats">${card('Direct commissions',e(money(nativeSum(x.direct_earnings,currency),currency)))}${card('Milestone rewards',e(money(nativeSum(x.reward_balances,currency),currency)))}</div>${currencyControl}${milestoneCards(x)}<section class="amb-records"><h2>Transaction history</h2>${rows(x.transactions,n=>`<article><div><strong>${n.source_kind==='ambassador_indirect'?'Milestone reward':'Direct commission'}</strong><small>${date(n.created_at)} · ${e(n.status)}</small></div><b>${e(money(n.amount_minor,n.currency))}</b></article>`,'No transactions yet.')}</section>`;
 if(section==='marketing')body=`<section class="amb-records"><h2>Marketing Materials</h2><label>Your referral message<textarea id="amb-message" rows="5">${e('I’m a LAE-MUSIC Founding Ambassador. Create original Gospel music with credits from $1.50 for 50 credits. Credits are valid for 30 days; payment charges are shown before confirmation. I earn a commission when you buy credits through my referral link. '+x.referral_link)}</textarea></label><button id="amb-copy-material" class="button">Copy message</button><details class="amb-help"><summary>Promotion guidelines</summary><p>Tell people you earn a commission. Show them the Studio and current prices, then let them decide. Never promise income or ask for passwords.</p></details></section>`;
 let wallet=null,banks=[];
 if(section==='withdrawals'){
  wallet=await api('/api/platform/affiliate-payouts');if(wallet.bank_verification_available)try{banks=(await api('/api/platform/affiliate-payouts/banks')).banks;}catch{}
  if(!view.active())return;
  body=`<h2>Withdrawals</h2><div class="amb-withdraw-balance"><span>Available</span><strong>${e(money(wallet.balances[currency].withdrawable_minor,currency))}</strong></div>${banks.length?`<section class="amb-records"><form id="amb-bank"><label>Bank<select name="bank_code" aria-label="Bank" required>${banks.map(b=>`<option value="${e(b.code)}">${e(b.name)}</option>`).join('')}</select></label><label>Account number<input name="account_number" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required autocomplete="off"></label><button class="button secondary">Verify bank account</button><p class="form-status" role="status"></p></form></section>`:''}<section class="amb-records"><form id="amb-withdraw"><label>Currency<select name="currency" aria-label="Withdrawal currency"><option ${currency==='NGN'?'selected':''}>NGN</option><option ${currency==='USD'?'selected':''}>USD</option></select></label><label>Withdrawal amount<input name="amount" type="number" min="${wallet.minimums[currency]/100}" step="0.01" required></label><div class="amb-payment-summary" id="amb-withdraw-summary" aria-live="polite">Minimum ${e(money(wallet.minimums[currency],currency))}. Withdrawal fee ${e(wallet.withdrawal_fee_percent)}%.</div><label class="check"><input name="confirmed" type="checkbox" required><span>I confirm the recipient, amount and withdrawal fee.</span></label><button class="button">Request withdrawal</button><p class="form-status" role="status"></p></form></section><section class="amb-records"><h2>Withdrawal history</h2>${rows(wallet.requests,w=>`<article><div><strong>${e(money(w.net_minor,w.currency))}</strong><small>${date(w.created_at)} · ${e(w.state||w.status)}</small></div><span>Fee ${e(money(w.fee_minor,w.currency))}</span></article>`,'No withdrawal requests yet.')}</section>`;
 }
 const now=new Date(x.inspection_now||Date.now()),end=new Date(x.settings.ends_at),start=new Date(x.settings.starts_at),days=Math.max(0,Math.ceil(((now<start?start:end)-now)/86400000));
 if(!view.set(`<section class="amb-page">${x.inspection_simulation?'<p class="amb-demo">Inspection sample · simulated accounts and financial records · no live payments</p>':''}${header}${body}<footer><span>${x.status==='graduate'?'Programme complete':days+' days '+(now<start?'until programme start':'remaining')}</span><a data-nav href="/ambassador/terms">Programme terms</a></footer></section>`))return;
 document.getElementById('amb-currency')?.addEventListener('change',ev=>{const u=new URL(location.href);u.searchParams.set('currency',ev.target.value);ctx.navigate(u.href);});
 document.getElementById('amb-copy')?.addEventListener('click',()=>copy(x.referral_link,toast));document.getElementById('amb-copy-code')?.addEventListener('click',()=>copy(x.referral_code,toast));
 document.getElementById('amb-share')?.addEventListener('click',async()=>{try{if(navigator.share)await navigator.share({title:'LAE-MUSIC',url:x.referral_link});else await copy(x.referral_link,toast);}catch(err){if(err.name!=='AbortError')toast('Use Copy Link to share.');}});
 document.getElementById('amb-copy-material')?.addEventListener('click',()=>copy(document.getElementById('amb-message').value,toast));
 if(section==='withdrawals')bindWithdrawal(wallet,ctx);
}
async function submit(form,path,input,scope,ctx,{refresh=true}={}){const button=form.querySelector('[type=submit],button');button.disabled=true;try{const r=await ctx.api(path,'POST',input,{headers:{'Idempotency-Key':ctx.keyFor(scope,input)}});ctx.clearKey(scope);if(refresh)ctx.route();return r;}catch(error){form.querySelector('.form-status').textContent=error.message;return null;}finally{button.disabled=false;}}
function bindWithdrawal(wallet,ctx){let bank=null;const f=document.getElementById('amb-withdraw'),bankForm=document.getElementById('amb-bank');
 const update=()=>{const c=f.elements.currency.value,gross=Math.round(Number(f.elements.amount.value)*100),fee=Math.round(gross*wallet.withdrawal_fee_percent/100);f.elements.amount.min=wallet.minimums[c]/100;document.getElementById('amb-withdraw-summary').textContent=gross>0?`Amount ${money(gross,c)} · Fee ${money(fee,c)} · You receive ${money(gross-fee,c)}`:`Minimum ${money(wallet.minimums[c],c)}. Withdrawal fee ${wallet.withdrawal_fee_percent}%.`;};f.oninput=update;
 if(bankForm)bankForm.onsubmit=async ev=>{ev.preventDefault();if(!bankForm.reportValidity())return;const b=Object.fromEntries(new FormData(bankForm));bank=await submit(bankForm,'/api/platform/affiliate-payouts/bank',b,'amb-bank',ctx,{refresh:false});if(bank)bankForm.querySelector('.form-status').textContent=bank.account_name+' · account ending '+bank.last_four;f.elements.confirmed.checked=false;};
 f.onsubmit=async ev=>{ev.preventDefault();if(!f.reportValidity())return;const status=f.querySelector('.form-status');if(wallet.withdrawal_available===false){status.textContent='Your withdrawal cannot be processed right now. Please try again later.';return;}const c=f.elements.currency.value;if(c==='NGN'&&!bank){status.textContent='Verify your bank account name before confirming the withdrawal.';return;}const b={currency:c,amount_minor:Math.round(Number(f.elements.amount.value)*100),bank_id:bank?.id||null,account_confirmed:f.elements.confirmed.checked};const r=await submit(f,'/api/platform/affiliate-payouts/request',b,'amb-withdraw',ctx);if(r)ctx.toast('Withdrawal request recorded for review.');};
}
export async function ambassadorAdminPage(view,ctx){
 style();const {api,e,keyFor,clearKey,route}=ctx,x=await api('/api/platform/admin/ambassadors?records='+(new URL(location.href).searchParams.get('records')||'live')),s=x.settings,p=x.regular_policy||{},sum=k=>x.members.reduce((n,m)=>n+Number(m[k]||0),0);
 if(!view.set(`<section class="amb-page"><h1>Founding Ambassador Management</h1><label class="amb-currency-label">Accounting book<select id="amb-records" aria-label="Accounting book"><option value="live" ${x.mode==='live'?'selected':''}>Live</option><option value="test" ${x.mode==='test'?'selected':''}>Test</option></select></label>${x.inspection_simulation?'<p class="amb-demo">Inspection simulation · no production data or payments</p>':''}<div class="amb-stats">${card('Founding positions',count(x.positions))}${card('Occupied / available',count(x.occupied)+' / '+count(x.available))}${card('Accrued rewards · USD base',e(money(sum('accumulated_usd_minor'))))}${card('Approved rewards · USD base',e(money(sum('released_usd_minor'))))}</div><details class="amb-admin-box"><summary>Regular affiliate commission policy</summary><form data-amb-admin="regular-policy"><p>New relationships: 20% first purchase, 15% repeats. Existing guaranteed lifetime rates are protected.</p><label class="check"><input name="terms_reviewed" type="checkbox" ${p.terms_reviewed?'checked':''}>Prospective terms approved</label><label class="check"><input name="enabled" type="checkbox" ${p.enabled?'checked':''}>Enable new commission policy</label><label>Audit reason<input name="reason" minlength="10" required></label><button class="button">Save commission policy</button><p class="form-status" role="status"></p></form></details><details class="amb-admin-box"><summary>Programme rules and dates</summary><form data-amb-admin="settings"><label>Starts (UTC)<input type="datetime-local" name="starts_at" value="${new Date(s.starts_at).toISOString().slice(0,16)}" required></label><label>Ends, exclusive (UTC)<input type="datetime-local" name="ends_at" value="${new Date(s.ends_at).toISOString().slice(0,16)}" required></label><label>Milestone counting rule<select name="counting_mode" aria-label="Milestone counting rule"><option value="purchases" ${s.counting_mode==='purchases'?'selected':''}>Distinct verified purchases</option><option value="unique_customers" ${s.counting_mode==='unique_customers'?'selected':''}>Unique paying customers</option></select></label><div class="amb-target-inputs">${s.milestone_targets.map((n,i)=>`<label>Milestone ${i+1}<input type="number" name="target${i+1}" min="1" step="1" value="${n}" required></label>`).join('')}</div><label class="check"><input name="terms_reviewed" type="checkbox" ${s.terms_reviewed?'checked':''}>Programme terms reviewed</label><label class="check"><input name="counting_rules_reviewed" type="checkbox" ${s.counting_rules_reviewed?'checked':''}>Counting rules approved</label><label class="check"><input name="payout_rules_reviewed" type="checkbox" ${s.payout_rules_reviewed?'checked':''}>Milestone withdrawal conditions approved</label><label class="check"><input name="enabled" type="checkbox" ${s.enabled?'checked':''}>Enable temporary programme</label><label>Audit reason<input name="reason" minlength="10" required></label><button class="button">Save prospective settings</button><p class="form-status" role="status"></p></form></details><details class="amb-admin-box" id="amb-invitations"><summary>Generate invitation</summary><form data-amb-admin="invitations" autocomplete="off">
 <p>Use the email the person will sign in with. Choose a future expiry in UTC. Send the code privately to that person with the <a href="/ambassador" target="_blank" rel="noopener">Ambassador Dashboard link</a>.</p>
 ${!s.enabled||!s.terms_reviewed||new Date(s.ends_at)<=new Date()?'<p role="status">Activation is closed. Check Programme rules and dates before distributing codes.</p>':''}<label>Invited account email<input name="email" type="email" required></label><label>Expires (UTC)<input name="expires_at" type="datetime-local" required></label><button class="button">Generate single-use invitation</button><p class="form-status" role="status"></p><label>Invitation code (shown once)<input class="amb-invite-code" readonly></label><button type="button" class="button secondary" id="amb-copy-invite" disabled>Copy invitation code</button><small id="amb-issued"></small></form></details><section class="amb-records"><h2>Ambassadors and performance</h2>${rows(x.members,m=>`<details class="amb-member"><summary>#${String(m.number).padStart(3,'0')} ${e(m.display_name)}</summary><div class="amb-stats">${card('Direct / indirect customers',count(m.counts.direct)+' / '+count(m.counts.indirect))}${card('Network sales in USD for reference',e(money(m.sales_usd_minor)))}${card('Milestone progress',count(m.counts.qualifying_indirect))}${card('Outstanding · USD base',e(money(m.outstanding_usd_minor)))}</div><p>${e(m.status)}${m.overreleased_usd_minor?' · Recovery review required':''}</p><h3>Commission audit</h3>${rows(m.commissions,n=>`<article><div><strong>${n.source_kind==='ambassador_indirect'?'Milestone reward':'Direct commission'}</strong><small>${e(n.id)} · ${e(n.status)}</small>${n.rate!==undefined?`<small>${e(n.rate)}% of ${e(money(n.credit_value_minor,n.currency))}${n.purchase_number?' · Purchase '+e(n.purchase_number):''}</small><small>Payment ${e(n.payment_id||'')} · ${e(n.provider||'')}</small>`:''}</div><b>${e(money(n.amount_minor,n.currency))}</b></article>`,'No commission records yet.')}</details>`,'No members yet.')}</section><section class="amb-records"><h2>Invitation codes</h2>${rows(x.invitations,i=>`<article><div><strong>${e(i.id.slice(0,8))}</strong><small>${i.used?'Used':i.revoked?'Revoked':new Date(i.expires_at)<new Date()?'Expired':'Available'} · ${date(i.expires_at)}</small></div>${!i.used&&!i.revoked?`<button class="button secondary small" data-revoke="${e(i.id)}">Revoke</button>`:''}</article>`,'No invitations yet.')}</section><details class="amb-admin-box"><summary>Fraud and suspicious transactions</summary><form data-amb-admin="risk"><label>Account ID<input name="artist_id" inputmode="numeric" pattern="[0-9]+" required></label><label>Decision<select name="decision" aria-label="Risk decision"><option value="hold">Hold for investigation</option><option value="exclude">Exclude confirmed abuse</option><option value="clear">Clear reviewed account</option></select></label><label>Review evidence<textarea name="evidence" minlength="10" required></textarea></label><button class="button">Record risk review</button><p class="form-status" role="status"></p></form>${rows(x.risk_reviews,r=>`<p>Account ${e(r.artist_id)} · ${e(r.decision)}</p>`,'No programme risk reviews yet.')}</details><details class="amb-admin-box"><summary>Approve milestone rewards</summary><form data-amb-admin="release"><label>Ambassador account ID<input name="artist_id" inputmode="numeric" pattern="[0-9]+" required></label><label>Achieved milestone<select name="stage" aria-label="Achieved milestone"><option value="1">Milestone 1</option><option value="2">Milestone 2</option><option value="3">Milestone 3</option></select></label><label class="check"><input name="settlement_verified" type="checkbox" required>Settlement evidence reviewed</label><label class="check"><input name="fraud_verified" type="checkbox" required>Fraud checks completed</label><label>Evidence<textarea name="evidence" minlength="20" required></textarea></label><p>Approves unique earned lots for the existing settlement and withdrawal process. Does not send money.</p><button class="button">Approve eligible rewards</button><p class="form-status" role="status"></p></form></details><a data-nav href="/ambassador/terms">Review programme terms</a></section>`))return;
 const box=document.getElementById('amb-invitations'),form=box.querySelector('form'),code=form.querySelector('.amb-invite-code'),copy=document.getElementById('amb-copy-invite'),issued=document.getElementById('amb-issued');
 if(new URL(location.href).searchParams.get('invite')==='1'){
  box.open=true;
  requestAnimationFrame(()=>{if(box.isConnected)box.scrollIntoView({block:'start'});});
 }
 const clearInvitation=()=>{code.value='';copy.disabled=true;issued.textContent='';form.querySelector('.form-status').textContent='';};
 form.addEventListener('input',clearInvitation);
 copy.onclick=async()=>{
  if(!code.value)return;
  try{await navigator.clipboard.writeText(code.value);issued.textContent='Code copied. Send it privately to the invited email address.';}
  catch{code.focus();code.select();issued.textContent='Press and hold the selected code, then choose Copy.';}
 };
 document.getElementById('amb-records').onchange=ev=>{const u=new URL(location.href);u.searchParams.set('records',ev.target.value);ctx.navigate(u.href);};
 document.querySelectorAll('[data-amb-admin]').forEach(f=>f.onsubmit=async ev=>{ev.preventDefault();if(!f.reportValidity())return;const action=f.dataset.ambAdmin,b=Object.fromEntries(new FormData(f));for(const n of ['enabled','terms_reviewed','counting_rules_reviewed','payout_rules_reviewed','settlement_verified','fraud_verified'])if(f.elements[n])b[n]=f.elements[n].checked;for(const n of ['starts_at','ends_at','expires_at'])if(b[n])b[n]=new Date(b[n]+'Z').toISOString();if(action==='settings'){b.milestone_targets=[1,2,3].map(i=>Number(b['target'+i]));for(const i of [1,2,3])delete b['target'+i];}if(action==='release')b.mode=x.mode;if(action==='invitations')clearInvitation();
 const r=await submit(f,'/api/platform/admin/ambassadors/'+action,b,'amb-admin-'+action,ctx,{refresh:action!=='invitations'});
 if(r&&action==='invitations'){
  code.value=r.code||'';copy.disabled=!r.code;
  f.querySelector('.form-status').textContent=r.code?'Invitation created. Copy the code now.':'Already issued. The code was shown only once.';
  issued.textContent='Invited email '+b.email+(r.id?' · Reference '+r.id.slice(0,8):'');
 }});
 document.querySelectorAll('[data-revoke]').forEach(button=>button.onclick=async()=>{const b={id:button.dataset.revoke,reason:'Management revoked this unused invitation'},k='amb-revoke-'+b.id;button.disabled=true;try{await api('/api/platform/admin/ambassadors/revoke','POST',b,{headers:{'Idempotency-Key':keyFor(k,b)}});clearKey(k);route();}catch(error){button.textContent=error.message;button.disabled=false;}});
}
