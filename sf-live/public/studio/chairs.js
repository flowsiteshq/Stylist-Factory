/* Houston salon inventory, booking quotes and the owner calendar. */
(() => {
  'use strict';
  const kinds = ['Styling station', 'Barber chair', 'Nail desk'];
  const images = ['sf-salon', 'sf-studio', 'sf-mani'];
  const zones = ['Montrose', 'The Heights', 'Midtown', 'Downtown', 'River Oaks', 'Uptown'];
  const samples = [
    {id:'luxe', salon:'Luxe Studio', seat:'Window station', zone:zones[0], kind:0, rate:2000, deposit:100, start:9, end:17, deal:true, terms:'Shampoo bowl and mirror included. Bring your own tools and products.', access:'Check in with the front desk for your station key.'},
    {id:'north', salon:'Studio North', seat:'Barber chair 2', zone:zones[1], kind:1, rate:6400, deposit:25, start:8, end:18, terms:'Reclining chair, hot towels and storage included. Bring your own clippers.', access:'Ask the floor manager for the second chair by the mirrors.'},
    {id:'collective', salon:'The Beauty Collective', seat:'Nail suite', zone:zones[2], kind:2, rate:4800, deposit:50, start:10, end:18, terms:'Includes task lighting, dust collection and a client seat. Bring your manicure kit.', access:'Ask reception for the nail suite on arrival.'}
  ];
  let mode='browse', persona='', day='', zone='', kind='', cap=false, draft=null, pending=false;
  const cash = n => amount(n / 100);
  const hour = h => (h%12||12)+(h>=12?' PM':' AM');
  const toDate = d => new Date(d+'T12:00:00Z');
  const longDate = d => toDate(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const shift = (d,n) => { const date=toDate(d); date.setUTCDate(date.getUTCDate()+n); return date.toISOString().slice(0,10) };
  const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(+toDate(d)) && shift(d,0)===d;
  const inventory = () => [...state.chairs, ...samples];
  const find = id => inventory().find(c=>c.id===id);
  const uid = () => crypto.randomUUID();
  const renter = () => state.member?.status==='active' && ['Professional','Instructor'].includes(state.member.role) && ['Professional','Elite'].includes(state.member.plan) && state.member.name ? state.member.name : 'Preview professional';
  const action = (label,key,style='pill',aria='')=>button(label,'chair-'+key,style,aria);
  const panelText = (s='') => '<p class="chair-error" role="alert">'+esc(s)+'</p>';
  const pairs = rows => rows.map(([label,value])=>`<div class="spread wrap"><span>${label}</span><strong>${value}</strong></div>`).join('');
  const field = (label,input) => `<label class="mini">${label}${input}</label>`;
  const selectField = (name,choices,value) => `<span class="select"><select name="${name}">${choices.map(([key,label])=>`<option value="${esc(key)}" ${String(value)===String(key)?'selected':''}>${esc(label)}</option>`).join('')}</select>${icon('down')}</span>`;
  const zoneOptions = zones.map(z=>[z,z]);
  const kindOptions = kinds.map((t,i)=>[i,t]);
  const dateInput = (name,d,low=dateKey(1),high=dateKey(90)) => `<input type="date" class="field" name="${name}" required value="${esc(d)}" min="${low}" max="${high}">`;
  const activeDates = c => [c.first||dateKey(1),c.last||dateKey(180)];
  const fits = (c,d,l=d) => !c.paused && validDate(d) && d>=dateKey(1) && d<=dateKey(90) && d>=activeDates(c)[0] && l<=activeDates(c)[1];
  const free = (c,d,last,start,end) => fits(c,d,last) && !state.rentals.some(r=>r.chairId===c.id && d<=r.last && last>=r.date && start<r.end && end>r.start);
  const available = (c,d) => {
    if(!fits(c,d))return false;
    if(c.deal)return free(c,d,d,c.start,c.end);
    for(let h=c.start;h<c.end;h++) if(free(c,d,d,h,h+1))return true;
    return false;
  };
  const span = r => `${longDate(r.date)}${r.date===r.last?'':' – '+longDate(r.last)} · ${hour(r.start)}–${hour(r.end)} CT${r.date===r.last?'':' daily'}`;
  const summary = c => `<div class="row service-info">${photo(images[c.kind],'portrait')}<div class="mini"><b>${esc(c.salon)}</b><p>${esc(c.seat)} · ${esc(c.zone)}</p></div></div>`;

  window.chairs = function chairs(){
    if(persona!==(state.member?.id||'')){persona=state.member?.id||'';mode=state.member?.role==='Salon'?'owner':'browse'}
    if(!day||(mode!=='owner'&&(day<dateKey(1)||day>dateKey(90)))) day=dateKey(1);
    const owner=mode==='owner', wallet=owner?'salon':'pro';
    main.innerHTML=`<div class="inner chair-hub">
      ${heading('Houston · Chair rentals',owner?'Manage your <em>stations.</em>':'Find your <em>chair.</em>',owner?'List a chair, set the terms and see who’s booked.':'Choose a salon, pick your hours and reserve your workspace.')}
      <div class="spread wrap chair-bar" ${window.sfUser?'':'hidden'}>
        <div class="tabs" role="group" aria-label="Chair rentals">
          ${[['browse','Rent a chair'],['history','My rentals'],['owner','Salon owner']].map(([key,label])=>action(label,key,'tab'+(key===mode?' active':''))).join('')}
        </div>
        ${action((owner?'Salon':'Pro')+' wallet · '+cash(balance(wallet)),'wallet:'+wallet)}
      </div>
      <p class="small chair-note">These sample rentals use practice funds. ${!state.member||state.member.plan==='Basic'?'Professional and Elite members can rent chairs. <a href="#membership">View plans</a>':''}</p>
      <div id="chair-content"></div>
    </div>`;
    if(mode==='browse') browse();
    else if(owner) calendar();
    else history();
  };
  function browse(){
    $('#chair-content').innerHTML=`<form id="chair-filter" class="chair-filter">
      ${field('Date',dateInput('chairDay',day))}
      ${field('Neighborhood',selectField('zone',[['','All Houston'],...zoneOptions],zone))}
      ${field('Workspace',selectField('kind',[['','All types'],...kindOptions],kind))}
      <label class="chair-check"><input type="checkbox" name="deal" ${cap?'checked':''}> $20 days only</label>
      ${action('Reset','reset','bare gold')}
    </form><div id="chair-results" aria-live="polite"></div>`;
    cards();
  }
  function cards(){
    const list=inventory().filter(c=>(!zone||zone===c.zone) && (!kind||Number(kind)===c.kind) && (!cap||c.deal) && available(c,day));
    $('#chair-results').innerHTML=list.length?`<div class="trio">${list.map(c=>`<article class="item chair-card">
      <div class="frame">${photo(images[c.kind],'zoom')}<span class="overlay caption">${c.deal?'Discount day':kinds[c.kind]}</span></div>
      <div class="mini">
        <div class="spread wrap"><h3>${esc(c.salon)}</h3><span class="price">${cash(c.rate)}/day</span></div>
        <p>${esc(c.seat)} · ${esc(c.zone)}</p>
        <small>${hour(c.start)}–${hour(c.end)} CT · ${c.deposit===100?'Full payment':c.deposit+'% deposit available'}</small>
      </div>
      ${action(icon('cal')+'Choose hours','reserve:'+c.id,'cta full','Choose hours at '+c.salon+' for '+c.seat)}
    </article>`).join('')}</div>`:empty('No matching chairs for this date. Try another day or clear the filters.','Clear filters','reset');
  }
  function getQuote(form){
    const c=find(form.dataset.chair);
    const data=new FormData(form), d=data.get('from'), duration=data.get('duration');
    if(!c||!validDate(d)||!['hour','day','week','month'].includes(duration))return null;
    const days={hour:1,day:1,week:7,month:30}[duration], last=shift(d,days-1);
    const hourly=duration==='hour';
    const start=hourly?Number(data.get('start')):c.start;
    const end=hourly?Number(data.get('end')):c.end;
    if(hourly&&c.deal||start>=end||start<c.start||end>c.end||!Number.isInteger(start)||!Number.isInteger(end)||!free(c,d,last,start,end))return null;
    const total=hourly?Math.round(c.rate*(end-start)/(c.end-c.start)):c.rate*days;
    const paid=data.get('pay')==='part'?Math.ceil(total*c.deposit/100):total;
    return {chairId:c.id,salon:c.salon,seat:c.seat,zone:c.zone,kind:c.kind,access:c.access,terms:c.terms,date:d,last,start,end,total,paid,duration,pro:renter()};
  }
  function quote(form){
    const c=find(form.dataset.chair);
    const hourly=form.elements.duration.value==='hour';
    $('.chair-hours',form).hidden=!hourly;
    const r=getQuote(form);
    const output=$('.chair-summary',form);
    $('button[type="submit"]',form).disabled=!r;
    output.innerHTML=r?pairs([['Rental total',cash(r.total)],['Due now',cash(r.paid)],['Remaining',cash(r.total-r.paid)]]):panelText('These dates or hours are unavailable. Try a different time within studio hours.');
    if(!hourly||!c)return;
    const st=form.elements.start,en=form.elements.end,d=form.elements.from.value;
    if(!validDate(d))return;
    [...st.options].forEach(o=>o.disabled=!free(c,d,d,+o.value,+o.value+1));
    [...en.options].forEach(o=>o.disabled=+o.value<=+st.value||!free(c,d,d,+st.value,+o.value));
  }
  function reserve(c,r=null){
    if(!c)return;
    const durations=[['day','Full day'],['week','Week · 7 days'],['month','Month · 30 days']];
    if(!c.deal)durations.unshift(['hour','Custom hours']);
    const hrs=Array.from({length:c.end-c.start},(_,i)=>i+c.start);
    const full=free(c,day,day,c.start,c.end);
    const s=hrs.find(h=>free(c,day,day,h,h+1))||c.start;
    openPanel('Choose your rental',`<form id="chair-book" data-chair="${esc(c.id)}" class="stack chair-sheet">
      ${summary(c)}
      <div><p>${esc(c.terms)}</p><small>${cash(c.rate)} per day · ${hour(c.start)}–${hour(c.end)} CT</small></div>
      <div class="chair-fields">${field('Starts',dateInput('from',r?.date||day))}${field('Duration',selectField('duration',durations,r?.duration||(full?'day':'hour')))}</div>
      <div class="chair-fields chair-hours">
        ${field('From',selectField('start',hrs.map(h=>[h,hour(h)]),r?.start??s))}
        ${field('Until',selectField('end',hrs.map(h=>[h+1,hour(h+1)]),r?.end??s+1))}
      </div>
      ${c.deposit<100?field('Payment',selectField('pay',[['full','Pay in full'],['part',c.deposit+'% deposit']],r&&r.paid<r.total?'part':'full')):''}
      <div class="mini line chair-summary" aria-live="polite"></div>
      <button class="cta" type="submit">Review rental</button>
    </form>`);
    quote($('#chair-book'));
  }
  function review(r){
    draft=r;
    const enough=balance('pro')>=r.paid;
    openPanel('Review rental',`<div class="stack chair-sheet">
      ${summary(r)}<p>${span(r)}</p>
      <div class="mini line">${pairs([['Total',cash(r.total)],['Pay now',cash(r.paid)],['Balance before arrival',cash(r.total-r.paid)],['Pro wallet',cash(balance('pro'))]])}</div>
      <p>${esc(r.terms)}</p><small>All rentals are final. This preview moves sample funds only.</small>
      ${panelText(enough?'':'Your pro wallet needs '+cash(r.paid-balance('pro'))+' more.')}
      ${enough?action('Pay '+cash(r.paid)+' & reserve','confirm','cta'):action('Open pro wallet','wallet:pro','cta')}
      ${action('Edit rental','edit','bare gold')}
    </div>`);
  }
  function history(){
    const orders=state.rentals;
    $('#chair-content').innerHTML=orders.length?`<div class="stack">${orders.map(r=>row(r,false)).join('')}</div>`:empty('Your upcoming and past reservations will appear here.','Browse chairs','chair-browse');
  }
  function row(r,owner){
    return `<article class="spread wrap chair-record"><div class="mini">
      <b>${esc(r.salon)} · ${esc(r.seat)}</b><p>${span(r)}</p>
      <small>${owner?esc(r.pro)+' · ':''}${r.last<dateKey()?'Past rental':'Confirmed'} · ${cash(r.paid)} paid${r.total>r.paid?' · '+cash(r.total-r.paid)+' due':''}</small>
    </div>${action('View receipt','receipt:'+r.id)}</article>`;
  }
  function receipt(r){
    if(!r)return;
    const due=r.total-r.paid;
    openPanel('Rental confirmed',`<div class="stack chair-sheet">
      ${summary(r)}<div class="mini"><p>${span(r)}</p><small>${esc(r.pro)} · Receipt ${esc(r.id.slice(0,8).toUpperCase())}</small></div>
      <div class="mini line">${pairs([['Rental total',cash(r.total)],['Paid from pro wallet',cash(r.paid)],['Remaining',cash(due)]])}</div>
      <div class="mini"><b>Arrival details</b><p>${esc(r.access)}</p><small>Preview only. No real reservation or payment.</small></div>
      ${panelText()}
      ${due&&mode!=='owner'?(balance('pro')>=due?action('Pay '+cash(due)+' balance','settle:'+r.id,'cta'):action('Open pro wallet','wallet:pro','cta')):''}
      ${mode==='owner'?action('Back to calendar','owner'):action('My rentals','history')}
    </div>`);
  }
  function calendar(){
    const list=state.rentals.filter(r=>day>=r.date&&day<=r.last).sort((a,b)=>a.start-b.start);
    const dates=Array.from({length:7},(_,i)=>shift(day,i));
    const format=d=>toDate(d).toLocaleDateString('en-US',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
    $('#chair-content').innerHTML=`<section class="stack">
      <div class="spread wrap"><h2>Rental calendar</h2>${action(icon('plus')+'List a chair','new','cta')}</div>
      <div class="row wrap">
        ${field('View date',dateInput('chairCalendar',day,dateKey(-365),dateKey(180)))}
        ${action('Today','today')+action('Next rental','next')}
      </div>
      <div class="chair-days">${dates.map((d,i)=>{
        const count=state.rentals.filter(r=>d>=r.date&&d<=r.last).length;
        return action(`<span>${format(d)}</span><small>${count?count+' booked':'No bookings'}</small>`,'day:'+d,'mini'+(i===0?' selected':''));
      }).join('')}</div>
      ${list.length?list.map(r=>row(r,true)).join(''):'<p class="chair-empty">No reservations on '+longDate(day)+'.</p>'}
      <h3>My listings</h3>
      ${state.chairs.length?state.chairs.map(c=>`<article class="spread wrap chair-record">
        <div class="mini"><b>${esc(c.salon)} · ${esc(c.seat)}</b>
        <p>${cash(c.rate)}/day · ${esc(c.zone)} · ${c.paused?'Paused':c.last<dateKey()?'Expired':'Listed'}</p>
        <small>${longDate(c.first)} – ${longDate(c.last)} · ${hour(c.start)}–${hour(c.end)} CT</small></div>
        <div class="row wrap">${action('Edit','revise:'+c.id)+action(c.paused?'Resume':'Pause','pause:'+c.id)}</div>
      </article>`).join(''):empty('List a station to set your rates and availability. Your listings appear alongside the sample salons.','List a chair','chair-new')}
      ${state.rentals.length?'<details><summary>All reservations ('+state.rentals.length+')</summary>'+state.rentals.map(r=>row(r,true)).join('')+'</details>':''}
    </section>`;
  }
  function listing(c={}){
    const listHours=n=>Array.from({length:16},(_,i)=>[i+n,hour(i+n)]);
    if(!c.id&&state.member?.role==='Salon')c={salon:state.member.name,zone:state.member.area};
    const start=c.first||dateKey(1);
    const input=(key,placeholder,max=50)=>`<input class="field" type="text" required maxlength="${max}" placeholder="${placeholder}" name="${key}" value="${esc(c[key]||'')}">`;
    openPanel(c.id?'Edit listing':'List a chair',`<form id="chair-list" data-id="${esc(c.id||'')}" class="stack chair-sheet">
      <div class="chair-fields">${field('Salon',input('salon','Salon name'))}${field('Station name',input('seat','Window chair'))}</div>
      <div class="chair-fields">${field('Neighborhood',selectField('zone',zoneOptions,c.zone||zones[0]))}${field('Workspace',selectField('kind',kindOptions,c.kind||0))}</div>
      <div class="chair-fields">${field('First day',dateInput('first',start,start<dateKey()?start:dateKey(1)))}${field('Last day',dateInput('last',c.last||dateKey(90),dateKey(1),dateKey(180)))}</div>
      <div class="chair-fields">${field('Opens daily · CT',selectField('start',listHours(6),c.start||9))}${field('Closes daily · CT',selectField('end',listHours(7),c.end||17))}</div>
      <div class="chair-fields">
        ${field('Daily rate ($)',`<input class="field" type="number" step="0.01" min="1" max="${c.deal?20:5000}" value="${c.rate?c.rate/100:50}" required name="rate">`)}
        ${field('At reservation',selectField('deposit',[[100,'Full amount'],[25,'25% deposit'],[50,'50% deposit'],[75,'75% deposit']],c.deposit||100))}
      </div>
      <label class="chair-check"><input type="checkbox" name="deal" ${c.deal?'checked':''}> Offer discount days at $20 or less</label>
      <small>Standard chairs also book by the hour at a prorated rate. Discount chairs book by full days. Existing reservations keep their original terms.</small>
      ${field('Amenities and rental terms',input('terms','What is included? What should renters bring?',250))}
      ${field('Arrival instructions after booking',input('access','Where should they check in?',150))}
      ${panelText()}
      <button class="cta" type="submit">${c.id?'Save changes':'Publish preview listing'}</button>
    </form>`,true);
  }
  function readListing(form){
    const vals=new FormData(form);
    const text=name=>String(vals.get(name)||'').trim();
    const old=state.chairs.find(c=>c.id===form.dataset.id);
    const c={id:old?.id||uid(),memberId:old?.memberId||(state.member?.role==='Salon'?state.member.id:null),paused:!!old?.paused,
      salon:text('salon'),seat:text('seat'),zone:text('zone'),kind:+text('kind'),terms:text('terms'),access:text('access'),
      first:text('first'),last:text('last'),start:+text('start'),end:+text('end'),deposit:+text('deposit'),
      rate:Math.round(+text('rate')*100),deal:vals.has('deal')};
    const reject=msg=>{ $('.chair-error',form).textContent=msg; return null };
    if(!c.salon||!c.seat||!c.terms||!c.access||!zones.includes(c.zone)||!kinds[c.kind])return reject('Enter the salon, station, rental terms and check-in instructions.');
    if(!validDate(c.first)||!validDate(c.last)||c.first>c.last||c.last<dateKey(1)||c.last>dateKey(180))return reject('Check your first and last rental dates.');
    if(c.start>=c.end||c.start<6||c.end>22)return reject('Choose a closing time after opening.');
    if(!Number.isSafeInteger(c.rate)||c.rate<100||c.rate>500000||![25,50,75,100].includes(c.deposit))return reject('Check your daily rate and payment terms.');
    if(c.deal&&c.rate>2000)return reject('Discount days cannot exceed $20.');
    if(inventory().some(x=>x.id!==c.id&&x.salon.toLowerCase()===c.salon.toLowerCase()&&x.seat.toLowerCase()===c.seat.toLowerCase()))return reject('That station already exists at this salon. Choose another name.');
    return c;
  }
  function error(text){
    const node=$('.chair-error',panel);
    if(panel.open&&node)node.textContent=text;
    else notify(text);
  }
  async function write(mutate,done){
    if(pending)return;
    pending=true;
    try {
      if(!mutate())return;
      if(await persist() && route==='chairs')done();
    }finally{pending=false}
  }
  function switchMode(next){
    if(panel.open)panel.close();
    if(next==='browse'&&(day<dateKey(1)||day>dateKey(90))) day=dateKey(1);
    mode=next;
    chairs();
  }
  function pay(r,settling){
    if(!r||pending)return;
    const due=settling?r.total-r.paid:r.paid;
    const c=find(r.chairId);
    if(!settling&&(!c||!free(c,r.date,r.last,r.start,r.end)))return error('This time is unavailable. Edit the rental to choose a different time.');
    if(!Number.isSafeInteger(due)||due<=0)return;
    const id=settling?r.id:uid();
    return write(()=>{
      if(!transfer('pro','salon',due,`Chair ${settling?'balance':'rental'} · ${r.salon} · ${r.date} · ${id.slice(0,8)}`)){
        error('Your pro wallet needs more sample funds.');
        return false;
      }
      if(settling)r.paid=r.total;
      else{
        state.rentals.unshift({...r,id});
        draft=null;
      }
      return true;
    },()=>{
      day=r.date;
      mode='history';
      chairs();
      receipt(state.rentals.find(x=>x.id===id));
    });
  }
  document.addEventListener('click',e=>{
    const target=e.target.closest('[data-do^="chair-"]');
    if(!target||pending)return;
    const [key,id]=target.dataset.do.slice(6).split(':');
    const c=find(id),r=state.rentals.find(x=>x.id===id);
    switch(key){
      case 'browse':case 'history':case 'owner':return switchMode(key);
      case 'new':return listing();
      case 'revise':if(c)listing(c);break;
      case 'pause':if(state.chairs.includes(c))write(()=>{c.paused=!c.paused;return true},calendar);break;
      case 'reserve':return reserve(c);
      case 'edit':if(draft)reserve(find(draft.chairId),draft);break;
      case 'confirm':return pay(draft,false);
      case 'settle':return pay(r,true);
      case 'receipt':return receipt(r);
      case 'wallet':return openWallet(id);
      case 'reset':zone=kind='';cap=false;day=dateKey(1);return browse();
      case 'today':day=dateKey();return calendar();
      case 'day':if(validDate(id)){day=id;calendar()}break;
      case 'next':{
        const upcoming=state.rentals.filter(x=>x.last>=dateKey()).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
        const next=upcoming.find(x=>x.date>day)||upcoming[0];
        if(!next)return notify('No upcoming rentals.');
        day=next.date;return calendar();
      }
    }
  });
  document.addEventListener('change',e=>{
    const el=e.target,form=el.form;
    if(form?.id==='chair-filter'){
      const f=form.elements;
      if(!form.reportValidity())return;
      day=f.chairDay.value;zone=f.zone.value;kind=f.kind.value;cap=f.deal.checked;
      cards();
    }
    if(form?.id==='chair-book'){
      const f=form.elements;
      if(el.name==='start'&&+el.value>=+f.end.value)f.end.value=String(+el.value+1);
      quote(form);
    }
    if(form?.id==='chair-list'&&el.name==='deal'){
      const rate=form.elements.rate;
      rate.max=el.checked?'20':'5000';
      if(el.checked&&+rate.value>20)rate.value='20';
    }
    if(el.name==='chairCalendar'&&el.reportValidity()&&validDate(el.value)){day=el.value;calendar()}
  });
  document.addEventListener('submit',e=>{
    const form=e.target;
    if(!['chair-book','chair-filter','chair-list'].includes(form.id))return;
    e.preventDefault();
    if(pending||!form.reportValidity())return;
    if(form.id==='chair-book'){
      const r=getQuote(form);
      if(r)review(r);else quote(form);
    }
    if(form.id==='chair-list'){
      const c=readListing(form);
      if(!c)return;
      write(()=>{
        const idx=state.chairs.findIndex(x=>x.id===c.id);
        if(idx<0)state.chairs.unshift(c);else state.chairs[idx]=c;
        return true;
      },()=>{
        day=c.first<dateKey(1)?dateKey(1):c.first;
        zone=kind='';cap=false;
        switchMode('owner');
        notify(c.paused?'Listing updated. It remains paused.':'Listing saved. Browse chairs to try it.');
      });
    }
  });
})();

