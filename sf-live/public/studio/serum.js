/* Interactive, dependency-free surface-of-revolution renderer. The meridian
   is in millimetres. Each orthographic camera ray intersects the near and
   far sides of the turned profile. Moving the view also moves the softboxes. */
(() => {
  const {PI,sin,cos,abs,max,min,sqrt,atan2,pow} = Math;
  const clamp = (x,a,b)=>max(a,min(b,x));
  const bell = x=>1/(1+x*x);
  const ring = (x,x0,w)=>bell((x-x0)/w);
  // radius, height. The seam, collar, knurl and rubber tip are separate materials.
  const profile = [
    [0,0],[14,0],[15,.2],[15.8,.6],[16.2,1.3],[16.35,2.6],
    [16.35,49],[16.22,50.8],[15.7,52.5],[14.9,53.9],[13.8,55.1],
    [12,56.5],[10,57.4],[9.2,58.1],[8.9,59.2],[8.9,61],[9.7,61.2],
    [9.9,61.6],[9.9,62.2],[10.4,62.35],[10.5,62.85],[10.2,63.1],
    [10.4,63.7],[10.0,77.3],[9.7,77.9],[9,78.1],[5.25,78.1],
    [5.15,78.6],[5.15,92.85]
  ];
  for(let i=1;i<=16;i++)profile.push([5.15*cos(i*PI/32),92.85+5.15*sin(i*PI/32)]);
  const surface=profile.map(([r,h],i)=>{
    const a=profile[max(i-1,0)], b=profile[min(i+1,profile.length-1)];
    const t=atan2(a[0]-b[0],b[1]-a[1]);
    return {r,h,nr:cos(t),ny:sin(t)};
  });
  function backdrop(ctx,s,y0) {
    const g=ctx.createLinearGradient(38,-60,78,52);
    [[0,'#aa8769'],[.28,'#d4ae89'],[.37,'#f9e1bc'],[.55,'#f4d3ab'],
    [.58,'#e6c19a'],[.69,'#f7ddb7'],[1,'#c8a381']].forEach(([p,c])=>g.addColorStop(p,c));
    ctx.fillStyle=g; ctx.fillRect(-60,-60,120,120);
    const floor=ctx.createLinearGradient(0,20,0,60);
    floor.addColorStop(0,'rgba(243,217,183,0)');floor.addColorStop(.6,'#ebc99f');floor.addColorStop(1,'#f7deb9');
    ctx.fillStyle=floor;ctx.fillRect(-60,20,120,40);
    function shadow(x,y,w,h,color){
      ctx.save();ctx.translate(x,y);ctx.scale(w,h);
      const grad=ctx.createRadialGradient(0,0,0,0,0,1);
      grad.addColorStop(0,color);grad.addColorStop(1,'rgba(83,42,15,0)');
      ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    shadow(-25,y0+1,65,7,'rgba(93,41,6,.38)');
    shadow(0,y0+1,24,4.2,'rgba(58,22,4,.8)');
    shadow(-17,y0+.9,16,1.4,'rgba(255,156,22,.8)');
  }
  function paint(cv, yaw, pitch, size) {
    if(cv.width!==size)cv.width=cv.height=size;
    const c=cv.getContext('2d',{willReadFrequently:true}), scale=size/118;
    const cp=cos(pitch),sp=sin(pitch);
    c.setTransform(scale,0,0,scale,size/2,size/2);
    backdrop(c,scale,49*cp);
    const left=Math.floor(size/2-16.4*scale);
    const img=c.getImageData(left,0,size-2*left,size),w=img.width,p=img.data;
    const key=.78+.42*sin(yaw), back=-1.05+.27*cos(yaw);
    const offset=1.4*sin(yaw), light=sin(yaw+.3);
    for(let col=0;col<w;col++){
      const x=(col+.5-w/2)/scale,ax=abs(x);
      for(const side of [-1,1]){
        for(let k=1;k<surface.length;k++){
          const a=surface[k-1], b=surface[k];
          if(ax>max(a.r,b.r))continue;
          const za=side*sqrt(max(0,a.r*a.r-x*x)),zb=side*sqrt(max(0,b.r*b.r-x*x));
          let ha=a.h,hb=b.h;
          if(ax>a.r)ha+=(hb-ha)*(ax-a.r)/(b.r-a.r);
          if(ax>b.r)hb+=(ha-hb)*(ax-b.r)/(a.r-b.r);
          const ya=size/2+((49-ha)*cp+za*sp)*scale,yb=size/2+((49-hb)*cp+zb*sp)*scale;
          if((ya-yb)*side<=0)continue;
          const start=Math.ceil(min(ya,yb)-.5),end=Math.ceil(max(ya,yb)-.5);
          // Shade projected strips of the lathed mesh in view space.
          for(let row=start;row<end;row++){
            const t=(row+.5-ya)/(yb-ya), h=ha+(hb-ha)*t,z=za+(zb-za)*t;
            const u=x/(sqrt(x*x+z*z)||1), ang=atan2(x,z);
            const nr=a.nr+(b.nr-a.nr)*t, ny=a.ny+(b.ny-a.ny)*t;
            const edge=pow(abs(u),6);
            const nx=nr*u,nz=nr*z/(sqrt(x*x+z*z)||1);
            let r,g,bv;
            if(h>=62.3) {
              const rib=h>63.35&&h<77.45 ? sin(48*(ang+yaw))*.24*max(0,1-edge) : 0;
              const soft=max(0,nx*.65+ny*.61+nz*.45);
              const highlight=ring(ang+rib,key,.31)*(.7+.3*ny);
              const curl=ring(ang+rib,back,.14);
              let v=7+12*soft+70*highlight+39*curl+8*edge;
              if(h<78.1) v+=(rib*47)+ring(h,62.8,.17)*50-ring(h,63.25,.18)*14;
              else v=8+16*soft+30*highlight+19*curl+43*pow(max(0,nx*.67+ny*.49+nz*.55),22);
              r=v*1.1;g=v;bv=v*.93;
            } else {
              // Amber transmission, concave glass base, meniscus and immersed pipette.
              const depth=max(0,1-u*u),curve=1-depth;
              const glow=ring(h,15+5*light,22)*ring(u,-.34+.38*light,.77);
              const lit=clamp((h-1.8)*.48,0,1)*clamp((55-h)*.18,0,1);
              const body=(.21+.75*glow+.18*curve)*lit*(1-.93*edge);
              r=29+159*body;g=9+68*body*body;bv=1+6*body;
              const level=49.1-.86*sp*z;
              const ybottle=4.7+sp*z;
              const dark=ring(h,level,.58)*.84+ring(h,ybottle,.65)*.65+ring(h,60.6,.54)*.73;
              r*=1-dark;g*=1-dark;
              const amber=75*ring(h,ybottle+1,.68)*depth+45*ring(h,level+.86,.24)*depth+
                68*ring(u,-.64+.14*light,.08)*lit;
              r+=amber;g+=amber*.47;
              const dx=abs(x-offset*(59-h)/49), tube=1.84+.87*clamp((h-11)*.8,0,1);
              if(h>9&&h<59 && dx<tube+.65){
                const on=clamp((h-9)*2,0,1);
                const rim=(ring(dx,tube,.19)*135-ring(dx,tube-.42,.24)*63+ring(dx,.92,.21)*34)*on;
                r+=rim;g+=rim*.56;bv+=rim*.2;
              }
              const shoulder=pow(max(0,nx*.62+ny*.58+nz*.53),25);
              const streak=(ring(ang,key,.038)*120+ring(ang,key+.095,.019)*70+
                ring(ang,back,.035)*80+ring(ang,key,.18)*30)*(1-abs(ny)*.78);
              const spec=streak*(.53+.47*ring(h,44,18))+shoulder*180+edge*24;
              r+=spec;g+=spec*.89;bv+=spec*.79;
            }
            const i=4*(row*w+col);
            p[i]=r;p[i+1]=g;p[i+2]=bv;
          }
        }
      }
    }
    c.putImageData(img,left,0);
  }
  window.renderSerum=function(el){
    const cv=document.createElement('canvas');
    cv.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab;border-radius:inherit';
    cv.tabIndex=0;cv.setAttribute('role','img');
    cv.setAttribute('aria-label','3D amber serum bottle. Drag or use arrow keys to rotate. Home resets the view.');
    el.replaceChildren(cv);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let yaw=0,pitch=.09,drag=null,raf=0,alive=true,last=0,started=0,auto=!reduced.matches;
    const stop=()=>{auto=false;};
    function draw(now){
      raf=0;
      if(!alive||!cv.isConnected){dispose();return;}
      if(!started)started=now;
      if(auto&&now-last<32){update();return;}
      if(auto){
        const f=min(1,(now-started)/2900);
        yaw=2*PI*(1-(1-f)**2);pitch=.09+.10*sin(PI*f);
        if(f===1)stop();
      }
      const wanted=Math.ceil(cv.clientWidth*devicePixelRatio);
      const n=auto||drag ? clamp(wanted,300,420):clamp(wanted,440,1000);
      paint(cv,yaw,pitch,n+(n%2));last=now;
      if(auto)update();
    }
    function update(){if(alive&&!raf)raf=requestAnimationFrame(draw);}
    function dispose(){
      if(!alive)return;
      alive=false;cancelAnimationFrame(raf);resize.disconnect();watch.disconnect();
      events.abort();
    }
    const events=new AbortController();
    const on=(name,fn)=>cv.addEventListener(name,fn,{signal:events.signal});
    on('pointerdown',e=>{
      if(drag||e.button!==0)return;
      stop();cv.setPointerCapture(e.pointerId);cv.style.cursor='grabbing';
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
    });
    on('pointermove',e=>{
      if(drag?.id!==e.pointerId)return;
      yaw=drag.yaw+(e.clientX-drag.x)*2*PI/cv.clientWidth;
      pitch=clamp(drag.pitch+(e.clientY-drag.y)/cv.clientHeight,-.18,.47);
      update();
    });
    on('lostpointercapture',()=>{drag=null;cv.style.cursor='grab';update();});
    on('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
      stop();e.preventDefault();e.stopPropagation();
      if(e.key==='Home'){yaw=0;pitch=.09;}
      else if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=e.key==='ArrowLeft'?-.38:.38;
      else pitch=clamp(pitch+(e.key==='ArrowUp'?.065:-.065),-.18,.47);
      update();
    });
    reduced.addEventListener('change',()=>{if(reduced.matches)stop();update();},{signal:events.signal});
    const resize=new ResizeObserver(update);resize.observe(cv);
    const watch=new MutationObserver(()=>{if(!cv.isConnected||cv.parentElement!==el)dispose();});
    watch.observe(document.documentElement,{subtree:true,childList:true});
    update();
    return dispose;
  };
})();
