import {creatorMilestonePanel,partnerAccountingPanel,bindPartnerAccounting} from './partner-accounting.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const creatorSections = [
  ['overview','Overview'],['music','My Music'],['analytics','Analytics'],['earnings','Earnings & Withdrawals'],
  ['affiliate','Affiliate Dashboard'],['growth','Creator Growth'],['subscription','Subscription & Purchases'],['settings','Account Settings']
];
const legacy = {catalog:['music','published'],releases:['music','drafts'],external:['music','external'],moderation:['music','comments'],upload:['music','upload'],royalties:['earnings','royalties'],finance:['earnings','withdrawals'],launch:['growth','benefits'],announcements:['notifications','all'],plans:['subscription','packages'],membership:['subscription','membership'],purchases:['subscription','purchases'],profile:['settings','profile'],notifications:['notifications','all']};
export function creatorLocation(url) {
  const tab=url.searchParams.get('tab')||'overview',mapped=legacy[tab];
  return {section:mapped?.[0]|| (creatorSections.some(([id])=>id===tab)||tab==='notifications'?tab:'overview'),detail:mapped?.[1]||url.searchParams.get('view')||''};
}
export function canonicalCreatorURL(url) {
  const next=new URL(url),{section,detail}=creatorLocation(next);
  if(section==='overview')next.searchParams.delete('tab');else next.searchParams.set('tab',section);
  if(detail)next.searchParams.set('view',detail);else next.searchParams.delete('view');
  return next;
}
export function sectionLinks(section, items, active) {
  return `<nav class="section-nav" aria-label="${escape(creatorSections.find(x=>x[0]===section)?.[1]||'Account settings')} sections">${items.map(([id,label])=>`<a href="/workspace?tab=${section}&view=${id}" data-nav ${id===active?'aria-current="page"':''}>${escape(label)}</a>`).join('')}</nav>`;
}
const bell='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';
const profile='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/></svg>';
export function creatorShell(section,content,subnav='') {
  const stats=section==='overview'?content.match(/^<div class="dashboard-stats">[\s\S]*?<\/div>/)?.[0]||'':'';if(stats)content=content.slice(stats.length);
  return `<div class="creator-dashboard"><header class="dashboard-heading"><div><a class="dashboard-brand" href="/" data-nav>LAE<span>·</span>MUSIC</a><h1>Creator Dashboard</h1></div><div class="dashboard-actions"><a class="icon-button" href="/workspace?tab=notifications" data-nav aria-label="Notification centre">${bell}</a><a class="icon-button" href="/workspace?tab=settings" data-nav aria-label="Account Settings">${profile}</a></div></header>
    <div class="creator-primary"><a class="button" href="/studio" data-nav>Create Music</a><a class="button secondary" href="/workspace?tab=music&view=upload" data-nav>Upload Music</a></div>
    ${stats}<div class="creator-layout"><nav class="creator-nav" aria-label="Creator Dashboard"><button type="button" class="creator-menu-toggle" data-creator-menu aria-expanded="false">${escape(creatorSections.find(x=>x[0]===section)?.[1]||'Notification centre')}<span aria-hidden="true">⌄</span></button>${creatorSections.map(([id,label])=>`<a href="/workspace${id==='overview'?'':'?tab='+id}" data-nav ${id==='affiliate'?'data-affiliate-records':''} ${id===section?'aria-current="page"':''}>${escape(label)}</a>`).join('')}</nav><section class="creator-content" aria-label="${escape(creatorSections.find(x=>x[0]===section)?.[1]||'Notification centre')}">${subnav}${content}</section></div></div>`;
}
// Common account links use an authenticated role; role linking keeps its explicit target.
export function resolveAccountRole(session,requested,active){
 const valid=role=>['artist','listener'].includes(role);
 if(valid(requested)&&session[requested])return requested;
 if(valid(active)&&session[active])return active;
 if(session.artist)return 'artist';
 if(session.listener)return 'listener';
 return valid(requested)?requested:'listener';
}
export function listenerNavigation(active='library',accountRole='listener') {
  return `<nav class="listener-nav section-nav" aria-label="Listener dashboard">${[['library','/library','My Music'],['offline','/offline','Downloads'],['affiliate','/partners?role='+accountRole,'Affiliate Dashboard'],['subscription','/premium','Premium'],['notifications',accountRole==='artist'?'/workspace?tab=notifications':'/account?tab=notifications&role=listener','Notifications'],['settings',accountRole==='artist'?'/workspace?tab=settings':'/account?tab=profile&role=listener','Account Settings']].map(([id,url,label])=>`<a href="${url}" data-nav ${id==='affiliate'?'data-affiliate-records':''} ${active===id?'aria-current="page"':''}>${label}</a>`).join('')}</nav>`;
}
export async function overview(view,{api,e,number,money,date,bindSongs,shareSong}) {
  const [catalog,financial] = await Promise.all([api('/api/platform/artist-overview'),api('/api/platform/creator-summary')]);
  const amount = key => financial.currencies.map(c=>`<span>${e(money(c[key],c.currency))}</span>`).join('');
  const card=(label,value,note='')=>`<article class="dashboard-stat"><span>${label}</span><strong>${value}</strong>${note?`<small>${note}</small>`:''}</article>`;
  view.set(`<div class="dashboard-stats">${card('Published songs',e(number(catalog.stats.published)))}${card('Total streams',e(number(catalog.stats.plays)))}${card('Total earnings',amount('earned_minor'),'Finalized streaming royalties')}${card('Available balance',amount('available_minor'),'Creator wallet · currencies kept separate')}</div><div class="section-heading"><h2>Recent music</h2><a href="/workspace?tab=music" data-nav>View all</a></div><section class="panel compact-catalog">${catalog.tracks.slice(0,5).map(t=>`<article class="song-row"><img src="${t.status==='published'?'/api/music/tracks/'+encodeURIComponent(t.id)+'/cover-image':'/web/artwork.svg'}" width="44" height="44" alt="" data-fallback><div><strong>${e(t.title)}</strong><small>${e(t.status.replaceAll('_',' '))} · ${e(number(t.plays))} streams</small></div>${t.status==='published'?`<button class="icon-button" data-dashboard-play="${e(t.id)}" aria-label="Play ${e(t.title)}"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m8 5 12 7-12 7z"/></svg></button>`:''}</article>`).join('')||'<p>No releases yet. Create or upload your first song.</p>'}</section>`);
  bindSongs(catalog.tracks);
}
export async function affiliateDashboard(view,url,ctx) {
  const {api,e,money,table,date,toast,bindForm,keyFor,clearKey,refreshSession,route,navigate}=ctx;
  if(ctx.prepaid_enabled){const {directAffiliatePage}=await import('./prepaid.js');return directAffiliatePage(view,url,{...ctx,embedded:true});}
  const role=url.searchParams.get('role')||ctx.role||'artist';
  const x=await api('/api/platform/dashboard/affiliate?'+new URLSearchParams({role,...Object.fromEntries(['quarter','records'].filter(k=>url.searchParams.has(k)).map(k=>[k,url.searchParams.get(k)]))}));
  const status=x.eligibility.eligible?'Active':x.eligibility.registered?'Awaiting qualifying purchase':'Not activated';
  const totals=key=>x.wallet?Object.entries(x.wallet.balances).map(([currency,b])=>`<span>${e(money(key==='earned_minor'?x.totals.find(t=>t.currency===currency)?.earned_minor||0:b[key],currency))}</span>`).join(''):'—';
  const stat=(label,value)=>`<article class="dashboard-stat"><span>${label}</span><strong>${value}</strong></article>`;
  const links=x.links?[['Your referral link',x.links.referral_url],...x.links.premium_packages.map(p=>[p.name,p.url]),...Object.entries(x.links.links).filter(([key])=>key!=='premium').map(([key,value])=>[key+' package',value]),...x.links.external_packages.map(p=>['External '+p.name,p.url])]:[];
  if(!view.set(`<div class="section-heading"><h2>Affiliate Dashboard</h2>${!x.enabled?'<span class="badge">Programme paused</span>':''}<span class="badge">${e(status)}</span></div><section class="panel affiliate-link-panel">${links.length?`<label for="affiliate-link-kind">Referral destination<select id="affiliate-link-kind">${links.map(([name],i)=>`<option value="${i}">${e(name)}</option>`).join('')}</select></label><label for="affiliate-share-link">Your unique referral link<input id="affiliate-share-link" readonly value="${e(links[0][1])}"></label><div class="row-actions"><button class="button" id="affiliate-copy">Copy Referral Link</button><button class="button secondary" id="affiliate-share">Share Referral Link</button></div><p id="affiliate-share-status" role="status"></p>`:'<p>A referral link is available after free affiliate registration.</p>'}
    ${!x.enabled?'<p class="muted">Existing records remain available. New affiliate activity is paused.</p>':!x.eligibility.registered?'<form id="affiliate-opt-in"><label class="check"><input type="checkbox" name="participating" required><span>Join the free affiliate programme</span></label><button class="button secondary" type="submit">Activate registration</button><p class="form-status" role="status"></p></form>':!x.eligibility.qualified?'<p>A genuine qualifying purchase is required to earn commissions.</p><a href="/premium?plan=quarterly" class="button secondary" data-nav>View qualifying Premium</a>':''}</section>
    <div class="dashboard-stats affiliate-stats">${stat('Direct referrals',e(x.counts.direct))}${stat('Indirect referrals',e(x.counts.indirect))}${stat('Qualified referrals',e(x.counts.qualified))}${stat('Total commissions earned',totals('earned_minor'))}${stat('Available withdrawal balance',totals('withdrawable_minor'))}${stat('Pending commissions',totals('pending_minor'))}</div>
    <p class="muted">Currency wallets reflect recorded commissions. Earlier USD reference statements are separate.</p>
    ${x.enabled&&x.identity&&x.eligibility.eligible?'<a class="button secondary" data-nav data-affiliate-records href="/partners?tab=finance&role='+role+'">Withdrawals & statements</a>':''}
    <section class="panel"><h2>Referral history</h2>${table(x.referrals,[['display_name','Name'],['level','Referral',(v)=>v===1?'Direct':'Indirect'],['qualified','Qualifying purchase',v=>v?'Verified':'Not yet'],['created_at','Joined',date]])}${x.counts.direct+x.counts.indirect>100?'<p>Latest 100 registrations. Totals include all registrations.</p>':''}</section>
    <section class="panel"><h2>Commission history</h2>${table(x.commissions,[['source_kind','Source'],['amount_minor','Amount',(v,r)=>money(v,r.currency)],['status','Status'],['created_at','Date',date]])}</section>
    ${x.wallet?'<section class="panel"><h2>Withdrawal history</h2>'+table(x.wallet.requests,[['currency','Currency'],['gross_minor','Amount',(v,r)=>money(v,r.currency)],['state','Status'],['created_at','Date',date]])+'</section>':''}
    ${x.milestones?'<details class="panel"><summary>Creator reward progress</summary>'+creatorMilestonePanel(x.milestones,{e,money,metric:ctx.metric,notice:ctx.notice})+'</details>':''}${x.accounting?'<details class="panel"><summary>Full statements and earlier records</summary>'+partnerAccountingPanel(x.accounting,{e,money,table,notice:ctx.notice,date})+'</details>':''}<details class="panel"><summary>Earlier commission reference records</summary><p>USD accounting references, not an additional cash balance.</p>${table(x.reference_history||[],[['product','Product'],['amount_minor','USD reference',v=>money(v,'USD')],['status','Status'],['created_at','Date',date]])}</details><details class="panel"><summary>Commission terms</summary><p>Free registration. A verified qualifying purchase activates earning eligibility.</p><p>Current policy: Premium referrals earn ${e(x.policy.individual_premium_rates.direct)}% direct and a ${e(x.policy.individual_premium_rates.quarterly_team)}% quarterly team reward. Creator packages earn ${e(x.policy.individual_artist_package_rates.direct)}% direct with creator milestones for indirect rewards.</p></details>`))return;
  bindPartnerAccounting({navigate});
  const root=document.getElementById('page');
  if(links.length){const input=root.querySelector('#affiliate-share-link');root.querySelector('#affiliate-link-kind').onchange=event=>{input.value=links[Number(event.target.value)][1];};
    const copy=async()=>{try{await navigator.clipboard.writeText(input.value);return true;}catch{input.select();return document.execCommand('copy');}};
    root.querySelector('#affiliate-copy').onclick=async()=>{const ok=await copy();root.querySelector('#affiliate-share-status').textContent=ok?'Referral link copied.':'Select the link and copy it.';};
    root.querySelector('#affiliate-share').onclick=async()=>{try{if(navigator.share)await navigator.share({title:'LAE-MUSIC',url:input.value});else {const ok=await copy();root.querySelector('#affiliate-share-status').textContent=ok?'Link copied. Paste it into your message.':'Select the link and copy it.';}}catch(error){if(error.name!=='AbortError')toast(error.message,true);}};
  }
  const form=root.querySelector('#affiliate-opt-in');if(form)bindForm(form,async(_,f)=>{const data={participating:f.elements.participating.checked};await api(role==='artist'?'/api/platform/partners/participation':'/api/platform/partners/activate','POST',data,{headers:{'Idempotency-Key':keyFor('affiliate-participation',data)}});clearKey('affiliate-participation');await refreshSession();route();});
}

export async function notificationCentre(view,{api,e,date,toast,route,url}) {
  const [inbox,announcements]=await Promise.all([api('/api/platform/notifications?role=artist'+(url?.searchParams.has('before')?'&before='+encodeURIComponent(url.searchParams.get('before')):'')+(url?.searchParams.get('unread')==='1'?'&unread=1':'')),api('/api/platform/launch/announcements')]);
  const unread=url?.searchParams.get('unread')==='1';
  const messages=[...inbox.notifications.map(n=>({...n,time:n.event_at,type:'account'})),...announcements.announcements.filter(n=>!unread||!n.read_at).map(n=>({...n,time:n.published_at,type:'announcement'}))].sort((a,b)=>new Date(b.time)-new Date(a.time));
  if(!view.set(`<div class="section-heading"><h2>Notification centre</h2>${inbox.notifications.length?'<button class="button secondary small" id="mark-account-notifications">Mark account updates read</button>':''}</div><nav class="section-nav" aria-label="Notification filter"><a href="/workspace?tab=notifications" data-nav ${unread?'':'aria-current="page"'}>All updates</a><a href="/workspace?tab=notifications&unread=1" data-nav ${unread?'aria-current="page"':''}>Unread</a></nav><p class="muted"><span data-account-unread>${e(inbox.unread)} unread account updates</span> · <span data-announcement-unread>${e(announcements.unread)} unread announcements</span></p><section class="panel notification-list">${messages.map(n=>`<article class="notification-card ${n.read_at?'':'unread'}"><div><small>${n.type==='announcement'?'Announcement':'Account update'} · ${e(date(n.time))}${n.read_at?'':' · New'}</small><h3>${e(n.title)}</h3><p>${e(n.message)}</p></div>${n.destination?`<a class="button secondary small" href="${e(n.destination)}" data-nav>View details</a>`:!n.read_at?`<button class="button secondary small" data-announcement-read="${e(n.id)}">Mark as read</button>`:''}</article>`).join('')||'<h3>You’re all caught up.</h3>'}</section>${inbox.next_before?`<a href="/account?tab=notifications&role=artist&before=${encodeURIComponent(inbox.next_before)}" data-nav>Earlier account updates</a>`:''}`))return;
  const mark=document.getElementById('mark-account-notifications');if(mark)mark.onclick=async()=>{mark.disabled=true;try{await api('/api/platform/notifications/read?role=artist','POST',{through_id:String(inbox.notifications[0].id)});toast('Account updates marked as read');route();}catch(error){toast(error.message,true);mark.disabled=false;}};
  document.querySelectorAll('[data-announcement-read]').forEach(b=>b.onclick=async()=>{try{await api('/api/platform/launch/announcements/read','POST',{id:b.dataset.announcementRead});route();}catch(error){toast(error.message,true);}});
}
