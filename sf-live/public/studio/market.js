'use strict';
// STYLCART runs on the same private demo ledger as appointments and rentals.
(() => {
  const catalog = [
    { rating: 4.9, stock: 8, tags: 'haircare oil treatment', newest: 2 },
    { rating: 4.8, stock: 10, tags: 'haircare cream curls coils', newest: 1 },
    { rating: 4.7, stock: 4, tags: 'barbering supplies clippers salon tools', newest: 3 }
  ];
  const sorts = ['Featured','New arrivals','Best rated','Price low to high','Price high to low'];
  const priceBands = ['All prices','Under $14','$14 to $50','Over $50'];
  const ratingBands = ['All ratings','4.8 & up','4.9 & up'];
  const methods = {
    pickup: {name:'Studio pickup', fee:0, where:'Luxe Studio · Montrose, Houston', path:['Order received','Preparing','Ready for pickup','Picked up']},
    ship: {name:'Standard shipping', fee:495, where:'Sample address · Houston, TX', path:['Order received','Packed','Shipped','Delivered']}
  };
  let priceBand=0, ratingBand=0, inStock=false, focusItem=0, quantity=1, view=0, busy=false;
  let fulfillment='pickup';
  const cents = i=>Math.round(items[i][2]*100);
  const money = n=>amount(n/100);
  const stock = i=>Math.max(0,catalog[i].stock-state.orders.reduce((sold,o)=>sold+(o.lines?.find(l=>l.item===i)?.qty||0),0));
  const available = i=>Math.max(0,stock(i)-state.cart[i]);
  const wish = i=>state.wishlist.includes(i);
  const wishButton=(i,large=false)=>!window.sfUser?'':button(icon('heart',wish(i))+(large?(wish(i)?'In wishlist':'Save to wishlist'):''),
    'market-wish:'+i,(large?'bare':'round mk-heart')+(wish(i)?' saved':''),(wish(i)?'Remove from wishlist, ':'Add to wishlist, ')+items[i][0]);
  function productStill(i,cls=''){
    return '<span class="packshot pack-'+i+' '+cls+'">'+photo('sf-trio','',items[i][0])+'</span>';
  }
  function products(ids){
    return '<div class="trio products">'+ids.map(i=>{
      const [name,img,price,cat]=items[i];
      const pic='<span class="frame">'+productStill(i)+(i===0?'<span class="caption mk-3d">'+icon('cube')+'3D</span>':'')+'</span>';
      return '<article class="item mk-card">'+button(pic+
        '<span class="spread"><b class="tilelabel">'+esc(name)+'</b><span class="price">'+amount(price)+'</span></span>'+
        '<span class="row wrap mk-meta"><small>'+esc(cat)+'</small>'+rate(catalog[i].rating)+
        (stock(i)<=3?'<small class="gold">'+(stock(i)?stock(i)+' left':'Sold out')+'</small>':'')+'</span>',
        'product:'+i,'full textleft')+wishButton(i)+'</article>';
    }).join('')+'</div>';
  }
  function shop(){
    main.innerHTML='<div class="inner mk-shop">'+shopHero(false)+
      '<div class="list-tools">'+searchBox('Search products',term)+select('sort',sorts,sort,'Sort products')+
      (window.sfUser?button(icon('bag')+'My orders','market-orders','bare gold'):'')+'</div>'+
      '<div class="spread wrap mk-options"><div id="productTypes"></div>'+
      '<details class="mk-filters"><summary>Filters <span id="mkCount"></span>'+icon('down')+'</summary><div class="mini">'+
      select('mkPrice',priceBands,priceBands[priceBand],'Price range')+select('mkRating',ratingBands,ratingBands[ratingBand],'Minimum rating')+
      '<label class="row"><input type="checkbox" id="mkStock" '+(inStock?'checked':'')+'> In stock only</label>'+
      button('Clear filters','resetShop','bare gold')+'</div></details></div>'+
      '<section id="results" aria-live="polite"></section></div>';
    shopResults();
  }
  function shopResults(){
    if(!$('#productTypes'))return;
    $('#productTypes').innerHTML=filterBar(['All','Hair care','Barbering',...(window.sfUser?['Wishlist']:[])],shopType,'shopFilter');
    const filters=Number(!!priceBand)+Number(!!ratingBand)+Number(inStock);
    $('#mkCount').textContent=filters?'('+filters+')':'';
    const ids=items.map((_,i)=>i).filter(i=>{
      const price=cents(i);
      return (shopType==='All'||items[i][3]===shopType||(shopType==='Wishlist'&&wish(i)))&&
        matches([items[i][0],items[i][3],items[i][4],catalog[i].tags].join(' '),term)&&
        [true,price<1400,price>=1400&&price<=5000,price>5000][priceBand]&&
        catalog[i].rating>=[0,4.8,4.9][ratingBand]&&(!inStock||stock(i)>0);
    });
    if(sort==='New arrivals')ids.sort((a,b)=>catalog[b].newest-catalog[a].newest);
    if(sort==='Best rated')ids.sort((a,b)=>catalog[b].rating-catalog[a].rating);
    if(sort.startsWith('Price'))ids.sort((a,b)=>(cents(a)-cents(b))*(sort==='Price low to high'?1:-1));
    const message=shopType==='Wishlist'&&!state.wishlist.length?'Select the heart on a product to keep it here.':'No products match these filters.';
    $('#results').innerHTML=ids.length?products(ids):empty(message,'Show all products','resetShop');
  }
  function updateCards(){
    if(route==='shop')shopResults();
    else $$('.mk-card .mk-heart',main).forEach(el=>{el.outerHTML=wishButton(Number(el.dataset.do.split(':')[1]))});
  }
  function gallery(){
    const [name,key,,,,,result]=items[focusItem];
    const shots=[key+'1',key+'2',key+'3',result];
    const descriptions=['Product','Detail','In use','Finished look'];
    const display=$('.gallery',panel);
    display.innerHTML=(view===0?productStill(focusItem):photo(shots[view],'',name+' · '+descriptions[view]))+(focusItem===0&&typeof window.renderSerum==='function'?button(icon('cube')+'View in 3D','rotate','pill'):'');
    $('.thumbs',panel).innerHTML=shots.map((im,i)=>i===view?'':button((i===0?productStill(focusItem):photo(im)),'shot:'+i,'','Show '+descriptions[i])).join('');
  }
  function stepper(q,id,max){
    const control=(name,symbol,label,disabled)=>'<button type="button" class="round" data-do="'+name+':'+id+'" aria-label="'+label+' quantity" '+(disabled?'disabled':'')+'>'+icon(symbol)+'</button>';
    return '<div class="row stepper">'+control('dec','minus','Decrease',q<=1)+'<b aria-live="polite">'+q+'</b>'+control('inc','plus','Increase',q>=max)+'</div>';
  }
  function product(i){
    if(!items[i])return;
    focusItem=i;quantity=1;view=0;
    const [name,,price,cat,desc,size]=items[i], left=available(i);
    openPanel('STYLCART','<div class="buygrid mk-detail"><div class="mini"><div class="gallery"></div><div class="thumbs"></div></div>'+
      '<div class="stack"><div class="spread wrap"><div class="label">'+esc(cat)+'</div>'+rate(catalog[i].rating)+'</div>'+
      '<h3>'+esc(name)+'</h3><span class="price detail">'+amount(price)+'</span><p>'+esc(desc)+'</p>'+
      '<small>'+esc(size)+' · '+stock(i)+' in stock'+(state.cart[i]?' · '+state.cart[i]+' in bag':'')+'</small>'+
      (left?'<div class="spread line"><span>Quantity</span><div id="mkUnit">'+stepper(quantity,'new',left)+'</div></div>'+button(icon('bag')+'Add to bag','add','cta'):
        state.cart[i]?button(icon('bag')+'View bag','bag','cta'):'<p>Sold out</p>')+
      '<div id="mkWish">'+wishButton(i,true)+'</div></div></div>',true);
    gallery();
  }
  function quote(){
    const lines=state.cart.flatMap((qty,item)=>qty?[{item,qty,unitCents:cents(item)}]:[]);
    const subtotalCents=lines.reduce((sum,l)=>sum+l.qty*l.unitCents,0);
    const shippingCents=methods[fulfillment].fee;
    const valid=lines.length>0&&lines.every(l=>Number.isInteger(l.qty)&&l.qty>0&&l.qty<=stock(l.item));
    return {lines,subtotalCents,shippingCents,totalCents:subtotalCents+shippingCents,valid};
  }
  function cartLine({item:i,qty:q,unitCents:price},editable){
    return '<div class="draweritem mk-line">'+productStill(i,'portrait')+
      '<div class="mini"><div class="spread wrap"><b>'+(editable?'':q+' × ')+esc(items[i][0])+'</b><span class="price">'+money(q*price)+'</span></div>'+
      (editable?'<div class="spread wrap">'+stepper(q,i,stock(i))+button('Remove','remove:'+i,'bare small')+'</div>'+
        (q>stock(i)?'<small>Only '+stock(i)+' in stock. Adjust your bag to continue.</small>':''):'<small>'+money(price)+' each</small>')+
      '</div></div>';
  }
  function bag(){
    const {lines,subtotalCents,valid}=quote();
    openPanel('Shopping bag',lines.length?'<div class="stack"><div>'+lines.map(l=>cartLine(l,true)).join('')+'</div>'+
      '<div class="spread detail"><b>Subtotal</b><b>'+money(subtotalCents)+'</b></div>'+
      '<small>Choose pickup or shipping at checkout. All funds and orders are simulated.</small>'+
      (valid?button('Review checkout','market-checkout','cta'):'')+
      button('Continue shopping','nav:shop','bare')+'</div>':empty('Your bag is empty.','Explore STYLCART','nav:shop'));
  }
  const totals=o=>'<div class="mini"><div class="spread"><span>Subtotal</span><span>'+money(o.subtotalCents)+'</span></div>'+
    '<div class="spread"><span>'+methods[o.method].name+'</span><span>'+(o.shippingCents?money(o.shippingCents):'Free')+'</span></div>'+
    '<div class="spread detail line"><b>Total</b><b>'+money(o.totalCents)+'</b></div></div>';
  function checkout(){
    const q=quote();if(!q.valid)return bag();
    const funds=balance('client');
    openPanel('Review order','<div class="stack"><div class="spread"><b>Your items</b>'+button('Edit bag','bag','bare gold')+'</div>'+
      '<div>'+q.lines.map(l=>cartLine(l,false)).join('')+'</div>'+
      '<fieldset class="group"><legend>How would you like your order?</legend><div class="mini">'+
      Object.entries(methods).map(([id,m])=>'<label class="row mk-method"><input name="mkMethod" type="radio" value="'+id+'" '+(fulfillment===id?'checked':'')+'>'+
      '<span><b>'+m.name+'</b><small>'+m.where+'</small></span><span class="price">'+(m.fee?money(m.fee):'Free')+'</span></label>').join('')+'</div></fieldset>'+
      totals({...q,method:fulfillment})+
      '<div class="spread"><span>Demo client wallet</span><span>'+money(funds)+'</span></div>'+
      (funds>=q.totalCents?button('Pay '+money(q.totalCents)+' with demo wallet','order','cta'):
      '<p>Add '+money(q.totalCents-funds)+' to your demo wallet to continue.</p>'+button('View wallet','market-wallet','cta'))+
      '<small>No real charge, pickup or shipment will be created.</small></div>');
  }
  async function order(){
    const q=quote();if(!q.valid)return bag();
    const id='SC-'+crypto.randomUUID().split('-')[0].toUpperCase();
    if(!transfer('client','store',q.totalCents,'StyleCart order '+id))return checkout();
    const label=q.lines.map(l=>l.qty+' × '+items[l.item][0]).join(', ');
    state.orders.unshift({id,label,date:dateKey(),total:q.totalCents/100,method:fulfillment,lines:q.lines,subtotalCents:q.subtotalCents,
      shippingCents:q.shippingCents,totalCents:q.totalCents,events:[Date.now()]});
    state.cart=items.map(()=>0);
    if(!await persist())return;
    updateCards();fulfillment='pickup';receipt(id,true);
  }
  function ordersView(){
    return state.orders.map(o=>{
      const method=methods[o.method];
      const current=method&&o.events?method.path[o.events.length-1]:'Saved preview';
      return '<div class="mini line mk-history"><div class="spread wrap"><b>'+esc(o.id||'Sample order')+'</b>'+
        '<span class="gold">'+esc(current)+'</span></div><p>'+esc(o.label)+'</p><div class="spread wrap"><small>'+esc(o.date)+' · '+amount(o.total)+'</small>'+
        (method&&o.events?button('Track order','market-track:'+esc(o.id),'bare gold'):'')+'</div></div>';
    }).join('')||empty('Orders and their progress will appear here.','Explore STYLCART','nav:shop');
  }
  function receipt(id,justPaid=false){
    const o=state.orders.find(v=>v.id===id);if(!o)return;
    const m=methods[o.method],step=o.events.length;
    const timeline=m.path.map((label,i)=>'<li class="'+(step>i?'mk-done':'')+'"><span>'+label+'</span>'+
      (step>i?'<small>'+esc(new Date(o.events[i]).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+'</small>':'')+'</li>').join('');
    openPanel(justPaid?'Demo order placed':'Order details','<div class="stack">'+
      '<div class="spread wrap"><b>'+esc(id)+'</b><span class="gold">'+m.path[step-1]+'</span></div>'+
      '<div>'+o.lines.map(l=>cartLine(l,false)).join('')+'</div>'+totals(o)+
      '<small>Paid with demo wallet · '+esc(o.date)+'<br>'+m.where+'</small>'+
      '<ol class="mk-tracking">'+timeline+'</ol>'+
      (step<m.path.length?'<div class="mini"><small>Try the seller’s next fulfillment step. No shipment will be created.</small>'+
        button('Simulate “'+m.path[step]+'”','market-advance:'+esc(id)+':'+step,'pill full')+'</div>':'<small>Demo fulfillment complete.</small>')+
      '<div class="spread wrap">'+button('My orders','market-orders','bare gold')+button('View wallet','market-wallet','bare gold')+'</div></div>');
  }
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.name==='mkMethod'&&Object.hasOwn(methods,el.value)){
      fulfillment=el.value;
      const scroll=panel.scrollTop;
      checkout();panel.scrollTop=scroll;
      $('input[name="mkMethod"]:checked',panel)?.focus({preventScroll:true});
      return;
    }
    switch(el.id){
      case 'sort': sort=el.value;break;
      case 'mkPrice':priceBand=el.selectedIndex;break;
      case 'mkRating':ratingBand=el.selectedIndex;break;
      case 'mkStock':inStock=el.checked;break;
      default:return;
    }
    shopResults();
  });
  document.addEventListener('click',async e=>{
    const el=e.target.closest('[data-do]');if(!el||busy)return;
    const [act,key,step]=el.dataset.do.split(':'),i=Number(key);
    if(!window.sfUser && ['market-wish','market-orders','market-checkout','market-wallet','market-track','market-advance','order'].includes(act))return navigate('signin');
    switch(act){
      case 'shopFilter':shopType=key;shopResults();return;
      case 'resetShop':shopType='All';sort='Featured';term='';inStock=false;priceBand=ratingBand=0;shop();return;
      case 'product':product(i);return;
      case 'shot':view=i;gallery();return;
      case 'rotate':{
        const holder=$('.gallery',panel);holder.innerHTML='<div class="model"></div>'+button('Photos','photos','pill');
        window.renderSerum($('.model',panel));return;
      }
      case 'photos':gallery();return;
      case 'bag':bag();return;
      case 'market-orders':openPanel('My orders','<div class="stack">'+ordersView()+'</div>');return;
      case 'market-checkout':checkout();return;
      case 'market-wallet':openWallet('client');return;
      case 'market-track':receipt(key);return;
      case 'inc':case 'dec':
        if(key==='new'){
          quantity=Math.max(1,Math.min(available(focusItem),quantity+(act==='inc'?1:-1)));
          $('#mkUnit',panel).innerHTML=stepper(quantity,'new',available(focusItem));return;
        }
        break;
      case 'market-advance':case 'market-wish':case 'order':case 'remove':case 'add':break;
      default:return;
    }
    busy=true;
    try{
      if(act==='order')return await order();
      if(act==='market-advance'){
        const o=state.orders.find(v=>v.id===key);
        if(!o||o.events.length!==Number(step)||o.events.length>=methods[o.method].path.length)return;
        o.events.push(Date.now());
        if(await persist()){
          if(route==='activity'&&typeof activity==='function')activity();
          receipt(key);
        }
        return;
      }
      if(act==='market-wish'){
        state.wishlist=wish(i)?state.wishlist.filter(j=>j!==i):[i,...state.wishlist];
        if(await persist()){
          updateCards();
          const toggle=$('#mkWish',panel);
          if(toggle)toggle.innerHTML=wishButton(focusItem,true);
        }
        return;
      }
      if(act==='add'){
        if(quantity<=0||quantity>available(focusItem))return product(focusItem);
        state.cart[focusItem]+=quantity;
      }else if(items[i]){
        state.cart[i]=act==='remove'?0:Math.min(stock(i),Math.max(1,state.cart[i]+(act==='inc'?1:-1)));
      }else return;
      if(await persist())bag();
    }finally{busy=false}
  });
  Object.assign(window,{products,shop,shopResults,product,bag,ordersView});
})();
