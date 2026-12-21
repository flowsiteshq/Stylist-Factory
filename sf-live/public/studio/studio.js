'use strict';
const links={home:'Explore',services:'Services',about:'About Us',membership:'Membership',network:'StylNet',instructors:'Instructors',shop:'STYLCART',chairs:'Rent a chair',activity:'My activity',wallet:'Wallet',reviews:'Reviews',contact:'Contact',account:'Account',signin:'Sign in',register:'Sign up'};
function header(){
 const n=state.cart.reduce((a,b)=>a+b,0),member=window.sfUser;
 const nav=['services','about','membership','network','instructors','shop'];
 $('#bar').innerHTML='<div class="inner hd"><a class="brand" href="#home" aria-label="Stylist Factory home"><img alt="Stylist Factory" src="images/wordmark.webp"></a><nav class="nav" aria-label="Main">'+nav.map(k=>'<a href="#'+k+'" '+(k===route?'aria-current="page"':'')+'>'+links[k]+'</a>').join('')+'</nav><div class="actions">'+button(icon('heart',state.likes.length>0),'saved','bare'+(state.likes.length?' saved':''),'Saved')+button(icon('bag')+(n?'<span class="count">'+n+'</span>':''),'bag','bare','Shopping bag, '+n+' items')+button(icon('user')+'<span>'+ (member?'Account':'Sign In')+'</span>',member?'nav:account':'nav:signin','pill',member?'Account':'Sign In')+button(icon('menu'),'menu','bare menubtn','Open navigation')+'</div></div>'
}
function menu(){
 openPanel('Stylist Factory','<div class="mini"><div class="label">Stylist Factory</div><div class="sf-menu">'+Object.entries(links).filter(([k])=>!['signin','register'].includes(k)&&(window.sfUser||!['activity','wallet'].includes(k))).map(([k,v])=>'<a href="#'+k+'">'+v+'</a>').join('')+'</div>'+(window.sfUser?button('View account','nav:account','cta'):button('Sign up','join','cta'))+'</div>')
}
function expandHome(){
 const top=$('.block'),more=document.createElement('section');more.className='sf-popular';
 const ranked=[3,1,0,2,8,4,5,6,7,9].filter(i=>sfDirectory.serves(i,district)).map(i=>[i,state.bookings.filter(b=>b.serviceId===i&&b.status!=='Cancelled'&&b.provider.startsWith('s')).length]).sort((a,b)=>b[1]-a[1]).slice(0,5);
 more.innerHTML='<div class="sf-hot"><b>Popular in '+esc(district===areas[0]?'Houston':district)+'</b>'+ranked.map(([i])=>button(categories[i][0],'category:'+i,'pill')).join('')+'</div>'+
 '<div class="sf-join">'+photo('training')+'<div><div class="label">For professionals</div><h2>Make room for <em>your craft.</em></h2><p>Build a profile, find a chair for the day, or teach a class.</p><div class="row wrap"><a class="cta" href="#membership">Join the network</a><a class="pill" href="#chairs">Rent a chair</a></div></div></div>';top.after(more);
 const extras=document.createElement('section');extras.className='block';
 extras.innerHTML=head('Client reviews','Studio notes','reviews','All reviews')+reviewRows(3)+'<div class="sf-bottom row wrap"><a class="pill" href="#about">About Stylist Factory</a><a href="#contact" class="pill">Get in touch</a><a class="pill" href="#activity">My activity</a></div>';
 $('.sf-popular').parentElement.append(extras)
}
function about(){
 main.innerHTML='<section class="inner">'+heading('Beauty & Barber Agency','About <em>Stylist Factory.</em>','A beauty and barber agency connecting clients, independent professionals, salon owners and schools.')+'<div class="trio sf-space">'+[['Find your stylist','Explore local portfolios and compare services before choosing a time.','services','braids'],['Build your practice','Join the network, showcase your work and rent a salon chair.','membership','pro1'],['Cover a class','Post an opening or find teaching opportunities that match your specialty.','instructors','training']].map(([name,desc,path,img])=>'<a href="#'+path+'" class="edu"><div class="frame">'+photo(img)+'</div><b class="tilelabel">'+name+'</b><p>'+desc+'</p></a>').join('')+'</div><div class="sf-bottom row wrap"><a class="pill" href="#reviews">Reviews</a><a href="#contact" class="pill">Contact us</a></div><div class="sf-story stack"><h2>Empowering beauty professionals at every stage</h2><p>Build your clientele, rent a chair by the day, or find a mentor for your first apprenticeship. Experienced professionals can share their craft through classes and instructor openings.</p><h2>A seamless path to success</h2><p>Set your rates and plan your week around the clients, classes and locations that suit you. Explore scheduling and wallet tools in the practice workspace.</p><h2>A community built for beauty professionals</h2><p>Find a school, connect with salon owners and discover stylists and barbers on StylNet. Share a look that inspires you or find someone to teach you a new technique.</p></div></section>'
}
function reviewRows(n){
 const entries=[...state.reviews,...[['Maya','My braids felt light from the very first day.','Gia'],['Jordan','The fade blended right into my curls.','Devin'],['Avery','I finally know how to get the same definition at home.','Tess']].map(([who,body,by])=>({who,body,by,score:5}))];
 return '<div class="trio">'+entries.slice(0,n).map(r=>'<article class="sf-box mini"><div class="spread"><b>'+esc(r.who)+'</b>'+rate(esc(r.score))+'</div><p>“'+esc(r.body)+'”</p><small>'+esc(r.by)+' · Preview review</small></article>').join('')+'</div>'
}
function reviews(){main.innerHTML='<section class="inner">'+heading('Community','Client <em>reviews.</em>','Practice leaving feedback for a stylist. Only your private workspace will show it.')+'<div class="sf-space">'+reviewRows(50)+'</div>'+button('Leave a review','review','cta sf-space')+'</section>'}
function reviewForm(){openPanel('Review a service','<form class="stack" id="feedback"><label>Professional'+select('feedbackName',people.map(p=>p[0]),people[0][0],'Professional')+'</label><label>Rating'+select('rating',['5','4','3','2','1'],'5','Stars')+'</label><label>Review<textarea class="field" required maxlength="300" name="body"></textarea></label><button class="cta">Save review</button></form>')}
function contact(){main.innerHTML='<section class="inner">'+heading('Contact us','Get in <em>touch.</em>','Write to the Stylist Factory team. You can review your message in your email app before sending it.')+'<div class="sf-split sf-space"><form class="stack sf-box" id="contact"><div class="sf-rowgrid"><label>First name<input class="field" name="first" required maxlength="40"></label><label>Last name<input class="field" name="last" required maxlength="40"></label></div><label>Email<input class="field" type="email" name="email" required></label><label>Phone<input class="field" type="tel" name="phone"></label><label>Message<textarea class="field" rows="4" required name="body" maxlength="1000"></textarea></label><button class="cta">Open email draft</button></form><section class="stack"><h3>Houston office</h3><p>411 N Sam Houston Pkwy, Suite 250C<br>Houston, TX 77060</p><a href="mailto:info@stylistfactory.com">info@stylistfactory.com</a><a href="tel:+18328335383">(832) 833-5383</a><div class="row wrap"><a class="pill" href="https://www.facebook.com/stylistfactorytx" target="_blank" rel="noopener">Facebook</a><a class="pill" href="https://www.tiktok.com/@stylistfactory" target="_blank" rel="noopener">TikTok</a></div></section></div></section>'}
function render(){
 if(!ready)return;
 if(panel.open)panel.close();
 const [key,sub]=location.hash.slice(1).split('/');
 if(key==='main'){main.focus();return}
 route=Object.hasOwn(links,key)?key:'home';
 if(!window.sfUser&&['activity','wallet'].includes(route))route='signin';
 header();({home,services,network,instructors,shop,chairs,account:window.account,signin:window.SFAuth.signin,register:window.SFAuth.register,membership,wallet,activity,about,reviews,contact})[route]();
 if(route==='network'&&sub&&/^\d+$/.test(sub))post(Number(sub));
 if(route==='services'&&sub&&/^\d$/.test(sub)&&people[+sub])showPro(+sub);
 signatureNavigation();
 document.title='Stylist Factory | '+links[route];window.scrollTo(0,0)
}
window.addEventListener('hashchange',render);
document.addEventListener('click',async e=>{
 const link=e.target.closest('a[href^="#"]');
 if(link&&link.hash!=='#main'){e.preventDefault();if(link.hash==='#services'){query='';district='All Houston'}navigate(link.hash.slice(1));return}
 const el=e.target.closest('[data-do]');if(!el)return;
 const [act,key,tab]=el.dataset.do.split(':'),i=Number(key);
 switch(act){
 case 'reload':location.reload();break;
 case 'nav':navigate(key);break;
 case 'menu':menu();break;
 case 'join':navigate('register');break;
 case 'category':serviceFeed(i);break;
 case 'review':reviewForm();break;
 case 'close':panel.close();break;
 case 'place':place();break;
 case 'area':chooseDistrict(areas[i]);break;
 case 'nearby':locateDistrict(el);break;
 case 'look':look();break;
 case 'next':case 'prev':{
 const rail=$('.rail'),forward=act==='next',end=rail.scrollWidth-rail.clientWidth;
 const step=rail.firstElementChild.offsetWidth+parseFloat(getComputedStyle(rail).columnGap);
 rail.scrollTo({left:forward?(rail.scrollLeft>=end-8?0:rail.scrollLeft+step*2):(rail.scrollLeft<10?end:rail.scrollLeft-step*2),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});break}
 case 'resetServices':query='';district='All Houston';services();break;
 case 'book':booking(i);break;

 case 'activity':navigate('activity');break;
 case 'teacher':teacher(i,tab);break;
 case 'visit-confirm':await confirmVisit();break;
 case 'visit-edit':reopenProposal();break;
 case 'reschedule':reschedule(key);break;
 case 'calendar':saveCalendar(key);break;
 case 'visit':await changeVisit(key,tab,false);break;
 case 'settle':await changeVisit(key,tab,true);break;
 case 'wallet':openWallet(key);break;
 case 'payout':payout();break;
 case 'withdraw':await withdraw(key);break;
 case 'rules':rules(i);break;
 }
});
document.addEventListener('input',e=>{
 if(e.target.id!=='search')return;
 if(route==='services'){query=e.target.value;serviceResults()}else if(route==='shop'){term=e.target.value;shopResults()}
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='district'){district=el.value;serviceResults()}
 if(el.id==='whichPro')rules(el.selectedIndex);
 if(el.name==='date'&&el.form?.id==='schedule')times()
});
document.addEventListener('submit',async e=>{
 const f=e.target;if(!['find','schedule','chat','fund','rules','feedback','contact'].includes(f.id))return;
 e.preventDefault();
 if(f.id==='find'){query=f.elements.q.value.trim();navigate(/(booth|chair)/i.test(query)?'chairs':'services')}
 if(f.id==='schedule')visitReview(f);
 if(f.id==='fund')await topUp(f);
 if(f.id==='rules')await applyRules(f);
 if(f.id==='chat'){
  const i=Number(f.dataset.id),t=f.elements.message.value.trim();if(!t)return;
  (state.messages[i]||=[]).push(t);if(await persist())teacher(i,'Chat')
 }
 if(f.id==='feedback'){
  const body=f.elements.body.value.trim();if(!body)return;
  state.reviews.unshift({who:$('#feedbackName').value,by:state.member?.name||'Guest',score:$('#rating').value,body});
  if(await persist()){panel.close();reviews()}
 }
 if(f.id==='contact'){
  const d=Object.fromEntries(new FormData(f));
  location.href='mailto:info@stylistfactory.com?subject=Stylist%20Factory%20inquiry&body='+encodeURIComponent(d.body+'\n\n'+d.first+' '+d.last+'\n'+d.email+'\n'+d.phone)
 }
});
async function startStudio(){
 try{await window.sfBegin()}catch{
 main.innerHTML='<section class="inner sub stack"><h2>Studio unavailable</h2><p>Your records could not load. Check your connection and sign in again if needed.</p><div class="row wrap">'+button('Retry','reload','pill')+'<a class="cta" href="/">Reopen site</a></div></section>';return
 }
 render()
}
startStudio();
