'use strict';
Object.assign(paths,{
 arrow:'M4 12h16m-7-7 7 7-7 7',diagonal:'M5 19 19 5M5 5h14v14',
 seat:'M6 11V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6M3 10v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M3 12h18m-9 4v5m-5 0h10',
 academy:'M2 8l10-5 10 5-10 5zM6 10v6q6 5 12 0v-6m4-2v9',
 left:'M20 12H4m7 7-7-7 7-7'
});
const collection = [
 ['sf-silk','Sculpted waves with a gold hoop and sapphire satin','Your style.','Your stylist.','Find and book hairstylists, barbers and beauty pros near you.'],
 ['sf-barber','A textured cut with a precise fade and groomed beard','Fresh cut.','Clean lines.','Find a barber for your next fade, trim or beard shape-up.'],
 ['sf-liner','Cobalt liner with a gold earring and white manicure','Soft glow.','Bold detail.','Explore local makeup, nail and brow artists.']
];
let coverIndex=0;
function setCover(i){
 coverIndex=(i+collection.length)%collection.length;
 const cover=document.getElementById('cover');
 if(!cover)return;
 const [src,alt,title,accent,sub]=collection[coverIndex];
 cover.dataset.slide=coverIndex;
 cover.querySelector('.cover-art').innerHTML=photo(src,'',alt);
 cover.querySelector('.cover-title').innerHTML=title+'<br><em>'+accent+'</em>';
 cover.querySelector('.dek').textContent=sub;
 cover.querySelector('.edition').innerHTML='0'+(coverIndex+1)+'<i></i><span>03</span>';
}
function coverSection(){
 return '<section aria-label="Find a beauty professional" class="cover" id="cover">'+
 '<div class="cover-art"></div><div class="inner stage"><div class="lead">'+
 '<div class="label">Beauty &amp; Barber Agency</div>'+
 '<div aria-live="polite"><h1 class="cover-title"></h1><p class="dek"></p></div>'+
 '<form id="find" class="finder" role="search"><label>'+icon('search')+'<input type="search" name="q" maxlength="80" placeholder="Service, stylist or salon" aria-label="Search by service, stylist or salon" autocomplete="off"></label>'+
 button(icon('pin')+'<span id="location">Houston, TX</span>'+icon('down'),'place','place row','Choose search area')+
 '<button type="submit" class="cta" aria-label="Search"><span>Search</span>'+icon('arrow')+'</button></form>'+
 '<div class="quick"><a href="#chairs">'+icon('seat')+'Rent a Chair</a><span></span><a href="#instructors">'+icon('academy')+'Find an Instructor</a></div></div>'+
 '<div class="cover-tools"><span class="edition"></span>'+button(icon('left'),'cover-prev','ring','Previous campaign image')+button(icon('arrow'),'cover-next','ring','Next campaign image')+'</div></div></section>';
}
function railCard(i){
 const [name,key]=categories[i], tile=[0,1,2,3,5,8].indexOf(i);
 const art=tile<0?photo(key):'<span class="crop frame'+tile+'">'+photo('sf-services')+'</span>';
 return button('<span class="service-photo">'+art+'</span><span class="service-title">'+name+icon('diagonal')+'</span>','category:'+i,'service-card',name);
}
function lineTitle(title,href,label,more=''){
 return '<div class="lineTitle"><h2>'+title+'</h2><div class="row"><a href="#'+href+'">'+label+icon('arrow')+'</a>'+more+'</div></div>';
}
function portal(src,link,caption,name){
 return '<a href="#'+link+'" class="portal">'+photo(src)+'<div><small>'+caption+'</small><h2>'+name+'</h2></div><span class="ring">'+icon('diagonal')+'</span></a>';
}
function shopHero(cta=true){
 return '<section class="shopHero">'+photo('sf-glass','','Blue glass hair care bottles and a black and gold trimmer')+'<div><div class="label">The beauty shop</div><h2>STYL<em>CART</em></h2><p>Your Style. Your Essentials. Your Marketplace.</p>'+(cta?'<a class="cta" href="#shop">Shop the collection '+icon('arrow')+'</a>':'')+'</div></section>';
}
function frontPage(){
 const picks=[3,1,0,2,8,4,5,6,7,9].filter(i=>sfDirectory.serves(i,district)).map(i=>[i,state.bookings.filter(b=>b.serviceId===i&&b.status!=='Cancelled'&&b.provider.startsWith('s')).length]).sort((a,b)=>b[1]-a[1]).slice(0,5);
 const town=district===areas[0]?'Houston':district;
 main.innerHTML=coverSection()+
 '<section class="linen"><div class="inner select-service">'+lineTitle('Top Services','services','View all services',choice('prev','Previous services','prev')+choice('next','Next services','next'))+
 '<div class="rail service-rail">'+[1,0,2,5,3,8,4,6,7,9].map(railCard).join('')+'</div>'+
 '<div class="hotlist"><b>Popular in '+esc(town)+'</b>'+picks.map(([i])=>button(categories[i][0],'category:'+i,'pill')).join('')+'</div></div></section>'+
 '<section class="inner gallery-block">'+lineTitle('On StylNet','network','Explore StylNet')+
 '<div class="gridfeed gallery-feed">'+[5,6,7,0].map(i=>postTile(posts[i],i)).join('')+'</div></section>'+
 '<section class="pro-strip"><div class="inner">'+portal('sf-salon','chairs','For professionals','Rent a Chair')+portal('sf-learn','instructors','Schools &amp; training','Find an Instructor')+'</div></section>'+
 '<section class="inner gallery-block mentors">'+lineTitle('Meet the Instructors','instructors','Full directory')+educators()+'</section>'+
 '<div class="inner store-block">'+shopHero()+'</div>'+
 '<section class="inner gallery-block reviews-list">'+lineTitle('Client Reviews','reviews','All reviews')+reviewRows(3)+'</section>';
 setCover(coverIndex);
 updatePlace();
 observePreviews();
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-do^="cover-"]');
 if(el)setCover(coverIndex+(el.dataset.do==='cover-prev'?-1:1));
});
