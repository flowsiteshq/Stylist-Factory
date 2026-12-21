/* Optional billing preview. Identity, role and approval come from the signed-in account. */
(() => {
  'use strict';
  const tiers = {
    Basic: {
      monthly: 0, annual: 0, art: 'sf-liner', who: 'For clients and new artists',
      features: ['Book appointments', 'Save looks on StylNet', 'Track your visits and orders']
    },
    Professional: {
      monthly: 2999, annual: 32391, art: 'sf-salon', who: 'For independent stylists and barbers',
      features: ['Everything in Basic', 'Show your work on StylNet', 'Book a salon chair or booth']
    },
    Elite: {
      monthly: 9999, annual: 107989, art: 'sf-learn', who: 'For salons, educators and schools',
      features: ['Everything in Professional', 'List salon space for rent', 'Find substitute instructors']
    }
  };
  const roles = {
    Professional: {label:'Beauty professional', photo:'pro1', wallet:'pro'},
    Salon: {label:'Salon owner', photo:'pro3', wallet:'salon'},
    School: {label:'Beauty school', photo:'training', wallet:'school'},
    Instructor: {label:'Instructor', photo:'teacher1', wallet:'pro'},
    Mentor: {label:'Mentor', photo:'teacher2', wallet:'pro'},
    Apprentice: {label:'Student / apprentice', photo:'training', wallet:'pro'},
    Seller: {label:'Seller', photo:'serum1', wallet:'pro'}
  };
  const pricing = Object.keys(tiers);
  const signup = {Basic:'Client',Professional:'Professional',Elite:'Salon'};
  const billingFields = ['plan','cycle','paidBefore','trialLeft','next','lastPaid','periodStart','through','freeMonths'];
  // A saved preview must never establish a session or change its permissions.
  function activeMember(){
    const user=window.sfUser, m=state.member;
    if (!user?.id || user.status!=='active' || !Object.hasOwn(roles,user.role) ||
        m?.id!==user.id || m.role!==user.role || m.status!=='active')return null;
    return m;
  }
  function billing(m){
    const plan=Object.fromEntries(billingFields.filter(k=>m[k]!==undefined).map(k=>[k,m[k]]));
    if(plan.next)plan.next={plan:plan.next.plan,cycle:plan.next.cycle};
    return plan;
  }
  const usd = cents => amount(cents/100);
  const cycleName = c => c==='annual'?'Annual':'Monthly';
  const choice = (k,label,active) => '<button type="button" class="pill'+(active?' active':'')+'" aria-pressed="'+active+'" data-do="mem-cycle:'+k+'">'+label+'</button>';
  const btn = (label,action,cls='pill') => button(label,'mem-'+action,cls);
  const a = (label,path,cls='pill') => '<a class="'+cls+'" href="#'+path+'">'+label+'</a>';
  const row = (k,v) => '<div class="spread mem-row"><span>'+k+'</span><b>'+esc(v)+'</b></div>';
  const date = s => new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  function endOfCycle(start,cycle) {
    const d = new Date(start+'T12:00:00Z'), n=d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth()+(cycle==='annual'?12:1));
    const last = new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
    d.setUTCDate(Math.min(n,last));
    return d.toISOString().slice(0,10);
  }
  async function savePlan(m,message){
    const current=activeMember();
    if(!current || current.id!==m.id)return navigate('account');
    state.planPreview=billing(m);
    Object.assign(current,state.planPreview);
    if(!await persist())return;
    navigate('membership');
    notify(message);
  }
  function planAction(plan){
    const user=window.sfUser, m=activeMember();
    const style=plan==='Professional'?'cta full':'pill full';
    if(!user)return a('Choose '+plan,'register/'+signup[plan],style);
    if(user.status!=='active')return a('Review pending','account','pill full');
    if(!m){
      if(plan==='Basic')return a('My account','account','pill full');
      if(user.profiles?.some(p=>p.role===signup[plan]))return a('View my roles','account',style);
      return a('Add '+(plan==='Elite'?'a salon':'a professional')+' role','account/add/'+signup[plan],style);
    }
    if(m.plan===plan&&(plan==='Basic'||m.cycle===cycle)){
      return plan==='Basic'?a('My account','account','pill full'):btn('Preview next period','renew',style);
    }
    return btn((m.plan==='Basic'?'Preview ':'Change to ')+plan,'choose:'+plan,style);
  }
  function currentPlan(m){
    if(!m)return '';
    const paid=m.plan!=='Basic';
    return '<section class="mem-links mem-box mem-license stack"><div class="label">Billing preview</div><h2>'+esc(m.plan)+'</h2>'+
      (paid?'<div class="mini">'+row('Billing',cycleName(m.cycle))+row('Paid with test funds',usd(m.lastPaid||0))+row('Paid through',date(m.through))+
        (m.next?row('Next plan',m.next.plan==='Basic'?'Basic · no renewal':m.next.plan+' · '+cycleName(m.next.cycle)):
        row('Next period',usd(quote(m,m.plan,m.cycle,m.through).total)))+'</div>'+
        (m.next?'<p>Change scheduled for '+date(m.through)+'.</p>':'')+
        '<small>Nothing renews automatically. Advance the preview to see your next billing period.</small>':'<p>Free membership. Choose a paid plan above to try a billing period with test funds.</p>')+
      (m.freeMonths?row('Free months available',m.freeMonths):'')+
      '<div class="row wrap">'+btn('Open test wallet','wallet')+
      (paid?(m.next?btn('Undo change','undo'):btn('Cancel preview','cancel','bare gold'))+
         btn('Preview next period','renew','bare gold'):'')+'</div></section>';
  }
  function membership(){
    checkout=null;
    const user=window.sfUser;
    const info=!user?'Clients book for free. You can preview paid plans after your role is approved.':
      user.status!=='active'?'Your application is awaiting review. You can compare plans now and try billing after approval.':
      user.role==='Client'?'Your client profile includes Basic for free. Add or switch to an approved role to preview a paid plan.':
      'Compare plans and try the billing preview with test funds.';
    main.innerHTML='<section class="inner mem">'+heading('Membership','Choose your <em>membership.</em>',info)+
      '<div class="mem-plans-head spread wrap"><div class="mem-toggle row" role="group" aria-label="Billing period">'+
      choice('monthly','Monthly',cycle==='monthly')+choice('annual','Annual',cycle==='annual')+'</div>'+
      '<small>'+(cycle==='monthly'?'New paid members start at $10 a month for three months.':'Annual rates include the 10% discount.')+'</small></div>'+
      '<div class="mem-grid">'+pricing.map(plan=>{
        const t=tiers[plan];
        const price=plan==='Basic'?'Free':usd(t[cycle])+'<small> / '+(cycle==='annual'?'year':'month')+'</small>';
        return '<article class="mem-tier"><div class="mem-photo">'+photo(t.art)+'<h2>'+plan+'</h2></div><div class="mem-body stack"><div class="mini"><p>'+t.who+'</p><div class="mem-price">'+price+'</div></div>'+
          '<ul>'+t.features.map(f=>'<li>'+f+'</li>').join('')+'</ul>'+planAction(plan)+'</div></article>';
      }).join('')+'</div>'+currentPlan(activeMember())+
      '<div class="mem-bottom spread wrap"><p>Billing is a preview. No card is charged and nothing renews automatically.</p>'+
      (user?a('My account','account'):a('Already a member? Sign in','signin'))+'</div></section>';
  }
  function homeIdentity(m){
    const role=roles[m.role];
    return '<div class="mem-id row">'+photo(role.photo,'portrait')+'<div class="mini"><h3>'+esc(m.name)+'</h3><span class="gold">'+role.label+'</span></div></div>';
  }
  // First-time monthly members have three discounted cycles. A paid period is never
  // charged twice. Existing paid plans change at the next simulated renewal.
  function trialEligible(m,cycle){
    return cycle==='monthly'&&(!m.paidBefore||(m.plan!=='Basic'&&m.cycle==='monthly'&&m.trialLeft>0));
  }
  function chairDiscount(m,cycle,start){
    if(m.role!=='Salon'||m.status!=='active'||cycle!=='monthly')return false;
    const monthEnd=new Date(start+'T12:00:00Z');
    monthEnd.setUTCMonth(monthEnd.getUTCMonth()+1,0);
    return (state.chairs||[]).some(c=>c.deal&&!c.paused&&c.first<=monthEnd.toISOString().slice(0,10)&&c.last>=start&&c.memberId===m.id);
  }
  function quote(m,plan,cycle,start,renewing=true){
    // A credit extends access by a calendar month, even on annual plans.
    // It leaves the paid plan, regular billing cadence and intro payments intact.
    if(renewing&&plan!=='Basic'&&m.freeMonths>0)return {free:true,total:0};
    const intro=plan!=='Basic'&&trialEligible(m,cycle);
    const base=intro?1000:tiers[plan][cycle];
    const credit=chairDiscount(m,cycle,start)?Math.round(base/10):0;
    return {intro,base,credit,total:base-credit};
  }
  function confirmPlan(m,plan,cadence,mode='activate'){
    if(!pricing.includes(plan)||!['monthly','annual'].includes(cadence))return;
    const start=mode==='renew'?m.through:(m.periodStart>dateKey()?m.periodStart:dateKey());
    const scheduled=mode==='later';
    const billFrom=scheduled?m.through:start;
    const charged=quote(m,plan,cadence,billFrom,scheduled||mode==='renew');
    const key=roles[m.role].wallet, funds=balance(key);
    const canPay=scheduled||funds>=charged.total;
    let label=scheduled?'Schedule change':charged.total?'Confirm · '+usd(charged.total):'Activate Basic';
    if(scheduled&&plan==='Basic')label='Cancel at period end';
    if(!scheduled&&charged.free)label='Use one free month';
    checkout={id:m.id,previous:JSON.stringify(billing(m)),plan,cadence,mode,start,charged};
    const hint=mode==='renew'?'This advances the membership by one test period.':scheduled?
      'Your current benefits continue through this period. There is no refund or payment today.':'Your billing preview starts when you confirm.';
    const title=scheduled?(plan==='Basic'?'Cancel preview':'Change preview'):mode==='renew'?'Next test period':'Preview membership';
    openPanel(title,'<div class="mem stack">'+homeIdentity(m)+'<p>'+hint+'</p><div class="mini">'+
      row('Plan',plan)+(plan!=='Basic'?row('Billing',cycleName(cadence)):'')+row('Effective',date(billFrom))+
      (charged.free?row('Referral reward','One free month')+row('Next billing date',date(endOfCycle(billFrom,'monthly'))):'')+
      (charged.intro?row('Introductory rate',usd(charged.base)+' / month')+row('Regular rate',usd(tiers[plan].monthly)+' / month'):'')+
      (charged.credit?row('Chair program credit','−'+usd(charged.credit)):'')+
      (charged.total?row('Test wallet balance',usd(funds)):'')+row(scheduled?'Next period':'Due now',usd(charged.total))+'</div>'+
      (charged.intro?'<small>The first three monthly payments are $10 each, then the regular rate applies. Returning members pay full price after cancellation.</small>':'')+
      '<small>Preview only. All amounts use test funds. Paid periods are nonrefundable. No automatic charges.</small>'+
      (canPay?btn(label,'pay','cta'):'<p>Add test funds to cover this period.</p>'+btn('Open wallet','funds','cta'))+
      btn('Go back','back','bare gold')+'</div>');
  }
  async function applyPlan(){
    if(!checkout)return;
    const {id,previous,plan,cadence,mode,start,charged}=checkout;
    checkout=null;
    const m=activeMember();
    if(!m||m.id!==id||JSON.stringify(billing(m))!==previous)return navigate('membership');
    if(mode==='later'){
      return savePlan({...m,next:{plan,cycle:cadence}},plan==='Basic'?'Cancellation scheduled':'Plan change scheduled');
    }
    if(charged.free){
      if(!m.freeMonths||m.through!==start)return navigate('membership');
      return savePlan({...m,plan,cycle:cadence,freeMonths:m.freeMonths-1,lastPaid:0,next:null,
        periodStart:start,through:endOfCycle(start,'monthly')},'One free month applied');
    }
    if(charged.total&&!transfer(roles[m.role].wallet,'platform',charged.total,
      'Membership preview · '+plan+' · '+cycleName(cadence)+' · '+start)){
      confirmPlan(m,plan,cadence,mode);return;
    }
    const left=charged.intro?(m.paidBefore?m.trialLeft:3)-1:0;
    return savePlan({...m,plan,cycle:cadence,paidBefore:Boolean(m.paidBefore||charged.total),
      trialLeft:left,next:null,lastPaid:charged.total,periodStart:start,
      through:plan==='Basic'?null:endOfCycle(start,cadence)},plan+' preview active');
  }
  let cycle='monthly',checkout=null,busy=false;
  async function guarded(fn){
    if(busy)return;
    busy=true;
    try{await fn()}finally{busy=false}
  }
  document.addEventListener('click',e=>{
    const control=e.target.closest('[data-do^="mem-"]');
    if(!control||busy)return;
    const [action,value]=control.dataset.do.slice(4).split(':');
    if(action==='cycle'&&['monthly','annual'].includes(value)){cycle=value;membership();return}
    if(action==='back'){navigate('membership');return}
    const m=activeMember();
    if(!m){checkout=null;return}
    const paid=m.plan!=='Basic';
    switch(action){
      case 'choose':
        if(pricing.includes(value)&&!(m.plan===value&&(!paid||m.cycle===cycle))){
          confirmPlan(m,value,cycle,paid?'later':'activate');
        }
        break;
      case 'pay':guarded(applyPlan);break;
      case 'cancel':if(paid)confirmPlan(m,'Basic','monthly','later');break;
      case 'renew':if(paid)confirmPlan(m,m.next?.plan||m.plan,m.next?.cycle||m.cycle,'renew');break;
      case 'undo':if(m.next)guarded(()=>savePlan({...m,next:null},'Plan change removed'));break;
      case 'wallet':openWallet(roles[m.role].wallet);break;
      case 'funds':if(checkout?.id===m.id)openWallet(roles[m.role].wallet);break;
    }
  });
  window.membership=membership;
})();

