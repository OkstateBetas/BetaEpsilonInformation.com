/* Public browser code. Access to member data is enforced by Supabase RLS. */
"use strict";
const $ = id => document.getElementById(id);
const page = document.querySelector('main').dataset.page;
let db, user, profile, isApproved = false, demo = false, tree = [];
let recovery = page==='portal' && new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
let photoEpoch=0, photoUrl='', photoBusy=false;
const photoNotice=message=>{if($('photoStatus'))$('photoStatus').textContent=message;};
function clearPhoto(){
 photoEpoch++;
 if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl='';}
 if($('profileAvatar')){$('profileAvatar').removeAttribute('src');$('profileAvatar').hidden=true;}
 if($('profileInitials'))$('profileInitials').textContent='BE';
 if($('photoFile')){$('photoFile').value='';$('photoFile').disabled=true;}
 if($('photoSave'))$('photoSave').disabled=true;
 if($('photoRemove'))$('photoRemove').disabled=true;
 photoNotice('');
}
function showPhoto(blob){
 if(photoUrl)URL.revokeObjectURL(photoUrl);
 photoUrl=blob?URL.createObjectURL(blob):'';
 if(photoUrl){$('profileAvatar').src=photoUrl;$('profileAvatar').hidden=false;}
 else{$('profileAvatar').removeAttribute('src');$('profileAvatar').hidden=true;}
 $('photoRemove').disabled=!blob||photoBusy;
}
async function refreshPhoto(){
 if(!$('profileAvatar')||!profile||photoBusy)return;
 const uid=user?.id;
 const epoch=++photoEpoch;
 $('profileInitials').textContent=((profile.first_name||'B')[0]+(profile.last_name||'E')[0]).toUpperCase();
 $('photoSave').disabled=true;$('photoFile').disabled=true;$('photoRemove').disabled=true;
 if(demo||!uid||typeof BEPhoto==='undefined'||!db?.storage){photoNotice(demo?'Profile photos are unavailable in preview.':'Profile photo service unavailable.');return;}
 try{
   const blob=await BEPhoto.down(db,uid);
   if(epoch!==photoEpoch||user?.id!==uid)return;
   showPhoto(blob);photoNotice(blob?'Your profile photo is saved.':isApproved?'You have not added a photo yet.':'Photo uploads become available after chapter approval.');
 }catch(e){
   if(epoch!==photoEpoch||user?.id!==uid)return;
   showPhoto(null);photoNotice('Could not load your photo. Verify that the profile photo database update was installed.');
 }finally{
   if(epoch===photoEpoch&&user?.id===uid){$('photoSave').disabled=!isApproved||photoBusy;$('photoFile').disabled=!isApproved||photoBusy;}
 }
}
const donationLinks = Object.freeze({
 'Cash App':'https://cash.app/$Okstatebetas',
 'Venmo':'https://account.venmo.com/u/Okstatebetas'
});
function paymentsEnabled(){return chapter.donationsEnabled===true;}
function resetDonationPayment(){
 const link=$('payment'); if(link){link.hidden=true;link.removeAttribute('href');}
 if($('donationReceipt'))$('donationReceipt').textContent='';
}

const status = (message, error = false) => {
  $('status').textContent = message;
  $('status').style.borderLeftColor = error ? '#a23c46' : '';
};
const local = ['localhost','127.0.0.1',''].includes(location.hostname);
const redirectUrl = new URL('../portal/', location.href).href.replace(/#.*$/, '').replace(/\?.*$/, '');
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const read = (response) => { if(response.error) throw response.error; return response.data; };
function formatDate(value) {
  return new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Chicago'}).format(new Date(value))+' CT';
}
function list(id, records, empty, render) {
  const box = $(id); box.replaceChildren();
  if (!records.length) box.append(el('p',empty,'source'));
  else records.forEach(record=>box.append(render(record)));
}
const card = (title, text) => {
  const n = el('article',undefined,'record'); n.append(el('h3',title),el('p',text));return n;
};
function onForm(id, handler) {
 const f=$(id); if(!f) return;
 f.addEventListener('submit', async event=>{
   event.preventDefault();
   if(demo||!db) return status('This is a local preview. No data was submitted.');
   const button=f.querySelector('button[type=submit],button:not([type])');
   if(button)button.disabled=true;
   try{await handler(new FormData(f),f)}catch(e){status(e.message||'Unable to complete the request. Please try again.',true)}
   finally{if(button)button.disabled=id==='photoForm'&&(!user||!isApproved||photoBusy);}
 });
}
function configured() {
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(chapter.supabaseUrl)||!chapter.publishableKey)return false;
  if(chapter.publishableKey.startsWith('sb_publishable_'))return true;
  try{return JSON.parse(atob(chapter.publishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon'}catch{return false}
}
function loadSDK(){
 return new Promise((ok,fail)=>{
  const s=document.createElement('script');
  s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  const timer=setTimeout(()=>fail(new Error('Authentication library timed out. Refresh the page and try again.')),15000);
  s.onload=()=>{clearTimeout(timer);window.supabase?ok():fail(new Error('Authentication library unavailable.'));};
  s.onerror=()=>{clearTimeout(timer);fail(new Error('Unable to load authentication. Check your connection.'));};
  document.head.append(s);
 });
}
async function reloadProfile() {
  profile=read(await db.from('alumni_profiles').select('id,first_name,last_name,newsletter,requested_portal,status').eq('id',user.id).single());
  isApproved=read(await db.rpc('is_approved_alumnus'))===true;
}
function clearPrivate(){
 if(page==='portal')clearArchive();
 clearPhoto();
 resetDonationPayment();
 $('privateContent').hidden=true;$('portalLinks').hidden=true;
 for(const id of ['eventList','familyTree','recommendList','donationList','issues'])$(id).replaceChildren();
 tree=[];isApproved=false;profile=null;user=null;
}
function showLogin(message=''){
 clearPrivate();$('dashboard').hidden=true;$('account').hidden=false;
 $('loginForm').hidden=false;$('resetForm').hidden=true;status(message);
 if(db){$('loginForm').querySelector('button').disabled=false;$('forgot').disabled=false;}
}
function showRecovery(){
 recovery=true;clearPrivate();$('dashboard').hidden=true;$('account').hidden=false;$('loginForm').hidden=true;$('resetForm').hidden=false;$('preview').hidden=true;status('Choose your new password.');
}
async function showDashboard(){
 if(recovery){showRecovery();return;}
 $('account').hidden=true;$('dashboard').hidden=false;$('preview').hidden=true;
 $('welcome').textContent='Welcome, '+(profile.first_name||'Brother')+'.';
 $('membership').textContent=demo?'Design preview • No records or payments are connected.':isApproved?'Your alumni website access is approved.':profile.requested_portal?(profile.status==='declined'?'Website access was declined. Contact the chapter if you need assistance.':'Your website access request is awaiting chapter review.'):'Newsletter account. You can request website access below.';
 const f=$('prefsForm'); f.elements.newsletter.checked=profile.newsletter;f.elements.portal.checked=profile.requested_portal;
 $('requestAccess').hidden=isApproved; $('privateContent').hidden=!isApproved;$('portalLinks').hidden=!isApproved;
 void refreshPhoto();
 if(demo){
   status('Local preview only. Real member information remains locked.');
   list('issues',[],'Newsletter issues will appear here after publication.',()=>{});
   list('eventList',[],'No upcoming events have been published.',()=>{});
   list('recommendList',[],'No recommendations submitted.',()=>{});
   list('donationList',[],'No contribution intentions recorded.',()=>{});
   renderTree();
   return;
 }
 if(isApproved)void loadArchive();else clearArchive();
 if(!isApproved){for(const id of ['eventList','familyTree','recommendList','donationList'])$(id).replaceChildren();return;}
 const [events,rsvps,family,recs,donations]=await Promise.all([
  db.from('alumni_events').select('id,title,event_type,starts_at,location,description').eq('published',true).gte('starts_at',new Date().toISOString()).order('starts_at'),
  db.from('alumni_rsvps').select('event_id,response').eq('user_id',user.id),
  db.from('alumni_family').select('id,display_name,crossing_line,big_id').eq('published',true).order('display_name'),
  db.from('alumni_recommendations').select('category,body,status').eq('user_id',user.id).order('created_at',{ascending:false}),
  db.from('alumni_donations').select('id,amount,purpose,recognition,status,payment_method,donation_reference').eq('user_id',user.id).order('created_at',{ascending:false})
 ]);
 const answers=new Map(read(rsvps).map(r=>[r.event_id,r.response]));
 list('eventList',read(events),'No upcoming tailgates or reunions have been published.',event=>{
   const c=card(event.title,event.event_type+' · '+formatDate(event.starts_at)+'\n'+event.location+'\n'+event.description);
   const label=el('label','Your RSVP');const select=el('select');select.setAttribute('aria-label','RSVP for '+event.title);
   for(const opt of ['Choose RSVP','Going','Maybe','Not going']) {let o=el('option',opt);o.value=opt==='Choose RSVP'?'':opt;select.append(o)}
   select.value=answers.get(event.id)||'';label.append(select);c.append(label);
   const b=el('button','Save RSVP','alumni-button');b.type='button';b.addEventListener('click',async()=>{
     if(!select.value)return status('Choose an RSVP first.',true);
     b.disabled=true;try{read(await db.from('alumni_rsvps').upsert({event_id:event.id,user_id:user.id,response:select.value},{onConflict:'event_id,user_id'}));status('RSVP saved.')}catch(e){status(e.message,true)}finally{b.disabled=false}
   });c.append(b);return c;
 });
 tree=read(family);renderTree();
 list('recommendList',read(recs),'Your submitted recommendations will appear here.',r=>card((r.category==='Tailgate or reunion'?'Alumni Event':r.category)+' · '+r.status,r.body));
 const records=read(donations);
  resetDonationPayment();
  $('paymentNotice').textContent=paymentsEnabled()?'Save your details before paying.':'Online payments are not enabled yet. Please contact osuslb@gmail.com.';
  $('paymentNotice').hidden=false;
  $('paymentInstructions').hidden=!paymentsEnabled();
  list('donationList',records,'Your recorded contribution intentions will appear here.',d=>{
    const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(d.amount);
    const c=card(money+' · '+d.status,d.purpose+' · '+(d.recognition==='public'?'Public recognition requested':'Private recognition'));
    c.append(el('p','Payment method: '+(d.payment_method||'Not recorded'),'source'));
    if(d.donation_reference)c.append(el('p','Reference: '+d.donation_reference,'source'));
    if(d.status==='Intent recorded')c.append(el('p','Payment has not been verified. Do not submit or pay again if you already paid.','source'));
    return c;
  });
}
function renderTree(){
 const box=$('familyTree');box.replaceChildren();const term=$('treeSearch').value.toLowerCase().trim();
 if(!tree.length){box.append(el('p','Family connections will appear after the chapter verifies and adds them.','source'));return}
 if(term){const matches=tree.filter(x=>(x.display_name+' '+x.crossing_line).toLowerCase().includes(term));
  if(!matches.length)box.append(el('p','No matching brothers.','source'));
  matches.forEach(x=>{const parent=tree.find(n=>n.id===x.big_id);box.append(card(x.display_name,x.crossing_line+(parent?' · Big: '+parent.display_name:'')))});
  return;
 }
 const ids=new Set(tree.map(x=>x.id));const seen=new Set();
 function build(n){
  if(seen.has(n.id))return null;seen.add(n.id);
  const li=el('li'),label=el('span',undefined,'tree-node');label.append(el('strong',n.display_name),el('small',n.crossing_line));li.append(label);
  const children=el('ul');tree.filter(x=>x.big_id===n.id).forEach(x=>{const branch=build(x);if(branch)children.append(branch)});
  if(children.children.length)li.append(children);return li;
 }
 const ul=el('ul');tree.filter(x=>!x.big_id||!ids.has(x.big_id)).forEach(x=>{const n=build(x);if(n)ul.append(n)});
 // Still display entries if an officer accidentally creates a cycle.
 tree.forEach(x=>{if(!seen.has(x.id)){const n=build(x);if(n)ul.append(n)}});
 box.append(ul);
}
async function signInSession(){
 const session=read(await db.auth.getSession()).session;
 if(recovery){if(session)showRecovery();else{recovery=false;showLogin('This recovery link is invalid or expired. Request a new one.');}return;}
 if(!session){showLogin();return}
 const currentUser=read(await db.auth.getUser()).user;
 if(recovery){showRecovery();return;}
 user=currentUser;
 await reloadProfile();if(recovery){showRecovery();return;}await showDashboard();
}
async function savePrefs(value,requested){
 read(await db.from('alumni_profiles').update({newsletter:value,requested_portal:requested}).eq('id',user.id).select('id').single());
 await reloadProfile();await showDashboard();status(value?'Preferences saved. Newsletter subscription is active.':'Preferences saved. Newsletter subscription is off.');
}
onForm('photoForm',async(d,f)=>{
 if(photoBusy||!user||!isApproved)throw new Error('Profile photo uploads require approved portal access.');
 const uid=user.id;photoEpoch++;photoBusy=true;$('photoFile').disabled=true;$('photoRemove').disabled=true;
 try{
   photoNotice('Preparing your photo…');
   const blob=await BEPhoto.encode(d.get('photo'));
   if(user?.id!==uid||!isApproved)throw new Error('Sign in with an approved account before uploading.');
   await BEPhoto.upload(db,uid,blob);
   if(user?.id!==uid)return;
   f.reset();showPhoto(blob);photoNotice('Profile photo saved.');
 }catch(e){if(user?.id===uid)photoNotice(e.message||'Photo upload failed.');}
 finally{
   photoBusy=false;
   if(user?.id===uid){$('photoFile').disabled=!isApproved;$('photoSave').disabled=!isApproved;$('photoRemove').disabled=!photoUrl;}
 }
});
onForm('registerForm',async(d,f)=>{
 if(d.get('password')!==d.get('confirm'))throw new Error('Passwords do not match.');
 if(!d.has('newsletter')&&!d.has('portal'))throw new Error('Choose the newsletter, website access, or both.');
 const year=Number(d.get('year'));if(year<1986||year>new Date().getFullYear())throw new Error('Enter a valid crossing year.');
 const result=read(await db.auth.signUp({email:d.get('email').trim(),password:d.get('password'),options:{emailRedirectTo:redirectUrl,data:{first_name:d.get('first').trim(),last_name:d.get('last').trim(),crossing_semester:d.get('semester'),crossing_year:d.get('year'),employer:d.get('employer').trim(),newsletter:d.has('newsletter'),requested_portal:d.has('portal')}}}));
 f.reset(); if(result.session) await db.auth.signOut();
 status('If registration was accepted, check your email for a verification link. Then sign in with your email and password. Website access requires chapter review.');
});
onForm('loginForm',async(d,f)=>{
 read(await db.auth.signInWithPassword({email:d.get('email').trim(),password:d.get('password')}));
 f.reset();await signInSession();status('');
});
onForm('resetForm',async(d,f)=>{
 if(!recovery)throw new Error('Request a new password recovery link first.');
 if(d.get('password')!==d.get('confirm'))throw new Error('Passwords do not match.');
 read(await db.auth.updateUser({password:d.get('password')}));f.reset();read(await db.auth.signOut({scope:'local'}));recovery=false;showLogin('Password updated. Sign in using your new password.');
});
onForm('prefsForm',async(d)=>savePrefs(d.has('newsletter'),isApproved||d.has('portal')));
onForm('recommendForm',async(d,f)=>{
 read(await db.from('alumni_recommendations').insert({user_id:user.id,category:d.get('category'),body:d.get('body').trim()}));f.reset();await showDashboard();status('Your recommendation was sent to the chapter.');
});
onForm('donationForm',async(d,f)=>{
 if(!user||!isApproved)throw new Error('Approved portal access is required.');
 const method=d.get('payment_method');
 if(!Object.hasOwn(donationLinks,method))throw new Error('Choose a payment method.');
 const amount=Number(d.get('amount'));
 if(!Number.isFinite(amount)||amount<1||amount>1000000)throw new Error('Enter a valid amount.');
 const uid=user.id;
 const record=read(await db.from('alumni_donations').insert({user_id:uid,amount,purpose:d.get('purpose'),note:d.get('note').trim(),recognition:d.get('recognition'),payment_method:method}).select('id,donation_reference').single());
 f.reset();
 try{await showDashboard();}catch(e){status('Donation details saved, but history could not refresh. Do not submit again. Reference: '+record.donation_reference,true);return;}
 if(user?.id!==uid||!isApproved)return;
 $('donationReceipt').textContent='Saved reference: '+record.donation_reference+' · Amount: $'+amount.toFixed(2)+' · '+method;
 if(paymentsEnabled()){
   $('payment').href=donationLinks[method];$('payment').textContent='Continue to '+method+' ↗';$('payment').hidden=false;
   status('Donation details saved. No money has been collected.');$('payment').focus();
 }else status('Donation details saved. Online payments are disabled; no money has been collected.');
});
async function init(){
 if(page==='portal'){
  $('account').hidden=false;
  $('photoRemove').onclick=async()=>{
    if(!user||demo||photoBusy||!photoUrl||!confirm('Remove your profile photo?'))return;
    const uid=user.id;photoEpoch++;photoBusy=true;$('photoRemove').disabled=true;$('photoSave').disabled=true;$('photoFile').disabled=true;
    try{await BEPhoto.remove(db,uid);if(user?.id===uid){showPhoto(null);photoNotice('Profile photo removed.');}}
    catch(e){if(user?.id===uid)photoNotice(e.message||'Unable to remove photo.');}
    finally{photoBusy=false;if(user?.id===uid){$('photoFile').disabled=!isApproved;$('photoSave').disabled=!isApproved;$('photoRemove').disabled=!photoUrl;}}
  };
  $('treeSearch').addEventListener('input',renderTree);
  $('preview').hidden=!local;
  $('preview').onclick=async()=>{demo=true;profile={first_name:'Brother',newsletter:true,requested_portal:true,status:'approved'};isApproved=true;await showDashboard();$('dashboard').querySelectorAll('form button').forEach(b=>b.disabled=true);$('logout').textContent='Exit preview';};
  $('logout').onclick=async()=>{if(demo){location.reload();return}try{read(await db.auth.signOut());showLogin('Signed out.')}catch(e){status(e.message,true)}};
  $('forgot').onclick=async()=>{const email=$('loginForm').elements.email;if(!email.reportValidity())return;
    $('forgot').disabled=true;try{read(await db.auth.resetPasswordForEmail(email.value.trim(),{redirectTo:redirectUrl}));status('If an account exists, look for a password reset email.')}catch(e){status(e.message,true)}finally{$('forgot').disabled=false}};
  $('unsubscribe').onclick=async()=>{if(demo||!db)return;try{await savePrefs(false,profile.requested_portal)}catch(e){status(e.message,true)}};
 }
 if(!configured()){status('Alumni services have not been connected yet. Check the setup guide or contact the chapter.');return;}
 try {
  await loadSDK();db=window.supabase.createClient(chapter.supabaseUrl,chapter.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  if(page==='register'){$('registerForm').querySelector('button').disabled=false;status('');return}
  if(page==='unsubscribe'){
    const token=new URLSearchParams(location.hash.slice(1)).get('token');
    if(!token||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)))return status('This link is missing or invalid. Sign in to manage your preferences.',true);
    status('Select Unsubscribe to stop future newsletter emails.'); $('confirmUnsubscribe').disabled=false;
    $('confirmUnsubscribe').onclick=async()=>{try{$('confirmUnsubscribe').disabled=true;read(await db.rpc('unsubscribe_alumni',{token}));status('If this link matched a subscription, it is now unsubscribed.');history.replaceState(null,'',location.pathname)}catch(e){status(e.message,true);$('confirmUnsubscribe').disabled=false}};return;
  }
  db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){showRecovery();}
    if(event==='SIGNED_OUT'&&!demo&& !recovery) showLogin('Signed out.');
  });
  await signInSession();
 }catch(e){if(page==='portal')showLogin();status(e.message||'Unable to connect. Please try again.',true)}
}
let archiveEpoch=0,archiveReadEpoch=0,archiveRows=[],archiveUrls=[];
function clearArchiveDetail(){archiveReadEpoch++;for(const url of archiveUrls)URL.revokeObjectURL(url);archiveUrls=[];$('archiveDetail')?.replaceChildren();}
function clearArchive(){archiveEpoch++;archiveRows=[];clearArchiveDetail();if($('pastNewsletters'))$('pastNewsletters').hidden=true;$('archiveRows')?.replaceChildren();if($('archiveStatus'))$('archiveStatus').textContent='';}
function archiveActive(epoch){return epoch===archiveEpoch&&!!user&&isApproved&&!demo;}
function renderArchive(){const root=$('archiveRows');root.replaceChildren();const q=$('archiveSearch').value.trim().toLowerCase(),year=$('archiveYear').value;const rows=archiveRows.filter(r=>(!year||String(r.issue_date||'').startsWith(year))&&String(r.title||'').toLowerCase().includes(q));for(const r of rows){const c=card(r.title,r.issue_date||'');const b=el('button','Read newsletter','alumni-button');b.type='button';b.onclick=()=>openArchive(r.id);c.append(b);root.append(c);}if(!rows.length)root.textContent='No published newsletters found.';}
async function loadArchive(){clearArchive();if(!user||!isApproved||demo||!$('pastNewsletters')||!$('archiveStatus')||!$('archiveYear')||!$('archiveRows')||!$('archiveSearch'))return;const epoch=archiveEpoch;$('pastNewsletters').hidden=false;$('archiveStatus').textContent='Loading archive…';try{const rows=read(await db.rpc('newsletter_archive_list'));if(!archiveActive(epoch))return;if(!Array.isArray(rows))throw Error('Unexpected archive response.');archiveRows=rows;const y=$('archiveYear'),previous=y.value;y.replaceChildren(new Option('All years',''));for(const year of [...new Set(rows.map(r=>String(r.issue_date||'').slice(0,4)).filter(v=>/^\d{4}$/.test(v)))].sort().reverse())y.add(new Option(year,year));if([...y.options].some(o=>o.value===previous))y.value=previous;renderArchive();$('archiveStatus').textContent='';}catch(e){if(archiveActive(epoch))$('archiveStatus').textContent=e.message;}}
async function openArchive(id){clearArchiveDetail();const epoch=archiveEpoch,run=archiveReadEpoch,active=()=>archiveActive(epoch)&&run===archiveReadEpoch;const root=$('archiveDetail');root.textContent='Loading newsletter…';try{const d=read(await db.rpc('newsletter_archive_get',{p_newsletter_id:id}));if(!active())return;if(d?.id!==id||!Array.isArray(d.sections)||!Array.isArray(d.files))throw Error('Unexpected newsletter response.');root.replaceChildren();const close=el('button','Close newsletter','alumni-button');close.type='button';close.onclick=clearArchiveDetail;root.append(close,el('h2',d.title),el('p',d.issue_date||''),el('p',d.introduction||'','archive-copy'));const targets=new Map();for(const s of d.sections){const a=el('article');a.append(el('h3',s.heading||''),el('p',s.author_name||''),el('p',s.body||'','archive-copy'));root.append(a);targets.set(s.id,a);}for(const f of d.files){const parent=targets.get(f.section_id)||root;const b=el('button',['photo','cover_image'].includes(f.file_type)?'View photo: '+f.file_name:'Download '+f.file_name,'alumni-button');b.type='button';const notice=el('p','');parent.append(b,notice);b.onclick=async()=>{if(!active())return;b.disabled=true;try{const {data:{session}}=await db.auth.getSession();if(!session||!active())throw Error('Sign in again.');const res=await fetch(chapter.supabaseUrl.replace(/\/$/,'')+'/functions/v1/newsletter-archive-files',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:chapter.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({newsletter_id:id,file_id:f.id})});if(!res.ok)throw Error('Attachment unavailable. Refresh the archive.');const blob=await res.blob();if(!active())return;const url=URL.createObjectURL(blob);archiveUrls.push(url);if(['photo','cover_image'].includes(f.file_type)){const img=document.createElement('img');img.src=url;img.alt=f.alt_text||'';img.className='archive-photo';notice.replaceChildren(img,el('span',f.caption||''));b.hidden=true;}else{const a=document.createElement('a');a.href=url;a.download=f.file_name||'newsletter';a.click();notice.textContent='Download requested.';}}catch(e){if(active())notice.textContent=e.message;}finally{if(active())b.disabled=false;}};}root.scrollIntoView({block:'start'});}catch(e){if(active())root.textContent=e.message;}}
if(page==='portal'&&$('archiveReload')&&$('archiveSearch')&&$('archiveYear')){$('archiveReload').onclick=loadArchive;$('archiveSearch').oninput=renderArchive;$('archiveYear').onchange=renderArchive;}
init().catch(e=>{status(e.message||'Unable to initialize alumni services.',true);});
