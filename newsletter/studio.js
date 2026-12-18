'use strict';
const $=id=>document.getElementById(id);const db=window.supabase.createClient(chapter.supabaseUrl,chapter.publishableKey,{auth:{storage:sessionStorage,storageKey:'beta-epsilon-newsletter-session',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});let selected=null,officer=false;
const msg=s=>{$('message').textContent=s};async function rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw new Error(error.message);return data;}
function action(form,fn){form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('button');b.disabled=true;try{await fn(new FormData(form));}catch(e){msg(e.message);}finally{b.disabled=false;}});}
function item(root,title,desc,label,fn){const a=document.createElement('article'),h=document.createElement('strong'),p=document.createElement('p'),b=document.createElement('button');h.textContent=title;p.textContent=desc;b.type="button";b.textContent=label;b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){msg(e.message);p.textContent=desc+" — "+e.message;}finally{b.disabled=false;}};a.append(h,p,b);root.append(a);}
async function drafts(){const rows=await rpc('newsletter_list_drafts');$('drafts').replaceChildren();for(const d of rows||[])item($('drafts'),d.title,d.status,'Open',()=>openDraft(d.id));if(!rows?.length)$('drafts').textContent='No newsletters yet.';}
async function openDraft(id){
 const result=await rpc('newsletter_get_draft',{p_id:id});
 const raw=result?.draft??result?.newsletter??result?.issue??result;
 const d=Array.isArray(raw)?raw[0]:raw;
 if(!d||String(d.id)!==String(id))throw new Error('Unexpected draft response. Contact an officer.');
 const editable=await rpc('newsletter_can_edit',{p_newsletter_id:id});
 selected=id;const detail=$('detail');detail.hidden=false;
 $('detailTitle').textContent=d.title;$('detailStatus').textContent='Status: '+d.status;
 const f=$('edit');f.elements.title.value=d.title||'';f.elements.subject.value=d.email_subject||'';f.elements.intro.value=d.introduction||'';f.elements.date.value=d.issue_date||'';
 f.hidden=false;for(const field of f.querySelectorAll('input,textarea,button'))field.disabled=editable!==true;
 $('detailMessage').textContent=editable===true?'':'This newsletter is read-only.';
 detail.focus({preventScroll:true});detail.scrollIntoView({block:'start',behavior:'auto'});
}
async function editors(){const rows=await rpc('newsletter_list_editors');$('editors').replaceChildren();for(const e of rows||[])item($('editors'),e.display_name,e.email+' · '+(e.effective_access?'Active':'Inactive'),'Revoke access',async()=>{if(confirm('Revoke this editor’s access?')){await rpc('newsletter_revoke_editor',{p_user_id:e.user_id});await editors();}});}
async function enter(){const {data:{session}}=await db.auth.getSession();if(!session)return;if(await rpc('newsletter_has_access')!==true){await db.auth.signOut();throw new Error('Your account is not authorized for Newsletter Studio.');}officer=await rpc('newsletter_is_officer')===true;$('login').hidden=true;$('studio').hidden=false;$('officer').hidden=!officer;await drafts();if(officer)await editors();}
action($('login'),async f=>{const {error}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error)throw error;$('login').reset();await enter();msg('Signed in.');});
action($('create'),async f=>{const id=await rpc('newsletter_create_draft',{p_title:f.get('title'),p_creation_method:f.get('method')});await drafts();await openDraft(id);msg('Draft created.');});
action($('edit'),async f=>{await rpc('newsletter_save_draft',{p_id:selected,p_title:f.get('title'),p_email_subject:f.get('subject'),p_introduction:f.get('intro'),p_issue_date:f.get('date')});await drafts();$('detailMessage').textContent='Draft saved.';msg('Draft saved.');});
action($('authorize'),async f=>{if(!officer)throw new Error('Officer access required');await rpc('newsletter_authorize_editor',{p_email:f.get('email'),p_display_name:f.get('name'),p_expires_at:f.get('expires')?new Date(f.get('expires')+'T23:59:59').toISOString():null});await editors();$('authorize').reset();msg('Editor authorized.');});
$('logout').onclick=async()=>{await db.auth.signOut();location.reload();};enter().catch(e=>msg(e.message));
