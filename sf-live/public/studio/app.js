'use strict';
const $ = (s,el=document)=>el.querySelector(s);
const $$ = (s,el=document)=>[...el.querySelectorAll(s)];
const main=$('#main'),panel=$('#panel');
const paths={
 heart:'M20.8 4.7a5.4 5.4 0 0 0-7.6 0L12 5.9l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.7a5.4 5.4 0 0 0 0-7.6Z',
 bag:'M4 7h16l1 14H3L4 7ZM8 9V6a4 4 0 0 1 8 0v3',
 user:'M15.8 7.4a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 1 1 7.6 0M4.5 21v-2a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v2',
 menu:'M3 6h18M3 12h18M3 18h18',close:'M6 6l12 12M18 6 6 18',
 prev:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',
 search:'M17.6 10.4a7.2 7.2 0 1 1-14.4 0 7.2 7.2 0 1 1 14.4 0M16 16l5 5',
 pin:'M12 22S4.5 14.3 4.5 9.6a7.5 7.5 0 0 1 15 0C19.5 14.3 12 22 12 22ZM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 cal:'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M7 3v4M17 3v4M3 10h18m-14 5h2m5 0h2',
 star:'m12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1Z',
 chat:'M21 11.4a9 9 0 0 1-9 9 9 9 0 0 1-4-.9L3 21l1.5-5A9 9 0 1 1 21 11.4ZM8 10h8m-8 4h5',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',play:'M6 3v18l14-9Z',
 pic:'M3 4h18v16H3zM3 18l6-6 4 4 3-3 5 5M16 9a1.4 1.4 0 1 1-2.8 0A1.4 1.4 0 1 1 16 9',
 note:'M4 3h16v12l-6 6H4ZM14 21v-6h6M8 8h8m-8 4h5',
 grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
 cube:'m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 20V12L3 7m9 5 9-5',
 spark:'m10 4 1.1 4.8a4 4 0 0 0 3 3L19 13l-4.9 1.2a4 4 0 0 0-3 3L10 22l-1.2-4.8a4 4 0 0 0-3-3L1 13l4.8-1.2a4 4 0 0 0 3-3L10 4ZM19 2v6m-3-3h6'
};
function icon(id,filled=false){return '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="'+(filled?'currentColor':'none')+'" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>'}
function esc(s){const d=document.createElement('div');d.textContent=String(s);return d.innerHTML.replaceAll('"','&quot;').replaceAll("'","&#39;")}
function photo(key,cls='',alt=''){return '<img src="images/'+key+'.webp" alt="'+esc(alt)+'" class="'+cls+(key==='hero'?' natural':'')+'" '+(key==='hero'?'':'decoding="async"')+'>'}
function button(text,act,cls='pill',label=''){return '<button type="button" class="'+cls+'" data-do="'+act+'" '+(label?'aria-label="'+esc(label)+'"':'')+'>'+text+'</button>'}
function choice(action,description,ic){return button(icon(ic),action,'round',description)}
function rate(n){return '<span class="row rating">'+icon('star',true)+n+'</span>'}
function amount(n){return '$'+Number(n).toFixed(2)}
let toastId;
function notify(t){$('#toast').textContent=t;clearTimeout(toastId);toastId=setTimeout(()=>$('#toast').textContent='',2300)}
function openPanel(title,content,wide=false){
 main.querySelectorAll(".sf-clip").forEach(video=>video.pause());
 panel.className=wide?'wide':'';
 panel.innerHTML='<div class="spread dhead"><h2 id="title">'+title+'</h2>'+choice('close','Close','close')+'</div><div class="db">'+content+'</div>';
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;
 $('.dhead button').focus({preventScroll:true})
}
function empty(t,cta='',action=''){return '<div class="empty"><p>'+t+'</p>'+(cta?button(cta,action,'pill'):'')+'</div>'}
const people=[
 ['Maya','Luxe Studio','Montrose','pro1','Braids and extensions'],
 ['Jordan','Studio North','The Heights','pro2','Fades and beard shaping'],
 ['Avery','The Beauty Collective','Midtown','pro3','Natural hair and color'],
 ['Camille','The Beauty Collective','Midtown','makeup','Makeup and skin care'],
 ['Isabel','Luxe Studio','Montrose','nails','Nails and nail art']
];
const categories=[
 ['Barbering','barber','Barber Fade',35,45,1,'haircut clipper shave grooming men'],
 ['Braids','braids','Protective Braids',120,120,0,'braiding cornrows knotless hair'],
 ['Hair Color','color','Hair Coloring',90,90,2,'balayage highlights dye copper'],
 ['Natural Hair','hero','Natural Curl Styling',65,60,2,'curls coils wash and go afro'],
 ['Hair Extensions','extensions','Hair Extensions',150,120,0,'length weave silk press'],
 ['Makeup','makeup','Makeup Artistry',85,60,3,'glam bridal contour'],
 ['Skin Care','skin','Classic Facial',65,60,3,'skincare spa'],
 ['Lashes & Brows','lashes','Lash & Brow Styling',55,45,3,'brow tint lash shaping eyebrows'],
 ['Nail Art','nails','Gel Manicure',45,45,4,'nails manicure pedicure'],
 ['Trainings','training','Beauty Training Consultation',40,45,2,'instructor teacher school classes']
];
const teachers=[
 {name:'Renee Carter',photo:'teacher1',focus:'Braiding & natural hair',rating:'4.9',topic:'Protective styling',intro:'Practice consistent parting and braid tension on a mannequin. Available for individual lessons and substitute classes.',reviews:['Renee caught the small shift in my wrist that made my parts uneven.','Our students each finished a complete braid pattern in class.']},
 {name:'Marcus Ellis',photo:'teacher2',focus:'Barbering & fades',rating:'4.8',topic:'Blending a taper',intro:'Work through a fade from the first guideline to the final blend. Book a coaching session or request classroom coverage.',reviews:['The guard sequence finally clicked for me.','Marcus let us work through the tricky side of the head twice.']},
 {name:'Elena Cruz',photo:'teacher3',focus:'Nail art & gel finishes',rating:'5.0',topic:'Precision linework',intro:'Build control with a fine liner, then create a matching set. Available for small groups and guest lessons.',reviews:['The practice sheet made it easier to repeat a design with my other hand.','Our class loved the gold detailing lesson.']}
];
const items=[
 ['Argan Oil Hair Serum','serum',14.99,'Hair care','A lightweight finishing oil for shine through the ends.','30 mL','color'],
 ['Curl Defining Cream','cream',12.99,'Hair care','A soft styling cream for shaping curls on damp hair.','200 mL','hero'],
 ['Precision Trimmer','trimmer',69.99,'Barbering','A compact detail trimmer for crisp edges and finishing touches.','Cordless · T-blade','barber']
];
const posts=[
 ['Pics','braids',0,'Braids with a sculpted part','large',1],
 ['Clips','trimmer3',1,'From the first pass to the finished fade','tall',0,'finish'],
 ['Pics','color',2,'Copper waves in warm light','tall',2],
 ['Notes','',2,'Bring a photo of your hair on a day you loved it. That tells me what works for you.','',3],
 ['Pics','nails',4,'Fine lines in gold','',8],
 ['Clips','makeup',3,'The details of a soft glam look','wide',5,'details'],
 ['Pics','extensions',0,'A sleek, full finish','tall',4],
 ['Clips','serum2',2,'Three textures for a wash day mood board','large',3,'texture'],
 ['Notes','',1,'For your next fade, save a side view and a back view so we can match the shape.','tall',0]
];
let route='home',feed='All',query='',district='All Houston',shopType='All',sort='Featured',term='';
function head(title,label,dest,link,more=''){
 return '<div class="spread sectionhead"><div>'+(label?'<div class="label">'+label+'</div>':'')+'<h2>'+title+'</h2></div><div class="end"><a class="under" href="#'+dest+'">'+link+'</a>'+more+'</div></div>'
}
function home(){
 main.innerHTML='<div class="hero"><img fetchpriority="high" src="images/hero.webp" alt="Natural curls lit with warm golden light"><div class="inner"><div class="label">Beauty &amp; Barber Agency</div><h1>Find your<br><em>signature style.</em></h1><p>Book local stylists, barbers, and beauty specialists.</p>'+
 '<form class="find glass" id="find" role="search">'+icon('search')+'<input type="search" aria-label="Search services or stylists" placeholder="Service or stylist" name="q" maxlength="80" autocomplete="off">'+
 button(icon('pin')+'<span id="location">Houston<span class="state">, TX</span></span>','place','place row','Choose Houston area')+
 '<button class="cta" aria-label="Search"><span>Search</span><svg class="mobile-search" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="'+paths.search+'"/></svg></button></form></div>'+
 button(icon('spark')+'<span>Get the look</span>','look','look glass row','Get the natural curls look')+'</div>'+
 '<div class="inner"><section class="block">'+head('Top Services','','services','View all',choice('prev','Previous services','prev')+choice('next','Next services','next'))+
 '<div class="rail">'+categories.map(([name,img],i)=>button(photo(img)+'<b>'+name+'</b>','category:'+i,'tile')).join('')+'</div></section>'+
 '<section class="block">'+head('On StylNet','The community','network','Explore feed')+'<div class="gridfeed">'+posts.slice(0,3).map(postTile).join('')+'</div></section>'+
 '<section class="block">'+head('Meet the instructors','Instructor Factory','instructors','View all')+educators()+'</section>'+
 '<section class="block">'+head('STYLCART','Shop the look','shop','Shop all')+products([0,1,2])+'</section></div>';
 updatePlace();expandHome()
}
function updatePlace(){if($('#location'))$('#location').innerHTML=district==='All Houston'?'Houston<span class="state">, TX</span>':district}
const areas=['All Houston','The Heights','Montrose','Midtown'];
function place(){openPanel('Choose an area','<div class="stack"><p>Search Houston or pick a neighborhood.</p>'+button('Use my location','nearby','cta')+'<small id="nearby-status" role="status">Find the closest supported area. Your coordinates stay on this device.</small>'+areas.map((a,i)=>button(icon('pin')+a,'area:'+i,'pill'+(district===a?' active':''))).join('')+'</div>')}
function heading(kicker,title,info){return '<div class="sub"><div class="label">'+kicker+'</div><h1>'+title+'</h1><p>'+info+'</p></div>'}
function searchBox(label,value=''){return '<label class="search">'+icon('search')+'<input id="search" type="search" placeholder="'+label+'" aria-label="'+label+'" maxlength="80" value="'+esc(value)+'"></label>'}
function select(id,opts,value,label){return '<div class="select"><select id="'+id+'" aria-label="'+label+'">'+opts.map(t=>'<option'+(t===value?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'+icon('down')+'</div>'}
function matches(hay,needle){return needle.trim().toLowerCase().split(/\s+/).every(w=>hay.toLowerCase().includes(w))}
function filterBar(types,selected,key,icons=[]){return '<div class="filters" role="group" aria-label="Filter by type">'+types.map((v,i)=>'<button class="pill '+(selected===v?'active':'')+'" aria-pressed="'+(selected===v)+'" data-do="'+key+':'+v+'">'+(icons[i]?icon(icons[i]):'')+v+'</button>').join('')+'</div>'}
function look(){openPanel('Natural curls','<div class="stack">'+photo('hero','postpic','Defined natural curls')+'<p>Bring this look to a curl styling session or explore a product for defining curls at home.</p>'+button('Natural Curl Styling · $65','book:3','cta')+button(icon('bag')+'Shop curl cream','product:1')+'</div>')}

function educators(){
 return '<div class="trio">'+teachers.map((t,i)=>'<article class="edu">'+button('<span class="frame">'+photo(t.photo)+'<span class="overlay caption">'+rate(t.rating)+'</span></span><span class="tilelabel">'+t.name+sampleSeal()+'</span><p>'+t.focus+' · Houston, TX</p>','teacher:'+i,'full textleft')+'</article>').join('')+'</div>'
}
function teacher(i,tab='Reviews'){
 const t=teachers[i];
 const tabs=['Reviews','Chat','Schedule'].map((k,j)=>button(icon(['star','chat','cal'][j])+k,'teacher:'+i+':'+k,'tab'+(tab===k?' active':''))).join('');
 const reviews=t.reviews.map((v,n)=>'<div class="mini line">'+rate(n===1&&i===1?'4.0':'5.0')+'<p>“'+v+'”</p><small>Sample student review</small></div>').join('');
 const chat='<small>Private preview · Test messages stay within this workspace.</small><div class="mini">'+(state.messages[i]||[]).map(m=>'<div class="bubble">'+esc(m)+'</div>').join('')+'</div><form class="mini" id="chat" data-id="'+i+'"><textarea class="field" rows="3" maxlength="500" name="message" required aria-label="Message" placeholder="Ask about a lesson or classroom visit"></textarea><button class="cta">Add message to demo</button></form>';
 const schedule=button('Post a substitute opening','school-post:'+i,'pill')+'<h3>Individual lesson</h3>'+scheduleForm('t'+i);
 openPanel('Instructor profile','<div class="stack"><div class="profile row">'+photo(t.photo,'portrait')+'<div><b>'+t.name+sampleSeal()+'</b><p>'+t.focus+' · Houston, TX</p>'+rate(t.rating)+'</div></div><p>'+t.intro+'</p><nav class="tabs" aria-label="Instructor details">'+tabs+'</nav>'+(tab==='Reviews'?reviews:tab==='Chat'?chat:schedule)+'</div>');
 if(tab==='Schedule')times();
 if(tab==='Chat'&&state.messages[i]?.length)$('textarea',panel).focus()
}
function navigate(key){
 if(panel.open)panel.close();
 if(location.hash==='#'+key)render();else location.hash=key
}
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()}});
panel.addEventListener('close',()=>{if(!panel.open)panel.replaceChildren()});
