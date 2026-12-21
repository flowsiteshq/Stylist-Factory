'use strict';
/* StylNet is a private workspace. Shared URLs only work for readers who can open it. */
(() => {
  const kinds = ['All','Clips','Pics','Notes'];
  const sampleClips = [
    {image:'trimmer3', clip:'finish', service:0, label:'Fade'},
    {image:'makeup', clip:'details', service:5, label:'Soft glam'},
    {image:'serum2', clip:'texture', service:3, label:'Curl care'}
  ];
  const byArea = ['All Houston', ...new Set(people.map(p => p[2]))];
  let area = byArea[0], studio = 'Everyone', writing = false;
  const model = () => {
    const data = state.social ||= {};
    data.posts ||= [];
    data.comments ||= [];
    data.hearts ||= [];
    data.follows ||= [];
    return data;
  };
  const who = () => state.member && state.member.status !== 'pending'
    ? {id:String(state.member.id), name:String(state.member.name).slice(0,70)}
    : {id:'guest', name:'Preview guest'};
  const isId = id => Number.isSafeInteger(id) && id>=0;
  const get = id => {
    if(!isId(id))return null;
    if(id < posts.length)return posts[id];
    // Build media references from catalog IDs only, never from authored text.
    const entry = model().posts[id-posts.length];
    if(!entry || !kinds.slice(1).includes(entry.kind) || !isId(entry.service) || !categories[entry.service])return null;
    const clip = entry.kind==='Clips' ? sampleClips[entry.media] : null;
    const img = clip ? clip.image : entry.kind==='Pics' ? categories[entry.media]?.[1] : '';
    return [entry.kind,img,categories[entry.service][5],entry.body,'',entry.service,clip?.clip,entry];
  };
  const replies = id => model().comments.filter(c => c.post===id);
  const follower = pro => model().follows.some(f => f.from===who().id && f.pro===pro);
  const reactions = id => model().hearts.filter(h => h.post===id);
  const mark = (id,iconPath,filled=false) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(filled?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPath+'"/></svg>';
  const bookmark = filled => mark('bookmark','M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z',filled);
  const linkIcon = mark('link','M10 14a5 5 0 0 0 7 .2l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7-.2l-3 3a5 5 0 0 0 7 7l2-2');
  const tagAvatar = (author,pro) => author
    ? '<span class="sn-avatar">'+icon('user')+'</span>'
    : photo(people[pro][3],'avatar');
  const caption = (p) => p[7] ? p[7].name : people[p[2]][0];
  const pressed = (name,id,active,content,cls='') =>
    '<button type="button" aria-label="'+esc(name)+'" title="'+esc(name)+'" aria-pressed="'+active+'" data-do="'+id+'" class="pill sn-toggle '+cls+'">'+content+'</button>';

  function postTile(p,i){
    const [kind,img,pro,body,size,,,author]=p;
    const name=caption(p), badge=kind==='Clips'?icon('play',true)+'0:06':kind==='Pics'?icon('pic'):'';
    const tag=state.likes.includes(i)?'<span class="sn-mark">'+bookmark(true)+'</span>':'';
    const tile=button((img?photo(img):'<q>'+esc(body)+'</q>')+(badge?'<span class="overlay caption">'+badge+'</span>':'')+
      '<span class="by">'+tagAvatar(author,pro)+'<span class="sn-by">'+esc(name)+'</span>'+tag+'</span>',
      'post:'+i,'shot sn-tile '+size+(kind==='Notes'?' note':''),kind+' by '+name+'. '+String(body).slice(0,110));
    const liked=reactions(i).some(h=>h.from===who().id);
    const preview=p[6]?'<video class="sf-clip" muted loop playsinline preload="none" aria-hidden="true" poster="images/'+img+'.webp" src="images/'+p[6]+'.mp4"></video>':'';
    return '<div class="shot sf-cell '+size+'">'+(preview?tile.replace('<img',preview+'<img'):tile)+
      pressed(liked?'Unlike':'Like','sn-heart:'+i,liked,icon('heart',liked),'sf-heart')+'</div>';
  }

  function drawFeed(){
    const host=$('#sn-items');
    if(!host)return;
    const data=model();
    let ids=[...data.posts.keys()].reverse().map(i=>i+posts.length).concat(posts.map((_,i)=>i));
    ids=ids.filter(id=>{
      const p=get(id);
      if(!p||feed!=='All'&&feed!==p[0])return false;
      if(area!==byArea[0]&&people[p[2]][2]!==area)return false;
      if(studio==='Following')return follower(p[2]);
      if(studio==='My posts')return p[7]?.author===who().id;
      return true;
    });
    if(studio==='Most discussed')ids.sort((a,b)=>replies(b).length-replies(a).length);
    host.innerHTML=ids.length?'<div class="gridfeed '+(feed==='All'?'all':'filtered')+'">'+ids.map(id=>postTile(get(id),id)).join('')+'</div>':
      empty(studio==='Following'?'Follow a stylist on a post to see their work here.':studio==='My posts'?'This profile has no posts in this view.':'There are no posts for these filters.','Show all posts','sn-reset');
    observePreviews();
  }
  function network(){
    main.innerHTML='<section class="inner sn-feed"><div class="spread wrap sn-lead">'+
      heading('Community','Styl<em>Net</em>','Discover a look, follow a stylist or book from a post.')+
      button(icon('plus')+'New post','sn-new','cta')+'</div>'+
      '<div class="spread wrap sn-toolbar">'+filterBar(kinds,feed,'filter',['grid','play','pic','note'])+
      '<div class="row sn-refine">'+select('sn-area',byArea,area,'Stylist area')+select('sn-order',['Everyone','Following','Most discussed','My posts'],studio,'Feed view')+'</div></div>'+
      '<div id="sn-items"></div></section>';
    drawFeed();
  }

  function controls(id){
    const liked = reactions(id).some(h=>h.from===who().id), savedLook = state.likes.includes(id);
    return pressed(liked?'Unlike':'Like','sn-heart:'+id,liked,icon('heart',liked)+'<span>'+reactions(id).length+'</span>')+
      pressed(savedLook?'Remove from saved looks':'Save look','like:'+id,savedLook,bookmark(savedLook)+(savedLook?'Saved':'Save look'))+
      button(linkIcon+'Copy link','sn-link:'+id,'pill');
  }
  function followControl(pro){
    const active=follower(pro);
    return pressed((active?'Unfollow ':'Follow ')+people[pro][0],'sn-follow:'+pro,active,active?'Following':'Follow');
  }
  function discussion(id){
    const arr=replies(id);
    return '<div class="spread"><b>Comments ('+arr.length+')</b></div>'+
      (!arr.length?'<small>Be the first to comment on this look.</small>':arr.map(c=>'<div class="sn-reply"><div><strong>'+esc(c.name)+'</strong> '+esc(c.body)+'</div>'+
          (c.from===who().id?button('Remove','sn-remove:'+id+':'+esc(c.id),'bare small','Remove your comment'):'')+'</div>').join(''));
  }
  function post(rawId){
    const id=Number(rawId),p=get(id);
    if(!p){openPanel('StylNet',empty('This post is unavailable.','Browse StylNet','nav:network'));return}
    const [kind,img,pro,body,,service,clip,author]=p;
    const [name,shop,where]=people[pro];
    const media=clip?'<video class="postpic" controls playsinline muted autoplay loop aria-label="'+esc(body)+'" poster="images/'+img+'.webp" src="images/'+clip+'.mp4"></video>':img?photo(img,'postpic',body):'<blockquote>'+esc(body)+'</blockquote>';
    const authorLine=author?'<div class="row">'+tagAvatar(author,pro)+'<div class="sn-by"><b>'+esc(author.name)+'</b><br><small>Tagged service · '+esc(categories[service][0])+'</small></div></div>':'';
    const primary=button(photo(people[pro][3],'avatar')+'<span><b>'+esc(name)+'</b><br><small>'+esc(shop)+' · '+esc(where)+'</small></span>','sn-pro:'+id,'row textleft','View '+name+'’s profile');
    const own=author && author.author===who().id;
    openPanel('StylNet','<article class="sn-post" data-sn="'+id+'"><div class="stack sn-media">'+authorLine+media+
      (img?'<p class="detail sn-copy">'+esc(body)+'</p>':'')+
      '<div class="row sn-actions">'+controls(id)+'</div><div class="sn-link" role="status"></div></div>'+
      '<div class="stack sn-side"><div class="spread sn-person">'+primary+'<span class="sn-follow">'+followControl(pro)+'</span></div>'+
      '<div class="spread"><span>'+esc(categories[service][2])+'</span><span class="price">'+amount(categories[service][3])+'</span></div>'+
      '<div class="row sn-buttons">'+button('View profile','sn-pro:'+id,'pill')+button('Book '+esc(name),'sn-book:'+id,'cta')+'</div>'+
      '<div class="stack sn-talk line" aria-live="polite">'+discussion(id)+'</div>'+
      '<form id="sn-comment" data-post="'+id+'" class="mini"><div class="row"><input required aria-label="Write a comment" name="body" maxlength="300" placeholder="Write a comment" class="field"><button class="cta" type="submit">Post</button></div><small>Comment as '+esc(who().name)+' · Private preview</small></form>'+
      (own?button('Remove my post','sn-delete:'+id,'bare gold'):'')+
      '</div></article>',true);
  }
  function saved(){
    const entries=state.likes.filter(i=>get(i));
    const hearts=model().hearts.filter(h=>h.from===who().id&&get(h.post)).map(h=>button(esc(get(h.post)[3]),'post:'+h.post,'bare textleft')).join('');
    const products=window.sfUser?'<h3>Products</h3>'+(state.wishlist.filter(i=>items[i]).map(i=>button(esc(items[i][0]),'product:'+i,'bare textleft')).join('')||'<p>No products saved yet.</p>'):'';
    openPanel('Saved','<div class="stack"><h3>Liked posts</h3>'+(hearts||'<p>Tap a heart to like a post.</p>')+products+'<h3>Saved posts</h3>'+(entries.length?entries.map(i=>{
      const p=get(i);
      return '<div class="spread">'+button(photo(p[1]||people[p[2]][3],'portrait')+'<span class="mini sn-summary"><b>'+esc(caption(p))+'</b><span>'+esc(p[3])+'</span></span>','post:'+i,'textleft row')+
        button(bookmark(true),'sn-unsave:'+i,'round gold','Unsave look by '+caption(p))+'</div>';
    }).join(''):empty('Open a StylNet post and tap Save look to keep it here.','Browse StylNet','nav:network'))+'</div>');
  }

  function compose(){
    openPanel('New post','<form id="sn-compose" class="stack"><small>Posting as '+esc(who().name)+' · Only visible in this private preview.</small>'+
      '<div class="row sn-types">'+['Pics','Clips','Notes'].map((type,i)=>'<label><input type="radio" name="kind" value="'+type+'" '+(i===0?'checked':'')+'><span class="pill">'+icon(['pic','play','note'][i])+['Photo','Clip','Note'][i]+'</span></label>').join('')+'</div>'+
      '<div class="mini" id="sn-choices"></div>'+
      '<label class="mini"><span id="sn-caption">Caption</span><textarea required maxlength="320" rows="3" name="body" class="field" placeholder="What inspired this look?"></textarea></label>'+
      '<label class="mini">Tag a service<select name="service">'+categories.map(([label,,service,,,person],i)=>'<option value="'+i+'">'+esc(label)+' · '+esc(people[person][0])+'</option>').join('')+'</select></label>'+
      '<button type="submit" class="cta">Post to StylNet</button></form>');
    mediaChoices();
  }
  function mediaChoices(){
    const f=$('#sn-compose'),type=f.elements.kind.value, options=type==='Pics'?categories.map(([label,img],i)=>[label,img,i]):sampleClips.map(c=>[c.label,c.image,c.service]);
    const dest=$('#sn-choices');
    $('#sn-caption').textContent=type==='Notes'?'Your note':'Caption';
    dest.hidden=type==='Notes';
    dest.innerHTML=dest.hidden?'':'<span>Choose a sample '+(type==='Pics'?'photo':'clip')+'</span><div class="sn-assets">'+options.map(([label,img,svc],idx)=>
      '<label><input type="radio" name="asset" value="'+idx+'" aria-label="'+esc(label)+'" data-svc="'+svc+'" '+(idx===0?'checked':'')+'>'+photo(img)+(type==='Clips'?'<span>'+icon('play',true)+' 0:06</span>':'')+'</label>').join('')+'</div>';
    if(!dest.hidden)f.elements.service.value=String(options[0][2]);
  }
  async function mutate(change,done){
    if(writing)return;
    writing=true;
    try{
      change();
      if(await persist())done();
    }finally{writing=false}
  }
  function refresh(id){
    drawFeed();
    if(!$('.sn-post[data-sn="'+id+'"]',panel))return;
    $('.sn-actions',panel).innerHTML=controls(id);
    $('.sn-talk',panel).innerHTML=discussion(id);
    $('.sn-follow',panel).innerHTML=followControl(get(id)[2]);
  }
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='sn-area'){area=el.value;drawFeed()}
    if(el.id==='sn-order'){studio=el.value;drawFeed()}
    if(el.form?.id!=='sn-compose')return;
    if(el.name==='kind')mediaChoices();
    if(el.name==='asset')el.form.elements.service.value=el.dataset.svc;
  });
  document.addEventListener('input',e=>{
    if(['sn-compose','sn-comment'].includes(e.target.form?.id)&&e.target.name==='body')e.target.setCustomValidity('');
  });
  document.addEventListener('submit',e=>{
    const f=e.target;
    if(!['sn-compose','sn-comment'].includes(f.id))return;
    e.preventDefault();
    const author=who(), body=f.elements.body.value.trim();
    if(!body){f.elements.body.setCustomValidity('Write a few words first.');f.elements.body.reportValidity();return}
    if(f.id==='sn-compose'){
      const kind=f.elements.kind.value, media=Number(f.elements.asset?.value||0), service=Number(f.elements.service.value);
      if(!categories[service]||!kinds.slice(1).includes(kind))return;
      mutate(()=>model().posts.push({kind,media,service,body,author:author.id,name:author.name}),()=>{
        if(!f.isConnected)return;
        area=byArea[0];studio='Everyone';feed='All';panel.close();network();
        $('#sn-items').scrollIntoView({block:'start'});notify('Post added to your private feed');
      });
    }else{
      const id=Number(f.dataset.post);if(!get(id))return;
      mutate(()=>model().comments.push({id:crypto.randomUUID(),post:id,name:author.name,from:author.id,body}),()=>{
        f.reset();refresh(id);if(f.isConnected)f.scrollIntoView({block:'nearest'});
      });
    }
  });
  async function copyLink(id){
    const url=new URL(location.href);url.search='';url.hash='network/'+id;
    const target=$('.sn-link',panel);if(!target)return;
    try{await navigator.clipboard.writeText(url.href);target.textContent='Private link copied. Site access is required.'}
    catch{target.innerHTML='<label class="mini">Copy private link<input class="field" readonly value="'+esc(url.href)+'"></label>'; $('input',target).select()}
  }
  function removeDeepLink(){
    if(/^#network\/\d+$/.test(location.hash))history.replaceState(null,'','#network');
  }
  panel.addEventListener('close',removeDeepLink);
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-do]');if(!el)return;
    const [act,key,extra]=el.dataset.do.split(':'), id=Number(key);
    if(act==='filter' && kinds.includes(key) && el.closest('.sn-feed')){feed=key;network();return}
    if(act==='sn-reset'){area=byArea[0];studio='Everyone';feed='All';network();return}
    if(act==='sn-new'){compose();return}
    if(act==='saved'){saved();return}
    if(act==='post'){post(id);return}
    if(act==='sn-follow'){
      const entry=$('.sn-post',panel);if(!entry||!people[id])return;
      mutate(()=>{
        const d=model();
        if(follower(id))d.follows=d.follows.filter(a=>a.pro!==id||a.from!==who().id);
        else d.follows.push({pro:id,from:who().id});
      },()=>refresh(+entry.dataset.sn));
      return;
    }
    if(act!=='like'&&!act.startsWith('sn-'))return;
    const p=get(id);if(!p)return;
    const d=model(),author=who();
    switch(act){
      case 'sn-link':copyLink(id);break;
      case 'sn-pro':showPro(p[2],p[5]);break;
      case 'sn-book':booking(p[5],p[2]);break;
      case 'like':
      case 'sn-unsave':
        mutate(()=>{
          state.likes=state.likes.includes(id)||act==='sn-unsave'?state.likes.filter(k=>k!==id):[id,...state.likes];
        },()=>{
          if(act==='sn-unsave' && panel.open)saved();
          refresh(id);
          const homeTile=$('.block .gridfeed [data-do="post:'+id+'"]');
          if(homeTile)homeTile.outerHTML=postTile(p,id);
        });break;
      case 'sn-heart':
        mutate(()=>{
          if(reactions(id).some(h=>h.from===author.id))d.hearts=d.hearts.filter(h=>h.post!==id||h.from!==author.id);
          else d.hearts.push({post:id,from:author.id});
        },()=>{
          if(el.classList.contains('sf-heart')){
            const active=reactions(id).some(h=>h.from===author.id);
            el.setAttribute('aria-pressed',String(active));
            el.title=active?'Unlike':'Like';
            el.setAttribute('aria-label',el.title);
            el.innerHTML=icon('heart',active);
          }else{
            refresh(id);
            if(route==='home')home();
          }
        });break;
      case 'sn-remove':
        mutate(()=>{d.comments=d.comments.filter(c=>c.post!==id||c.id!==extra||c.from!==author.id)},()=>refresh(id));break;
      case 'sn-delete':
        if(p[7]?.author===author.id)openPanel('Remove this post?','<div class="stack"><p>This also removes its comments and reactions from your private feed.</p>'+button('Keep post','post:'+id)+button('Remove post','sn-confirm:'+id,'cta')+'</div>');
        break;
      case 'sn-confirm':
        if(p[7]?.author!==author.id)return;
        mutate(()=>{
          d.posts[id-posts.length]=null;
          d.comments=d.comments.filter(c=>c.post!==id);
          d.hearts=d.hearts.filter(h=>h.post!==id);
          state.likes=state.likes.filter(k=>k!==id);
        },()=>{panel.close();drawFeed()});break;
    }
  });
  Object.assign(window,{setFeedArea:value=>{if(byArea.includes(value))area=value},network,postTile,post,saved});
})();
