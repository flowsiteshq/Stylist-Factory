'use strict';

// Service IDs match the shared booking catalogue. The first service is the
// professional's featured service until there are appointment records.
const sfDirectory = (() => {
  const offered = [[1,4,3,9],[0,2,9],[3,2,1,4,0,9],[5,6,7,8],[8,7,5,6]];
  const bios = [
    ['4.9','Maya builds protective styles around your natural texture, from precise parting to a lightweight finish.','My braids felt light from the very first day.','Gia'],
    ['4.8','Jordan specializes in smooth transitions, natural hairlines and sharp finishing work.','The fade blended right into my curls.','Devin'],
    ['5.0','Avery works with curls and custom color, with time for a styling lesson at the end.','I finally know how to get the same definition at home.','Tess'],
    ['4.9','Camille creates skin-first makeup looks and customizes brow shape and lash length.','My freckles still showed through the makeup.','Noor'],
    ['4.8','Isabel pairs precision nail art with polished, understated beauty services.','The gold lines were just as delicate as my reference photo.','Nia']
  ];
  const anchors = {'The Heights':[34,22], Montrose:[27,70], Midtown:[65,75]};
  const mapLink = area => '<a class="dir-loc" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(area+', Houston, TX')+'" target="_blank" rel="noopener noreferrer" aria-label="View '+esc(area)+' in Google Maps in a new tab">'+icon('pin')+esc(area)+', Houston</a>';
  const normalize = str => String(str).toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9 ]/g,' ').trim().replace(/\s+/g,' ');
  const categoryMatch = text => categories.findIndex(c=>normalize(c[0])===normalize(text));
  const districtId = i => areas.indexOf(people[i][2]);
  const catName = i => categories[i][0];
  const canOffer = (i,s) => offered[i]?.includes(s);
  const sortModes = ['Featured','Highest rated','Lowest price'];
  let order=sortModes[0], zoom=1, dx=0, dy=0, drag=null;
  function favourite(i){
    const visits = (state.bookings || []).filter(b=>b.name===people[i][0] && b.status!=='Cancelled');
    const count = s=>visits.filter(b=>b.service===categories[s][2]).length;
    return [...offered[i]].sort((a,b)=>count(b)-count(a))[0];
  }
  function entries(text){
    const cat=categoryMatch(text), key=normalize(text);
    const results=[];
    offered.forEach((serviceIds,i)=>{
      const [name,studio,area]=people[i];
      const services=serviceIds.filter(s=>{
        const [label,,service,,,,aliases]=categories[s];
        if(cat>=0)return cat===s;
        return matches(normalize([label,service,aliases,name,studio,area,'Houston TX',s===0?'barber shop fades beard':s===9?'mentor course lessons academy':s===3?'curly':s===1?'braider':''].join(' ')),key)
      });
      if(!services.length)return;
      const popular=favourite(i);
      const selected=order===sortModes[2]?services.reduce((a,b)=>categories[a][3]<=categories[b][3]?a:b):
        services.includes(popular)?popular:services[0];
      results.push({i,s:selected,popular})
    });
    if(order===sortModes[1]) results.sort((a,b)=>Number(bios[b.i][0])-Number(bios[a.i][0]));
    else if(order===sortModes[2]) results.sort((a,b)=>categories[a.s][3]-categories[b.s][3]);
    else if(key) results.sort((a,b)=>Number(categories[b.s][5]===b.i)-Number(categories[a.s][5]===a.i));
    return results
  }

  function renderPage(){
    order=sortModes[0];
    main.innerHTML='<div class="inner dir-page">'+
      '<div class="dir-intro spread wrap"><div><div class="label">Houston, TX</div><h1 id="dir-heading"></h1></div>'+
      '<div class="row wrap dir-links"><a href="#chairs">Rent a Chair</a><a href="#instructors">Training &amp; instructors</a></div></div>'+
      '<div class="dir-tools">'+searchBox('Service, stylist or studio',query)+select('district',areas,district,'Neighborhood')+
      select('dir-order',sortModes,order,'Sort professionals')+button('Clear filters','resetServices','bare gold')+'</div>'+
      '<div class="dir-categories" aria-label="Service categories" role="group">'+button('All services','dir-cat:-1')+
      categories.map(([label],i)=>button(esc(label),'dir-cat:'+i)).join('')+'</div>'+
      '<div class="spread dir-summary"><span id="dir-count" role="status"></span><button type="button" class="bare gold" data-do="dir-toggle" aria-controls="dir-geo" aria-expanded="true">'+icon('pin')+'Hide map</button></div>'+
      '<div class="dir-layout"><aside id="dir-geo" aria-label="Houston neighborhood map"></aside><section id="dir-results" aria-label="Professional profiles"></section></div>'+
      '<small class="dir-footnote">Sample profiles, reviews and prices. Pins show approximate neighborhoods.</small></div>';
    renderResults();
    const rail=$('.dir-categories'), active=$('[aria-pressed="true"]',rail);
    if(active)rail.scrollLeft=active.offsetLeft-rail.clientWidth/2+active.offsetWidth/2
  }
  function feed(i){
    if(!categories[i])return;
    query=catName(i);
    navigate('services')
  }
  function renderResults(){
    if(!$('#dir-results'))return;
    const cat=categoryMatch(query);
    $('#dir-heading').innerHTML=cat<0?'Find a <em>stylist.</em>':esc(cat===9?'Training':catName(cat))+' <em>specialists.</em>';
    $$('.dir-categories button').forEach(el=>el.setAttribute('aria-pressed',String(+el.dataset.do.split(':')[1]===cat)));
    const all=entries(query), visible=all.filter(({i})=>district===areas[0]||people[i][2]===district);
    $('#dir-count').textContent=visible.length+' '+(visible.length===1?'professional':'professionals')+' · '+district;
    const needChair=/\b(chairs?|booths?|lease|rent|rentals?)\b/i.test(query);
    const needSchool=cat===9||/\b(instructors?|substitutes?|schools?|class(es)?|teachers?|training|mentors?)\b/i.test(query);
    const jump=needChair?'<a class="cta" href="#chairs">Browse chair rentals</a>':needSchool?'<a class="cta" href="#instructors">Visit Instructor Factory</a>':'';
    const missing=all.length && !visible.length
      ?empty('No matching professionals in '+esc(district)+'.','Search all Houston','dir-area:0')
      :empty('No profiles match your search. Try another service, studio or name.','Clear filters','resetServices');
    $('#dir-results').innerHTML=jump+(visible.length?visible.map(card).join(''):jump&&!all.length?'':missing);
    renderMap(all);
  }

  function card({i,s,popular}){
    const [name,studio,,portrait]=people[i], [rating,,review,by]=bios[i];
    const [,image,service,price,mins]=categories[s];
    return '<article class="dir-card" data-hood="'+districtId(i)+'">'+
      button(photo(image,'',service),'dir-pro:'+i+':'+s,'dir-work','See '+name+'’s portfolio')+
      '<div class="dir-details">'+
        '<div class="spread"><div class="row">'+photo(portrait,'avatar')+'<div><h3>'+esc(name)+'</h3><small>'+esc(studio)+'</small></div></div>'+rate(rating)+'</div>'+
        '<div class="dir-service"><strong>'+(s===popular?'<small class="dir-best">Most booked</small>':'')+esc(service)+'</strong><span>$'+price+' · '+mins+' min</span></div>'+
        (s===popular?'':('<small>Most booked · '+esc(categories[popular][2])+'</small>'))+
        '<p class="dir-review">“'+esc(review)+'” <span>— '+by+'</span></p>'+
        '<div class="spread wrap">'+mapLink(people[i][2])+button('View profile','dir-pro:'+i+':'+s,'pill','View profile for '+name)+'</div>'+
      '</div></article>'
  }

  // Schematic, embedded rather than relying on a third-party map or geocoder.
  function diagram(){
    return `<svg class="dir-map-art" viewBox="0 0 600 500" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="dir-streets" width="44" height="34" patternUnits="userSpaceOnUse">
          <rect width="44" height="34" fill="#2a2927"/>
          <path d="M0 34V0H44M22 0V34M0 17H44" fill="none" stroke="#494641" stroke-width="1.2"/>
        </pattern>
        <pattern id="dir-downtown" width="27" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
          <rect width="27" height="26" fill="#36322f"/><path d="M0 26V0H27" fill="none" stroke="#57514a" stroke-width="2.5"/>
        </pattern>
        <path id="dir-freeways" d="M-10 186L142 190Q228 171 301 187T442 174L610 174M333 -10L346 92Q338 157 384 194L344 261Q330 280 354 295L610 409M-10 458L257 460Q360 463 464 350L532 251L514 168L558 -10"/>
      </defs>
      <rect width="600" height="500" fill="url(#dir-streets)"/>
      <path fill="#354137" d="M0 213H86L132 256L88 282L20 248L0 256ZM94 275L222 242L302 266L340 248L331 282L227 268L119 292ZM295 450L353 436L395 500H317Z"/>
      <path d="M347 280L399 194L465 188L511 247L454 341ZM276 413L342 300L441 346L360 424L304 450Z" fill="url(#dir-downtown)"/>
      <g fill="none" stroke="#645e57" stroke-width="2">
        <path d="M83 0V184L136 245L161 332V500M190 0V190L263 235L259 487M0 57H304M0 132H300M0 227H355M0 311H333M0 371H294M0 412H285M93 500V309M311 466L492 227M418 215L292 407M417 500L600 292M0 164H304M516 138H600"/>
      </g>
      <path d="M0 232C47 231 70 289 122 270S193 250 241 259S272 242 304 253S356 234 377 226S400 209 442 204S483 232 512 202S563 236 610 218M0 34C90 80 42 149 154 154S231 184 290 194S350 194 377 226" stroke="#477485" stroke-width="6" fill="none"/>
      <use href="#dir-freeways" fill="none" stroke="#78695b" stroke-width="8"/>
      <use href="#dir-freeways" fill="none" stroke="#4c453d" stroke-width="4"/>
      <g fill="#d3c6ae" font-family="DM,sans-serif" font-size="16">
        <text x="100" y="178">I-10</text><text x="362" y="99">I-45</text><text x="91" y="448">I-69</text>
        <text x="373" y="261" font-size="17" letter-spacing="2">DOWNTOWN</text>
        <text x="131" y="239" fill="#a2c1c8" font-size="14" font-style="italic">Buffalo Bayou</text>
      </g>
    </svg>`
  }
  function renderMap(all){
    const container=$('#dir-geo');
    const pins=areas.map((area,h)=>{
      if(!anchors[area])return '';
      const n=all.filter(({i})=>people[i][2]===area).length;
      if(!n)return '';
      const [x,y]=anchors[area];
      return '<button type="button" class="dir-pin" style="left:'+x+'%;top:'+y+'%" aria-pressed="'+(district===area)+'" data-do="dir-area:'+h+'" aria-label="'+esc(area)+', '+n+(n===1?' professional':' professionals')+'"><b>'+n+'</b>'+esc(area)+'</button>'
    }).join('');
    container.innerHTML='<div class="dir-map" aria-label="Drag to pan or use the arrow keys. Select a neighborhood to filter the list." tabindex="0" role="group"><div class="dir-map-plane">'+diagram()+pins+'</div><div class="dir-controls">'+choice('dir-zoom:1','Zoom in','plus')+choice('dir-zoom:-1','Zoom out','minus')+choice('dir-zoom:0','Reset map view','pin')+'</div></div><div class="dir-map-caption">'+
      (pins?'Select a pin to filter by neighborhood.':'No matching locations.')+' <small>Illustrative map</small></div>';
    const map=$('.dir-map',container);
    zoom=1;dx=dy=0;drag=null;
    map.addEventListener('pointerdown',e=>{
      if(e.target.closest('button')||e.button!==0||zoom<=1)return;
      drag={x:e.clientX-dx,y:e.clientY-dy};
      map.setPointerCapture(e.pointerId);
    });
    map.addEventListener('pointermove',e=>{
      if(!drag||!map.hasPointerCapture(e.pointerId))return;
      dx=e.clientX-drag.x;dy=e.clientY-drag.y;
      paintMap()
    });
    map.addEventListener('lostpointercapture',()=>{drag=null});
    map.addEventListener('keydown',e=>{
      if(e.target!==map)return;
      const move={ArrowLeft:[55,0],ArrowRight:[-55,0],ArrowUp:[0,55],ArrowDown:[0,-55]}[e.key];
      if(move){e.preventDefault();dx+=move[0];dy+=move[1];paintMap()}
      if(['+','=','-','0'].includes(e.key)){e.preventDefault();zoomBy(e.key==='0'?0:e.key==='-'?-1:1)}
    });
    paintMap()
  }
  function paintMap(){
    const map=$('.dir-map'), plane=$('.dir-map-plane');
    if(!map)return;
    const limit=(v,sz)=>Math.sign(v)*Math.min(Math.abs(v),sz*(zoom-1)/2);
    dx=limit(dx,map.clientWidth);dy=limit(dy,map.clientHeight);
    plane.style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')';
    plane.style.setProperty('--dir-inverse',1/zoom);
    map.classList.toggle('zoomed',zoom>1);
    for(const n of [1,-1])$('[data-do="dir-zoom:'+n+'"]',map).disabled=n>0?zoom>=3:zoom<=1
  }
  function zoomBy(step){
    zoom=step?Math.max(1,Math.min(3,zoom+step*.5)):1;
    const xy=anchors[district];
    if(xy&&zoom>1){
      dx=(.5-xy[0]/100)*$('.dir-map').clientWidth*zoom;
      dy=(.5-xy[1]/100)*$('.dir-map').clientHeight*zoom
    }
    paintMap()
  }

  function show(i,service){
    if(!offered[i])return;
    const [name,studio,area,portrait]=people[i], [rating,bio,review,by]=bios[i];
    const preferred=canOffer(i,service)?service:favourite(i);
    const order=[preferred,...offered[i].filter(s=>s!==preferred)];
    const recent=typeof posts==='undefined'?-1:posts.findIndex(p=>p[2]===i && p[1]);
    const popular=favourite(i);
    const serviceMenu=order.map(s=>{
      const [,,label,price,minutes]=categories[s];
      return button('<span><b>'+esc(label)+'</b><small>'+minutes+' min'+(s===popular?' · Most booked':'')+'</small></span><strong>$'+price+'</strong>','dir-pick:'+i+':'+s,'dir-offer'+(s===preferred?' chosen':''),'Choose '+label+', $'+price)
    }).join('');
    openPanel('Stylist profile','<div class="dir-profile">'+
      '<div class="dir-gallery"><div class="dir-hero">'+photo(categories[preferred][1],'',categories[preferred][2])+'</div>'+
      '<div class="dir-samples">'+order.slice(0,4).map(s=>button(photo(categories[s][1]),'dir-pick:'+i+':'+s,'dir-sample'+(s===preferred?' chosen':''),'See '+catName(s))).join('')+'</div>'+
      (recent>=0?button(icon('pic')+'Recent post on StylNet','post:'+recent,'bare gold'):'')+
      '<div class="dir-quote"><small>Sample review · '+by+'</small><p>“'+esc(review)+'”</p></div></div>'+
      '<div class="dir-bio"><div class="spread"><div class="row">'+photo(portrait,'avatar')+'<div><h3>'+esc(name)+'</h3><p>'+esc(studio)+'</p></div></div>'+rate(rating)+'</div>'+
      mapLink(area)+'<p>'+esc(bio)+'</p><b>Choose a service</b><div class="dir-options">'+serviceMenu+'</div>'+
      button('Direct booking link','dir-link:'+i,'bare gold')+'<div id="dir-next">'+button(icon('cal')+'Book '+name+' · $'+categories[preferred][3],'dir-book:'+i+':'+preferred,'cta full')+'</div></div></div>',true)
  }
  function pick(i,s){
    if(!canOffer(i,s))return;
    $('.dir-hero',panel).innerHTML=photo(categories[s][1],'',categories[s][2]);
    $$('.dir-profile [data-do^="dir-pick:"]',panel).forEach(el=>el.classList.toggle('chosen',el.dataset.do.endsWith(':'+s)));
    $('#dir-next',panel).innerHTML=button(icon('cal')+'Book '+people[i][0]+' · $'+categories[s][3],'dir-book:'+i+':'+s,'cta full')
  }
  document.addEventListener('click',event=>{
    const el=event.target.closest('[data-do^="dir-"]');
    if(!el)return;
    const [action,arg,second]=el.dataset.do.split(':'),i=Number(arg),s=Number(second);
    switch(action){
      case 'dir-cat':query=i<0?'':catName(i);$('#search').value=query;renderResults();break;
      case 'dir-area':{
        district=areas[i]===district?areas[0]:areas[i];
        $('#district').value=district;renderResults();
        $('.dir-map').focus({preventScroll:true});break
      }
      case 'dir-toggle':{
        const map=$('#dir-geo');
        map.hidden=!map.hidden;
        el.setAttribute('aria-expanded',String(!map.hidden));
        el.innerHTML=icon('pin')+(map.hidden?'Show map':'Hide map');
        $('.dir-layout').classList.toggle('dir-nomap',map.hidden);
        if(!map.hidden)paintMap();
        break
      }
      case 'dir-zoom':zoomBy(i);break;
      case 'dir-pro':show(i,s);break;
      case 'dir-link':{
        const url=new URL(location.href);
        url.hash='services/'+i+'/'+referral(i);
        openPanel('Direct booking link','<div class="stack"><p>'+esc(people[i][0])+' · '+referral(i)+'</p><p>Bookings started with this link credit the deposit to the professional. The link opens inside this private preview.</p><label class="mini">Booking link<input id="profileLink" class="field" readonly value="'+esc(url.href)+'"></label>'+button('Copy link','dir-copy','cta')+'<a class="pill" href="'+esc(url.hash)+'">Preview direct booking</a></div>');
        break
      }
      case 'dir-copy':{
        const link=$('#profileLink');
        if(!link)break;
        link.select();
        navigator.clipboard?.writeText(link.value).then(()=>{el.textContent='Copied'}).catch(()=>{el.textContent='Select and copy the link above'});
        break
      }
      case 'dir-pick':pick(i,s);break;
      case 'dir-book':if(canOffer(i,s))booking(s,i);break;
    }
  });
  document.addEventListener('change',e=>{if(e.target.id==='dir-order'){order=e.target.value;renderResults()}});
  for(const ev of ['pointerover','focusin','pointerout','focusout']){
    document.addEventListener(ev,e=>{
      const item=e.target.closest('.dir-card');
      if(!item)return;
      const pin=$('[data-do="dir-area:'+item.dataset.hood+'"]');
      if(pin)pin.classList.toggle('lit',ev==='focusin'||ev==='pointerover')
    });
  }
  const serves=(service,area)=>offered.some((ids,i)=>ids.includes(service)&&(area===areas[0]||people[i][2]===area));
  return {renderPage,renderResults,feed,show,canOffer,serves}
})();
function services(){sfDirectory.renderPage()}
function serviceResults(){sfDirectory.renderResults()}
function serviceFeed(i){sfDirectory.feed(i)}
function showPro(providerIndex,categoryIndex){sfDirectory.show(providerIndex,categoryIndex)}
