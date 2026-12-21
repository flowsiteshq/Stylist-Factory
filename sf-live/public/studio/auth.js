/* The server owns identity, membership status and review decisions. */
(() => {
  'use strict';
  const types = {
    Client: {label:'Client', title:'Find a stylist', path:'services', image:'braids'},
    Professional: {label:'Beauty professional', title:'Find a chair', path:'chairs', image:'barber', example:'Hair color or braiding'},
    Salon: {label:'Salon owner', title:'Manage chairs', path:'chairs', image:'extensions', example:'Barbershop or salon suites'},
    School: {label:'Beauty school', title:'Find an instructor', path:'instructors', image:'training', example:'Cosmetology or barbering'},
    Instructor: {label:'Instructor', title:'Explore teaching jobs', path:'instructors', image:'training', example:'Nail technology or cosmetology'},
    Mentor: {label:'Mentor', title:'Explore training', path:'instructors', image:'teacher1', example:'Salon leadership or color theory'},
    Apprentice: {label:'Student / apprentice', title:'Find an instructor', path:'instructors', image:'training', example:'Braiding or barbering'},
    Seller: {label:'Seller', title:'Explore STYLCART', path:'shop', image:'serum1', example:'Hair care products or tools'}
  };
  const pick = (k) => Object.hasOwn(types,k)?types[k]:types.Client;
  const profiles=user=>Array.isArray(user.profiles)&&user.profiles.length?user.profiles:[user];
  const remaining=user=>Object.keys(types).filter(role=>role!==user.role&&!profiles(user).some(p=>p.role===role));
  const canLink=user=>Boolean(user?.provider==='email'&&window.sfGoogleEnabled&&typeof window.sfGoogleButton==='function');
  const orgRole=role=>['School','Salon','Seller'].includes(role);
  const specialtyLabel=role=>role==='Apprentice'?'Area of study':role==='Seller'?'Product category':'Specialty';
  const roleNote=role=>(role==='Apprentice'?'Students and mentees can apply here. ':'')+'This role requires review before activation.';
  const safe = value => esc(value??'');
  const current = () => document.getElementById('main');
  const field = (id,title,control,hint='')=>'<div class="sfa-field"><label for="sf-'+id+'">'+title+'</label>'+control+
    (hint?'<small id="sf-'+id+'-help">'+hint+'</small>':'')+'</div>';
  const alert = '<div class="sfa-alert" role="alert" tabindex="-1" hidden></div>';
  const signout = '<button class="pill" type="button" data-sfa="logout">Sign out</button>';
  const mail = ()=>field('email','Email address','<input class="field" id="sf-email" type="email" name="email" autocomplete="username" maxlength="254" autocapitalize="none" spellcheck="false" inputmode="email" required>');
  const secret = (create,title='Password')=>field('password',title,
    '<div class="sfa-pass"><input class="field" type="password" id="sf-password" name="password" required autocomplete="'+(create?'new-password':'current-password')+'" '+
    (create?'minlength="12" maxlength="128" aria-describedby="sf-password-help"':'')+
    '><button type="button" data-sfa="reveal" aria-controls="sf-password" aria-label="Show password">Show</button></div>',
    create?'Use 12 to 128 characters. Spaces are welcome.':'');
  function roleField(role,options){
    return field('role','Role','<div class="select"><select id="sf-role" name="role">'+options.map(key=>
      '<option value="'+key+'"'+(key===role?' selected':'')+'>'+types[key].label+'</option>').join('')+'</select>'+icon('down')+'</div>');
  }
  function profileFields(data,editing=false,options=Object.keys(types)){
    const role=data.role||'Client';
    const org=orgRole(role);
    return '<div class="sfa-pair">'+(editing?'':roleField(role,options))+
      field('name',org?'Business name':'Display name','<input class="field" name="name" id="sf-name" value="'+safe(data.name)+'" autocomplete="'+(org?'organization':'name')+'" required minlength="2" maxlength="80">')+'</div>'+
      '<div class="sfa-special"'+(role==='Client'?' hidden':'')+'>'+
      field('specialty',specialtyLabel(role),'<input class="field" name="specialty" id="sf-specialty" maxlength="80" minlength="2" value="'+safe(data.specialty)+'" placeholder="'+safe(pick(role).example)+'" '+(role==='Client'?'disabled':'required')+'>')+
      (!editing?'<small>'+roleNote(role)+'</small>':'')+'</div>'+
      '<details class="sfa-more"'+(editing||data.area||data.bio?' open':'')+'><summary>Location and bio <span>Optional</span></summary>'+
      field('area','City or neighborhood','<input class="field" name="area" id="sf-area" maxlength="80" autocomplete="address-level2" value="'+safe(data.area)+'">')+
      field('bio','About you','<textarea class="field" name="bio" id="sf-bio" rows="3" maxlength="500" aria-describedby="sf-bio-help">'+safe(data.bio)+'</textarea>','Up to 500 characters.')+'</details>';
  }
  function report(scope,error) {
    const box=scope.querySelector('.sfa-alert');
    if(!scope.isConnected||!box)return;
    box.textContent=error?.message||'We couldn’t complete that request. Try again.';
    box.hidden=false;
    box.focus();
  }
  function setBusy(scope,flag) {
    scope.setAttribute('aria-busy',String(flag));
    scope.querySelectorAll('button').forEach(el=>el.disabled=flag);
    const submit=scope.querySelector('button[type="submit"]');
    if(submit){
      if(flag)submit.dataset.caption=submit.textContent;
      submit.textContent=flag?'Please wait…':submit.dataset.caption;
    }
  }
  async function send(scope,operation,body){
    if(!scope.isConnected||scope.getAttribute('aria-busy')==='true')return;
    setBusy(scope,true);
    scope.querySelector('.sfa-alert').hidden=true;
    try{
      const reply=await window.sfAuthPost(operation,body);
      if(operation==='google'&&reply?.onboard){
        if(!scope.isConnected)return;
        const role=scope.querySelector('#sf-role')?.value||'Client';
        credentials('complete-google',{name:reply.name,email:reply.email,role});
        current().querySelector('h1').focus();
        return;
      }
      if(operation!=='logout'&&!reply?.user)throw new Error('Unable to load your account. Please sign in again.');
      await window.sfSignedIn(operation==='logout'?null:reply.user);
      if(operation==='profile')notify('Profile saved');
      if(operation==='link-google')notify('Google connected');
    }catch(error){report(scope,error)}
    finally{if(scope.isConnected)setBusy(scope,false)}
  }
  function wire(scope,op){
    const form=scope.querySelector('form');
    scope.addEventListener('click',e=>{
      const target=e.target.closest('[data-sfa]');
      if(!target)return;
      switch(target.dataset.sfa){
        case 'reveal':{
          const pw=scope.querySelector('#sf-password');
          const hide=pw.type==='text';
          pw.type=hide?'password':'text';
          target.textContent=hide?'Show':'Hide';
          target.setAttribute('aria-label',target.textContent+' password');
          break;
        }
        case 'edit':edit();break;
        case 'cancel':navigate('account');break;
        case 'add-role':addRole();break;
        case 'switch-role':{
          const user=window.sfUser;
          const profile=user&&profiles(user).find(item=>String(item.id)===target.dataset.id);
          if(profile&&profile.id!==user.id)send(scope,'switch-role',{id:profile.id});
          break;
        }
        case 'link-google':connectGoogle();break;
        case 'logout':send(scope,'logout',{});break;
        case 'restart':navigate('signin');break;
        case 'copy':{
          const code=scope.querySelector('#sf-referral');
          if(!code)break;
          navigator.clipboard?.writeText
            ? navigator.clipboard.writeText(code.value).then(()=>notify('Referral code copied'),()=>{code.focus();code.select()})
            : (code.focus(),code.select());
          break;
        }
      }
    });
    if(!form||op==='link-google')return;
    const el=key=>form.elements.namedItem(key);
    const text=key=>el(key)?.value.trim()||'';
    const role=()=>el('role')?.value||window.sfUser?.role||'Client';
    el('role')?.addEventListener('change',()=>{
      const id=role(),org=orgRole(id),spec=el('specialty');
      spec.parentElement.parentElement.hidden=id==='Client';
      spec.disabled=id==='Client';spec.required=!spec.disabled;
      spec.placeholder=pick(id).example||'';
      spec.setCustomValidity('');
      form.querySelector('label[for="sf-specialty"]').textContent=specialtyLabel(id);
      form.querySelector('.sfa-special>small').textContent=roleNote(id);
      form.querySelector('label[for="sf-name"]').textContent=org?'Business name':'Display name';
      el('name').autocomplete=org?'organization':'name';
    });
    form.addEventListener('input',e=>{if(e.target.setCustomValidity)e.target.setCustomValidity('')});
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const body={};
      if(op==='register'||op==='login'){
        body.email=text('email');
        body.password=el('password').value;
      }
      if(op!=='login'){
        if(op==='add-role'&&(!window.sfUser||!remaining(window.sfUser).includes(role()))){
          report(scope,new Error('Choose a role you haven’t added yet.'));return;
        }
        const client=role()==='Client';
        for(const key of client?['name']:['name','specialty']){
          if(text(key).length<2){
            el(key).setCustomValidity('Enter at least two characters.');
            el(key).reportValidity();return;
          }
        }
        if(op!=='profile')body.role=role();
        Object.assign(body,{name:text('name'),specialty:client?'':text('specialty'),area:text('area'),bio:text('bio')});
      }
      send(scope,op,body);
    });
  }
  function credentials(op,data={}){
    if(window.sfUser){account();return}
    const login=op==='login',onboard=op==='complete-google';
    const title=login?'Welcome <em>back.</em>':onboard?'Finish your <em>profile.</em>':'Create your <em>account.</em>';
    const intro=login?'Sign in to manage your profile and revisit your saved looks.':'Choose your first role. You can add more roles later with the same sign-in.';
    const google=onboard?'<div class="sfa-google-user"><span>Google account</span><strong>'+safe(data.email)+'</strong></div>':
      '<div class="sfa-google"></div><div class="sfa-or"><span>or use email</span></div>';
    current().innerHTML='<section class="sfa sfa-entry inner"><div class="sfa-art">'+photo(login?'sf-silk':'sf-liner')+'</div>'+
      '<div class="sfa-content"><div class="label">Stylist Factory</div><h1 tabindex="-1">'+title+'</h1><p>'+intro+'</p>'+google+
      '<form method="post" class="sfa-form">'+(onboard?'':mail()+secret(!login))+(login?'':profileFields(data))+
      alert+'<button type="submit" class="cta full">'+(login?'Sign in':'Create account')+'</button></form>'+
      '<p class="sfa-alt">'+(login?'New here? <a href="#register">Create an account</a>':onboard?'<button type="button" data-sfa="restart">Use a different account</button>':'Already have an account? <a href="#signin">Sign in</a>')+'</p></div></section>';
    const scope=current().querySelector('.sfa-content');
    wire(scope,op);
    if(!onboard){
      const element=scope.querySelector('.sfa-google');
      const fallback=()=>{element.hidden=true;scope.querySelector('.sfa-or').hidden=true};
      if(typeof window.sfGoogleButton!=='function'){fallback();return}
      try{
        const result=window.sfGoogleButton(element,credential=>{
          if(!credential||typeof credential!=='string'){report(scope,new Error('Please try Google sign-in again.'));return}
          return send(scope,'google',{credential});
        });
        Promise.resolve(result).then(v=>{if(v===false)fallback()}).catch(fallback);
      }catch{fallback()}
    }
  }
  const cancel='<button type="button" data-sfa="cancel" class="pill">Cancel</button>';
  function edit(){
    const user=window.sfUser;
    if(!user){signin();return}
    current().innerHTML='<section class="sfa inner sfa-edit"><div class="label">My account</div><h1>Edit <em>profile.</em></h1><p>'+safe(pick(user.role).label)+' · '+safe(user.email)+'</p>'+
      '<form class="sfa-form" method="post">'+profileFields(user,true)+alert+
      '<div class="row wrap"><button type="submit" class="cta">Save changes</button>'+cancel+'</div></form></section>';
    wire(current().querySelector('.sfa'),'profile');
    current().querySelector('#sf-name').focus();
  }
  function addRole(requested){
    const user=window.sfUser;
    if(!user){signin();return}
    const options=remaining(user);
    if(!options.length)return;
    const role=options.includes(requested)?requested:options[0];
    current().innerHTML='<section class="sfa inner sfa-edit"><div class="label">My account</div><h1>Add a <em>role.</em></h1>'+
      '<p>Keep your current profile and sign in with the same email. Each role has its own profile and permissions.</p>'+
      '<form class="sfa-form" method="post">'+profileFields({role},false,options)+alert+
      '<div class="row wrap"><button type="submit" class="cta">Add role</button>'+cancel+'</div></form></section>';
    wire(current().querySelector('.sfa'),'add-role');
    current().querySelector('#sf-role').focus();
  }
  function connectGoogle(){
    const user=window.sfUser;
    if(!canLink(user))return;
    current().innerHTML='<section class="sfa inner sfa-edit sfa-connect"><div class="label">Sign-in settings</div><h1 tabindex="-1">Connect <em>Google.</em></h1>'+
      '<p>Choose a Google account with the verified email <strong>'+safe(user.email)+'</strong>. You’ll still be able to sign in with your password.</p>'+
      '<div class="sfa-google"></div><p class="sfa-confirm" role="status"></p>'+
      '<form class="sfa-form" method="post">'+secret(false,'Current Stylist Factory password')+alert+
      '<div class="row wrap"><button type="submit" class="cta" disabled>Confirm connection</button>'+cancel+'</div></form></section>';
    const scope=current().querySelector('.sfa-connect');
    wire(scope,'link-google');
    scope.querySelector('h1').focus();
    const form=scope.querySelector('form'), pw=form.elements.namedItem('password');
    const submit=form.querySelector('button[type="submit"]'),status=scope.querySelector('.sfa-confirm');
    // The credential lives only in this screen until the user confirms the connection.
    let credential='';
    const unavailable=()=>report(scope,new Error('Google sign-in is unavailable. Try again later.'));
    const selected=value=>{
      if(!scope.isConnected||scope.getAttribute('aria-busy')==='true')return;
      credential=typeof value==='string'?value:'';
      submit.disabled=!credential;
      if(!credential){report(scope,new Error('Choose a Google account to continue.'));return}
      scope.querySelector('.sfa-alert').hidden=true;
      status.textContent='Google account selected. Confirm with your password to connect it.';
      pw.focus();
    };
    try{
      Promise.resolve(window.sfGoogleButton(scope.querySelector('.sfa-google'),selected))
        .then(ok=>{if(ok===false)unavailable()}).catch(unavailable);
    }catch{unavailable()}
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(!credential||!pw.value||!canLink(window.sfUser)||user.id!==window.sfUser.id||submit.disabled)return;
      const body={password:pw.value,credential};
      credential='';
      pw.value='';
      status.textContent='';
      await send(scope,'link-google',body);
      if(scope.isConnected)submit.disabled=true;
    });
  }
  const statusLabel=status=>({active:'Active',pending:'Review pending',rejected:'Declined',suspended:'Suspended'})[status]||'Inactive';
  function roleList(user){
    const list=profiles(user),canAdd=remaining(user).length>0;
    const cards=list.map(profile=>{
      const role=pick(profile.role),selected=user.id===profile.id;
      const action=selected?'<span class="sfa-current">In use</span>':
        '<button type="button" class="pill" data-sfa="switch-role" data-id="'+safe(profile.id)+'" aria-label="Switch to '+safe(role.label)+'">Switch</button>';
      return '<li'+(selected?' aria-current="true"':'')+'><div><b>'+safe(role.label)+'</b><span>'+safe(profile.name)+'</span>'+
        '<small>'+ statusLabel(profile.status)+'</small></div>'+action+'</li>';
    }).join('');
    return '<section class="sfa-roles"><div class="spread wrap"><h2>My roles</h2>'+
      (canAdd?'<button class="pill" type="button" data-sfa="add-role">'+icon('plus')+'Add a role</button>':'')+'</div>'+
      '<p>One sign-in for all your roles. Each profile has its own permissions and approval status.</p>'+
      (list.length>1?'<ul>'+cards+'</ul>':'')+'</section>';
  }
  function account(){
    const user=window.sfUser;
    if(!user){signin();return}
    const [,action,requested]=location.hash.split('/');
    if(action==='add'&&remaining(user).includes(requested)){addRole(requested);return}
    const r=pick(user.role),pending=user.status==='pending',restricted=['suspended','rejected'].includes(user.status);
    const label=user.provider==='both'?'Email and Google':user.provider==='google'?'Google':'Email';
    const fields=[['Current role',r.label],['Sign-in method',label],['Email',user.email],[specialtyLabel(user.role),user.specialty],['Location',user.area]];
    const shortcuts=[[r.path,r.title,r.image],['activity','My activity','makeup'],['network','StylNet','color'],
      r.path==='shop'?['services','Explore services','braids']:['shop','STYLCART','serum1']];
    current().innerHTML='<section class="inner sfa sfa-dash"><div class="spread wrap sfa-top"><div class="label">My account</div>'+signout+'</div>'+
      '<div class="sfa-info"><section><h1>'+safe(user.name)+'</h1><p class="sfa-status">'+safe(r.label)+' · '+statusLabel(user.status)+'</p>'+
      (restricted?'<p>This profile is unavailable. Contact Stylist Factory if you need help with this decision.</p>':pending?'<p>Your profile is saved. This role needs approval before activation.</p>':'')+
      (user.bio?'<p class="sfa-bio">'+safe(user.bio)+'</p>':'')+
      '<div class="row wrap">'+(restricted?'':'<button class="cta" type="button" data-sfa="edit">Edit profile</button>')+'<a class="pill" href="#membership">Membership plans</a></div>'+alert+'</section>'+
      '<section class="sfa-details"><h2>Account details</h2><dl>'+fields.filter(([,v])=>v).map(([key,v])=>'<div><dt>'+key+'</dt><dd>'+safe(v)+'</dd></div>').join('')+'</dl>'+
      (user.code?'<div class="sfa-code"><label for="sf-referral">Referral code</label><input type="text" readonly id="sf-referral" value="'+safe(user.code)+'"><button data-sfa="copy" class="bare gold" type="button" aria-label="Copy referral code">Copy</button></div>':'')+
      (canLink(user)?'<button data-sfa="link-google" class="pill sfa-link-google" type="button">Connect Google</button>':'')+'</section></div>'+roleList(user)+
      (user.status==='active'&&['Professional','Instructor','Mentor'].includes(user.role)?'<section><h2>Scheduler</h2><p>Practice setting hours, slot length and booking limits for sample professionals.</p><button class="pill" type="button" data-do="rules:0">Scheduling rules</button></section>':'')+
      '<section class="sfa-preview"><h2>Explore the preview</h2><p>Listings, bookings, messages and payments are simulated.</p><div class="sfa-links">'+shortcuts.map(([path,title,key])=>'<a href="#'+path+'" class="tile">'+photo(key)+'<b>'+title+'</b></a>').join('')+'</div></section></section>';
    wire(current().querySelector('.sfa'));
  }
  function signin(){credentials('login')}
  function register(role=location.hash.split('/')[1]||'Client'){credentials('register',{role:Object.hasOwn(types,role)?role:'Client'})}
  window.SFAuth={account,register,signin};
})();
