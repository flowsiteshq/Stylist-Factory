import {brand,icon} from './icons.js';

const $=s=>document.querySelector(s),app=$('#app'),drawer=$('#drawer');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const num=v=>Number(v).toLocaleString('en-US'),money=c=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const date=(t,opts={month:'short',day:'numeric',year:'numeric'})=>new Date(t).toLocaleDateString('en-US',opts);
const stamp=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const roleNames={Client:'Client',Professional:'Professional',Salon:'Salon owner',School:'School',Instructor:'Instructor',Mentor:'Mentor',Apprentice:'Student / apprentice',Seller:'Seller'};
const titles={super:'Super Administrator',manager:'Manager',reviewer:'Reviewer'};
const labels={active:'Active',pending:'Pending',suspended:'Suspended',rejected:'Declined',invited:'Invited'};
const verbs={approve:'Approve',reject:'Decline',suspend:'Suspend',reactivate:'Reactivate',reopen:'Return to review'};
const done={approve:'Approved',reject:'Declined',suspend:'Suspended',reactivate:'Reactivated',reopen:'Reopened',grant:'Granted access to',revoke:'Revoked access for'};
const routes={
 overview:['Overview','grid'],members:['Members','people'],approvals:['Approvals','review'],
 appointments:['Appointments','calendar'],rentals:['Chair rentals','chair'],store:['STYLCART','bag'],memberships:['Memberships','cards'],community:['StylNet','community'],finance:['Finance','finance'],
 team:['Staff access','team'],audit:['Activity log','activity'],settings:['Settings','settings']
};
const groups=[['Workspace',['overview','members','approvals']],['Operations',['appointments','rentals','store','memberships','community','finance']],['System',['team','audit','settings']]];
const badge=s=>`<span class="badge ${esc(s)}">${esc(labels[s]||s)}</span>`;
const swatches=['#edc58a','#b89876','#82b8ae','#b5a0ce','#e39984','#879dbe','#b7c183','#d99aad'];
const avatar=(name,i=0)=>`<span class="avatar" style="--accent:${swatches[i%8]||swatches[0]}">${esc(name.split(/\s+/).slice(0,2).map(t=>t[0]).join('').toUpperCase())}</span>`;
const roleIndex=r=>Object.keys(roleNames).indexOf(r);
const options=(obj,current)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}" ${k===current?'selected':''}>${esc(v)}</option>`).join('');
const round=(act,key,title)=>`<button class="round" data-act="${act}" aria-label="${title}" title="${title}">${icon(key)}</button>`;
const cardHead=(title,more='')=>`<div class="section-head"><h2>${title}</h2>${more}</div>`;
const link=(to,text)=>`<a class="textlink" href="#${to}">${text} ${icon('arrowRight')}</a>`;
let user,privilege,revision=0,summary,navKey,timeout,days=30;
try{days=Number(localStorage.getItem('sf-window'))||30}catch{}
if(![7,30,90].includes(days))days=30;
function toast(text){
 clearTimeout(timeout);const el=$('#notification');el.textContent=text;el.classList.add('show');
 timeout=setTimeout(()=>el.classList.remove('show'),4500);
}
function close(){drawer.close();drawer.replaceChildren()}
function open(html){
 drawer.innerHTML=round('close','close','Close')+'<div class="inside">'+html+'</div>';
 if(!drawer.open)drawer.showModal();
 drawer.scrollTop=0;
 return drawer.querySelector('.inside');
}
drawer.addEventListener('click',e=>{if(e.target===drawer&&e.clientX<drawer.getBoundingClientRect().left)close()});
drawer.addEventListener('cancel',()=>drawer.replaceChildren());
async function api(path,body){
 const response=await fetch('/api/admin/'+path,{method:body?'POST':'GET',cache:'no-store',headers:window.sfHeaders(),body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(response.status===401||response.status===403){
  if(response.status===401||!(await window.sfSession()).user?.adminRole){location.reload();throw Error('Please sign in again.')}
 }
 if(!response.ok)throw Error(data.error||'Could not complete the request.');
 return data
}
function gate(html){
 close();
 app.innerHTML=`<main class="gate"><section class="cover"><a href="/" aria-label="Stylist Factory home">${brand}</a><div class="cover-copy">The business<br>of <em>beauty.</em></div></section>
 <section class="signin"><a class="home" href="/">${icon('prev')} Back to site</a><div class="sign-inner"><div class="overline">${icon('lock')} Private workspace</div>${html}
 <p id="issue" class="alert" role="alert"></p></div><span class="foot">Stylist Factory &nbsp; / &nbsp; Staff portal</span></section></main>`;
}
async function login(){
 const session=await window.sfSession();
 user=session.user;privilege=user?.adminRole;
 if(privilege){shell();await render();return}
 if(user){
  gate(`<h1>Staff access required</h1><p>You're signed in as <strong>${esc(user.email)}</strong>. Use an authorized Google account to open the dashboard.</p><button class="btn primary" data-act="logout">Switch account ${icon('arrowRight')}</button><a href="/account" class="textlink">Return to my account</a>`);
  return
 }
 gate(`<h1>Staff sign-in</h1><p>Use your authorized Google account to manage Stylist Factory.</p><div id="google" class="google-slot"></div>
 <div class="private-note">${icon('team')}<span>Access is by invitation only. For a staff invitation, contact your administrator.</span></div>`);
 const showError=e=>{
  if($('#issue'))$('#issue').textContent=e.message;
 };
 const accept=async credential=>{
  try{
   const response=await window.sfAuthPost('google',{credential,adminPortal:true});
   if(response.onboard){
    gate(`<h1>Finish setup</h1><p>Confirm a display name for ${esc(response.email)}. Your staff access uses a Stylist Factory account with a client profile.</p>
      <form id="setup"><label>Display name<input class="field" required minlength="2" maxlength="80" name="name" autocomplete="name" value="${esc(response.name)}"></label><button class="btn primary">Create account</button></form><button class="textlink" data-act="logout">Use another account</button>`);
    $('#setup').onsubmit=async e=>{
     e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;
     try{await window.sfAuthPost('complete-google',{name:new FormData(e.currentTarget).get('name').trim(),role:'Client'});signedIn()}
     catch(error){showError(error);btn.disabled=false}
    };
    return
   }
   signedIn()
  }catch(e){showError(e)}
 };
 try{
  if(!await window.sfGoogleButton($('#google'),accept))throw Error('Google sign-in is unavailable.');
 }catch{
  if($('#google'))$('#google').innerHTML='<button class="btn" data-act="reload">Retry sign-in</button>';
  showError(Error('Google sign-in could not load. Check your connection and try again.'))
 }
}
function signedIn(){
 if(typeof BroadcastChannel==='function')new BroadcastChannel('sf-account').postMessage('changed');
 location.reload()
}
async function signOut(){
 await window.sfAuthPost('logout',{});
 window.google?.accounts?.id?.disableAutoSelect();
 history.replaceState(null,'','/admin');signedIn();
}
function allowed(k){return Object.hasOwn(routes,k)&&(privilege==='super'||(privilege==='manager'&&k!=='team')||(privilege==='reviewer'&&['approvals','settings'].includes(k)))}
function shell(){
 app.innerHTML=`<a class="skip" href="#content">Skip navigation</a><div class="wrap">
 <div id="shade" data-act="hide-nav"></div>
 <aside id="sidebar"><div class="brandrow"><a href="#${privilege==='reviewer'?'approvals':'overview'}">${brand}</a>${round('hide-nav','close','Close navigation')}</div>
 <nav aria-label="Dashboard">${groups.map(([title,keys])=>{const tabs=keys.filter(allowed);return tabs.length?`<div class="group"><div class="navtitle">${title}</div>${tabs.map(k=>`<a href="#${k}" id="tab-${k}">${icon(routes[k][1])}${routes[k][0]}${k==='approvals'?'<span class="count" hidden></span>':''}</a>`).join('')}</div>`:''}).join('')}</nav>
 <footer><a class="person" href="#settings">${avatar(user.name)}<span><strong>${esc(user.name)}</strong><small>${titles[privilege]}</small></span></a>${round('logout','logout','Sign out')}</footer></aside>
 <div class="workspace"><header>
 ${round('menu','menu','Open navigation')}<a class="mini" href="#">Stylist Factory</a>
 <form id="quick">${icon('search')}<input type="search" placeholder="${privilege==='reviewer'?'Search applications':'Search members'}" aria-label="Search profiles" autocomplete="off" maxlength="100"><kbd>/</kbd></form>
 <div class="tools"><a class="visit" href="/" target="_blank" rel="noopener">View site ${icon('upRight')}</a>${round('refresh','refresh','Refresh data')}<a class="round bell" href="#approvals" aria-label="Pending applications">${icon('bell')}</a></div>
 </header><main id="content" tabindex="-1"></main></div></div>`;
 $('#quick').onsubmit=e=>{
  e.preventDefault();const input=$('#quick input');
  go(privilege==='reviewer'?'approvals':'members',{q:input.value.trim()});
  input.value=''
 };
}
function go(route,params={}){
 const hash='#'+route+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
 if(location.hash===hash)render();else location.hash=hash
}
function hideNav(){app.classList.remove('expanded');if($('.workspace'))$('.workspace').inert=false}
function setCount(count){
 const el=$('.count');el.hidden=!count;el.textContent=num(count);$('.bell').classList.toggle('marked',!!count);
 $('.bell').setAttribute('aria-label',num(count)+' pending applications');
}
async function render(){
 if(!privilege)return;
 const rev=++revision;
 hideNav();close();
 const [r,qs]=location.hash.slice(1).split('?');
 const params=new URLSearchParams(qs);
 let key=allowed(r)?r:privilege==='reviewer'?'approvals':'overview';
 navKey=key;
 document.title=routes[key][0]+' · Stylist Factory Admin';
 document.querySelectorAll('nav a').forEach(a=>a.id==='tab-'+key?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 const content=$('#content');
 content.innerHTML=`<div class="page-head"><div><div class="dateline">${date(Date.now(),{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</div><h1>${routes[key][0]}</h1></div><div id="head-actions"></div></div><div id="section"><div class="loading" role="status">Loading…</div></div>`;
 const root=$('#section');
 window.scrollTo(0,0);
 try{
  const data=await api('overview?days='+days);if(rev!==revision)return;
  summary=data;setCount(data.pending);
  if(key==='overview')overview(root,data);
  else if(key==='members'||key==='approvals')await directory(root,params,key);
  else if(key==='audit')await log(root,params);
  else if(key==='team')await staff(root);
  else if(key==='settings')settings(root);
  else{
   const {operations}=await import('./ops.js');
   if(root.isConnected)await operations(key,{root,api,esc,icon,open,close,toast,money,date});
  }
 }catch(error){
  if(root.isConnected)root.innerHTML=`<div class="empty panel"><p>${esc(error.message)}</p><button class="btn" data-act="refresh">Try again</button></div>`
 }
}


const summaryCard=(iconKey,title,count,sub,to)=>`<a class="metric panel" href="#${to}"><span class="metric-icon">${icon(iconKey)}</span><div><span>${title}</span><strong>${num(count)}</strong><small>${sub}</small></div>${icon('upRight')}</a>`;
function overview(root,s){
 $('#head-actions').innerHTML=`<label class="window">${icon('calendar')}<select aria-label="Reporting period" id="window">${options({'7':'Last 7 days','30':'Last 30 days','90':'Last 90 days'},String(days))}</select>${icon('down')}</label>`;
 $('#window').onchange=e=>{days=Number(e.target.value);render()};
 const period=s.previousNewAccounts?Math.round((s.newAccounts-s.previousNewAccounts)*100/s.previousNewAccounts):null;
 root.innerHTML=`<div class="metrics">
 ${summaryCard('people','Total members',s.accounts,`<b>+${num(s.newAccounts)}</b> in ${days} days`,'members')}
 ${summaryCard('layers','Role profiles',s.profiles,s.roles.filter(r=>r.total).length+' of 8 roles in use','members?sort=name')}
 ${summaryCard('active','Active profiles',s.active,s.profiles?`${Math.round(100*s.active/s.profiles)}% of profiles`:'No profiles yet','members?status=active')}
 ${summaryCard('clock','Pending review',s.pending,s.pending?'View applications':'Queue is clear','approvals')}</div>
 <div class="insights"><section class="panel graph">
 ${cardHead('Member growth',`<div class="switch"><button data-series="accounts" aria-pressed="true">Members</button><button data-series="profiles" aria-pressed="false">Profiles</button></div>`)}
 <div id="plot"></div></section>
 <section class="panel mix">${cardHead('Profiles by role',link('members','View all'))}<div class="distribution">${donut(s)}</div></section></div>
 <div class="insights lower"><section class="panel queue">${cardHead('Review queue',link('approvals','View queue'))}
 ${s.queue.length?profileRows(s.queue,true):`<div class="empty">${icon('check')}<p>No applications need your review.</p>${link('members','Browse members')}</div>`}</section>
 <section class="panel recent">${cardHead('Recent activity',link('audit','View log'))}${events(s.activity.slice(0,4),true)}</section></div>`;
 root.querySelectorAll('[data-series]').forEach(b=>b.onclick=()=>{root.querySelectorAll('[data-series]').forEach(k=>k.setAttribute('aria-pressed',String(b===k)));graph(s,b.dataset.series,period)});
 graph(s,'accounts',period);
}
function donut(s){
 let offset=0;
 const rings=s.roles.map(({total},i)=>{
  if(!total)return '';
  const span=total*100/s.profiles;
  const solid=Math.max(span*.78,span-(total===s.profiles?0:.65));
  const path=`<circle cx="75" cy="75" r="62" fill="none" stroke="${swatches[i]}" stroke-width="13" pathLength="100" stroke-dasharray="${solid} ${100-solid}" stroke-dashoffset="${-offset}" transform="rotate(-90 75 75)"/>`;
  offset+=span;return path
 }).join('');
 return `<div class="wheel"><svg viewBox="0 0 150 150" aria-hidden="true"><circle cx="75" cy="75" r="62" stroke="#ffffff0d" stroke-width="13" fill="none"/>${rings}</svg>
 <div><strong>${num(s.profiles)}</strong><small>Profiles</small></div></div><div class="legend">${s.roles.map((r,i)=>`<a href="#members?role=${r.role}"><i style="background:${swatches[i]}"></i>${r.role==='Apprentice'?'Students':r.role==='Professional'?'Professionals':r.role==='Salon'?'Salons':roleNames[r.role]+'s'}<b>${num(r.total)}</b></a>`).join('')}</div>`
}
function graph(s,key,change){
 const plot=$('#plot');
 const groups=s.trend,values=groups.map(d=>d[key]);
 const w=560,h=166,max=Math.max(4,Math.ceil(Math.max(...values)/4)*4);
 const pt=(v,i)=>({x:w*i/(values.length-1),y:h-v*h/max});
 const coords=values.map(pt);
 let path='M0 '+coords[0].y;
 coords.slice(1).forEach(({x,y},i)=>{
  const prev=coords[i],dx=(x-prev.x)*.35;
  path+=` C${prev.x+dx} ${prev.y} ${x-dx} ${y} ${x} ${y}`
 });
 const label=i=>date(groups[i].date,{month:'short',day:'numeric',timeZone:'UTC'});
 const dates=Array.from({length:6},(_,i)=>label(Math.round(i*(groups.length-1)/5)));
 const sum=values.reduce((a,v)=>a+v,0);
 plot.innerHTML=`<div class="subline"><strong>${num(sum)}</strong> new ${key==='accounts'?'members':'profiles'}
 ${key==='accounts'&&change!==null?`<span class="change ${change<0?'negative':''}" title="Compared with the previous ${days} days">${change>0?'+':''}${change}%</span> <small>vs prior ${days} days</small>`:''}</div>
 <div class="plot-wrap"><div class="axis">${[4,3,2,1,0].map(n=>`<span>${num(n*max/4)}</span>`).join('')}</div>
 <div class="chart" role="slider" tabindex="0" aria-label="Daily registrations, UTC" aria-valuemin="1" aria-valuemax="${values.length}" aria-valuenow="${values.length}">
 <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient x1="0" y1="0" x2="0" y2="1" id="fill"><stop stop-color="#e4b977" stop-opacity=".36"/><stop offset="1" stop-color="#e4b977" stop-opacity=".02"/></linearGradient></defs>
 ${[0,1,2,3,4].map(n=>`<path d="M0 ${n*h/4}h${w}" stroke="#ffffff20" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>`).join('')}
 <path d="${path} L${w} ${h}H0Z" fill="url(#fill)"/><path d="${path}" fill="none" vector-effect="non-scaling-stroke" stroke="#efc385" stroke-width="2.4" stroke-linecap="round"/></svg>
 <div class="tracker" hidden><i></i><div></div></div></div>
 <div class="dates">${dates.map(x=>`<span>${x}</span>`).join('')}</div></div>`;
 const ch=$('.chart'),track=$('.tracker');let current=values.length-1;
 const show=i=>{
  current=Math.max(0,Math.min(values.length-1,i));
  const {x,y}=coords[current],txt=label(current)+' · '+num(values[current]);
  ch.setAttribute('aria-valuenow',String(current+1));ch.setAttribute('aria-valuetext',txt);
  track.hidden=false;track.style.left=100*x/w+'%';
  track.style.setProperty('--y',100*y/h+'%');
  track.lastElementChild.textContent=txt;
  track.lastElementChild.style.transform=`translate(${-100*x/w}%,-125%)`
 };
 ch.onpointermove=ch.onpointerdown=e=>{const b=ch.getBoundingClientRect();show(Math.round((e.clientX-b.left)/b.width*(values.length-1)))};
 ch.onfocus=()=>show(current);
 ch.onpointerleave=ch.onblur=()=>track.hidden=true;
 ch.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(current+(e.key==='ArrowRight'?1:-1))}}
}
function events(items,compact=false){
 if(!items.length)return '<div class="empty">Staff actions will appear here.</div>';
 return `<ol class="timeline">${items.map(e=>{
  const [op,key]=e.action.split('_');
  const module={appointments:'appointment',rentals:'chair rental',products:'product',orders:'order',memberships:'membership',moderation:'moderation case',finance:'finance entry'}[key];
  const title=module?`${op==='create'?'Added':'Updated'} ${module} <span class="muted">#${esc(e.target.replace(/^#/, '').slice(0,8))}</span>`:`${esc(done[e.action]||e.action)} <b>${esc(e.target)}</b>`;
  return `<li><span class="dot ${esc(e.action)}">${icon(({approve:'check',reject:'close',grant:'team',revoke:'lock',suspend:'lock',reactivate:'active'})[e.action]||'edit')}</span><div><div>${title}</div><small>${esc([roleNames[e.role]||titles[e.role],stamp(e.createdAt)].filter(Boolean).join(' · '))}</small>
  ${compact?'':`<p>${esc(e.actor)}${e.reason?' · '+esc(e.reason):''}</p>`}</div></li>`
 }).join('')}</ol>`
}
function profileRows(items,compact=false){
 return `<div class="scroll"><table class="table profiles ${compact?'compact':''}"><thead><tr><th>${compact?'Applicant':'Member'}</th><th>Role</th>${compact?'':'<th class="medium">Location</th><th>Status</th>'}<th class="medium">Joined</th><th aria-label="Open profile"></th></tr></thead>
 <tbody>${items.map(p=>`<tr data-profile="${esc(p.id)}"><td><button class="person">${avatar(p.name,roleIndex(p.role))}<span><strong>${esc(p.name)}</strong>
 <small class="desktop-detail">${esc((!compact&&p.email)||p.specialty||p.area||'—')}</small>${compact?'':'<small class="mobile-role">'+esc(roleNames[p.role])+'</small>'}</span></button></td>
 <td>${esc(roleNames[p.role])}</td>${compact?'':`<td class="medium">${esc(p.area||'—')}</td><td>${badge(p.status)}</td>`}
 <td class="medium">${date(p.createdAt,{month:'short',day:'numeric'})}</td><td>${compact?'<span class="review-label">Review</span>':''}${icon('next')}</td></tr>`).join('')}</tbody></table></div>`
}
function pager(data){
 const {limit,page,total}=data;
 return `<div class="pager"><span>${total?num((page-1)*limit+1)+'–'+num(Math.min(total,page*limit))+' of '+num(total):'No results'}</span>
 <button class="round" aria-label="Previous page" data-page="${page-1}" ${page<=1?'disabled':''}>${icon('prev')}</button>
 <button class="round" aria-label="Next page" data-page="${page+1}" ${page*limit>=total?'disabled':''}>${icon('next')}</button></div>`
}
async function directory(root,params,key){
 const reviewing=key==='approvals';
 const query=new URLSearchParams({q:(params.get('q')||'').slice(0,100),role:params.get('role')||'',status:reviewing?'pending':params.get('status')||'',sort:params.get('sort')||(reviewing?'oldest':'newest'),page:params.get('page')||'1',limit:'15'});
 const data=await api('profiles?'+query);if(!root.isConnected)return;
 $('#head-actions').innerHTML=`<span class="badge ${reviewing?'pending':''}">${num(data.total)} ${reviewing?'pending':'profiles'}</span>`;
 root.innerHTML=`<section class="panel">
 <form id="filters"><label class="input-search">${icon('search')}<input type="search" name="q" placeholder="Search ${privilege==='reviewer'?'name or specialty':'name, email or specialty'}" aria-label="Filter profiles" maxlength="100" value="${esc(query.get('q'))}"></label>
 <select name="role" class="field" aria-label="Filter by role">${options({'':'All roles',...roleNames},query.get('role'))}</select>
 ${reviewing?'':`<select name="status" class="field" aria-label="Filter by status">${options({'':'All statuses',active:'Active',pending:'Pending',rejected:'Declined',suspended:'Suspended'},query.get('status'))}</select>`}
 <select name="sort" class="field" aria-label="Sort by">${options({newest:'Newest first',oldest:'Oldest first',name:'Name A–Z'},query.get('sort'))}</select><button class="btn">Search</button></form>
 ${data.items.length?profileRows(data.items):`<div class="empty"><p>${reviewing&&!params.size?'No pending applications.':'No matching profiles.'}</p>${params.size?link(key,'Clear filters'):''}</div>`}
 ${pager(data)}</section>`;
 const form=$('#filters');
 form.onsubmit=e=>{e.preventDefault();go(key,Object.fromEntries(new FormData(form)))};
 form.querySelectorAll('select').forEach(s=>s.onchange=()=>form.requestSubmit());
}
async function profile(id){
 const modal=open('<p class="muted">Loading profile…</p>');
 try{
  const {profile:p,related,history}=await api('profiles/'+encodeURIComponent(id));
  if(!modal.isConnected)return;
  const info={Role:roleNames[p.role],Email:p.email,Location:p.area,Specialty:p.specialty,Joined:date(p.createdAt),'Sign-in':({both:'Google and email',email:'Email',google:'Google'})[p.provider]};
  modal.innerHTML=`<div class="eyebrow">Profile details</div><div class="profile-head">${avatar(p.name,roleIndex(p.role))}<h2>${esc(p.name)}</h2></div>${badge(p.status)}
  <dl class="facts">${Object.entries(info).filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
  ${p.bio?`<p>${esc(p.bio)}</p>`:''}
  ${p.actions.length?`<div class="stack" id="decide">${p.status==='pending'?'<p class="muted">Verify credentials outside the portal before approving this role.</p>':''}<div class="row">${p.actions.map(k=>`<button data-choose="${k}" class="btn ${['approve','reactivate'].includes(k)?'primary':['suspend','reject'].includes(k)?'danger':''}">${verbs[k]}</button>`).join('')}</div></div>`:'<p class="muted">You cannot review your own profiles.</p>'}
  ${related.length?`<h3>Other roles</h3><div class="row">${related.map(r=>`<button class="btn" data-profile="${esc(r.id)}">${roleNames[r.role]} ${icon('next')}</button>`).join('')}</div>`:''}
  ${history.length?`<h3>Decision history</h3>${events(history)}`:''}`;
  modal.querySelectorAll('[data-choose]').forEach(b=>b.onclick=()=>{
   const action=b.dataset.choose;
   const approval=action==='approve';
   $('#decide').innerHTML=`<form id="reason" class="stack"><strong>${verbs[action]} this ${roleNames[p.role].toLowerCase()} profile?</strong>
    <label>Internal note ${approval?'(optional)':''}<textarea class="field" rows="3" maxlength="500" ${approval?'':'required'}></textarea></label>
    ${approval?'<label class="row"><input type="checkbox" required>I verified this applicant’s credentials.</label>':''}
    <p class="alert" role="alert"></p><div class="row"><button class="btn primary" type="submit">Confirm ${({approve:'approval',reject:'decline',suspend:'suspension',reactivate:'reactivation',reopen:'review'})[action]}</button>
    <button type="button" class="btn" data-profile="${esc(p.id)}">Cancel</button></div></form>`;
   $('#reason textarea').focus();
   $('#reason').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget,btn=form.querySelector('[type=submit]');btn.disabled=true;
    try{
     const response=await api('decision',{id:p.id,version:p.version,action,reason:form.querySelector('textarea').value.trim()});
     toast(p.name+' · '+labels[response.status]);
     if(modal.isConnected){close();render()}
    }catch(e){form.querySelector('.alert').textContent=e.message;btn.disabled=false}
   }
  });
 }catch(error){if(modal.isConnected)modal.textContent=error.message}
}

const accessNotes={
 reviewer:'Reviews pending applications and can approve or decline them. Member emails and financial records stay private.',
 manager:'Manages members, reviews applications and updates operations and finance records. Can view the activity log.',
 super:'Manages the entire workspace, including staff permissions, member profiles, applications and financial records.'
};
async function staff(root){
 const {items}=await api('staff');
 if(!root.isConnected)return;
 const waiting=items.filter(x=>x.status==='invited').length;
 const url=location.origin+'/admin';
 $('#head-actions').innerHTML='<button type="button" class="btn primary" data-invite>'+icon('plus')+' Add staff</button>';
 root.innerHTML=`<div class="stack">
  <section class="panel">
   <div class="pad">${cardHead('Your team','<span class="muted">'+num(items.length-waiting)+' active · '+num(waiting)+' invited</span>')}
   <p class="muted">New staff sign in with the exact Gmail address you add. To change a role, revoke access and add the person again.</p></div>
   <div class="scroll"><table class="table" aria-label="Staff access"><thead><tr><th>Google account</th><th>Role</th><th>Status</th><th>Added</th><th>Access</th></tr></thead>
   <tbody>${items.map(x=>`<tr><td><strong>${esc(x.email)}</strong>${x.email===user.email?' <span class="muted">(you)</span>':''}</td>
   <td>${esc(titles[x.role])}</td><td>${badge(x.status)}</td><td>${x.createdAt?date(x.createdAt):'—'}</td>
   <td>${x.role==='super'?'<span class="row muted">'+icon('lock')+' Protected</span>':`<button type="button" class="textlink" data-revoke="${esc(x.id)}" aria-label="Revoke access for ${esc(x.email)}">${x.status==='invited'?'Cancel invite':'Revoke'}</button>`}</td></tr>`).join('')}</tbody></table></div>
  </section>
  <section class="panel pad stack">
   ${cardHead('Staff sign-in',link('audit','Activity log'))}
   <p class="muted">Share this link directly with your team. Adding staff does not send an email.</p>
   <div class="row"><input class="field" style="min-width:0;flex:1 1 220px" aria-label="Staff sign-in link" readonly value="${esc(url)}"><button type="button" class="btn" data-copy-link>Copy link</button></div>
  </section></div>`;
 $('#head-actions [data-invite]').onclick=()=>editSeat();
 root.onclick=async e=>{
  const trigger=e.target.closest('[data-revoke]');
  if(trigger){
   const person=items.find(x=>x.id===trigger.dataset.revoke);
   if(person&&person.role!=='super')editSeat(person);
  }else if(e.target.closest('[data-copy-link]')){
   try{await navigator.clipboard.writeText(url);toast('Staff sign-in link copied.')}
   catch{root.querySelector('input[readonly]').select();toast('Copy the selected link.')}
  }
 };
 function editSeat(person){
  const invited=person?.status==='invited';
  const title=person?invited?'Cancel invitation':'Revoke staff access':'Add staff';
  const pane=open(`<form class="stack">
   <div class="eyebrow">Staff access</div><h2>${title}</h2>
   ${person?`<strong style="overflow-wrap:anywhere">${esc(person.email)}</strong><p class="muted">${invited?'This person will no longer be able to accept this invitation.':'This person will lose '+esc(titles[person.role])+' access immediately. Their member profiles will stay intact.'}</p>`:
    `<label>Gmail address<input type="email" name="email" required class="field" autocomplete="off" autocapitalize="none" maxlength="254" placeholder="name@gmail.com"></label>
     <label>Staff role<select name="role" class="field">${options({reviewer:titles.reviewer,manager:titles.manager},'reviewer')}</select></label>
     <p class="muted" data-permissions aria-live="polite">${accessNotes.reviewer}</p>
     <p>Share the staff sign-in link after granting access. No email will be sent.</p>`}
   <div class="alert" role="alert"></div>
   <div class="row"><button type="submit" class="btn ${person?'danger':'primary'}">${person?title:'Grant access'}</button>
   <button type="button" class="btn" data-act="close">${person?'Keep access':'Cancel'}</button></div>
  </form>`);
  const form=pane.querySelector('form');
  if(!person){
   form.elements.role.onchange=e=>{pane.querySelector('[data-permissions]').textContent=accessNotes[e.target.value]};
   form.elements.email.focus();
  }else form.querySelector('[data-act="close"]').focus();
  form.onsubmit=async e=>{
   e.preventDefault();
   const submit=form.querySelector('[type="submit"]'),error=form.querySelector('[role="alert"]');
   if(submit.disabled)return;
   submit.disabled=true;error.textContent='';
   const data=person?{id:person.id}:{email:form.elements.email.value.trim(),role:form.elements.role.value};
   try{
    await api(person?'staff/revoke':'staff',data);
    if(!root.isConnected)return;
    if(pane.isConnected)close();
    toast(person?invited?'Invitation cancelled.':'Staff access revoked.':'Access granted. Share the staff sign-in link.');
    if(!drawer.open)await render();
   }catch(err){
    if(pane.isConnected){error.textContent=err.message;submit.disabled=false}
    else if(root.isConnected)toast(err.message);
   }
  };
 }
}

async function log(root,params){
 const requested=Number(params.get('page'));
 const page=Number.isSafeInteger(requested)&&requested>0&&requested<=1000000?requested:1;
 const data=await api('audit?page='+page+'&limit=20');
 if(!root.isConnected)return;
 root.innerHTML=`<section class="panel pad">${cardHead('Staff activity','<span class="muted">'+num(data.total)+(data.total===1?' event':' events')+'</span>')}
 ${data.items.length?events(data.items):`<div class="empty">${icon('activity')}<p>${data.total?'No entries on this page.':'Staff access changes, profile decisions and business record updates will appear here.'}</p>${data.total?link('audit','Latest activity'):''}</div>`}
 ${pager(data)}</section>`;
}

function settings(root){
 root.innerHTML=`<div class="stack">
  <section class="panel pad stack">
   ${cardHead('My account','<a class="textlink" href="/account">View profile '+icon('upRight')+'</a>')}
   <div class="row">${avatar(user.name)}<div style="min-width:0;overflow-wrap:anywhere"><strong>${esc(user.name)}</strong><div class="muted">${esc(user.email)}</div></div></div>
   <div class="row muted">${icon('lock')} Signed in with Google</div>
   <div class="row"><button class="btn" data-act="logout">${icon('logout')} Sign out</button></div>
  </section>
  <section class="panel pad stack">
   ${cardHead('Permissions',allowed('team')?link('team','Manage staff'):'')}
   <div class="row">${icon('team')}<strong>${esc(titles[privilege])}</strong></div>
   <p class="muted">${esc(accessNotes[privilege])}</p>
  </section>
  ${allowed('overview')?`<section class="panel pad stack">
   ${cardHead('Overview preferences',link('overview','View overview'))}
   <label>Default chart period<select class="field" style="max-width:260px;display:block" name="period">${options({7:'Last 7 days',30:'Last 30 days',90:'Last 90 days'},String(days))}</select></label>
   <p class="muted">Applies to registration trends in this browser.</p>
  </section>`:''}
 </div>`;
 const period=root.querySelector('[name=period]');
 if(period)period.onchange=()=>{
  days=Number(period.value);
  try{localStorage.setItem('sf-window',String(days));toast('Overview preference saved.')}
  catch{toast('Chart period changed for this session only.')}
 };
}

document.addEventListener('click',e=>{
 const t=e.target.closest('[data-act],[data-page],[data-profile],[href="#content"]');if(!t)return;
 if(t.getAttribute('href')==='#content'){e.preventDefault();$('#content').focus();return}
 if(t.dataset.profile){profile(t.dataset.profile);return}
 if(t.dataset.page){
  const params=new URLSearchParams(location.hash.split('?')[1]||'');params.set('page',t.dataset.page);
  go(navKey,Object.fromEntries(params));return
 }
 switch(t.dataset.act){
  case 'logout':signOut().catch(e=>toast(e.message));break;
  case 'reload':location.reload();break;
  case 'close':close();break;
  case 'refresh':render();break;
  case 'menu':app.classList.add('expanded');$('.workspace').inert=true;$('#sidebar [data-act=hide-nav]').focus();break;
  case 'hide-nav':hideNav();break
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!drawer.open)hideNav();
 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!drawer.open&&!e.target.matches('input,textarea,select')&&$('#quick input')){
  e.preventDefault();$('#quick input').focus()
 }
});
app.addEventListener('click',e=>{if(e.target.closest('aside a'))hideNav()});
window.addEventListener('hashchange',()=>render());
window.addEventListener('resize',()=>{if(innerWidth>960)hideNav()});
document.addEventListener('visibilitychange',async()=>{
 if(!document.hidden&&privilege){
  try{const s=await window.sfSession();if(s.user?.id!==user.id||s.user?.adminRole!==privilege)location.reload()}
  catch{location.reload()}
 }
});
login().catch(()=>gate('<h1>Sign-in unavailable</h1><p>The account service did not respond. Please try again.</p><button class="btn" data-act="reload">Try again</button>'))
