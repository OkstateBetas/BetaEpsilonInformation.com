'use strict';
const $=id=>document.getElementById(id);const db=window.supabase.createClient(chapter.supabaseUrl,chapter.publishableKey,{auth:{storage:sessionStorage,storageKey:'beta-epsilon-newsletter-session',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});let previewFiles=[],previewFilesError=false,selected=null,officer=false,sectionRows=[],sectionId=null,canEdit=false,busy=false;
const msg=s=>{$('message').textContent=s};async function rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw new Error(error.message);return data;}
function action(form,fn){form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('button');if(busy)return;const values=new FormData(form);busy=true;b.disabled=true;try{await fn(values);}catch(e){msg(e.message);}finally{busy=false;b.disabled=false;}});}
function item(root,title,desc,label,fn){const a=document.createElement('article'),h=document.createElement('strong'),p=document.createElement('p'),b=document.createElement('button');h.textContent=title;p.textContent=desc;b.type="button";b.textContent=label;b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;try{await fn();}catch(e){msg(e.message);p.textContent=desc+" — "+e.message;}finally{busy=false;b.disabled=false;}};a.append(h,p,b);root.append(a);}
async function drafts(){const rows=await rpc('newsletter_list_drafts');$('drafts').replaceChildren();for(const d of rows||[])item($('drafts'),d.title,d.status,'Open',()=>openDraft(d.id));if(!rows?.length)$('drafts').textContent='No newsletters yet.';}
async function openDraft(id){
 resetDelivery(null);resetMedia(null);
 const result=await rpc('newsletter_get_draft',{p_id:id});
 const raw=result?.draft??result?.newsletter??result?.issue??result;
 const d=Array.isArray(raw)?raw[0]:raw;
 if(!d||String(d.id)!==String(id))throw new Error('Unexpected draft response. Contact an officer.');
 const editable=await rpc('newsletter_can_edit',{p_newsletter_id:id});
 selected=id;canEdit=editable===true;$('emptyEditor').hidden=true;const detail=$('detail');detail.hidden=false;
 $('detailTitle').textContent=d.title;$('detailStatus').textContent='Status: '+d.status;
 const f=$('edit');f.elements.title.value=d.title||'';f.elements.subject.value=d.email_subject||'';f.elements.intro.value=d.introduction||'';f.elements.date.value=d.issue_date||'';
 f.hidden=false;for(const field of f.querySelectorAll('input,textarea,button'))field.disabled=editable!==true;
 $('detailMessage').textContent=editable===true?'':'This newsletter is read-only.';
 renderSections(result);await refreshFiles();await loadReview(d);resetDelivery(d);resetMedia(d);detail.focus({preventScroll:true});if(matchMedia('(max-width:760px)').matches)detail.scrollIntoView({block:'start',behavior:'auto'});
}
async function editors(){const rows=await rpc('newsletter_list_editors');$('editors').replaceChildren();for(const e of rows||[])item($('editors'),e.display_name,e.email+' · '+(e.effective_access?'Active':'Inactive'),'Revoke access',async()=>{if(confirm('Revoke this editor’s access?')){await rpc('newsletter_revoke_editor',{p_user_id:e.user_id});await editors();}});}
async function enter(){const {data:{session}}=await db.auth.getSession();if(!session)return;if(await rpc('newsletter_has_access')!==true){await db.auth.signOut();throw new Error('Your account is not authorized for Newsletter Studio.');}officer=await rpc('newsletter_is_officer')===true;$('login').hidden=true;$('studio').hidden=false;$('officer').hidden=!officer;await drafts();if(officer)await editors();}
action($('login'),async f=>{const {error}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error)throw error;$('login').reset();await enter();msg('Signed in.');});
action($('create'),async f=>{const id=await rpc('newsletter_create_draft',{p_title:f.get('title'),p_creation_method:f.get('method')});await drafts();await openDraft(id);msg('Draft created.');});
action($('edit'),async f=>{await rpc('newsletter_save_draft',{p_id:selected,p_title:f.get('title'),p_email_subject:f.get('subject'),p_introduction:f.get('intro'),p_issue_date:f.get('date')});savedDetails=detailValues();await drafts();$('detailMessage').textContent='Draft saved.';msg('Draft saved.');});
action($('authorize'),async f=>{if(!officer)throw new Error('Officer access required');await rpc('newsletter_authorize_editor',{p_email:f.get('email'),p_display_name:f.get('name'),p_expires_at:f.get('expires')?new Date(f.get('expires')+'T23:59:59').toISOString():null});await editors();$('authorize').reset();msg('Editor authorized.');});


const categories={article:'Article',event_recap:'Event recap',brother_spotlight:'Brother spotlight',alumni_spotlight:'Alumni spotlight',community_service:'Community service',academic_achievement:'Academic achievement',chapter_update:'Chapter update',photo_gallery:'Photo gallery',upcoming_event:'Upcoming event',chapter_history:'Chapter history',president_message:'President message',custom:'Custom'};
const sf=$('sectionForm');for(const [value,label] of Object.entries(categories)){const o=document.createElement('option');o.value=value;o.textContent=label;sf.elements.type.append(o);}
const sectionMsg=s=>{$('sectionMessage').textContent=s;};
function renderSections(result){
 sf.hidden=true;sectionId=null;sectionMsg('');const root=$('sections');root.replaceChildren();
 const rows=result?.sections??result?.draft?.sections??result?.newsletter?.sections??result?.issue?.sections;
 if(!Array.isArray(rows)){sectionRows=[];$('addSection').hidden=true;sectionMsg('The server did not return a section list. Contact an officer before editing articles.');return;}
 sectionRows=rows.slice().sort((a,b)=>a.display_order-b.display_order||String(a.id).localeCompare(String(b.id)));$('addSection').hidden=!canEdit;
 if(!sectionRows.length)root.textContent='No sections yet.';
 for(const s of sectionRows){const card=document.createElement('article'),heading=document.createElement('h3'),meta=document.createElement('p'),body=document.createElement('p');heading.textContent=s.heading||'Untitled section';meta.textContent=`${categories[s.section_type]||s.section_type} · Position ${s.display_order}${s.author_name?' · '+s.author_name:''}`;body.textContent=s.body||'';card.append(heading,meta,body);if(canEdit){const edit=document.createElement('button'),del=document.createElement('button');edit.type=del.type='button';edit.textContent='Edit section';del.textContent='Delete';del.className='danger';edit.onclick=()=>{if(!busy)showSection(s);};del.onclick=async()=>{if(busy||!confirm('Delete this section?'))return;busy=true;del.disabled=true;try{await rpc('newsletter_delete_section',{p_newsletter_id:selected,p_section_id:s.id});await refreshSections();sectionMsg('Section deleted.');}catch(e){sectionMsg(e.message);}finally{busy=false;del.disabled=false;}};card.append(edit,document.createTextNode(' '),del);}root.append(card);}
}
function showSection(s){if(!canEdit||busy)return;sectionId=s?.id??null;sf.reset();$('sectionHeading').textContent=s?'Edit section':'New section';sf.elements.type.value=s?.section_type||'article';sf.elements.heading.value=s?.heading||'';sf.elements.author.value=s?.author_name||'';sf.elements.body.value=s?.body||'';sf.elements.order.value=s?.display_order??(sectionRows.length?Math.max(...sectionRows.map(x=>x.display_order))+1:0);sf.hidden=false;sf.elements.heading.focus();}
async function refreshSections(){const result=await rpc('newsletter_get_draft',{p_id:selected});canEdit=await rpc('newsletter_can_edit',{p_newsletter_id:selected})===true;renderSections(result);await refreshFiles();}
$('addSection').onclick=()=>showSection(null);$('cancelSection').onclick=()=>{if(!busy){sf.hidden=true;sectionId=null;}};
action(sf,async f=>{if(!selected||!canEdit)throw new Error('Editing is not allowed.');try{await rpc('newsletter_save_section',{p_newsletter_id:selected,p_section_id:sectionId,p_section_type:f.get('type'),p_heading:f.get('heading'),p_body:f.get('body'),p_author_name:f.get('author'),p_display_order:Number(f.get('order'))});await refreshSections();sectionMsg('Section saved.');}catch(e){sectionMsg(e.message);}});
const ff=$('fileForm'), fm=s=>{$('fileMessage').textContent=s;};
async function fileRequest(action,values=new FormData()){
 const {data:{session},error}=await db.auth.getSession();if(error||!session)throw new Error('Sign in required.');
 values.set('action',action);values.set('newsletter_id',selected);
 const r=await fetch(chapter.supabaseUrl.replace(/\/$/,'')+'/functions/v1/newsletter-files',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:chapter.publishableKey},body:values});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e.error||'File request failed ('+r.status+').');}
 return action==='download'?r.blob():r.json();
}
function fileType(){const type=ff.elements.file_type.value;ff.elements.section_id.disabled=type!=='photo';if(type!=='photo')ff.elements.section_id.value='';ff.elements.file.accept=type==='photo'||type==='cover_image'?'image/jpeg,image/png,image/webp':type==='newsletter_pdf'?'.pdf':'.pdf,.docx,.pptx';}
ff.elements.file_type.onchange=fileType;
async function refreshFiles(){
 previewFiles=[];previewFilesError=false;const root=$('fileList');root.replaceChildren();ff.hidden=true;fm('Loading files…');
 try{const result=await fileRequest('list');if(!Array.isArray(result.files))throw new Error('Unexpected file list.');
 previewFiles=result.files.slice();const select=ff.elements.section_id;select.replaceChildren(new Option('Whole newsletter',''));for(const s of sectionRows)select.add(new Option(s.heading||'Untitled section',s.id));fileType();ff.hidden=!canEdit;fm('');
 if(!result.files.length)root.textContent='No files uploaded yet.';
 for(const f of result.files){const card=document.createElement('article'),title=document.createElement('strong'),meta=document.createElement('p');title.textContent=f.file_name;meta.textContent=f.file_type.replaceAll('_',' ')+' · '+Math.ceil(f.file_size/1024)+' KB'+(f.caption?' · '+f.caption:'');card.append(title,meta);
 const download=document.createElement('button');download.type='button';download.textContent='Download';download.onclick=async()=>{if(busy)return;busy=true;download.disabled=true;try{const data=new FormData();data.set('file_id',f.id);const blob=await fileRequest('download',data);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=f.file_name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){fm(e.message);}finally{busy=false;download.disabled=false;}};card.append(download);
 if(canEdit){const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Remove';remove.onclick=async()=>{if(busy||!confirm('Remove this file?'))return;busy=true;remove.disabled=true;try{const data=new FormData();data.set('file_id',f.id);const r=await fileRequest('remove',data);await refreshFiles();fm(r.cleanup_pending?'File removed from newsletter; storage cleanup requires an officer.':'File removed.');}catch(e){fm(e.message);}finally{busy=false;remove.disabled=false;}};card.append(document.createTextNode(' '),remove);}root.append(card);}
 }catch(e){previewFilesError=true;fm(e.message);}
}
action(ff,async data=>{try{if(!canEdit||!selected)throw new Error('Editing is not allowed.');const file=data.get('file');if(!file||!file.size||file.size>10485760)throw new Error('Choose a file up to 10 MB.');if(['photo','cover_image'].includes(data.get('file_type'))&&!String(data.get('alt_text')||'').trim())throw new Error('Please enter an image description.');await fileRequest('upload',data);ff.reset();await refreshFiles();fm('File uploaded.');}catch(e){fm(e.message);}});
$('logout').onclick=async()=>{if(busy)return;await db.auth.signOut();location.reload();};

// Private, local preview. No email is sent and no files are published.
const pd=$('previewDialog'), paper=$('previewPaper');let previewUrls=[],previewRun=0;
function clearPreview(){previewRun++;for(const u of previewUrls)URL.revokeObjectURL(u);previewUrls=[];paper.replaceChildren();}
function node(parent,tag,value,cls){const el=document.createElement(tag);if(value!=null)el.textContent=value;if(cls)el.className=cls;parent.append(el);return el;}
function previewWidth(mobile){paper.classList.toggle('mobile-preview',mobile);$('previewDesktop').setAttribute('aria-pressed',String(!mobile));$('previewMobile').setAttribute('aria-pressed',String(mobile));}
$('previewDesktop').onclick=()=>previewWidth(false);$('previewMobile').onclick=()=>previewWidth(true);$('previewClose').onclick=()=>pd.close();pd.addEventListener('close',clearPreview);
$('previewOpen').onclick=async()=>{
 if(busy||!selected)return;clearPreview();const run=previewRun;const issue=selected;const f=$('edit').elements;const files=previewFiles.slice();const sections=sectionRows.slice();const warnings=[];if(previewFilesError)warnings.push('File list unavailable. Reopen the draft and try again.');
 const mast=node(paper,'div',null,'preview-mast');node(mast,'div','Σ Λ Β','preview-greek');node(mast,'div','BETA EPSILON','preview-brand');node(mast,'div','Alumni Newsletter');node(mast,'div',f.date.value||'Undated issue','preview-date');
 const content=node(paper,'div',null,'preview-content');node(content,'h1',f.title.value||'Untitled newsletter');node(content,'p','Email subject: '+(f.subject.value||'Not set'),'preview-subject');
 const jobs=[];function photo(parent,file){const fig=node(parent,'figure',null,'preview-figure');const img=node(fig,'img');img.alt=file.alt_text||'';img.hidden=true;const status=node(fig,'p','Loading image…','preview-note');if(file.caption)node(fig,'figcaption',file.caption);jobs.push({file,img,status});}
 for(const file of files.filter(x=>x.file_type==='cover_image'))photo(content,file);
 node(content,'p',f.intro.value,'preview-copy');
 for(const s of sections){const block=node(content,'section',null,'preview-section');node(block,'div',categories[s.section_type]||s.section_type,'preview-kicker');node(block,'h2',s.heading||'Untitled section');if(s.author_name)node(block,'p','By '+s.author_name,'preview-note');node(block,'p',s.body||'','preview-copy');for(const file of files.filter(x=>x.file_type==='photo'&&String(x.section_id)===String(s.id)))photo(block,file);}
 const loose=files.filter(x=>x.file_type==='photo'&&!sections.some(s=>String(s.id)===String(x.section_id)));if(loose.length){const block=node(content,'section',null,'preview-section');node(block,'h2','Photos');for(const file of loose)photo(block,file);}
 const docs=files.filter(x=>['newsletter_pdf','original_document'].includes(x.file_type));if(docs.length){const block=node(content,'section',null,'preview-section');node(block,'h2','Documents');for(const file of docs)node(block,'p',file.file_name+' — private draft attachment');}
 const foot=node(paper,'div',null,'preview-footer');node(foot,'p','Sigma Lambda Beta · Beta Epsilon Chapter');const link=node(foot,'a','Visit our website');link.href='https://okstatebetas.com/';node(foot,'p','Unsubscribe link added during email delivery setup.','preview-note');
 $('previewMessage').textContent=warnings.join(' ')||'Private preview only. Nothing will be sent.';previewWidth(false);pd.showModal();
 for(const job of jobs){if(run!==previewRun||selected!==issue)return;try{const data=new FormData();data.set('file_id',job.file.id);const blob=await fileRequest('download',data);if(run!==previewRun||selected!==issue)return;const url=URL.createObjectURL(blob);previewUrls.push(url);job.img.onerror=()=>{job.img.hidden=true;job.status.hidden=false;job.status.textContent='Image could not be displayed.';};job.img.src=url;job.img.hidden=false;job.status.hidden=true;}catch(e){if(run===previewRun)job.status.textContent='Image unavailable: '+e.message;}}
};

// Review actions use existing server-authorized RPCs. No delivery calls.
let savedDetails='', reviewStatus='';
function detailValues(){const f=$('edit').elements;return JSON.stringify([f.title.value,f.subject.value,f.intro.value,f.date.value]);}
const reviewMsg=t=>{$('reviewMessage').textContent=t;};
async function loadReview(d){
 savedDetails=detailValues();reviewStatus=d.status;
 $('reviewState').textContent='Status: '+String(d.status).replaceAll('_',' ');
 $('submitReview').hidden=!(canEdit&&['draft','revision_requested'].includes(d.status));
 $('reviewForm').hidden=!(officer&&d.status==='submitted');$('reviewForm').reset();reviewMsg('');
 const root=$('reviewHistory');root.replaceChildren();
 try{const rows=await rpc('newsletter_get_reviews',{p_newsletter_id:d.id});if(!Array.isArray(rows))throw new Error('Unexpected review history.');
 if(!rows.length)root.textContent='No reviews yet.';
 for(const r of rows){const card=node(root,'article');node(card,'strong',String(r.decision||'Review').replaceAll('_',' '));if(r.feedback)node(card,'p',r.feedback,'review-feedback');const date=r.created_at||r.reviewed_at;if(date)node(card,'p',new Date(date).toLocaleString(),'review-note');}
 }catch(e){root.textContent='Review history unavailable: '+e.message;}
}
$('submitReview').onclick=async()=>{
 if(busy||!selected||!canEdit||!['draft','revision_requested'].includes(reviewStatus))return;
 if(savedDetails!==detailValues()||!sf.hidden||ff.elements.file.files.length){reviewMsg('Save your draft and finish or cancel any section or file edits before submitting.');return;}
 if(!confirm('Submit this saved newsletter for officer review? Editing will be locked.'))return;
 busy=true;const b=$('submitReview');b.disabled=true;try{const id=selected;const ok=await rpc('newsletter_submit',{p_newsletter_id:id});if(ok!==true)throw new Error('Submission was not confirmed. Reopen the draft to check its status.');await openDraft(id);await drafts();reviewMsg('Submitted for officer review. No email sent.');}catch(e){reviewMsg(e.message);}finally{busy=false;b.disabled=false;}
};
action($('reviewForm'),async f=>{try{if(!officer||reviewStatus!=='submitted')throw new Error('Officer review requires a submitted newsletter.');const decision=f.get('decision'),feedback=String(f.get('feedback')||'').trim();if(!['approved','revision_requested'].includes(decision))throw new Error('Choose a decision.');if(decision==='revision_requested'&&!feedback)throw new Error('Enter feedback explaining the requested revisions.');if(!confirm(decision==='approved'?'Approve this newsletter? No email will be sent.':'Return this newsletter for revisions?'))return;const id=selected;const ok=await rpc('newsletter_review',{p_newsletter_id:id,p_decision:decision,p_feedback:feedback});if(ok!==true)throw new Error('Decision was not confirmed. Reopen the draft to check its status.');await openDraft(id);await drafts();reviewMsg(decision==='approved'?'Newsletter approved. No email sent.':'Revisions requested.');}catch(e){reviewMsg(e.message);}});
const subscriberFields={subEligible:'eligible_subscribers',subListed:'already_on_list',subNew:'new_contacts',subBlocked:'blocked_contacts',subExisting:'existing_allowed_contacts'};
async function subscriberAction(sync){
 if(busy||!officer)return;
 if(sync&&!confirm('Synchronize newsletter list #3? Eligible contacts will be added, ineligible contacts removed, and reported opt-outs recorded. No emails will be sent.'))return;
 busy=true;$('subCheck').disabled=true;$('subSync').disabled=true;
 for(const id of Object.keys(subscriberFields))$(id).textContent='—';
 $('subMessage').textContent=sync?'Synchronizing…':'Checking subscribers…';
 try{
 const {data:{session},error}=await db.auth.getSession();if(error||!session)throw new Error('Sign in again.');
 const response=await fetch(chapter.supabaseUrl.replace(/\/$/,'')+'/functions/v1/alumni-newsletter',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:chapter.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({action:sync?'sync':'check',confirm:sync})});
 const result=await response.json();if(!response.ok||result.success!==true)throw new Error(result.error||'Subscriber operation failed.');
 if(result.mode!==(sync?'Subscriber synchronization':'Subscriber dry run')||result.list_id!==3||result.emails_sent!==0||Object.values(subscriberFields).some(k=>!Number.isSafeInteger(result[k])||result[k]<0)||!Number.isSafeInteger(result.pending_removals))throw new Error('Unexpected subscriber response.');
 for(const [id,key] of Object.entries(subscriberFields))$(id).textContent=String(result[key]);
 $('subMessage').textContent=(sync?`Synchronization finished. Added: ${result.added}; removed: ${result.removed}; opt-outs recorded: ${result.optouts_recorded}.`:'Check complete. No contacts changed.')+` Pending removals: ${result.pending_removals}. No emails sent.`;
 $('subSync').disabled=false;
 }catch(e){$('subMessage').textContent=e.message||'Subscriber operation failed.';}
 finally{busy=false;$('subCheck').disabled=false;}
}
$('subCheck').onclick=()=>subscriberAction(false);
$('subSync').onclick=()=>subscriberAction(true);
// Officer-only test delivery. Server independently verifies all permissions.
let deliveryReadyId=null, deliveryDraft=null;
function resetDelivery(d){
 deliveryReadyId=null;deliveryDraft=d;
 $('deliveryPanel').hidden=!(officer&&d);
 $('deliveryCheck').disabled=!(d&&d.status==='approved'&&!d.sent_at&&d.creation_method==='builder');
 $('deliverySend').disabled=true;
 const state=$('deliveryState'); state.replaceChildren(); if(d){const label=document.createElement('span');label.textContent='Status';const pill=document.createElement('span');pill.className='status-pill'+(d.status==='approved'?' approved':'');const status=String(d.status).replaceAll('_',' ');pill.textContent=status.charAt(0).toUpperCase()+status.slice(1);state.append(label,pill);}else{state.textContent='Select a newsletter.';} $('deliveryMessage').removeAttribute('data-kind');
 $('deliveryMessage').textContent=d&&$('deliveryCheck').disabled?'An approved, unsent builder newsletter is required.':'';
}
async function deliveryAction(send){
 if(busy||!officer||!selected||!deliveryDraft||deliveryDraft.id!==selected||deliveryDraft.status!=='approved')return;
 const id=selected;
 if(send&&deliveryReadyId!==id)return;
 if(send&&!confirm('Send ONE test with authorized photos (if any) email to brodeyward@gmail.com? This does not distribute the newsletter to alumni.'))return;
 busy=true;deliveryReadyId=null;$('deliveryCheck').disabled=true;$('deliverySend').disabled=true;
 $('deliveryMessage').removeAttribute('data-kind'); $('deliveryMessage').textContent=send?'Submitting test email…':'Checking delivery readiness…';
 try{
  const {data:{session},error}=await db.auth.getSession();if(error||!session)throw new Error('Sign in again.');
  const response=await fetch(chapter.supabaseUrl.replace(/\/$/,'')+'/functions/v1/newsletter-delivery',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:chapter.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({action:send?'send_test':'check',newsletter_id:id,confirm:send})});
  const result=await response.json();if(!response.ok||result.success!==true)throw new Error(result.error||'Delivery request failed.');
  if(send){
   if(result.status!=='submitted'||result.recipient!=='brodeyward@gmail.com'||result.officially_distributed!==false||!Number.isSafeInteger(result.campaign_id))throw new Error('Unexpected delivery response. Review history before retrying.');
   $('deliveryMessage').textContent='Test submitted to Brevo. Campaign #'+result.campaign_id+'. Check your inbox and spam folder. Inbox delivery is not yet confirmed.';
  }else{
   if(result.mode!=='Read-only delivery check'||result.newsletter_id!==id||result.status!=='approved'||result.test_list_id!==4||result.test_recipient!=='brodeyward@gmail.com'||result.emails_sent!==0||typeof result.ready_to_send!=='boolean')throw new Error('Unexpected readiness response.');
   if(result.ready_to_send===true&&!result.previous_delivery){deliveryReadyId=id;$('deliveryMessage').dataset.kind='success';$('deliveryMessage').textContent='✓ Ready for one test with '+String(result.authorized_photos ?? 0)+' authorized photo(s). No email sent.';}
   else{$('deliveryMessage').textContent='Existing test delivery: '+String(result.previous_delivery?.status||'review required')+'. Sending is blocked; review history before retrying.';}
  }
 }catch(e){$('deliveryMessage').dataset.kind='error';$('deliveryMessage').textContent=(e.message||'Delivery request failed.')+(send?' Do not retry until delivery history has been checked.':'');}
 finally{busy=false;$('deliveryCheck').disabled=false;$('deliverySend').disabled=deliveryReadyId!==selected;}
}
$('deliveryCheck').onclick=()=>deliveryAction(false);
$('deliverySend').onclick=()=>deliveryAction(true);

enter().catch(e=>msg(e.message));

// Officer-only private media staging.
let mediaDraft=null;
function resetMedia(d){
 mediaDraft=d; $('mediaPanel').hidden=!(officer&&d);
 $('mediaCheck').disabled=!(officer&&d&&d.status==='approved');
 $('mediaState').textContent=d?'Status: '+String(d.status).replaceAll('_',' '):'';
 $('mediaEligible').textContent='—';$('mediaReleased').textContent='—';
 $('mediaPhotos').replaceChildren();$('mediaMessage').removeAttribute('data-kind');
 $('mediaMessage').textContent=d&&d.status!=='approved'?'Approve this newsletter before checking media.':'';
}
function mediaMessage(text,kind){$('mediaMessage').textContent=text;$('mediaMessage').dataset.kind=kind;}
async function mediaRequest(action,id,fileId){
 const {data:{session},error}=await db.auth.getSession();if(error||!session)throw new Error('Sign in again.');
 const body={action,newsletter_id:id};if(fileId){body.file_id=fileId;body.confirm=true;}
 const response=await fetch(chapter.supabaseUrl.replace(/\/$/,'')+'/functions/v1/newsletter-media',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:chapter.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const r=await response.json();if(!response.ok||r.success!==true)throw new Error(r.error||'Media request failed.');return r;
}
function mediaClear(){ $('mediaPhotos').replaceChildren();$('mediaEligible').textContent='—';$('mediaReleased').textContent='—'; }
async function mediaRefresh(id){
 const r=await mediaRequest('check',id);
 if(r.mode!=='Media readiness check'||r.newsletter_id!==id||r.newsletter_status!=='approved'||r.files_released!==0||r.emails_sent!==0||!Array.isArray(r.photos)||r.eligible_photos!==r.photos.length||!r.photos.every(p=>p&&typeof p.id==='string'&&['photo','cover_image'].includes(p.file_type)&&['not_authorized','pending','released','revoked','failed'].includes(p.release_status)))throw new Error('Unexpected media readiness response.');
 if(selected!==id)return;
 mediaClear();$('mediaEligible').textContent=String(r.photos.length);$('mediaReleased').textContent=String(r.photos.filter(p=>p.release_status==='released').length);
 for(const p of r.photos){
  const card=document.createElement('article'),title=document.createElement('h3'),meta=document.createElement('p'),status=document.createElement('span'),button=document.createElement('button');
  title.textContent=p.caption||p.file_name||'Newsletter photo';meta.textContent=(p.file_type==='cover_image'?'Cover image':'Article photo')+' · '+p.file_name;
  status.className='media-pill'+(p.release_status==='released'?' released':'');status.textContent=p.release_status==='released'?'Authorized · private':p.release_status.replaceAll('_',' ');
  button.type='button';const operation=p.release_status==='not_authorized'?'authorize':p.release_status==='released'?'revoke':null;
  button.disabled=!operation;button.textContent=operation==='authorize'?'Authorize photo':operation==='revoke'?'Revoke authorization':p.release_status==='revoked'?'Authorization revoked':'Officer review required';
  if(operation==='revoke')button.className='secondary';
  if(operation)button.onclick=()=>mediaAction(operation,id,p);
  card.append(title,meta,status,button);$('mediaPhotos').append(card);
 }
}
function mediaAvailable(id){return !busy&&officer&&selected===id&&mediaDraft?.id===id&&mediaDraft.status==='approved';}
async function mediaAction(operation,id,p){
 if(!mediaAvailable(id))return;
 const prompt=operation==='authorize'?`Authorize ${p.file_name} for future newsletter distribution? This creates a private copy only. Confirm you have permission to use this photo.`:`Revoke authorization for ${p.file_name}? The private authorized copy will be removed; the original will remain. Reauthorization is not currently supported.`;
 if(!confirm(prompt))return;
 busy=true;$('mediaCheck').disabled=true;mediaClear();mediaMessage(operation==='authorize'?'Authorizing photo…':'Revoking authorization…','');
 try{
  const r=await mediaRequest(operation,id,p.id);
  if(r.file_id!==p.id||r.release_status!==(operation==='authorize'?'released':'revoked')||r.emails_sent!==0||r.files_released!==(operation==='authorize'?1:0))throw new Error('Unexpected operation response.');
  try{await mediaRefresh(id);mediaMessage(operation==='authorize'?'Photo authorized and staged privately. No email sent.':'Authorization revoked. Original photo preserved. No email sent.','success');}
  catch(e){mediaClear();mediaMessage('Operation confirmed, but status refresh failed. Check media readiness again.','error');}
 }catch(e){mediaClear();mediaMessage((e.message||'Operation not confirmed.')+' Check media readiness before taking further action. Do not retry an uncertain operation.','error');}
 finally{busy=false;$('mediaCheck').disabled=!mediaAvailable(id);}
}
$('mediaCheck').onclick=async()=>{
 const id=selected;if(!mediaAvailable(id))return;
 busy=true;mediaClear();$('mediaCheck').disabled=true;mediaMessage('Checking media readiness…','');
 try{await mediaRefresh(id);mediaMessage('Media check complete. No photos changed or emails sent.','success');}
 catch(e){mediaClear();mediaMessage(e.message||'Media check failed.','error');}
 finally{busy=false;$('mediaCheck').disabled=!mediaAvailable(id);}
};
