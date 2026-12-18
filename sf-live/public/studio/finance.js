'use strict';
const state={},fresh=()=>({member:null,profiles:[],messages:{},cart:[0,0,0],orders:[],wishlist:[],likes:[],bookings:[],social:{},jobs:[],school:{},chairs:[],rentals:[],ledger:[],reviews:[],inbox:[],rules:{}});
const funds={client:50000,pro:150000,salon:200000,school:300000,platform:0,escrow:0,store:0,teacher0:0,teacher1:0,teacher2:0,bank:0,stylist0:0,stylist1:0,stylist2:0,stylist3:0,stylist4:0};
const titles={client:'Client',pro:'Professional',salon:'Salon owner',school:'School',platform:'Stylist Factory',store:'StyleCart',escrow:'Class holds',bank:'Simulated withdrawals',funds:'Test funding'};
teachers.forEach((t,i)=>titles['teacher'+i]=t.name);
people.forEach((t,i)=>titles['stylist'+i]=t[0]+' · '+t[1]);
let revision=0,ready=false,saving=false,checkpoint;
function restore(snapshot){for(const key of Object.keys(state))delete state[key];Object.assign(state,fresh(),snapshot);
 const member=window.sfUser;
 state.member=member?{plan:'Basic',...state.planPreview,...member}:null;
 state.profiles=[];}
restore(null);
function cash(c){return amount(c/100)}
function balance(key){
 return state.ledger.reduce((s,line)=>s+(line.to===key?line.cents:line.from===key?-line.cents:0),funds[key]||0)
}
function transfer(from,to,cents,memo){
 if(from===to||!Object.hasOwn(funds,to)||!Number.isSafeInteger(cents)||cents<1||cents>100000000||from!=='funds'&&(!Object.hasOwn(funds,from)||balance(from)<cents))return false;
 state.ledger.push({id:crypto.randomUUID(),at:new Date().toISOString(),from,to,cents,memo});return true
}
async function fetchStudio(){
 if(!window.sfUser){revision=0;restore(null);checkpoint=structuredClone(state);ready=true;return}
 const r=await fetch('/api/studio',{cache:'no-store',headers:window.sfHeaders()});
 if(!r.ok)throw Error('Could not load the saved workspace.');
 const reply=await r.json();revision=reply.revision;restore(reply.state);checkpoint=structuredClone(state);ready=true
}
async function persist(){
 if(!ready||saving)return false;
 saving=true;
 if(!window.sfUser){saving=false;checkpoint=structuredClone(state);return true}
 const data=structuredClone(state);
 data.member=null;data.profiles=[];
 document.body.setAttribute('aria-busy','true');
 try{
  const res=await fetch('/api/studio',{method:'PUT',headers:window.sfHeaders(),body:JSON.stringify({revision,state:data})});
  const reply=await res.json();
  if(res.status===401){location.reload();return false;}
  if(!res.ok)throw Error(reply.error||'Could not save your changes.');
  revision=reply.revision;checkpoint=data;header();return true;
 }catch(e){
  restore(checkpoint);
  try{await fetchStudio()}catch{ready=false}
  if(ready)render();
  openPanel('Check your changes','<div class="stack"><p>'+esc(e.message)+'</p><p>Review the latest saved version before trying again.</p>'+button('Reload workspace','reload','cta')+'</div>');return false;
 }finally{saving=false;document.body.removeAttribute('aria-busy')}
}
for(const ev of ['submit','click'])document.addEventListener(ev,e=>{if(saving){e.preventDefault();e.stopImmediatePropagation()}},true);
let activeWallet='client';
const walletKey=()=>({Client:'client',Professional:'pro',Salon:'salon',School:'school',Instructor:'teacher0',Mentor:'pro',Apprentice:'client',Seller:'store'}[state.member?.role]||'client');
function walletContents(k){
 const moving=state.ledger.slice().reverse().filter(e=>[e.from,e.to].includes(k));
 const canAdd=['client','school','salon','pro'].includes(k);
 const canWithdraw=/^(pro|salon|stylist\d|teacher\d|store)$/.test(k);
 return '<div class="stack"><div class="sf-credit"><div class="label">'+esc(titles[k])+'</div><h2>'+cash(balance(k))+'</h2><small>Test balance · No real money</small></div>'+
 (canAdd?'<form id="fund" class="row wrap"><label class="mini grow">Add test funds<input name="value" type="number" class="field" required min="1" max="5000" step=".01" value="100"></label><button class="cta">Add funds</button></form>':'')+
 (canWithdraw&&balance(k)>0?button('Preview payout','payout'):'')+
 '<h3>Activity</h3>'+(moving.map(e=>'<div class="spread line"><div class="mini"><b>'+esc(e.memo)+'</b><small>'+new Date(e.at).toLocaleDateString('en-US')+' · '+esc(titles[k===e.to?e.from:e.to])+'</small></div><span class="price">'+(e.to===k?'+':'−')+cash(e.cents)+'</span></div>').join('')||'<p>No transactions yet.</p>')+'</div>'
}
function openWallet(k=walletKey()){
 activeWallet=Object.hasOwn(funds,k)?k:'client';
 openPanel('Wallet',walletContents(activeWallet)+button('All wallets','nav:wallet','bare gold full'))
}
function wallet(){
 main.innerHTML='<section class="inner">'+heading('Practice accounts','Your <em>wallets.</em>','Follow the test money from a deposit through a payout. These balances have no cash value.')+'<div class="sf-wallets">'+Object.keys(funds).map(k=>button('<small>'+esc(titles[k])+'</small><h3>'+cash(balance(k))+'</h3>','wallet:'+k,'sf-balance textleft')).join('')+'</div></section>'
}
function payout(){
 const n=balance(activeWallet),fee=Math.round(n*.01);
 openPanel('Test payout','<div class="stack"><h3>'+cash(n)+' available</h3><p>Compare a weekly payout with an instant transfer. This only updates the test ledger.</p>'+button('Weekly · '+cash(n),'withdraw:weekly','pill')+button('Instant · '+cash(n-fee)+' after 1% fee','withdraw:instant','pill')+'</div>')
}
async function withdraw(mode){
 const n=balance(activeWallet),fee=mode==='instant'?Math.round(n*.01):0;
 if(!n||!transfer(activeWallet,'bank',n-fee,'Test payout · '+mode))return;
 if(fee)transfer(activeWallet,'platform',fee,'Instant payout fee');
 if(await persist())openWallet(activeWallet)
}
async function topUp(f){
 const n=Math.round(Number(f.elements.value.value)*100);
 if(!(n>=100&&n<=500000)||!transfer('funds',activeWallet,n,'Test funds added'))return;
 if(await persist()){if(route==='wallet')wallet();openWallet(activeWallet)}
}
