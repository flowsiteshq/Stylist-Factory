'use strict';
function sampleSeal(){
 return '<span class="sf-seal"><img src="images/gold.webp" alt="">Verified · sample</span>';
}
function signatureNavigation(){
 const tabs=[['home','Discover','search'],['network','StylNet','grid'],['saved','Saved','heart'],['bag','Bag','bag'],['account','Account','user']];
 $('#mobile-tabs').innerHTML=tabs.map(([key,name,glyph])=>{
   const content=icon(glyph)+'<span>'+name+'</span>';
   if(key==='saved'||key==='bag')return button(content,key,'bare',name);
   const active=route===key||(key==='account'&&['signin','register'].includes(route));
   return '<a href="#'+key+'" '+(active?'aria-current="page"':'')+'>'+content+'</a>';
 }).join('');
 if(route!=='home')main.insertAdjacentHTML('beforeend','<div class="inner sf-return">'+button(icon('left')+'Back','sf-back','pill')+'</div>');
 observePreviews();
}
let previousSection='';
window.addEventListener('hashchange',event=>{
 const old=new URL(event.oldURL).hash.slice(1);
 previousSection=Object.hasOwn(links,old)?old:'home';
});
document.addEventListener('click',event=>{
 if(event.target.closest('[data-do="sf-back"]'))navigate(previousSection&&previousSection!==route?previousSection:'home');
});
function chooseDistrict(value){
 district=value;
 window.setFeedArea(value);
 panel.close();
 if(route==='home'){const q=$('#find input').value;home();$('#find input').value=q}else updatePlace();
}
function locateDistrict(el){
 const status=$('#nearby-status');
 const error=()=>{status.textContent='Location unavailable. Choose a Houston neighborhood below.';el.disabled=false};
 if(!navigator.geolocation)return error();
 el.disabled=true;
 status.textContent='Finding nearby listings…';
 navigator.geolocation.getCurrentPosition(({coords})=>{
   if(!el.isConnected||!panel.open)return;
   const places=[['The Heights',29.798,-95.398],['Montrose',29.743,-95.391],['Midtown',29.739,-95.376]];
   const nearest=places.map(([name,y,x])=>[name,Math.hypot((coords.latitude-y)*111,(coords.longitude-x)*96)]).sort((a,b)=>a[1]-b[1])[0];
   if(nearest[1]>8){status.textContent='Our sample listings cover central Houston. Choose an area below.';el.disabled=false;return}
   chooseDistrict(nearest[0]);
 },error,{timeout:8000,maximumAge:60000});
}
let previewObserver;
function observePreviews(){
 previewObserver?.disconnect();
 if(!window.IntersectionObserver||matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.connection?.saveData)return;
 const play=v=>{if(!panel.open&&!document.hidden)v.play().catch(()=>{})};
 previewObserver=new IntersectionObserver(entries=>entries.forEach(({target,intersectionRatio})=>{
   if(intersectionRatio>=0.65)play(target);else target.pause();
 }),{threshold:[0,.65]});
 for(const video of main.querySelectorAll('.sf-clip')){
  video.onpointerenter=()=>play(video);
  previewObserver.observe(video);
 }
}
panel.addEventListener('close',observePreviews);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)main.querySelectorAll('.sf-clip').forEach(v=>v.pause());
 else observePreviews();
});
