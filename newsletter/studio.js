'use strict';
const $=id=>document.getElementById(id);const db=window.supabase.createClient(chapter.supabaseUrl,chapter.publishableKey,{auth:{storage:sessionStorage,storageKey:'beta-epsilon-newsletter-session',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});let selected=null,officer=false,sectionRows=[],sectionId=null,canEdit=false,busy=false;
const msg=s=>{$('message').textContent=s};async function rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw new Error(error.message);return data;}
function action(form,fn){form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('button');if(busy)return;const values=new FormData(form);busy=true;b.disabled=true;try{await fn(values);}catch(e){msg(e.message);}finally{busy=false;b.disabled=false;}});}
function item(root,title,desc,label,fn){const a=document.createElement('article'),h=document.createElement('strong'),p=document.createElement('p'),b=document.createElement('button');h.textContent=title;p.textContent=desc;b.type="button";b.textContent=label;b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;try{await fn();}catch(e){msg(e.message);p.textContent=desc+" — "+e.message;}finally{busy=false;b.disabled=false;}};a.append(h,p,b);root.append(a);}
async function drafts(){const rows=await rpc('newsletter_list_drafts');$('drafts').replaceChildren();for(const d of rows||[])item($('drafts'),d.title,d.status,'Open',()=>openDraft(d.id));if(!rows?.length)$('drafts').textContent='No newsletters yet.';}
async function openDraft(id){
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
 renderSections(result);detail.focus({preventScroll:true});if(matchMedia('(max-width:760px)').matches)detail.scrollIntoView({block:'start',behavior:'auto'});
}
async function editors(){const rows=await rpc('newsletter_list_editors');$('editors').replaceChildren();for(const e of rows||[])item($('editors'),e.display_name,e.email+' · '+(e.effective_access?'Active':'Inactive'),'Revoke access',async()=>{if(confirm('Revoke this editor’s access?')){await rpc('newsletter_revoke_editor',{p_user_id:e.user_id});await editors();}});}
async function enter(){const {data:{session}}=await db.auth.getSession();if(!session)return;if(await rpc('newsletter_has_access')!==true){await db.auth.signOut();throw new Error('Your account is not authorized for Newsletter Studio.');}officer=await rpc('newsletter_is_officer')===true;$('login').hidden=true;$('studio').hidden=false;$('officer').hidden=!officer;await drafts();if(officer)await editors();}
action($('login'),async f=>{const {error}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error)throw error;$('login').reset();await enter();msg('Signed in.');});
action($('create'),async f=>{const id=await rpc('newsletter_create_draft',{p_title:f.get('title'),p_creation_method:f.get('method')});await drafts();await openDraft(id);msg('Draft created.');});
action($('edit'),async f=>{await rpc('newsletter_save_draft',{p_id:selected,p_title:f.get('title'),p_email_subject:f.get('subject'),p_introduction:f.get('intro'),p_issue_date:f.get('date')});await drafts();$('detailMessage').textContent='Draft saved.';msg('Draft saved.');});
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
async function refreshSections(){const result=await rpc('newsletter_get_draft',{p_id:selected});canEdit=await rpc('newsletter_can_edit',{p_newsletter_id:selected})===true;renderSections(result);}
$('addSection').onclick=()=>showSection(null);$('cancelSection').onclick=()=>{if(!busy){sf.hidden=true;sectionId=null;}};
action(sf,async f=>{if(!selected||!canEdit)throw new Error('Editing is not allowed.');try{await rpc('newsletter_save_section',{p_newsletter_id:selected,p_section_id:sectionId,p_section_type:f.get('type'),p_heading:f.get('heading'),p_body:f.get('body'),p_author_name:f.get('author'),p_display_order:Number(f.get('order'))});await refreshSections();sectionMsg('Section saved.');}catch(e){sectionMsg(e.message);}});
$('logout').onclick=async()=>{if(busy)return;await db.auth.signOut();location.reload();};enter().catch(e=>msg(e.message));
