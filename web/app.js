import {CREDIT_PURCHASE,rememberCreditCheckout,creditPaymentReturn} from './credit-payment-return.js';
import {ambassadorPage,ambassadorAdminPage} from './ambassadors.js';
import {creditsPage,directAffiliatePage,prepaidAdminPage,rememberDirectReferral,savedDirectReferral} from './prepaid.js';
import {artistProfileMarkup,bindArtistProfile,musicUploadMarkup,captureUploadFiles} from './artist-interface.js';
import {studioMarkup,bindStudioInterface,guestStudio,receiveGuestSong} from './studio-interface.js';
import {creatorLocation,canonicalCreatorURL,creatorShell,sectionLinks,listenerNavigation,resolveAccountRole,overview as creatorOverview,affiliateDashboard,notificationCentre} from './creator-dashboard.js';
import {launchPackages,launchArtist,launchAdmin,launchOverview} from './launch-release.js';
import {externalUploadsPage,externalRightsAdmin} from './external-uploads.js';
import {affiliateFinancePage,affiliateAdminPanel} from './affiliate-payouts.js';
import {rememberReferral,clearReferral,checkoutDestination} from './referral-context.js';
import {guestBankCheckoutPage} from './guest-bank-checkout.js';
import {openBankPayment,bankHistory,adminBankPayments} from './manual-bank-payments.js';
import {membershipPage,agreementMarkup} from './artist-membership.js';
import {affiliateEntry} from './affiliate-access.js';
import {businessPage,publicContentPaths,syncPublicMetadata,hasInitialPublicInformation,clearPublicMetadata,hasInitialPublicCatalog} from './business.js';
import {mountDescriptionStudio,ownerDescriptionStudio} from './description-studio.js';
import {referralDemoPage,referralDemoReport} from './referral-demo.js';
import {artistPackageEntry,artistPackageLink,artistPackagesPage,artistPackageLabel,artistPackageBenefits} from './artist-packages.js';
import {accountRolesPage} from './account-roles.js';
import {socialButtons,bindSocialButtons,completeSocial,socialConnections} from './social-sign-in.js';
import {openSongShare} from './song-sharing.js';
import {listeningPreferences,listeningQuery,listeningLabel,welcomeListening} from './listening-welcome.js';
import {partnerDemoPage} from './partner-demo.js';
import {customerFeatures,hideInactiveFeatures} from './feature-visibility.js';
import { musicDNAControls, bindMusicDNA } from "./music-dna.js";
import {partnerDashboard,bindPartnerCopies,partnerAccountingPanel,bindPartnerAccounting,adminPartnerAccounting} from './partner-accounting.js';
import {bindArtistDownloads} from './artist-downloads.js';
import {bindStudioWorkflow} from './studio-workflow.js';
import {musicRequest,lyricsRequest} from './studio-engine.js';
import {installPasswordControls,bindPasswordConfirmation} from './password-controls.js';
installPasswordControls();
import {requestSecurityPage} from './request-security.js';
import {reconciliationPage} from './reconciliation.js';
import {ListeningAds} from './listening-ads.js';
import {OfflineLibrary,offlinePage} from './offline.js';
import { PremiumListeningTracker, premiumPage, artistRoyaltiesPage, adminRoyaltiesPage } from './premium.js';
import { moderationPage } from './moderation.js';
import { artistNotificationsPage } from './artist-notifications.js';
import { captureOperatorInvite, adminSignIn, operatorsPage, operatorEnrollmentPage, bindAdminToolbar } from './admin-operators.js';
captureOperatorInvite();
import { analyticsPage, editorialPage } from './insights-editorial.js';
import { captureAccountLink, recoveryPage, accountSecurityPage } from './account-security.js';
captureAccountLink();
import { MusicPlayer } from './player.js';
import { CurrencyDisplay } from './currency.js';
const $ = id => document.getElementById(id);
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (minor, currency = 'USD') => new Intl.NumberFormat(undefined, { style: 'currency', currency: typeof currency==='string'?currency:'USD' }).format(Number(minor || 0) / 100);
const number = value => new Intl.NumberFormat().format(Number(value || 0));
const date = value => value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
const paths = { award:'M19 9a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM8 15l-1 7 5-3 5 3-1-7', coins:'M4 6c0-4 16-4 16 0s-16 4-16 0m0 0v5c0 4 16 4 16 0V6M4 11v5c0 4 16 4 16 0v-5M4 16v4c0 4 16 4 16 0v-4', home: 'M3 10l9-7 9 7v10H7V10m3 10v-6h4v6', people: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2m18 0v-2a4 4 0 00-3-3.87M12 7a4 4 0 11-8 0 4 4 0 018 0zm4-3.87a4 4 0 010 7.75', library: 'M4 4v16m5-16v16m5-16v16m4-16l4 16', grid: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z', spark: 'M12 3l3 6 6 3-6 3-3 6-3-6-6-3 6-3zm7-1v4m-2-2h4', link: 'M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-2 2m3 6a5 5 0 00-7 0l-3 3a5 5 0 007 7l2-2', search: 'M21 21l-5-5M18 10a8 8 0 11-16 0 8 8 0 0116 0z', music: 'M9 18V5l12-2v13M9 8l12-2M9 18a3 3 0 11-6 0 3 3 0 016 0zm12-2a3 3 0 11-6 0 3 3 0 016 0z' };
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.music}"/></svg>`;
for (const link of document.querySelectorAll('[data-icon]')) link.insertAdjacentHTML('afterbegin', icon(link.dataset.icon));
$('search-icon').innerHTML = icon('search');
let premiumTracker=null;
let session = { artist: null, listener: null, admin: false }, routeVersion = 0, toastTimer;
const requestKeys = new Map();
let visibleFeatures=customerFeatures();
const currencyDisplay=new CurrencyDisplay($('currency-trigger'));
export async function api(url, method = 'GET', data, options = {}) {
  const response = await fetch(url, { method, credentials: 'same-origin', cache: 'no-store', ...options, headers: { ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}), ...options.headers }, body: data !== undefined ? JSON.stringify(data) : undefined });
  let result; try { result = await response.json(); } catch { throw Error('The service returned an unreadable response. Please try again.'); }
  if (!response.ok) { const error = new Error((result.error || 'Request failed') + (result.reference ? ' Reference: ' + result.reference : '')); error.status = response.status; error.details = result; throw error; }
  return result;
}
function toast(message, error = false) { clearTimeout(toastTimer); $('toast').textContent = message; $('toast').className = 'toast' + (error ? ' error' : ''); $('toast').hidden = false; toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000); }
function keyFor(scope, payload) { const storageKey = 'lae_request:' + scope, encoded = JSON.stringify(payload); let old = requestKeys.get(scope); if (!old) try { old = JSON.parse(sessionStorage.getItem(storageKey)); } catch {} if (!old || old.payload !== encoded) old = { payload: encoded, key: crypto.randomUUID() }; requestKeys.set(scope, old); try { sessionStorage.setItem(storageKey, JSON.stringify(old)); } catch {} return old.key; }
function clearKey(scope) { requestKeys.delete(scope); try { sessionStorage.removeItem('lae_request:' + scope); } catch {} }
const art = id => `/api/music/tracks/${encodeURIComponent(id)}/cover-image`;
const image = (src, className = '', alt = '') => `<img src="${e(src)}" class="${className}" alt="${e(alt)}" loading="lazy" decoding="async" data-fallback>`;
document.addEventListener('error', event => { const img = event.target; if (img instanceof HTMLImageElement && img.hasAttribute('data-fallback')) { img.removeAttribute('data-fallback'); img.src = '/web/artwork.svg'; } }, true);
const empty = (title, text, action = '', error = false) => `<div class="empty ${error ? 'error' : ''}">${icon('music')}<h2>${e(title)}</h2><p>${e(text)}</p>${action}</div>`;
const heading = (eyebrow, title, text = '', action = '') => `<div class="page-heading"><div><span class="eyebrow">${e(eyebrow)}</span><h1>${e(title)}</h1><p>${e(text)}</p></div>${action}</div>`;
const notice = (message, warning = false) => `<div class="notice ${warning ? 'warning' : ''}">${e(message)}</div>`;
const metric = (label, value, note = '') => `<div class="metric"><span>${e(label)}</span><strong>${e(value)}</strong><small>${e(note)}</small></div>`;
function table(rows, columns, caption=(columns[0]?.[1]||'Activity')+' records') { if (!rows.length) return empty('No records yet', 'Verified activity will appear here when it is available.'); return `<div class="scroll" tabindex="0" role="region" aria-label="${e(caption)}"><table><thead><tr>${columns.map(c => `<th scope="col">${e(c[1])}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${columns.map(c => `<td>${e(c[2] ? c[2](row[c[0]], row) : row[c[0]])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
function buttonLink(href, text, secondary = false) { return `<a class="button ${secondary ? 'secondary' : ''}" href="${e(href)}" data-nav>${e(text)}</a>`; }
function sessionUnavailable(view){view.set(empty('We could not verify your session','Check your connection and try again. Your account has not been signed out.','<button class="button secondary" id="session-retry">Check session again</button>'));if($('session-retry'))$('session-retry').onclick=()=>route();return false;}
function requireAccount(view, role = 'artist') {
  if(!sessionVerified)return sessionUnavailable(view);
  if(session[role==='listener'?'listener':'artist'])return true;
  const other=session[role==='listener'?'artist':'listener'];
  if(other){const target=role==='listener'?'listener':'artist';view.set(heading('YOUR ACCOUNT IS SIGNED IN','Welcome, '+other.display_name+'.',target==='artist'?'You are signed into your listener profile. Add Creator access to prepare music. You can connect a profile for free partner access.':'You are signed into your Creator workspace. Favorites and playlists need a free listener profile.')+notice('Use your existing email and password. Adding this role is free; paid subscriptions remain separate.')+buttonLink('/account?tab=roles&role='+(target==='artist'?'listener':'artist'),target==='artist'?'Add Creator & partner access':'Add listener access')+buttonLink('/account','Open your signed-in account',true));return false;}
  view.set(heading('YOUR NEXT CHAPTER',role==='listener'?'Make it your music.':'Build something with your sound.','Public listening is always open. Your personal workspace starts with a free account.')+empty('A space of your own',role==='listener'?'Save favorites, follow Creators, and make playlists.':'Create a free Creator or partner account. Choose a Creator package whenever you are ready.',buttonLink('/join?role='+role,'Sign in or create an account')));return false;
}

async function requireArtistPackage(view){
  const subscription=await api('/api/artist/subscription');
  if(subscription.prepaid_studio_access===true||subscription.artist_features_active===true||subscription.review_test_access===true||session.artist?.launch_studio_access===true){if(subscription.agreement_required===true){view.set(heading('CREATOR AGREEMENT','Review your creator agreement.','Accept the current agreement to create or publish new music.')+buttonLink('/workspace?tab=membership','Review and accept agreement'));return false;}return true;}
  if(session.prepaid_enabled){view.set(heading('','Music Credits','Purchase prepaid credits to generate music. No subscription is required.')+buttonLink('/credits','Buy Credits'));return false;}
  if(session.launch?.offer_enabled){view.set(heading('MUSIC GENERATION','Your generation credits','Open Launch benefits to review your free option, or get 10 generations for $6.')+buttonLink('/workspace?tab=launch','Launch benefits')+buttonLink('/workspace?tab=plans','Get generation credits'));return false;}
  view.set(heading('CREATOR PACKAGE REQUIRED','Choose a paid Creator package.','Your email can identify your listener, partner and Creator profiles. Studio access starts only after a Creator package payment is verified.')+`<section class="panel"><h2>Your Creator tools are locked.</h2><p>Selecting a plan, joining the partner network, having Premium Listener access or holding lyrics credits does not activate music production.</p>${buttonLink('/workspace?tab=plans','View Creator packages')}${buttonLink('/partners','Open your free partner dashboard',true)}${buttonLink('/account','My account',true)}</section>`);
  return false;
}

function formData(form) { return Object.fromEntries(new FormData(form)); }
function bindForm(form, action) { bindPasswordConfirmation(form); form.onsubmit = async event => { event.preventDefault(); const buttons = [...form.querySelectorAll('button[type=submit]')]; const status = form.querySelector('.form-status'); buttons.forEach(b => { b.disabled = true; b.dataset.originalText = b.textContent; b.textContent = 'Please wait…'; }); if (status) { status.textContent = ''; status.classList.remove('error'); }
  try { await action(formData(form), form); } catch (error) { if (status) { status.textContent = error.message; status.classList.add('error'); } else toast(error.message, true); } finally { buttons.forEach(b => { b.disabled = false; b.textContent = b.dataset.originalText; }); } }; }
function labelActionDialog(){const dialog=$('action-dialog'),title=$('action-content').querySelector('h2,h1,h3');if(title){title.id='action-dialog-title';dialog.setAttribute('aria-labelledby',title.id);dialog.removeAttribute('aria-label');}else{dialog.removeAttribute('aria-labelledby');dialog.setAttribute('aria-label','Action details');}}
new MutationObserver(labelActionDialog).observe($('action-content'),{childList:true,subtree:true,characterData:true});
function actionDialog(html, bind) { $('action-content').innerHTML = html;labelActionDialog(); if (!$('action-dialog').open) $('action-dialog').showModal(); bind?.($('action-content')); }
for (const button of document.querySelectorAll('[data-close]')) button.onclick = () => button.closest('dialog').close();
for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
const player = new MusicPlayer({ api, toast, onLike: likeSong, onDetail: track => navigate('/discover?track=' + track.id) });
const offline=new OfflineLibrary({api,toast});offline.bind(player);player.sourceProvider=(track,online)=>offline.source(track,online);
player.advertiser=new ListeningAds({api,premium:()=>!!session.listener?.premium&&new Date(session.listener.premium.expires_at)>new Date(),getVolume:()=>({volume:player.audio.volume,muted:player.audio.muted}),onPlayback:playing=>{if(playing)player.focusPlayback?.(player.advertiser.audio);player.playState(playing);},onState:(active,ad)=>{for(const id of ['next','previous','seek','expanded-next','expanded-previous','expanded-seek'])$(id).disabled=active;player.message(active?'Advertisement · '+ad.sponsor:'');if(active)player.audio.pause();}});
player.audio.addEventListener('volumechange',()=>{if(player.advertiser.active){player.advertiser.audio.volume=player.audio.volume;player.advertiser.audio.muted=player.audio.muted;}});
function shareSong(track){try{openSongShare(track,{actionDialog,e});}catch(error){toast(error.message,true);}}
function bindSongShares(root,tracks){root.querySelectorAll('[data-song-share]').forEach(button=>{button.onclick=()=>shareSong(tracks.find(t=>String(t.id)===button.dataset.songShare));});}
function songCards(tracks) { if (!tracks.length) return empty('The next wave is on its way', 'There are no published songs matching this selection. Explore another sound or come back soon.'); return `<div class="song-grid">${tracks.map(t => `<article class="song-card"><div class="art-wrap">${image(art(t.id), '', 'Artwork for ' + t.title)}<span class="art-genre">${e(t.genre)}</span><button class="art-play" data-play="${e(t.id)}" aria-label="Play ${e(t.title)}">▶</button></div><div class="song-details"><div><a class="song-title" href="/discover?track=${e(t.id)}" data-nav>${e(t.title)}</a><a class="song-artist" href="/artists?id=${e(t.artist_id)}" data-nav>${e(t.artist)}</a></div><button class="icon-button" data-song-menu="${e(t.id)}" aria-label="More options for ${e(t.title)}">···</button></div>${!t.status||t.status==='published'?`<div class="song-share-action"><button class="button secondary small" type="button" data-song-share="${e(t.id)}" aria-label="Share ${e(t.title)}">Share ↗</button></div>`:''}</article>`).join('')}</div>`; }
function bindSongs(root, tracks) { bindSongShares(root,tracks); root.querySelectorAll('[data-play]').forEach(b => { b.onclick = () => player.setTracks(tracks, tracks.findIndex(t => String(t.id) === b.dataset.play)); }); root.querySelectorAll('[data-song-menu]').forEach(b => { b.onclick = () => songMenu(tracks.find(t => String(t.id) === b.dataset.songMenu), tracks); }); }
function artistCards(artists) { return `<div class="artist-grid">${artists.map(a => `<a class="artist-card" href="/artists?id=${e(a.id)}" data-nav>${image('/api/artist/photo?id=' + a.id, '', a.display_name)}<strong>${e(a.display_name)}</strong><small>${number(a.tracks || a.track_count)} songs · ${number(a.plays)} plays</small></a>`).join('')}</div>`; }
async function likeSong(track) { try { const x = await api('/api/listener/song-engagement?trackId=' + track.id); await api('/api/listener/song-like', 'POST', { trackId: track.id, liked: !x.liked }); if (String(player.queue.current?.id) === String(track.id)) { $('player-like').setAttribute('aria-pressed', !x.liked); $('player-like').textContent = !x.liked ? '♥' : '♡'; } toast(x.liked ? 'Removed from liked songs' : session.listener ? 'Added to liked songs' : 'Liked. Sign in to keep your library across devices.'); } catch (error) { toast(error.message, true); } }
document.addEventListener('trackchange', async event => { try { const x = await api('/api/listener/song-engagement?trackId=' + event.detail.id); if (String(player.queue.current?.id) === String(event.detail.id)) { $('player-like').setAttribute('aria-pressed', x.liked); $('player-like').textContent = x.liked ? '♥' : '♡'; } } catch {} });
function playSong(track, tracks = player.queue.tracks) {
  const index = tracks.findIndex(t => String(t.id) === String(track.id));
  return player.setTracks(index < 0 ? [track, ...tracks] : tracks, index < 0 ? 0 : index);
}
function songMenu(track, tracks) { if (!track) return; actionDialog(`<span class="eyebrow">${e(track.artist)}</span><h2>${e(track.title)}</h2><div class="tabs"><button class="button" id="menu-play">Play now</button><button class="button secondary" id="menu-queue">Add to queue</button><button class="button secondary" id="menu-like">Like song</button><button class="button secondary" id="menu-save">Save to playlist</button><button class="button secondary" id="menu-share">Share song</button></div>${buttonLink('/discover?track=' + track.id, 'Song details', true)}`, root => { root.querySelector('#menu-play').onclick = () => { playSong(track, tracks); $('action-dialog').close(); }; root.querySelector('#menu-queue').onclick = () => { player.add(track); $('action-dialog').close(); }; root.querySelector('#menu-like').onclick = () => likeSong(track); root.querySelector('#menu-save').onclick = () => saveToPlaylist(track); root.querySelector('#menu-share').onclick = () => shareSong(track); }); }
async function saveToPlaylist(track) { if (!session.listener) { $('action-dialog').close(); return navigate('/join?role=listener'); } try { const x = await api('/api/listener/playlists'); actionDialog(`<h2>Save “${e(track.title)}”</h2>${x.playlists.length ? `<form id="save-playlist"><label>Choose playlist<select name="playlistId">${x.playlists.map(p => `<option value="${e(p.id)}">${e(p.name)}</option>`).join('')}</select></label><button class="button" type="submit">Save song</button><p class="form-status" role="status"></p></form>` : empty('Your first playlist', 'Create a playlist in your library, then add this song.', buttonLink('/library', 'Open your library'))}`, root => { const form = root.querySelector('form'); if (form) bindForm(form, async b => { await api('/api/listener/playlist/tracks', 'POST', { ...b, trackId: track.id, action: 'add' }); $('action-dialog').close(); toast('Song saved to playlist'); }); }); } catch (error) { toast(error.message, true); } }
async function discover(view, url) {
  if (url.searchParams.has('track')) return songDetail(view, url.searchParams.get('track'));
  const listening=listeningQuery();
  const query = url.searchParams.get('q') || '', genre = url.searchParams.get('genre') || '', sort = url.searchParams.get('sort') || 'new', cursor=url.searchParams.get('cursor')||'';
  const discoveryUrl=changes=>'/discover?'+new URLSearchParams({q:query,genre,sort,...changes});
  const hero = !query && !genre && !cursor ? `<section class="hero"><div class="hero-copy"><span class="eyebrow">ROOTED IN AFRICA. OPEN TO THE WORLD.</span><h1>Independent sound.<br><em>Infinite possibility.</em></h1><p>Create original Gospel songs, beats and instrumentals. Publish eligible music, discover creators and earn eligible streaming royalties.</p><div class="hero-actions"><button id="explore-play" class="button">▶ &nbsp; Start listening</button>${buttonLink('/studio', 'Make your own music ↗', true)}</div><div class="hero-meta"><span>25 credits per music generation</span><span>Prepaid music credits</span><span>No automatic renewal</span></div></div><div class="hero-art brand-feature-art" aria-hidden="true"><div class="vinyl brand-feature"><img src="/web/lae-logo-square.png" width="254" height="254" alt="" decoding="async"></div><div class="sound-note">${icon('music')} A NEW WAVE OF SOUND</div></div></section>` : heading('FIND YOUR FREQUENCY', query ? 'Results for “' + query + '”' : genre||'Keep discovering.', 'Independent voices. A world of discovery.', buttonLink('/', 'All music', true));
  view.set(hero + `<section class="listening-summary" aria-label="Your listening preferences"><div><strong>Music for you</strong><p>${e(listeningLabel())}</p></div><button type="button" class="button secondary" id="change-listening">Choose your music</button></section><div id="discovery-content"><div class="section-heading"><h2>Fresh perspectives. New sounds.</h2></div><p>Finding your next favorite…</p></div>`);
  try {
    const [x, site] = await Promise.all([api('/api/platform/discover?' + new URLSearchParams({ q: query, genre, sort, cursor, listening })), api('/api/site').catch(() => null)]); if (!view.active()) return;
    const chooseMusic=async(force)=>{let genres=x.genres;if(listening){const all=await api('/api/platform/discover?limit=1').catch(()=>null);if(!view.active())return;genres=all?.genres||genres;}if(view.active())welcomeListening({genres,e,force,onSave:()=>navigate('/discover')});};
    $('change-listening').onclick=()=>{void chooseMusic(true);};
    if(listeningPreferences()===null&&!query&&!genre&&!cursor)void chooseMusic(false);
    if (site && document.querySelector('.hero-copy')) { if (site.headline && site.headline !== 'Your sound. Your audience. Your earnings.') document.querySelector('.hero-copy h1').textContent = site.headline; if (site.subheading && site.subheading !== 'Discover fresh music, support independent creators and find your next favorite track.') document.querySelector('.hero-copy p').textContent = site.subheading; if (site.announcement && site.announcement !== 'A new home for independent music is coming to life.') { const n = document.createElement('div'); n.className='notice'; n.textContent=site.announcement; document.querySelector('.hero').after(n); } if (site.heroVideo && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const video=document.createElement('video');video.className='hero-video';video.muted=true;video.loop=true;video.autoplay=true;video.playsInline=true;video.preload='metadata';video.setAttribute('aria-hidden','true');video.src=site.heroVideo;document.querySelector('.hero').prepend(video);video.play().catch(()=>{}); } }
    $('discovery-content').innerHTML = `<div class="section-heading"><div><h2>${query ? 'Songs & sounds' : genre ? e(genre) : 'Find your frequency'}</h2><p>There’s a sound for every side of you.</p></div><a href="${e(discoveryUrl({sort:sort==='popular'?'new':'popular'}))}" data-nav>${sort === 'popular' ? 'Newest releases' : 'Most played'} ↗</a></div><div class="chips"><a class="chip ${!genre ? 'active' : ''}" href="/discover" data-nav>${listening?'All my selected music':'All sounds'}</a>${x.genres.map(g => `<a class="chip ${genre === g.genre ? 'active' : ''}" href="${e(discoveryUrl({genre:g.genre}))}" data-nav>${e(g.genre)}</a>`).join('')}</div><div class="section-heading"><div><h2>${sort === 'popular' ? 'In heavy rotation' : 'Fresh off the press'}</h2><p>${sort === 'popular' ? 'The songs finding their audience.' : 'New releases from independent voices.'}</p></div><span class="muted">${x.tracks.length} songs</span></div>${x.tracks.length?songCards(x.tracks):empty('No matching songs yet','Try another category using Choose your music. Songs must have matching published genre information.')}<nav class="pagination" aria-label="Music discovery pages">${cursor?buttonLink(discoveryUrl({}),'First page',true):''}${x.next_cursor?buttonLink(discoveryUrl({cursor:x.next_cursor}),'More music →',true):''}</nav>${!genre && !query && x.artists.length ? `<div class="section-heading"><div><h2>The people behind the sound</h2><p>Meet the Creators. Follow their journey.</p></div><a href="/artists" data-nav>Explore Creators ↗</a></div>${artistCards(x.artists.slice(0, 6))}` : ''}${!query && x.genres.length ? `<div class="section-heading"><div><h2>Go where the music takes you</h2><p>A rhythm, a mood, a whole new world.</p></div></div><div class="genre-grid">${x.genres.slice(0, 4).map(g => `<a class="genre-tile" href="${e(discoveryUrl({genre:g.genre}))}" data-nav><strong>${e(g.genre)}</strong><span>↗</span></a>`).join('')}</div>` : ''}`;
    bindSongs($('discovery-content'), x.tracks);
    if(!listening&&!query&&!genre&&!cursor){void(async()=>{try{const editorial=await api('/api/platform/editorial');if(view.active()){const box=document.createElement('section');box.className='editorial-home';box.innerHTML=(editorial.promotions.length?`<div class="section-heading"><h2>In the spotlight</h2></div><div class="promotion-grid">${editorial.promotions.map(p=>`<article class="promotion-card">${image(p.has_artwork?'/api/platform/promotions/'+p.id+'/artwork?revision='+p.revision:'/web/artwork.svg','',p.title)}<div><span class="eyebrow">LAE-MUSIC SPOTLIGHT</span><h3>${e(p.title)}</h3><p>${e(p.description)}</p>${buttonLink(p.destination,p.action_label,true)}</div></article>`).join('')}</div>`:'')+(editorial.featured_tracks.length?`<div class="section-heading"><h2>Selected for your next listen</h2></div>${songCards(editorial.featured_tracks)}`:'')+(editorial.featured_artists.length?`<div class="section-heading"><h2>Creators in the spotlight</h2></div>${artistCards(editorial.featured_artists)}`:'');$('discovery-content').prepend(box);bindSongs(box,editorial.featured_tracks);}}catch{/* Discovery remains available if editorial content is unavailable. */}})();}
    if(!view.active())return; if ($('explore-play')) $('explore-play').onclick = () => x.tracks.length ? player.setTracks(x.tracks) : toast('New music will appear here once Creators publish.');
    if (url.searchParams.has('play')) { const requested = x.tracks.find(t => String(t.id) === url.searchParams.get('play')); if (requested) player.setTracks(x.tracks, x.tracks.indexOf(requested)); else navigate('/discover?track=' + encodeURIComponent(url.searchParams.get('play'))); }
  } catch (error) { if (!view.active()) return; $('discovery-content').innerHTML = empty('Music is taking a moment', error.message, '<button class="button secondary" id="discovery-retry">Try again</button>', true); $('discovery-retry').onclick = () => route(); if ($('explore-play')) $('explore-play').onclick = () => $('discovery-retry').focus(); }
}
async function artists(view, url) {
  const id = url.searchParams.get('id');
  if (id) {
    const [x, profile] = await Promise.all([api('/api/music/artist?id=' + encodeURIComponent(id)), api('/api/platform/artist-profile?id=' + encodeURIComponent(id))]);
    if (!view.set(`<section class="profile-hero">${image('/api/artist/photo?id=' + id, '', x.artist.display_name)}<div><span class="eyebrow">INDEPENDENT VOICE</span><h1>${e(x.artist.display_name)}</h1><p>${e(profile.artist.bio || 'Published music by '+x.artist.display_name+'.')}</p><div class="row-actions"><button class="button" id="artist-play">▶ Play music</button><button class="button secondary" id="artist-follow">Follow Creator</button><button class="button secondary" id="artist-share">Share profile</button></div></div></section><div class="section-heading"><h2>The discography</h2><span class="muted">${x.tracks.length} songs</span></div>${songCards(x.tracks)}`)) return;
    bindSongs($('page'), x.tracks); $('artist-play').disabled = !x.tracks.length; $('artist-play').onclick = () => player.setTracks(x.tracks);
    $('artist-share').onclick=async()=>{const data={title:x.artist.display_name+' on LAE-MUSIC',url:new URL('/artists?id='+encodeURIComponent(id),location.origin).href};try{if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(data.url);toast('Profile link copied');}}catch(err){if(err.name!=='AbortError')actionDialog('<h2>Share Creator profile</h2><input readonly value="'+e(data.url)+'" aria-label="Creator profile link">');}};
    let followed = false; if (session.listener) { try { const f = await api('/api/listener/favorites'); if (!view.active()) return; followed = f.artists.some(a => String(a.id) === id); $('artist-follow').textContent = followed ? 'Following ✓' : 'Follow Creator'; } catch {} }
    $('artist-follow').onclick = async event => { if (!session.listener) return navigate('/join?role=listener'); const b = event.currentTarget; b.disabled = true; try { await api('/api/listener/favorites', 'POST', { artistId: id, action: followed ? 'remove' : 'add' }); followed = !followed; b.textContent = followed ? 'Following ✓' : 'Follow Creator'; toast(followed ? 'Following. New releases will appear in your notifications.' : 'Creator unfollowed'); } catch (error) { toast(error.message, true); } finally { b.disabled = false; } };
  } else { const x = await api('/api/music/artists'); view.set(heading('THE PEOPLE BEHIND THE MUSIC', 'Original voices. Real stories.', 'Find your next favorite independent Creator.') + (x.artists.length ? artistCards(x.artists) : empty('A new generation is coming', 'Published Creators will appear here.'))); }
}
async function songDetail(view, id) {
  const x = await api('/api/music/track/' + encodeURIComponent(id)), t = x.track;
  const [engagement, related] = await Promise.all([
    api('/api/listener/song-engagement?trackId=' + encodeURIComponent(id)),
    player.queue.tracks.some(track => String(track.id) === String(id))
      ? Promise.resolve(null)
      : api('/api/platform/discover?' + new URLSearchParams({ listening: listeningQuery() })).catch(() => ({ tracks: [] })),
  ]);
  if (!view.set(`<section class="profile-hero song-hero">${image(art(id), '', 'Artwork for ' + t.title)}<div><span class="eyebrow">${e(t.genre)} · ORIGINAL RELEASE</span><h1>${e(t.title)}</h1><p><a class="inline-link" href="/artists?id=${e(t.artist_id)}" data-nav>${e(t.artist)}</a> · ${number(t.plays)} plays · ${date(t.published_at)}</p><div class="row-actions"><button id="detail-play" class="button">▶ Play song</button><button id="detail-like" class="button secondary">${engagement.liked ? '♥ Liked' : '♡ Like'} · ${number(engagement.likes)}</button><button id="detail-save" class="button secondary">＋ Playlist</button><button id="detail-share" type="button" class="button secondary">Share song ↗</button></div></div></section><div class="two-column"><section class="panel"><h2>Behind the sound</h2><p>${e(t.description || 'An original release from ' + t.artist + '. Follow the Creator to hear what comes next.')}</p><div class="tabs"><button class="button secondary" id="detail-gift">Gift the Creator</button><button class="button secondary" data-feature="offline_save" id="detail-offline">Save offline</button><button class="button secondary" id="detail-report">Report song</button></div><p>Free listeners stream online with advertisements. <span data-feature="offline_save">Premium includes in-app offline listening at no extra charge.</span></p></section><section class="panel"><h2>The conversation</h2><div id="comments" class="comments"><p>Loading comments…</p></div><form id="comment-form">${session.listener ? '' : '<label>Your name<input name="guestName" minlength="2" maxlength="60" autocomplete="nickname" required></label>'}<label>Leave a comment<textarea name="comment" maxlength="1000" required placeholder="What does this song mean to you?"></textarea></label><button class="button" type="submit">Post comment</button><p class="form-status" role="status"></p></form></section></div>`)) return;
  $('detail-share').onclick=()=>shareSong(t);
  $('detail-play').onclick = () => playSong(t, player.queue.tracks.some(track => String(track.id) === String(id)) ? player.queue.tracks : related?.tracks || []); $('detail-like').onclick = async () => { await likeSong(t); if (view.active()) await songDetail(view, id); }; $('detail-save').onclick = () => saveToPlaylist(t);
  $('detail-gift').onclick = () => giftDialog(t); $('detail-offline').onclick = async()=>{const b=$('detail-offline');b.disabled=true;b.textContent='Saving…';try{if(!await refreshSession())throw Error('Could not check your account. Reconnect and try saving again.');if(!session.listener)return navigate('/join?role=listener');if(!session.listener.premium)return navigate('/premium');if(!offline.device)await offline.activate(session.listener);await offline.save(t);}catch(error){toast(error.message,true);}finally{b.disabled=false;b.textContent='Save offline';}};
  $('detail-report').onclick = () => actionDialog(`<h2>Report this song</h2><form><label>Reason<select name="reason"><option>Copyright or ownership</option><option>Harmful content</option><option>Incorrect information</option><option>Other</option></select></label><label>Details<textarea name="details" maxlength="600" required></textarea></label><button class="button" type="submit">Submit report</button><p class="form-status" role="status"></p></form>`, root => bindForm(root.querySelector('form'), async b => { await api('/api/music/tracks/' + id + '/report', 'POST', b); $('action-dialog').close(); toast('Report received. Thank you.'); }));
  const loadComments = async () => { const c = await api('/api/listener/comments?trackId=' + id); if (view.active()) $('comments').innerHTML = c.comments.length ? c.comments.map(m => `<article class="comment"><strong>${e(m.author || 'Music listener')}</strong> <small>${date(m.created_at)}</small><p>${e(m.body)}</p><button class="text-button" data-report-comment="${e(m.id)}">Report comment</button></article>`).join('') : '<p>Be the first to share a thought.</p>';if(view.active())document.querySelectorAll('[data-report-comment]').forEach(button=>{button.onclick=()=>{if(!session.listener)return navigate('/join?role=listener');actionDialog('<h2>Report this comment.</h2><p>Tell the platform team what needs review.</p><form><label>Reason<textarea name="reason" minlength="3" maxlength="200" required></textarea></label><button class="button" type="submit">Send comment report</button><p class="form-status" role="status"></p></form>',root=>bindForm(root.querySelector('form'),async b=>{await api('/api/listener/comment-report','POST',{...b,commentId:button.dataset.reportComment});$('action-dialog').close();toast('Comment report received');await loadComments();}));};}); };
  loadComments().catch(error => { if (view.active()) $('comments').textContent = error.message; });
  if ($('comment-form')) bindForm($('comment-form'), async (b, form) => { const result = await api('/api/listener/comments', 'POST', { ...b, trackId: id }); form.reset(); form.querySelector('.form-status').textContent = result.message; await loadComments(); });
}
async function giftDialog(track) { if (!session.listener) return navigate('/join?role=listener'); try { const [catalog, wallet] = await Promise.all([api('/api/gifts/catalog'), api('/api/gifts/wallet')]); const gifts = catalog.gifts || []; actionDialog(`<span class="eyebrow">SUPPORT INDEPENDENT SOUND</span><h2>A little appreciation.</h2><p>Send a gift to ${e(track.artist)} using your existing coin balance.</p><p>Available coins: ${number(wallet.balance || wallet.coins || 0)}</p><form><label>Gift<select name="giftId">${gifts.map(g => `<option value="${e(g.id)}">${e(g.label)} · ${number(g.coins)} coins</option>`).join('')}</select></label><label>Quantity<input type="number" name="quantity" min="1" max="100" value="1" required></label><button class="button" type="submit" ${gifts.length ? '' : 'disabled'}>Send gift</button><p class="form-status" role="status"></p></form>${notice('Coin purchases are unavailable until payments are connected. Gifts allocate 70% to the Creator and 30% to the platform.')}`, root => bindForm(root.querySelector('form'), async b => { const data = { ...b, quantity: Number(b.quantity), trackId: track.id }; await api('/api/gifts/send', 'POST', data, { headers: { 'Idempotency-Key': keyFor('gift:' + track.id, data) } }); clearKey('gift:' + track.id); $('action-dialog').close(); toast('Gift sent to the Creator'); })); } catch (error) { toast(error.message, true); } }
async function library(view, url) {
  if (!requireAccount(view, 'listener')) return;
  const playlistId=url.searchParams.get('playlist');
  if(playlistId){
    const x=await api('/api/listener/playlist/tracks?playlistId='+encodeURIComponent(playlistId));
    const playlist=x.playlist||{id:playlistId,name:'Your playlist',revision:0},playable=x.tracks.filter(t=>!t.status||t.status==='published');
    if(!view.set(heading('A SOUNDTRACK, MADE BY YOU',playlist.name,'Your order. Your favorites. Your kind of day.',buttonLink('/library','Back to your library',true))+`<section class="panel"><div class="row-actions"><button class="button" id="playlist-play" ${playable.length?'':'disabled'}>▶ Play playlist</button><button class="button secondary" id="playlist-rename">Rename playlist</button><button class="button secondary" id="playlist-delete">Delete playlist</button></div><div class="playlist-songs">${x.tracks.length?x.tracks.map((t,index)=>`<div class="song-row">${image(t.status&&t.status!=='published'?'/web/artwork.svg':art(t.id))}<div><strong>${e(t.title)}</strong><small>${e(t.artist)}${t.status&&t.status!=='published'?' · Currently unavailable':''}</small></div><div class="row-actions">${!t.status||t.status==='published'?`<button class="button secondary small" type="button" data-song-share="${e(t.id)}" aria-label="Share ${e(t.title)}">Share ↗</button>`:''}<button class="icon-button" data-order="${index}" data-direction="-1" aria-label="Move ${e(t.title)} up" ${index===0?'disabled':''}>↑</button><button class="icon-button" data-order="${index}" data-direction="1" aria-label="Move ${e(t.title)} down" ${index===x.tracks.length-1?'disabled':''}>↓</button><button class="icon-button" data-playlist-remove="${e(t.id)}" aria-label="Remove ${e(t.title)} from playlist">×</button></div></div>`).join(''):empty('Give this playlist its first song.','Use a song’s menu to save it to this playlist.',buttonLink('/discover','Find your next sound'))}</div></section>`))return;
    bindSongShares($('page'),playable);
    $('playlist-play').onclick=()=>player.setTracks(playable);
    $('playlist-rename').onclick=()=>actionDialog('<h2>A new name for your soundtrack.</h2><form><label>Playlist name<input name="name" maxlength="80" required value="'+e(playlist.name)+'"></label><button class="button" type="submit">Save name</button><p class="form-status" role="status"></p></form>',root=>bindForm(root.querySelector('form'),async b=>{await api('/api/platform/playlists/'+playlistId,'POST',{action:'rename',name:b.name,revision:playlist.revision});$('action-dialog').close();toast('Playlist renamed');route();}));
    $('playlist-delete').onclick=()=>actionDialog(`<h2>Delete “${e(playlist.name)}”?</h2><p>This removes your playlist. The original songs and the current listening queue remain available.</p><form><button class="button danger" type="submit">Delete this playlist</button><p class="form-status" role="status"></p></form>`,root=>bindForm(root.querySelector('form'),async()=>{await api('/api/platform/playlists/'+playlistId,'POST',{action:'delete',revision:playlist.revision});$('action-dialog').close();toast('Playlist deleted');navigate('/library');}));
    document.querySelectorAll('[data-playlist-remove]').forEach(button=>{button.onclick=async()=>{button.disabled=true;try{await api('/api/listener/playlist/tracks','POST',{playlistId,trackId:button.dataset.playlistRemove,action:'remove'});toast('Song removed from playlist');route();}catch(error){toast(error.message,true);button.disabled=false;}};});
    document.querySelectorAll('[data-order]').forEach(button=>{button.onclick=async()=>{button.disabled=true;const ids=x.tracks.map(t=>String(t.id)),from=Number(button.dataset.order),to=from+Number(button.dataset.direction);[ids[from],ids[to]]=[ids[to],ids[from]];try{await api('/api/platform/playlists/'+playlistId,'POST',{action:'reorder',trackIds:ids,revision:playlist.revision});route();}catch(error){toast(error.message,true);if(error.status===409)route();else button.disabled=false;}};});return;
  }
  const [x,favorites]=await Promise.all([api('/api/platform/library'),api('/api/listener/favorites')]);
  if(!view.set(heading('','My Music','','<button class="button" id="create-playlist">＋ New playlist</button>')+`<div class="section-heading"><h2>Your playlists</h2></div><div class="genre-grid">${x.playlists.length?x.playlists.map(p=>`<a class="genre-tile" href="/library?playlist=${e(p.id)}" data-nav><div><strong>${e(p.name)}</strong><p>${number(p.song_count)} songs</p></div><span>↗</span></a>`).join(''):empty('Every great day needs a soundtrack','Create your first playlist and start collecting your favorites.')}</div><div class="section-heading"><h2>Liked songs</h2></div>${songCards(x.likes)}<div class="section-heading"><h2>Recently played</h2></div>${songCards(x.history)}<div class="section-heading"><h2>Creators you follow</h2></div>${favorites.artists.length?`<div class="chips">${favorites.artists.map(a=>`<a class="chip" href="/artists?id=${e(a.id)}" data-nav>${e(a.name)}</a>`).join('')}</div>`:'<p>Follow a Creator to keep their new releases close.</p>'}`))return;
  bindSongs($('page'),[...x.likes,...x.history]);
  $('create-playlist').onclick=()=>actionDialog('<h2>A new soundtrack.</h2><form><label>Playlist name<input name="name" maxlength="80" required placeholder="Late nights in Lagos"></label><button class="button" type="submit">Create playlist</button><p class="form-status" role="status"></p></form>',root=>bindForm(root.querySelector('form'),async b=>{await api('/api/listener/playlists','POST',b,{headers:{'Idempotency-Key':keyFor('playlist-create',b)}});clearKey('playlist-create');$('action-dialog').close();toast('Playlist created');route();}));
}
let guideAccount=null;
function notifyGuide(){document.dispatchEvent(new CustomEvent('lae-guide-account',{detail:guideAccount}));}
document.addEventListener('lae-guide-ready',notifyGuide);
let sessionRefresh=null,sessionVerified=false,sessionEffectKey='',activeAuthRole=null;
try{activeAuthRole=sessionStorage.getItem('lae_active_role');}catch{}
function syncAmbassadorNavigation(member) {
  const current=$('ambassador-dashboard-link');
  if(!member){current?.remove();return;}
  if(current)return;
  const link=document.createElement('a');
  link.id='ambassador-dashboard-link';
  link.href='/ambassador';
  link.dataset.nav='';
  link.innerHTML=icon('award')+'Founding Ambassador Dashboard';
  $('sidebar').querySelector('a[href="/workspace"]').after(link);
}
async function refreshSession() { if(sessionRefresh)return sessionRefresh;sessionRefresh=(async()=>{try { const next=await api('/api/platform/session');session=next;sessionVerified=true;syncAmbassadorNavigation(next.ambassador_member===true);document.documentElement.classList.toggle('affiliate-paused',next.launch?.affiliate_enabled===false&&!next.prepaid_enabled); } catch {sessionVerified=false;syncAmbassadorNavigation(false);return false;} const selected=activeAuthRole&&session[activeAuthRole]?activeAuthRole:session.artist?'artist':session.listener?'listener':null;const u = (selected&&session[selected]) || session.admin_user; $('account-label').innerHTML = `${e(u?.display_name || 'Your account')}<small>${u ? selected==='artist' ? 'Creator & partner' : selected==='listener' ? session.listener.premium&&new Date(session.listener.premium.expires_at)>new Date()?'Premium · until '+new Date(session.listener.premium.expires_at).toLocaleString():'Your listening space' : 'Administrator · '+session.admin_user.role : 'Listen. Create. Connect.'}</small>`; $('account-avatar').textContent = (u?.display_name || 'L').charAt(0).toUpperCase(); $('header-signin').textContent = u ? 'My account ↗' : 'Sign in ↗'; $('header-signin').href = u ? selected==='artist'?'/workspace':selected==='listener'?'/library':'/admin/console' : '/join';document.querySelectorAll('#primary-nav a[data-account-entry]').forEach(a=>{a.href=$('header-signin').href;});document.querySelector('.account-link').href=u&&selected?'/account?tab=profile&role='+selected:'/join'; currencyDisplay.profileCountry(session.artist?.country);const effectKey=JSON.stringify([session.listener?.id,session.listener?.premium?.expires_at]);if(effectKey!==sessionEffectKey){sessionEffectKey=effectKey;await offline.activate(session.listener).catch(()=>{});}if(session.listener?.premium)player.advertiser.stop();premiumTracker?.refresh();return true;})().finally(()=>{sessionRefresh=null;});return sessionRefresh; }
async function join(view, url) {
  // Public Creator links keep the established account identifier in API requests.
  if(url.searchParams.get('role')==='creator')url.searchParams.set('role','artist');
  if(!session.prepaid_enabled&&session.launch?.affiliate_enabled===false&&url.searchParams.get('role')==='partner'){const next=new URL(url);next.searchParams.set('role','artist');next.searchParams.delete('ref');navigate(next.pathname+next.search);return;}
  let paidGuest=null;if(url.searchParams.get('return')==='bank-payment'){const state=await api('/api/platform/guest-payments');paidGuest=state.purchase;if(!paidGuest||paidGuest.payment?.status!=='approved'){view.set(heading('YOUR PAYMENT','Payment verification comes first.','Check your payment status before creating this purchased account.')+buttonLink('/pay','Return to my payment'));return;}if(session[paidGuest.role]?.email?.toLowerCase()===paidGuest.email)return navigate('/pay');if(session.artist||session.listener){view.set(heading('YOUR PAID ACCOUNT','Use the email on your payment.','Another account is signed in. Sign out in My account, then return to your payment to finish setup. Your payment reference remains saved.')+buttonLink('/account','Open My account',true)+buttonLink('/pay','Return to my payment'));return;}}

  if(url.searchParams.get('social')==='complete')return completeSocial(view,{api,e,heading,notice,buttonLink,bindForm,refreshSession,getSession:()=>session,onSession:role=>{activeAuthRole=role;try{sessionStorage.setItem('lae_active_role',role);}catch{}},navigate,toast});
  const socialBook=await api('/api/platform/social/providers').catch(()=>({providers:[]}));if(!view.active())return;
  let role = ['listener','artist','partner'].includes(url.searchParams.get('role')) ? url.searchParams.get('role') : ['starter','growth','professional'].includes(url.searchParams.get('product')) ? 'artist' : session.artist||session.prepaid_enabled&&!session.listener?'artist':'listener', registering = url.searchParams.get('mode') === 'register' || ((session.artist_testing_open||session.artist_promotion_open) && url.searchParams.has('product') && !session.artist && !session.listener && !url.searchParams.has('mode'));
  if(paidGuest){role=paidGuest.role;registering=url.searchParams.get('mode')!=='signin';}
  const signed=session.artist||session.listener;
  if(registering&&signed&&!session[role==='listener'?'listener':'artist'])return accountRolesPage(view,url,accountRolesContext());
  const paint = () => { if(registering&&role==='artist'&&!paidGuest&&!signed&&!session.review_test_access&&!session.artist_testing_open&&!session.artist_promotion_open&&!session.prepaid_enabled&&!(visibleFeatures.checkout&&url.searchParams.get('return')==='monnify')&&!(url.searchParams.get('return')==='external'&&['starter','growth','professional'].includes(url.searchParams.get('plan'))))return navigate(artistPackageLink(url,url.searchParams.get('product'))); if (!view.set(`<div class="auth-layout ${url.searchParams.has('draft')?'return-to-song':''}"><section class="auth-story"><span class="eyebrow">A PLACE FOR YOUR POSSIBILITY</span><h1>Find your people.<br><em>Make your mark.</em></h1><p>Listen without limits. Share your own sound. Help independent music reach its next audience.</p><div class="metrics">${metric('LISTEN', 'Discover', 'Public streaming. No account needed.')}${metric('CONNECT', 'Belong', 'Free account registration. Affiliate access needs a qualifying purchase.')}</div>${buttonLink('/discover', 'Keep exploring the music ↗', true)}</section><section class="panel auth-panel"><span class="eyebrow">${registering ? 'WELCOME TO YOUR NEXT CHAPTER' : 'GOOD TO HAVE YOU HERE'}</span><h2>${registering ? 'Create your account.' : 'Welcome back.'}</h2>${session.review_environment==='persistent_review'?notice('Review Sandbox: dedicated persistent storage keeps test accounts and uploaded test files across updates. Your production account is separate.'):''}${session.review_environment==='temporary_review'?notice('Review Sandbox: test accounts can reset after an update or restart. Your account on the live website is separate and remains unchanged.') : ''}${session.review_test_access?notice('Free sandbox Creator testing is open. You can upload audio and try the studio without a paid package. '+(session.review_environment==='persistent_review'?'Dedicated persistent storage is configured.':'Test files/accounts can reset.')):''}${signed?notice('Already signed in as '+signed.display_name+'. You can add listener, Creator and partner access using the same email and password.')+buttonLink('/account','Open your signed-in account',true):''}${url.searchParams.has('draft')?'<p>Your song is saved in this tab. Continue to return to your music.</p>':''}${socialButtons(socialBook,e)}<div class="role-picker" ${paidGuest||url.searchParams.has('draft')?'hidden':''}>${['listener', 'artist', 'partner'].map(r => `<button data-role="${r}" class="${r === role ? 'active' : ''}" aria-pressed="${r === role}">${r==='artist'?'Creator':r.charAt(0).toUpperCase() + r.slice(1)}</button>`).join('')}</div>${!registering?notice('Sign in with your existing email and password. We will find your listener, Creator or partner account.'):''}<p>${role === 'listener' ? 'Your favorites, playlists, and Creator connections. Use the same email for Creator and partner access.' : role === 'artist' ? (session.artist_promotion_open?'Verify your email and check Launch benefits in your Creator Dashboard. While places remain, choose five existing-song uploads or one free generation with up to two songs.':session.artist_testing_open?'Free Creator testing is open. Sign in to use your dashboard and studio; no demo purchase is needed.':'Your free account. Verified Creator and affiliate benefits depend on qualifying purchases.') : 'LAE-MUSIC Partners & Affiliate Network. Registration is free and voluntary. A qualifying purchase activates participation without expiring with the listening subscription; new commission allocations await approval.'}</p>${url.searchParams.has('social_error')?notice('Social sign-in could not be completed. Try again or use your email and password.',true):''}<form id="auth-form">${registering ? '<label>Display name<input name="name" autocomplete="nickname" minlength="2" maxlength="100" required></label>' : ''}<label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" ${paidGuest?`value="${e(paidGuest.email)}" readonly`:""} required></label>${registering && role !== 'listener' ? '<label>Country (optional)<input name="country" autocomplete="country-name" minlength="2" maxlength="100"></label>' : ''}<p id="password-help">Use 10–128 characters. Passwords are case-sensitive; spaces count.</p><label>Password<input aria-describedby="password-help" autocapitalize="none" spellcheck="false" type="password" name="password" autocomplete="${registering ? 'new-password' : 'current-password'}" minlength="${registering?10:1}" maxlength="128" required></label>${registering ? '<label>Confirm password<input type="password" name="confirmPassword" autocomplete="new-password" minlength="10" maxlength="128" required></label>' : ''}${registering&&session.launch?.affiliate_enabled!==false?(url.searchParams.get('ref')?'<p>Referral added automatically.</p>':'<label>Referral code (optional)<input name="ref" inputmode="numeric" pattern="[1-9][0-9]{0,15}" maxlength="16"></label>'):''}<button class="button" type="submit">${registering ? 'Create free account' : 'Sign in'} ↗</button><p class="form-status" role="status"></p></form>${!registering?buttonLink('/recover','Forgot your password?',true):''}<button class="text-button switch" id="auth-switch">${registering ? 'Already part of LAE-MUSIC? Sign in' : 'New here? Create a free account'}</button></section></div>`)) return;
    bindSocialButtons($('page'),socialBook,{role,intent:registering?'register':'signin',ref:savedDirectReferral()||url.searchParams.get('ref')||'',draft:url.searchParams.get('draft')||'',product:url.searchParams.get('product')||'',return:url.searchParams.get('return')||'',plan:url.searchParams.get('plan')||'',checkout_start:url.searchParams.get('checkout_start')||''},{api,toast});
    if(registering&&session.prepaid_enabled&&!document.querySelector('#auth-form [name=ref]')){const label=document.createElement('label');label.textContent='Referral code (optional)';const input=document.createElement('input');input.name='ref';input.inputMode='numeric';input.value=savedDirectReferral()||url.searchParams.get('ref')||'';label.append(input);document.getElementById('auth-form').querySelector('button[type=submit],button').before(label);}
    document.querySelectorAll('[data-role]').forEach(b => { b.onclick = () => { role = b.dataset.role; paint(); }; }); $('auth-switch').onclick = () => { registering = !registering; paint(); };
    bindForm($('auth-form'), async b => { let authenticatedRole=role==='partner'?'artist':role; const endpoint = role === 'listener' ? '/api/listener/' : '/api/'; if(registering)b.ref=session.prepaid_enabled?(savedDirectReferral()||(b.ref??url.searchParams.get('ref')??'')):(url.searchParams.get('ref')||b.ref||''); if (registering && role !== 'listener') { b.plan = ['starter', 'growth', 'professional'].includes(url.searchParams.get('product')) ? url.searchParams.get('product') : 'starter'; } if(paidGuest){b.email=paidGuest.email;if(registering&&paidGuest.role==='artist'){b.plan=paidGuest.plan;b.ref=String(paidGuest.referrer_id||'');}} let result;try{result=await api(registering?endpoint+'register':'/api/platform/account/login', 'POST', {...b,role});}catch(error){if(error.status===401&&session.review_environment==='temporary_review')error.message+=' This temporary sandbox can reset test accounts after updates. If your earlier test account was reset, create a fresh test account here; your live account is unaffected.';throw error;}authenticatedRole=result.role||authenticatedRole;activeAuthRole=authenticatedRole;try{sessionStorage.setItem('lae_active_role',authenticatedRole);}catch{}if(!await refreshSession()||!session[authenticatedRole])throw Error(registering?'Your account was created, but this browser could not confirm the session. Sign in again; do not register a second account.':'Your session could not be confirmed. Check that cookies are enabled and try again.'); toast(registering ? 'Your account is ready' : 'Welcome back'); if(!paidGuest&&url.searchParams.get('return')==='ambassador'){navigate('/ambassador');return;}if(authenticatedRole==='artist'&&url.searchParams.get('return')==='recording'){location.assign('/studio/upgrade'+(/^[a-f0-9-]{36}$/.test(url.searchParams.get('checkout'))?'?checkout='+url.searchParams.get('checkout'):''));return;}if(!paidGuest&&url.searchParams.get('return')==='music'&&url.searchParams.has('draft')){navigate((session.artist?'/studio?tab=music':'/account?tab=roles&role=listener&return=music')+'&draft='+encodeURIComponent(url.searchParams.get('draft')),{replace:true});return;}const guideReturn=new Map([['music','/studio?tab=music'],['voice','/studio?tab=voice'],['upload','/workspace?tab=music&view=upload']]).get(url.searchParams.get('return'));if(authenticatedRole==='artist'&&!paidGuest&&guideReturn){navigate(guideReturn);return;}if(url.searchParams.get('return')==='credits'){navigate('/credits');return;}const resumed=checkoutDestination(url,session);if(!paidGuest&&resumed){navigate(resumed);return;}navigate(paidGuest?'/pay':authenticatedRole==='artist'&&url.searchParams.get('return')==='monnify'&&['starter','growth','professional'].includes(url.searchParams.get('product'))?'/workspace?tab=plans&checkout_start=1&product='+encodeURIComponent(url.searchParams.get('product'))+(url.searchParams.get('ref')?'&ref='+encodeURIComponent(url.searchParams.get('ref')):''):authenticatedRole==='artist'&&url.searchParams.get('return')==='artist-checkout'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(url.searchParams.get('checkout')||'')?'/workspace?tab=purchases&checkout='+encodeURIComponent(url.searchParams.get('checkout')):authenticatedRole === 'listener' ? url.searchParams.get('return')==='premium'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(url.searchParams.get('payment')||'')?'/premium?payment='+encodeURIComponent(url.searchParams.get('payment')):url.searchParams.get('return')==='premium'?'/premium?plan='+encodeURIComponent(url.searchParams.get('plan')||'quarterly')+(url.searchParams.get('checkout_start')==='1'?'&checkout_start=1':'')+(url.searchParams.get('ref')?'&ref='+encodeURIComponent(url.searchParams.get('ref')):''):'/library' : registering&&session.artist?.promotion ? '/workspace' : url.searchParams.get('ref')&&url.searchParams.get('product') ? '/workspace?tab=plans&ref='+encodeURIComponent(url.searchParams.get('ref'))+'&product='+encodeURIComponent(url.searchParams.get('product')) : role === 'partner' ? '/partners' : '/workspace'); });
  }; paint();
}
function dashboardContext(role='artist'){return {prepaid_enabled:session.prepaid_enabled,session,api,e,money,number,metric,notice,table,date,toast,bindForm,keyFor,clearKey,refreshSession,route,navigate,role};}
function wrapView(view,render){return {...view,set:html=>view.set(render(html))};}
async function workspace(view,url){
  if(url.searchParams.get('checkout')&&!session.artist)return workspaceSection(view,url);
  if(!requireAccount(view))return;
  const {section,detail}=creatorLocation(url),old=new URL(url);let nav='',credits='';
  const items={music:[['published','Published songs'],['drafts','Studio drafts'],['external','External uploads'],['comments','Comments']],earnings:[['royalties','Royalties'],['withdrawals','Transactions & withdrawals']],growth:[['benefits','Launch benefits'],['opportunities','Promotional opportunities']],subscription:[['membership','Membership'],['packages','Packages & credits'],['purchases','Purchases']],settings:[['profile','Creator profile'],['account','Account details'],['security','Security'],['roles','Linked accounts'],['preferences','Notifications']]};
  const selected=detail||items[section]?.[0]?.[0];
  if(items[section])nav=sectionLinks(section,items[section],selected);
  if(section==='subscription'){
    const [music,lyrics]=await Promise.allSettled([api('/api/artist/studio-allowance'),api('/api/generation/wallet')]);
    const balance=(result,key)=>result.status==='fulfilled'?(result.value.unlimited===true?'Unlimited':Number.isFinite(result.value[key])?number(result.value[key]):'Unavailable'):'Unavailable';
    credits='<div class="credit-summary" aria-label="Your credit balances"><span>Music generations <strong>'+e(balance(music,'remaining_generations'))+'</strong></span><span>Lyrics credits <strong>'+e(balance(lyrics,'credits'))+'</strong></span></div>';
  }
  const child=wrapView(view,html=>creatorShell(section,credits+html.replace(/<h1(\s[^>]*)?>/g,'<h2$1>').replaceAll('</h1>','</h2>'),nav));
  if(section==='overview')return creatorOverview(child,{...dashboardContext(),bindSongs:tracks=>{tracks=tracks.filter(t=>t.status==='published');document.querySelectorAll('[data-dashboard-play]').forEach(b=>{b.onclick=()=>playSong(tracks.find(t=>String(t.id)===b.dataset.dashboardPlay),tracks);});}});
  if(section==='affiliate')return affiliateDashboard(child,url,dashboardContext());
  if(section==='notifications')return notificationCentre(child,{...dashboardContext(),url});
  if(section==='settings'){
    old.searchParams.set('role','artist');
    if(selected==='profile'){old.searchParams.set('tab','profile');return workspaceSection(view,old);}
    old.searchParams.set('tab',selected==='account'?'profile':selected==='preferences'?'notifications':selected);
    // Notification preferences retain the listener push controls when linked.
    if(selected==='preferences')return child.set('<h2>Notification preferences</h2><section class="panel"><p>Account updates and announcements are collected in the notification centre.</p>'+buttonLink('/workspace?tab=notifications','Open notification centre',true)+(session.listener?buttonLink('/account?tab=notifications&role=listener','Listening alerts',true):'')+'</section>');
    return accountSettings(child,old);
  }
  const targets={music:{published:'catalog',drafts:'releases',external:'external',comments:'moderation',upload:'upload'},earnings:{royalties:'royalties',withdrawals:'finance'},growth:{benefits:'launch',opportunities:'growth'},subscription:{membership:'membership',packages:'plans',purchases:'purchases'}};
  old.searchParams.set('tab',targets[section]?.[selected]||section);
  if(section==='growth'&&!session.launch?.offer_enabled)return child.set('<h2>Creator Growth</h2><section class="panel"><p>No promotional opportunities are available for this account at present.</p></section>');
  return workspaceSection(section==='music'&&selected==='upload'?view:child,old);
}
async function account(view,url){
  const requested=url.searchParams.get('role'),linking=url.searchParams.get('tab')==='roles';
  const role=linking?(requested||(activeAuthRole&&session[activeAuthRole]?activeAuthRole:session.artist?'artist':'listener')):resolveAccountRole(session,requested,activeAuthRole);
  if(!linking&&session[role]&&requested&&requested!==role){url=new URL(url);url.searchParams.set('role',role);history.replaceState({},'',url.pathname+url.search+url.hash);}
  if(!session[role])return accountSettings(view,url);
  const tab=url.searchParams.get('tab');
  if(!tab){navigate(role==='artist'?'/workspace':'/library',{replace:true});return;}
  if(role==='artist'){const target=new URL(url);target.pathname='/workspace';target.searchParams.set('tab',tab==='notifications'?'notifications':'settings');if(tab!=='notifications')target.searchParams.set('view',tab==='profile'?'account':tab);navigate(target.href,{replace:true});return;}
  const nav=`<nav class="section-nav" aria-label="Account Settings">${[['profile','Details & password'],['security','Security'],['roles','Linked accounts']].map(([id,label])=>`<a href="/account?tab=${id}&role=listener" data-nav ${tab===id?'aria-current="page"':''}>${label}</a>`).join('')}</nav>`;
  return accountSettings(wrapView(view,html=>listenerNavigation(tab==='notifications'?'notifications':'settings')+nav+(/<h1(?:\s|>)/.test(html)?'':heading('',tab==='notifications'?'Notifications':'Account Settings',''))+html),url);
}
async function listenerDashboard(view,url){return library(wrapView(view,html=>listenerNavigation('library',resolveAccountRole(session,'listener',activeAuthRole))+html),url);}
async function affiliatePage(view,url){
  if(session.prepaid_enabled&&url.searchParams.get('tab')!=='finance')return directAffiliatePage(view,url,{...dashboardContext(),session});
  if(session.prepaid_enabled&&url.searchParams.get('tab')==='finance')return affiliateFinancePage(view,{...dashboardContext(),api,heading,notice,buttonLink});
  const role=url.searchParams.get('role')||(activeAuthRole&&session[activeAuthRole]?activeAuthRole:session.artist?'artist':'listener');
  if(!session.artist&&!session.listener){view.set(heading('','Affiliate Dashboard','')+buttonLink('/join?role=listener','Sign in')+buttonLink('/join?role=partner&mode=register','Create a free affiliate account',true));return;}
  if(role==='artist'&&url.searchParams.get('tab')==='finance'&&url.searchParams.get('records')==='historical'){const target=new URL(url);target.pathname='/workspace';target.searchParams.set('tab','earnings');target.searchParams.set('view','withdrawals');target.searchParams.delete('records');navigate(target.href,{replace:true});return;}
  if(visibleFeatures.affiliate_demo&&url.searchParams.get('mode')==='demo'&&session.artist)return partners(wrapView(view,html=>creatorShell('affiliate',html)),url);
  if(role==='artist'&&url.searchParams.get('tab')!=='finance'){const target=new URL(url);target.pathname='/workspace';target.searchParams.set('tab','affiliate');navigate(target.href,{replace:true});return;}
  const child=wrapView(view,html=>role==='artist'?creatorShell('affiliate',html.replace(/<h1(\s[^>]*)?>/g,'<h2$1>').replaceAll('</h1>','</h2>')):listenerNavigation('affiliate',resolveAccountRole(session,role,activeAuthRole))+html.replace('<h2>Affiliate Dashboard</h2>','<h1>Affiliate Dashboard</h1>'));
  if(url.searchParams.get('tab')==='finance'){
    if(session.launch?.affiliate_enabled===false)return affiliateDashboard(child,url,dashboardContext(role));
    return affiliateFinancePage(child,{...dashboardContext(role),api:(path,...args)=>api(path+(path.includes('?')?'&':'?')+'role='+role,...args),heading,notice,buttonLink});
  }
  return affiliateDashboard(child,url,dashboardContext(role));
}
async function workspaceSection(view, url) {
  const returnedCheckout=url.searchParams.get('checkout');
  if(returnedCheckout&&!session.artist){view.set(heading('YOUR PAYMENT','Sign in to use your purchase.','Use the Creator email selected for this payment. You do not need to pay again.')+buttonLink('/join?role=artist&mode=signin&return=artist-checkout&checkout='+encodeURIComponent(returnedCheckout),'Sign in to my paid account'));return;}
  const tab = url.searchParams.get('tab') || 'overview';
  const launchCtx={api,e,session,heading,buttonLink,bindForm,keyFor,clearKey,toast,navigate,route,date,purchaseDialog,compact:true};
  if(session.artist&&session.launch?.offer_enabled&&['launch','growth','announcements'].includes(tab))return launchArtist(view,url,launchCtx);
  if(tab==='notifications'){navigate('/account?tab=notifications&role=artist');return;}
  if (tab === 'plans') return plans(view, '');
  if (!requireAccount(view)) return;
  if(tab==='purchases')return purchasesPage(view,'');
  if(tab==='upload'){const ext=await api('/api/platform/external-uploads').catch(()=>({active_subscription:null}));if(!ext.active_subscription&&!session.artist?.launch_external_access&&!await requireArtistPackage(view))return;}
  const intro = '';
  if(tab==='external')return externalUploadsPage(view,url,intro,{api,e,session,heading,notice,bindForm,keyFor,clearKey,date,navigate,toast,readFile,currencyDisplay});
  if(tab==='membership')return membershipPage(view,intro,{api,e,notice,bindForm,keyFor,clearKey,date,money,navigate,manualBank:visibleFeatures.manual_bank,onlineCheckout:visibleFeatures.checkout,launchActive:session.launch?.offer_enabled===true});
  if (tab === 'moderation') return moderationPage(view,intro,{api,e,heading,notice,bindForm,keyFor,clearKey,toast,date},true);
  if (tab === 'releases') return studioReleases(view,intro);
  if (tab === 'plans') return plans(view, intro);
  if(tab==='analytics')return analyticsPage(view,url,{api,e,heading,metric,number,notice,table,buttonLink,navigate});
  if (tab === 'purchases') return purchasesPage(view,intro);
  if (tab === 'royalties') return artistRoyaltiesPage(view,url,intro,{api,e,heading,notice,table,bindForm,date,navigate});
  if (tab === 'finance') return financePage(view, intro);
  if (tab === 'profile') {
    const profile = await api('/api/platform/artist-profile?id=' + session.artist.id);
    if(!view.set(artistProfileMarkup({e,artist:profile.artist,id:session.artist.id})))return;
    $('profile-form').dataset.artistId=String(session.artist.id);
    bindArtistProfile({form:$('profile-form'),api,bindForm,readFile,refreshSession,toast,active:()=>view.active()});return;
  }
  if (tab === 'upload') return uploadPage(view, intro);
  const x = await api('/api/platform/artist-overview');
  const catalog = x.tracks.map(t => `<div class="song-row">${image(t.status === 'published' ? art(t.id) : '/web/artwork.svg')}<div><strong>${e(t.title)}</strong><small>${e(t.genre)} · ${number(t.plays)} plays</small></div><span class="badge">${e(t.status.replaceAll('_', ' '))}</span>${['published','pending_upload'].includes(t.status)?`<button class="button secondary" data-edit="${e(t.id)}">Edit</button>`:''}${t.status==='published'?`<button class="button secondary small" type="button" data-song-share="${e(t.id)}" aria-label="Share ${e(t.title)}">Share ↗</button>`:''}</div>`).join('');
  if (!view.set(intro + `<div class="section-heading"><h2>Published songs & uploads</h2><a href="/artists?id=${e(session.artist.id)}" data-nav>Public Creator profile</a></div><section class="panel">${catalog || '<p>No uploaded songs yet.</p>'}</section>`)) return;
  bindSongShares($('page'),x.tracks.map(t=>({...t,artist:session.artist.display_name})));
  document.querySelectorAll('[data-edit]').forEach(button => { button.onclick = () => { const t = x.tracks.find(t => String(t.id) === button.dataset.edit); actionDialog(`<h2>Edit your song</h2><form><label>Title<input name="title" value="${e(t.title)}" minlength="2" maxlength="140" required></label><label>Genre<input name="genre" value="${e(t.genre)}" maxlength="60" required></label><label>Description<textarea name="description" maxlength="800">${e(t.description)}</textarea></label><button class="button" type="submit">Save changes</button><p class="form-status" role="status"></p></form>`, root => bindForm(root.querySelector('form'), async b => { await api('/api/platform/track', 'POST', { ...b, id: t.id }); $('action-dialog').close(); toast('Song updated'); route(); })); }; });
}
function readFile(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(Error('Could not read this file')); reader.readAsDataURL(file); }); }
async function uploadPage(view, intro) {
  const [sub, status, external] = await Promise.all([api('/api/artist/subscription'), api('/api/music/status'),api('/api/platform/external-uploads').catch(()=>({active_subscription:null}))]);
  const canPublish = code => (/^EX-[A-F0-9]{36}$/i.test(String(code||'').trim())&&external.active_subscription&&external.remaining_uploads>0&&status.uploadsEnabled)||(sub.owner_unlimited&&!String(code||'').trim()||/^[A-F0-9]{36}$/i.test(String(code||'').trim())) && status.uploadsEnabled && (sub.artist_features_active || sub.review_test_access || (sub.artist_test_access && /^[A-F0-9]{36}$/i.test(String(code||'').trim())));
  const uploadAccessMessage = !status.uploadsEnabled
    ? 'Upload storage is currently unavailable. Your files will not be submitted.'
    : external.active_subscription?'Use an external upload code for music made elsewhere, or your Studio code for a LAE-MUSIC song.':sub.owner_unlimited ? 'Owner access: upload eligible music from your Studio or another source. Confirm your rights before publishing.' : sub.promotion ? 'Use the code and original audio from either track in your free generation.' : sub.artist_test_access
      ? 'Use the code and original audio from your included Studio song. No paid package is needed for that recording. External recordings require the appropriate upload entitlement.'
      : 'Publish only original recordings generated through LAE-MUSIC Studio. Your account-linked generation code is required; external recordings are temporarily not accepted.';
  if(!view.set(musicUploadMarkup({e,sub,external,status,uploadAccessMessage,enabled:canPublish(''),notice})))return;
  try {const draft=JSON.parse(localStorage.getItem('lae_studio_draft:'+session.artist.id));if(/^[A-F0-9]{36}$/.test(draft?.uploadCode||'')){$('upload-form').elements.uploadCode.value=draft.uploadCode;$('upload-form').elements.title.value=draft.title||'';}}catch{}
  const uploadForm=$('upload-form'),readUpload=captureUploadFiles(uploadForm);const externalCode=new URL(location.href).searchParams.get('external_code');if(/^EX-[A-F0-9]{36}$/.test(externalCode||''))uploadForm.elements.uploadCode.value=externalCode;
  if(external.active_subscription){uploadForm.querySelector('[name=rights]').nextElementSibling.textContent=external.rights.declaration;}
  uploadForm.elements.rights.nextElementSibling.prepend('I confirm this is Gospel music. ');
  const refreshUploadAccess=()=>{uploadForm.querySelector('button[type=submit]').disabled=!canPublish(uploadForm.elements.uploadCode.value);};
  uploadForm.elements.uploadCode.addEventListener('input',refreshUploadAccess);refreshUploadAccess();
  bindForm($('upload-form'), async (b, form) => {
    const audio = form.elements.audio.files[0], cover = form.elements.cover.files[0];
    const audioMime=audio?.type||(/\.mp3$/i.test(audio?.name||'')?'audio/mpeg':/\.m4a$/i.test(audio?.name||'')?'audio/mp4':'');
    const coverMime=cover?.type||(/\.png$/i.test(cover?.name||'')?'image/png':/\.jpe?g$/i.test(cover?.name||'')?'image/jpeg':/\.webp$/i.test(cover?.name||'')?'image/webp':'');
    if (!audio || audio.size < 1024 || audio.size > 30 * 1024 * 1024 || !['audio/mpeg','audio/mp4','audio/x-m4a'].includes(audioMime)) throw Error('Choose an MP3 or M4A file between 1 KB and 30 MB.');
    if (cover && (cover.size > 3 * 1024 * 1024 || !['image/jpeg','image/png','image/webp'].includes(coverMime))) throw Error('Artwork must be JPEG, PNG or WebP, up to 3 MB.');
    const status = form.querySelector('.form-status'); status.textContent = 'Preparing your release…';
    const [audioData,coverData]=await Promise.all([readUpload(audio,'audio'),cover?readUpload(cover,'cover'):null]);
    const uploadCode=String(b.uploadCode||'').trim().toUpperCase();
    const externalCode=/^EX-[A-F0-9]{36}$/.test(uploadCode);if(!(sub.owner_unlimited&&!uploadCode)&&!externalCode&&!/^[A-F0-9]{36}$/.test(uploadCode))throw Error('Use the upload code from your completed LAE-MUSIC Studio song. External recordings are temporarily not accepted.');
    if(uploadCode){const checked=await api('/api/generation/code/check','POST',{code:uploadCode});if(checked.published){toast('Your song is already published.');navigate('/workspace?tab=catalog');return;}if(!checked.valid)throw Error('This code no longer has a pending upload. Check your music catalog.');if(checked.resumable)status.textContent='Resuming your saved upload. No new generation is needed…';if(!checked.external&&checked.title.trim().toLowerCase()!==b.title.trim().toLowerCase())throw Error('Keep the original generated song title for this upload code.');}
    const audioSha256=externalCode||sub.owner_unlimited&&!uploadCode?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',audioData)),v=>v.toString(16).padStart(2,'0')).join(''):undefined;
    const data = { uploadCode,audioSha256, title: b.title, genre: b.genre, description: b.description, audioMime, audioBytes: audio.size, coverMime, coverBytes: cover?.size || null, gospelConfirmed:b.rights==='on',rightsConfirmed: true };
    const uploadOptions=sub.owner_unlimited&&!uploadCode?{headers:{'Idempotency-Key':keyFor('owner-upload:'+audioSha256,{title:b.title.trim().toLowerCase(),audioSha256})}}:{};
    let start;try{start=await api('/api/music/upload/start','POST',data,uploadOptions);}catch(error){if(error instanceof TypeError)throw Error('The upload connection was interrupted while preparing your draft. Retry Upload & publish with the same files.');throw error;}
    if(start.already_published){toast('Your song is already published.');navigate('/workspace?tab=catalog');return;}
    let stage='audio';
    try {
    for (const [kind, bytes] of [['audio',audioData],['cover',coverData]]) { if (!bytes || (kind==='audio'&&start.audio_already_stored===true)) continue;stage=kind; status.textContent = 'Uploading ' + (kind==='cover'?'artwork':kind) + '…'; const r = await fetch(`/api/music/upload/file?id=${start.id}&kind=${kind}`, { method: 'PUT', headers: { 'Content-Type': kind==='audio'?audioMime:coverMime }, body: bytes, credentials: 'same-origin' }); if (!r.ok) { const x = await r.json().catch(()=>({})); throw Error(x.error || 'Upload service returned HTTP '+r.status+'.'); } }
    stage='verification';
    status.textContent = 'Verifying stored files…'; const result=await api('/api/music/upload/finish', 'POST', { id: start.id, gospelConfirmed:data.gospelConfirmed }); toast(result.inspection_simulation?'Inspection simulation — no production song published.':'Your release is published'); navigate('/workspace?tab=catalog');
    } catch(error) {if(start.temporary_review_storage)await api('/api/platform/review-upload/cancel','POST',{id:start.id}).catch(()=>{});if(uploadCode)throw Error((error instanceof TypeError?'The upload connection was interrupted.':error.message)+' Your song and code are preserved. Retry Upload & publish with the original audio and your selected artwork; no new generation is needed.');if(error instanceof TypeError)throw Error('The '+(stage==='cover'?'artwork upload':stage==='audio'?'audio upload':'publication check')+' was interrupted. Your draft is saved. Retry Upload & publish with the same files.');throw error;}
  });
}
async function plans(view, intro='') {
  if(session.prepaid_enabled)return creditsPage(view,new URL(location.href),{...dashboardContext(),session,checkoutDialog:beginCreditPayment});
  if(session.launch?.offer_enabled)return launchPackages(view,{api,e,heading,buttonLink,session,purchaseDialog,currencyDisplay});
  const x = await api('/api/plans');
  if (!view.set(intro + heading('', 'Creator packages', '') + '<p><a href="/external-upload-packages" data-nav>External music upload packages</a></p>'+ `<div class="price-grid">${Object.entries(x.plans).map(([name,p]) => `<article class="price-card ${name === 'growth' ? 'featured' : ''}"><span class="eyebrow">${name === 'growth' ? 'ROOM TO GROW' : name === 'professional' ? 'TAKE THE NEXT STEP' : 'START YOUR STORY'}</span><h3>${e(artistPackageLabel(name))}</h3><div class="price">$${p.usd}<small> / year</small></div>${currencyDisplay.markup('artist_subscription',name)}${artistPackageBenefits(p,e)}<button class="button ${name === 'growth' ? '' : 'secondary'}" data-plan="${name}">${session.artist ? 'Select ' + artistPackageLabel(name) : 'Create Creator account'} ↗</button></article>`).join('')}</div>${currencyDisplay.info()}<p><a href="/how-it-works" data-nav>How it works</a></p>`)) return;
  document.querySelectorAll('[data-plan]').forEach(button => { button.onclick = async () => {
    if(!session.artist)return navigate(artistPackageLink(new URL(location.href),button.dataset.plan));
    const plan=button.dataset.plan;if(!visibleFeatures.checkout&&!visibleFeatures.manual_bank){button.disabled=true;try{const current=await api('/api/artist/subscription');if(current.artist_features_active){toast('Checkout is currently unavailable. Your existing paid Creator package is unchanged.');return;}await api('/api/artist/select-plan','POST',{plan});await refreshSession();toast('Package selection saved. Checkout is currently unavailable; Creator tools require a verified active paid package.');}catch(error){toast(error.message,true);}finally{button.disabled=false;}return;}purchaseDialog('artist_subscription',plan,x.plans[plan].usd*100,new URL(location.href).searchParams.get('ref'));
  }; });
  const entry=new URL(location.href),selected=entry.searchParams.get('product');if(session.artist&&visibleFeatures.checkout&&entry.searchParams.get('checkout_start')==='1'&&['starter','growth','professional'].includes(selected)){entry.searchParams.delete('checkout_start');history.replaceState({},'',entry.pathname+entry.search);purchaseDialog('artist_subscription',selected,x.plans[selected].usd*100,entry.searchParams.get('ref'));}
}
function bankContext(){return {api,e,actionDialog,bindForm,keyFor,clearKey,readFile,refreshSession,navigate,toast,route};}
function purchaseDialog(kind,plan,amountMinor,ref=null){
  if(!visibleFeatures.checkout&&!visibleFeatures.manual_bank)return toast('Purchasing is not currently available. Your existing account and benefits are preserved.');
  let prepared=null;
  actionDialog(`<span class="eyebrow">REVIEW PAYMENT</span><h2>${kind==='launch_generation_pack'?'10 music generations':kind==='artist_subscription'?'Annual Creator package':'One additional generation'}</h2><p>${e(artistPackageLabel(plan))} · ${money(amountMinor)} USD${kind==='artist_subscription'?' / year':''}</p>${currencyDisplay.markup(kind,plan)}<p>${kind==='launch_generation_pack'?'10 complete generations · up to 20 song outputs.':kind==='artist_subscription'?'Renewals begin when your current plan ends.':'One music generation. Active Creator membership required.'}</p>${notice(visibleFeatures.checkout?'Pay securely with Monnify. Access starts after payment is confirmed.':visibleFeatures.manual_bank?'Pay by bank transfer. Your package starts after payment is confirmed.':'Checkout is unavailable. You can save an unpaid purchase record for 30 minutes. No payment or activation occurs.',true)}<form>${ref&&/^[1-9][0-9]{0,15}$/.test(ref)?`<p>Referral added automatically.</p>`:''}<button class="button" type="submit">${visibleFeatures.checkout||visibleFeatures.manual_bank?'Continue to payment':'Save unpaid purchase record'}</button><p class="form-status" role="status"></p></form>`,root=>bindForm(root.querySelector('form'),async b=>{
    if(!prepared){prepared={kind,plan};if(kind==='artist_subscription'&&ref){try{prepared.referral_token=(await api('/api/affiliate/prepare-purchase','POST',{plan,ref})).referral_token;}catch(error){prepared=null;throw error;}}}
    const attribution=root.querySelector('[name="attribution"]');if(attribution)attribution.disabled=true;
    const result=await api('/api/platform/purchases','POST',prepared,{headers:{'Idempotency-Key':keyFor('purchase',prepared)}});clearKey('purchase');$('action-dialog').close();const caps=await api('/api/platform/payments/capabilities');if(caps.enabled&&caps.mode==='live'){reviewCheckout(result.order.id,caps);}else if(visibleFeatures.manual_bank){await openBankPayment(bankContext(),{role:'artist',orderId:result.order.id});}else{toast('Unpaid purchase record saved. No money was charged.');navigate('/workspace?tab=purchases');}
  }));currencyDisplay.paint();
}
async function purchasesPage(view,intro){
  const checkout=new URL(location.href).searchParams.get('checkout');
  if(checkout){
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(checkout)){view.set(heading('YOUR PAYMENT','Check your payment link.','Use the original link. You do not need to pay again.'));return;}
    let status,error;try{status=(await api('/api/platform/payments/checkouts/'+checkout)).checkout;if(status.order_kind===CREDIT_PURCHASE)return creditPaymentReturn(view,new URL(location.href),{...dashboardContext(),session,initialCheckout:status});if(status.status!=='paid'){view.set(heading('YOUR PAYMENT','Checking your payment…','You do not need to pay again.'));status=(await api('/api/platform/payments/checkouts/'+checkout+'/verify','POST',{})).checkout;}}catch(failure){error=failure;}
    if(status?.status!=='paid'){view.set(heading('YOUR PAYMENT',error?.status===404?'Use the account that paid.':'Your payment is not confirmed yet.','Keep your payment reference. You do not need to pay again.')+(error?.status===404?buttonLink('/account?role=artist','Open My account'):'<button class="button" id="artist-return-check">Check payment again</button>'));if($('artist-return-check'))$('artist-return-check').onclick=()=>route(true);return;}
    if(!await refreshSession())throw Error('Your payment is verified. Reconnect to refresh your account; do not pay again.');
  }
  const [x,sub,paymentCaps,checkoutList,refundList,external]=await Promise.all([api('/api/platform/purchases'),api('/api/artist/subscription'),api('/api/platform/payments/capabilities'),api('/api/platform/payments/checkouts'),api('/api/platform/payments/refunds'),api('/api/platform/external-uploads').catch(()=>({active_subscription:null}))]);
  const externalSummary=external.active_subscription?`<section class="panel"><h2>Your external upload package is active</h2><p>${e(external.plans[external.active_subscription.plan].name)} · ${e(external.remaining_uploads)} songs left · ends ${date(external.active_subscription.expires_at)}</p><a class="button" href="/workspace?tab=external" data-nav>Generate an upload code</a></section>`:'';
  const bankList=paymentCaps.manual_bank?.enabled?await api('/api/platform/manual-payments?role=artist'):{payments:[]};
  const refunds=Object.fromEntries(refundList.cases.map(c=>[c.order_id,c]));
  const checkouts=Object.fromEntries(checkoutList.checkouts.filter(c=>c.provider!=='manual_bank_transfer').map(c=>[c.order_id,c]));
  const bankOrders=new Set([...bankList.payments.map(p=>p.artist_order_id),...checkoutList.checkouts.filter(c=>c.provider==='manual_bank_transfer').map(c=>c.order_id)]);
  const state=o=>o.effective_status||o.status;
  if(!view.set(intro+externalSummary+heading('YOUR PURCHASE RECORDS','Every purchase, in view.','Review your products, subscription terms and verified receipts.',buttonLink('/workspace?tab=plans','Review Creator packages',true))+currencyDisplay.info()+notice(paymentCaps.enabled&&paymentCaps.mode==='live'?'Pay securely with Monnify. Access starts after payment is verified.':paymentCaps.manual_bank?.enabled?'Bank transfer is available. Paid services activate only after an administrator verifies receipt.':paymentCaps.enabled?'Sandbox checkout is available for testing. It does not use real money.':'Live checkout is unavailable. Unpaid records do not activate a subscription or add credits.',true)+`<div class="two-column"><section class="panel"><span class="eyebrow">CURRENT STUDIO PACKAGE</span><h2>${sub.owner_unlimited?'Owner — unlimited':sub.subscription?e(sub.plan):sub.promotion?'Free generation':'Free account'}</h2><p>${sub.owner_unlimited?'Permanent access. No Creator package needed.':sub.subscription?'Active until '+date(sub.subscription.expires_at):sub.promotion?'Your free generation includes two publishable tracks. Choose a plan to generate more.':'A verified Studio package is required for Studio generation and its publishing allowance.'}</p>${(sub.upcoming_subscriptions||[]).map(s=>`<p>Upcoming ${e(s.plan)} · ${date(s.starts_at)} to ${date(s.expires_at)}${s.payment_hold?' · Payment review hold':''}</p>`).join('')}</section><section class="panel" data-feature="purchases"><span class="eyebrow">MORE ROOM TO CREATE</span><h2>Your next generation.</h2>${session.prepaid_enabled?'<p>Choose your quantity and review the current unit price before payment.</p>':`<p>Additional generation${sub.additional_generation_usd?' · '+money(sub.additional_generation_usd*100)+' USD':''}. Separate from lyrics credits. No automatic renewal.</p>${currencyDisplay.markup('studio_generation',sub.plan)}`}<button class="button secondary" data-feature="purchases" id="prepare-generation-purchase" ${session.prepaid_enabled||sub.subscription&&!sub.owner_unlimited?'':'disabled'}>${session.prepaid_enabled?'Buy Credits':'Review additional generation'}</button></section></div><div class="draft-grid purchase-grid">${x.orders.length?x.orders.map(o=>`<article class="panel purchase-card"><span class="eyebrow">${o.kind==='recording_month'?'RECORDING STUDIO':o.kind==='prepaid_generation_credits'?'MUSIC CREDITS':o.kind==='launch_generation_pack'?'GENERATION PACK':o.kind==='external_upload_subscription'?'ANNUAL EXTERNAL UPLOAD PACKAGE':o.kind==='artist_subscription'?'ANNUAL CREATOR PACKAGE':'ADDITIONAL STUDIO GENERATION'}</span><h2>${e(o.kind==='recording_month'?'Professional Studio · 1 month':o.kind==='prepaid_generation_credits'?'Music credits':o.kind==='launch_generation_pack'?'Generation Pack':o.kind==='external_upload_subscription'?artistPackageLabel(o.plan):o.plan.charAt(0).toUpperCase()+o.plan.slice(1))} · ${money(o.amount_minor,o.currency)}</h2><span class="badge">${e(state(o)==='pending'?'Unpaid':state(o))}</span><p class="purchase-reference">${e(o.id)}</p><p>${state(o)==='pending'?'Record expires '+new Date(o.expires_at).toLocaleString():o.paid_at?'Verified '+date(o.paid_at):'Created '+date(o.created_at)}</p>${o.receipt_reference?`<p class="purchase-reference">Receipt ${e(o.receipt_reference)}</p>`:''}${refunds[o.id]?`<section class="checkout-summary"><span class="badge">Refund · ${e(refunds[o.id].status.replaceAll('_',' '))}</span><p>${refunds[o.id].benefit_hold?'Product benefits are held while this payment is reviewed.':'Your request is recorded for review.'}</p>${refunds[o.id].review_note?`<p>${e(refunds[o.id].review_note)}</p>`:''}</section>`:o.receipt_reference?`<button class="text-button" data-refund-request="${e(o.id)}">Request refund review</button>`:''}<div class="row-actions">${bankOrders.has(o.id)?'<span class="badge">Existing payment recorded</span>':checkouts[o.id]?checkoutStatusMarkup(checkouts[o.id]):state(o)==='pending'?`${paymentCaps.manual_bank?.enabled?`<button class="button secondary small" data-bank-order="${e(o.id)}">Pay by bank transfer</button>`:''}${paymentCaps.enabled?`<button class="button secondary small" data-feature="checkout" data-review-checkout="${e(o.id)}">${paymentCaps.mode==='live'?'Pay online':'Review sandbox checkout'}</button>`:'<button class="button secondary small" disabled>Checkout unavailable</button>'}<button class="text-button" data-cancel-purchase="${e(o.id)}">Cancel unpaid record</button>`:''}</div></article>`).join(''):empty('Your purchases will appear here.','Review a package to save your first unpaid purchase record.')}</div>`+bankHistory(bankList.payments,e)))return;
  $('prepare-generation-purchase').onclick=()=>session.prepaid_enabled?navigate('/credits'):purchaseDialog('studio_generation',sub.plan,sub.additional_generation_usd*100);
  document.querySelectorAll('[data-refund-request]').forEach(button=>{button.onclick=()=>actionDialog(`<span class="eyebrow">PURCHASE SUPPORT</span><h2>Request a refund review.</h2><p>A full package refund before activation requires no used paid benefits. Used services require verified failure, unused refundable benefits or a legal requirement. Completed generations are not refundable because of taste. Requests are reviewed by the LAE-MUSIC team. Submitting this form does not promise or send a refund. Any refund uses the original payment currency. Submit within seven calendar days of payment or a verified incident; legal, provider-rule and verified-fraud exceptions remain reviewable.</p><form><label>Complaint basis<select name="ground" aria-label="Complaint basis"><option value="voluntary">Ordinary voluntary request</option><option value="service_error">Service incident requiring review</option><option value="legal_requirement">Legal rights</option><option value="provider_rule">Provider rules</option><option value="verified_fraud">Fraud requiring verification</option></select></label><label>Verified incident reference, if supplied by support<input name="incident_id"></label><label>Reason<textarea name="reason" minlength="10" maxlength="1000" required></textarea></label><button class="button" type="submit">Send for review</button><p class="form-status" role="status"></p></form>`,root=>bindForm(root.querySelector('form'),async b=>{const id=button.dataset.refundRequest;await api('/api/platform/purchases/'+id+'/refund','POST',b,{headers:{'Idempotency-Key':keyFor('refund:'+id,b)}});clearKey('refund:'+id);$('action-dialog').close();toast('Refund review requested');route();}));});
  document.querySelectorAll('[data-bank-order]').forEach(b=>b.onclick=()=>openBankPayment(bankContext(),{role:'artist',orderId:b.dataset.bankOrder}).catch(error=>toast(error.message,true)));
  document.querySelectorAll('[data-bank-payment]').forEach(b=>b.onclick=()=>openBankPayment(bankContext(),{role:'artist',paymentId:b.dataset.bankPayment}).catch(error=>toast(error.message,true)));
  document.querySelectorAll('[data-review-checkout]').forEach(button=>{button.onclick=()=>reviewCheckout(button.dataset.reviewCheckout,paymentCaps);});bindCheckoutStatus();
  document.querySelectorAll('[data-cancel-purchase]').forEach(button=>{button.onclick=async()=>{button.disabled=true;const id=button.dataset.cancelPurchase;try{await api('/api/platform/purchases/'+id+'/cancel','POST',{}, {headers:{'Idempotency-Key':keyFor('cancel-purchase:'+id,{id})}});clearKey('cancel-purchase:'+id);toast('Unpaid record cancelled');route();}catch(error){toast(error.message,true);button.disabled=false;}};});
}
function checkoutStatusMarkup(c){
  let url='';try{const u=new URL(c.checkout_url);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['checkout.paystack.com','checkout.flutterwave.com','sdk.monnify.com','checkout.monnify.com','sandbox.sdk.monnify.com'].includes(u.hostname))url=u.href;}catch{}
  const charge=new Intl.NumberFormat(undefined,{style:'currency',currency:c.charge_currency,currencyDisplay:'code'}).format(Number(c.charge_minor)/100);
  return `<section class="checkout-summary"><span class="badge">${c.status==='paid'?(c.mode==='live'?'Payment verified':'Sandbox payment verified'):c.status==='ready'?(c.mode==='live'?'Payment ready':'Sandbox checkout ready'):'Payment verification pending'}</span><p>USD base ${money(c.base_minor,'USD')} · ${c.mode==='live'?'Total':'Sandbox total'} ${e(charge)}</p><p class="purchase-reference">Reference ${e(c.reference)}</p><p>${e(c.notice)}</p><div class="row-actions">${url?`<a data-feature="checkout" class="button secondary small" href="${e(url)}" target="_blank" rel="noopener noreferrer">${c.mode==='live'?'Open payment page':'Open sandbox checkout'} ↗</a>`:''}${c.status!=='paid'?`<button class="button secondary small" data-feature="checkout" data-checkout-verify="${e(c.id)}">${c.mode==='live'?'Check payment':'Check sandbox payment'}</button>`:''}</div></section>`;
}
function bindCheckoutStatus(root=document){root.querySelectorAll('[data-checkout-verify]').forEach(button=>{button.onclick=async()=>{button.disabled=true;try{const x=await api('/api/platform/payments/checkouts/'+button.dataset.checkoutVerify+'/verify','POST',{});if(x.checkout.status==='paid')await refreshSession();toast(x.checkout.status==='paid'?(x.checkout.mode==='live'?'Payment verified. Your purchase is active.':'Sandbox payment verified. No real money was paid.'):'Payment is not confirmed. Keep the same reference.');$('action-dialog').close();route();}catch(error){toast(error.message,true);}finally{button.disabled=false;}};});}
const creditPaymentQuotes=new Map();
async function beginCreditPayment(order,options={}){
 const caps=await api('/api/platform/payments/capabilities');
 if(!caps.enabled||!['live','sandbox'].includes(caps.mode)){if(visibleFeatures.manual_bank)return openBankPayment(bankContext(),{role:'artist',orderId:order.id});throw Error('Payment is temporarily unavailable. You have not been charged.');}
 const providers=caps.providers.filter(p=>p.currencies.includes(options.preferredCurrency));
 const provider=providers.find(p=>p.id==='monnify')||providers[0];
 if(!provider)throw Error('Choose an available payment currency before paying.');
 let saved=creditPaymentQuotes.get(order.id);
 if(!saved||!saved.started&&(new Date(saved.quote.expires_at)<=new Date()||saved.quote.charge_currency!==options.preferredCurrency)){
  const response=await api('/api/platform/payments/quote','POST',{order_id:order.id,provider:provider.id,currency:options.preferredCurrency});saved={quote:response.quote,started:false};creditPaymentQuotes.set(order.id,saved);
 }
 const q=saved.quote;
 if(!Number.isSafeInteger(q.purchase_minor)||q.purchase_minor<=0||!Number.isSafeInteger(q.service_charge_minor)||q.service_charge_minor<0||q.purchase_minor+q.service_charge_minor!==q.total_payable_minor||q.total_payable_minor!==Number(q.charge_minor)||Number(q.base_minor)!==Number(order.amount_minor)||q.charge_currency!==options.preferredCurrency)throw Error('The exact payment total could not be verified. Please try again.');
 if(q.total_payable_minor!==options.expectedTotalMinor){const error=Error('The exchange rate changed. Review the updated total before paying.');error.paymentQuote=q;throw error;}
 if(options.active&&!options.active())return;
 const payload={quote_id:q.id};saved.started=true;
 let result;try{result=await api('/api/platform/checkout','POST',payload,{headers:{'Idempotency-Key':keyFor('checkout:'+q.id,payload)}});}catch(error){if(error instanceof TypeError)throw Error('The payment connection was interrupted. Press I want to pay again to resume the same payment.');throw error;}const c=result.checkout;
 if(options.active&&!options.active())return;
 if(c.status==='paid'){clearKey('checkout:'+q.id);rememberCreditCheckout(c,session.artist.id);navigate('/credits?checkout='+encodeURIComponent(c.id));return;}
 let target;try{target=new URL(c.checkout_url);}catch{}
 const hosts=caps.mode==='live'?(provider.id==='monnify'?['sdk.monnify.com','checkout.monnify.com']:provider.id==='paystack'?['checkout.paystack.com']:['checkout.flutterwave.com']):['sandbox.sdk.monnify.com','checkout.paystack.com','checkout.flutterwave.com'];
 if(c.status!=='ready'||c.mode!==caps.mode||!target||target.protocol!=='https:'||target.username||target.password||target.port||!hosts.includes(target.hostname))throw Error('We could not open checkout. If you paid, check your payment before trying again. Otherwise close this window and choose a package. Reference '+String(c.reference||c.id||order.id)+'.');
 rememberCreditCheckout(c,session.artist.id);window.location.assign(target.href);
}
function reviewCheckout(orderId,caps,{validityDays=null,preferredCurrency=null}={}){
  if(!caps.enabled||!['sandbox','live'].includes(caps.mode))return;
  const live=caps.mode==='live';
  actionDialog(`<span class="eyebrow">${live?'PAYMENT':'SANDBOX CHECKOUT'}</span><h2>Choose how to pay.</h2>${live?'':'<p>Test payment. No real money is requested.</p>'}<form><label>Payment provider<select name="provider" aria-label="Payment provider">${caps.providers.map(p=>`<option value="${e(p.id)}">${e(p.name)}</option>`).join('')}</select></label><label>Charge currency<select name="currency" aria-label="Charge currency"></select></label><button class="button" type="submit">Review exact payment amount</button><p class="form-status" role="status"></p></form>${caps.manual_bank?.enabled?'<button type="button" class="button secondary" id="checkout-manual-bank">Pay by manual bank transfer</button>':''}`,root=>{
   if($('checkout-manual-bank'))$('checkout-manual-bank').onclick=()=>openBankPayment(bankContext(),{role:'artist',orderId});
   const form=root.querySelector('form'),provider=form.elements.provider,currency=form.elements.currency;
   const choices=()=>{const allowed=caps.providers.find(p=>p.id===provider.value)?.currencies||[];currency.replaceChildren(...allowed.map(c=>new Option(c,c)));currency.value=allowed.includes(preferredCurrency)?preferredCurrency:allowed.includes(currencyDisplay.currency)?currencyDisplay.currency:allowed.includes('USD')?'USD':allowed[0]||'';};provider.onchange=choices;choices();
   bindForm(form,async b=>{const x=await api('/api/platform/payments/quote','POST',{order_id:orderId,provider:b.provider,currency:b.currency});const q=x.quote;if(validityDays&&(!Number.isSafeInteger(q.purchase_minor)||!Number.isSafeInteger(q.service_charge_minor)||q.service_charge_minor<0||q.purchase_minor+q.service_charge_minor!==q.total_payable_minor||q.total_payable_minor!==Number(q.charge_minor)))throw Error('The exact payment total could not be verified. Please request a new quote.');
    root.innerHTML=`<h2>Review ${live?'payment':'sandbox payment'}.</h2>${validityDays?'<p>Purchased music credits expire '+e(validityDays)+' days after successful payment. No rollover or automatic renewal.</p>':''}${validityDays?`<dl class="credit-checkout-lines" aria-label="Exact payment total"><div><dt>Credit value · USD</dt><dd>${money(q.base_minor,'USD')}</dd></div>${q.charge_currency!=='USD'?`<div><dt>Credit value · ${e(q.charge_currency)}</dt><dd>${money(q.purchase_minor,q.charge_currency)}</dd></div>`:''}<div><dt>Service charge</dt><dd>${money(q.service_charge_minor,q.charge_currency)}</dd></div><div class="credit-checkout-total"><dt>Total payable · ${e(q.charge_currency)}</dt><dd id="credit-exact-total">${money(q.total_payable_minor,q.charge_currency)}</dd></div></dl>`:`<div class="metrics">${metric('Price in USD',money(q.base_minor,'USD'))}${metric('Amount to pay',money(q.charge_minor,q.charge_currency),q.charge_currency)}</div>`}<p>Pay by ${e(new Date(q.expires_at).toLocaleString())}.</p><form>${live?'':'<label class="check"><input name="sandbox" type="checkbox" required><span>I understand this is a sandbox payment using test funds.</span></label>'}<button class="button" type="submit">${live?'Continue to payment':'Create sandbox checkout'}</button><p class="form-status" role="status"></p></form>`;
    if(validityDays)root.querySelector('[type=submit]').focus({preventScroll:true});bindForm(root.querySelector('form'),async()=>{const payload={quote_id:q.id};const result=await api('/api/platform/checkout','POST',payload,{headers:{'Idempotency-Key':keyFor('checkout:'+q.id,payload)}});clearKey('checkout:'+q.id);if(result.checkout.status==='paid')await refreshSession();root.innerHTML=`<h2>Your ${live?'payment':'sandbox'} reference.</h2>`+checkoutStatusMarkup(result.checkout);bindCheckoutStatus(root);route();});
   });
  });
}
async function financePage(view, intro) {
  const [x,withdrawalPolicy] = await Promise.all([api('/api/platform/finance'),api('/api/platform/financial-policy')]);
  if (!view.set(intro + `<div class="metrics">${metric('AVAILABLE · USD', money(x.balances.USD.available_minor), 'Verified available funds')}${metric('RESERVED · USD', money(x.balances.USD.held_minor), 'Pending or approved requests')}${metric('AVAILABLE · NGN', money(x.balances.NGN.available_minor,'NGN'), 'Separate currency balance')}${metric('HISTORICAL GIFTS', money(x.legacy_gift_kobo,'NGN'), 'Requires reconciliation')}</div>${notice(x.notice, true)}<div class="two-column"><section class="panel" data-feature="payouts"><h2>Request a withdrawal</h2><p>3% withdrawal charge. Requests are reviewed; payment is recorded after bank confirmation.</p><form id="withdraw-form"><label>Currency<select name="currency"><option>USD</option><option>NGN</option></select></label><label>Gross amount<input name="amount" type="number" min="0.01" step="0.01" required></label><p id="withdraw-preview">Fee and net amount appear here.</p><button class="button" type="submit">Reserve funds & submit request</button><p class="form-status" role="status"></p></form></section><section class="panel"><h2>Know where you stand.</h2><p>Streaming play counts are not cash earnings. Royalties require verified revenue and approved allocation rules.</p><p>Pending earnings and reviewed requests are separate from your available funds.</p></section></div><div class="section-heading"><h2>Withdrawal history</h2></div>${table(x.withdrawals,[['id','Reference'],['currency','Currency'],['gross_minor','Gross',(v,r)=>money(v,r.currency)],['fee_minor','Fee',(v,r)=>money(v,r.currency)],['net_minor','Net',(v,r)=>money(v,r.currency)],['status','Status',v=>v==='approved'?'Request approved · not paid':v==='pending'?'Awaiting review':v==='rejected'?'Rejected · reserved funds released':v],['created_at','Requested',date]])}<div class="section-heading"><h2>Your ledger</h2></div>${table(x.history,[['reference','Reference'],['kind','Type'],['currency','Currency'],['amount_minor','Amount',(v,r)=>money(v,r.currency)],['created_at','Date',date]])}`)) return;
  const policyNotice=document.createElement('p');policyNotice.className='notice';policyNotice.textContent=withdrawalPolicy.withdrawals;$('withdraw-form').prepend(policyNotice);
  const form = $('withdraw-form'); form.oninput = () => { const gross = Math.round(Number(form.elements.amount.value) * 100); $('withdraw-preview').textContent = `Fee ${money(Math.round(gross * .03),form.elements.currency.value)} · Net ${money(gross-Math.round(gross*.03),form.elements.currency.value)}`; };
  bindForm(form, async b => { const data = { currency: b.currency, amount_minor: Math.round(Number(b.amount) * 100) }; await api('/api/platform/withdrawals', 'POST', data, { headers: { 'Idempotency-Key': keyFor('withdraw',data) } }); clearKey('withdraw'); toast('Withdrawal request recorded. No funds have been sent.'); route(); });
}
async function studioReleases(view, intro='') {
  if(!requireAccount(view))return;
  const [result,releaseSubscription]=await Promise.all([api('/api/platform/studio/releases'),api('/api/artist/subscription')]);
  const stateLabel={queued:'Waiting to save',copying:'Saving your audio',ready:'Private draft',failed:'Needs attention',published:'Published'};
  const failureMessage={file_too_large:'This file exceeds the supported size.',unsupported_audio:'The provider file is not a supported MP3 or M4A.',media_host_unapproved:'This media source needs verification before it can be copied.',copy_failed:'Your audio could not be saved. Your generation is safe; retry the import when the service is available.'};
  if(!view.set(intro+heading('','Studio drafts','')+(!result.imports_available?notice('New imports are currently unavailable. Your existing drafts remain here; no new generation is requested.',true):'')+`<div class="draft-grid">${result.releases.length?result.releases.map(r=>`<article class="panel draft-card"><div class="draft-top">${image(r.track_id&&r.catalog_status!=='removed'?art(r.track_id):r.cover_mime?'/api/platform/studio/releases/'+r.id+'/artwork':'/web/artwork.svg','','Artwork for '+r.title)}<div><span class="eyebrow">${e(r.genre)}</span><h2>${e(r.title)}</h2><span class="badge">${r.catalog_status==='removed'?'Unpublished':stateLabel[r.status]||e(r.status)}</span></div></div><p>${e(r.description||'An original sound, ready for its next chapter.')}</p>${['queued','copying'].includes(r.status)?'<div class="progress" role="progressbar" aria-label="Saving audio"></div><p>This page updates while your audio is being saved. You can leave and return later.</p>':''}${r.status==='failed'?notice(failureMessage[r.failure_code]||failureMessage.copy_failed,true):''}${(r.warnings||[]).map(message=>notice(message)).join('')}<div class="row-actions">${r.status==='ready'||r.status==='published'?`<button class="button secondary small" data-release-preview="${e(r.id)}">Preview saved audio</button><a class="button secondary small" href="/api/platform/studio/releases/${e(r.id)}/download" download>Download saved audio ↓</a>`:''}${r.status!=='published'&&releaseSubscription.artist_features_active?`<button class="button secondary small" data-release-edit="${e(r.id)}">Edit details</button>`:''}${r.status==='failed'&&releaseSubscription.artist_features_active?`<button class="button secondary small" data-feature="imports" data-release-retry="${e(r.id)}" ${result.imports_available?'':'disabled'}>Retry saving audio</button>`:''}${r.status==='ready'?`<button class="button small" data-release-publish="${e(r.id)}" ${releaseSubscription.artist_features_active&&!releaseSubscription.agreement_required?'':'hidden'}>Publish release ↗</button>`:''}${r.track_id&&r.catalog_status!=='removed'?buttonLink('/discover?track='+r.track_id,'View public release ↗',true):''}</div><div id="release-audio-${e(r.id)}"></div><small class="muted">Saved ${date(r.created_at)} · A generation is never requested again when importing or publishing.</small></article>`).join(''):empty('Your next release starts in the studio.','Choose a completed song in your generation history and save it as a private release.',buttonLink('/studio','Open your music studio'))}</div>`))return;
  document.querySelectorAll('[data-release-preview]').forEach(button=>{button.onclick=async()=>{button.disabled=true;try{const x=await api('/api/platform/studio/releases/'+button.dataset.releasePreview+'/audio');if(!view.active())return;const box=$('release-audio-'+button.dataset.releasePreview);box.replaceChildren();const audio=document.createElement('audio');audio.controls=true;audio.preload='metadata';audio.src=x.url;audio.addEventListener('play',()=>document.getElementById('audio').pause());audio.addEventListener('error',()=>toast('The saved audio is temporarily unavailable.',true));const link=document.createElement('a');link.href=x.url;link.className='inline-link';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open your audio download ↗';box.append(audio,link);}catch(error){toast(error.message,true);}finally{button.disabled=false;}};});
  document.querySelectorAll('[data-release-retry]').forEach(button=>{button.onclick=async()=>{button.disabled=true;try{await api('/api/platform/studio/releases/'+button.dataset.releaseRetry+'/retry','POST',{});toast('Your audio import has been queued. No new generation was requested.');route();}catch(error){toast(error.message,true);button.disabled=false;}};});
  document.querySelectorAll('[data-release-edit]').forEach(button=>{button.onclick=()=>{const r=result.releases.find(x=>String(x.id)===button.dataset.releaseEdit);actionDialog(`<h2>Shape your release.</h2><form><label>Song title<input name="title" value="${e(r.title)}" minlength="2" maxlength="140" required></label><label>Genre<input name="genre" value="${e(r.genre)}" maxlength="60" required></label><label>About the song<textarea name="description" maxlength="800">${e(r.description)}</textarea></label><button class="button" type="submit">Save draft details</button><p class="form-status" role="status"></p></form>`,root=>bindForm(root.querySelector('form'),async b=>{await api('/api/platform/studio/releases/'+r.id+'/edit','POST',b);$('action-dialog').close();toast('Draft updated');route();}));};});
  document.querySelectorAll('[data-release-publish]').forEach(button=>{button.onclick=()=>{const r=result.releases.find(x=>String(x.id)===button.dataset.releasePublish);actionDialog(`<span class="eyebrow">YOUR NEXT RELEASE</span><h2>Publish “${e(r.title)}”?</h2><p>The song will become publicly streamable and use one slot in your current Creator package. Your generation allowance will not be charged again.</p><form><label class="check"><input name="rights" type="checkbox" required><span>I confirm this is Gospel music and I have permission to distribute this audio and artwork.</span></label><button class="button" type="submit">Publish this release</button><p class="form-status" role="status"></p></form>`,root=>bindForm(root.querySelector('form'),async()=>{await api('/api/platform/studio/releases/'+r.id+'/publish','POST',{gospelConfirmed:true,rightsConfirmed:true},{headers:{'Idempotency-Key':keyFor('publish:'+r.id,{id:r.id})}});clearKey('publish:'+r.id);$('action-dialog').close();toast('Your release is published');route();}));};});
  if(result.releases.some(r=>['queued','copying'].includes(r.status)))setTimeout(()=>{if(view.active())route();},8000);
}
function saveStudioRelease(taskId,song) {
  const genre=$('lyrics-studio-form')?.elements.genre.value||'';
  actionDialog(`<span class="eyebrow">A HOME FOR YOUR SOUND</span><h2>Save a private release.</h2><p>Copy this completed song into your LAE-MUSIC storage. It stays private until you choose to publish.</p><form><label>Song title<input name="title" value="${e(song.title)}" minlength="2" maxlength="140" required></label><label>Genre<input name="genre" value="${e(genre)}" maxlength="60" required placeholder="Highlife, Afrobeats, Amapiano…"></label><label>About this song<textarea name="description" maxlength="800"></textarea></label><label class="check"><input name="rights" type="checkbox" required><span>I have permission to release this song and its artwork.</span></label><button class="button" type="submit">Save private release</button><p class="form-status" role="status"></p></form>`,root=>bindForm(root.querySelector('form'),async b=>{const data={task_id:taskId,clip_id:song.clip_id,title:b.title,genre:b.genre,description:b.description,rightsConfirmed:true};await api('/api/platform/studio/releases','POST',data,{headers:{'Idempotency-Key':keyFor('release:'+taskId+':'+song.clip_id,data)}});clearKey('release:'+taskId+':'+song.clip_id);$('action-dialog').close();toast('Your private release is being saved');navigate('/workspace?tab=releases');}));
}
async function studio(view) {
  const ownerEntry=new URL(location.href).searchParams.get('owner')==='1';
  if(ownerEntry && session.admin_user?.role!=='owner'){
    if(!sessionVerified)return sessionUnavailable(view);
    if(session.admin){view.set(heading('OWNER STUDIO ACCESS','An owner sign-in is required.','Your current administrator role cannot use owner-funded studio testing.')+buttonLink('/admin/console','Open administration',true));return;}
    return adminSignIn(view,{api,heading,notice,bindForm,refreshSession,route:()=>navigate('/studio')},{studio:true});
  }
  if(session.admin_user?.role==='owner'&&new URL(location.href).searchParams.get('artist')!=='1'&&(await api('/api/platform/capabilities')).description_studio)return ownerDescriptionStudio(view,{api,keyFor,clearKey,adminId:session.admin_user.id||'owner',toast,hasArtist:!!session.artist});
  const studioTab=new URL(location.href).searchParams.get('tab')||'music';
  if(!session.artist&&!session.listener&&studioTab==='music')return guestStudio(view,{navigate,toast});
  if (!requireAccount(view)) return;
  if(studioTab==='music')receiveGuestSong(session.artist.id);
  // A signed-in prepaid Creator can compose before buying. Payment,
  // agreement and generation permissions remain enforced by the server.
  const prepaidStudio=session.prepaid_enabled===true;
  const subscription=prepaidStudio?await api('/api/artist/subscription'):null;
  if(!prepaidStudio&&!await requireArtistPackage(view))return;
  const agreement=subscription?.agreement_required?await api('/api/artist/agreement'):null;
  if(!view.active())return;
  const [allowance, capabilities, history, wallet, lyricsHistory, voiceProfile, styleCatalog, dnaCatalogue] = await Promise.all([api('/api/artist/studio-allowance'), api('/api/platform/capabilities'), api('/api/artist/studio-history'), api('/api/generation/wallet'), api('/api/generation/history').catch(()=>({records:[],unavailable:true})),api('/api/voice/profile').catch(()=>({status:'unavailable',hasVoice:false})),api('/api/platform/studio/catalog'),api('/api/platform/studio/dna/catalog')]);
  const studioOptions=(items,neutral="Neutral — follow my description")=>`<option value="">${e(neutral)}</option>`+items.filter(x=>x.value!=="none").map(x=>`<option value="${e(x.value)}">${e(x.label)}</option>`).join('');
  if(!view.set(studioMarkup({e,allowance,capabilities:{...capabilities,prepaid_enabled:session.prepaid_enabled},wallet,history,dnaCatalogue,voiceProfile})))return;
  const form = $('lyrics-studio-form'), musicForm=$('studio-form');

  if(agreement){
    const terms=document.createElement('section');
    terms.className='panel';
    terms.innerHTML=`<details><summary>Read the Music Creator Agreement</summary>${agreementMarkup(agreement,e)}</details>
      <label class="check"><input id="studio-agreement" type="checkbox"><span>I have read and accept the Music Creator Agreement.</span></label>
      <p role="status" class="form-status">Accept once before generating music or lyrics.</p>`;
    $('studio-workshop').prepend(terms);
    const consent=$('studio-agreement');
    consent.onchange=async()=>{
      if(!consent.checked||consent.disabled)return;
      consent.disabled=true;
      const message=terms.querySelector('p[role=status]');
      try{
        await verifyStudioSession();
        if(!view.active())return;
        await api('/api/platform/membership/agreement','POST',{accepted:true,version:agreement.version,content_hash:agreement.content_hash});
        terms.remove();
        toast('Creator agreement accepted.');
      }catch(error){
        consent.checked=false;consent.disabled=false;message.textContent=error.message;
      }
    };
  }
  const checkAgreement=()=>{
    const consent=$('studio-agreement');
    if(!consent)return;
    consent.scrollIntoView({block:'center'});
    consent.focus({preventScroll:true});
    throw Error(consent.disabled?'Please wait for your agreement to be saved.':'Review and accept the Music Creator Agreement above before generating.');
  };
  const voiceReady=voiceProfile.hasVoice===true&&voiceProfile.status==='ready';
  const customVoiceOption=form.elements.voice.querySelector('option[value="custom"]');if(customVoiceOption&&!voiceReady)customVoiceOption.remove();
  musicForm.elements.useVoice.closest('label').hidden=true;
  const voiceTools=capabilities.voice_upload_available===true||capabilities.voice_upload_verified===true;
  $('studio-voice').hidden=false;


  const studioArtistId=String(session.artist.id);
  const updateMusicLength=()=>{if(musicForm.elements.generationMode?.value==='instrumental')return;const lyrics=musicForm.elements.lyrics.value,seconds=parseFloat(musicForm.elements.duration.value)*60,chars=Math.min(5000,seconds/60*900),maxWords=Math.max(15,Math.floor((seconds-12)/60*100)),words=lyrics.replace(/\[[^\]\n]*\]/g,' ').trim().split(/\s+/u).filter(Boolean).length;const box=$('music-length-status');box.textContent=lyrics.length+' / '+chars+' characters · '+words+' / '+maxWords+' suggested sung words.';box.classList.toggle('error',lyrics.length>chars||words>maxWords);};
  musicForm.addEventListener('input',updateMusicLength);musicForm.addEventListener('change',updateMusicLength);updateMusicLength();
  const verifyStudioSession=async()=>{
    if(!await refreshSession())throw Error('Your connection could not be verified. Your draft is saved; retry when online.');
    if(String(session.artist?.id)!==studioArtistId)throw Error('Your Creator session has expired or changed. Your draft is saved in this browser. Sign in to the same Creator account and reopen the studio.');
  };
  let lastActivity=Date.now();
  const activity=()=>{lastActivity=Date.now();};
  for(const event of ['input','pointerdown','keydown'])$('studio-workshop').addEventListener(event,activity,{passive:true});
  const sessionPulse=setInterval(()=>{
    if(!view.active()){clearInterval(sessionPulse);return;}
    if(document.visibilityState==='visible'&&Date.now()-lastActivity<5*60*1000)void refreshSession();
  },2*60*1000);

  const lyricsOutput=$('lyrics-output'), styleOutput=$('style-output');
  const workflow=bindStudioWorkflow({form:$('studio-workshop'),lyricsForm:form,musicForm,artistId:session.artist.id,voiceProfile,api,active:()=>view.active(),toast,storageReady:capabilities.voice_upload_available===true||capabilities.voice_upload_verified===true});
  let savedStudioDraft=null;
  try {savedStudioDraft=JSON.parse(localStorage.getItem('lae_studio_draft:' + session.artist.id));}catch{}
  const profileItems=()=>styleCatalog[form.elements.musicFamily.value] || [];
  const updateProfiles=(preferred='')=>{
    const choices=profileItems().filter(x=>!form.elements.musicCountry.value||x.country===form.elements.musicCountry.value);
    form.elements.musicProfile.innerHTML=studioOptions(choices.map(x=>({value:x.id,label:x.name})));
    if(choices.some(x=>x.id===preferred))form.elements.musicProfile.value=preferred;
    const chosen=choices.find(x=>x.id===form.elements.musicProfile.value);
    $('active-music-style').textContent=chosen?'Active: '+chosen.country+' · '+chosen.name:'No profile selected — your description sets the musical direction.';
  };
  const updateCountries=(country='',profile='')=>{
    const countries=[...new Set([...styleCatalog.gospel].map(x=>x.country))];
    form.elements.musicCountry.innerHTML=studioOptions(countries.map(value=>({value,label:value})));
    if(countries.includes(country))form.elements.musicCountry.value=country;
    updateProfiles(profile);
  };
  if(savedStudioDraft?.musicFamily==='gospel')form.elements.musicFamily.value=savedStudioDraft.musicFamily;
  updateCountries(savedStudioDraft?.musicCountry,savedStudioDraft?.musicProfile);
  form.elements.musicFamily.addEventListener('change',()=>{updateCountries(form.elements.musicCountry.value);form.dispatchEvent(new Event('input'));});
  form.elements.musicCountry.addEventListener('change',()=>{updateProfiles();form.dispatchEvent(new Event('input'));});
  form.elements.musicProfile.addEventListener('change',()=>updateProfiles(form.elements.musicProfile.value));
  try { const draft = JSON.parse(localStorage.getItem('lae_studio_draft:' + session.artist.id)); if (draft) for (const name of ['title','idea','nativeLyrics','genre','language','voice','duration','beat','nativeLanguage','extraLanguage','lyricsType']) if (typeof draft[name] === 'string' && (name!=='lyricsModel'||['','gpt-6.1-sol','gpt-6-astra'].includes(draft[name]))) form.elements[name].value = draft[name]; } catch {}
  if(savedStudioDraft){lyricsOutput.value=savedStudioDraft.lyrics||'';styleOutput.value=savedStudioDraft.style||'';}
  bindMusicDNA(form,savedStudioDraft,dnaCatalogue);
  const compact=bindStudioInterface({prepaidStudio,root:$('studio-workshop'),artistId:session.artist.id,voiceProfile,musicForm,lyricsForm:form,lyricsHistory,e,openGeneration:id=>showGeneration(id,view,capabilities.studio_release_import===true)});
  form.addEventListener('input', () => { if(form.dataset.descriptionMode==='true')return;try { const b = formData(form); delete b.rights;delete b.mood;if(form.elements.musicDnaLanguages)b.musicDnaLanguages=Array.from(form.elements.musicDnaLanguages.selectedOptions,o=>o.value); b.uploadCode=$('studio-upload-code').value;b.lyrics=lyricsOutput.value;b.style=styleOutput.value; localStorage.setItem('lae_studio_draft:' + session.artist.id, JSON.stringify(b)); } catch {} });
  const renderLyricsLibrary = () => {
    const box=$('lyrics-library'); if(!box || !view.active()) return;
    box.innerHTML=lyricsHistory.unavailable ? '<p>Lyrics history could not be loaded. Your saved drafts are preserved; reload to try again.</p>' : lyricsHistory.records.length ? lyricsHistory.records.map((x,i)=>`<article class="generation"><strong>${e(x.title)}</strong><p>${date(x.created_at)}</p><button class="button secondary small" type="button" data-lyrics-draft="${i}">Review saved lyrics</button></article>`).join('') : '<p>Your completed lyrics will appear here.</p>';
    box.querySelectorAll('[data-lyrics-draft]').forEach(button=>{button.onclick=()=>{
      const draft=lyricsHistory.records[Number(button.dataset.lyricsDraft)];
      actionDialog(`<span class="eyebrow">YOUR PRIVATE LYRICS</span><h2>${e(draft.title)}</h2><label for="saved-lyrics-text">Saved lyrics</label><textarea id="saved-lyrics-text" readonly rows="10">${e(draft.lyrics)}</textarea><label for="saved-lyrics-style">Saved music style</label><textarea id="saved-lyrics-style" readonly>${e(draft.detailed_style||draft.style)}</textarea><p>Using this draft replaces the current title, lyrics and style. It does not start music generation or spend credits.</p><button class="button" type="button" id="use-lyrics-draft">Use this draft</button>`,()=>{
        $('use-lyrics-draft').onclick=()=>{if(!view.active())return;form.elements.title.value=draft.title||'';lyricsOutput.value=draft.lyrics||'';styleOutput.value=draft.style||'';workflow.setUploadCode(null,draft.title);form.dispatchEvent(new CustomEvent('description-restored',{detail:draft}));form.dispatchEvent(new Event('input'));$('action-dialog').close();compact.open('lyrics');compact.outputs();toast('Saved lyrics restored. No credit spent.');};
      });
    };});
  };
  renderLyricsLibrary();
  form.onsubmit=async event=>{
    event.preventDefault();
    const b=formData(form);if(form.elements.musicDnaLanguages)b.musicDnaLanguages=Array.from(form.elements.musicDnaLanguages.selectedOptions,o=>o.value);
    const button = $('generate-lyrics'), status = form.querySelector('.form-status'); let balanceVerified=false; button.disabled = true; status.classList.remove('error'); status.textContent = 'Writing your first draft…';
    try { checkAgreement(); const payload = lyricsRequest(b); await verifyStudioSession(); const x = await api('/api/music/lyrics-generate', 'POST', payload, { headers: { 'Idempotency-Key': keyFor('lyrics:' + session.artist.id,payload) } }); if (!view.active()) return; form.elements.title.value = x.title; lyricsOutput.value = x.lyrics; styleOutput.value = x.style;  form.dispatchEvent(new Event('input')); status.textContent = x.inspection_simulation?'Inspection simulation — no provider call or real credit spent.':'Lyrics and style are ready. Review, copy or transfer them.'; clearKey('lyrics:' + session.artist.id); }
    catch (error) { if(error.status===502)clearKey('lyrics:' + session.artist.id); status.textContent = error.message; status.classList.add('error'); }
    finally {
      const [balance,saved]=await Promise.allSettled([api('/api/generation/wallet'),api('/api/generation/history')]);
      if(view.active()) {
        if(balance.status==='fulfilled' && (balance.value.unlimited===true||Number.isSafeInteger(balance.value.credits))) { wallet.credits=balance.value.credits;wallet.unlimited=balance.value.unlimited===true; balanceVerified=true; $('studio-lyrics-balance').textContent=(wallet.unlimited?'Unlimited':wallet.credits)+' lyrics credits'; }
        if(saved.status==='fulfilled') { lyricsHistory.records=saved.value.records; lyricsHistory.unavailable=false; renderLyricsLibrary(); }
        button.disabled=!balanceVerified || !capabilities.lyrics_configured || (!wallet.unlimited&&wallet.credits<1);
        if(!balanceVerified)status.textContent+=' Reload the studio to verify your credit balance before another request.';
      }
    }
  };
  bindForm(musicForm, async b => {
    checkAgreement();
    if(prepaidStudio&&b.generationMode!=='instrumental'&&!b.title.trim()){
      b.title=b.lyrics.replace(/\[[^\]]*\]/g,'').trim().split(/\r?\n/)[0].trim().slice(0,80);
      if(b.title.length<2)b.title='My song';
      musicForm.elements.title.value=b.title;
      musicForm.dispatchEvent(new Event('input'));
    }
    await verifyStudioSession();
    if(b.generationMode!=='instrumental'&&['male','female'].includes(b.voice))b.style=b.style+'\nLead vocals: generic '+b.voice+' voice.';
    const payload = musicRequest(b,voiceProfile);
    const scope = 'music:' + session.artist.id;
    let x; try { x = await api('/api/music/sonic/create', 'POST', payload, { headers: { 'Idempotency-Key': keyFor(scope,payload) } }); } catch(error) { if(error.status===502)clearKey(scope); throw error; } if(x.status==='failed'){clearKey(scope);throw Error(x.error||'This generation failed. Its credit has been released. You may prepare a new request.');}
    if (!view.active()) return; compact.addGeneration(x.task_id,x.status);compact.open('music');toast(x.inspection_simulation?'Inspection simulation — no paid generation.':'Your generation is processing'); await showGeneration(x.task_id, view, capabilities.studio_release_import===true);
    await refreshMusicAllowance();
    // The key is retained for retries; use an edited brief or explicit New generation after completion.
  });

  // A queued song can reserve the last generation. Only the server can confirm
  // that it has become available again. Never resubmit a song from a balance check.
  const generateMusic=musicForm.querySelector('button[type=submit]');
  const availability=document.createElement('p'), recheck=document.createElement('button');
  availability.id='music-generation-availability';
  availability.className='studio-status';
  availability.setAttribute('role','status');
  generateMusic.setAttribute('aria-describedby',availability.id);
  recheck.type='button';
  recheck.className='button secondary small';
  recheck.textContent='Check music balance';
  generateMusic.after(availability,recheck);
  const buyCredits=prepaidStudio?$('studio-panel-music').querySelector('a[href="/credits"]'):null;
  const purchaseHere=buyCredits?.cloneNode(true);
  if(purchaseHere){
    // Keep the purchase next to the action it unlocks when the balance is low.
    purchaseHere.className='button';
    purchaseHere.textContent='Buy credits and return to this song';
    purchaseHere.id='studio-top-up';
    availability.after(purchaseHere);
  }
  let musicBalance=allowance, submittingMusic=false, balanceRead=0;
  function syncGenerateMusic(){
    const enabled=musicBalance?.active && (musicBalance.unlimited || musicBalance.remaining_generations>0);
    const configured=capabilities.music_provider_configured;
    generateMusic.disabled=submittingMusic || !enabled || !configured;
    availability.textContent=!configured?'Music generation is temporarily unavailable.'
      : !musicBalance?'Could not verify your music balance. Check again before generating.'
      : enabled?''
      : session.prepaid_enabled?'You need 25 available music credits. If a song is queued, check its status below before starting another.'
      : 'No music generations are available. Check the status of any queued song below.';
    availability.hidden=!availability.textContent;
    if(buyCredits)purchaseHere.hidden=!!enabled||!configured||!musicBalance;
    recheck.hidden=!!enabled || !configured || submittingMusic;
  }
  async function refreshMusicAllowance(){
    const read=++balanceRead;
    recheck.disabled=true;
    const fresh=await api('/api/artist/studio-allowance').catch(()=>null);
    if(!view.active() || read!==balanceRead)return;
    recheck.disabled=false;
    musicBalance=String(session.artist?.id)===studioArtistId ? fresh : null;
    if(musicBalance){
      const quantity=fresh.remaining_generations;
      const credits=session.prepaid_enabled?(fresh.prepaid?.available??quantity*25)+' credits · ':'';
      $('studio-music-balance').textContent=fresh.unlimited?'Unlimited generations':credits+quantity+(quantity===1?' generation':' generations');
    }
    syncGenerateMusic();
  }
  function recheckIfBlocked(){
    if(generateMusic.disabled && !submittingMusic && capabilities.music_provider_configured)void refreshMusicAllowance();
  }
  recheck.onclick=recheckIfBlocked;
  musicForm.elements.rights.addEventListener('change',()=>{
    if(musicForm.elements.rights.checked)recheckIfBlocked();
  });
  $('generation-result').addEventListener('studio-generation-settled',recheckIfBlocked);
  syncGenerateMusic();
  const submitMusic=musicForm.onsubmit;
  musicForm.onsubmit=async event=>{
    if(generateMusic.disabled){event.preventDefault();return;}
    submittingMusic=true;
    try{await submitMusic(event);}
    finally{submittingMusic=false;if(view.active())syncGenerateMusic();}
  };
  document.querySelectorAll('[data-generation]').forEach(button => { button.onclick = () => {compact.open('music');return showGeneration(button.dataset.generation, view, capabilities.studio_release_import===true);}; });
  if(capabilities.music_provider_configured && new URL(location.href).searchParams.get('create')!=='new'){
    let last;try{last=localStorage.getItem('lae_last_generation:'+session.artist.id);}catch{}
    const owned=history.generations.find(g=>g.generation_reference===last)||history.generations.find(g=>g.funding_source==='recorded'&&g.status!=='failed');
    if(owned)await showGeneration(owned.generation_reference,view,capabilities.studio_release_import===true);
  }
}
async function showGeneration(id, view, canSaveRelease=false) {
  if (!view.active()) return;
  try{localStorage.setItem('lae_last_generation:'+session.artist.id,id);}catch{}
  const studioUrl=new URL(location.href);if(studioUrl.searchParams.has('create')){studioUrl.searchParams.delete('create');window.history.replaceState({},'',studioUrl.pathname+studioUrl.search+studioUrl.hash);}
  const box = $('generation-result'); box.hidden = false; box.innerHTML = `<h2>Music generation</h2><p class="studio-status">${e(id)}</p><div class="progress" role="progressbar" aria-label="Music generation in progress"></div><p id="generation-status">Checking your generation…</p><div id="generation-songs"></div>${canSaveRelease?'':''}<button id="generation-refresh" class="button secondary">Check again</button>`; box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block:'nearest' });
  const version = id + ':' + Date.now(); box.dataset.generation = version;
  let timer, failures=0;
  const current = () => view.active() && box.dataset.generation===version;
  const schedule = delay => { timer=setTimeout(()=>{if(current())check();},delay); };
  const check = async () => {
    const button = $('generation-refresh'); if (!button || !current() || button.disabled) return;
    clearTimeout(timer);
    button.disabled = true;
    try {
      const x = await api('/api/music/sonic/status?id=' + encodeURIComponent(id)); if (!view.active() || box.dataset.generation!==version) return;
      failures=0;
      const historyButton=[...document.querySelectorAll('#studio-history [data-generation]')].find(b=>b.dataset.generation===id);
      const label=historyButton?.closest('article')?.querySelector('small');
      if(label)label.textContent=x.status==='verification_required'?'Needs review':x.status;
      $('generation-status').textContent = (x.inspection_simulation?'Inspection simulation — synthetic audio; no paid provider call. ':'')+(x.error || ({ pending:'Queued with the music provider.',running:'Creating your music. This may take a few minutes.',succeeded:'Your music is ready.',failed:'Generation failed. Your included generation has been released.',verification_required:'Provider acceptance is unresolved. Contact support with this reference. Please do not submit another request.' }[x.status] || x.status));
      const terminal = ['succeeded','failed','verification_required'].includes(x.status); box.querySelector('.progress').hidden = terminal;
      if(x.status==='failed'||x.status==='succeeded')box.dispatchEvent(new Event('studio-generation-settled'));
      if (x.songs?.length) {
        $('generation-songs').innerHTML = x.songs.map((s,index)=>`<article class="generation song-result"><img class="song-result-art" src="${e(s.image_url||'/web/artwork.svg')}" alt="${e(s.title)} cover artwork" loading="lazy"><strong>${e(s.title)}</strong><audio controls preload="none" src="${e(s.audio_url)}"></audio><div class="row-actions"><a class="button secondary small" href="/api/music/sonic/output?task=${encodeURIComponent(id)}&clip=${encodeURIComponent(s.clip_id)}&kind=audio" download>Download my MP3 ↓</a>${s.image_url?`<a class="button secondary small" href="/api/music/sonic/output?task=${encodeURIComponent(id)}&clip=${encodeURIComponent(s.clip_id)}&kind=art" download>Download artwork ↓</a>`:''}<button class="button secondary small" data-song-code="${index}" hidden>Retry upload code</button><p data-song-code-status="${index}" role="status"></p><button class="button small" data-feature="imports" data-save-release="${index}" ${canSaveRelease?'':'disabled aria-describedby="release-storage-status"'}>Save as a private release</button></div></article>`).join('');
        hideInactiveFeatures(box,visibleFeatures);
        box.querySelectorAll('.song-result-art').forEach(img=>{img.onerror=()=>{img.onerror=null;img.src='/web/artwork.svg';};});
        box.querySelectorAll('[data-song-code]').forEach(button=>{
          let preparing=false;
          const current=()=>view.active()&&box.dataset.generation===version&&button.isConnected;
          button.onclick=async()=>{
            if(preparing||!current())return;preparing=true;button.disabled=true;button.hidden=true;
            const status=box.querySelector('[data-song-code-status="'+button.dataset.songCode+'"]');
            status.textContent='Your song is ready. Preparing its one-use upload code…';
            try{
              const song=x.songs[Number(button.dataset.songCode)];
              const code=await api('/api/music/sonic/upload-code','POST',{task_id:x.task_id,clip_id:song.clip_id});
              if(!current())return;
              if(!/^[A-F0-9]{36}$/.test(code.uploadCode||''))throw Error('The upload code could not be verified.');
              status.replaceChildren();
              $('studio-workshop')?.dispatchEvent(new CustomEvent('studio-upload-code-ready',{detail:code}));
              const field=document.createElement('input');field.readOnly=true;field.value=code.uploadCode;field.setAttribute('aria-label','Upload code for '+code.title);
              const copy=document.createElement('button');copy.type='button';copy.className='button secondary small';copy.textContent='Copy upload code';
              copy.onclick=async()=>{try{await navigator.clipboard.writeText(code.uploadCode);toast('Upload code copied');}catch{field.focus();field.select();}};
              const upload=document.createElement('a');upload.href='/workspace?tab=upload';upload.dataset.nav='';upload.className='button secondary small';upload.textContent='Upload this song ↗';
              upload.onclick=()=>{try{const draft=JSON.parse(localStorage.getItem('lae_studio_draft:'+session.artist.id)||'{}');draft.uploadCode=code.uploadCode;draft.title=code.title;localStorage.setItem('lae_studio_draft:'+session.artist.id,JSON.stringify(draft));}catch{toast('Copy this code and keep the original song title for upload.',true);}};
              status.append(document.createTextNode((code.inspection_simulation?'Inspection simulation — sample code, unusable in production. ':'')+'One-use code for '+code.title+'. Use the original recording with this code. Your account access and publishing allowance apply. Preparing this code uses no extra generation.'),field,copy,upload);
            }catch(error){if(current()){status.textContent='Your song is preserved. '+error.message+' Retry only the code; do not generate the song again.';button.hidden=false;}}
            finally{preparing=false;if(current())button.disabled=false;}
          };
          if(x.status==='succeeded')void button.onclick();
        });
        box.querySelectorAll('[data-save-release]').forEach(button=>{button.onclick=()=>saveStudioRelease(x.task_id,x.songs[Number(button.dataset.saveRelease)]);});

      }
      if (['succeeded','failed'].includes(x.status) && !box.querySelector('#new-generation')) { const b=document.createElement('button');b.id='new-generation';b.className='button';b.textContent='Prepare a new generation';b.onclick=()=>{clearKey('music:'+session.artist.id);navigate('/studio?create=new');};box.append(b); }
      if (!terminal) schedule(10000);
    } catch(error){
      if(!current())return;
      const retryable=!error.status || error.status>=500 || error.status===429 || error.status===408;
      if(retryable && ++failures<=4){
        $('generation-status').textContent='Unable to check your song. Checking again automatically. Please do not submit it again.';
        schedule(Math.min(60000,10000*2**(failures-1)));
      }else $('generation-status').textContent=retryable?'Unable to check your song. Use Check again to check this request without spending more credits.':error.message;
    }
    finally {button.disabled=false;}
  };
  $('generation-refresh').onclick=check; await check();
}
async function partnerPracticePage(view){
 const data=await api('/api/platform/partners/practice');
 if(!view.set(heading('AFFILIATE PRACTICE','Test the sales flow.','Demo records stay separate from your real sales and earnings.',buttonLink('/partners','Back to real dashboard',true))+notice(data.disclosure,true)+`<section class="panel"><h2>Record a demo product sale</h2><form id="partner-practice-form"><label>Creator product<select name="plan">${data.products.map(p=>`<option value="${e(p.plan)}">${e(p.plan)} · ${money(p.base_minor)} · ${p.percent}% direct commission</option>`).join('')}</select></label><label>Demo transaction reference<input name="reference" required minlength="10" maxlength="80" value="practice-${crypto.randomUUID()}"></label><label class="check"><input type="checkbox" name="confirm_demo" required><span>I understand this records a demonstration, with no real payment or withdrawable money.</span></label><button class="button" type="submit">Record demo sale</button><p class="form-status" role="status"></p></form></section><section class="panel"><h2>Your demo transactions</h2><p>${data.sales.length} recorded examples. No value here is part of your real balance.</p>${data.sales.length?`<div class="table-wrap"><table><thead><tr><th>Demo reference</th><th>Product</th><th>Illustrative sale</th><th>Illustrative commission</th></tr></thead><tbody>${data.sales.map(x=>`<tr><td>${e(x.reference)}</td><td>${e(x.plan)}</td><td>${money(x.base_minor)}</td><td>${money(x.commission_minor)}</td></tr>`).join('')}</tbody></table></div>`:'<p>Use the form to test the approved product commission calculation. Submit the same reference twice to verify it is only recorded once.</p>'}</section>`))return;
 bindForm($('partner-practice-form'),async b=>{await api('/api/platform/partners/practice','POST',{plan:b.plan,reference:b.reference,confirm_demo:b.confirm_demo==='on'});toast('Demo transaction recorded. Real balances are unchanged.');route();});
}
async function partners(view,url) {
 if(session.prepaid_enabled&&url.searchParams.get('tab')!=='finance')return directAffiliatePage(view,url,{...dashboardContext(),session});
  if(url.searchParams.get('tab')==='finance'&&url.searchParams.get('records')==='historical'&&session.artist)return financePage(view,heading('YOUR EARNED FUNDS','Your earlier earnings records','Existing balances remain separate. No automatic currency conversion.'));
  if(url.searchParams.get('tab')==='finance'&&session.artist)return affiliateFinancePage(view,{api,e,money,heading,notice,table,date,bindForm,keyFor,clearKey,toast,route,buttonLink});
  if(!await affiliateEntry(view,{api,session,heading,notice,buttonLink,bindForm,refreshSession,navigate,e,date,keyFor,clearKey}))return;
  if(visibleFeatures.affiliate_demo&&url.searchParams.get('mode')==='demo'&&session.artist){if(url.searchParams.get('tab')==='link-sales')await referralDemoReport(view,{api,e,money,heading,notice,buttonLink,table});else if(url.searchParams.get('tab')==='records')await partnerPracticePage(view);else await partnerDemoPage(view,{api,e,money,heading,notice,table,buttonLink,bindForm});return;}
  const [earnings, links, summary, premiumReferrals, accounting, awaitingAllocations, creatorMilestones, affiliateWallet] = await Promise.all([api('/api/affiliate/earnings'),api('/api/affiliate/product-links'),api('/api/platform/partners-overview'),api('/api/platform/affiliate-premium'),api('/api/platform/partners/accounting?quarter='+encodeURIComponent(url.searchParams.get('quarter')||'')+'&mode='+encodeURIComponent(url.searchParams.get('records')||'live')).catch(()=>({unavailable:true})),api('/api/platform/partners/pending-purchases'),api('/api/platform/partners/creator-milestones').catch(()=>({unavailable:true})),api('/api/platform/affiliate-payouts').catch(()=>({unavailable:true}))]);
  if(!view.set(partnerDashboard({links,accounting,earnings,premiumReferrals,summary,awaitingAllocations,creatorMilestones,affiliateWallet},{e,money,table,notice,date,heading,metric})))return;
  bindPartnerAccounting({navigate});
  bindPartnerCopies(document.getElementById('page'),toast);
}
const accountSecurityContext=()=>({api,e,session,heading,notice,buttonLink,date,bindForm,actionDialog,refreshSession,navigate,toast});
function accountRolesContext(){return {api,session,e,heading,notice,buttonLink,bindForm,refreshSession,navigate,toast,onRole:role=>{activeAuthRole=role;try{sessionStorage.setItem('lae_active_role',role);}catch{}}};}
async function accountSettings(view,url) {
  if(url.searchParams.get('tab')==='roles')return accountRolesPage(view,url,accountRolesContext());
  if(url.searchParams.get('tab')==='security')return accountSecurityPage(view,url,accountSecurityContext());
  const role=resolveAccountRole(session,url.searchParams.get('role'),activeAuthRole);
  const isListener=role==='listener',u=['artist','listener'].includes(role)?session[role]:null;
  if(!u)return join(view,new URL('/join?role='+encodeURIComponent(role),location.origin));
  if(activeAuthRole!==role){activeAuthRole=role;try{sessionStorage.setItem('lae_active_role',role);}catch{}await refreshSession();}
  const tab=url.searchParams.get('tab')||'profile';
  if(!isListener&&tab==='notifications')return artistNotificationsPage(view,url,{api,e,heading,buttonLink,notice,date,toast,route});
  let notifications=null;if(isListener&&tab==='notifications')notifications=await api('/api/listener/notifications');
  if(!view.set(`<div class="section-heading"><h2>${notifications?'Notifications':'Account details'}</h2><button class="button secondary small" id="signout">Sign out</button></div>${notifications?`<section class="panel"><div class="row-actions"><button class="button secondary" id="read-notifications">Mark all as read</button><button class="button secondary" id="enable-browser-alerts" hidden>Enable browser alerts</button></div>${notifications.notifications.length?notifications.notifications.map(n=>`<div class="song-row"><div><a href="/discover?track=${e(n.track_id)}" data-nav><strong>${e(n.title)}</strong><small>${e(n.artist)} · ${date(n.created_at)} ${n.read_at?'':'· New'}</small></a></div></div>`).join(''):empty('You’re all caught up','Follow Creators for their latest releases.')}</section>`:`<div class="two-column"><section class="panel"><h3>Profile</h3><p>${e(u.email)}</p>${isListener?'<form id="listener-profile-form"><label>Display name<input name="display_name" value="'+e(u.display_name)+'" minlength="2" maxlength="100" required></label><button class="button secondary" type="submit">Save name</button><p class="form-status" role="status"></p></form>':buttonLink('/workspace?tab=settings&view=profile','Edit Creator profile',true)}</section><section class="panel"><h3>Change password</h3><form id="password-form"><label>Current password<input name="currentPassword" type="password" autocomplete="current-password" maxlength="128" required></label><label>New password<input name="newPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label><button class="button secondary" type="submit">Change password</button><p class="form-status" role="status"></p></form></section></div>`}`))return;
  void socialConnections(view,$('page').querySelector('.page-content'),isListener?'listener':'artist',{api,e,toast}).catch(()=>{});
  $('signout').onclick=async()=>{if(session.listener){await offline.sync().catch(()=>{});await offline.forget();}if(session.listener)await api('/api/listener/logout','POST',{});if(session.artist)await api('/api/logout','POST',{});clearReferral();try{sessionStorage.removeItem('lae_guest_song_v1');}catch{}await refreshSession();toast('Signed out');navigate('/');};
  if($('listener-profile-form'))bindForm($('listener-profile-form'),async b=>{await api('/api/platform/listener-profile','POST',b);await refreshSession();toast('Display name updated');route();});
  if($('password-form'))bindForm($('password-form'),async(b,form)=>{await api(isListener?'/api/platform/listener-password':'/api/account/password','POST',b);form.reset();if(isListener){await refreshSession();toast('Password changed. Sign in with your new password.');navigate('/join?role=listener');}else toast('Password changed. Other sessions have been signed out.');});
  if($('enable-browser-alerts')&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window&&Notification.permission!=='denied'){
    try{const pushConfig=await api('/api/listener/push/key');if(view.active()&&$('enable-browser-alerts'))$('enable-browser-alerts').hidden=!(pushConfig.enabled&&pushConfig.publicKey);}catch{}
  }
  if($('enable-browser-alerts'))$('enable-browser-alerts').onclick=async()=>{try{if(!('serviceWorker'in navigator)||!('PushManager'in window))throw Error('Browser alerts are not supported on this device.');const config=await api('/api/listener/push/key');if(!config.enabled||!config.publicKey)throw Error('Browser alerts are not configured yet.');if(await Notification.requestPermission()!=='granted')throw Error('Browser alert permission was not granted.');const registration=await navigator.serviceWorker.register('/service-worker.js');await navigator.serviceWorker.ready;const base64=config.publicKey.replace(/-/g,'+').replace(/_/g,'/');const padding='='.repeat((4-base64.length%4)%4);const key=Uint8Array.from(atob(base64+padding),c=>c.charCodeAt(0));const subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});await api('/api/listener/push/subscribe','POST',{subscription:subscription.toJSON()});toast('Browser alerts enabled for your new music notifications.');}catch(error){toast(error.message,true);}};
  if($('read-notifications'))$('read-notifications').onclick=async()=>{await api('/api/listener/notifications/read','POST',{});route();};
}
async function adminPage(view,url) {
  const ctx={api,e,session,heading,notice,bindForm,actionDialog,refreshSession,navigate,route,toast,date,keyFor,clearKey};
  if(!session.admin){await adminSignIn(view,ctx);return;}
  const requested=url.searchParams.get('section')||'overview';
  const permitted=session.admin_user?.sections;
  const sections=[...(!session.admin_user?.role||session.admin_user.role==='owner'?['ambassadors','prepaid','launch','monnify','support','campaigns','account-deletion']:[]),'manual-payments','overview','external-rights','protection','reconciliation','artists','listeners','catalog','subscriptions','affiliates','commerce','payments','checkouts','refunds','security','withdrawals','gifts','generations','releases','content','editorial','moderation','audit','royalties','operators'].filter(s=>!permitted||s==='operators'||permitted.includes(s));
  const section=sections.includes(requested)?requested:'overview';
  const intro=heading('PLATFORM OPERATIONS','The control room.',session.admin_user?.source==='named'?session.admin_user.display_name+' · '+session.admin_user.role:'Protected management. Verified records. Clear decisions.','<div class="row-actions">'+(session.admin_user?.source==='named'?'<button class="button secondary" id="admin-verify-session">Verify session</button>':'')+'<button class="button secondary" id="admin-logout">Admin sign out</button></div>')+`<nav class="tabs" aria-label="Administration">${sections.map(s=>`<a href="/admin/console?section=${s}" data-nav class="${s===section?'active':''}">${e(s==='artists'?'Creators':s==='external-rights'?'External music rights':s==='campaigns'?'WhatsApp communities':s==='support'?'Customer support':s==='manual-payments'?'Bank transfers':s==='operators'?'Access & security':s.charAt(0).toUpperCase()+s.slice(1))}</a>`).join('')}</nav>`;
  if(section==='ambassadors'){
    const back='<p class="amb-admin-back"><a data-nav href="/admin/console">← Administration</a>'+(session.admin_user?.source==='named'?'<button class="button secondary small" id="admin-verify-session">Verify session</button>':'')+'</p>';
    await ambassadorAdminPage(wrapView(view,html=>back+html),{api,e,keyFor,clearKey,route,navigate});
    if(view.active())bindAdminToolbar(ctx);
    return;
  }
  if(section==='prepaid')return prepaidAdminPage(wrapView(view,html=>intro+html),{api,e,table,money,keyFor,clearKey,route});
  if(section==='launch')return launchAdmin(view,url,intro,{api,e,bindForm,keyFor,clearKey,route,toast,date});
  if(section==='account-deletion'){
    const x=await api('/api/platform/admin/account-deletion');view.set(intro+heading('ACCOUNT PRIVACY','Deletion requests','Personal records are erased after owner confirmation. Required financial records remain protected.')+table(x.requests,[['id','Reference'],['role','Account type'],['status','Status'],['remaining_files','Files awaiting cleanup'],['financial_retention_until','Financial retention',date]])+x.providers.map(p=>`<section class="panel"><h2>${e(p.provider)} cleanup</h2><p>Request ${e(p.request_id)}</p><pre>${e(JSON.stringify(p.references_json,null,2))}</pre><form data-provider-erasure><input type="hidden" name="id" value="${e(p.id)}"><label>Verified provider response reference<input name="evidence" minlength="12" maxlength="500" required></label><button class="button" type="submit">Record verified response</button><p class="form-status" role="status"></p></form></section>`).join(''));document.querySelectorAll('[data-provider-erasure]').forEach(f=>bindForm(f,async b=>{await api('/api/platform/admin/account-deletion','POST',b);route();}));bindAdminToolbar(ctx);return;
  }
  if(section==='external-rights'){await externalRightsAdmin(view,intro,ctx);bindAdminToolbar(ctx);return;}
  if(section==='campaigns'){await (await import('./community-campaigns-admin.js')).campaignsAdmin(view,intro,ctx);bindAdminToolbar(ctx);return;}
  if(section==='support'){await (await import('./customer-support-admin.js')).supportAdmin(view,intro,ctx);bindAdminToolbar(ctx);return;}
  if(section==='monnify'){await (await import('./monnify-admin.js')).monnifyAdmin(view,intro,ctx);bindAdminToolbar(ctx);return;}
  if(section==='manual-payments'){await adminBankPayments(view,intro,{...ctx,readFile},url);bindAdminToolbar(ctx);return;}
  if(section==='protection'){await requestSecurityPage(view,intro,{...ctx,table},url);bindAdminToolbar(ctx);return;}
  if(section==='reconciliation'){await reconciliationPage(view,intro,{...ctx,table},url);bindAdminToolbar(ctx);return;}
  if(section==='operators'){await operatorsPage(view,intro,ctx);bindAdminToolbar(ctx);return;}
  if(section==='overview'){
    const x=await api('/api/platform/admin/overview');view.set(intro+`<div class="metrics">${metric('CREATOR / PARTNER ACCOUNTS',number(x.stats.artists))}${metric('LISTENER ACCOUNTS',number(x.stats.listeners))}${metric('PUBLISHED TRACKS',number(x.stats.tracks))}${metric('TOTAL PLAYS',number(x.stats.plays))}${metric('ACTIVE SUBSCRIPTIONS',number(x.stats.active_subscriptions))}${metric('ACTIVE GENERATIONS',number(x.stats.active_generations))}${metric('PENDING WITHDRAWALS',number(x.stats.pending_withdrawals))}${metric('LIVE PAYMENTS','Disabled','Provider verification required')}</div>${notice('Financial approvals do not send funds. Real checkout and payouts remain disabled until a payment provider, webhook verification, reconciliation and bank payout integration are reviewed.',true)}`);
  }else if(section==='royalties'){await adminRoyaltiesPage(view,intro,{api,e,session,heading,notice,table,bindForm,keyFor,clearKey,toast,date,route});
  }else if(section==='commerce'){
    const x=await api('/api/platform/admin/commerce');view.set(intro+`<div class="metrics">${metric('UNPAID RECORDS',number(x.summary.pending))}${metric('VERIFIED PURCHASES',number(x.summary.paid))}${metric('GROSS VERIFIED SALES · USD',money(x.summary.paid_usd_minor))}${metric('VERIFIED REFUNDS · USD',money(x.summary.refunded_usd_minor||0))}${metric('ACCOUNTING DISCREPANCIES',number(x.summary.discrepancies))}</div>`+notice(x.notice,true)+heading('PURCHASE RECONCILIATION','Product sales. Verified evidence.','Provider records remain separate from available Creator balances.')+table(x.orders,[['id','Purchase'],['display_name','Creator'],['kind','Product'],['plan','Package',v=>e(artistPackageLabel(v))],['amount_minor','Amount',money],['status','Status'],['receipt_reference','Receipt']])+`<div class="section-heading"><h2>Payment verification events</h2></div>`+table(x.events,[['provider','Provider'],['event_id','Event'],['order_id','Purchase'],['outcome','Outcome'],['reason','Reason'],['created_at','Date',date]]));
  }else if(section==='refunds'){
    const x=await api('/api/platform/admin/report?section=refunds');if(!view.set(intro+heading('PAYMENT CARE','Refunds & payment reviews.','Keep the original receipt, verify the provider, protect product benefits.')+notice('Sandbox only. A request or provider notification does not prove a refund. Full verified refunds reverse the USD product sale and pending commissions; partial refunds and disputes require review. Flutterwave refund submission remains unavailable pending verified v3 account evidence.',true)+table(x.rows,[['order_id','Purchase'],['provider','Provider'],['status','Review status',v=>String(v).replaceAll('_',' ')],['benefit_hold','Benefits held',v=>v?'Held':'Available'],['charge_minor','Original charge',(v,r)=>money(v,r.charge_currency)],['charge_currency','Currency'],['reason','Reason'],['provider_refund_id','Refund ID'],['ground','Reviewed basis'],['evidence_reference','Evidence reference'],['service_used','Studio used',v=>v?'Yes':'No']])+`<div class="two-column"><section class="panel"><h2>Review a new request</h2><p>Submitting a sandbox refund places product benefits on hold. Choose the approved refund basis and record reviewed evidence. Customer claims alone do not verify a failure. Partial benefit valuations remain under review.</p><form id="refund-review"><label>Purchase ID<input name="order_id" required></label><label>Decision<select name="decision"><option value="decline">Decline request</option><option value="submit">Submit full sandbox refund · Paystack</option></select></label><fieldset id="refund-basis" class="review-basis" disabled hidden><legend>Evidence for the approved refund basis</legend><label>Refund basis<select name="ground" aria-label="Refund basis"><option value="before_activation_unused">Future package · no paid benefits used</option><option value="unused_generation_purchase">Unused extra generation</option><option value="duplicate_charge">Verified duplicate charge</option><option value="failed_activation">Verified failed activation</option><option value="verified_service_error">Verified service error</option><option value="legal_requirement">Legal requirement</option><option value="provider_rule">Payment-provider requirement</option><option value="verified_fraud">Verified fraud</option></select></label><label>Verified incident reference, if applicable<input name="incident_id"></label><label>Reviewed evidence reference<input name="evidence_reference" minlength="10" maxlength="500" required></label><label class="check"><input name="evidence_verified" type="checkbox" required><span>I have reviewed the supporting evidence and approved the stated refund basis.</span></label></fieldset><label>Note shared with the Creator<textarea name="note" minlength="10" maxlength="1000" required></textarea></label><button class="button" type="submit">Record review</button><p class="form-status" role="status"></p></form></section><section class="panel"><h2>Verify an existing refund</h2><p>Use the provider refund ID after an uncertain request or a refund created in the provider dashboard. This action only retrieves provider records; it does not send another refund.</p><form id="refund-verify"><label>Purchase ID<input name="order_id" required></label><label>Provider refund ID<input name="refund_id" inputmode="numeric" pattern="[0-9]+" required></label><button class="button secondary" type="submit">Check provider refund</button><p class="form-status" role="status"></p></form></section></div>`))return;
    const basis=$('refund-basis'),reviewDecision=$('refund-review').elements.decision;reviewDecision.onchange=()=>{basis.disabled=reviewDecision.value!=='submit';basis.hidden=basis.disabled;};
    for(const action of ['review','verify'])bindForm($('refund-'+action),async b=>{if(action==='review')b.evidence_verified=b.decision==='submit'&&basis.querySelector('[name="evidence_verified"]').checked;await api('/api/platform/admin/refund-'+action,'POST',b,{headers:{'Idempotency-Key':keyFor('refund-admin-'+action,b)}});clearKey('refund-admin-'+action);toast('Provider review updated. Check the case status.');route();});
  }else if(section==='moderation'){await moderationPage(view,intro,{api,e,heading,notice,bindForm,keyFor,clearKey,toast,date,onRendered:()=>bindAdminToolbar(ctx)});
  }else if(section==='editorial'){await editorialPage(view,{api,e,heading,notice,table,bindForm,keyFor,clearKey,toast,date,readFile,intro,onRendered:()=>bindAdminToolbar(ctx)});
  }else if(section==='security'){
    const [x,notificationHealth]=await Promise.all([api('/api/platform/admin/account-security'),api('/api/platform/admin/notification-health')]);view.set(intro+heading('ACCOUNT SAFETY','Security operations.','Delivery health and account actions, with credentials and recovery links kept private.')+notice(x.delivery_enabled?'Email transport is configured. Provider acceptance does not prove inbox delivery.':'Account email delivery is disabled. Session controls and authenticated password changes remain available.',true)+table(x.messages,[['status','Delivery status'],['count','Messages']])+table(x.events,[['actor_type','Account type'],['actor_id','Account'],['action','Action'],['resource','Resource'],['created_at','Date',date]])+heading('CREATOR NOTIFICATIONS','Account updates, recorded.','Durable in-app events; no external delivery is activated.')+notice(notificationHealth.scheduled_reminders?'Subscription reminders are scheduled in this process.':'Scheduled reminders are disabled in this process. Opening a Creator inbox still checks that Creator’s due reminders.')+table(notificationHealth.groups,[['kind','Update type'],['records','Records'],['unread','Unread'],['latest_at','Latest',date]]));
  }else if(section==='affiliates'){
    await adminPartnerAccounting(view,intro,{url,api,e,money,table,notice,date,bindForm,navigate,toast});
  }else if(section==='content'){
    const x=await api('/api/site');if(!view.set(intro+`<div class="two-column"><section class="panel"><h2>Your platform’s voice.</h2><form id="site-form"><label>Homepage headline<input name="headline" value="${e(x.headline)}" maxlength="100" required></label><label>Introduction<textarea name="subheading" maxlength="260">${e(x.subheading)}</textarea></label><label>Announcement<input name="announcement" value="${e(x.announcement)}" maxlength="260"></label><button class="button" type="submit">Save site content</button><p class="form-status" role="status"></p></form></section><section class="panel"><h2>Promotional media</h2><p>Upload a short MP4 or WebM clip up to 6 MB. Motion preferences are respected on the public homepage.</p><form id="video-form"><label>Homepage video<input name="video" type="file" accept="video/mp4,video/webm" required></label><button class="button secondary" type="submit">Upload video</button><p class="form-status" role="status"></p></form><button class="button secondary" id="video-remove">Remove video</button><p>Promotional artwork is managed in Editorial.</p>${!permitted?'<a class="inline-link" href="/admin/studio">Open management studio ↗</a>':''}</section></div>`))return;
    bindForm($('site-form'),async b=>{await api('/api/admin/site','POST',b);toast('Homepage content saved');});bindForm($('video-form'),async(_,form)=>{const f=form.elements.video.files[0];if(!f||f.size>6000000)throw Error('Choose a video up to 6 MB.');await api('/api/admin/homepage-video','POST',{data:await readFile(f)});toast('Homepage video saved');});$('video-remove').onclick=async()=>{try{await api('/api/admin/homepage-video','POST',{remove:true});toast('Homepage video removed');}catch(error){toast(error.message,true);}};
  }else{
    const x=await api('/api/platform/admin/report?section='+encodeURIComponent(section));const columns=x.rows.length?Object.keys(x.rows[0]).map(k=>[k,k.replaceAll('_',' '),(v)=>/(_at|created_at)$/.test(k)?date(v):v]):[];
    const affiliatePanel=section==='withdrawals'?await affiliateAdminPanel({api,e,money,table,date,bindForm,keyFor,clearKey,toast,route}).catch(()=>({html:notice('Affiliate payout controls could not be loaded. Existing requests are preserved; refresh before reviewing.',true),bind(){}})):null;
    if(!view.set(intro+(affiliatePanel?.html||'')+(section==='withdrawals'?notice('Approve eligible requests or reject and release reserved funds. Approval does not send money; there is no manual “mark paid” action.',true):'')+table(x.rows,columns)+(section==='withdrawals'?'<section class="panel"><h2>Review a pending request</h2><form id="withdraw-review"><label>Withdrawal ID<input name="id" type="number" min="1" required></label><label>Decision<select name="decision"><option value="approved">Approve · funds remain reserved</option><option value="rejected">Reject · release reserved funds</option></select></label><button class="button" type="submit">Record decision</button><p class="form-status" role="status"></p></form></section>':'')))return;
    if(section==='artists'&&session.review_environment==='temporary_review'&&(!session.admin_user?.role||session.admin_user.role==='owner')){
      const imported=await api('/api/platform/admin/review-accounts');
      if(imported.configured&&imported.artists.length){
        const box=document.createElement('section');box.className='panel';box.innerHTML=`<h2>Sandbox Creator test login</h2><p>These are isolated profile copies. Choose a test password here, then sign in with the shown sandbox email. Live passwords and accounts stay unchanged. This grants no paid benefits or music generations.</p><form id="review-artist-password"><label>Imported Creator<select name="artist_id" aria-label="Imported Creator">${imported.artists.map(a=>`<option value="${e(a.id)}">${e(a.display_name)} · ${e(a.email)}</option>`).join('')}</select></label><label>New sandbox password<input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required></label><label>Confirm sandbox password<input name="confirmPassword" type="password" minlength="10" maxlength="128" autocomplete="new-password" required></label><button class="button" type="submit">Set sandbox test password</button><p class="form-status" role="status"></p></form>`;
        $('page').querySelector('.page-content').append(box);bindPasswordConfirmation($('review-artist-password'));
        bindForm($('review-artist-password'),async b=>{const result=await api('/api/platform/admin/review-accounts/password','POST',b);$('review-artist-password').reset();toast('Sandbox login: '+result.email+'. Password set; live account unchanged.');});
      }
    }
    if(section==='catalog'){const sectionBox=document.createElement('section');sectionBox.className='panel';sectionBox.innerHTML='<h2>Unpublish a song</h2><p>Removing a song hides it from public streaming. Source records remain in the database.</p><form id="admin-remove-song"><label>Song ID<input name="id" type="number" min="1" required></label><button class="button danger" type="submit">Unpublish song</button><p class="form-status" role="status"></p></form>';$('page').querySelector('.page-content').append(sectionBox);bindForm($('admin-remove-song'),async b=>{await api('/api/platform/admin/catalog-action','POST',{id:b.id,action:'remove'});toast('Song unpublished');route();});}
    affiliatePanel?.bind();
    if($('withdraw-review'))bindForm($('withdraw-review'),async b=>{await api('/api/platform/admin/withdrawal-review','POST',b,{headers:{'Idempotency-Key':keyFor('admin-review',b)}});clearKey('admin-review');toast('Review recorded. No money was sent.');route();});
  }
  bindAdminToolbar(ctx);
}
document.addEventListener('lae-account-deleted',async event=>{const ownListener=event.detail.members?.some(m=>m.role==='listener'&&String(m.id)===String(session.listener?.id));if(ownListener){player.audio.pause();player.audio.removeAttribute('src');player.audio.load();await offline.forget().catch(()=>{});}await refreshSession();});
function closeMenu(){ $('sidebar').classList.remove('open');$('open-menu').setAttribute('aria-expanded','false');$('menu-backdrop').hidden=true; }
$('open-menu').onclick=()=>{$('sidebar').classList.add('open');$('open-menu').setAttribute('aria-expanded','true');$('menu-backdrop').hidden=false;$('close-menu').focus();};$('close-menu').onclick=()=>{closeMenu();$('open-menu').focus();};$('menu-backdrop').onclick=closeMenu;
bindArtistDownloads({toast});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeMenu();}if(event.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!document.querySelector('dialog[open]')){event.preventDefault();$('global-query').focus();}if(event.key==='Tab'&&$('sidebar').classList.contains('open')){const focusables=[...$('sidebar').querySelectorAll('a,button')];const first=focusables[0],last=focusables.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
function navigate(href,{replace=false}={}){const target=new URL(href,location.origin);if(target.origin!==location.origin)return;history[replace?'replaceState':'pushState']({},'',target.pathname+target.search+target.hash);document.querySelectorAll('dialog[open]').forEach(d=>d.close());closeMenu();route(true);}
document.addEventListener('click',event=>{const menu=event.target.closest('[data-creator-menu]');if(menu){const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));menu.closest('.creator-nav').classList.toggle('is-open',open);return;}const anchor=event.target.closest('a[data-nav]');if(!anchor||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||anchor.target==='_blank')return;event.preventDefault();navigate(anchor.href);});
$('global-search').onsubmit=event=>{event.preventDefault();navigate('/discover?q='+encodeURIComponent($('global-query').value.trim()));};
window.addEventListener('popstate',()=>route(true));
window.addEventListener('hashchange',()=>{captureAccountLink();captureOperatorInvite();route();});
async function route(focus=false){
 document.body.classList.remove('music-credits-view','finance-view');document.getElementById('finance-detail')?.close();
  const token=++routeVersion,url=new URL(location.href),view={active:()=>token===routeVersion,set:html=>{if(token!==routeVersion)return false;$('page').innerHTML='<div class="page-content">'+html+'</div>';currencyDisplay.paint();hideInactiveFeatures($('page'),visibleFeatures);return true;}};
  rememberReferral(url);if(url.href!==location.href)history.replaceState({},'',url.pathname+url.search+url.hash);
  if(publicContentPaths.includes(url.pathname)){
    document.querySelectorAll('.sidebar nav a').forEach(a=>a.removeAttribute('aria-current'));
    try{await businessPage(view,url,{api});}catch(error){if(view.active()&&!hasInitialPublicInformation(url)){clearPublicMetadata(url);view.set(empty('Information unavailable',error.message));}}
    if(view.active()&&focus){window.scrollTo({top:0,behavior:'instant'});$('page').focus({preventScroll:true});}return;
  }
  void syncPublicMetadata(url,{api,active:view.active}).catch(()=>{});
  if(!hasInitialPublicCatalog(url))view.set('<div class="skeleton-page" aria-label="Loading page"><div></div><div></div></div>');
  if(url.pathname==='/listener/account')activeAuthRole='listener';
  if(url.pathname==='/account'&&['artist','listener'].includes(url.searchParams.get('role'))){activeAuthRole=url.searchParams.get('role');try{sessionStorage.setItem('lae_active_role',activeAuthRole);}catch{}}
  await refreshSession();if(!view.active())return;
  if((['/workspace','/studio'].includes(url.pathname)&&session.artist)||url.pathname==='/library'&&session.listener){const role=url.pathname==='/library'?'listener':'artist';if(activeAuthRole!==role){activeAuthRole=role;try{sessionStorage.setItem('lae_active_role',role);}catch{}await refreshSession();}}
  const socialRole=url.searchParams.get('social_role');if(['artist','listener'].includes(socialRole)&&session[socialRole]){activeAuthRole=socialRole;try{sessionStorage.setItem('lae_active_role',socialRole);}catch{}url.searchParams.delete('social_role');history.replaceState({},'',url.pathname+url.search+url.hash);}
  const guideRole=sessionVerified && (session[activeAuthRole]?activeAuthRole:session.artist?'artist':session.listener?'listener':null);
  guideAccount=guideRole && !session.admin && ['artist','listener'].includes(guideRole)
    ? {role:guideRole,id:String(session[guideRole].id),welcome:session[guideRole].support_welcome===true} : null;
  notifyGuide();
  if(url.pathname==='/workspace'){const canonical=canonicalCreatorURL(url);url.search=canonical.search;history.replaceState({},'',url.pathname+url.search+url.hash);}
  const featureCapabilities=await api('/api/platform/capabilities').catch(()=>({}));if(!view.active())return;visibleFeatures=customerFeatures(featureCapabilities,{offline:offline.supported,offlineCached:!!offline.device,listenerAccount:!!session.listener,premiumActive:!!session.listener?.premium&&new Date(session.listener.premium.expires_at)>new Date()});hideInactiveFeatures(document,visibleFeatures);
  const packageEntry=artistPackageEntry(url,session,{onlineCheckout:visibleFeatures.checkout});
  const aliases={'/affiliate':'/join','/affiliate/register':'/join','/affiliate/login':'/join','/affiliate-dashboard':'/partners','/artist':'/workspace','/artist.html':'/workspace','/artist/profile-photo':'/workspace','/listen':'/discover','/music':'/discover','/music.html':'/discover','/start':'/join','/get-started':'/join','/dashboard':'/workspace','/earnings':'/workspace','/affiliate-links':'/partners','/music-prompt-studio':'/studio','/music-prompt-studio.html':'/studio','/admin/studio':'/admin/console','/listener/account':'/join','/listener/dashboard':'/library','/admin':'/admin/console','/admin.html':'/admin/console','/admin/login':'/admin/console','/admin/withdrawals':'/admin/console','/admin-withdrawals':'/admin/console'};const originalPath=url.pathname;if(['/affiliate','/affiliate/register','/affiliate/login'].includes(originalPath)){url.searchParams.set('role','partner');if(originalPath!=='/affiliate/login')url.searchParams.set('mode','register');}if(aliases[originalPath]&&!packageEntry)url.pathname=aliases[originalPath];if(['/start','/get-started'].includes(originalPath)&&!packageEntry){if(!url.searchParams.has('role'))url.searchParams.set('role','artist');if(url.hash!=='#signin')url.searchParams.set('mode','register');}if(originalPath==='/listener/account'){url.searchParams.set('role','listener');if(session.listener)url.pathname='/account';}if(['/artist','/artist.html'].includes(originalPath))url.searchParams.set('tab','catalog');if(originalPath==='/artist/profile-photo')url.searchParams.set('tab','profile');if(originalPath==='/earnings')url.searchParams.set('tab','finance');if(originalPath.includes('withdrawals'))url.searchParams.set('section','withdrawals');
  if(url.pathname==='/workspace'&&session.artist&&activeAuthRole!=='artist'){activeAuthRole='artist';try{sessionStorage.setItem('lae_active_role','artist');}catch{}await refreshSession();}
  document.querySelectorAll('.sidebar nav a').forEach(a=>{const path=new URL(a.href).pathname;if(path===url.pathname)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  $('global-query').value=url.searchParams.get('q')||'';document.title=({ '/ambassador':'Founding Ambassador','/ambassador/terms':'Ambassador programme terms','/external-upload-packages':'External music upload packages','/about':'About us','/about-us':'About us','/business':'Business information','/how-it-works':'How it works','/publishing-policy':'Publishing policy','/faq':'FAQs','/':'Create music','/discover':'Discover','/artists':'Creators','/library':'Your library','/workspace':'Creator Dashboard','/studio':'AI music studio','/partners':'Affiliate Dashboard','/account':'Your account','/join':'Welcome','/referral-demo':'Referral payment demo','/start':'Creator packages','/get-started':'Creator packages','/premium':'Premium listening','/offline':'Offline library','/admin/console':'Administration' }[url.pathname]||'Discover')+' | LAE-MUSIC';
  if(packageEntry)document.title='Creator packages | LAE-MUSIC';
  if(!sessionVerified && ['/account','/studio','/workspace','/library','/partners','/ambassador','/admin/console'].includes(url.pathname)){sessionUnavailable(view);return;}
  try{if(url.pathname==='/ambassador'||url.pathname==='/ambassador/terms')return ambassadorPage(view,url,{...dashboardContext(),session});if(session.prepaid_enabled)await rememberDirectReferral(url,api);if(url.pathname==='/credits'||session.prepaid_enabled&&['/start','/get-started'].includes(url.pathname)&&!url.searchParams.has('legacyplans'))return creditsPage(view,url,{...dashboardContext(),session,checkoutDialog:beginCreditPayment});if(!session.prepaid_enabled&&session.launch?.offer_enabled&&['/start','/get-started'].includes(url.pathname))return launchPackages(view,{api,e,heading,buttonLink,session,purchaseDialog,currencyDisplay});const screens={'/external-upload-packages':(view,url)=>externalUploadsPage(view,url,'',{api,e,session,heading,notice,bindForm,keyFor,clearKey,date,navigate,toast,readFile,currencyDisplay}),'/pay':(view,url)=>guestBankCheckoutPage(view,url,{api,e,session,heading,notice,buttonLink,bindForm,keyFor,clearKey,navigate,refreshSession,route,actionDialog,readFile}),...Object.fromEntries(['/about','/about-us','/business','/how-it-works','/publishing-policy','/faq'].map(path=>[path,(view,url)=>businessPage(view,url,{api,e,heading,notice,buttonLink})])),'/referral-demo':(view,url)=>visibleFeatures.affiliate_pending?view.set(heading('AFFILIATE FRAMEWORK','New commission allocations await approval.','Verified referral purchases remain recorded. No individual percentages or team qualification rules have been finalized.')):session.artist_testing_open?navigate(session.artist?'/studio':'/join?role=artist&mode=register'):referralDemoPage(view,url,{api,e,money,heading,notice,buttonLink,bindForm,navigate,keyFor,clearKey,toast,table}),'/offline':view=>offlinePage(view,{offline,player,toast,route:()=>route(true),refresh:refreshSession}),'/premium':(view,url)=>premiumPage(view,url,{api,e,session,heading,notice,buttonLink,bindForm,keyFor,clearKey,toast,route,date,currencyDisplay,navigate,actionDialog,refreshSession,readFile}),'/admin/enroll':(view,url)=>operatorEnrollmentPage(view,url,{api,e,heading,notice,bindForm,refreshSession,navigate,toast}),'/recover':(view,url)=>recoveryPage(view,url,accountSecurityContext()),'/verify-email':(view,url)=>recoveryPage(view,url,accountSecurityContext()),'/':creatorHome,'/index.html':creatorHome,'/discover':discover,'/artists':artists,'/library':listenerDashboard,'/workspace':workspace,'/studio':studio,'/partners':affiliatePage,'/account':account,'/join':join,'/admin/console':adminPage};if(packageEntry)await artistPackagesPage(view,url,{api,e,heading,notice,currencyDisplay,navigate,session,manualBank:visibleFeatures.manual_bank,onlineCheckout:visibleFeatures.checkout,launchActive:session.launch?.offer_enabled===true});else await (screens[url.pathname]||discover)(view,url);}catch(error){if(view.active())view.set(empty(error.status===401?'Sign in to continue':'This page is taking a moment',error.message,error.status===401?buttonLink('/join','Sign in'):'<button class="button secondary" id="page-retry">Try again</button>',error.status!==401));if($('page-retry'))$('page-retry').onclick=()=>route();}
  if(view.active())void syncPublicMetadata(url,{api,active:view.active}).catch(()=>{});
  if(view.active()&&focus){window.scrollTo({top:0,behavior:'instant'});$('page').focus({preventScroll:true});}
}
premiumTracker=new PremiumListeningTracker({api,audio:document.getElementById('audio'),listener:()=>session.listener});
await refreshSession();void currencyDisplay.init(session.artist?.country);await route();

if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',event=>{if(event.data?.type==='LAE_NAVIGATE'&&typeof event.data.url==='string'){try{const url=new URL(event.data.url,location.origin);if(url.origin===location.origin)navigate(url.href);}catch{}}});

function creatorHome(view,url){
 if(['track','q','genre','cursor'].some(k=>url.searchParams.has(k)))return discover(view,url);
 const bars=Array.from({length:65},(_,i)=>{
  const amplitude=7+Math.sin(i*1.8)**2*19+Math.sin(i*.31)**2*49+Math.sin(i*2.8)**4*35;
  return `<path d="M${i*7-4} ${90-amplitude/2}v${amplitude}" opacity="${.24+.76*Math.sin(i*Math.PI/64)}"/>`;
 }).join('');
 view.set(`<section class="create-home"><div class="home-wordmark">LAE-<em>MUSIC</em></div><header><h1>Make music <em>your way.</em></h1>
 <a href="/discover" data-nav><span aria-hidden="true">♫</span> Listen to Music</a></header>
 <div class="create-pair">
 <a href="/studio?tab=music" data-nav>
 <svg aria-hidden="true" viewBox="0 0 440 180" stroke="currentColor" stroke-width="3.5" stroke-linecap="round">${bars}</svg>
 <h2>AI Music Generation</h2><p>Create a song from your lyrics or describe an instrumental.</p>
 <span>Open Music Studio <b aria-hidden="true">→</b></span></a>
 <a href="/studio/recording">
 <svg aria-hidden="true" viewBox="0 0 440 180" fill="none" stroke="currentColor">
 <defs><linearGradient id="brass"><stop stop-color="#ab6c26"/><stop offset=".36" stop-color="#ffe7a1"/><stop offset="1" stop-color="#cc8934"/></linearGradient></defs>
 <g opacity=".32"><circle cx="220" cy="90" r="73"/><circle cx="220" cy="90" r="91"/><circle cx="220" cy="90" r="112"/><circle cx="220" cy="90" r="136"/></g>
 <g stroke="url(#brass)" stroke-width="6" stroke-linecap="round"><path d="M178 79v2a42 42 0 0 0 84 0v-2M220 123v25m-24 0h48"/>
 <rect x="195" y="30" width="50" height="76" rx="25" fill="url(#brass)"/></g>
 <path stroke="#37230e" stroke-linecap="round" stroke-width="4" d="M193 53h18m-18 10h18m-18 10h18m18-20h18m-18 10h18m-18 10h18"/></svg>
 <h2>Music Recording Studio</h2><p>Record your voice over a backing track. Enhance, mix and master your music.</p>
 <span>Open Recording Studio <b aria-hidden="true">→</b></span></a></div></section>`);
}
