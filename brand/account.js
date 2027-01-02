/* Geomingo account: one Google sign-in (Firebase Authentication, project geomingogames) for the whole site.
   Every page loads it in its <head>, right after ../brand/mingo.js, so Geomingo.account is there for the page's own
   scripts; it starts once the page has loaded (and has loaded the Firebase SDK itself when the page did not).
   Signed in, these are kept in the account and follow you to every device:
   - your name (users/<uid>/profile, the same one Countries has always used); unique, changed from the Menu once every 30 days
   - the GeoPass (users/<uid>/pass) and the days you played (users/<uid>/days), for every game
   - the daily results of Connections, Top 10, Silhouette, Customs, Flag Pie, Impostor and Compass
     (users/<uid>/hist/<game>/<date>), and each one joins
     that game's public daily ranking (lb/<game>/<date>/<uid>); only the account's first try of the day counts.
   Countries and Capitals keep their own sign-in code (same account, same name); here they only get the header button,
   the GeoPass and the days. Signing out leaves the device clean: every game's saves go, the account keeps them.
   Everything lives in Geomingo.account. */
(function(){
'use strict';
const G=window.Geomingo;if(!G)return;
const SDK='https://www.gstatic.com/firebasejs/10.12.2/';
// the Firebase web config (not secret: access is controlled by the database rules), for pages without their own
const CONFIG={apiKey:'AIzaSyB5HP4CTb1_lQsz8ACEif8CLtS4lPTpzF8',authDomain:'auth.geomingo.com',
  databaseURL:'https://geomingogames-default-rtdb.europe-west1.firebasedatabase.app',projectId:'geomingogames',
  storageBucket:'geomingogames.firebasestorage.app',messagingSenderId:'444503206024',appId:'1:444503206024:web:b04854d7736d5774c1d73d'};
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const json=k=>{try{return JSON.parse(ls.get(k)||'null')}catch(e){return null}};
const put=(k,v)=>ls.set(k,JSON.stringify(v));
const esc=G.esc;
// hidden test mode (?test&day=…): nothing is saved to the account or the rankings
const TEST=(()=>{try{return new URLSearchParams(location.search).has('test')}catch(e){return false}})();
// Countries and Capitals run their own sign-in screens (name, banner); the other pages use the ones here
let OWN=false;

/* ---- each game's daily saves on this device, as the account sees them ----
   get/put/dates: the stats entry of a day; today(): today's finished game {j: the whole save, r: its ranking score};
   adopt(j): take the account's game of today on this device (one try per account) */
const T=()=>G.dayKey();
function simple(hist,daily,rank){return {
  get:d=>(json(hist)||{})[d],
  put:(d,e)=>{const h=json(hist)||{};h[d]=e;put(hist,h)},
  dates:()=>Object.keys(json(hist)||{}),
  today:()=>{const x=json(daily);return x&&x.date===T()&&x.over&&x.S?{j:x,r:rank(x.S)}:null},
  adopt:j=>{const x=json(daily);if(!(x&&x.date===T()&&JSON.stringify(x)===JSON.stringify(j))){put(daily,j);return true}return false}}}
function silhouette(L){return {
  get:d=>((json('sil-hist')||{})[d]||{})[L],
  put:(d,e)=>{const h=json('sil-hist')||{};h[d]=Object.assign(h[d]||{},{[L]:e});put('sil-hist',h)},
  dates:()=>{const h=json('sil-hist')||{};return Object.keys(h).filter(d=>h[d]&&h[d][L]!=null)},
  today:()=>{const x=json('sil-daily'),g=x&&x.date===T()&&x[L];
    return g&&g.over?{j:g,r:{s:g.qs.filter(q=>q.st==='right').length,m:g.qs.reduce((n,q)=>n+q.tries.length,0)}}:null},
  adopt:j=>{let x=json('sil-daily');if(!(x&&x.date===T()))x={date:T(),over:false};
    if(JSON.stringify(x[L])===JSON.stringify(j))return false;x[L]=j;x.over=true;put('sil-daily',x);return true}}}
// ranking score: s more is better, m fewer is better (then whoever finished first)
const ADAPT={
  connections:simple('cx-hist','cx-daily',S=>({s:(S.found||[]).length,m:(S.mistakes||0)+(+S.hc||0)})),
  top10:simple('t10-hist','t10-daily',S=>({s:(S.found||[]).length,m:(S.wrong||[]).length})),
  'sil-easy':silhouette('easy'),'sil-normal':silhouette('normal'),'sil-hard':silhouette('hard'),
  customs:simple('cu-hist','cu-daily',S=>({x3:(S.qs||[]).some(q=>q.x3)?1:0,s:(S.qs||[]).reduce((n,q)=>n+G.clFlag(q),0),r:(S.qs||[]).filter(q=>q.st==='right').length,m:(S.qs||[]).reduce((n,q)=>n+(q.tries||[]).length,0)})),
  flagpie:simple('fp-hist','fp-daily',S=>({x3:(S.qs||[]).some(q=>q.x3)?1:0,s:(S.qs||[]).reduce((n,q)=>n+G.clFlag(q),0),r:(S.qs||[]).filter(q=>q.st==='right').length,m:(S.qs||[]).reduce((n,q)=>n+(q.tries||[]).length,0)})),
  impostor:simple('im-hist','im-daily',S=>({x3:(S.qs||[]).some(q=>q.x3)?1:0,s:(S.qs||[]).reduce((n,q)=>n+G.impRound(q),0),r:(S.qs||[]).filter(q=>q.st==='right').length,m:(S.qs||[]).filter(q=>q.st==='wrong'&&q.pick).length})),
  compass:simple('cm-hist','cm-daily',S=>({x3:(S.qs||[]).some(q=>q.x3)?1:0,s:(S.qs||[]).reduce((n,q)=>n+(q.st==='right'?+q.p||0:0),0),r:(S.qs||[]).filter(q=>q.st==='right').length,m:(S.qs||[]).reduce((n,q)=>n+(q.tries||[]).length,0)}))};

/* ---- Firebase ---- */
// set further down: a page that was signed in last time waits for the account's game of today (see holdOff)
let waitFor=new Set();
let ok=false,failed=false,db=null,user,name='',watchers=[];   // user: undefined until Firebase knows, then null (guest) or the account
// what this device was last time (gm-acct: {u, n, dn, e} signed in, {guest:1} as a guest): the pages show it at once,
// so nothing jumps from Guest to your name (or from no ranking to the ranking) while Firebase wakes up
const LAST=json('gm-acct');
const lastUser=()=>LAST&&LAST.u?{uid:LAST.u,displayName:LAST.dn||'',email:LAST.e||''}:LAST&&LAST.guest?null:undefined;
if(LAST&&LAST.u&&LAST.n)name=LAST.n;
// the account as the pages see it: the real one once Firebase knows, until then the last one seen here (undefined: no idea yet)
const who=()=>failed?undefined:user!==undefined?user:lastUser();
const meId=()=>{const w=who();return w&&w.uid};
function remember(){put('gm-acct',user?{u:user.uid,n:name,dn:user.displayName||'',e:user.email||''}:{guest:1})}
function script(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
async function boot(){OWN=typeof window.initAuth==='function';trialCheck();
  try{if(typeof firebase==='undefined')await script(SDK+'firebase-app-compat.js');
    if(typeof firebase.auth!=='function')await script(SDK+'firebase-auth-compat.js');
    if(typeof firebase.database!=='function')await script(SDK+'firebase-database-compat.js');
    if(!firebase.apps.length)firebase.initializeApp(window.FIREBASE_CONFIG&&FIREBASE_CONFIG.apiKey?FIREBASE_CONFIG:CONFIG);
    db=firebase.database();ok=true;statsOn()}
  catch(e){ok=false;failed=true;holdOff();changed();return}
  firebase.auth().onAuthStateChanged(onUser);emailLinkIn();
  if(!OWN)firebase.auth().getRedirectResult().catch(authError)}
const TS=()=>firebase.database.ServerValue.TIMESTAMP;

/* ---- anonymous usage counters, read only by the owner at geomingo.com/stats: st/<day>/<page>/<what> is a plain number
   that goes up by 1 (page views, phone or computer, signed in or guest, and Geomingo.stat's open/fin/giveup), plus
   st/<day>/_hour/h<0-23>. Nothing about the person is sent or kept on the device: no name, no account, no id.
   Only on geomingo.com and never in test mode. */
const COUNT=!TEST&&/(^|\.)geomingo\.com$/.test(location.hostname);let seen=0;
function count(page,k,day){if(!COUNT||!db||page==='stats')return;db.ref('st/'+(day||T())+'/'+page+'/'+k).set(firebase.database.ServerValue.increment(1)).catch(()=>{})}
/* distinct people: each phone or computer counts once a day, once a week and once a month for each thing, at
   st/<day>/u_<page>/<k>, st/<Monday>/w_<page>/<k> and st/<1st of month>/m_<page>/<k>; page 'all' (the whole site) or a game's
   folder; k dev (opened Geomingo), in (signed in), start / fin (gave a first answer / finished a game), start-<mode>,
   fin-<mode>, giveup-<mode>. gm-stu {d, w, m, D, W, M} keeps on the device which ones were already counted. */
function once(page,k){if(!COUNT||!db||G.PAGE==='stats')return;const d=T(),x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));
  const w=x.toISOString().slice(0,10),m=d.slice(0,8)+'01',id=page+'/'+k;let u=json('gm-stu');if(!u||typeof u!=='object')u={};
  if(u.d!==d)u.d=d,u.D=[];if(u.w!==w)u.w=w,u.W=[];if(u.m!==m)u.m=m,u.M=[];
  [['u',d,'D'],['w',w,'W'],['m',m,'M']].forEach(([pre,day,L])=>{if(!Array.isArray(u[L]))u[L]=[];if(u[L].includes(id))return;u[L].push(id);count(pre+'_'+page,k,day)});
  put('gm-stu',u)}
function unique(p,k){const m=k.split('-')[0];if(!['start','fin','giveup'].includes(m))return;once(p,k);
  if(m==='start'){once(p,'start');once('all','start');once('all',k)}if(m==='fin')once('all','fin')}
function statsOn(){if(!COUNT||!G.statTo)return;G.statTo((p,k)=>{count(p,k);unique(p,k);if(k==='fin-daily')setTimeout(dayDone,1500)});const p=G.PAGE;
  let phone=false;try{phone=matchMedia('(pointer:coarse)').matches}catch(e){}
  once('all','dev');count(p,'view');count(p,phone?'phone':'computer');if(p!=='stats')count('_hour','h'+(+G.madridParts(Date.now()).hour));
  // a new browser: on the home page or straight into a game (a shared link almost always opens a game)
  if(G.fresh)count('_day',p==='home'?'new-home':p==='stats'?'new-other':'new-game')}
/* today's game of this page just ended (once per game and day; gm-stx {d: day, g: [game ids]} remembers which):
   its km in steps of 25 and perfect (st/<day>/<page>/km0…km100, perfect), the clue each round was found at in the clue games
   (c1…c5, cx = not found), and for the day: the Nth game of the day (_day/g1…g9) and, with the first one, the streak (s3, s7) */
const CLUEKEY={customs:'cu-daily',flagpie:'fp-daily',compass:'cm-daily',impostor:'im-daily'};
function dayDone(){const p=G.PAGE,g=(G.GAMES.find(x=>x.path.replace(/\/$/,'')===p)||{}).id,k=T();if(!g||!G.playedToday(g))return;
  let x=json('gm-stx');if(!x||x.d!==k||!Array.isArray(x.g))x={d:k,g:[]};if(x.g.includes(g))return;x.g.push(g);put('gm-stx',x);
  const km=+((G.geo().today||{})[g])||0;count(p,'km'+Math.min(100,25*Math.floor(km/25)));if(km>100)count(p,'perfect');distPut(g);
  const d=CLUEKEY[g]&&json(CLUEKEY[g]);if(d&&d.date===k&&d.S&&Array.isArray(d.S.qs))d.S.qs.forEach(q=>count(p,q.st==='right'&&q.k>=1&&q.k<=5?'c'+q.k:'cx'));
  count('_day','g'+Math.min(9,x.g.length));
  if(x.g.length===1){const n=G.streak();if(n>=3)count('_day','s3');if(n>=7)count('_day','s7')}}
const uid=()=>user&&user.uid;

// signing out (here, or from Countries' menu) leaves the device clean, as Countries always did:
// the stats, today's games, the GeoPass and the name go; the account keeps them for the next sign-in
const DEVICE_KEYS=['bl-daily','bl-hist','bl-games','bl-arch','bl-user','cc-daily','cc-hist','cc-games','cc-arch','cc-user',
  'cx-daily','cx-hist','t10-daily','t10-hist','sil-daily','sil-hist','sil-miss','sil-train','gm-pass','gm-days','gm-acct','gm-lbc','gm-ranks','cx-solo','cx-friends','t10-solo','t10-friends','sil-friends','gm-feats','cu-daily','cu-hist','cu-arch','cu-solo','cu-diff','fp-daily','fp-hist','fp-arch','fp-solo','fp-solo5','fp-diff','im-daily','im-hist','im-arch','cx-arch','t10-arch','sil-arch','cm-arch','im-solo','im-diff','gm-ms'];
function onUser(u){const was=user;user=u||null;if(!user)holdOff();if(!seen){seen=1;count(G.PAGE,user?'in':'guest')}if(user)once('all','in');
  if(was&&!user){DEVICE_KEYS.forEach(k=>ls.set(k,null));ls.set('gm-acct',null);location.reload();return}
  if(user){if(!(LAST&&LAST.u===user.uid))name='';loadName()}
  remember();changed();if(user)setTimeout(scanFeats,2500)}
function authError(e){const c=(e&&e.code)||'';if(c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request')return;
  say(c==='auth/unauthorized-domain'||c==='auth/operation-not-allowed'?'Sign-in is not set up yet for this site.':'Could not sign in. Try again.')}
function say(msg){if(typeof window.toast==='function')window.toast(msg,'bad');else alert(msg)}
function signIn(){openSignIn()}
function google(){if(!ok){say('Sign-in is not available right now. Check the connection and reload the page.');return}
  const p=new firebase.auth.GoogleAuthProvider();
  firebase.auth().signInWithPopup(p).catch(e=>{if(e&&e.code==='auth/popup-blocked')firebase.auth().signInWithRedirect(p);else authError(e)})}
function signOut(){if(ok)firebase.auth().signOut().catch(()=>{})}

/* ---- guests: 7 played days, then sign in (Héctor 2026-12-05, from launch day, 1 January 2027 00:00 CET) ----
   Until launch nothing changes: every game is free without an account (the 3-day wall of November was taken away
   on 17 Nov) and guests only see a friendly line. From launch, gm-trial keeps the days (dayKey) a guest opened a
   game page; only days from launch on count, so beta guests start at 0. Days 1-7: a line counts down the days left.
   Day 8 (an 8th different day) and after: the sign-in screen covers the page; signing in (Google or a link by
   email) takes it away. Soft wall (Héctor 2026-12-18): "Not now" closes it for the rest of that day (gm-wallskip =
   today's dayKey) and the guest keeps playing; it comes back the next day. The home page alone doesn't use up a day. An invite link (?room=,
   ?party=), test mode (?test), a Firebase failure and an email sign-in link being opened never show it.
   Signing out keeps gm-trial (it is not in DEVICE_KEYS), so the days are not given again.
   ?launchtest (remembered on this device; ?launchtest=0 takes it away) shows everything as from launch, to try it now. */
const TRIAL=7,LAUNCH_DAY='2027-01-01';
try{const q=new URLSearchParams(location.search);if(q.has('launchtest'))ls.set('gm-launchtest',q.get('launchtest')==='0'?null:'1')}catch(e){}
const LAUNCHED=()=>T()>=LAUNCH_DAY||ls.get('gm-launchtest')==='1';
const GAME_PAGE=/\/(countries|capitals|connections|top10|silhouette|customs|flagpie|impostor|compass)\//.test(location.pathname);
// (an invite to the With friends room, ?party=ABCD, and the games it opens count too: a friend never needs an account)
const ROOM_LINK=(()=>{try{const u=new URLSearchParams(location.search);return u.has('room')||u.has('party')}catch(e){return false}})();
// an email sign-in link being opened (it carries oobCode): never cover it, it is signing in
const EMAIL_LINK=/[?&]oobCode=/.test(location.search)&&/[?&]mode=signIn/.test(location.search);
const allDays=()=>{const d=json('gm-trial');return Array.isArray(d)?d.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)):[]};
// the guest days that count: from launch on (with ?launchtest before launch: the days since it was turned on)
const trialDays=()=>{const from=T()>=LAUNCH_DAY?LAUNCH_DAY:(ls.get('gm-launchtest')==='1'?'0000':'9999');return allDays().filter(x=>x>=from)};
// on: the 7 guest days apply (from launch). day: which guest day today is (1-7, or the one it would be),
// left: guest days still to come after today, over: no guest day left (the sign-in screen)
function trialState(){const d=trialDays(),k=T(),i=d.indexOf(k);
  return {on:LAUNCHED(),day:i>=0?i+1:Math.min(d.length+1,TRIAL+1),left:Math.max(0,TRIAL-(i>=0?i+1:d.length+1)),over:LAUNCHED()&&i<0&&d.length>=TRIAL,max:TRIAL}}
function trialCheck(){const u=who(),free=u!==null||ROOM_LINK||TEST||failed||EMAIL_LINK;
  if(free||!LAUNCHED()){wall(false);return}
  const all=allDays(),k=T();if(GAME_PAGE&&!all.includes(k)&&trialDays().length<TRIAL){all.push(k);put('gm-trial',all)}
  wall(trialState().over&&ls.get('gm-wallskip')!==k)}
function wall(on){let w=document.getElementById('gm-wall');
  if(!on){if(w){w.remove();document.documentElement.classList.remove('gm-walled')}return}
  if(w||!document.body)return;
  let km=0;try{km=G.geo().km}catch(e){}
  const have=km>0?'<p>You\'ve travelled <b>'+EU(Math.round(km))+' km</b>. Sign in to keep them safe on any phone. Geomingo is free, always.</p>'
    :'<p>Sign in to save your trips. Geomingo is free, always.</p>';
  w=document.createElement('div');w.id='gm-wall';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-labelledby','gm-wall-t');
  w.innerHTML='<div class="gm-wallcard">'+G.mingo('head',44)+'<h2 id="gm-wall-t">You\'ve played '+TRIAL+' days as a guest</h2>'+
    '<div class="gm-walldots" aria-hidden="true">'+'<i></i>'.repeat(TRIAL)+'</div>'+have+
    '<ul><li>Your GeoPass, km and streak, on any phone</li><li>Your name in the daily rankings</li><li>Play with friends</li></ul>'+
    '<div class="gm-auth">'+authButtons()+'</div>'+
    '<button type="button" class="gm-wallno" id="gm-wallno">Not now</button>'+
    '<p class="gm-wallnote">Got an invite link from a friend? Open it to join their room.</p></div>';
  document.body.appendChild(w);document.documentElement.classList.add('gm-walled');
  document.getElementById('gm-wallno').onclick=()=>{ls.set('gm-wallskip',T());wall(false)}}

/* ---- signing in: Google, or a link by email, no password (Firebase "Email link") ----
   The address waits in gm-email on this device until the link is opened. Opened on another phone or browser,
   the link asks for the address again. */
const EMAIL_OK=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function authButtons(){return '<button class="gm-wallg" data-gm-google><i aria-hidden="true">G</i>Continue with Google</button>'+
  '<button class="gm-walle" data-gm-email>'+'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>Continue with email</button>'}
function emailForm(box,again){box.innerHTML='<label class="gm-lab" for="gm-mail">'+(again?'Type your email again to finish signing in':'Your email')+'</label>'+
  '<input id="gm-mail" class="gm-input" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="'+esc(ls.get('gm-email')||'')+'">'+
  '<p class="gm-nmst" aria-live="polite"></p>'+
  '<button class="gm-big coral" data-gm-mailsend>'+(again?'Sign in':'Send me a sign-in link')+'</button>'+
  (again?'':'<p class="gm-mailnote">No password. We email you a link, tap it and you\'re in.</p>');
  box.dataset.again=again?'1':'';const i=box.querySelector('input');setTimeout(()=>i.focus(),50)}
function emailSent(box,mail){box.innerHTML='<div class="gm-sent"><b>Check your email</b><p>We sent a sign-in link to <b>'+esc(mail)+'</b>. Open it on this phone to sign in. Not there? Look in spam.</p>'+
  '<button class="gm-text" data-gm-email>Use another email</button></div>'}
function emailSend(box){const inp=box.querySelector('input'),st=box.querySelector('.gm-nmst'),mail=(inp.value||'').trim();
  if(!EMAIL_OK.test(mail)){st.className='gm-nmst bad';st.textContent='That doesn\'t look like an email.';return}
  if(!ok){st.className='gm-nmst bad';st.textContent='Sign-in is not available right now. Try again later.';return}
  const btn=box.querySelector('[data-gm-mailsend]');btn.disabled=true;
  if(box.dataset.again){finishEmail(mail);return}
  const url=location.origin+location.pathname+location.search.replace(/([?&])launchtest(=[^&]*)?&?/,'$1').replace(/[?&]$/,'');
  firebase.auth().sendSignInLinkToEmail(mail,{url,handleCodeInApp:true}).then(()=>{ls.set('gm-email',mail);emailSent(box,mail)})
    .catch(e=>{btn.disabled=false;st.className='gm-nmst bad';
      st.textContent=(e&&e.code)==='auth/operation-not-allowed'?'Email sign-in is not set up yet.':(e&&e.code)==='auth/invalid-email'?'That doesn\'t look like an email.':'Could not send the email. Try again.'})}
// the page was opened from the email link: sign in, then take the link's code out of the address
function finishEmail(mail){const a=firebase.auth(),href=location.href;
  a.signInWithEmailLink(mail,href).then(()=>{ls.set('gm-email',null);G.closeWindow();cleanLink()})
   .catch(e=>{cleanLink();G.closeWindow();const c=(e&&e.code)||'';
     say(c==='auth/invalid-action-code'||c==='auth/expired-action-code'?'This sign-in link has expired or was already used. Ask for a new one.':c==='auth/invalid-email'?'That email doesn\'t match the link. Ask for a new one.':'Could not sign in. Try again.')})}
function cleanLink(){try{const u=new URL(location.href);['apiKey','oobCode','mode','lang','continueUrl','tenantId'].forEach(k=>u.searchParams.delete(k));history.replaceState(null,'',u.pathname+u.search+u.hash)}catch(e){}}
function emailLinkIn(){if(!ok||!firebase.auth().isSignInWithEmailLink(location.href))return;
  const mail=ls.get('gm-email');if(mail){finishEmail(mail);return}
  // opened on another phone or browser: ask for the address
  const box=G.openWindow('<div class="gm-res hw"><div class="gm-band">'+bico('mail')+'<b>Sign in</b></div><div class="gm-rbody"><div class="gm-auth"></div></div></div>','Sign in');
  emailForm(box.querySelector('.gm-auth'),true)}
// the sign-in window: Google or email (email from 5 Dec 2026, Héctor: no need to wait for launch)
function openSignIn(){
  const box=mwin('Sign in','<p class="gm-signp">Free, always. Keep your GeoPass on any phone and join the ranking.</p><div class="gm-auth">'+authButtons()+'</div>')}

/* ---- the name: kept in the account, shown in every ranking ----
   One name per player, nobody else can have it, and it can be changed from the Menu once every 30 days (Héctor 2026-11-16).
   names/<key> = uid: who holds a name. key = the name in small letters without accents or spaces ("Héctor M" = "hectorm").
   pnames/<uid> = {n, k, t}: each player's current name, public. Every ranking shows this name (nameOf), so a new name
   shows on past days too, although the ranking rows keep a copy of the old one. t = when it was last changed (0 = never).
   users/<uid>/profile keeps the name too (Countries and Capitals read it there). The rules check all of this. */
const NAME_DAYS=30,NAME_MS=NAME_DAYS*864e5;
const ACC={a:'àáâäãå',e:'èéêë',i:'ìíîï',o:'òóôöõ',u:'ùúûü',n:'ñ',c:'ç',y:'ýÿ'};   // the same list is in the Firebase rules
const nameKey=v=>{let s=String(v||'').toLowerCase().split(' ').join('');for(const [b,l] of Object.entries(ACC))for(const ch of l)s=s.split(ch).join(b);return s};
const cleanName=v=>String(v||'').replace(/\s+/g,' ').trim();
// how every name is shown (Héctor 2026-11-16): first letter of each word in capitals, the rest small ("AGST" → "Agst")
const fmtName=v=>cleanName(v).toLowerCase().replace(/(^|\s)(\S)/g,(m,a,b)=>a+b.toUpperCase());
const NAME_OK=/^[A-Za-z0-9 àáâäãåèéêëìíîïòóôöõùúûüñçýÿÀÁÂÄÃÅÈÉÊËÌÍÎÏÒÓÔÖÕÙÚÛÜÑÇÝ]+$/;
// a few words nobody can have in their name (checked inside the key, so spaces and accents don't hide them)
const BAD=['fuck','shit','cunt','nigger','nigga','fagot','faggot','bitch','whore','slut','asshole','pussy','penis','retard','hitler','nazi','porn',
  'puta','puto','mierda','joder','polla','gilipollas','maricon','cabron','zorra','follar','verga','pendejo','chinga','coño'].map(nameKey);
// what's wrong with a name, or '' when it can be used
function nameProblem(v){const n=cleanName(v),k=nameKey(n);
  if(!n)return 'Type a name.';
  if(!NAME_OK.test(n))return 'Only letters, numbers and spaces.';
  if(n.length>16)return 'At most 16 characters.';
  if(k.length<3)return 'At least 3 letters or numbers.';
  if(BAD.some(b=>k.includes(b)))return 'Please choose another name.';
  return ''}
/* each player's current name (pnames/<uid>/n), asked only for the players a page shows, at most once a day per player
   (Héctor 2026-12-05: every page used to download everyone's name, most of Firebase's downloads). Kept on this device
   (gm-pnames, and gm-pnames-t: when each was asked) for the first paint. nameOf() asks for a name it doesn't know yet. */
let NAMES=json('gm-pnames')||{},MYP=null;
const NAMES_T=json('gm-pnames-t')||{},asked=new Set(),missingIds=new Set();let nameQ=[],nameT=0;
function wantName(id){if(!id||typeof id!=='string'||asked.has(id)||!db||TEST)return;asked.add(id);
  if(Date.now()-(+NAMES_T[id]||0)<864e5){if(!NAMES[id])missingIds.add(id);return}
  nameQ.push(id);if(!nameT)nameT=setTimeout(askNames,60)}
function askNames(){nameT=0;const ids=nameQ;nameQ=[];let moved=false;
  Promise.all(ids.map(id=>db.ref('pnames/'+id+'/n').once('value').then(s=>{const n=s.val();NAMES_T[id]=Date.now();
    if(typeof n==='string'){if(NAMES[id]!==n){NAMES[id]=n;moved=true}}
    else{if(NAMES[id]){delete NAMES[id];moved=true}missingIds.add(id);fillOne(id)}}).catch(()=>{})))
   .then(()=>{put('gm-pnames-t',NAMES_T);if(moved){put('gm-pnames',NAMES);changed('names')}})}
const nameOf=(id,fallback)=>{wantName(id);return fmtName((id&&NAMES[id])||fallback)||'Player'};
// the names this page already knows (everyone's current name, the rankings seen here): a name one of them uses
// counts as taken even before it is in names/ (players from before 2026-11-16 who haven't come back yet)
function knownNames(){const m={};const add=(id,n)=>{if(id&&n&&!m[id])m[id]=String(n)};
  for(const id in NAMES)add(id,NAMES[id]);
  for(const g in LB)for(const id in (LB[g]&&LB[g].rows)||{})add(id,LB[g].rows[id].name);
  const r=json('gm-rank');if(r&&Array.isArray(r.ppl))r.ppl.forEach(p=>add(p.id,p.n0||p.name));
  return m}
/* players from before names were unique are put in names/ by whoever sees them in a ranking (the rules check the name
   is the one in their account), so their names are taken at once, not only when they come back. Once per player per visit. */
const filled=new Set(),FALLBACK={};let fillN=0;
function fillOne(id){const nm=FALLBACK[id];if(TEST||!db||!uid()||!nm||filled.has(id)||NAMES[id]||id===uid()||fillN>=40||!missingIds.has(id))return;
  filled.add(id);const c=cleanName(nm),k=nameKey(c);if(c!==nm||!NAME_OK.test(c)||!k||k.length>16)return;fillN++;
  db.ref().update({['names/'+k]:id,['pnames/'+id]:{n:c,k,t:0}}).then(()=>{NAMES[id]=c;put('gm-pnames',NAMES)}).catch(()=>{})}
// the ranking rows seen here: [uid, the name in the row]; a player without a name in pnames gets that one
function backfill(list){for(const [id,nm] of list||[]){if(!id)continue;if(nm&&!FALLBACK[id])FALLBACK[id]=String(nm);if(missingIds.has(id))fillOne(id)}}
const flushFill=()=>missingIds.forEach(fillOne);
// once, from the owner's account: every player in every ranking since the first daily game (15 Oct 2026)
const OWNER='WjzTvjoYtjcshmTn4P7Lg5yKsdE3',LB_PATHS=['leaderboard','lb/capitals','lb/connections','lb/top10','lb/sil-easy','lb/sil-normal','lb/sil-hard','lb/customs','lb/flagpie','lb/impostor','lb/compass'];
function sweepNames(){if(uid()!==OWNER||ls.get('gm-namesweep')||TEST)return;const days=[];
  for(let t=Date.parse('2026-10-15T12:00Z');t<=Date.now();t+=864e5)days.push(new Date(t).toISOString().slice(0,10));
  const seen={};Promise.all(days.flatMap(d=>LB_PATHS.map(p=>db.ref(p+'/'+d).once('value').then(s=>{const v=s.val()||{};
    for(const id in v)if(v[id]&&v[id].name&&!seen[id])seen[id]=String(v[id].name)}).catch(()=>{}))))
   .then(()=>{const L=Object.entries(seen);let i=0;const step=()=>{const part=L.slice(i,i+40);i+=40;if(!part.length){ls.set('gm-namesweep','1');return}
     part.forEach(x=>{filled.delete(x[0]);asked.delete(x[0]);NAMES_T[x[0]]=0});backfill(part);part.forEach(x=>wantName(x[0]));setTimeout(step,1500)};step()})}
function setName(n){name=fmtName(n);ls.set('bl-user',n);ls.set('cc-user',n);if(user)remember();G.refreshPass()}
function loadName(){const id=uid();
  db.ref('users/'+id+'/profile').once('value').then(s=>{if(uid()!==id)return;const v=s.val();
    if(v&&v.name){setName(v.name);claimOld(v.name);sweepNames();flushFill()}else{holdOff();if(!OWN)askName()}
    syncAll();changed()}).catch(()=>holdOff())}
// a name chosen before names were unique: it is reserved for its player the first time they come back,
// unless someone else got it first (then they keep showing it until they change it)
function claimOld(n){const id=uid();
  db.ref('pnames/'+id).once('value').then(s=>{if(uid()!==id)return;MYP=s.val();if(MYP)return;
    const c=cleanName(n),k=nameKey(c);if(c!==n||!NAME_OK.test(c)||!k||k.length>16)return;
    db.ref().update({['names/'+k]:id,['pnames/'+id]:{n:c,k,t:0}}).then(()=>{MYP={n:c,k,t:0}}).catch(()=>{})}).catch(()=>{})}
// is a name free? resolves 'free', 'mine' or 'taken'
function nameFree(v){const k=nameKey(cleanName(v)),me=uid(),K=knownNames();
  if(Object.entries(K).some(([id,n])=>id!==me&&nameKey(cleanName(n))===k))return Promise.resolve('taken');
  return db.ref('names/'+k).once('value').then(s=>{const w=s.val();return !w?'free':w===me?'mine':'taken'})}
// saves a name for the account: the first one (t 0) or a change (t now). Resolves the name, or rejects with a message
function claimName(v,first){const id=uid(),n=fmtName(v),k=nameKey(n),bad=nameProblem(n);
  if(bad)return Promise.reject(new Error(bad));if(!id||!db)return Promise.reject(new Error('Sign in first.'));
  return nameFree(n).then(f=>{if(f==='taken')throw new Error('Taken. Try another name.');
    const up={['names/'+k]:id,['pnames/'+id]:{n,k,t:first?0:TS()},['users/'+id+'/profile']:{name:n}};
    if(MYP&&MYP.k&&MYP.k!==k)up['names/'+MYP.k]=null;
    return db.ref().update(up).catch(()=>{throw new Error('Could not save your name. Try again.')})})
   .then(()=>{MYP={n,k,t:first?0:Date.now()};NAMES[id]=n;put('gm-pnames',NAMES);setName(n);changed('myname');return n})}
// the first name, when you sign in for the first time (also used by Countries and Capitals)
function firstName(v){const id=uid();if(!id||!db)return Promise.reject(new Error('Sign in first.'));
  return db.ref('users/'+id+'/profile').once('value').then(s=>{const x=s.val();if(x&&x.name){setName(x.name);return x.name}return claimName(v,true)})}
// when the name can be changed again (0 = now)
const nextChange=()=>MYP&&MYP.t?Math.max(0,MYP.t+NAME_MS-Date.now()):0;
// the name window: the first time (no Close, it must be chosen) or a change from the Menu
function nameWindow(first){const cur=first?((user.displayName||'').trim().split(/\s+/)[0]||'').slice(0,16):name,wait=first?0:nextChange();
  const when=wait?new Date(Date.now()+wait).toLocaleDateString('en-GB',{day:'numeric',month:'long'}):'';
  const note=first?'It appears in the daily ranking of every game. Nobody else can have the same name. You can change it later in the Menu, once every '+NAME_DAYS+' days.'
    :'3 to 16 letters, numbers or spaces. Nobody else can use the same name. You can change it once every '+NAME_DAYS+' days.';
  const body=wait?'<p class="gm-nmwait">You changed your name recently. You can change it again on <b>'+esc(when)+'</b>.</p>'
    :'<label class="gm-lab" for="gm-name">Your name in Geomingo</label><input id="gm-name" class="gm-input" maxlength="16" autocomplete="nickname" placeholder="Your name" value="'+esc(cur)+'">'+
     '<p class="gm-nmst" aria-live="polite"></p><p class="gm-note" style="text-align:left">'+note+'</p>'+
     '<button class="gm-big coral" data-gm-act="savename" disabled>Save name</button>';
  const box=G.openWindow('<div class="gm-res gm-namebox"><div class="gm-band">'+bico('user')+'<b>'+(first?'Welcome aboard':'Change name')+'</b></div><div class="gm-rbody">'+body+
    (first?'':'<button class="gm-text" data-gm-act="close">Close</button>')+'</div></div>',first?'Choose your name':'Change name');
  const inp=box.querySelector('#gm-name');if(!inp)return;
  const st=box.querySelector('.gm-nmst'),btn=box.querySelector('[data-gm-act="savename"]');let ask=0,tm=0;
  const show=(cls,t,okay)=>{st.className='gm-nmst'+(cls?' '+cls:'');st.textContent=t;inp.classList.toggle('bad',cls==='bad');inp.classList.toggle('good',cls==='good');btn.disabled=!okay};
  const check=()=>{clearTimeout(tm);const n=cleanName(inp.value),bad=nameProblem(n),me=++ask;
    if(!first&&fmtName(n)===name){show('','This is your name now.',false);return}
    if(bad){show(n?'bad':'',n?'✗ '+bad:'',false);return}
    show('','Checking…',false);
    tm=setTimeout(()=>nameFree(n).then(f=>{if(me!==ask)return;f==='taken'?show('bad','✗ Taken. Try another name.',false):show('good','✓ '+fmtName(n)+(f==='mine'?' is yours':' is free'),true)})
      .catch(()=>{if(me===ask)show('','',true)}),300)};
  const save=()=>{if(btn.disabled)return;btn.disabled=true;
    (first?firstName(inp.value):claimName(inp.value)).then(()=>{G.closeWindow();if(first&&!OWN)Object.keys(ADAPT).forEach(syncGame);changed()})
      .catch(e=>{show('bad','✗ '+((e&&e.message)||'Could not save your name. Try again.'),false)})};
  box._acts={savename:save};inp.addEventListener('input',check);inp.addEventListener('keydown',e=>{if(e.key==='Enter')save()});
  check();setTimeout(()=>inp.focus(),50)}
function askName(){nameWindow(true)}
// Change name (Menu): reads when it was last changed first, so the 30 days are shown right
function changeMyName(){const id=uid();if(!id||!db){say('One moment, signing you in…');return}
  db.ref('pnames/'+id).once('value').then(s=>{if(uid()!==id)return;MYP=s.val();nameWindow(false)}).catch(()=>nameWindow(false))}

/* ---- keeping the account and this device in step ---- */
function syncAll(){if(!uid()||!db)return;syncPass();syncDays();lostDaily();if(OWN)archRank();
  // the ranking rows of past days go once the account's days are here
  else Promise.all([...Object.keys(ADAPT).map(syncGame),syncGrid('daily','bl-hist'),syncGrid('capitals/daily','cc-hist')]).then(()=>{synced=true;archRank()});syncArch()}
/* A finished daily this device still has whole (bl-daily, cc-daily, sil-daily keep the last one played) but lost from its history
   (Héctor 2027-01-02, Seb: a half-played copy in the account had replaced the finished grid) goes back into it. */
let synced=false;
function lostDaily(){const k=T();['bl','cc'].forEach(p=>{const x=json(p+'-daily'),S=x&&x.S,d=x&&x.date,h=json(p+'-hist')||{};
    if(!S||!S.over||!/^\d{4}-\d{2}-\d{2}$/.test(d||'')||d>=k||S.daily!==d||S.archive||S.guest||(h[d]&&h[d].f!==0))return;const P=(S.players||[])[0];if(!P||!Array.isArray(S.cells))return;
    h[d]={s:P.score||0,c:P.cells||0,n:S.n,g:S.cells.map(c=>c.o>=0?'1':'0').join(''),d:h[d]&&h[d].d||ls.get(p+'-pid')||'x',f:1,w:S.lives!=null?Math.max(0,5-S.lives):(S.wrong||0)};put(p+'-hist',h)});
  const x=json('sil-daily'),S=x&&x.normal,sm=json('sil-miss')||{};
  if(S&&S.over&&Array.isArray(S.qs)&&/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')&&!(sm[x.date]&&sm[x.date].normal!=null)){
    (sm[x.date]=sm[x.date]||{}).normal=S.qs.reduce((n,q)=>n+(q.tries||[]).length,0);put('sil-miss',sm)}}
// Countries and Capitals keep their days in the account themselves (users/<uid>/daily, users/<uid>/capitals/daily), but only
// when you open them: here (the home page, the other games) the account's days are copied to this device too,
// so a grid played on another device shows as played everywhere at once. Only the stats line, never the whole game (j).
// A grid finished here is never replaced by a half-played copy in the account (f 0): the finished one goes to the account instead
// (past days; today's goes through the game's own recordDaily)
function syncGrid(path,key){const id=uid(),ref=db.ref('users/'+id+'/'+path);
  return ref.once('value').then(s=>{if(uid()!==id)return;const R=s.val()||{},h=json(key)||{};let moved=false;
    for(const [d,v] of Object.entries(R)){if(!v||typeof v!=='object')continue;const {j,...e}=v;
      if(v.f===0&&h[d]&&h[d].f!==0){if(d<T())upGrid(ref,d,h[d],key);continue}
      if(JSON.stringify(h[d])!==JSON.stringify(e)){h[d]=e;moved=true}}
    if(moved){put(key,h);changed('adopt')}}).catch(()=>{})}
function upGrid(ref,d,e,key){const x=json(key.slice(0,2)+'-daily'),j=x&&x.date===d&&x.S&&x.S.over&&x.S.daily===d?{j:JSON.stringify(x.S)}:{};
  ref.child(d).transaction(cur=>cur&&cur.f!==0?undefined:Object.assign({},e,j,{f:1,d:cur&&cur.d||e.d||'x'})).catch(()=>{})}
/* ---- Archive games in the account (Héctor 2026-11-23: "en archive tengo que poder ver todas las partidas jugadas de todos
   los juegos en mi usuario"): a past day played from the Archive shows as played on every device you sign in on.
   Connections, Top 10, Silhouette, Customs, Flag Pie, Impostor, Compass: until now their archive games stayed on the device
   that played them (cx-arch, t10-arch…); now each finished one is also kept in users/<uid>/arch/<game>/<day> ({j: the whole
   game, pd: the day it was played}) and comes back from there. The account's game wins (one try each per account).
   Countries and Capitals already keep theirs in users/<uid>(/capitals)/archive (grid/engine.js), but read them only when the
   game is opened: here they come to this device too, so the home page's Archive calendar shows them at once. */
function syncArch(){const id=uid();if(!id||!db||TEST)return;const k=T();
  G.GAMES.forEach(g=>{if(!g.arch||g.id==='borderline'||g.id==='citygrid')return;const ref=db.ref('users/'+id+'/arch/'+g.id);
    ref.once('value').then(s=>{if(uid()!==id)return;const R=s.val()||{},a=json(g.arch)||{},up={};let moved=false;
      for(const [d,v] of Object.entries(R)){if(!v||typeof v.j!=='string')continue;
        try{const x=JSON.parse(v.j);if(!G.archDone(x)||JSON.stringify(a[d])===v.j)continue;a[d]=x;moved=true}catch(e){}}
      for(const d in a){const x=a[d];if(!R[d]&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<k&&G.archDone(x))
        up[d]=Object.assign({j:JSON.stringify(x)},/^\d{4}-\d{2}-\d{2}$/.test(x.pd||'')?{pd:x.pd}:{})}
      if(moved){put(g.arch,a);changed('adopt')}
      // each day once: a day already in the account is never written over
      for(const d in up)ref.child(d).transaction(cur=>cur?undefined:up[d]).catch(()=>{})}).catch(()=>{})});
  if(!OWN)[['','bl-arch'],['/capitals','cc-arch']].forEach(([fb,key])=>{
    db.ref('users/'+id+fb+'/archive').once('value').then(s=>{if(uid()!==id)return;const R=s.val()||{},a=json(key)||{};let moved=false;
      for(const [d,v] of Object.entries(R)){if(!v||v.f!==1||typeof v.j!=='string'||a[d]&&a[d].over&&(a[d].adopted===v.d+v.s||!a[d].adopted&&v.d===ls.get(key.slice(0,2)+'-pid')))continue;
        try{const x=JSON.parse(v.j);if(!x||!x.over)continue;x.adopted=v.d+v.s;a[d]=x;moved=true}catch(e){}}
      if(moved){put(key,a);changed('adopt')}}).catch(()=>{})})}
// GeoPass: the account's stamps, plus the ones collected here as a guest (once)
const asList=x=>Array.isArray(x)?x.filter(Boolean):x?Object.values(x):[];
function syncPass(){const id=uid(),ref=db.ref('users/'+id+'/pass');
  ref.once('value').then(s=>{if(uid()!==id)return;const R=s.val(),L=G.pass(),since=(a,b)=>!a?b:!b?a:a<b?a:b;let M;
    if(!R)M={n:L.n,since:L.since,list:L.list};
    else if(L.u===id)M={n:Math.max(R.n||0,L.n),since:since(R.since,L.since),list:asList(R.list).length>=L.list.length?asList(R.list):L.list};
    else M={n:(R.n||0)+L.n,since:since(R.since,L.since),list:[...asList(R.list),...L.list].sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0).slice(-240)};
    // the atlas (which games stamped each country): both sides together, plus what the stamps list says
    // (from the launch on, Héctor 2026-12-20: the new atlas, atlasS, from the stamps since the launch; the beta's atlas is kept as it is)
    const AK=G.ATLAS_KEY?G.ATLAS_KEY():'atlas',ML=AK==='atlas'?M.list:M.list.filter(x=>x&&G.inSeason(x.d));
    const A=Object.assign({},G.atlasFromList?G.atlasFromList(ML):{});[R&&R[AK],G.atlas(L)].forEach(o=>{for(const c in o||{})A[c]=(A[c]||0)|(+o[c]||0)});
    if(AK!=='atlas'){const B=Object.assign({},R&&R.atlas||{});for(const c in L.atlas||{})B[c]=(B[c]||0)|(+L.atlas[c]||0);M.atlas=B}
    M[AK]=A;
    put('gm-pass',Object.assign({},M,{u:id}));ref.set(M).catch(()=>{});G.refreshPass();changed()}).catch(()=>{})}
G.onStamp(x=>{const id=uid(),p=json('gm-pass');if(!id||!db||!p||p.u!==id)return;
  db.ref('users/'+id+'/pass').transaction(cur=>{cur=cur||{n:0,since:x.d,list:[]};const l=asList(cur.list);l.push(x);
    const AK=G.ATLAS_KEY?G.ATLAS_KEY():'atlas',at=Object.assign({},cur[AK]||{}),b=x.c&&(G.ABIT?G.ABIT(x.g):G.GBIT[x.g]);if(b)at[x.c]=(at[x.c]||0)|b;
    return Object.assign({},cur,{n:(cur.n||0)+1,since:cur.since||x.d,list:l.slice(-240),[AK]:at})}).catch(()=>{});
  markToday()});
// the days you played (the streak): every device's, together
function syncDays(){const id=uid(),ref=db.ref('users/'+id+'/days');
  ref.once('value').then(s=>{if(uid()!==id)return;const R=s.val()||{},L=G.days(),up={};
    L.forEach(d=>{if(!R[d])up[d]=1});if(up[T()]&&marked!==id+T()){marked=id+T();firstToday(R,T())}put('gm-days',[...new Set([...Object.keys(R),...L])].sort().slice(-400));
    if(Object.keys(up).length)ref.update(up).catch(()=>{});changed()}).catch(()=>{})}
let marked='';
function markToday(){const k=T(),id=uid();if(!id||marked===id+k)return;marked=id+k;const ref=db.ref('users/'+id+'/days');
  // the first game of the day of a signed-in player: counted for /stats (played today · first day ever · back after 7+ days away)
  ref.once('value').then(s=>{const R=s.val()||{};if(R[k])return;
    firstToday(R,k);ref.child(k).set(1).catch(()=>{})}).catch(()=>{ref.child(k).set(1).catch(()=>{})})}
// (the last day before today comes from the streak days and the GeoPass stamps, which go back further)
function firstToday(R,k){count('_players','play');
  db.ref('users/'+uid()+'/pass').once('value').then(s=>{const P=s.val()||{},ds=Object.keys(R).concat(asList(P.list).map(x=>x&&x.d));
    const prev=ds.filter(d=>d&&d<k).sort().pop()||(P.since&&P.since<k?P.since:'');
    if(!prev)count('_players','new');else if((Date.parse(k)-Date.parse(prev))/864e5>=7)count('_players','back');
    // coming back after the first day: day 1 = the next day, week = any day 7 to 13 days after it (counted on the first day)
    const first=ds.concat(P.since||[]).filter(d=>d&&d<k).sort()[0],gap=first?Math.round((Date.parse(k)-Date.parse(first))/864e5):0;
    if(gap===1)count('_players','d1',first);
    if(gap>=7&&gap<=13&&!ds.some(d=>d&&d<k&&Math.round((Date.parse(d)-Date.parse(first))/864e5)>=7))count('_players','d7',first)}).catch(()=>{})}
// a game's daily results: the account's days come here, this device's other days go there;
// today's game played here joins the account (and the ranking) unless the account already played it
function syncGame(g){const id=uid(),A=ADAPT[g],ref=db.ref('users/'+id+'/hist/'+g),k=T();
  return ref.once('value').then(s=>{if(uid()!==id)return;const R=s.val()||{},up={};let moved=false;
    // Silhouette's wrong answers (sil-miss) come from the account too, so its km are the same on every device
    const sil=g==='sil-normal',sm=sil&&json('sil-miss')||{},miss=d=>sm[d]&&sm[d].normal;
    if(sil){let n=0;for(const [d,v] of Object.entries(R))if(v&&v.r&&v.r.m!=null&&miss(d)==null){(sm[d]=sm[d]||{}).normal=+v.r.m||0;n=1}if(n){put('sil-miss',sm);moved=true}}
    for(const [d,v] of Object.entries(R))if(v&&v.e!=null&&JSON.stringify(A.get(d))!==JSON.stringify(v.e)){A.put(d,v.e);moved=true}
    for(const d of A.dates())if(!R[d]&&d!==k&&A.get(d)!=null)up[d]=Object.assign({e:A.get(d)},sil&&miss(d)!=null?{r:{s:A.get(d),m:miss(d)}}:{});
    if(Object.keys(up).length)ref.update(up).catch(()=>{});
    const r=R[k];
    if(r&&r.j){try{if(A.adopt(JSON.parse(r.j)))moved=true}catch(e){}if(r.r&&r.d)submit(g,k,r.r)}
    else if(!r)record(g);
    if(moved)changed('adopt');holdOff(g)}).catch(()=>holdOff(g))}
// today's game just ended on this device (each game calls Geomingo.account.done(id))
function record(g){const id=uid(),A=ADAPT[g],k=T(),t=A&&A.today();if(!id||!db||TEST||!t)return;markToday();
  const e=A.get(k),entry={e:e==null?null:e,j:JSON.stringify(t.j),r:t.r,d:k};
  db.ref('users/'+id+'/hist/'+g+'/'+k).transaction(cur=>cur?undefined:entry)
    .then(x=>{if(x.committed)submit(g,k,t.r);else syncGame(g)}).catch(()=>{})}
// a past day's whole finished game, as the account kept it when it was played (users/<uid>/hist/<game>/<day>/j); null for a
// guest, a day played before it was kept, or no answer in 8 s. The Archive shows it instead of only the result (Héctor 2026-12-18)
let dayWhy='';
// while a past day's game is fetched the page shows "Opening…" and not the screen that was there before (Héctor 2026-12-18)
function dayWait(on){const h=document.documentElement;if(on&&!document.getElementById('gm-open-css')){const st=document.createElement('style');st.id='gm-open-css';
    st.textContent='html.gm-open #app{position:relative}html.gm-open #app>:not(.gm-top):not(.gm-bar){visibility:hidden}html.gm-open #app::after{content:"Opening…";position:absolute;left:0;right:0;top:132px;text-align:center;color:var(--muted,#9aa3b8);font-size:15px}';document.head.appendChild(st)}
  h.classList.toggle('gm-open',!!on)}
function dayGame(g,k){dayWhy='';dayWait(true);return new Promise(r0=>{const res=x=>{dayWait(false);r0(x)};let n=0;const go=()=>{if(user===undefined&&!failed&&n++<40){setTimeout(go,200);return}
    const id=uid();if(!id||!db){dayWhy=id?'no connection':'not signed in';res(null);return}
    const t=setTimeout(()=>{dayWhy='no answer';res(null)},8000);
    db.ref('users/'+id+'/hist/'+g+'/'+k).once('value').then(v=>{clearTimeout(t);const r=v.val();let x=null;
      if(!r)dayWhy='no entry for this day';else if(!r.j)dayWhy='entry has only the result';else{try{x=JSON.parse(r.j);dayWhy='found, but not usable'}catch(e){dayWhy='unreadable'}}
      res(x)}).catch(e=>{clearTimeout(t);dayWhy='read refused';res(null)})};go()})}
function done(g){G.stat('fin','daily');if(uid())record(g);else changed()}
/* ---- archive games join the ranking of their own day (Héctor 2026-11-16: "suman puntos para el día que tocaba") ----
   every finished archive game on this device (G.ARL: its ranking path and row) goes once to lb/<game>/<day>/<uid>, marked
   ar:1 with pd (the day it was played). The rules keep one row per account and day, so a day already there stays as it is.
   gm-archlb {u, s: {path/day: 1}}: what was sent (or refused) from here. Rows marked ar give no medal or place (featsOf, placeIn). */
/* A daily played on its own day whose result never reached the ranking (no connection, page closed too soon) goes the same way
   (Héctor 2027-01-02: Seb's GeoPass had 575 km more than the ranking). pastRows: this device's finished dailies of past days,
   from the same histories as the GeoPass (G.ledger), as ranking rows. Only from the launch on (inSeason). Silhouette's
   mistakes are looked up in the account first; known nowhere, they count as none, as in the GeoPass. */
function pastRows(k){const out=[],each=(key,f)=>{const h=json(key)||{};for(const d in h)if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<k&&d>=LAUNCH_DAY&&h[d]){const x=f(h[d],d);if(x)out.push([x[0]+'/'+d,x[1]])}};
  [['bl-hist','leaderboard'],['cc-hist','lb/capitals']].forEach(([key,p])=>each(key,e=>e.f!==0&&[p,Object.assign({s:+e.s||0,c:+e.c||0,n:+e.n||4},e.w!=null?{w:+e.w||0}:{})]));
  each('cx-hist',e=>['lb/connections',{s:e.f!=null?+e.f||0:e.w?4:0,m:(+e.m||0)+(+e.h||0)}]);
  each('t10-hist',e=>e.l!=null&&['lb/top10',{s:+e.f||0,m:Math.max(0,5-e.l)}]);
  const sm=json('sil-miss')||{};each('sil-hist',(e,d)=>typeof e.normal==='number'&&(sm[d]&&sm[d].normal!=null||synced)&&['lb/sil-normal',{s:e.normal,m:+(sm[d]||{}).normal||0}]);
  [['cu-hist','customs'],['fp-hist','flagpie'],['im-hist','impostor'],['cm-hist','compass']].forEach(([key,g])=>each(key,e=>['lb/'+g,Object.assign({s:+e.p||0,r:+e.r||0},e.x3?{x3:1}:{})]));
  return out}
// the home page keeps past days of the ranking for hours (gm-rankdays): a day that just got a row from here is asked again
function dropRankDay(d){(G.rankDrop=G.rankDrop||new Set()).add(d);const c=json('gm-rankdays');if(c&&c[d]){delete c[d];put('gm-rankdays',c)}}
let archBusy=false;
function archRank(){const id=uid();if(!id||!db||TEST||!name||archBusy||!G.ARL)return;const k=T(),c=json('gm-archlb'),S=c&&c.u===id&&c.s?c:{u:id,s:{}},todo=[];
  G.GAMES.forEach(g=>{const f=G.ARL[g.id],a=f&&g.arch&&json(g.arch);if(!a||typeof a!=='object')return;
    for(const d in a){const x=a[d];if(!G.archDone(x)||!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>=k)continue;const key=f[0](x)+'/'+d;if(!S.s[key])todo.push([key,f[1](x),x.pd])}});
  pastRows(k).forEach(([key,r])=>{if(!S.s[key]&&!todo.some(x=>x[0]===key))todo.push([key,r])});
  if(!todo.length)return;archBusy=true;
  const mark=key=>{const c2=json('gm-archlb'),M=c2&&c2.u===id&&c2.s?c2:{u:id,s:{}};M.s[key]=1;put('gm-archlb',M)};
  Promise.all(todo.map(([key,r,pd])=>db.ref(key+'/'+id).set(Object.assign({name:name.slice(0,16),t:TS(),ar:1},r,/^\d{4}-\d{2}-\d{2}$/.test(pd||'')?{pd}:{}))
    .then(()=>{mark(key);dropRankDay(key.slice(-10))},e=>{if(/permission/i.test(String(e&&(e.code||e.message))))mark(key)})))
    .then(()=>{archBusy=false;if(uid()===id)changed()})}

/* ---- opening a game on a device that was signed in last time: today's game stays behind "Opening today's game…"
   until the account's game of today has come (at most 5 s), so an empty game never flashes before the one played
   on another device (Héctor 2026-11-14). Not when today's game is already finished here, in test mode or from an invite link.
   Countries and Capitals do the same in their own pages. ---- */
waitFor=new Set((()=>{const m=location.pathname.match(/\/(connections|top10|silhouette|customs|flagpie|impostor|compass)\//);
  if(!m||!(LAST&&LAST.u)||TEST||ROOM_LINK)return [];
  return (m[1]==='silhouette'?['sil-normal']:[m[1]])   // Silhouette's daily is the Normal board only (since 25 Oct 2026)
    .filter(g=>!ADAPT[g].today())})());
function holdOff(g){if(g)waitFor.delete(g);else waitFor.clear();if(!waitFor.size)document.documentElement.classList.remove('gm-wait')}
if(waitFor.size){document.documentElement.classList.add('gm-wait');
  const st=document.createElement('style');
  st.textContent='html.gm-wait #app{position:relative}html.gm-wait #app>:not(.gm-top):not(.gm-bar){visibility:hidden}'+
    'html.gm-wait #app::after{content:"Opening today\'s game…";position:absolute;left:0;right:0;top:132px;text-align:center;color:var(--muted,#9aa3b8);font-size:15px}';
  document.head.appendChild(st);setTimeout(()=>holdOff(),5000)}

/* ---- the daily rankings: lb/<game>/<date>/<uid> = {name, s, m, t}; anyone can read them,
   each account writes its own result once (the database rules refuse a second write) ---- */
// the last rows seen of today's rankings (gm-lbc) are shown while the live ones load, instead of "Loading…"
const LB={},lbRef={},sent={};
(()=>{const c=json('gm-lbc')||{};for(const g in c)if(c[g]&&c[g].date===T()&&c[g].rows)LB[g]={date:c[g].date,rows:G.fairRows(c[g].rows,c[g].date),old:true}})();
function keepLB(g){const c=json('gm-lbc')||{};for(const k in c)if(!c[k]||c[k].date!==T())delete c[k];
  c[g]={date:LB[g].date,rows:LB[g].rows};put('gm-lbc',c)}
function submit(g,k,r){const id=uid();if(!id||!name||TEST||k!==T())return;const key=id+g+k;
  if(sent[key]||(LB[g]&&LB[g].date===k&&LB[g].rows&&LB[g].rows[id]))return;sent[key]=1;
  const sec=G.clock&&G.clock.secs(g.indexOf('sil-')===0?'silhouette':g,k);
  db.ref('lb/'+g+'/'+k+'/'+id).set(Object.assign({name:name.slice(0,16),s:r.s,m:r.m||0,t:TS()},r.r!=null?{r:r.r}:{},r.x3?{x3:1}:{},sec?{sec}:{})).catch(()=>{})}
function watch(g){if(!ok||TEST)return;const k=T();if(lbRef[g]&&lbRef[g].day===k)return;
  if(lbRef[g])lbRef[g].off();if(!(LB[g]&&LB[g].date===k))LB[g]={date:k,rows:null};lbRef[g]=db.ref('lb/'+g+'/'+k);lbRef[g].day=k;
  lbRef[g].on('value',s=>{LB[g]={date:k,rows:G.fairRows(s.val()||{},k)};keepLB(g);backfill(Object.entries(LB[g].rows).map(([id,r])=>[id,r&&r.name]));changed()},()=>{LB[g]={date:k,rows:null,off:true};changed()})}
// from G.KM_FROM the ranking is by the game's points (the same table as the km), then fewer mistakes, then who finished first
const PTS={connections:r=>G.cxPts(r.s,r.m,r.h,T()),top10:r=>G.KM.top10(r.s,r.m,T()),'sil-normal':r=>G.KM.sil(r.s,r.m,T()),
  customs:r=>G.KM.cl3(r.r,r.s,T(),r.x3,5),flagpie:r=>G.KM.cl3(r.r,r.s,T(),r.x3,5),compass:r=>G.KM.cl3(r.r,r.s,T(),r.x3,5),impostor:r=>G.KM.imp(r.r,r.s,T(),r.x3)};
// a row never counts for more than one game can give (120 km: 100 + 20 perfect)
const rankPts=(g,r)=>PTS[g]&&G.newKm(T())?Math.max(0,Math.min(120,+PTS[g](r)||0)):r.s;
const sorted=g=>Object.entries((LB[g]&&LB[g].rows)||{}).map(([id,v])=>Object.assign({id},v)).sort((a,b)=>rankPts(g,b)-rankPts(g,a)||b.s-a.s||(a.m||0)-(b.m||0)||(a.t||0)-(b.t||0));
function mine(g){const me=meId();if(!me)return null;watch(g);const rows=sorted(g),i=rows.findIndex(r=>r.id===me);
  return i<0?null:{rank:i+1,total:rows.length,top:Math.max(1,Math.round((i+1)/rows.length*100))}}
// one line for the home screen: "#3 of 12 today · top 25%"
function rankLine(g){if(TEST||who()===undefined)return '';watch(g);const m=mine(g),n=sorted(g).length;
  return m?'<span class="hrank"><b>#'+m.rank+'</b> of '+m.total+' today · top '+m.top+'%</span>'
    :n?'<span class="hrank">'+n+' player'+(n===1?'':'s')+' in today\'s ranking</span>':''}
// today's ranking: the top 10, plus your own row further down. o: {title, what ("list"), score: r=>[main, small], how: one line on how the km are counted}
/* ---- the curve: where today's km put you among ALL players, guests included (Héctor 2026-11-27) ----
   dist/<day>/<game id>/b0…b11 = how many players finished today's daily with 0-9, 10-19 … 90-99, exactly 100, and 120 (perfect) km (one count per player and game;
   gm-dist {d, g: [ids]} remembers which ones this device already sent). Anyone can read it; nothing in it names anyone. */
const DIST={},DG={},distRef={},bucketOf=km=>km>100?11:Math.min(10,Math.floor(km/10));
const DISTID={'sil-normal':'silhouette',leaderboard:'borderline','lb/capitals':'citygrid'};
const distBusy={};
// the day's count of this game is marked as sent only once the database has accepted it (the rules may refuse it; it is then tried again next time)
// the guest row is sent from the done screen only (it knows the answers text); gm-dg remembers which games of the day were sent
const dgBusy={};
// gm-dg marks the game as sent only once the database has accepted the row (a lost connection or a closed page used to lose it for good: the list then showed "30–39 km" instead of the exact km)
function dgPut(id,small){if(!db||who()!==null||!small||!G.playedToday(id)||dgBusy[id])return;const k=T();let x=json('gm-dg');if(!x||x.d!==k||!Array.isArray(x.g))x={d:k,g:[]};if(x.g.includes(id))return;
  dgBusy[id]=1;const km=+((G.geo().today||{})[id])||0,kk=Math.min(120,Math.max(0,Math.round(km)));
  db.ref('dg/'+k+'/'+id).push({k:kk,t:String(small).slice(0,12)}).then(()=>{let y=json('gm-dg');if(!y||y.d!==k||!Array.isArray(y.g))y={d:k,g:[]};if(!y.g.includes(id))y.g.push(id);put('gm-dg',y)}).catch(()=>{}).then(()=>{delete dgBusy[id]})}
function distPut(id,small){if(!COUNT||!db||!G.playedToday(id)||distBusy[id])return;const k=T();let x=json('gm-dist');if(!x||x.d!==k||!Array.isArray(x.g))x={d:k,g:[]};if(x.g.includes(id))return;
  distBusy[id]=1;const km=+((G.geo().today||{})[id])||0;
  // a player without an account also leaves the exact km (dg/<day>/<game>/<random key> = km), so the list can show "Guest traveller · 4/5 · 87 km" (t = the small text of a signed-in row: answers and +20); nobody is named

  db.ref('dist/'+k+'/'+id+'/b'+bucketOf(km)).set(firebase.database.ServerValue.increment(1)).then(()=>{let y=json('gm-dist');if(!y||y.d!==k||!Array.isArray(y.g))y={d:k,g:[]};if(!y.g.includes(id))y.g.push(id);put('gm-dist',y)}).catch(()=>{}).then(()=>{delete distBusy[id]})}
function distWatch(id){if(!ok||TEST)return;const k=T();if(distRef[id]&&distRef[id].day===k)return;if(distRef[id])distRef[id].off();
  distRef[id]=db.ref('dist/'+k+'/'+id);distRef[id].day=k;
  distRef[id].on('value',s=>{const v=s.val()||{},b=[];for(let i=0;i<=11;i++)b.push(+v['b'+i]||0);DIST[id]={date:k,b};
    const c=json('gm-distc');put('gm-distc',{d:k,c:Object.assign(c&&c.d===k?c.c:{},{[id]:b})});changed('dist')},()=>{});
  db.ref('dg/'+k+'/'+id).on('value',s=>{DG[id]={date:k,km:Object.values(s.val()||{}).map(x=>x&&typeof x==='object'?{k:+x.k,t:typeof x.t==='string'?x.t:''}:{k:+x,t:''}).filter(x=>x.k>=0&&x.k<=120)};changed('dist')},()=>{})}
// the last counts seen on this device: the card shows at once and is corrected when Firebase answers
function distCached(id){if(DIST[id]&&DIST[id].date===T())return;const c=json('gm-distc');if(c&&c.d===T()&&c.c&&Array.isArray(c.c[id])&&c.c[id].length===12)DIST[id]={date:c.d,b:c.c[id]}}
// the card's top: "You beat 83% of players today" and a bell curve with you on it. Nothing until at least 5 players have finished.
function curveHTML(id,inner,small){id=DISTID[id]||id;if(TEST||failed||!G.playedToday(id))return '';distCached(id);if(ok){distWatch(id);distPut(id,small);dgPut(id,small)}
  const D=DIST[id];if(!D||D.date!==T())return '';const b=D.b,tot=b.reduce((a,c)=>a+c,0);
  // under 5 players: the pioneer card, never the old list. #N = the order in which players finished today (guests included)
  if(tot<5){const pk=Math.min(120,+((G.geo().today||{})[id])||0),u0=who();
    return '<section class="cvcard"><h3>Ranking · today</h3><p class="pn-t">You\'re traveller <b>#'+Math.max(1,tot)+'</b> today 🎉</p><p class="pn-s">Ranking opens at 5 players</p><div class="pn-km"><big>'+EU(pk)+'</big><span>km today</span></div>'+(u0===null?'<button class="primary" data-gm-signin>Sign in to join the ranking</button>':'')+'</section>'}
  const km=Math.min(120,+((G.geo().today||{})[id])||0),mb=bucketOf(km);let below=0;for(let i=0;i<mb;i++)below+=b[i];
  let top=0;b.forEach((c,i)=>{if(c)top=i});
  // you are in the list too: count only the OTHER players; players in your own bar count half
  const pct=Math.max(1,Math.min(99,Math.round(100*(below+Math.max(0,b[mb]-1)/2)/Math.max(1,tot-1)))),
    line=mb===top&&b[mb]===1?'You\'re <b>#1</b> today 🏆':mb===top&&mb===11?'You\'re joint <b>#1</b> today 🏆':'You beat <b>'+pct+'%</b> of players today';
  const W=330,H=104,B=H-4,bw=(W-12)/12,mx=Math.max(...b)||1,x0=6+bw/2;
  const bars=b.map((c,i)=>{const h=Math.max(c?3:1.5,c/mx*(H-44));return '<rect x="'+(6+i*bw+2).toFixed(1)+'" y="'+(B-h).toFixed(1)+'" width="'+(bw-4).toFixed(1)+'" height="'+h.toFixed(1)+'" rx="3" class="'+(i===mb?'crv-me':i===11?'crv-p':'crv-b')+'"/>'}).join('');
  const sx=6+11*bw+bw/2,sy=B-Math.max(b[11]?3:1.5,b[11]/mx*(H-44))-9,sp=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,R=i%2?3.6:8;sp.push((sx+R*Math.cos(a)).toFixed(1)+','+(sy+R*Math.sin(a)).toFixed(1))}
  const mh=Math.max(b[mb]?3:1.5,b[mb]/mx*(H-44));
  return '<section class="cvcard"><h3>How you compare · today</h3><div class="crv"><p class="crv-t">'+line+'</p><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Where you stand among today\'s players">'+bars+
    '<polygon points="'+sp.join(' ')+'" class="crv-s"/><text x="'+(6+mb*bw+bw/2).toFixed(1)+'" y="'+(B-mh-6-(mb===11?18:0)).toFixed(1)+'" text-anchor="middle" class="crv-y">YOU</text></svg>'+
    '<div class="crv-x"><span style="left:'+(100*x0/W).toFixed(1)+'%">0</span><span style="left:'+(100*(6+5.5*bw)/W).toFixed(1)+'%">50</span><span style="left:'+(100*(6+10.5*bw)/W).toFixed(1)+'%">100</span><span style="left:'+(100*(6+11.5*bw)/W).toFixed(1)+'%">120</span></div>'+(inner?'<div class="lb cv-lb">'+inner+'</div>':'')+'</div></section>'}
// players without an account have no row, but the bars count them: this adds them to a ranking as guest rows (exact km if they left it, else the bar's 10-km range). real = the signed-in rows, kmOf = their km. Used by every game.
function withGuests(g,real,kmOf){const D=DIST[DISTID[g]||g],b=D&&D.date===T()?D.b:null;if(!b)return real;
    const n=Array(12).fill(0);real.forEach(r=>{n[bucketOf(kmOf(r))]++});const out=real.map(r=>({k:kmOf(r),r}));
    const E=DG[DISTID[g]||g];((E&&E.date===T()&&E.km)||[]).forEach(x=>{const km=x.k,j=bucketOf(km);if(n[j]<b[j]){n[j]++;out.push({k:km,r:{guest:1,km,t:x.t}})}});
    b.forEach((c,j)=>{for(let q=n[j];q<c;q++)out.push({k:j<10?j*10:j===10?100:120,r:{guest:1,j}})});
    return out.sort((a,c)=>c.k-a.k||(a.r.guest?1:0)-(c.r.guest?1:0)).map(x=>x.r)}
function guestRowHTML(r,k){return '<li class="gst"><span class="rk">'+(k+1)+'</span><span class="nm">Guest traveller</span><span class="sq">'+esc(r.t||'')+'</span><span class="pt">'+(r.km!=null?EU(r.km):r.j<10?r.j*10+'–'+(r.j*10+9):r.j===10?'100':'120')+' km</span></li>'}
function rankingHTML(g,o){const u=who();if(TEST||u===undefined)return '';o=o||{};watch(g);const L=LB[g],gt=u===null&&ADAPT[g]&&ADAPT[g].today(),sm=gt&&o.score?(()=>{try{return o.score(gt.r)[1]}catch(e){return ''}})():'',cv0=curveHTML(g,'',sm),title=o.title||"Best 5 today";if(!cv0)return '';
  if(cv0.includes('pn-t'))return cv0;
  const wrap=inner=>curveHTML(g,inner,sm);
  if(!L||!L.rows)return wrap('<span class="label">'+esc(title)+'</span><p class="hint">'+(L&&L.off?'The ranking is not available right now.':'Loading…')+'</p>');
  const me=meId(),sc=o.score||(r=>[String(r.s),'']);
  // the list itself is drawn by rankCard, the same code Countries and Capitals use
  return rankCard(g,{sm,title,how:o.how,real:sorted(g),kmOf:r=>rankPts(g,r),isMe:r=>r.id===me,blur:u===null,
    row:r=>{const [a,b]=sc(r);return '<li class="'+(r.id===me?'me':'')+'"><span class="rk">'+r.k+'</span><span class="nm">'+esc(nameOf(r.id,r.name))+'</span><span class="sq">'+esc(b)+'</span><span class="pt">'+esc(a)+'</span></li>'},
    foot:i=>!u?'<button class="primary" data-gm-signin>Sign in to see the ranking</button>'+(ADAPT[g]&&ADAPT[g].today()?'<p class="hint">Your result is added when you sign in.</p>':'')
      :i<0?'<p class="hint">Your result joins the ranking when you finish today\'s '+esc(o.what||'game')+' signed in. Only your first try counts.</p>':''})}
// ONE "Best 5 today" card for all 9 games: bars + list. o = {sm, title, how, real (signed-in rows), kmOf, isMe, blur (guest: blurred top 3), row(r) with r.k = place, foot(i)}
function rankCard(g,o){const n=5,rows=withGuests(g,o.real,o.kmOf),i=rows.findIndex(o.isMe),
    row=(r,k)=>r.guest?guestRowHTML(r,k):o.row(Object.assign({},r,{k:k+1})),
    list=rows.slice(0,n).map(row).join('')+(i>=n?'<li class="gap">…</li>'+row(rows[i],i):'');
  return curveHTML(g,'<span class="label">'+esc(o.title||'Best 5 today')+(i>=0?'<b>You: #'+(i+1)+'</b>':'')+'</span>'+
    (rows.length?(o.blur?'<div class="lbblur"><ol class="lbl">'+rows.slice(0,3).map(row).join('')+'</ol></div>':'<ol class="lbl">'+list+'</ol>')+(o.how?'<p class="hint">'+esc(o.how)+'</p>':''):'<p class="hint">Nobody in today\'s ranking yet.</p>')+o.foot(i),o.sm||'')}

/* ---- the ranking visas of the GeoPass (Gold medal, First to arrive, Fastest of the day…) ----
   For every daily you played, once its day is over, that day's whole ranking is read once and what you did in it is kept
   on this device: gm-feats {u, r: {game: {day: [place, players, first to finish, fastest, your finish time]}}}.
   First, Fastest and the finish time only count a result with at least half right; Fastest compares the rows that carry
   the seconds the game took (sec, sent from 2026-11 on). mingo.js visas() reads it. */
const FEATS=[['borderline','leaderboard','bl-hist',r=>(+r.c||0)>=8,e=>e&&e.f!==0],['citygrid','lb/capitals','cc-hist',r=>(+r.c||0)>=8,e=>e&&e.f!==0],
  ['connections','lb/connections','cx-hist',r=>(+r.s||0)>=2,e=>!!e],['top10','lb/top10','t10-hist',r=>(+r.s||0)>=5,e=>!!e],
  ['silhouette','lb/sil-normal','sil-hist',r=>(+r.s||0)>=5,e=>e&&e.normal!=null],['customs','lb/customs','cu-hist',(r,d)=>(+r.s||0)>=(G.clNew(d,r.x3)?50:13),e=>!!e],
  ['flagpie','lb/flagpie','fp-hist',(r,d)=>(+r.s||0)>=(G.clNew(d,r.x3)?50:13),e=>!!e],['impostor','lb/impostor','im-hist',(r,d)=>(+r.s||0)>=(G.imp5(d)?50:G.impNew(d,r.x3)?45:15),e=>!!e],
  ['compass','lb/compass','cm-hist',(r,d)=>(+r.s||0)>=(G.clNew(d,r.x3)?50:13),e=>!!e]];
let featBusy=false;
const featStore=me=>{const c=json('gm-feats');return c&&c.u===me&&c.r?c:{u:me,r:{}}};
function featsOf(rows,me,half){const L=Object.entries(rows||{}).map(([id,v])=>Object.assign({id},v)).filter(r=>!r.ar),i=L.slice().sort(lbOrder).findIndex(r=>r.id===me);
  const q=L.filter(half),mine=L.find(r=>r.id===me),ok=!!mine&&half(mine),two=q.length>=2;
  const first=ok&&two&&q.reduce((a,b)=>(+b.t||Infinity)<(+a.t||Infinity)?b:a).id===me;
  const tq=q.filter(r=>typeof r.sec==='number'&&r.sec>0);
  const fast=ok&&two&&tq.length>0&&tq.reduce((a,b)=>b.sec<a.sec?b:a).id===me;
  return [i<0?0:i+1,L.length,first?1:0,fast?1:0,ok&&+mine.t||0]}
function scanFeats(){const me=uid();if(!me||!db||TEST||featBusy)return;const c=featStore(me),k=T(),todo=[];
  FEATS.forEach(([g,path,hk,half,played])=>{const h=json(hk)||{},have=c.r[g]=c.r[g]||{};
    Object.keys(h).forEach(d=>{if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<k&&!have[d]&&played(h[d]))todo.push([g,path,d,half])})});
  put('gm-feats',c);if(!todo.length)return;featBusy=true;
  const step=()=>{const x=todo.shift();if(!x||uid()!==me){featBusy=false;return}const [g,path,d,half]=x;
    db.ref(path+'/'+d).once('value').then(s=>{const c2=featStore(me);(c2.r[g]=c2.r[g]||{})[d]=featsOf(G.fairRows(s.val(),d),me,r=>half(r,d));put('gm-feats',c2);step()})
      .catch(()=>{featBusy=false})};
  step()}

/* ---- My stats: one card per way to play (statsPage below) ----
   The Daily card's cup is your best place in a daily ranking. The places come from the public rankings of the days you played
   (lbs[].path: lb/<game>, Countries' leaderboard, Capitals' lb/capitals), read once a day is over and kept here (gm-ranks);
   today's place counts too, but can still change until midnight. */
const RK={};
function ranksStore(){const id=meId(),c=json('gm-ranks');return c&&c.u===id&&c.r?c:{u:id,r:{}}}
const lbOrder=(a,b)=>b.s-a.s||(a.m||0)-(b.m||0)||(b.c||0)-(a.c||0)||(a.t||0)-(b.t||0);
function placeIn(rows,me){const l=Object.entries(rows||{}).map(([id,v])=>Object.assign({id},v)).filter(r=>!r.ar).sort(lbOrder),i=l.findIndex(r=>r.id===me);
  return [i<0?0:i+1,l.length]}
// every day you played: [place (0: not in it), players], today's from the live ranking; null while the account is unknown
function places(lbs){const me=meId();if(!me||!ok)return null;const c=ranksStore(),k=T(),out=[];let ask=false;
  for(const {path,dates} of lbs){const P=c.r[path]=c.r[path]||{};
    for(const d of dates){if(d>k)continue;
      if(d===k){const L=liveDay(path);if(L)out.push({d,p:placeIn(L,me)});continue}
      if(P[d]){out.push({d,p:P[d]});continue}
      const key=me+path+d;if(RK[key])continue;RK[key]=1;ask=true;
      db.ref(path+'/'+d).once('value').then(s=>{const c2=ranksStore();(c2.r[path]=c2.r[path]||{})[d]=placeIn(G.fairRows(s.val(),d),me);put('gm-ranks',c2);drawTrophies()}).catch(()=>{})}}
  if(ask)put('gm-ranks',c);return out}
// today's ranking, live (it can still change until midnight)
const TD={};
function liveDay(path){const k=T();if(!TD[path]||TD[path].day!==k){if(TD[path])TD[path].ref.off();
  const ref=db.ref(path+'/'+k);TD[path]={day:k,ref,rows:null};ref.on('value',s=>{TD[path].rows=G.fairRows(s.val()||{},k);drawTrophies()},()=>{})}
  return TD[path].rows}
// the cup: gold for a 1st place, silver for 2nd, bronze for 3rd, a plain outline before your first ranking
function cupSVG(tone,label,size){const f={1:'#D4AD4B',2:'#C3CBD6',3:'#C98A5A'}[tone]||'none',s=f==='none'?'var(--line)':f,lf=f==='none'?'var(--muted)':'#16202F';
  return '<svg class="gm-cup" width="'+size+'" height="'+size+'" viewBox="0 0 120 120" aria-hidden="true">'+
    '<path d="M30 18h60v22c0 20-13 36-30 36S30 60 30 40z" fill="'+f+'" stroke="'+s+'" stroke-width="3"/>'+
    '<path d="M30 26H14c0 18 8 28 20 30M90 26h16c0 18-8 28-20 30" fill="none" stroke="'+s+'" stroke-width="6" stroke-linecap="round"/>'+
    '<rect x="53" y="76" width="14" height="12" fill="'+s+'"/><rect x="38" y="88" width="44" height="9" rx="2" fill="'+s+'"/>'+
    '<rect x="32" y="97" width="56" height="13" rx="3" fill="var(--page)" stroke="'+s+'" stroke-width="2"/>'+
    (label?'<text x="60" y="53" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-size="'+(label.length>3?20:26)+'" fill="'+lf+'">'+esc(label)+'</text>':'')+'</svg>'}
const ordinal=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
const shortDate=d=>{const p=d.split('-');return +p[2]+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+p[1]-1]};
// the medal of the Solo card and the ring of the With friends card
function medalSVG(label,size){return '<svg class="gm-medalsvg" width="'+size+'" height="'+size+'" viewBox="0 0 100 100" aria-hidden="true">'+
  '<path d="M30 4h14l10 30H40zM70 4H56L46 34h14z" fill="var(--blue)"/><circle cx="50" cy="62" r="32" fill="'+(label==null?'none':'#D4AD4B')+'" stroke="'+(label==null?'var(--line)':'#D4AD4B')+'" stroke-width="3"/>'+
  '<circle cx="50" cy="62" r="24" fill="none" stroke="'+(label==null?'var(--line)':'#16202F')+'" stroke-opacity=".3" stroke-width="3"/>'+
  '<text x="50" y="71" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-size="'+(String(label==null?'?':label).length>3?20:24)+'" fill="'+(label==null?'var(--muted)':'#16202F')+'">'+esc(label==null?'?':String(label))+'</text></svg>'}
function ringSVG(pct,size){const L=2*Math.PI*40,on=pct!=null;
  return '<svg class="gm-ring" width="'+size+'" height="'+size+'" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--line)" stroke-width="10"/>'+
    (on&&pct>0?'<circle cx="50" cy="50" r="40" fill="none" stroke="var(--green)" stroke-width="10" stroke-linecap="round" stroke-dasharray="'+(L*pct/100).toFixed(1)+' '+L.toFixed(1)+'" transform="rotate(-90 50 50)"/>':'')+
    '<text x="50" y="58" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-size="22" fill="'+(on?'var(--ink)':'var(--muted)')+'">'+(on?pct+'%':'–')+'</text></svg>'}
const nums=a=>'<div class="gm-mnums">'+a.map(([v,l])=>'<span><b>'+esc(typeof v==='number'?EU(v):String(v))+'</b>'+esc(l)+'</span>').join('')+'</div>';
const modeCard=(icon,title,count,body,cls)=>'<div class="gm-mode'+(cls?' '+cls:'')+'"><span class="gm-mico">'+icon+'</span><div class="gm-mtxt"><div class="gm-mhd"><b>'+title+'</b><small>'+esc(count)+'</small></div>'+body+'</div></div>';
// the Daily card: the cup with your best place in the daily rankings (it fills in as the rankings are read)
function dailyCard(o){const u=who(),d=o.daily,P=u?places(o.lbs)||[]:[],got=P.filter(x=>x.p[0]>0);
  const b=got.slice().sort((x,y)=>x.p[0]-y.p[0]||y.p[1]-x.p[1]||(x.d<y.d?1:-1))[0],r=b&&b.p[0];
  const count=d.n+' '+d.unit+(d.n===1?'':'s'),stats=[[r?'#'+r:'–','best rank'],[d.streak,'streak'],[d.avg,'average']];
  const foot=u===null?'<button class="linkbtn gm-msign" data-gm-signin>Sign in to join the daily ranking</button>'
    :r?'<span class="gm-mfoot">'+ordinal(r)+' of '+b.p[1]+' · '+esc(o.num(b.d))+' · '+(b.d===T()?'today, so far':shortDate(b.d))+'</span>':'';
  return modeCard(cupSVG(r?(r<=3?r:1):0,r?'#'+r:'?',64),'Daily',count,nums(stats)+foot)}
/* My stats, the same in every game: you (name, games, GeoPass countries visited), then one card per way to play:
   Daily (the cup), Solo (the medal), With friends (the ring of wins), then anything the game adds (o.extra).
   o: {game, lbs: [{path, dates}], dates, num: date → 'Puzzle #14',
       daily: {n, unit, streak, avg}, solo: {n, unit, medal, stats: [[value, label] ×3]},
       friends: {n, w, place, third: [value, label]}, extra} */
const CARDS={};let cardN=0;
function statsPage(o){const id='c'+(++cardN);CARDS[id]=o;const s=o.solo,f=o.friends,u=who();
  const all=o.daily.n+s.n+f.n,first=o.dates.slice().sort()[0],nm=(u&&name)||G.traveller();
  const me='<div class="gm-me"><span class="gm-av">'+esc((nm.trim()[0]||'·').toUpperCase())+'</span><div class="gm-mett"><b>'+esc(nm)+'</b><small>'+esc(o.game)+' · '+all+' game'+(all===1?'':'s')+(first?'<br>since '+shortDate(first):'')+'</small></div>'+
    '<div class="gm-mest"><b>'+EU((G.countriesSeen&&G.countriesSeen())||0)+'</b><small>countries</small></div></div>';
  const solo=modeCard(medalSVG(s.n?s.medal:null,64),'Practice',s.n+' '+s.unit+(s.n===1?'':'s'),s.n?nums(s.stats):'<span class="gm-mfoot">Practice at your pace: your best and your accuracy show here.</span>');
  const fr=modeCard(ringSVG(f.n?Math.round(f.w/f.n*100):null,64),'With friends',f.n+' game'+(f.n===1?'':'s'),
    f.n?nums([[f.w,f.w===1?'win':'wins'],[EU(f.place/f.n,1),'avg place'],f.third]):'<span class="gm-mfoot">Play online with 2 to 6 friends: your wins show here.</span>');
  return '<div class="gm-stats">'+me+'<div data-gm-card="'+id+'">'+dailyCard(o)+'</div>'+solo+fr+(o.extra||'')+'</div>'}
function drawTrophies(){document.querySelectorAll('[data-gm-card]').forEach(el=>{const o=CARDS[el.dataset.gmCard];if(!o)return;
  const h=dailyCard(o);if(el.innerHTML!==h)el.innerHTML=h})}
// the longest run of days in a row, and when it ran ("2 – 12 Oct")
function bestRun(dates){const n=k=>Math.round(Date.parse(k+'T12:00Z')/864e5),ds=dates.slice().sort();let best=0,from='',to='',run=0,start='',prev=null;
  for(const d of ds){run=prev!==null&&n(d)===prev+1?run+1:1;if(run===1)start=d;prev=n(d);if(run>best){best=run;from=start;to=d}}
  return {n:best,when:best>1?shortDate(from).replace(/ \w+$/,m=>from.slice(5,7)===to.slice(5,7)?'':m)+' – '+shortDate(to):best?shortDate(from):''}}

/* ---- what the pages show ---- */
const noBanner=()=>ls.get('gm-nobanner')==='1';
// under Mingo on a game's home screen: who's playing, and the sign-in banner for guests (as in Countries).
// A guest plays with the name typed in any game (bl-user, the same everywhere) and can change it here.
function trialLine(){const t=trialState();if(!t.on)return 'Free, no account needed. Sign in to keep your GeoPass on any phone and join the ranking.';
  return t.over?'Sign in to save your trips. Geomingo is free.':t.left===0?'Last day as a guest. From tomorrow, we\'ll ask you to sign in. Geomingo is free.'
    :'Guest day '+t.day+' of '+t.max+'. After that, we\'ll ask you to sign in. Geomingo is free.'}
function userHTML(){const u=who();
  if(u)return '<div class="userline"><span class="pin" style="background:var(--sea)"></span>Playing as '+esc(name||'…')+'</div>';
  const signin=u===null;
  return '<div class="userline"><span class="pin" style="background:var(--sea)"></span>Playing as '+esc(G.traveller())+'<button class="ghost" data-gm-chname>Change</button>'+(signin&&noBanner()?'<span class="uright"><button class="ghost" data-gm-signin>Sign in</button></span>':'')+'</div>'+
    (signin&&!noBanner()?'<div class="gbanner"><span>'+trialLine()+'</span><button class="primary" data-gm-signin>Sign in</button><button class="linkbtn" data-gm-nobanner aria-label="Close">✕</button></div>':'')}
// a guest's name: one small window, saved for every game on this device
function changeName(then){const cur=G.traveller()==='Guest'?'':G.traveller();
  const box=G.openWindow('<div class="gm-res gm-namebox"><div class="gm-band">'+bico('user')+'<b>Who\'s playing?</b></div><div class="gm-rbody">'+
    '<label class="gm-lab" for="gm-gname">Your name</label><input id="gm-gname" class="gm-input" maxlength="16" autocomplete="nickname" placeholder="Your name" value="'+esc(cur)+'">'+
    '<p class="gm-note" style="text-align:left">Shown on your ticket, in rooms with friends and on the result you share, in every game. It stays on this device.</p>'+
    '<button class="gm-big coral" data-gm-act="saveg">Save</button></div></div>','Your name');
  const inp=box.querySelector('#gm-gname'),save=()=>{const n=inp.value.trim().slice(0,16);if(!n){say('Type a name to continue.');return}
    ls.set('bl-user',n);ls.set('cc-user',n);G.closeWindow();G.refreshPass();if(typeof then==='function')then(n);changed('name')};
  box._acts={saveg:save};inp.addEventListener('keydown',e=>{if(e.key==='Enter')save()});setTimeout(()=>inp.focus(),50)}
// the ONE header button (Héctor 2026-11-15, option A with ▾): your initial, or "Menu" for a guest (was "Sign in" until
// 2026-11-17: guests didn't find GeoPass, Ranking and Archive behind it; Google sign-in is the Menu's first line); both open the Menu
const CHEV='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
function acctHTML(){const u=who();if(u===undefined)return '';
  if(!u)return '<button class="gm-acct" data-gm-acctmenu aria-haspopup="dialog" aria-label="Menu and sign in">Menu'+CHEV+'</button>';
  const n=name||u.displayName||'';
  return '<button class="gm-acct me" data-gm-acctmenu aria-haspopup="dialog" aria-label="Menu. Your account: '+esc(n)+'" title="'+esc(n)+'"><span class="av">'+esc((n.trim()[0]||'·').toUpperCase())+'</span>'+CHEV+'</button>'}
/* the Menu, the same on the home page and in every game (Héctor 2026-11-15, option D): your account on top, then GeoPass, Ranking, Archive, Send feedback.
   FAQ, Contact, Privacy and Sources are in the line of links at the bottom of the home page (G.openFaq, G.openFeedback, G.openCredits).
   Each game's own "Menu" button keeps How to play, its stats and its sources. */
const CONTACT_EMAIL='hello@geomingo.com';
// Buy me a coffee (Héctor 2026-11-17): a tip by card or PayPal, through Ko-fi (no fee); our own yellow button, not Ko-fi's logo
const TIP_URL='https://ko-fi.com/geomingo';
const HOME_URL=(()=>{try{const s=document.querySelector('script[src*="brand/account.js"]');return new URL('../',s.src).href}catch(e){return '/'}})();
const MICO={help:'<circle cx="12" cy="12" r="9"/><path d="M12 17v.01M12 13.5a1.5 1.5 0 0 1 1-1.5a2.6 2.6 0 1 0-3-4"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  stats:'<path d="M4 20h16M7 16v-4M12 16V8M17 16v-6"/>',gp:'<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="11" r="3.5"/><path d="M9 17h6"/>',
  rank:'<path d="M6 20V11M12 20V5M18 20v-6"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  cup:'<path d="M4 10h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>',ch:'<path d="M9 6l6 6-6 6"/>'};
const mico=(k,n)=>'<svg width="'+(n||20)+'" height="'+(n||20)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+MICO[k]+'</svg>';
// the gold line icon in a window's top band (Héctor 2026-11-15, option C: no Mingo head there)
const BICO={menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',faq:'<circle cx="12" cy="12" r="9"/><path d="M12 17v.01M12 13.5a1.5 1.5 0 0 1 1-1.5a2.6 2.6 0 1 0-3-4"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',shield:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9c-4.6-1-8-4.5-8-9V6z"/>',
  cup:'<path d="M4 10h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>',
  book:'<path d="M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'};
const bico=k=>'<svg class="gm-bico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+BICO[k]+'</svg>';
const WICO={'Sign in':'user','Menu':'menu','FAQ':'faq','Contact':'mail','Send feedback':'mail','Privacy':'shield','Sources':'book','Buy me a coffee':'cup'};
function mwin(title,body,acts){const box=G.openWindow('<div class="gm-res hw"><div class="gm-band">'+(WICO[title]?bico(WICO[title]):'')+'<b>'+esc(title)+'</b></div><div class="gm-rbody">'+body+
  '<button class="gm-text" data-gm-act="close">Close</button></div></div>',title);
  box._acts=acts||{};box.addEventListener('click',e=>{if(e.target.closest('[data-gm-signin],[data-gm-signout]'))G.closeWindow()});
  const f=box.querySelector('a,button');if(f)f.focus({preventScroll:true});return box}
function openMenu(){const u=who();let km=0;try{km=G.geo().km}catch(e){}
  const nm=u?(name||u.displayName||'').trim():'';
  const box=u===undefined?'':u?'<div class="acctbox"><span class="av" aria-hidden="true">'+esc((nm[0]||'·').toUpperCase())+'</span><span class="nm"><b>'+esc(nm||'Traveller')+'</b><button class="chn" data-gm-act="chname">Change name</button></span><button class="out" data-gm-signout>Sign out</button></div>'
    :'<div class="acctbox guest"><span class="nm"><b>Guest traveller</b><span>Saved on this phone only.</span></span>'+'<button class="gbtn" data-gm-signin>Sign in</button>'+'</div>';
  const it=(act,c,ic,t,sub,end)=>'<li><button class="it" data-gm-act="'+act+'" style="--c:'+c+'"><span class="ic">'+mico(ic)+'</span><span class="tx">'+t+(sub?'<small>'+sub+'</small>':'')+'</span>'+(end||'<span class="ch">'+mico('ch',18)+'</span>')+'</button></li>';
  // in a game (Héctor 2026-11-15, option B: the games' own ☰ is gone): that game's lines on top, then Geomingo's, no subtitles
  const g=GM,sub=t=>g?'':t,acts={};
  let game='';if(g){g.items.forEach((x,i)=>{acts['g'+i]=()=>{G.closeWindow();x[3]()}});
    game='<h5 class="gh">'+esc(g.name)+'</h5><ul>'+g.items.map((x,i)=>it('g'+i,x[2],x[1],x[0],'')).join('')+'</ul><h5 class="gh">Geomingo</h5>'}
  mwin('Menu',box+game+'<ul>'+it('gp','#D4AD4B','gp','My GeoPass',sub('Km, streak, countries and visas'),'<span class="mt">'+EU(Math.round(km))+' km</span>')+
    it('rank','#5FC28F','rank','Ranking',sub('Today, this week, this month'))+
    it('arch','#7FA2F0','cal','Archive',sub('Play past days of all '+G.ALLW+' games'))+
    it('fb','#F07884','mail','Send feedback',sub('Ideas, mistakes, anything'))+
    it('tip','#D4AD4B','cup','Buy me a coffee',sub('Geomingo is free and ad-free'))+'</ul>'+
    (g&&g.sources?'<button class="gm-text msrc" data-gm-act="gsrc">'+esc(g.name)+' data sources</button>':''),
    Object.assign(acts,{chname:changeMyName,gp:()=>G.openPass('passport'),fb:openFeedback,tip:openTip,gsrc:()=>{G.closeWindow();g.sources()},
     // Archive: a calendar of past days on the home page, for all the games (Héctor 2026-11-15); from a game it opens the home page there
     arch:()=>{G.closeWindow();if(typeof G.showArchive==='function')G.showArchive();else location.href=HOME_URL+'#archive'},
     // the ranking is on the home page: there it scrolls to it, from a game it opens the home page at the ranking
     rank:()=>{G.closeWindow();if(typeof G.showRanking==='function')G.showRanking();else location.href=HOME_URL+'#ranking'}}))}
// a game tells the Menu its own lines: setGameMenu({name:'Countries',items:[[label,icon,colour,fn],…],sources:fn})
let GM=null;function setGameMenu(o){GM=o}
// Send feedback (Menu) and Contact (bottom of the home page): one small window that opens an email
function openFeedback(title){const m='mailto:'+CONTACT_EMAIL+'?subject='+encodeURIComponent('Geomingo feedback');
  mwin(typeof title==='string'?title:'Send feedback','<div class="fb"><p>Found a mistake, have an idea for a game or just want to say hi? We read every message.</p>'+
    '<a class="gm-big coral" href="'+m+'">Write to us</a><p class="fbm">'+esc(CONTACT_EMAIL)+'</p></div>')}
function openTip(){mwin('Buy me a coffee','<div class="fb"><p>Geomingo is free, with no ads. If you enjoy your daily trips, you can buy us a coffee. Thank you!</p>'+
    '<a class="gm-big tip" href="'+TIP_URL+'" target="_blank" rel="noopener">'+mico('cup',22)+'Buy me a coffee</a><p class="fbm">Card or PayPal, via Ko-fi.</p></div>')}
// Privacy: the same window as FAQ and Sources, filled from the privacy/ page (the one text; that page keeps its own address for Google)
function openPrivacy(){fetch(HOME_URL+'privacy/').then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>{
  const d=new DOMParser().parseFromString(t,'text/html'),w=d.querySelector('.wrap');if(!w)throw 0;
  w.querySelectorAll('.back,h1,script').forEach(e=>e.remove());mwin('Privacy','<div class="priv">'+w.innerHTML+'</div>')})
  .catch(()=>{location.href=HOME_URL+'privacy/'})}
// About & FAQ: what Geomingo is, then the common questions (tap one to open its answer)
const FAQ=[
  ['When do new games come out?','Every day at midnight CET. Everyone in the world gets the same puzzles that day.'],
  ['How do I play?','Tap a game in Today\'s itinerary. Inside a game, Menu → How to play has its rules.'],
  ['What are the km?','Each daily game moves you up to 120 km: up to 100 km for getting everything right, +20 km for a perfect game (no mistakes, no clues) and +50 km for playing all nine. Every mistake or extra clue costs 5 km. Your km fill your GeoPass and count for the ranking.'],
  ['What is in my GeoPass?','Four things. Km take you up 7 levels, from Tourist to Legend (250.000 km). Your streak: one daily a day, with one rest day a week. Countries, from the daily only: visited when you get one right in 1 game, known in 3 different games, expert in 5. Visas: one per game (Bronze, Silver, Gold, Platinum by days played), special ones and hard challenges.'],
  ['Is there an unlimited mode?','Yes, Practice. Random puzzles with the daily rules, as many as you like, with 5 lives or unlimited. Practice gives points but no km.'],
  ['Can I play with friends?','Yes. Tap With friends, create a room (you need to sign in) and share the code. Up to 6 players, each on their own phone. The host picks the game and everyone follows; all nine are played in turns, 30 s each, with no lives. Points add up game after game (a game the host ends early counts once 5 rounds are played), and when you are done the host taps End room to show the final ranking. Friends points never count for km or the daily ranking.'],
  (LAUNCHED()?['Do I need an account?','You can play 7 days as a guest. Then sign in with Google or with your email (no password) to keep playing. Geomingo is free, and your GeoPass follows you to any phone.']
    :['Do I need an account?','No. Every game is free without an account. Sign in with Google or with your email (no password) to keep your GeoPass on any phone and to join the ranking.']),
  ['Is there an app?','Not yet. Add geomingo.com to your home screen and it opens like an app.']];
function openFaq(){mwin('FAQ','<div class="faq"><div class="fqa"><h3>What is Geomingo?</h3><p>Geomingo is a free daily geography game: nine short games every day, from naming countries and capitals to guessing a country by its shape or spotting the lie about it. Every daily game moves you up to 120 km in your GeoPass. Play today\'s trip alone, practise as much as you like, or open a room and play with friends.</p></div>'+
  '<div class="fql">'+FAQ.map((q,i)=>'<details><summary><i>'+String(i+1).padStart(2,'0')+'</i><span>'+esc(q[0])+'</span></summary><p>'+esc(q[1])+'</p></details>').join('')+'</div></div>')}
// the sources used by all the games (each game's Menu adds its own)
function openCredits(){mwin('Sources','<div class="credits"><ul>'+
  '<li>Country data (names, borders, regions, area, languages, currencies, capitals): <a href="https://github.com/mledoze/countries" target="_blank" rel="noopener">mledoze/countries</a>, under the Open Database License (ODbL) 1.0, with a few corrections by hand.</li>'+
  '<li>Population, development, economy, politics, geography and sport figures: Wikipedia lists (CC BY-SA 4.0), which cite the UN, the UNDP, the World Bank and the CIA World Factbook among others.</li>'+
  '<li>Flags: <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noopener">flag-icons</a>, Copyright (c) 2013 Panayiotis Lipiridis, MIT License; Flag Pie, Impostor and Compass flags: <a href="https://github.com/hjnilsson/country-flags" target="_blank" rel="noopener">hjnilsson/country-flags</a> (Wikimedia Commons, public domain).</li>'+
  '<li>Borders (Silhouette): <a href="https://www.naturalearthdata.com" target="_blank" rel="noopener">Natural Earth</a> (public domain) and <a href="https://www.geoboundaries.org" target="_blank" rel="noopener">geoBoundaries</a>. Cities (Capitals): <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>, CC BY 4.0.</li>'+
  '<li>Adapted data keeps the licence of its source: the country data stays under ODbL 1.0 and the Wikipedia-based figures under CC BY-SA 4.0.</li>'+
  '<li>Fonts: Archivo, Public Sans and Courier Prime (Google Fonts, SIL Open Font License).</li>'+
  '<li>Accounts, online play and rankings: <a href="https://firebase.google.com" target="_blank" rel="noopener">Firebase</a>.</li></ul>'+
  '<p>Each game\'s Menu lists its own extra sources.</p></div>')}
document.addEventListener('click',e=>{const m=e.target.closest&&e.target.closest('[data-gm-google],[data-gm-email],[data-gm-mailsend]');
  if(m){e.preventDefault();const box=m.closest('.gm-auth');
    if(m.hasAttribute('data-gm-google')){if(!m.closest('#gm-wall'))G.closeWindow();google()}else if(m.hasAttribute('data-gm-email'))emailForm(box);else emailSend(box);return}
  const t=e.target.closest&&e.target.closest('[data-gm-signin],[data-gm-chname],[data-gm-nobanner],[data-gm-acctmenu],[data-gm-signout]');if(!t)return;
  e.preventDefault();
  if(t.hasAttribute('data-gm-signin'))signIn();
  else if(t.hasAttribute('data-gm-chname'))changeName();
  else if(t.hasAttribute('data-gm-nobanner')){ls.set('gm-nobanner','1');changed()}
  else if(t.hasAttribute('data-gm-acctmenu'))openMenu();
  else if(t.hasAttribute('data-gm-signout'))signOut()});

// something changed: the header buttons are redrawn here; the page redraws itself (onChange) unless you are typing
function changed(why){trialCheck();document.querySelectorAll('[data-gm-acctslot]').forEach(el=>{const h=acctHTML();if(el.innerHTML!==h)el.innerHTML=h});drawTrophies();
  const a=document.activeElement,typing=a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA')&&!a.closest('#gm-window');
  watchers.forEach(f=>{try{f(why||'',typing)}catch(e){console.error(e)}})}

G.acctHTML=acctHTML;G.openMenu=openMenu;G.openFaq=openFaq;G.openCredits=openCredits;G.openFeedback=openFeedback;G.openPrivacy=openPrivacy;G.openTip=openTip;G.setGameMenu=setGameMenu;
// ready/user: known for sure, or the last account seen on this device until Firebase answers (wasSignedIn: that last one)
G.account={get ready(){return who()!==undefined},get user(){return who()||null},get name(){return name},
  wasSignedIn:!!(LAST&&LAST.u),get trial(){return trialState()},trialLine,google,
  signIn,signOut,done,dayGame,dayWhy:()=>dayWhy,archRank,userHTML,changeName,nameOf,fmtName,backfill,firstName,nameProblem,nameFree,changeMyName,rankingHTML,rankCard,curveHTML,withGuests,guestRowHTML,rankLine,mine,statsPage,bestRun,onChange:f=>watchers.push(f)};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
