// Staff records only. These forms never write to the public preview's snapshots.
const areas = {
  appointments:['appointment','appointments','calendar','Manage client visits and professional availability in Houston time. These staff bookings do not send customer reminders.'],
  rentals:['chair rental','chair rentals','chair','Reserve a chair for a professional in Houston time. Rental fees are recorded here without collecting payment.'],
  products:['product','products','bag','Track stock, pricing and sellers for the team. These records do not publish products to StyleCart.'],
  orders:['order','orders','bag','Log customer orders and track fulfillment here. Stock, shipping and refunds are handled separately.'],
  memberships:['membership','memberships','people','Track plans, renewal dates and status. Updates here do not charge members or change their public account access.'],
  moderation:['case','cases','community','Track reported posts and profiles through review. Case decisions do not remove content or suspend members.'],
  finance:['entry','entries','finance','Record income, commissions, payouts and expenses. Totals cover all recorded entries. Saving an entry never moves money.']
};
const labels = {appointments:'Visit', rentals:'Reservation', products:'Inventory', orders:'Order date', memberships:'Plan period', moderation:'Reported', finance:'Date'};
const hints = {
  appointments:'Add the first visit to start checking for overlapping appointments.',
  rentals:'Add a reservation to check availability by salon, chair and time.',
  products:'Add a product to track its seller, stock and unit price.',
  orders:'Add an order to start tracking fulfillment and returns.',
  memberships:'Add a member’s plan to track the start and end dates.',
  moderation:'Add a report to document the issue and follow its resolution.',
  finance:'Add an entry to track the amount, type and reference.'
};
const title = s=>s.charAt(0).toUpperCase()+s.slice(1);
const fmtDay = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const day = s=>fmtDay.format(new Date(s+'T12:00Z'));
const time = s=>{ const [hour,min]=s.split(':');return (Number(hour)%12||12)+':'+min+' '+(hour<12?'AM':'PM'); };
const tone = status=>['completed','active','fulfilled','resolved','recorded'].includes(status)?'good':
  ['cancelled','dismissed','archived','expired','voided'].includes(status)?'closed':
  ['returned','open'].includes(status)?'urgent':'';
const count = n=>n.toLocaleString('en-US');

export async function operations(key,kit){
  const {root,api,esc,icon,open,close,toast,money,date}=kit;
  const attr = val=>esc(String(val??''));
  const badge = status=>'<span class="ops-badge '+tone(status)+'">'+attr(title(status))+'</span>';
  const option = (value,selected)=>'<option value="'+attr(value)+'" '+(value===selected?'selected':'')+'>'+attr(title(value))+'</option>';
  const amount = value=>money(Math.round(Number(value)*100));
  const listPath = name=>'operations/'+name;
  let module=key==='store'?'products':key==='community'?'moderation':key;
  const buttons=key==='store'?'<div class="ops-tabs" role="group" aria-label="StyleCart records">'+
    ['products','orders'].map(k=>'<button type="button" data-module="'+k+'">'+title(k)+'</button>').join('')+'</div>':'';
  root.innerHTML='<section class="ops-section">'+buttons+
    '<div class="ops-heading"><p></p><button type="button" class="btn primary" data-add disabled></button></div>'+
    '<div class="ops-dials" hidden></div>'+
    '<section class="panel ops-card"><div class="ops-filter">'+
    '<div class="ops-switch" role="group" aria-label="Filter by status"></div>'+
    '<label class="ops-search">'+icon('search')+'<input type="search" maxlength="100" autocomplete="off"></label></div>'+
    '<div class="ops-results" aria-live="polite"></div></section></section>';
  const shell=root.querySelector('.ops-section');
  const el=sel=>shell.querySelector(sel);
  const results=el('.ops-results'), search=el('input'), dials=el('.ops-dials'), filters=el('.ops-switch');
  let status='',page=1,request=0,pause,recordset;

  function reset(){
    clearTimeout(pause);
    page=1;status='';search.value='';
    return load();
  }
  function moduleStart(){
    const [single,many,,copy]=areas[module];
    shell.querySelectorAll('[data-module]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.module===module)));
    el('.ops-heading p').textContent=copy;
    el('[data-add]').innerHTML=icon('plus')+'Add '+single;
    el('[data-add]').disabled=true;
    filters.innerHTML=''; dials.hidden=true;
    search.setAttribute('aria-label','Search '+many);
    search.placeholder='Search '+many;
    results.innerHTML='<div class="ops-empty">Loading '+many+'…</div>';
    return reset();
  }
  function schedule(item){
    const d=item.data;
    if(module==='products')return [attr(d.stock)+' in stock',attr(d.sku)];
    if(module==='moderation')return [day(d.date),attr(d.category)];
    if(d.expires)return [day(d.date),'to '+day(d.expires)];
    if(d.start)return [day(d.date),time(d.start)+' – '+time(d.end)];
    return [day(d.date),''];
  }
  function row(item,index){
    const d=item.data, {fields}=recordset.schema;
    const name=attr(d[fields[0].key]), description=attr(d[fields[1].key]);
    const [primary,secondary]=schedule(item);
    const priced=d.amount!==undefined;
    const compact=[primary,secondary,priced?amount(d.amount):''].filter(Boolean).join(' · ');
    return '<tr data-index="'+index+'"><td><button type="button" aria-label="Open '+name+'">'+name+'</button>'+
      '<small>'+description+(d.resource?' · '+attr(d.resource):'')+'</small><small class="ops-compact">'+compact+'</small></td>'+
      '<td class="ops-wide">'+primary+(secondary?'<small>'+secondary+'</small>':'')+'</td>'+
      (priced?'<td class="ops-wide ops-amount">'+amount(d.amount)+'</td>':'')+
      '<td>'+badge(item.status)+'</td><td aria-hidden="true">'+icon('next')+'</td></tr>';
  }
  function render(){
    const {items,total,limit,counts,schema,recordedByType}=recordset;
    const [,many,symbol]=areas[module];
    const all=schema.statuses.reduce((n,s)=>n+(counts[s]||0),0);
    const scroll=filters.scrollLeft;
    const focused=filters.contains(document.activeElement);
    filters.innerHTML=['',...schema.statuses].map(s=>'<button type="button" data-status="'+attr(s)+'" aria-pressed="'+(s===status)+'">'+
      (s?attr(title(s)):'All')+'<span>'+count(s?counts[s]||0:all)+'</span></button>').join('');
    filters.scrollLeft=scroll;
    if(focused)filters.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    dials.hidden=!recordedByType;
    dials.innerHTML=recordedByType?['Income','Commission','Payout','Expense'].map(kind=>
      '<div class="panel"><span>'+kind+'</span><strong>'+money(recordedByType[kind]||0)+'</strong></div>').join(''):'';
    if(!total){
      const filtered=Boolean(status||search.value.trim());
      results.innerHTML='<div class="ops-empty">'+icon(symbol)+'<h2>'+(filtered?'No matching '+many:'No '+many+' yet')+'</h2>'+
        (filtered?'<p>Try a different search or status.</p><button type="button" class="btn" data-reset>Clear filters</button>':
         '<p>'+hints[module]+'</p>')+'</div>';
      return;
    }
    const price=schema.fields.find(f=>f.type==='money');
    const first=(page-1)*limit+1;
    results.innerHTML='<table class="ops-list" aria-label="'+attr(schema.title)+'"><thead><tr>'+
      '<th scope="col">'+attr(schema.fields[0].label)+'</th><th class="ops-wide" scope="col">'+labels[module]+'</th>'+
      (price?'<th class="ops-wide" scope="col">'+attr(price.label.replace(' (USD)',''))+'</th>':'')+
      '<th scope="col">Status</th><th aria-hidden="true"></th></tr></thead><tbody>'+items.map(row).join('')+'</tbody></table>'+
      '<div class="ops-footer"><span>'+count(first)+'–'+count(first+items.length-1)+' of '+count(total)+'</span>'+
      (total>limit?['prev','next'].map((dir,i)=>'<button class="btn" type="button" aria-label="'+(i?'Next':'Previous')+
      ' page" data-step="'+(i?1:-1)+'" '+((i?page*limit>=total:page===1)?'disabled':'')+'>'+icon(dir)+'</button>').join(''):'')+'</div>';
  }
  async function load(){
    if(!shell.isConnected)return;
    clearTimeout(pause);
    const ticket=++request;
    results.setAttribute('aria-busy','true');
    const params=new URLSearchParams({page,limit:15,status,q:search.value.trim()});
    try{
      const response=await api(listPath(module)+'?'+params);
      if(ticket!==request||!shell.isConnected)return;
      if(!response.items.length&&page>1){page=1;return load()}
      recordset=response;
      el('[data-add]').disabled=false;
      render();
    }catch(err){
      if(ticket!==request||!shell.isConnected)return;
      recordset=null;
      el('[data-add]').disabled=true;
      filters.innerHTML='';dials.hidden=true;
      results.innerHTML='<div class="ops-empty"><p role="alert">'+attr(err.message)+'</p><button type="button" data-reset class="btn">Try again</button></div>';
    }finally{
      if(ticket===request)results.removeAttribute('aria-busy');
    }
  }

  function display(f,value){
    if(!value)return '—';
    if(f.type==='money')return amount(value);
    if(f.type==='time')return time(value);
    if(f.type==='date')return day(value);
    return attr(value);
  }
  function field(f,value=''){
    const id='ops-'+f.key;
    const attrs='id="'+attr(id)+'" name="'+attr(f.key)+'" class="field"'+(f.required?' required':'')+
      ['min','max','maxLength'].map(a=>f[a]!=null?' '+a.toLowerCase()+'="'+attr(f[a])+'"':'').join('');
    const half=['start','end','stock','expires'].includes(f.key)||(module==='memberships'&&f.key==='date')||
      (module==='products'&&f.key==='amount');
    const input=f.type==='textarea'?'<textarea '+attrs+' rows="3">'+attr(value)+'</textarea>':
      f.type==='select'?'<select '+attrs+'>'+f.options.map(opt=>option(opt,value)).join('')+'</select>':
      '<input '+attrs+' value="'+attr(value)+'" type="'+(f.type==='money'?'number':attr(f.type))+'"'+
      (f.type==='money'?' step="0.01" inputmode="decimal"':f.type==='number'?' step="1" inputmode="numeric"':'')+'>';
    return '<label class="ops-field'+(half?' short':'')+'" for="'+attr(id)+'"><span>'+attr(f.label)+
       (!f.required?'<small>Optional</small>':'')+'</span>'+input+'</label>';
  }
  function caution(status){
    if(status==='recorded')return 'You can void a recorded entry, but its details will be locked.';
    if(['cancelled','completed','voided','returned'].includes(status))return 'This will close the record. You cannot reopen or edit it afterward.';
    return '';
  }
  function warning(form){
    const select=form.querySelector('select[name=status]');
    if(!select)return;
    const notice=document.createElement('p');
    notice.className='ops-caution';
    notice.setAttribute('role','status');
    form.querySelector('.ops-actions').before(notice);
    const update=()=>{notice.textContent=caution(select.value)};
    select.addEventListener('change',update);
    update();
  }
  function connect(form,item,payload){
    warning(form);
    const confirm=form.querySelector('button[type=submit]');
    const error=form.querySelector('.ops-error');
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(confirm.disabled||!shell.isConnected||!form.isConnected)return;
      const body=payload(new FormData(form));
      if(!body)return;
      const target=module;
      confirm.disabled=true;
      error.textContent='';
      form.setAttribute('aria-busy','true');
      try{
        await api(listPath(target)+(item?'/'+encodeURIComponent(item.id):''),body);
        if(!shell.isConnected||module!==target)return;
        const here=form.isConnected;
        if(here)close();
        toast(title(areas[target][0])+(item?' updated':' added'));
        await (!item&&here?reset():load());
      }catch(err){
        if(!form.isConnected)return;
        error.textContent=err.message||'Could not save. Please try again.';
        if(item){
          const reload=document.createElement('button');
          reload.type='button';reload.textContent='Reload list';
          reload.addEventListener('click',()=>{close();load()});
          error.append(' ',reload);
        }
        error.focus();
      }finally{
        confirm.disabled=false;
        form.removeAttribute('aria-busy');
      }
    });
  }
  function edit(item){
    const {fields,initial}=recordset.schema;
    const single=areas[module][0];
    const heading=item?'Edit '+single:'Add '+single;
    const statusField=!item&&initial.length>1?field({key:'status',type:'select',required:true,label:'Initial status',options:initial},initial[0]):'';
    const dialog=open('<section class="ops-detail"><h2>'+heading+'</h2><p class="ops-caption">'+areas[module][3]+'</p>'+
      '<form autocomplete="off"><div class="ops-grid">'+fields.map(f=>field(f,item?.data[f.key])).join('')+statusField+'</div>'+
      '<div class="ops-error" tabindex="-1" role="alert"></div><div class="ops-actions">'+
      '<button class="btn" type="button" data-back>Cancel</button><button class="btn primary" type="submit">'+
      (item?'Save changes':heading)+'</button></div></form></section>');
    dialog.querySelector('[data-back]').onclick=()=>item?details(item):close();
    connect(dialog.querySelector('form'),item,values=>{
      const data=Object.fromEntries(fields.map(f=>[f.key,String(values.get(f.key)).trim()]));
      return item?{data,version:item.version}:{data,status:values.get('status')||initial[0]};
    });
  }
  function details(item){
    const {fields}=recordset.schema;
    const mutable=item.transitions.length>0;
    const posted=module==='finance'&&item.status==='recorded';
    const editable=mutable&&!posted;
    const dialog=open('<section class="ops-detail"><span class="ops-kicker">'+title(areas[module][0])+'</span>'+
      '<h2>'+attr(item.data[fields[0].key])+'</h2><div class="ops-detail-bar">'+badge(item.status)+
      (editable?'<button type="button" class="btn" data-edit>'+icon('edit')+'Edit</button>':'')+'</div>'+
      '<dl class="ops-values">'+fields.slice(1).map(f=>'<div><dt>'+attr(f.label)+'</dt><dd>'+display(f,item.data[f.key])+'</dd></div>').join('')+
      '</dl><p class="ops-caption">Updated '+attr(date(item.updatedAt))+(item.data.start?' · Houston time':'')+'</p>'+
      (posted?'<p>To correct this entry, mark it voided and add a new entry with a different reference.</p>':'')+
      (mutable?'<form class="ops-state">'+
       '<label class="ops-field">Change status<select name="status" class="field" required><option value="">Select status</option>'+
       item.transitions.map(s=>option(s)).join('')+'</select></label>'+
       '<p class="ops-caption">'+areas[module][3]+'</p>'+
       '<div class="ops-error" tabindex="-1" role="alert"></div>'+
       '<div class="ops-actions"><button type="submit" class="btn primary" disabled>Update status</button></div></form>':
       '<p class="ops-caption">This record is closed.</p>')+'</section>');
    if(!mutable)return;
    if(editable)dialog.querySelector('[data-edit]').onclick=()=>edit(item);
    const form=dialog.querySelector('form');
    const submit=form.querySelector('button[type=submit]');
    form.addEventListener('change',()=>{
      const next=form.elements.status.value;
      submit.disabled=!next||form.hasAttribute('aria-busy');
      submit.textContent=next?'Mark as '+next:'Update status';
    });
    connect(form,item,values=>({version:item.version,status:values.get('status')}));
  }

  shell.addEventListener('click',e=>{
    const b=e.target.closest('button,tr[data-index]');
    if(!b)return;
    if(b.dataset.module&&module!==b.dataset.module){module=b.dataset.module;moduleStart();return}
    if(b.hasAttribute('data-reset')){reset();return}
    if(b.hasAttribute('data-status')){status=b.dataset.status;page=1;load();return}
    if(!recordset)return;
    if(b.hasAttribute('data-add')){edit(null);return}
    if(b.dataset.step){page+=Number(b.dataset.step);load();return}
    const tr=b.closest('tr[data-index]');
    if(tr&&recordset.items[tr.dataset.index])details(recordset.items[tr.dataset.index]);
  });
  search.addEventListener('input',()=>{
    page=1;clearTimeout(pause);request++;
    pause=setTimeout(load,225);
  });
  return moduleStart();
}
