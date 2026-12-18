'use strict';
const usDate=d=>new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric'}).format(new Date(d+'T12:00:00'));
function dateKey(offset=0){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(Date.now());
 const {year,month,day}=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 return new Date(Date.UTC(+year,+month-1,+day+offset)).toISOString().slice(0,10)
}
const asTime=n=>((Math.floor(n/60)%12)||12)+':'+String(n%60).padStart(2,'0')+(n>=720?' PM':' AM');
const minute=t=>Number(t.split(':')[0])%12*60+Number(t.split(':')[1].slice(0,2))+(t.endsWith('PM')?720:0);
const workspaceClient=()=>state.member?.role==='Client'?state.member.id:'sample-client';
const referral=p=>people[p][0].toUpperCase()+'25';
function termsFor(provider){
 return state.rules[provider]||{open:9,close:18,interval:30,deposit:25,limit:8}
}
function scheduleForm(provider,service=9,move='',day=dateKey(1)){
 return '<form class="stack" id="schedule" data-provider="'+provider+'" data-service="'+service+'" data-move="'+move+'"><label class="mini">Choose a date<input type="date" class="field" required name="date" min="'+dateKey(1)+'" max="'+dateKey(90)+'" value="'+day+'"></label><fieldset class="group"><legend>Start time · Houston</legend><div id="times" class="times"></div></fieldset>'+
 (!move&&provider.startsWith('s')?'<details><summary>Have a stylist or referral code?</summary><label class="mini">Code<input type="text" name="referral" class="field" maxlength="35" placeholder="Enter a code" autocomplete="off"></label><small>Try '+referral(+provider.slice(1))+' for this stylist’s direct rate.</small></details>':'')+
 '<button class="cta">'+icon('cal')+(move?'Review new time':'Review booking')+'</button></form>'
}
function available(p,date,t,mins,except){
 const start=minute(t),r=termsFor(p);
 if(date<dateKey(1)||date>dateKey(90)||start<r.open*60||(start-r.open*60)%r.interval!==0||start+mins>r.close*60)return false;
 if(p.startsWith('t')&&schoolBusy(+p.slice(1),date,t,mins))return false;
 const other=state.bookings.filter(b=>b.provider===p&&b.date===date&&b.status!=='Cancelled'&&b.id!==except);
 return other.length<r.limit&&!other.some(b=>start<minute(b.time)+b.mins&&start+mins>minute(b.time))
}
function times(){
 const f=$('#schedule',panel);if(!f)return;
 const {provider:p,service:s,move}=f.dataset,r=termsFor(p),slots=[];
 for(let t=r.open*60;t<r.close*60;t+=r.interval){
  if(available(p,f.elements.date.value,asTime(t),p[0]==='t'?60:categories[+s][4],move))slots.push(asTime(t))
 }
 $('#times',f).innerHTML=slots.length?slots.map(t=>'<label><input type="radio" required name="time" value="'+t+'"><span class="pill full">'+t+'</span></label>').join(''):'<p>No open times. Choose a different day.</p>';
 $('button',f).disabled=!slots.length
}
function booking(i,num=categories[i]?.[5],move=''){
 if(!categories[i]||!sfDirectory.canOffer(num,i))return;
 const [,img,service,price,mins]=categories[i], [name,studio,area,portrait]=people[num];
 openPanel(move?'Reschedule visit':'Book a service','<div class="stack"><div class="row service-info">'+photo(img,'portrait')+'<div class="mini"><b>'+esc(service)+'</b><span class="gold">$'+price+' · '+mins+' min</span></div></div><div class="row">'+photo(portrait,'avatar')+'<div>'+name+' · '+studio+'<br><small>'+area+' · Houston, TX</small></div></div>'+scheduleForm('s'+num,i,move)+'</div>');times();
 if(!move&&location.hash==='#services/'+num+'/'+referral(num)){
  const field=$('input[name="referral"]',panel);
  field.value=referral(num);field.closest('details').open=true;
 }
}
let proposal=null;
function visitReview(form){
 const {provider:p,service:s,move}=form.dataset,i=+s,num=+p.slice(1),isTeacher=p.startsWith('t');
 const date=form.elements.date.value,time=form.elements.time.value,mins=isTeacher?60:categories[i][4];
 if(!available(p,date,time,mins,move))return times();
 const code=(form.elements.referral?.value||'').trim().toUpperCase(),first=!state.bookings.some(b=>b.provider===p&&b.client===workspaceClient()&&b.status!=='Cancelled');
 const endorsed=!!code&&(code===referral(num)||state.profiles.some(m=>m.status==='active'&&m.code===code));
 if(code&&!endorsed){const input=form.elements.referral;input.closest('details').open=true;input.setCustomValidity('Check the code or remove it to continue.');input.reportValidity();input.oninput=()=>input.setCustomValidity('');return}
 const service=isTeacher?teachers[num].topic+' lesson':categories[i][2],name=isTeacher?teachers[num].name:people[num][0];
 const cents=isTeacher?4000:Math.round(categories[i][3]*100);
 const discovery=first&&!endorsed&&!isTeacher,rate=discovery?25:termsFor(p).deposit;
 const deposit=Math.round(cents*rate/100);
 proposal={id:move||crypto.randomUUID(),provider:p,name,service,serviceId:i,client:workspaceClient(),date,time,mins,cents,deposit,first,code,discovery,status:'Confirmed',move};
 const canPay=move||balance('client')>=deposit;
 openPanel(move?'Review new time':'Review your visit','<div class="stack"><h3>'+esc(service)+'</h3><p>'+name+' · '+usDate(date)+' · '+time+' CT</p>'+
 (move?'<p>Your deposit carries over. Your original time stays reserved until you confirm.</p>':
 '<div class="sf-box mini"><div class="spread">Service total <b>'+cash(cents)+'</b></div><div class="spread">Due now · '+rate+'% <b class="gold">'+cash(deposit)+'</b></div><div class="spread">At your appointment <b>'+cash(cents-deposit)+'</b></div></div>'+
 '<p class="small">'+(discovery?'The first-visit deposit is credited toward your service and retained by Stylist Factory as a nonrefundable referral fee.':(endorsed?'Direct referral applied. ':'')+'This deposit goes to the professional. Cancel at least 24 hours in advance for a refund.')+'</p>'+
 '<div class="spread line"><b>Client test wallet</b><span>'+cash(balance('client'))+'</span></div>')+
 '<small>Private preview. No real payment or salon reservation.</small>'+
 (canPay?button(move?'Confirm new time':'Pay '+cash(deposit)+' & confirm','visit-confirm','cta'):button('Add test funds','wallet:client','cta'))+
 button('Change time','visit-edit','bare gold')+'</div>')
}
function reopenProposal(){
 if(!proposal)return;
 const {provider:p,move,serviceId:s}=proposal;
 if(move)return reschedule(move);
 if(p.startsWith('t'))teacher(+p.slice(1),'Schedule');else booking(s,+p.slice(1))
}
function credit(b){return b.provider[0]==='t'?'teacher'+b.provider.slice(1):'stylist'+b.provider.slice(1)}
function recordVisit(b,msg){
 state.inbox.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),title:msg,body:b.service+' with '+b.name+' · '+b.date+' · '+b.time+' CT'});
 state.inbox=state.inbox.slice(0,100)
}
async function confirmVisit(){
 const b=proposal;if(!b)return;
 if(!available(b.provider,b.date,b.time,b.mins,b.move))return reopenProposal();
 let current=b;
 if(b.move){
  const orig=state.bookings.find(x=>x.id===b.move&&x.status==='Confirmed');if(!orig)return;
  Object.assign(orig,{date:b.date,time:b.time});current=orig
 }else{
  if(!transfer('client',b.discovery?'platform':credit(b),b.deposit,'Deposit · '+b.service+' · '+b.name))return openWallet('client');
  state.bookings.unshift(b)
 }
 recordVisit(current,b.move?'Appointment rescheduled':'Appointment confirmed');proposal=null;
 if(!await persist())return;
 if(route==='activity')activity();
 openPanel(b.move?'Visit rescheduled':'Booking confirmed','<div class="stack"><div class="label">Test confirmation</div><h3>'+esc(current.service)+'</h3><p>'+esc(current.name)+' · '+usDate(b.date)+' at '+b.time+' CT</p><div class="sf-box mini"><div class="spread">Deposit paid <b>'+cash(current.deposit)+'</b></div><div class="spread">Remaining <b>'+cash(current.cents-current.deposit)+'</b></div></div><p>Saved to My activity. No real booking was sent.</p>'+button('My activity','nav:activity','cta')+button('View wallet','wallet:client','pill')+'</div>')
}
function reschedule(id){
 const b=state.bookings.find(x=>x.id===id);if(!b||b.status!=='Confirmed')return;
 if(b.provider[0]==='s')return booking(b.serviceId,+b.provider.slice(1),id);
 openPanel('Move lesson',scheduleForm(b.provider,b.serviceId,id));times()
}
function visitTimestamp(b){
 const [yr,mo,day]=b.date.split('-').map(Number);
 const trial=new Date(Date.UTC(yr,mo-1,day,12));
 const localH=+new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'2-digit',hourCycle:'h23'}).format(trial);
 const timestamp=Date.UTC(yr,mo-1,day,12-localH,minute(b.time));
 return timestamp
}
function refundable(b){
 return !b.discovery&&visitTimestamp(b)-Date.now()>=86400000
}
async function changeVisit(id,what,confirm){
 const b=state.bookings.find(x=>x.id===id);if(!b||b.status!=='Confirmed')return;
 const cancel=what==='cancel',refund=refundable(b),n=b.cents-b.deposit;
 if(!confirm)return openPanel(cancel?'Cancel visit?':'Complete appointment?','<div class="stack"><p>'+esc(b.service)+' · '+usDate(b.date)+' · '+b.time+'</p><p>'+(cancel?refund?'Your '+cash(b.deposit)+' deposit will return to your client wallet.':'Your '+cash(b.deposit)+' deposit will be retained. No additional fee will be charged.':'Simulate the end of the visit and transfer '+cash(n)+' from the client wallet to '+esc(b.name)+'.')+'</p>'+button(cancel?'Cancel visit':'Settle & complete','settle:'+id+':'+what,'cta')+button('Keep booking','close','bare gold')+'</div>');
 if(cancel){
  if(refund&&!transfer(credit(b),'client',b.deposit,'Deposit refund · '+b.name))return openPanel('Refund unavailable','<p>Insufficient funds in the provider wallet. Your booking has not changed.</p>');
  b.status='Cancelled';b.refunded=refund
 }else{
  if(n&&!transfer('client',credit(b),n,'Final balance · '+b.name))return openWallet('client');
  b.status='Completed'
 }
 recordVisit(b,'Visit '+b.status.toLowerCase());
 if(await persist()){panel.close();activity();notify('Visit '+b.status.toLowerCase())}
}
function visitCard(b){
 const open=b.status==='Confirmed';
 return '<article class="sf-box stack"><div class="spread wrap"><b>'+esc(b.service)+' · '+esc(b.name)+'</b><span class="gold">'+esc(b.status)+'</span></div><p>'+usDate(b.date)+' · '+esc(b.time)+' CT · '+b.mins+' min</p><small>'+(open?cash(b.deposit)+' paid · '+cash(b.cents-b.deposit)+' remaining':b.status==='Cancelled'?(b.refunded?'Deposit refunded':'Deposit retained'):'Paid in full · '+cash(b.cents))+'</small>'+(open?'<div class="row wrap">'+button('Add to calendar','calendar:'+b.id)+button('Reschedule','reschedule:'+b.id)+button('Complete visit','visit:'+b.id+':finish')+button('Cancel','visit:'+b.id+':cancel','bare gold')+'</div>':'')+'</article>'
}
function activity(){
 main.innerHTML='<section class="inner">'+heading('My activity','Visits &amp; <em>orders.</em>','Review test appointments, reschedule, or settle a completed service.')+'<div class="filters"><a href="#wallet" class="pill">Wallet</a><a href="#chairs" class="pill">Chairs</a><a href="#instructors" class="pill">Teaching</a>'+button('Scheduling rules','rules:0','pill')+'</div><div class="sf-split"><div class="stack"><h3>Appointments</h3>'+(state.bookings.map(visitCard).join('')||empty('Your bookings will appear here.','Find a stylist','nav:services'))+'</div><div class="stack"><h3>Orders</h3>'+ordersView()+'<h3>Updates</h3>'+[...state.inbox,...(state.school.alerts||[]).map(a=>({title:'School alert',body:a.message}))].slice(0,15).map(a=>'<article class="sf-box"><b>'+esc(a.title)+'</b><p>'+esc(a.body)+'</p></article>').join('')+'</div></div></section>'
}
function rules(i){
 const r=termsFor('s'+i);
 openPanel('Scheduling rules','<form id="rules" data-id="'+i+'" class="stack"><label class="mini">Professional'+select('whichPro',people.map(p=>p[0]),people[i][0],'Professional')+'</label><div class="sf-rowgrid">'+[['open','Open hour',6,19],['close','Close hour',7,22],['limit','Daily limit',1,24],['deposit','Repeat deposit %',1,100]].map(([k,label,min,max])=>'<label class="mini">'+label+'<input class="field" type="number" min="'+min+'" max="'+max+'" name="'+k+'" value="'+r[k]+'" required></label>').join('')+'</div><label class="mini">Slot spacing'+select('spacing',['30 minutes','60 minutes'],r.interval+' minutes','Slot spacing')+'</label><small>Houston time on a 24-hour clock. Changes affect future bookings. First visits without a referral use a 25% deposit.</small><button class="cta">Save hours and limits</button></form>')
}
async function applyRules(f){
 const v=Object.fromEntries(new FormData(f));
 if(+v.close<=+v.open){return f.elements.close.setCustomValidity('Choose a later closing time.'),f.elements.close.reportValidity(),f.elements.close.oninput=()=>f.elements.close.setCustomValidity('')}
 state.rules['s'+f.dataset.id]={open:+v.open,close:+v.close,limit:+v.limit,deposit:+v.deposit,interval:parseInt($('#spacing').value)};
 if(await persist()){panel.close();notify('Availability updated')}
}


function calendarText(b){
 const iso=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
 const safe=s=>String(s).replaceAll('\\','\\\\').replace(/[\r\n]+/g,' ').replace(/[,;]/g,m=>'\\'+m);
 const time=visitTimestamp(b);
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Stylist Factory//Private Preview//EN','BEGIN:VEVENT',
 'UID:'+safe(b.id)+'@preview.stylistfactory.com','DTSTAMP:'+iso(Date.now()),
 'DTSTART:'+iso(time),'DTEND:'+iso(time+b.mins*60000),
 'SUMMARY:[Test] '+safe(b.service)+' with '+safe(b.name),
 'DESCRIPTION:Preview only. No salon appointment has been sent.',
 'STATUS:TENTATIVE','TRANSP:TRANSPARENT','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}
function saveCalendar(id){
 const b=state.bookings.find(x=>x.id===id&&x.status==='Confirmed');if(!b)return;
 const url=URL.createObjectURL(new Blob([calendarText(b)],{type:'text/calendar;charset=utf-8'}));
 const a=document.createElement('a');
 a.href=url;a.download='Stylist-Factory-test-'+b.date+'.ics';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
