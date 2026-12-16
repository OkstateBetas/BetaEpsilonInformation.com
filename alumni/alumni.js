/* Public browser code. Access to member data is enforced by Supabase RLS. */
"use strict";
const $ = id => document.getElementById(id);
const page = document.querySelector('main').dataset.page;
let db, user, profile, isApproved = false, demo = false, tree = [];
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
function hasPaymentLink(){
 try{const u=new URL(chapter.donationUrl);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}
}
function checkoutLink(donationId){
 const u=hasPaymentLink();if(!u)return null;
 // An opaque reference is useful for Stripe reconciliation; no email, payment
 // credentials or private donor note is put in the URL. It is NOT proof of payment.
 if(u.hostname==='buy.stripe.com'&&donationId)u.searchParams.set('client_reference_id',donationId);
 return u.href;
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
  s.onload=()=>window.supabase?ok():fail(new Error('Authentication library unavailable.'));
  s.onerror=()=>fail(new Error('Unable to load authentication. Check your connection.'));
  document.head.append(s);
 });
}
async function reloadProfile() {
  profile=read(await db.from('alumni_profiles').select('id,first_name,last_name,newsletter,requested_portal,status').eq('id',user.id).single());
  isApproved=read(await db.rpc('is_approved_alumnus'))===true;
}
function clearPrivate(){
 clearPhoto();
 if($('payment')){$('payment').hidden=true;$('payment').removeAttribute('href');}
 $('privateContent').hidden=true;$('portalLinks').hidden=true;
 for(const id of ['eventList','familyTree','recommendList','donationList','issues'])$(id).replaceChildren();
 tree=[];isApproved=false;profile=null;user=null;
}
function showLogin(message=''){
 clearPrivate();$('dashboard').hidden=true;$('account').hidden=false;
 $('loginForm').hidden=false;$('resetForm').hidden=true;status(message);
 if(db){$('loginForm').querySelector('button').disabled=false;$('forgot').disabled=false;}
}
async function showDashboard(){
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
 const issues=read(await db.from('alumni_newsletters').select('title,summary,issue_date').eq('published',true).order('issue_date',{ascending:false}));
 list('issues',issues,'Newsletter issues will appear here after publication.',i=>card(i.title,i.issue_date+'\n'+i.summary));
 if(!isApproved){for(const id of ['eventList','familyTree','recommendList','donationList'])$(id).replaceChildren();return;}
 const [events,rsvps,family,recs,donations]=await Promise.all([
  db.from('alumni_events').select('id,title,event_type,starts_at,location,description').eq('published',true).gte('starts_at',new Date().toISOString()).order('starts_at'),
  db.from('alumni_rsvps').select('event_id,response').eq('user_id',user.id),
  db.from('alumni_family').select('id,display_name,crossing_line,big_id').eq('published',true).order('display_name'),
  db.from('alumni_recommendations').select('category,body,status').eq('user_id',user.id).order('created_at',{ascending:false}),
  db.from('alumni_donations').select('id,amount,purpose,recognition,status').eq('user_id',user.id).order('created_at',{ascending:false})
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
 const records=read(donations), paymentEnabled=!!hasPaymentLink();
 $('payment').hidden=true;$('payment').removeAttribute('href');
 $('paymentNotice').hidden=paymentEnabled;
 $('paymentInstructions').hidden=!paymentEnabled;
 list('donationList',records,'Your recorded contribution intentions will appear here.',d=>{
   const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(d.amount);
   const c=card(money+' · '+d.status,d.purpose+' · '+(d.recognition==='public'?'Public recognition permitted':'Private recognition'));
   if(paymentEnabled&&d.status==='Intent recorded'){
     const link=el('a','Pay '+money+' on secure checkout ↗','alumni-button secondary-button payment-action');
     link.href=checkoutLink(d.id);link.target='_blank';link.rel='noopener noreferrer';
     c.append(el('p','If you have already paid, wait for chapter verification before paying again.','source'),link);
   }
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
 if(!session){showLogin();return}
 user=read(await db.auth.getUser()).user;
 await reloadProfile();await showDashboard();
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
 if(d.get('password')!==d.get('confirm'))throw new Error('Passwords do not match.');
 read(await db.auth.updateUser({password:d.get('password')}));f.reset();await db.auth.signOut();showLogin('Password updated. Sign in using your new password.');
});
onForm('prefsForm',async(d)=>savePrefs(d.has('newsletter'),isApproved||d.has('portal')));
onForm('recommendForm',async(d,f)=>{
 read(await db.from('alumni_recommendations').insert({user_id:user.id,category:d.get('category'),body:d.get('body').trim()}));f.reset();await showDashboard();status('Your recommendation was sent to the chapter.');
});
onForm('donationForm',async(d,f)=>{
 const record=read(await db.from('alumni_donations').insert({user_id:user.id,amount:Number(d.get('amount')),purpose:d.get('purpose'),note:d.get('note').trim(),recognition:d.get('recognition')}).select('id').single());
 f.reset();await showDashboard();
 const url=checkoutLink(record.id);
 if(url){$('payment').href=url;$('payment').hidden=false;status('Donation details saved. Continue to secure checkout to make the payment; no money has been collected yet.');$('payment').focus();}
 else status('Contribution intention recorded. No payment has been processed.');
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
  let recovery=false;
  db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recovery=true;clearPrivate();$('dashboard').hidden=true;$('account').hidden=false;$('loginForm').hidden=true;$('resetForm').hidden=false;status('Choose your new password.');}
    if(event==='SIGNED_OUT'&&!demo&& !recovery) showLogin('Signed out.');
  });
  await db.auth.getSession();if(!recovery)await signInSession();
 }catch(e){if(page==='portal')showLogin();status(e.message||'Unable to connect. Please try again.',true)}
}
init();
