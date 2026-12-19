/* Beta Epsilon interactive family graph. Never bundle member data in this file. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),make=(t,s,c)=>{let n=document.createElement(t);if(s!==undefined)n.textContent=String(s);if(c)n.className=c;return n;};
 const manage=false,back='../../portals/'; let accessToken='',expiresAt=0;
 async function request(body){const r=await fetch(chapter.supabaseUrl.replace(/\/$/,'')+'/functions/v1/active-family-access',{method:'POST',headers:{'Content-Type':'application/json',apikey:chapter.publishableKey},body:JSON.stringify(body),cache:'no-store'});const d=await r.json();if(!r.ok||!d.success)throw Object.assign(new Error(d.error||'Request failed'),{status:r.status});return d;}
 function logout(){accessToken='';expiresAt=0;clearData('Sign in to view the family tree.');$('signout').hidden=true;}
 $('signout').onclick=logout;
 $('return-link').href=back;$('login-link').href=back;
 if(manage){$('return-link').textContent='Back to officer dashboard';$('login-copy').textContent='Open the officer dashboard and sign in with an authorized officer account. Then return to the family tree.';}
 let db=null,tree=null,selected=null,coords=new Map(),scale=1,w=0,h=0,epoch=0,loading=false,saving=false,editId=null,bigChoice='',drag=null;
 const notice=(s='',error=false)=>{$('notice').textContent=s;$('notice').classList.toggle('error',error);};
 const read=r=>{if(r.error)throw r.error;return r.data;};
 const denied=e=>e?.code==='42501'||e?.code==='PGRST301'||e?.status===401||/access required|invalid jwt|jwt expired/i.test(e?.message||'');
 const byId=id=>tree?.nodes.find(n=>n.id===id);
 function configured(){
  if(typeof chapter==='undefined'||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(chapter.supabaseUrl)||typeof chapter.publishableKey!=='string')return false;
  if(chapter.publishableKey.startsWith('sb_publishable_'))return true;
  try{return JSON.parse(atob(chapter.publishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';}catch{return false;}
 }
 function loadSDK(){return new Promise((resolve,reject)=>{const s=make('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';s.onload=()=>window.supabase?resolve():reject(new Error('Authentication service unavailable.'));s.onerror=()=>reject(new Error('Unable to connect to the authentication service.'));document.head.append(s);});}
 function clearData(msg='Sign in to view the family tree.'){
  epoch++;tree=null;selected=null;coords.clear();w=h=0;loading=saving=false;editId=null;bigChoice='';
  $('nodes').replaceChildren();$('results').replaceChildren();$('results').hidden=true;$('search').value='';$('details').replaceChildren();
  $('edit-big').replaceChildren();$('edit-form').reset();if($('editor').open)$('editor').close();
  const c=$('connections');c.width=1;c.height=1;$('file').value='';
  $('workspace').hidden=true;$('refresh').hidden=true;$('login').hidden=false;notice(msg,true);
 }
 function valid(t){
  if(!Array.isArray(t?.nodes)||!Array.isArray(t?.edges))throw new Error('Install the interactive family tree SQL update first.');
  if(t.nodes.some(n=>typeof n.id!=='string'||typeof n.name!=='string'))throw new Error('Invalid tree response.');
  return t;
 }
 async function refresh(first=false){
  if(!accessToken||Date.now()>=expiresAt){logout();return;} if(loading||saving||pointers.size||glide||animation)return;
  loading=true;const token=epoch;$('refresh').disabled=true;
  try{
   const response=valid((await request({action:'graph',token:accessToken})).graph);
   if(token!==epoch)return;
   tree=response;if(selected&&!byId(selected))selected=null;
   $('workspace').hidden=false;$('login').hidden=true;$('signout').hidden=false;$('refresh').hidden=false;
   $('officer-tools').hidden=!manage;$('officer-note').hidden=!manage;$('import').disabled=tree.nodes.length>0;
   $('legend').textContent=manage?'Dashed lines = draft connections':'Click a name to explore its connections';
   layout();populateFilters();renderGraph();renderDetails();search();if(first){if(innerWidth<=800&&tree.nodes.length){const n=tree.nodes.find(n=>n.founder)||tree.nodes[0];applyScale(.85,coords.get(n.id));}else fit();}
   notice('');
  }catch(e){if(token===epoch)clearData(denied(e)?'You do not currently have permission to view this tree.':'Unable to load the family tree: '+(e.message||'Check your connection.'));}
  finally{if(token===epoch){loading=false;$('refresh').disabled=false;}}
 }
 // Preserve positions from the supplied diagram; new unpositioned people are
 // placed below the original drawing. Legacy tree entries use automatic levels.
 function originalLayout(){
  coords.clear();
  const fixed=tree.nodes.filter(n=>Number.isFinite(n.x)&&Number.isFinite(n.y));
  const pending=tree.nodes.filter(n=>!fixed.includes(n));
  for(const n of fixed)coords.set(n.id,{x:n.x+120,y:n.y+65});
  const xStart=fixed.length?Math.max(...fixed.map(n=>n.x))+360:125;
  const remaining=new Set(pending.map(n=>n.id)),levels=[];
  while(remaining.size){
   let roots=pending.filter(n=>remaining.has(n.id)&&!tree.edges.some(e=>e.little===n.id&&remaining.has(e.big)));
   if(!roots.length)roots=pending.filter(n=>remaining.has(n.id));
   roots.sort((a,b)=>a.name.localeCompare(b.name));
   levels.push(roots);for(const n of roots)remaining.delete(n.id);
  }
  for(let i=0;i<levels.length;i++){
   const row=levels[i];for(let j=0;j<row.length;j++){
    const n=row[j],parent=tree.edges.find(e=>e.little===n.id),big=parent&&coords.get(parent.big);
    // Bigs are below their Littles, matching the supplied diagram.
    let x=big?big.x:xStart+j*220,y=big?big.y-130:(fixed.length?Math.max(...fixed.map(n=>n.y))+50:100+(levels.length-1)*130)-i*130;while([...coords.values()].some(p=>Math.abs(p.x-x)<190&&Math.abs(p.y-y)<70))x+=210;coords.set(n.id,{x,y});
   }
  }
  const all=[...coords.values()];
  const minY=Math.min(90,...all.map(p=>p.y));if(minY<90)for(const p of all)p.y+=90-minY;
  w=Math.max(600,...all.map(p=>p.x+120));h=Math.max(380,...all.map(p=>p.y+90));
 }
 // Automatic forest layout: allocate one column per leaf, center each Big over its Littles.
 function layout(){
  if($('layout-mode').value==='original'){originalLayout();return;}
  coords.clear();const children=new Map(tree.nodes.map(n=>[n.id,[]])),parents=new Set();
  for(const e of tree.edges){if(children.has(e.big)&&children.has(e.little)&&!parents.has(e.little)){children.get(e.big).push(e.little);parents.add(e.little);}}
  const order=(a,b)=>byId(a).name.localeCompare(byId(b).name);for(const list of children.values())list.sort(order);
  let column=0,maxDepth=0;const seen=new Set();
  function place(id,depth){if(seen.has(id))return null;seen.add(id);maxDepth=Math.max(maxDepth,depth);const xs=children.get(id).map(c=>place(c,depth+1)).filter(x=>x!==null);const x=xs.length?(xs[0]+xs[xs.length-1])/2:150+column++*250;coords.set(id,{x,y:depth});return x;}
  for(const id of [...children.keys()].filter(id=>!parents.has(id)).sort(order)){place(id,0);column+=.35;}
  for(const id of children.keys())if(!seen.has(id)){place(id,0);column+=.35;}
  for(const pos of coords.values())pos.y=70+(maxDepth-pos.y)*142;
  const founders=tree.nodes.filter(n=>n.founder).sort((a,b)=>coords.get(a.id).x-coords.get(b.id).x);
  if(founders.length){const center=(Math.min(...[...coords.values()].map(p=>p.x))+Math.max(...[...coords.values()].map(p=>p.x)))/2;const start=Math.max(150,center-(founders.length-1)*210/2);founders.forEach((n,i)=>coords.set(n.id,{x:start+i*210,y:70+maxDepth*142+150}));}
  w=Math.max(600,...[...coords.values()].map(p=>p.x+150));h=Math.max(380,...[...coords.values()].map(p=>p.y+90));
 }
 $('layout-mode').onchange=()=>{if(tree){layout();renderGraph();fit();}};
 function lineage(){
  if(!selected)return new Set();
  const ids=new Set([selected]);
  function follow(key,other){
   const visited=new Set([selected]),queue=[selected];
   while(queue.length){const id=queue.shift();for(const edge of tree.edges){if(edge[key]===id&&!visited.has(edge[other])&&byId(edge[other])){visited.add(edge[other]);ids.add(edge[other]);queue.push(edge[other]);}}}
  }
  follow('little','big');follow('big','little');return ids;
 }
 const filterIds=['filter-year','filter-semester','filter-branch','filter-status','filter-founder'];
 function crossing(n){const line=n.line||'';return {year:line.match(/\b(?:19|20)\d{2}\b/)?.[0]||'unknown',semester:line.match(/\b(spring|fall)\b/i)?.[0].toLowerCase().replace(/^./,c=>c.toUpperCase())||'unknown'};}
 function root(id){const seen=new Set();while(!seen.has(id)){seen.add(id);const e=tree.edges.find(e=>e.little===id&&byId(e.big));if(!e)return id;id=e.big;}return [...seen].sort()[0];}
 function populateFilters(){for(const [id,items] of [['filter-year',[...new Set(tree.nodes.map(n=>crossing(n).year))].sort().reverse().map(y=>[y,y==='unknown'?'Not recorded':y])],['filter-branch',[...new Set(tree.nodes.map(n=>root(n.id)))].map(id=>[id,byId(id)?.name||'Unknown']).sort((a,b)=>a[1].localeCompare(b[1]))]]){const el=$(id),old=el.value;el.replaceChildren(new Option(id==='filter-year'?'All years':'All branches',''));for(const [v,l] of items)el.add(new Option(l,v));el.value=items.some(x=>x[0]===old)?old:'';} $('status-filter').hidden=!manage;}
 function matches(n){const c=crossing(n),[y,s,b,p,f]=filterIds.map(id=>$(id).value);return (!f||!!n.founder)&&(!y||y===c.year)&&(!s||s===c.semester)&&(!b||b===root(n.id))&&(!manage||!p||(p==='published')===!!n.published);}
 function filterContext(){const hits=new Set(tree.nodes.filter(matches).map(n=>n.id)),context=new Set(hits);for(const id of hits){let cur=id;while(true){const e=tree.edges.find(e=>e.little===cur&&byId(e.big));if(!e||context.has(e.big))break;context.add(e.big);cur=e.big;}}return {hits,context};}
 for(const id of filterIds)$(id).onchange=()=>{if(tree){selected=null;renderGraph();renderDetails();search();}};
 $('reset-filters').onclick=()=>{for(const id of filterIds)$(id).value='';if(tree){renderGraph();search();}};
 function renderGraph(){
  const nodes=$('nodes'),canvas=$('connections'),diagram=$('diagram');
  nodes.replaceChildren();diagram.classList.toggle('branching',$('layout-mode').value==='tree');diagram.style.width=w+'px';diagram.style.height=h+'px';
  // Cap the bitmap resolution; layout coordinates remain in CSS pixels.
  const bitmapScale=Math.min(1,4000/Math.max(w,h));
  canvas.width=Math.max(1,Math.ceil(w*bitmapScale));canvas.height=Math.max(1,Math.ceil(h*bitmapScale));canvas.style.width=w+'px';canvas.style.height=h+'px';
  const ctx=canvas.getContext('2d');ctx.setTransform(bitmapScale,0,0,bitmapScale,0,0);ctx.clearRect(0,0,w,h);
  const focus=lineage(),{hits,context}=filterContext();
  const founders=tree.nodes.filter(n=>n.founder).map(n=>coords.get(n.id));
  if(founders.length&&$('layout-mode').value!=='original'){const left=Math.min(...founders.map(p=>p.x))-105,right=Math.max(...founders.map(p=>p.x))+105,y=founders[0].y;ctx.fillStyle='#eee5f5';ctx.fillRect(left,y-63,right-left,110);ctx.fillStyle='#512583';ctx.font='bold 16px sans-serif';ctx.textAlign='center';ctx.fillText('FOUNDING BROTHERS',(left+right)/2,y-42);}

  $('filter-summary').textContent=hits.size+' of '+tree.nodes.length+' brothers match · ancestors retained for context';
  for(const e of tree.edges){
   const a=coords.get(e.big),b=coords.get(e.little);if(!a||!b)continue;
   const active=selected&&focus.has(e.big)&&focus.has(e.little);
   ctx.strokeStyle=selected?(active?'#512583':'#e4ddeb'):e.confirmed?'#79539d':'#967ab0';
   ctx.globalAlpha=context.has(e.big)&&context.has(e.little)?1:.12;ctx.lineWidth=active?5:3.5;ctx.setLineDash(e.confirmed?[]:[9,7]);ctx.beginPath();
   if($('layout-mode').value==='tree'){const dir=b.y>a.y?1:-1;const start=a.y+30*dir,end=b.y-30*dir,mid=(start+end)/2;ctx.lineWidth=active?7:4.5;ctx.moveTo(a.x,start);ctx.bezierCurveTo(a.x,mid,b.x,mid,b.x,end);}
   else if(Math.abs(b.y-a.y)<65){ctx.moveTo(a.x+(b.x>a.x?90:-90),a.y);ctx.lineTo(b.x+(b.x>a.x?-90:90),b.y);}
   else {const dir=b.y>a.y?1:-1;ctx.moveTo(a.x,a.y+30*dir);const end=b.y-30*dir;if($('layout-mode').value==='automatic'){const mid=(a.y+b.y)/2;ctx.lineTo(a.x,mid);ctx.lineTo(b.x,mid);}ctx.lineTo(b.x,end);}
   ctx.stroke();
  }
  ctx.setLineDash([]);ctx.globalAlpha=1;
  for(const n of tree.nodes){
   const p=coords.get(n.id),b=make('button',undefined,'tree-node'+(n.id===selected?' selected':'')+(selected&&!focus.has(n.id)?' dim':'')+(manage&&!n.published?' is-draft':''));b.type='button';b.classList.toggle('filter-muted',!context.has(n.id));b.classList.toggle('filter-context',context.has(n.id)&&!hits.has(n.id));b.dataset.semester=crossing(n).semester;b.classList.toggle('is-founder',!!n.founder);if(n.founder)b.append(make('small','FOUNDING BROTHER','founder-label'));b.append(make('span',n.name));b.append(make('small',n.line||'Class not recorded'));if(manage&&!n.published)b.append(make('small','Draft','draft-label'));
   b.style.left=(p.x-90)+'px';b.style.top=(p.y-30)+'px';b.setAttribute('aria-pressed',String(n.id===selected));b.onclick=()=>select(n.id,false);nodes.append(b);
  }
  if(!tree.nodes.length){const text=make('p',manage?'No family members yet. Import the draft or add a brother.':'No family members have been published yet.');text.style.cssText='padding:45px 28px;color:#6a6070;max-width:400px';nodes.append(text);}
  $('count').textContent=tree.nodes.length+' brothers · '+tree.edges.length+' connections';
  applyScale(scale);
 }
 const clampScale=n=>Math.max(.04,Math.min(4,n));
 function applyScale(next,anchor,screen){
  const vp=$('viewport'),ext=$('extent'),diagram=$('diagram');
  const sx=screen?.x??vp.clientWidth/2,sy=screen?.y??vp.clientHeight/2;
  const cx=anchor?.x??(vp.scrollLeft+sx-diagram.offsetLeft)/scale,cy=anchor?.y??(vp.scrollTop+sy-diagram.offsetTop)/scale;
  scale=clampScale(next);
  // Extra space permits centering even the outermost brothers.
  const padX=vp.clientWidth/2,padY=vp.clientHeight/2;
  diagram.style.left=padX+'px';diagram.style.top=padY+'px';diagram.style.transform='scale('+scale+')';
  ext.style.width=Math.ceil(w*scale+2*padX)+'px';ext.style.height=Math.ceil(h*scale+2*padY)+'px';
  $('zoom-label').textContent=Math.round(scale*100)+'%';
  vp.scrollLeft=cx*scale+padX-sx;vp.scrollTop=cy*scale+padY-sy;
 }
 function fit(){stopMotion();if(!tree)return;const vp=$('viewport');applyScale(Math.min(1.2,(vp.clientWidth-30)/w,(vp.clientHeight-30)/h),{x:w/2,y:h/2});}
 function select(id,center){
  if(!byId(id))return;selected=id;$('search').value='';$('results').hidden=true;renderGraph();renderDetails();
  if(center||innerWidth<=800){applyScale(Math.max(scale,.85),coords.get(id));} if(innerWidth<=800){$('toggle-details').textContent='Brother details: '+byId(id).name;}
 }
 function relationList(box,label,links,key){
  box.append(make('h3',label));
  if(!links.length){box.append(make('p','None recorded.'));return;}
  for(const e of links){const n=byId(e[key]);if(!n)continue;const b=make('button',n.name+(manage&&!e.confirmed?' · review link':''),'relation'+(!e.confirmed?' draft':''));b.type='button';b.onclick=()=>select(n.id,true);box.append(b);}
 }
 function renderDetails(){
  const box=$('details');box.replaceChildren();
  const n=byId(selected);
  if(!n){box.append(make('h2','Explore the tree'),make('p','Select a brother to see his Big and Littles.'));return;}
  box.append(make('h2',n.name),make('p',[n.line||'Crossing line not recorded',manage?(n.published?'Published to alumni':'Officer-only draft'):null].filter(Boolean).join(' · ')));
  relationList(box,'Big',tree.edges.filter(e=>e.little===n.id),'big');
  relationList(box,'Littles',tree.edges.filter(e=>e.big===n.id),'little');
  if(manage){const b=make('button','Edit brother','family-primary');b.type='button';b.onclick=()=>edit(n.id);box.append(b);}
 }
 function search(){
  const term=$('search').value.trim().toLowerCase(),r=$('results');r.replaceChildren();r.hidden=!term||!tree;if(r.hidden)return;
  const hits=tree.nodes.filter(n=>matches(n)&&(n.name+' '+(n.line||'')).toLowerCase().includes(term));
  if(!hits.length){r.append(make('p','No matching brothers.'));return;}
  for(const n of hits){const b=make('button',n.name+(n.line?' · '+n.line:''));b.type='button';b.onclick=()=>select(n.id,true);r.append(b);}
 }
 function edit(id=null){
  if(!manage||!tree)return;
  editId=id;const n=byId(id),edge=tree.edges.find(e=>e.little===id);
  bigChoice=edge?.big||'';
  $('editor-title').textContent=id?'Edit brother':'Add brother';$('edit-name').value=n?.name||'';$('edit-line').value=n?.line||'';$('edit-published').checked=!!n?.published;$('edit-founder').checked=!!n?.founder;
  $('new-semester').value=n&&crossing(n).semester!=='unknown'?crossing(n).semester:'';$('new-year').value=n&&crossing(n).year!=='unknown'?crossing(n).year:'';$('edit-x').value=n?.x??'';$('edit-y').value=n?.y??'';$('edit-search').value='';$('edit-reviewed').checked=!!edge?.confirmed;$('edit-notice').textContent='';drawChoices();$('editor').showModal();
 }
 function drawChoices(){
  const term=$('edit-search').value.trim().toLowerCase(),box=$('edit-big');box.replaceChildren();
  const none=make('option','None / not recorded');none.value='';box.append(none);
  const possible=tree.nodes.filter(n=>n.id!==editId&&(n.id===bigChoice||(n.name+' '+(n.line||'')).toLowerCase().includes(term)));
  possible.sort((a,b)=>a.name.localeCompare(b.name));
  for(const n of possible){const o=make('option',n.name+(n.line?' · '+n.line:''));o.value=n.id;box.append(o);}
  box.value=bigChoice;$('edit-reviewed').disabled=!bigChoice;
 }
 async function save(e){
  e.preventDefault();if(!tree||!manage||saving)return;
  const token=epoch,x=$('edit-x').value,y=$('edit-y').value;
  if((x==='')!==(y==='')){$('edit-notice').textContent='Enter both coordinates, or leave both blank.';return;}
  const published=$('edit-published').checked;
  if(published&&!confirm('Confirm permission to show this name to approved alumni. Only Reviewed Big connections with published endpoints will be visible.'))return;
  const reviewed=!!bigChoice&&$('edit-reviewed').checked;
  if(reviewed&&!confirm('Confirm that this Big relationship is accurate.'))return;
  saving=true;$('save').disabled=true;$('edit-notice').textContent='Saving…';
  try{
   const id=read(await db.rpc('alumni_family_save_founder',{p_founder:$('edit-founder').checked,p_id:editId,p_name:$('edit-name').value.trim(),p_line:$('edit-line').value.trim(),p_published:published,p_x:x===''?null:Number(x),p_y:y===''?null:Number(y),p_bigs:reviewed?[bigChoice]:[],p_drafts:bigChoice&&!reviewed?[bigChoice]:[]}));
   if(epoch!==token)return;$('editor').close();selected=id;saving=false;await refresh();if(tree&&byId(id))select(id,true);if(tree)notice('Brother saved.');
  }catch(err){if(epoch===token){if(denied(err))clearData('Officer access is no longer available.');else $('edit-notice').textContent=err.message||'Unable to save.';}}
  finally{if(epoch===token){saving=false;$('save').disabled=false;}}
 }
 async function importDraft(file){
  if(!file||!manage||!tree||tree.nodes.length||saving)return;
  const token=epoch;
  try{
   if(file.size>500000)throw new Error('The draft file is too large.');
   const d=JSON.parse(await file.text());
   if(epoch!==token)return;
   if(d.format!=='beta-epsilon-family-draft-v1'||!Array.isArray(d.nodes)||!Array.isArray(d.edges))throw new Error('Select the Beta Epsilon family tree draft JSON file.');
   if(!confirm('Import '+d.nodes.length+' names and '+d.edges.length+' possible links into the empty family tree? All will be private, unreviewed drafts. Check the names, direction of relationships, and permissions before publishing.'))return;
   saving=true;$('import').disabled=true;
   const count=read(await db.rpc('alumni_family_import_draft',{payload:d}));
   if(epoch!==token)return;saving=false;await refresh(true);if(tree)notice(count+' private draft entries imported. Review each before publishing.');
  }catch(err){if(epoch===token){if(denied(err))clearData('Officer access is no longer available.');else notice(err.message||'Import failed.',true);}}
  finally{if(epoch===token){saving=false;$('file').value='';$('import').disabled=!!tree?.nodes.length;}}
 }
 for(const id of ['new-semester','new-year'])$(id).onchange=()=>{const a=$('new-semester').value,b=$('new-year').value;if(a&&b)$('edit-line').value=a+' '+b;};
 $('search').oninput=search;$('search').onkeydown=e=>{if(e.key==='Escape')$('results').hidden=true;else if(e.key==='Enter'){const b=$('results').querySelector('button');if(b&&!$('results').hidden)b.click();}};
 $('zoom-in').onclick=()=>tree&&animateZoom(scale*1.25);$('zoom-out').onclick=()=>tree&&animateZoom(scale/1.25);$('fit').onclick=fit;
 $('clear').onclick=()=>{if(!tree)return;selected=null;$('search').value='';$('results').hidden=true;renderGraph();renderDetails();fit();};
 $('add').onclick=()=>edit();$('import').onclick=()=>$('file').click();$('file').onchange=()=>importDraft($('file').files[0]);$('refresh').onclick=()=>refresh();
 $('edit-search').oninput=drawChoices;$('edit-big').onchange=()=>{bigChoice=$('edit-big').value;$('edit-reviewed').checked=false;$('edit-reviewed').disabled=!bigChoice;};$('edit-form').onsubmit=save;$('close').onclick=()=>{if(!saving)$('editor').close();};$('editor').addEventListener('cancel',e=>{if(saving)e.preventDefault();});
 const vp=$('viewport'), pointers=new Map();
 $('quick-in').onclick=()=>$('zoom-in').click();$('quick-out').onclick=()=>$('zoom-out').click();$('quick-fit').onclick=fit;$('quick-full').onclick=()=>$('fullscreen').click();
 $('toggle-details').onclick=()=>{const open=$('toggle-details').getAttribute('aria-expanded')!=='true';$('toggle-details').setAttribute('aria-expanded',String(open));};let gesture=null, suppressClick=false;
 const local=(x,y)=>{const r=vp.getBoundingClientRect();return {x:x-r.left-vp.clientLeft,y:y-r.top-vp.clientTop};};
 const world=p=>({x:(vp.scrollLeft+p.x-$('diagram').offsetLeft)/scale,y:(vp.scrollTop+p.y-$('diagram').offsetTop)/scale});
 vp.addEventListener('wheel',e=>{if(!tree)return;stopMotion();e.preventDefault();const p=local(e.clientX,e.clientY),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?vp.clientHeight:1);applyScale(scale*Math.exp(-Math.max(-180,Math.min(180,delta))*.003),world(p),p);},{passive:false});
 let frame=0, glide=0, animation=0, velocity={x:0,y:0}, last=null, tap=null;
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 function stopMotion(){cancelAnimationFrame(glide);cancelAnimationFrame(animation);glide=animation=0;}
 function animateZoom(target,point={x:vp.clientWidth/2,y:vp.clientHeight/2}){
  stopMotion();if(!tree)return;const from=scale,to=clampScale(target),anchor=world(point),start=performance.now();
  if(reduced()){applyScale(to,anchor,point);return;}
  function tick(now){if(!tree||pointers.size)return;const t=Math.min(1,(now-start)/180);applyScale(from*Math.pow(to/from,1-Math.pow(1-t,3)),anchor,point);animation=t<1?requestAnimationFrame(tick):0;}
  animation=requestAnimationFrame(tick);
 }
 function paint(){frame=0;if(!tree||!gesture)return;const ps=[...pointers.values()];
  if(gesture.pinch&&ps.length>=2){const [a,b]=ps,m={x:(a.x+b.x)/2,y:(a.y+b.y)/2};applyScale(gesture.scale*Math.hypot(a.x-b.x,a.y-b.y)/gesture.d,gesture.anchor,m);}
  else if(ps.length&&suppressClick){const p=ps[0];vp.scrollLeft-=p.x-gesture.applied.x;vp.scrollTop-=p.y-gesture.applied.y;gesture.applied={...p};}
 }
 function flush(){if(frame){cancelAnimationFrame(frame);paint();}}
 function startGesture(){const ps=[...pointers.values()];velocity={x:0,y:0};last=null;
  if(ps.length>=2){const [a,b]=ps,m={x:(a.x+b.x)/2,y:(a.y+b.y)/2};gesture={pinch:true,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),scale,anchor:world(m)};suppressClick=true;tap=null;}
  else if(ps.length){gesture={p:{...ps[0]},applied:{...ps[0]}};}else gesture=null;
 }
 vp.addEventListener('pointerdown',e=>{if(!tree||e.button!==0)return;stopMotion();flush();if(!pointers.size)suppressClick=false;pointers.set(e.pointerId,local(e.clientX,e.clientY));startGesture();if(pointers.size>=2)for(const id of pointers.keys()){try{vp.setPointerCapture(id);}catch{}}});
 vp.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!gesture)return;const p=local(e.clientX,e.clientY),now=performance.now(),old=pointers.get(e.pointerId);pointers.set(e.pointerId,p);
  if(!gesture.pinch&&Math.hypot(p.x-gesture.p.x,p.y-gesture.p.y)>7)suppressClick=true;
  if(!suppressClick)return;tap=null;
  if(!gesture.pinch){const dt=Math.max(8,now-(last??now-16));velocity={x:.55*velocity.x+.45*(old.x-p.x)/dt,y:.55*velocity.y+.45*(old.y-p.y)/dt};last=now;}
  if(!vp.hasPointerCapture(e.pointerId)){try{vp.setPointerCapture(e.pointerId);}catch{}}if(!frame)frame=requestAnimationFrame(paint);e.preventDefault();
 });
 function finish(e){if(!pointers.has(e.pointerId))return;flush();const pan=gesture&&!gesture.pinch&&suppressClick, v=velocity, recent=last!==null&&performance.now()-last<90; pointers.delete(e.pointerId);startGesture();
  if(!pointers.size&&e.type==='pointerup'&&pan&&recent&&e.pointerType==='touch'&&!reduced()){let vx=Math.max(-2,Math.min(2,v.x)),vy=Math.max(-2,Math.min(2,v.y)),prev=performance.now(),x=vp.scrollLeft,y=vp.scrollTop;
   function coast(now){if(!tree||pointers.size)return;const dt=Math.min(32,now-prev);prev=now;const decay=Math.exp(-dt/125);vx*=decay;vy*=decay;x+=vx*dt;y+=vy*dt;vp.scrollLeft=x;vp.scrollTop=y;x=vp.scrollLeft;y=vp.scrollTop;if(Math.hypot(vx,vy)>.025)glide=requestAnimationFrame(coast);else glide=0;}glide=requestAnimationFrame(coast);
  }else if(!pointers.size&&e.type==='pointerup'&&!suppressClick&&e.pointerType==='touch'){const p=local(e.clientX,e.clientY),now=performance.now();if(tap&&now-tap.time<320&&Math.hypot(p.x-tap.x,p.y-tap.y)<28){tap=null;suppressClick=true;animateZoom(Math.max(.85,scale*1.5),p);}else tap={...p,time:now};}
 }
 for(const evt of ['pointerup','pointercancel'])window.addEventListener(evt,finish);
 vp.addEventListener('lostpointercapture',e=>{if(e.target===vp&&!vp.hasPointerCapture(e.pointerId))finish(e);});
 vp.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();}},true);
 vp.addEventListener('dblclick',e=>{if(!tree||e.sourceCapabilities?.firesTouchEvents)return;animateZoom(Math.max(.85,scale*1.5),local(e.clientX,e.clientY));});
 vp.addEventListener('keydown',e=>{if(!tree||e.target!==vp)return;if(['+','=','-','0'].includes(e.key)){e.preventDefault();if(e.key==='0')fit();else applyScale(scale*(e.key==='-'?1/1.2:1.2));}});
 $('reset-view').onclick=()=>{if(tree)applyScale(1,{x:w/2,y:h/2});};
 const workspace=$('workspace');$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(workspace.requestFullscreen)await workspace.requestFullscreen();else throw Error();}catch{workspace.classList.toggle('expanded');$('fullscreen').textContent=workspace.classList.contains('expanded')?'Exit full screen':'Full screen';requestAnimationFrame(fit);}};
 document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen';requestAnimationFrame(fit);});
 // Re-check officer/approved status on returning to the tab and regularly;
 // do not cache member names, imported files or relationship data on disk.
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&accessToken)refresh();});window.addEventListener('pageshow',e=>{if(e.persisted){logout();}});setInterval(()=>{if(tree)refresh();},45000);
 $('password-form').onsubmit=async e=>{e.preventDefault();const button=$('password-submit');button.disabled=true;try{if(!configured())throw Error('Service not configured.');const result=await request({action:'login',password:$('password').value});accessToken=result.token;expiresAt=Date.now()+result.expires_in*1000;await refresh(true);}catch(e){notice(e.message,true);}finally{$('password').value='';button.disabled=false;}};
 setInterval(()=>{if(accessToken&&Date.now()>=expiresAt)logout();},1000);
 clearData('');
})();