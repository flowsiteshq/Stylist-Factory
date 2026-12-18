'use strict';
(() => {
 const auth='/api/auth/';
 let current=null,googleScript,configured=null,lastButton=null;
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('sf-account'):null;
 if(channel)channel.onmessage=()=>location.reload();
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 window.sfUser=null;
 window.sfGoogleEnabled=false;
 const headers=()=>({'Content-Type':'application/json','X-Studio':'private-v2','X-Account':window.sfUser?.id||'guest'});
 window.sfHeaders=headers;
 async function getSession(){
  const res=await fetch(auth+'session',{cache:'no-store'});
  if(!res.ok)throw Error('The account service is unavailable.');
  return await res.json()
 }
 window.sfSession=async()=>{
  current=await getSession();
  window.sfUser=current.user;
  window.sfGoogleEnabled=!!current.googleClientId;
  return current;
 };
 window.sfBegin=async()=>{
  await window.sfSession();
  await fetchStudio();
 };
 window.sfAuthPost=async(operation,body)=>{
  const response=await fetch(auth+operation,{method:'POST',headers:headers(),body:JSON.stringify(body)});
  const result=await response.json();
  if(!response.ok){
   if(operation==='google'||operation==='link-google'){
    current=await getSession();
    if(lastButton?.isConnected&&configured)await window.sfGoogleButton(lastButton,configured);
   }
   throw Error(result.error||'Unable to process this request.');
  }
  if(operation==='google' && result.onboard)current=await getSession();
  return result
 };
 window.sfSignedIn=async newUser=>{
  const navigating=window.sfUser?.id!==newUser?.id;
  window.sfUser=newUser;
  if(navigating){
   channel?.postMessage('changed');
   if(!newUser)window.google?.accounts?.id.disableAutoSelect();
   location.replace(location.pathname+(newUser?'#account':'#home'));
   location.reload();
   return
  }
  await window.sfBegin();navigate('account')
 };
 window.sfGoogleButton=async(el,callback)=>{
  if(!current?.googleClientId)return false;
  configured=callback;lastButton=el;
  if(!googleScript){
   googleScript=new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.onload=resolve;tag.onerror=()=>{tag.remove();googleScript=null;reject(new Error('Could not load Google Sign-In.'))};
    tag.src='https://accounts.google.com/gsi/client';tag.async=true;
    document.head.append(tag);
   });
  }
  await googleScript;
  if(!el.isConnected||lastButton!==el)return false;
  const fresh=await getSession();
  if(!el.isConnected||lastButton!==el)return false;
  if(fresh.user?.id!==window.sfUser?.id){location.reload();return false}
  current=fresh;
  const id=window.google.accounts.id;
  id.initialize({client_id:current.googleClientId,nonce:current.nonce,ux_mode:'popup',auto_select:false,callback:({credential})=>{if(el.isConnected)callback(credential)}});
  el.replaceChildren();
  id.renderButton(el,{type:'standard',theme:'filled_black',size:'large',text:'continue_with',shape:'rectangular',logo_alignment:'left',width:Math.max(200,Math.min(400,Math.floor(el.clientWidth)))});
  return true
 };
 window.account=function(){
  window.SFAuth.account();
  if(!window.sfUser?.adminRole)return;
  const box=document.querySelector('.sfa-top');
  if(box)box.insertAdjacentHTML('beforeend','<a class="pill" href="/admin">Admin dashboard</a>');
 };
})();
