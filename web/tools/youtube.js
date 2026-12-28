{
const {get,set,on,patch,pos,svg,time}=Notch,EMPTY={id:'',title:'',channel:'',art:'',len:0,pos:0,at:0,playing:false,rate:1,app:''};
const safe=u=>/^(https:|notch:|data:image\/)/.test(u||'')?u:'';
const where=()=>pos('video');

// The Mac is the truth. After a press its older reports are held back for a moment, then the newest one settles it.
let state='none',held=0;
const settle=()=>{const m=Native.last('media');if(!m)return;state=m.status;
 set('video',m.status==='ok'?{id:m.videoId||m.title,title:m.title,channel:m.channel,art:safe(m.art)||(m.videoId?`https://i.ytimg.com/vi/${m.videoId}/mqdefault.jpg`:''),
  len:m.len,pos:m.pos,at:m.at,playing:m.playing,rate:m.rate,app:m.app,url:m.url}:{...EMPTY})};
Native.on('media',()=>{if(!held)settle()});
const hold=()=>{clearTimeout(held);held=setTimeout(()=>{held=0;settle()},900)};
const ask=(name,args)=>{hold();Native.send(name,args)};
const toggle=()=>{const v=get('video');if(!v.id)return;patch('video',{pos:where(),at:Date.now(),playing:!v.playing});ask(v.playing?'media.pause':'media.play')};
const seek=s=>{const v=get('video');if(!v.len)return;s=Math.max(0,Math.min(v.len,s));patch('video',{pos:s,at:Date.now()});ask('media.seek',{pos:s})};
const next=()=>Native.send('media.next'),prev=()=>Native.send('media.prev');
Notch.video={toggle,seek,next,prev};

// Two colours from the picture, left and right half, a little stronger than they are. Pictures from other sites cannot be read: the palette's own then.
const glow=img=>{try{const c=document.createElement('canvas');c.width=2;c.height=1;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(img,0,0,2,1);const d=x.getImageData(0,0,2,1).data;
 return[0,4].map(i=>{const p=[d[i],d[i+1],d[i+2]],m=(p[0]+p[1]+p[2])/3;return`rgb(${p.map(n=>Math.max(0,Math.min(255,m+(n-m)*1.6+24))|0)})`})}catch{return['','']}};

const TV='<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>';
const toggleIcon=svg('<path class="tri" d="m8 5 11 7-11 7z"/><path class="b1" d="M8 6v12"/><path class="b2" d="M16 6v12"/>');
const hop=side=>`<svg class="hop ${side}" viewBox="0 0 44 24" aria-hidden="true">${[8,20,32].map(x=>`<path d="m${x-3} 5 7 7-7 7"/>`).join('')}</svg>`;
Notch.tool({id:'youtube',name:'YouTube',icon:TV,
mount(el,ctx){
 el.innerHTML=`<div class="spill"><i></i><i></i></div>
<div class="screen"><span class="glass"></span><p class="say"></p>${hop('l')}${hop('r')}<span class="now"></span><span class="big">${toggleIcon}</span></div>
<button class="meta"><b></b><span class="dim"></span></button>
<div class="seek num"><span></span><span></span></div>
<div class="ctl"><button class="round" aria-label="Previous">${svg('M18 6v12l-9-6zM6 6v12')}</button><button class="round" aria-label="Back 10 seconds">${svg(Notch.ten())}</button><button class="round main">${toggleIcon}</button><button class="round" aria-label="Forward 10 seconds">${svg(Notch.ten(1))}</button><button class="round" aria-label="Next">${svg('M6 6v12l9-6zM18 6v12')}</button><button class="btn main go">Open YouTube</button></div>
<div class="queue"></div>`;
 const $=s=>el.querySelector(s),all=s=>[...el.querySelectorAll(s)];
 const screen=$('.screen'),spills=all('.spill i'),meta=$('.meta'),caption=$('.now'),say=$('.say'),queue=$('.queue');
 const [before,back,main,fwd,after,go]=all('.ctl button'),[t0,t1]=all('.seek>span'),calm=matchMedia('(prefers-reduced-motion:reduce)');
 let shown=0,drawn=-1,drag=false,label='',cam=null,clock=0,speed=0,side=0,pic=null;
 const line=Notch.slider({label:'Seek',thin:true,max:1,step:.001,text:f=>{const n=get('video').len;return`${time(f*n)} of ${time(n)}`},
  on:f=>{shown=f;if(!drag)seek(f*get('video').len)}});
 const input=line.querySelector('input');t0.after(line);
 // a drag only moves the knob; letting go seeks, unless another video has begun
 input.onpointerdown=()=>drag=get('video').id;
 const drop=()=>{const was=drag;drag=false;if(was&&was===get('video').id){seek(input.value*get('video').len)}};addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
 // arrow keys move five seconds, however long the video
 input.onkeydown=e=>{const d={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5}[e.key];if(d){e.preventDefault();seek(where()+d)}};
 main.onclick=screen.onclick=toggle;before.onclick=prev;after.onclick=next;
 const youtube=()=>Native.call('app.url',{url:'https://www.youtube.com'}).catch(()=>{});
 go.onclick=youtube;meta.onclick=()=>Native.call('media.show').catch(()=>{});
 // a skip winds the button's arrow round once and sends three arrows across the picture
 [[back,-10,$('.hop.l')],[fwd,10,$('.hop.r')]].forEach(([b,s,h])=>{let turns=0;const ring=b.querySelector('.ring'),d=Math.sign(s);
  b.onclick=()=>{seek(where()+s);ring.style.transform=`rotate(${-360*++turns}deg)`;if(calm.matches)return;
   [...h.children].forEach((a,i)=>a.animate({opacity:[0,1,0],transform:[`translateX(${-9*d}px)`,'none',`translateX(${9*d}px)`]},{duration:420,delay:(d>0?i:2-i)*80,easing:'cubic-bezier(.3,.7,.4,1)'}))}});

 // a new picture slides in over the old one, and the light around the screen changes with it
 const light=([a,b])=>{spills[side].classList.remove('on');side^=1;const s=spills[side];s.style.setProperty('--a',a||'var(--hot-soft)');s.style.setProperty('--b',b||'var(--hot)');s.classList.add('on')};
 const show=src=>{if(src===pic)return;pic=src;
  all('.shot').forEach(o=>{o.classList.remove('on');o.classList.add('past');setTimeout(()=>o.remove(),700)});
  const shot=document.createElement('div');shot.className='shot';cam=null;
  const plain=()=>{shot.innerHTML=svg(TV);if(src===pic){cam=null;light(['',''])}};
  if(src){const img=new Image;img.alt='';img.draggable=false;img.crossOrigin='anonymous';
   img.onload=()=>{if(src===pic)light(glow(img))};
   img.onerror=()=>{if(img.crossOrigin!==null){img.crossOrigin=null;img.src=src}else plain()};// the site did not let us read it: just show it
   img.src=src;shot.append(img);cam=img}else plain();
  screen.prepend(shot);shot.offsetWidth;shot.classList.add('on');aim()};
 const aim=()=>{if(cam)cam.style.transform=`translate(${Math.sin(clock*.23)*1.6}%,${Math.sin(clock*.31)*1.4}%) scale(${1.05+.025*(1-Math.cos(clock*.3))})`};

 const mark=()=>{const v=get('video');[...queue.querySelectorAll('.tile')].forEach(b=>{const me=!!v.id&&b.dataset.url===v.url;b.classList.toggle('on',me);b.setAttribute('aria-current',me)})};
 on('video',v=>{const idle=!v.id;
  el.classList.toggle('playing',v.playing);el.classList.toggle('idle',idle);el.classList.toggle('endless',!v.len);
  main.setAttribute('aria-label',v.playing?'Pause':'Play');back.disabled=fwd.disabled=input.disabled=!v.len;
  meta.disabled=idle;meta.title=idle?'':v.title;idle?meta.removeAttribute('aria-label'):meta.setAttribute('aria-label',`${v.title}. Show it in ${v.app}`);
  meta.children[0].textContent=idle?(state==='unavailable'?'Not available':'Nothing playing'):v.title;
  meta.children[1].textContent=idle?'':v.channel||v.app;
  say.textContent=idle?(state==='unavailable'?'This Mac does not let The Notch see what is playing. Your YouTube tabs still work.':'Play something in a browser or any other app and it shows up here.'):'';
  caption.textContent=idle?'':`Playing in ${v.app}`.replace(/^Playing/,v.playing?'Playing':'Paused');
  t1.textContent=v.len?time(v.len):'Live';show(v.art);mark()});

 // the open YouTube tabs, or the one thing that gets them here
 const note=(text,button,run)=>{const b=document.createElement('button');b.className='btn';b.textContent=button;b.onclick=async()=>{b.disabled=true;await run().catch(()=>{});b.disabled=false};
  if(text){const p=document.createElement('span');p.className='dim';p.textContent=text;queue.append(p)}queue.append(b)};
 const look=()=>Native.call('media.tabs');
 let tiles=new Map;
 const tabs=t=>{const at=queue.scrollLeft,was=tiles;tiles=new Map;queue.classList.toggle('empty',!t.tabs?.length);
  // a tile that stays keeps its element, so a press on it is not lost
  const keep=(t.tabs||[]).map(x=>was.get(JSON.stringify(x)));for(const e of[...queue.children])if(!keep.includes(e))e.remove();
  if(t.status==='ask')note('','Show my YouTube tabs',look);
  else if(t.status==='denied')note('Not allowed to see your tabs.','Open settings',()=>Native.call('app.settings',{pane:'automation'}));
  else if(!t.tabs?.length)note(t.status==='none'?'No browser is open whose tabs can be shown.':'No YouTube tabs are open.','Look again',look);
  else for(const x of t.tabs){const k=JSON.stringify(x),old=was.get(k),there=queue.children[tiles.size];if(old){tiles.set(k,old);if(there!==old)queue.insertBefore(old,there||null);continue}const b=document.createElement('button'),n=document.createElement('b'),src=safe(x.thumb);b.className='tile';b.dataset.url=x.url;b.title=x.title;b.setAttribute('aria-label',`Go to ${x.title} in ${x.app}`);
   b.innerHTML=`<span class="thumb">${svg(TV)}<span class="eq"><i></i><i></i><i></i></span></span>`;n.textContent=x.title;b.append(n);
   if(src){const i=new Image;i.alt='';i.draggable=false;i.onerror=()=>i.remove();i.src=src;b.firstChild.children[0].after(i)}
   b.onclick=()=>Native.call('media.tab',{id:x.id}).catch(()=>{});queue.insertBefore(b,there||null);tiles.set(k,b)}
  if(t.more&&t.tabs?.length)note('','Another browser',look);
  queue.scrollLeft=at;mark()};
 tabs({status:'ask'});Native.on('tabs',tabs);

 // the screen leans towards the mouse like a card on a spring: [value, velocity, target]
 const lean=[[0,0,0],[0,0,0]];let box;
 screen.onpointerenter=()=>box=screen.getBoundingClientRect();
 screen.onpointermove=e=>{if(e.pointerType!=='mouse'||calm.matches||!box)return;lean[0][2]=((e.clientX-box.x)/box.width-.5)*7;lean[1][2]=(.5-(e.clientY-box.y)/box.height)*7};
 screen.onpointerleave=()=>lean[0][2]=lean[1][2]=0;
 // the picture's slow drift runs up and coasts down with playback, and winds along when you seek; the knob eases to the real position
 ctx.frame((_,dt)=>{const v=get('video'),p=where(),f=drag?shown:v.len?p/v.len:0,was=drawn<0?f:drawn;
  speed+=((v.playing&&!calm.matches?1:0)-speed)*(1-Math.exp(-dt*7));
  shown=calm.matches||Math.abs(f-shown)<.0002?f:shown+(f-shown)*(1-Math.exp(-dt*14));
  const wind=calm.matches?0:Math.max(-9*dt,Math.min(9*dt,(shown-was)*v.len*.12));
  if(speed>.002||Math.abs(wind)>1e-4){clock+=dt*speed+wind;aim()}
  if(shown!==drawn){drawn=shown;if(!drag)line.set(shown)}
  let tilt=0;for(const a of lean){a[1]+=((a[2]-a[0])*170-a[1]*20)*dt;a[0]+=a[1]*dt;tilt+=Math.abs(a[2]-a[0])+Math.abs(a[1])}
  if(tilt>.01)screen.style.transform=`perspective(900px) rotateY(${lean[0][0]}deg) rotateX(${lean[1][0]}deg)`;
  const t=v.len?time(drag?shown*v.len:p):'';if(t!==label)t0.textContent=label=t});
}});
}
