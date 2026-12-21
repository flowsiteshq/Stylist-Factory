'use strict';
// Owner-only practice space. Each view shows the alerts and actions of one sample role.
const schoolBoard = (() => {
  const licenses = ['Cosmetology', 'Barbering', 'Nail technology'];
  const qualified = [[0], [1], [2, 0]];
  const roster = () => teachers.map(t => t.name);
  const account = i => 'teacher' + i;
  const schoolName = () => (state.member?.role === 'School' && state.member?.status === 'active' && state.member.name) || state.school.name || 'Bayou Beauty Academy';
  const place = () => state.school.location || 'Midtown, Houston, TX';
  const dollars = n => amount(n / 100);
  const timestamp = () => new Date().toISOString();
  const safeID = id => /^[a-zA-Z0-9_-]+$/.test(id);
  const isEligible = (j, i) => qualified[i]?.includes(licenses.indexOf(j.license));
  const jobById = id => state.jobs.find(j => j.id === id);
  const alertLog = () => state.school.alerts || [];
  const canView = (j,i) => j.teacher === i || (j.status === 'Open' && isEligible(j,i));
  const profiles = ['Directory','Schools','Instructors'];
  let mode = 0, actor = 0, filter = 'All statuses', byDate = '', byTeacher = 'All instructors';
  let pending = false;
  const clockFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  });
  function nowInHouston() {
    const t = Object.fromEntries(clockFormatter.formatToParts(new Date()).map(p => [p.type,p.value]));
    return t.year + '-' + t.month + '-' + t.day + 'T' + t.hour + ':' + t.minute;
  }
  const displayDay = day => new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
  function minutes(t) {
    const match = String(t).match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if(!match) return NaN;
    const hour = match[3] ? +match[1] % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0) : +match[1];
    return hour*60 + Number(match[2]);
  }
  function prettyTime(t) {
    const m = minutes(t), h = Math.floor(m / 60);
    return (h%12 || 12)+':'+String(m%60).padStart(2,'0') + (h < 12 ? ' AM' : ' PM');
  }
  const when = j => displayDay(j.date) + ' · ' + prettyTime(j.start) + ' – ' + prettyTime(j.end) + ' CT';
  const expired = j => j.status === 'Open' && j.date + 'T' + j.start <= nowInHouston();
  const status = j => expired(j) ? 'Expired' : j.status;
  const overlap = (a, b, c, d) => a < d && c < b;
  function busy(index, day, time, duration = 60) {
    const start = minutes(time), finish = start + Number(duration);
    return state.jobs.some(j => j.date === day && j.teacher === index && ['Accepted','Completed'].includes(j.status)
      && overlap(start,finish,minutes(j.start),minutes(j.end)));
  }
  function conflict(j, i) {
    const start = minutes(j.start), finish = minutes(j.end);
    return busy(i,j.date,j.start,finish-start) || (state.bookings||[]).some(b => {
      if (b.date !== j.date || (b.id !== 't'+i && b.name !== teachers[i].name) || /^cancel/i.test(b.status||'')) return false;
      const from = minutes(b.time);
      return overlap(start,finish,from,from + Number(b.mins || b.minutes || b.duration || 60));
    });
  }
  function addAlert(to,j,message) {
    const entry = {to,jobId:j.id,at:timestamp(),course:j.course,message};
    state.school.alerts = [entry, ...alertLog()].slice(0,150);
  }
  function candidates(j) {
    return teachers.map((_,i)=>i).filter(i => isEligible(j,i) && !conflict(j,i));
  }
  function announce(j) {
    const recipients = candidates(j);
    recipients.forEach(i => addAlert(account(i), j, 'New opening at '+j.school+' · '+when(j)));
    return recipients;
  }
  function listFilter(name,values,current,title) {
    return '<label class="mini"><small>'+title+'</small><div class="select"><select aria-label="'+title+'" data-school-filter="'+name+'">'+
      values.map(v => '<option'+(v===current?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select>'+icon('down')+'</div></label>';
  }
  function tabs() {
    return '<nav class="sf-school-tabs" aria-label="Instructor Factory views">'+profiles.map((label,i)=>
      '<button class="pill'+(mode===i?' active':'')+'" type="button" aria-pressed="'+(mode===i)+'" data-do="school-mode:'+i+'">'+label+'</button>'
    ).join('')+'</nav>';
  }
  function inbox(key) {
    const notices=alertLog().filter(a => a.to === key);
    return '<details class="sf-inbox"'+(notices.length?' open':'')+'><summary>In-app alerts · '+notices.length+'</summary>'+
      (notices.length?notices.slice(0,4).map(a => '<div class="sf-news"><span><b>'+esc(a.course)+'</b> · '+esc(a.message)+'</span><small>'+
        esc(new Date(a.at).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+' CT</small></div>').join(''):
        '<p>No alerts yet. A matching post or status change will appear here.</p>')+'</details>';
  }
  function filters() {
    return '<div class="sf-school-filters">'+listFilter('status',['All statuses','Open','Accepted','Completed','Cancelled','Expired'],filter,'Status')+
      (mode===1?listFilter('who',['All instructors',...roster()],byTeacher,'Instructor'):'')+
      '<label class="mini"><small>Class date</small><input class="field" type="date" aria-label="Class date" data-school-filter="date" value="'+esc(byDate)+'"></label>'+
      button('Reset','school-clear','bare gold small')+'</div>';
  }
  function previewAction(j) {
    const id = j.id;
    if (mode===1) {
      if(j.status==='Accepted') return button('Confirm completion','school-review:complete:'+id,'cta')+button('Cancel class','school-review:cancel:'+id,'bare gold');
      if(status(j)==='Open') {
        const ids = candidates(j);
        return (ids.length?button('View instructor inbox','school-inbox:'+ids[0]):'<small>No free instructors for this time.</small>')+button('Withdraw','school-review:cancel:'+id,'bare gold');
      }
      if(j.status==='Completed') return button('View payment','school-wallet:school','pill');
    } else {
      if (status(j)==='Open') {
        if (conflict(j,actor)) return '<small>Overlaps a class or lesson on your calendar.</small>';
        if (balance('school') < j.cents) return '<small>Waiting for the school to add funds.</small>';
        return button('Accept job','school-review:accept:'+id,'cta');
      }
      if(j.status==='Accepted')return button('Release shift','school-review:release:'+id);
      if(j.status==='Completed')return button('View earnings','school-wallet:'+account(actor));
    }
    return '';
  }
  function renderJobs() {
    const el = $('#sf-job-list');
    if(!el)return;
    const matches = state.jobs.filter(j => safeID(j.id) && (mode===1 || canView(j,actor)) &&
      (filter==='All statuses'||status(j)===filter) && (!byDate||j.date===byDate) &&
      (byTeacher==='All instructors'||teachers[j.teacher]?.name===byTeacher));
    if(!matches.length){
      const filtered = filter!=='All statuses' || byDate || byTeacher!=='All instructors';
      el.innerHTML=filtered ? empty('No classes match those filters.','Reset filters','school-clear') :
        (mode===1 ? empty('Post an opening to find a substitute for your next class.') :
        empty('There are no matching classes for this instructor. Post a class from the school view to try a booking.','School view','school-mode:1'));
      return;
    }
    el.innerHTML=matches.map(j=>{
      const t=teachers[j.teacher], action=previewAction(j);
      const detail = j.status==='Completed'?'Paid to '+t.name : j.status==='Accepted'?'Confirmed with '+t.name+' · Funds held' :
        j.status==='Cancelled'?'Withdrawn by school' : expired(j)?'Start time passed' : 'Awaiting acceptance';
      return '<article class="sf-assignment"><div class="mini">'+
        '<div class="sf-class-meta">'+esc(status(j))+' · '+esc(j.license)+'</div><h3>'+esc(j.course)+'</h3>'+
        '<span>'+esc(when(j))+'</span><p>'+esc(j.school)+' · '+esc(j.location)+'</p>'+
        (j.notes?'<p>'+esc(j.notes)+'</p>':'')+
        '<div class="row sf-match">'+(t?photo(t.photo,'avatar'):'')+'<small>'+esc(detail)+'</small></div></div>'+
        '<div class="sf-class-action"><b>'+dollars(j.cents)+'</b><small>Per class</small>'+action+'</div></article>';
    }).join('');
  }
  function board() {
    const admin=mode===1, who=admin?'school':account(actor);
    return '<div class="sf-school-board">'+
      '<div class="sf-school-top"><div class="mini">'+
      (admin ? '<h2>'+esc(schoolName())+'</h2><p>'+esc(place())+'</p>' :
        '<h2>Instructor inbox</h2><p>Open classes match the selected sample instructor’s license.</p>')+'</div>'+
      '<div class="row wrap">'+(window.sfUser?button('Wallet · '+dollars(balance(who)),'school-wallet:'+who,'pill'):'')+
      (admin ? button(icon('plus')+'Post an opening','school-post','cta'):'')+'</div></div>'+
      (admin ? '' : '<div class="sf-faculty">'+teachers.map((teacher,i)=>{
        const count=state.jobs.filter(j=>status(j)==='Open'&&isEligible(j,i)&&!conflict(j,i)).length;
        return '<button type="button" aria-pressed="'+(actor===i)+'" data-do="school-inbox:'+i+'">'+photo(teacher.photo,'avatar')+
          '<span><b>'+esc(teacher.name)+'</b><small>'+qualified[i].map(n=>licenses[n]).join(', ')+' · '+count+' open</small></span></button>';
      }).join('')+'</div>')+
      (window.sfUser?inbox(who):'')+'<div class="sf-school-top"><h3>'+(admin?'Class history':'Available classes & history')+'</h3>'+filters()+'</div>'+
      '<div id="sf-job-list" aria-live="polite"></div>'+
      '<small>Practice workspace · Alerts stay in the app. Wallet amounts represent sample funds.</small></div>';
  }
  // Only the current private practice workspace is available to this directory.
  function campusList(){
    const campuses=new Map();
    const add=(name,location,job)=>{
      const key=JSON.stringify([name,location]);
      if(!campuses.has(key))campuses.set(key,{name,location,jobs:[]});
      if(job)campuses.get(key).jobs.push(job);
    };
    add(schoolName(),place());
    for(const j of state.jobs)if(status(j)==='Open')add(j.school,j.location,j);
    return '<section class="stack sf-campus"><h2>Schools</h2><label class="mini">Search schools or openings<input class="field" type="search" id="sf-campus-query" placeholder="School, area or subject"></label>'+
      [...campuses.values()].sort((a,b)=>b.jobs.length-a.jobs.length).map(({name,location,jobs})=>
      '<details class="sf-box"><summary>'+esc(name)+' · '+esc(location)+' · '+jobs.length+' open</summary>'+
      '<a class="gold" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(location)+'" target="_blank" rel="noopener noreferrer">View area on map</a>'+
      jobs.map(j=>'<p>'+esc(j.course)+' · '+esc(when(j))+' · '+esc(j.license)+'</p>').join('')+
      (jobs.length?button(window.sfUser?'View instructor inbox':'Sign in to accept',window.sfUser?'school-mode:2':'nav:signin','pill'):'<p>No open classes in this practice workspace.</p>')+
      '</details>').join('')+'<p hidden id="sf-no-campus">No matching schools.</p></section>';
  }
  document.addEventListener('input',e=>{
    if(e.target.id!=='sf-campus-query')return;
    const cards=Array.from(main.querySelectorAll('.sf-campus details'));
    cards.forEach(card=>card.hidden=!card.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()));
    $('#sf-no-campus').hidden=cards.some(card=>!card.hidden);
  });
  function directory(){
    const cards=teachers.map((t,i)=>({t,i})).sort((a,b)=>b.t.rating-a.t.rating).map(({t,i})=>
      '<article class="edu">'+button('<span class="frame">'+photo(t.photo)+'<span class="overlay caption">'+rate(t.rating)+'</span></span><span class="tilelabel">'+esc(t.name)+'</span>'+sampleSeal()+'<p>Houston, TX · '+qualified[i].map(k=>licenses[k]).join(', ')+'</p><p>'+esc(t.intro)+'</p>','teacher:'+i,'full textleft')+'</article>');
    if(mode===0)cards.splice(1,0,'<article class="edu">'+button('<span class="frame">'+photo('sf-salon')+'<span class="overlay caption">School</span></span><span class="tilelabel">'+esc(schoolName())+'</span><p>'+esc(place())+'</p><p class="gold">View school and openings</p>','school-mode:1','full textleft')+'</article>');
    main.innerHTML='<section class="inner sf-academy">'+heading('Schools &amp; instructors',mode===0?'Learn from a <em>pro.</em>':mode===1?'Find a <em>school.</em>':'Meet your <em>instructor.</em>',
      mode===0?'Explore schools, meet local instructors and find your next class.':mode===1?'Post an opening and alert qualified instructors.':'Browse instructors by specialty and read student reviews.')+
      '<div class="spread wrap">'+tabs()+''+(!window.sfUser?'<a class="pill" href="#membership">Create an account</a>':'')+'</div>'+
      (mode===1?campusList():'<div class="faculty">'+cards.join('')+'</div>')+
      (mode===0?campusList():'')+
      '<div class="sf-school-top sf-school-call"><div class="mini"><h3>Need classroom coverage?</h3><p>Post an opening and alert qualified instructors.</p></div>'+(window.sfUser?button('Post an opening','school-post','cta'):'<a class="cta" href="#signin">Sign in to post</a>')+'</div></section>';
  }

  function page() {
    if(!window.sfUser||mode===0)return directory();
    main.innerHTML='<section class="inner sf-academy">'+
      heading('Stylist Instructor Factory',mode===0?'Learn from a <em>pro.</em>':mode===1?'Find a <em>substitute.</em>':'Teach a <em>class.</em>',
        mode===0?'Browse mentors, post an opening for a school or pick up a class as an instructor.':
        mode===1?'Post an opening and alert qualified instructors.':'Check your license matches and accept a shift that fits your schedule.')+
      tabs()+(!window.sfUser?'<a class="pill" href="#membership">Create an account</a>':'')+(mode===0?'<div class="sectionlead">'+educators()+campusList()+'</div><div class="sf-school-top sf-school-call"><div class="mini"><h3>Need classroom coverage?</h3><p>Post a date, subject and rate. Qualified substitutes can accept the job from their inbox.</p></div>'+
        button(icon('cal')+'Post an opening','school-post','cta')+'</div>':mode===1&&window.sfUser?.role!=='School'?campusList():board())+'</section>';
    if(mode!==0)renderJobs();
  }
  function switchView(next, person=actor) {
    if(panel.open)panel.close();
    mode=next; actor=person;filter='All statuses';byTeacher='All instructors';byDate='';
    if(route!=='instructors')return navigate('instructors');
    page();
    window.scrollTo(0,0);
  }
  function newOpening(i) {
    const person = teachers[i];
    const license = person ? licenses[qualified[i][0]] : licenses[0];
    openPanel('Post a substitute opening',
      '<form id="sf-post-job" class="stack sf-opening">'+
      '<label class="mini">School name<input class="field" name="school" required maxlength="90" value="'+esc(schoolName())+'"></label>'+
      '<label class="mini">Campus location<input class="field" name="location" required maxlength="100" value="'+esc(place())+'"></label>'+
      '<label class="mini">Course or subject<input class="field" name="course" maxlength="85" required placeholder="e.g. Protective styling" value="'+esc(person?.topic||'')+'"></label>'+
      '<div class="sf-opening-pair"><label class="mini">Required license<div class="select"><select name="license">'+licenses.map(v=>'<option'+(v===license?' selected':'')+'>'+v+'</option>').join('')+'</select>'+icon('down')+'</div></label>'+
      '<label class="mini">Class date<input class="field" type="date" name="classDay" min="'+nowInHouston().slice(0,10)+'" max="'+dateKey(365)+'" value="'+dateKey(2)+'" required></label></div>'+
      '<div class="sf-opening-pair"><label class="mini">Start · Houston<input class="field" name="start" type="time" value="09:00" required></label>'+
      '<label class="mini">End · Houston<input class="field" name="end" type="time" value="13:00" required></label></div>'+
      '<label class="mini">Pay per class ($)<input class="field" type="number" name="rate" min="1" max="10000" step="0.01" value="120" required></label>'+
      '<label class="mini">Class notes (optional)<textarea class="field" name="notes" placeholder="Room, class level and materials" maxlength="400" rows="2"></textarea></label>'+
      '<small>School wallet · '+dollars(balance('school'))+' in practice funds. Pay is held when a substitute accepts and released when the school confirms completion. Matching instructors receive in-app alerts only.</small>'+
      '<p id="sf-post-error" class="gold" role="alert" hidden></p><button class="cta">Post opening</button></form>');
  }
  function postError(message) {
    $('#sf-post-error').hidden=false; $('#sf-post-error').textContent=message;
    $('#sf-post-error').scrollIntoView({block:'nearest'});
  }
  async function create(form) {
    const f = Object.fromEntries(new FormData(form));
    const j = {id:crypto.randomUUID(), school:f.school.trim(), location:f.location.trim(), date:f.classDay,
      start:f.start, end:f.end, course:f.course.trim(), license:f.license, cents:Math.round(Number(f.rate)*100),
      notes:f.notes.trim(), status:'Open', teacher:null, created:timestamp()};
    if(!j.school || !j.location || !j.course || !licenses.includes(j.license))return postError('Enter the school, campus, course and license.');
    if(!Number.isSafeInteger(j.cents)||j.cents<100||j.cents>1000000)return postError('Enter a class payment from $1 to $10,000.');
    if(j.cents>balance('school'))return postError('The school wallet is short by '+dollars(j.cents-balance('school'))+'. Add practice funds or lower the rate.');
    if(!(j.date+'T'+j.start>nowInHouston()) || !(minutes(j.end)>minutes(j.start)))return postError('Choose a future class with an end time after the start time.');
    if(state.jobs.some(row=>row.school===j.school && row.course===j.course && row.date===j.date && row.start===j.start && row.status!=='Cancelled'))return postError('This opening is already on your schedule.');
    const ids = candidates(j);
    if(!ids.length)return postError('No qualified instructors are free at that time. Change the date or hours.');
    state.school.name=j.school; state.school.location=j.location;
    state.jobs.unshift(j);announce(j);
    if(!await persist())return;
    switchView(1);
    openPanel('Opening posted','<div class="stack"><h3>'+esc(j.course)+'</h3><p>'+esc(when(j))+'</p>'+
      '<p>In-app alerts are ready for '+ids.map(i=>teachers[i].name).join(' and ')+'. Choose an instructor to see their inbox.</p>'+
      ids.map(i=>button(photo(teachers[i].photo,'avatar')+esc(teachers[i].name)+'’s inbox','school-inbox:'+i,'pill')).join('')+
      button('View school dashboard','school-mode:1','bare gold')+'</div>');
  }
  function validAction(j,action) {
    if(!j || !safeID(j.id))return false;
    if(mode===1)return action==='complete'?j.status==='Accepted':action==='cancel'&&['Open','Accepted'].includes(status(j));
    if(mode!==2)return false;
    if(action==='accept')return status(j)==='Open' && isEligible(j,actor)&&!conflict(j,actor);
    return action==='release' && j.status==='Accepted' && j.teacher===actor && j.date+'T'+j.start>nowInHouston();
  }
  function review(action,id) {
    const j=jobById(id);
    if(!validAction(j,action))return openPanel('Unavailable','<p>This shift has already started, changed or conflicts with a booking. Check the current schedule.</p>');
    const fee=dollars(j.cents);
    const details={
      accept:['Accept this class?', 'The school will get confirmation in the app. '+fee+' in sample funds will be held until the school confirms completion.', 'Confirm acceptance'],
      complete:['Confirm class completion?', 'This practice action marks the class complete and releases '+fee+' to '+teachers[j.teacher]?.name+'’s wallet, even if the class date is in the future.', 'Complete and release funds'],
      cancel:['Cancel this class?',j.status==='Accepted'?'Return '+fee+' to the school wallet and alert the instructor.':'Withdraw the opening from qualified instructors’ inboxes.', 'Cancel class'],
      release:['Release this shift?', 'The school will receive its held funds back and other qualified substitutes can claim the class. Releases under eight hours before class are flagged for review.', 'Release shift']
    }[action];
    openPanel(details[0],'<div class="stack"><h3>'+esc(j.course)+'</h3><p>'+esc(j.school)+' · '+esc(when(j))+'</p><p>'+esc(details[1])+'</p>'+
      button(details[2],'school-confirm:'+action+':'+id,'cta')+button('Go back','close','bare')+'</div>');
  }
  async function applyAction(action,id) {
    const j=jobById(id);
    if(!validAction(j,action))return review(action,id);
    const fail=()=>openPanel('Wallet update needed','<p>There are not enough practice funds for this change. Check the school wallet and try again.</p>');
    if(action==='accept'){
      if(!transfer('school','escrow',j.cents,'Class hold · '+j.course))return fail();
      j.status='Accepted';j.teacher=actor;j.accepted=timestamp();
      addAlert('school',j,teachers[actor].name+' accepted · '+when(j));
      addAlert(account(actor),j,'Confirmed · '+dollars(j.cents)+' held until completion.');
    } else if(action==='complete'){
      if(!transfer('escrow',account(j.teacher),j.cents,'Class earnings · '+j.course))return fail();
      j.status='Completed'; j.completed=timestamp();
      addAlert(account(j.teacher),j,'Class completed · '+dollars(j.cents)+' in practice funds received.');
      addAlert('school',j,'Completed · '+dollars(j.cents)+' released to '+teachers[j.teacher].name+'.');
    } else {
      const assigned=j.teacher;
      if(j.status==='Accepted'){
        if(!transfer('escrow','school',j.cents,'Class hold returned · '+j.course))return fail();
        addAlert(account(assigned),j,action==='release'?'Shift released.':'School cancelled the class.');
      } else {
        candidates(j).forEach(i=>addAlert(account(i),j,'School withdrew the opening.'));
      }
      if(action==='cancel'){
        j.status='Cancelled'; j.cancelled=timestamp();
        addAlert('school',j,'Class cancelled.'+(assigned!==null?' Payment hold returned.':''));
      } else {
        const notice=(Date.parse(j.date+'T'+j.start+'Z')-Date.parse(nowInHouston()+'Z'))/3600000;
        j.releases=[...(j.releases||[]),{teacher:actor,at:timestamp(),review:notice<8}];
        j.status='Open';j.teacher=null;delete j.accepted;
        addAlert('school',j,teachers[actor].name+' released the shift. Payment hold returned.'+(notice<8?' Flagged for review.':''));
        announce(j);
      }
    }
    if(!await persist())return;
    switchView(mode);
    if(action==='accept'){
      openPanel('Class confirmed','<div class="stack"><h3>'+esc(j.course)+'</h3><p>'+esc(teachers[actor].name)+' · '+esc(when(j))+'</p><p>The school has a confirmation alert. '+dollars(j.cents)+' is held in the practice wallet.</p>'+
        button('View school confirmation','school-mode:1','cta')+button('Instructor inbox','school-inbox:'+actor,'bare gold')+'</div>');
    }else if(action==='complete'){
      openPanel('Practice funds released','<div class="stack"><p>'+esc(teachers[j.teacher].name)+' received '+dollars(j.cents)+' for '+esc(j.course)+'.</p>'+
        button('View instructor wallet','school-wallet:'+account(j.teacher),'cta')+button('Back to school','school-mode:1','bare gold')+'</div>');
    }
  }
  async function guarded(el,fn){
    if(pending)return;
    pending=true;el.disabled=true;
    try{await fn()}finally{pending=false;el.disabled=false}
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-do^="school-"]');if(!el || pending)return;
    const [key,a,b]=el.dataset.do.split(':');
    if(['school-review','school-confirm'].includes(key)&&a==='accept'){
      if(!window.sfUser)return navigate('signin');
      if(window.sfUser.role!=='Instructor'||window.sfUser.status!=='active')
        return openPanel('Instructor approval required','<p>Switch to an approved instructor profile to accept a practice class. A free account is sufficient.</p>'+button('My roles','nav:account','cta'));
    }
    if(key==='school-mode')switchView(+a);
    else if(key==='school-inbox')switchView(2,+a);
    else if(key==='school-post')newOpening(Number(a));
    else if(key==='school-wallet')openWallet(a);
    else if(key==='school-clear')switchView(mode);
    else if(key==='school-review')review(a,b);
    else if(key==='school-confirm')guarded(el,()=>applyAction(a,b));
  });
  document.addEventListener('change',e=>{
    const key=e.target.dataset.schoolFilter;
    if(!key)return;
    if(key==='status')filter=e.target.value;
    if(key==='who')byTeacher=e.target.value;
    if(key==='date')byDate=e.target.value;
    renderJobs();
  });
  document.addEventListener('submit',e=>{
    if(e.target.id!=='sf-post-job')return;
    e.preventDefault();
    guarded(e.target.querySelector('button[type=submit],button:not([type])'),()=>create(e.target));
  });
  return {page,busy,newOpening,switchView};
})();
function instructors(){schoolBoard.page()}
function schoolJobForm(i){schoolBoard.newOpening(i)}
function schoolBusy(i,day,time,mins){return schoolBoard.busy(i,day,time,mins)}
