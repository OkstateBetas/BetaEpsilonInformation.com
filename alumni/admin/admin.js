/* Beta Epsilon officer interface. All authorization is enforced by the SQL RPCs. */
'use strict';
const $=id=>document.getElementById(id);
let db=null, data=null, section='overview', generation=0, refreshing=false, busy=false, activeEmail='';
let memberPhotoEpoch=0, memberPhotoUrl='';
const sectionInfo={
 overview:['Overview','A snapshot of alumni registrations, activity and chapter contributions.'],
 members:['Alumni & approvals','Verify membership before granting access to the private alumni website.'],
 events:['Events & RSVPs','Organize tailgates, reunions and alumni events.'],
 recommendations:['Recommendations','Review suggestions submitted by approved alumni.'],
 family:['Family tree','Manage verified Big and Little Brother relationships.'],
 donations:['Donations & recognition','Review contributions and approve public recognition only after confirming payment.'],
 newsletters:['Newsletter','Manage issue summaries and export current, opted-in recipients.']
};
const fmtMoney=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0);
const fmtDate=s=>s?new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Chicago'}).format(new Date(s))+' CT':'—';
const titleCase=s=>s?String(s).charAt(0).toUpperCase()+String(s).slice(1):'—';
const name=p=>p?([p.first_name,p.last_name].filter(Boolean).join(' ')||p.email||'Unnamed alumnus'):'Former member';
const member=id=>data?.profiles.find(p=>p.id===id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
const button=(text,fn,cls='outline')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;};
const tag=(text,cls='')=>el('span',text,'tag '+cls);
const msg=(text='',error=false)=>{$('notice').textContent=text;$('notice').classList.toggle('error',error);};
const read=r=>{if(r.error)throw r.error;return r.data;};
const denied=e=>e?.code==='42501'||e?.code==='PGRST301'||e?.status===401||/officer access required|invalid jwt|jwt expired/i.test(e?.message||'');
const message=e=>e?.message||'Unable to complete the request. Try again.';
function configured(){
 if(typeof chapter==='undefined'||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(chapter.supabaseUrl)||!chapter.publishableKey)return false;
 if(chapter.publishableKey.startsWith('sb_publishable_'))return true;
 try{return JSON.parse(atob(chapter.publishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';}catch{return false;}
}
function loadSDK(){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';s.onload=()=>window.supabase?resolve():reject(new Error('Authentication library unavailable.'));s.onerror=()=>reject(new Error('Unable to load authentication. Check your connection.'));document.head.append(s);});}
function forgetMemberPhoto(){
 memberPhotoEpoch++;
 if(memberPhotoUrl)URL.revokeObjectURL(memberPhotoUrl);
 memberPhotoUrl='';
 const img=$('member-photo-image');if(img){img.removeAttribute('src');img.hidden=true;}
 if($('member-photo-notice'))$('member-photo-notice').textContent='';
}
function closeMemberPhoto(){
 forgetMemberPhoto();
 const d=$('member-photo-dialog');if(d?.open)d.close();
}
async function viewMemberPhoto(p){
 if(!data||!db?.storage||typeof BEPhoto==='undefined')return msg('Private photo service is unavailable.',true);
 forgetMemberPhoto();
 const epoch=memberPhotoEpoch,token=generation,d=$('member-photo-dialog');
 $('member-photo-title').textContent=name(p);$('member-photo-notice').textContent='Checking photo…';
 if(!d.open)d.showModal();
 try{
  const image=await BEPhoto.down(db,p.id);
  if(epoch!==memberPhotoEpoch||token!==generation||!d.open)return;
  if(!image){$('member-photo-notice').textContent='No profile photo uploaded or available.';return;}
  memberPhotoUrl=URL.createObjectURL(image);$('member-photo-image').src=memberPhotoUrl;$('member-photo-image').hidden=false;$('member-photo-notice').textContent='';
 }catch(e){if(epoch===memberPhotoEpoch&&token===generation){if(denied(e))await endAccess('Officer access is no longer available.',true);else $('member-photo-notice').textContent='Unable to load this photo.';}}
}
function locked(text='',error=false){
 closeMemberPhoto();
 generation++;data=null;activeEmail='';section='overview';refreshing=false;busy=false;
 if($('editor').open)$('editor').close();
 $('edit-fields').replaceChildren();$('edit-message').textContent='';$('panel').replaceChildren();
 $('officer-email').textContent='';$('pending-count').textContent='';$('refresh').disabled=false;
 $('login').hidden=false;$('dashboard').hidden=true;$('login-form').reset();$('login-form').querySelector('button').disabled=!db;
 msg(text,error);
}
async function endAccess(text,error=false){
 locked(text,error);
 try{await db.auth.signOut({scope:'local'});}catch{}
 msg(text,error);
}
function checkPayload(d){
 for(const k of ['profiles','events','rsvps','recommendations','family','donations','newsletters','audit'])if(!Array.isArray(d?.[k]))throw new Error('Install the new admin-dashboard.sql migration in Supabase first.');
 return d;
}
async function snapshot(){return checkPayload(read(await db.rpc('alumni_admin_snapshot')));}
async function loginSession(){
 const token=generation;
 const user=read(await db.auth.getUser()).user;
 if(!user)throw new Error('Sign in to continue.');
 const records=await snapshot();
 if(token!==generation)return;
 data=records;activeEmail=user.email||'Officer';$('officer-email').textContent=activeEmail;
 $('login').hidden=true;$('dashboard').hidden=false;render();msg('');
}
async function refresh(quiet=false){
 if(!data||refreshing||busy)return;
 const token=generation;refreshing=true;$('refresh').disabled=true;
 try{const records=await snapshot();if(token!==generation)return;data=records;render();if(!quiet)msg('Dashboard updated.');}
 catch(e){if(token!==generation)return;if(denied(e))await endAccess('Officer access is no longer available. Please sign in again.',true);else if(!quiet)msg(message(e),true);}
 finally{if(token===generation){refreshing=false;$('refresh').disabled=false;}}
}
async function change(action,payload,success,onSaved,rpc='alumni_admin_change'){
 if(!data||busy)return false;
 if(refreshing){msg('Wait for the current refresh to finish, then try again.');return false;}
 const token=generation;busy=true;$('refresh').disabled=true;
 try{
   read(await db.rpc(rpc,rpc==='alumni_admin_change'?{action,payload}:payload));
   if(token!==generation)return false;
   if(onSaved)onSaved();
   try{const records=await snapshot();if(token!==generation)return false;data=records;render();msg(success);}
   catch(e){if(token!==generation)return false;if(denied(e))await endAccess('Change saved; officer access has ended.',true);else msg('Change saved, but refresh failed. Select Refresh data before making another change.',true);}
   return true;
 }catch(e){
   if(token!==generation)return false;
   if(denied(e))await endAccess('Officer access is no longer available.',true);
   else{msg(message(e),true);if($('editor').open)$('edit-message').textContent=message(e);}
   return false;
 }finally{if(token===generation){busy=false;$('refresh').disabled=false;}}
}
function navigate(next){if(!sectionInfo[next]||!data)return;section=next;render();window.scrollTo({top:0,behavior:'instant'});}
const pending=p=>p.requested_portal&&p.status==='pending';
const approved=p=>p.requested_portal&&p.email_confirmed&&p.status==='approved';
const subscriber=p=>p.newsletter&&p.email_confirmed;
function render(){
 if(!data)return;
 const [title,desc]=sectionInfo[section];$('section-title').textContent=title;$('section-desc').textContent=desc;
 $('pending-count').textContent=data.profiles.filter(pending).length||'';
 for(const b of $('side-nav').querySelectorAll('button')){if(b.dataset.section===section)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 $('panel').replaceChildren();
 ({overview,members,events,recommendations,family,donations,newsletters}[section])($('panel'));
}
function stats(items){const box=el('div',undefined,'stats');for(const [val,label] of items){const n=el('div',undefined,'stat');n.append(el('strong',val),el('span',label));box.append(n);}return box;}
function card(title){const n=el('article',undefined,'content-card');if(title)n.append(el('h2',title));return n;}
function empty(text){return el('div',text,'empty');}
function overview(root){
 root.append(stats([[data.profiles.length,'Registered alumni'],[data.profiles.filter(pending).length,'Pending access requests'],[data.profiles.filter(approved).length,'Approved & verified'],[data.profiles.filter(subscriber).length,'Confirmed newsletter subscribers']]));
 const grid=el('div',undefined,'overview-columns'),c=card('Chapter at a glance'),a=card('Recent officer activity');
 const upcoming=data.events.filter(e=>e.published&&new Date(e.starts_at)>new Date()).length;
 const received=data.recommendations.filter(r=>r.status==='Received').length;
 const verified=data.donations.filter(d=>d.status==='Payment verified').reduce((s,d)=>s+Number(d.amount),0);
 const intents=data.donations.filter(d=>d.status==='Intent recorded').reduce((s,d)=>s+Number(d.amount),0);
 const quick=el('div',undefined,'quick-actions');
 for(const [label,to] of [[data.profiles.filter(pending).length+' requests to review','members'],[upcoming+' upcoming published events','events'],[received+' new recommendations','recommendations'],[fmtMoney(intents)+' in recorded contribution intentions','donations'],[fmtMoney(verified)+' in manually verified payments','donations']])quick.append(button(label+' →',()=>navigate(to)));
 c.append(quick);const activity=el('ul',undefined,'activity');
 const labels={membership_status:'Membership status updated',newsletter_unsubscribe:'Newsletter unsubscribed',event_save:'Event saved',recommendation_status:'Recommendation updated',family_save:'Family tree updated',donation_status:'Donation status updated',recognition_approved:'Public donor recognition approved',recognition_removed:'Public donor recognition removed',newsletter_save:'Newsletter issue saved',newsletter_export:'Recipient list exported'};
 for(const item of data.audit){const li=el('li',labels[item.action]||'Officer action');li.append(el('small',(item.officer||'Former officer')+' · '+fmtDate(item.created_at)));activity.append(li);}
 a.append(data.audit.length?activity:el('p','No changes have been recorded yet.'));grid.append(c,a);root.append(grid);
}
function table(headers,rows){const w=el('div',undefined,'table-wrap'),t=el('table',undefined,'data-table'),head=el('thead'),tr=el('tr');for(const h of headers){const th=el('th',h);th.scope='col';tr.append(th);}head.append(tr);const body=el('tbody');for(const row of rows){const tr=el('tr');for(const value of row){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=String(value??'—');tr.append(td);}body.append(tr);}t.append(head,body);w.append(t);return w;}
function stack(main,sub){const n=el('div');n.append(el('strong',main),el('small',sub||'—'));return n;}
function select(options,value,label){const s=el('select',undefined,'status-select');s.setAttribute('aria-label',label);for(const x of options){const [v,l]=Array.isArray(x)?x:[x,x];const o=el('option',l);o.value=v;s.append(o);}s.value=value;return s;}
function searchBox(placeholder){const s=el('input',undefined,'search');s.type='search';s.placeholder=placeholder;s.setAttribute('aria-label',placeholder);return s;}
function controls(root,placeholder,options,update,initial='all'){
 const bar=el('div',undefined,'toolbar'),filter=el('div',undefined,'filter'),s=searchBox(placeholder),f=select(options,initial,'Filter records'),count=el('span','','count'),out=el('div');filter.append(s,f);bar.append(filter,count);root.append(bar,out);
 const draw=()=>{const result=update(s.value.toLowerCase().trim(),f.value);out.replaceChildren(result.node);count.textContent=result.count+' '+(result.count===1?'record':'records');};s.addEventListener('input',draw);f.addEventListener('change',draw);draw();
}
function actions(...nodes){const d=el('div',undefined,'actions-row');d.append(...nodes);return d;}
function statusAction(current,options,label,action,id,confirmFn){
 const s=select(options,current,label),save=button('Save',async()=>{if(s.value===current)return msg('No change to save.');if(confirmFn&&!confirmFn(s.value))return;save.disabled=true;await change(action,{id,status:s.value},'Status updated.');save.disabled=false;});return actions(s,save);
}
function members(root){
 controls(root,'Search name, email, year or employer',[['all','All registrations'],['pending','Pending requests'],['approved','Approved access'],['declined','Declined'],['newsletter','Newsletter subscribers'],['unconfirmed','Unconfirmed email']],(term,filter)=>{
 const rows=data.profiles.filter(p=>{
 const matches=[name(p),p.email,p.crossing_year,p.crossing_semester,p.employer].join(' ').toLowerCase().includes(term);
 return matches&&(filter==='all'||filter==='pending'&&pending(p)||filter==='approved'&&approved(p)||filter==='declined'&&p.status==='declined'||filter==='newsletter'&&subscriber(p)||filter==='unconfirmed'&&!p.email_confirmed);
 });
 const node=rows.length?table(['Alumnus','Crossing / employer','Email','Portal access','Newsletter','Actions'],rows.map(p=>{
   const access=tag(p.requested_portal?titleCase(p.status):'Not requested',approved(p)?'good':pending(p)?'wait':p.status==='declined'?'bad':'');
   const manage=el('div'),opts=[['pending','Pending'],['declined','Declined'],['approved','Approved']];
   const selector=select(opts,p.status,'Access status for '+name(p));
   if(!p.email_confirmed||!p.requested_portal)selector.querySelector('option[value="approved"]').disabled=true;
   const b=button('Save access',async()=>{if(selector.value===p.status)return msg('No change to save.');if(selector.value==='approved'&&!confirm('Have you verified '+name(p)+' is a Beta Epsilon alumnus? This grants private website access.'))return;if(selector.value!=='approved'&&p.status==='approved'&&!confirm('Remove private portal access for '+name(p)+'?'))return;b.disabled=true;await change('membership_status',{id:p.id,status:selector.value},'Alumni access updated.');b.disabled=false;});
   manage.append(actions(selector,b),button('View photo',()=>viewMemberPhoto(p)));
   if(p.newsletter)manage.append(button('Unsubscribe',async()=>{if(confirm('Stop newsletter emails for '+name(p)+'? This does not remove website access.'))await change('newsletter_unsubscribe',{id:p.id},'Newsletter subscription turned off.');},'danger'));
   return [stack(name(p),p.email),stack([p.crossing_semester,p.crossing_year].filter(Boolean).join(' ')||'Not provided',p.employer),tag(p.email_confirmed?'Confirmed':'Unconfirmed',p.email_confirmed?'good':'wait'),access,tag(p.newsletter?(p.email_confirmed?'Subscribed':'Pending confirmation'):'Off',subscriber(p)?'good':''),manage];
 })):empty('No registrations match this filter.');
 return {node,count:rows.length};});
}
function dateLocal(s){if(!s)return '';const d=new Date(s);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function field(label,key,value='',opts={}){
 const l=el('label',label);let input;
 if(opts.options){input=select(opts.options,value,label);input.className='';}
 else if(opts.type==='textarea'){input=el('textarea');input.value=value??'';input.rows=4;}
 else{input=el('input');input.type=opts.type||'text';if(opts.type==='checkbox'){input.checked=!!value;l.className='check';l.textContent='';l.append(input,el('span',label));}else input.value=value??'';}
 input.name=key;if(opts.required)input.required=true;if(opts.max)input.maxLength=opts.max;
 if(opts.type!=='checkbox')l.append(input);return l;
}
function edit(kind,record={}){
 let fields,title,action;
 if(kind==='event'){
 title=record.id?'Edit event':'New event';action='event_save';
 const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'device local time';
 fields=[field('Event title','title',record.title,{required:true,max:160}),field('Event type','event_type',record.event_type||'Tailgate',{required:true,max:80}),field('Starts at ('+tz+')','starts_at',dateLocal(record.starts_at),{type:'datetime-local',required:true}),field('Location','location',record.location,{max:300}),field('Description','description',record.description,{type:'textarea',max:5000}),field('Publish to approved alumni','published',record.published,{type:'checkbox'})];
 }else if(kind==='family'){
 title=record.id?'Edit family entry':'New family entry';action='family_save';
 fields=[field('Display name','display_name',record.display_name,{required:true,max:160}),field('Crossing line','crossing_line',record.crossing_line,{max:160}),field('Big Brother','big_id',record.big_id||'',{options:[['','None / unknown'],...data.family.filter(x=>x.id!==record.id).map(x=>[x.id,x.display_name+(x.crossing_line?' · '+x.crossing_line:'')])]}),field('Publish to approved alumni (permission obtained)','published',record.published,{type:'checkbox'})];
 }else{
 title=record.id?'Edit issue':'New newsletter issue';action='newsletter_save';
 fields=[field('Issue title','title',record.title,{required:true,max:160}),field('Issue date','issue_date',record.issue_date||dateLocal(new Date()).slice(0,10),{type:'date',required:true}),field('Summary shown in alumni portal','summary',record.summary,{type:'textarea',max:5000}),field('Publish issue summary','published',record.published,{type:'checkbox'})];
 }
 $('edit-title').textContent=title;$('edit-fields').replaceChildren(...fields);$('edit-message').textContent='';$('save-editor').disabled=false;
 $('edit-form').onsubmit=async e=>{
   e.preventDefault();const f=new FormData(e.currentTarget),payload=Object.fromEntries(f);payload.id=record.id||'';payload.published=f.has('published');
   if(kind==='event')payload.starts_at=new Date(payload.starts_at).toISOString();
   $('save-editor').disabled=true;
   await change(action,payload,'Saved successfully.',()=>$('editor').close());
   $('save-editor').disabled=false;
 };
 $('editor').showModal();
}
function events(root){
 const bar=el('div',undefined,'toolbar');bar.append(el('span',data.events.length+' event records','count'),button('+ New event',()=>edit('event'),'action'));root.append(bar);
 if(!data.events.length){root.append(empty('No events yet. Create your first tailgate or reunion.'));return;}
 const grid=el('div',undefined,'record-grid');for(const e of data.events){
 const c=card(),head=el('div',undefined,'record-head');head.append(el('h3',e.title),tag(e.published?'Published':'Draft',e.published?'good':''));c.append(head,el('p',e.event_type+' · '+fmtDate(e.starts_at)+'\n'+(e.location||'Location TBD')+'\n'+e.description,'record-meta'));
 const r=data.rsvps.filter(x=>x.event_id===e.id),d=el('details'),summary=el('summary',r.filter(x=>x.response==='Going').length+' going · '+r.filter(x=>x.response==='Maybe').length+' maybe · '+r.filter(x=>x.response==='Not going').length+' not going');
 d.append(summary);if(r.length){const list=el('ul',undefined,'rsvp-list');for(const x of r)list.append(el('li',name(member(x.user_id))+' — '+x.response));d.append(list);}else d.append(el('p','No responses yet.'));
 c.append(d,actions(button('Edit event',()=>edit('event',e))));grid.append(c);
 }root.append(grid);
}
function recommendations(root){
 controls(root,'Search recommendations or member',[['all','All statuses'],'Received','Reviewed','Planned','Closed'],(term,filter)=>{
 const records=data.recommendations.filter(r=>(filter==='all'||r.status===filter)&&[r.category,r.body,name(member(r.user_id))].join(' ').toLowerCase().includes(term));
 const grid=el('div',undefined,'record-grid');for(const r of records){const c=card(),head=el('div',undefined,'record-head');head.append(el('h3',r.category==='Tailgate or reunion'?'Alumni Event':r.category),tag(r.status,r.status==='Received'?'wait':''));c.append(head,el('p',name(member(r.user_id))+' · '+fmtDate(r.created_at),'record-meta'),el('p',r.body),statusAction(r.status,['Received','Reviewed','Planned','Closed'],'Recommendation status','recommendation_status',r.id));grid.append(c);}
 return {node:records.length?grid:empty('No recommendations match this filter.'),count:records.length};});
}
function family(root){
 const bar=el('div',undefined,'toolbar');bar.append(el('p','Only publish names with permission. Add Big Brothers before linking their Littles.','section-note'),button('+ Add brother',()=>edit('family'),'action'));root.append(bar);
 controls(root,'Search brother or crossing line',[['all','All entries'],['published','Published'],['draft','Draft']],(term,filter)=>{
 const records=data.family.filter(f=>(filter==='all'||(filter==='published'?f.published:!f.published))&&[f.display_name,f.crossing_line,data.family.find(x=>x.id===f.big_id)?.display_name].join(' ').toLowerCase().includes(term));
 return {node:records.length?table(['Brother','Crossing line','Big Brother','Visibility','Actions'],records.map(f=>[f.display_name,f.crossing_line||'—',data.family.find(x=>x.id===f.big_id)?.display_name||'—',tag(f.published?'Published':'Draft',f.published?'good':''),button('Edit',()=>edit('family',f))])):empty('No family entries match this filter.'),count:records.length};});
}
// Mirrors the existing public-supporter SQL function for displaying recognition status.
const recognitionApproved=d=>d.recognition==='public'&&d.status==='Payment verified'&&!!d.verified_at&&!!d.recognition_approved_at;
const recognitionVisible=d=>recognitionApproved(d)&&member(d.user_id)?.status==='approved';
const recognitionEligible=d=>d.recognition==='public'&&['Intent recorded','Payment verified'].includes(d.status)&&member(d.user_id)?.status==='approved';
function recognitionControls(d){
 const p=member(d.user_id),box=el('div',undefined,'recognition-controls');
 if(d.recognition!=='public'){
  box.append(tag('Private — never published'));
  return box;
 }
 if(d.status==='Cancelled'){
  box.append(tag('Cancelled — not published','bad'));
  return box;
 }
 if(recognitionApproved(d)){
  box.append(tag(recognitionVisible(d)?'Publicly recognized':'Approved · currently hidden',recognitionVisible(d)?'good':'wait'));
  box.append(button('Remove recognition',async()=>{
   const others=data.donations.filter(x=>x.id!==d.id&&x.user_id===d.user_id&&recognitionApproved(x)).length;
   const extra=others?' This brother has '+others+' other approved record(s); remove those as well to fully remove his name.':'';
   if(!confirm('Remove public recognition for this contribution from '+name(p)+'? The donation and verification record will be retained.'+extra))return;
   await change('recognition_removed',{donation_id:d.id},'Recognition removed.',null,'alumni_remove_recognition');
  },'danger'));
  return box;
 }
 if(!recognitionEligible(d)){
  box.append(tag('Not published'),el('small','Alumni account must be approved first.'));
  return box;
 }
 box.append(tag(d.status==='Intent recorded'?'Awaiting payment verification':'Not published','wait'));
 box.append(button('Verify & approve recognition',async()=>{
  if(!confirm('Confirm that '+fmtMoney(d.amount)+' from '+name(p)+' was actually received by the chapter, the payment matches this record, and the donor still consents to public name recognition. This publishes their name on the alumni page. Never approve a test or unpaid contribution.'))return;
  await change('recognition_approved',{donation_id:d.id},'Payment verified and public recognition approved.',null,'alumni_approve_recognition');
 },'action'));
 return box;
}
function donations(root){
 const sum=status=>data.donations.filter(d=>d.status===status).reduce((s,d)=>s+Number(d.amount),0);
 const uniqueSupporters=new Set(data.donations.filter(recognitionVisible).map(d=>d.user_id)).size;
 root.append(stats([[fmtMoney(sum('Intent recorded')),'Recorded intentions'],[fmtMoney(sum('Payment verified')),'Manually verified payments'],[data.donations.filter(d=>recognitionEligible(d)&&!recognitionApproved(d)).length,'Public requests to review'],[uniqueSupporters,'Recognized brothers']]));
 const intro=card('Public alumni recognition');
 intro.append(el('p','Only the name of an approved alumnus who chose public recognition and whose payment was independently verified is published. Private donations never appear on the public page. Amounts, notes, contact details, payment methods and photos stay private. No funds are collected by this dashboard.'));
 const link=el('a','View public alumni page ↗','recognition-link');link.href='../../alumni.html#supporters';link.target='_blank';link.rel='noopener noreferrer';intro.append(link);
 intro.append(el('p','If a brother withdraws consent, remove recognition from all of their approved donation records. Do not mark an unpaid or test record as verified.'));
 root.append(intro);
 controls(root,'Search name, reference or purpose',[['all','All records'],['review','Public requests to review'],['recognized','Publicly recognized'],['hidden','Approved but hidden'],['private','Private donations'],'Intent recorded','Payment verified','Cancelled'],(term,filter)=>{
 const rows=data.donations.filter(d=>{
  const p=member(d.user_id);
  return (filter==='all'||filter==='review'&&recognitionEligible(d)&&!recognitionApproved(d)||filter==='recognized'&&recognitionVisible(d)||filter==='hidden'&&recognitionApproved(d)&&!recognitionVisible(d)||filter==='private'&&d.recognition!=='public'||d.status===filter)
   &&[name(p),p?.email,d.purpose,d.note,d.payment_method,d.donation_reference,d.id].join(' ').toLowerCase().includes(term);
 });
 return {node:rows.length?table(['Donor / reference','Amount / purpose','Private note','Payment status','Public recognition'],rows.map(d=>{
  const p=member(d.user_id);
  const donor=stack(name(p),(p?.email||'No email')+' · '+fmtDate(d.created_at));donor.append(el('small','Ref: '+(d.donation_reference||d.id)),el('small','Method: '+(d.payment_method||'Not recorded')));
  const payment=el('div',undefined,'recognition-controls');payment.append(tag(d.status,d.status==='Payment verified'?'good':d.status==='Intent recorded'?'wait':'bad'));
  // Keep optional manual payment bookkeeping separate from public recognition.
  payment.append(statusAction(d.status,['Intent recorded','Payment verified','Cancelled'],'Donation status','donation_status',d.id,v=>{
   if(v==='Payment verified')return confirm('Has the chapter independently verified receipt of '+fmtMoney(d.amount)+' from '+name(p)+'? Do not verify unpaid or test records. This action alone does not publish a donor.');
   if(recognitionApproved(d)&&v!=='Payment verified')return confirm('Changing this payment status will also remove recognition for this record. Continue?');
   return true;
  }));
  return [donor,stack(fmtMoney(d.amount),d.purpose),d.note||'—',payment,recognitionControls(d)];
 })):empty('No contributions match this filter.'),count:rows.length};});
}
function csvCell(v){let s=String(v??'');if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
async function exportRecipients(b){
 if(!data||busy)return;
 if(!confirm('Download a private list of confirmed newsletter subscribers and individual unsubscribe links? Keep this file restricted to authorized officers; never upload it to GitHub.'))return;
 const token=generation;b.disabled=true;
 try{const rows=read(await db.rpc('alumni_admin_recipients'));if(token!==generation)return;
 const cols=['email','first_name','last_name','unsubscribe_link'];
 const csv=[cols.join(','),...rows.map(r=>cols.map(k=>csvCell(r[k])).join(','))].join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='beta-epsilon-newsletter-recipients-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 msg(rows.length+' current recipient records exported. Use individually addressed emails with each recipient’s unsubscribe link.');
 }catch(e){if(token!==generation)return;if(denied(e))await endAccess('Officer access is no longer available.',true);else msg(message(e),true);}finally{if(token===generation)b.disabled=false;}
}
function newsletters(root){
 const c=card('Newsletter recipients');
 c.append(el('p',data.profiles.filter(subscriber).length+' confirmed subscribers. Export a fresh list immediately before sending each issue. The CSV contains each recipient’s email, name and personalized unsubscribe link. You can import it into a restricted Google Sheet for a private mail-merge workflow. No automatic emails are sent here.'));
 const b=button('Export current recipients (CSV)',()=>exportRecipients(b),'action');c.append(actions(b,button('View alumni subscriptions',()=>navigate('members'))));root.append(c);
 const bar=el('div',undefined,'toolbar');bar.append(el('span','Issue archive','count'),button('+ New issue',()=>edit('newsletter'),'action'));root.append(bar);
 if(!data.newsletters.length){root.append(empty('No issue summaries yet.'));return;}
 const grid=el('div',undefined,'record-grid');for(const n of data.newsletters){const c=card(),head=el('div',undefined,'record-head');head.append(el('h3',n.title),tag(n.published?'Published':'Draft',n.published?'good':''));c.append(head,el('p',n.issue_date,'record-meta'),el('p',n.summary||'No summary.'),actions(button('Edit issue',()=>edit('newsletter',n))));grid.append(c);}root.append(grid);
}
$('close-member-photo').onclick=closeMemberPhoto;
$('member-photo-dialog').addEventListener('close',forgetMemberPhoto);
$('side-nav').addEventListener('click',e=>{const b=e.target.closest('button[data-section]');if(b)navigate(b.dataset.section);});
$('refresh').onclick=()=>refresh();
$('logout').onclick=()=>endAccess('Signed out.');
$('close-editor').onclick=()=>{if(!busy)$('editor').close();};
$('editor').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('login-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!db)return;const f=new FormData(e.currentTarget),b=e.currentTarget.querySelector('button');b.disabled=true;msg('Checking officer access…');
 try{read(await db.auth.signInWithPassword({email:String(f.get('email')).trim(),password:f.get('password')}));e.target.reset();await loginSession();}
 catch(err){await endAccess(denied(err)?'This account has not been granted officer access.':message(err),true);}
 finally{b.disabled=false;}
});
async function init(){
 if(!configured()){msg('Alumni services are not configured. Keep your existing alumni/settings.js with the public Supabase URL and publishable key.',true);return;}
 try{
  await loadSDK();
  // Separate, tab-scoped session; use the existing public key, never a secret key.
  db=window.supabase.createClient(chapter.supabaseUrl,chapter.publishableKey,{auth:{storage:sessionStorage,storageKey:'beta-epsilon-officer-session',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&data)locked('Signed out.');});
  $('login-form').querySelector('button').disabled=false;
  const session=read(await db.auth.getSession()).session;
  if(session)await loginSession();else msg('');
 }catch(e){if(db)await endAccess(denied(e)?'Officer access has not been granted.':message(e),true);else msg(message(e),true);}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh(true);});
setInterval(()=>refresh(true),60000);
init();
