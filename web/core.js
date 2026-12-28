// Notch shell: spring-driven shape, store, shared frame loop, tool tray. Tools plug in with Notch.tool({...}).
const Notch=(()=>{
const $=s=>document.querySelector(s),root=$('#notch'),shell=$('#shell'),panel=$('#panel'),stage=$('#stage'),tabs=$('#tabs'),drop=$('#drop'),hit=$('#hit');
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const svg=d=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d[0]==='<'?d:`<path d="${d}"/>`}</svg>`;
// the arrow round a 10 of the ten second skips; flip: forwards
const ten=flip=>`<g${flip?' transform="matrix(-1 0 0 1 24 0)"':''}><path class="ring" d="M4 3.500v5h5M4.5 8.500a8.6 8.6 0 1 1-1 5"/></g><text class="ten" x="12" y="15.5">10</text>`;

/* store */
// Neutral until macOS reports: nothing here may look like a real reading. Each tool fills its own keys from Native.on(...).
const now=Date.now(),data={shape:'notch',volume:0,muted:false,output:'',outputs:[],brightness:50,keylight:0,
 dark:matchMedia('(prefers-color-scheme:dark)').matches,awake:false,mic:true,wifi:false,bluetooth:false,focus:false,devices:[],networks:[],
 playing:false,track:{id:'',title:'',artist:'',art:'',len:0,pos:0,at:now},
 video:{id:'',title:'',channel:'',art:'',len:0,pos:0,at:now,playing:false},
 timer:{running:false,mode:'Timer',dur:1500,left:1500,end:0},
 battery:{level:100,charging:false},power:'auto',shelf:[],events:[],alarms:[]},subs={};
const get=k=>data[k];
const set=(k,v)=>{if(Object.is(data[k],v))return;data[k]=v;if(k==='dark')fade(v);(subs[k]||[]).forEach(f=>f(v))};
const on=(k,f)=>{(subs[k]??=[]).push(f);f(data[k])};
const patch=(k,o)=>set(k,{...data[k],...o});
// Playback position in seconds for 'track' or 'video', derived from the clock so nothing has to tick.
const pos=k=>{const t=data[k],p=k==='track'?data.playing:t.playing;return Math.min(t.len,t.pos+(p?(Date.now()-t.at)/1000*(t.rate||1):0))};

const paint=()=>document.documentElement.dataset.mode=data.dark?'dark':'light';paint();
// light/dark: colours switch in one frame under a veil of the old material, which then fades. Canvases listen to 'mode', fired once the new colours are in.
const fade=v=>{const veils=calm.matches?[]:document.querySelectorAll('.veil'),old=getComputedStyle(root).getPropertyValue('--bg');paint();(subs.mode||[]).forEach(f=>f(v));
 veils.forEach(e=>{e.style.background=old;e.animate({opacity:[.88,0]},{duration:420,easing:'cubic-bezier(.4,0,.2,1)'})})};
/* one frame loop for the whole page; it sleeps when nobody needs it.
   A job that returns 'slow' is content with 60 a second. When all are, the loop does not ask for every frame of a 120 Hz screen: asking alone costs nearly as much as drawing. */
const jobs=new Set;let raf=0,last=0;
const loop=t=>{const dt=last?Math.min(.05,(t-last)/1000):1/60;last=t;
 let slow=true;for(const j of jobs){const r=j(t,dt);if(r===false)jobs.delete(j);else if(r!=='slow')slow=false}
 raf=!jobs.size?(last=0):slow?setTimeout(()=>raf=requestAnimationFrame(loop),9):requestAnimationFrame(loop)}; // 9 ms: past the next frame at 120 Hz, before it at 100 and less
const frame=f=>{jobs.add(f);raf||=requestAnimationFrame(loop);return()=>jobs.delete(f)};

/* shape: springs [value, velocity, target, stiffness, damping] keep their velocity, so open/close can be reversed mid-flight.
   w,h,r,t are the black notch, W,H,R,T the panel, which starts out exactly behind the notch and never leaves it (t and T are their tops); y moves both.
   An island keeps 3px of air above and below it inside its band (the menu bar), and its middle stays put in every state. */
const s={w:[200,0,200,300,34],h:[34,0,34,300,34],r:[11,0,11,300,34],y:[0,0,0,300,34],t:[0,0,0,300,34],T:[0,0,0,300,34],W:[190,0,190,250,24],H:[30,0,30,190,22],R:[11,0,11,300,30]};
let vw=innerWidth,nw=200,nh=34;const base=()=>nw; // the real notch's size, from the screen. For an island nh is its band
const L=$('.side.l'),R=$('.side.r'),el=$('.ear.l'),er=$('.ear.r'),full=()=>Math.min(680,vw-24);
const draw=()=>{const w=s.w[0],h=s.h[0],r=s.r[0],t=s.t[0],T=s.T[0],isle=data.shape==='island',x=(340-w)/2,W=s.W[0],H=s.H[0],X=(full()+20-W)/2,rr=Math.min(s.R[0],H/2),rt=isle?rr:0;
 shell.style.clipPath=`inset(${t}px ${x}px ${100-t-h}px ${x}px round ${isle?r:0}px ${isle?r:0}px ${r}px ${r}px)`;
 drop.style.clipPath=`inset(${T}px ${X}px ${392-T-H}px ${X}px round ${rt}px ${rt}px ${rr}px ${rr}px)`;
 root.style.transform=`translateY(${s.y[0]}px)`;
 L.style.transform=`translateX(${-w/2}px)`;R.style.transform=`translateX(${w/2}px)`;
 el.style.transform=`translateX(${-w/2}px)`;er.style.transform=`translateX(${w/2}px)`};
const step=(t,dt)=>{let busy=false;const n=Math.ceil(dt/.004),d=dt/n;
 for(const a of Object.values(s)){for(let i=0;i<n;i++){a[1]+=(a[3]*(a[2]-a[0])-a[4]*a[1])*d;a[0]+=a[1]*d}
  if(Math.abs(a[2]-a[0])<.1&&Math.abs(a[1])<2)a[0]=a[2],a[1]=0;else busy=true}
 draw();return busy};
const go=o=>{for(const k in o)s[k][2]=o[k];
 // springy on the way out, critically damped and faster on the way back
 s.W[3]=open?250:380;s.W[4]=open?24:39;s.H[3]=open?190:420;s.H[4]=open?22:41;
 if(calm.matches){for(const a of Object.values(s))a[0]=a[2],a[1]=0;draw()}else frame(step)};

/* states: open > hud > live > closed */
let open=false,near=false,hudT=0,cur=null;const acts=new Map,tools=[];
const live=()=>[...acts.values()].sort((a,b)=>b.priority-a.priority)[0];
let told='';
// the Mac lets clicks through everywhere except on this shape
const tell=()=>{const isle=data.shape==='island',m=open?{open,width:full(),height:376+s.y[2]}:{open,width:s.w[2],height:s.h[2]+s.t[2]+(isle?1:0)},k=JSON.stringify(m);if(k!==told){told=k;Native.call('window.shape',m).catch(()=>{})}};
const layout=()=>{const a=live(),st=open?'open':hudT?'hud':a?'live':'closed';root.dataset.state=st;root.dataset.shape=data.shape;
 if(data.shape==='island')go({y:3,...open?{w:120,h:nh-6,r:nh/2-3,t:2,W:full(),H:376,R:36,T:0}:{...hudT?{w:Math.max(320,base()),h:nh+49,r:28,t:2}:near?{w:base()+16,h:nh-2,r:nh/2-1,t:0}:{w:base(),h:nh-6,r:nh/2-3,t:2},W:base()-10,H:nh-10,R:nh/2-5,T:2}});
 else if(open)go({w:base(),h:nh,r:11,t:0,y:0,W:full(),H:376,R:36,T:0});
 else go({...hudT?{w:Math.max(320,base()+100),h:nh+52,r:24}:{w:base()+(a?92:0)+(near?16:0),h:nh+(near?5:0),r:near?16:11},t:0,y:0,W:base()-10,H:nh-4,R:11,T:0});
 root.classList.toggle('near',near&&(st==='closed'||st==='live'));if(near)$('#glow').style.width=s.w[2]+'px';
 panel.inert=!open;hit.setAttribute('aria-expanded',open);tell()};
const activity=(id,a)=>{a?acts.set(id,{priority:0,...a}):acts.delete(id);const top=live();
 for(const[e,n]of[[L,top?.left],[R,top?.right]])if(e.firstChild!==(n||null))e.replaceChildren(...n?[n]:[]);
 layout()};
const hud=node=>{if(open)return;$('#hud').replaceChildren(node);clearTimeout(hudT);hudT=setTimeout(()=>{hudT=0;layout()},1600);layout()};

const title=s=>$('#title').textContent=s;
const aim=()=>{const s=$('#spot').style;s.opacity=+!cur.tab.hidden;if(!cur.tab.hidden)s.transform=`translateX(${cur.tab.offsetLeft}px)`};
// Leave these ids out of the tray. The icons that stay glide to their new places, a returning one pops in.
const hide=ids=>{const was=tools.map(t=>t.tab.hidden?null:t.tab.getBoundingClientRect().left);tools.forEach(t=>t.tab.hidden=ids.includes(t.id));const now=tools.map(t=>t.tab.getBoundingClientRect().left);
 tools.forEach((t,i)=>{if(t.tab.hidden||calm.matches||!open)return;const d=was[i]===null?0:was[i]-now[i];if(was[i]!==null&&!d)return;
  t.tab.animate({transform:was[i]===null?['scale(0)','none']:[`translateX(${d}px)`,'none']},{duration:450,easing:getComputedStyle(root).getPropertyValue(was[i]===null?'--spring':'--smooth')})});if(cur)aim()};
const mount=(t,i=tools.indexOf(t))=>{if(t.el)return;t.el=document.createElement('div');t.el.className=`tool t-${t.id}`;t.el.setAttribute('role','region');t.el.setAttribute('aria-label',t.name);
 if(cur&&i<tools.indexOf(cur))t.el.classList.add('before');t.el.inert=true;stage.append(t.el);
 t.mount(t.el,{visible:()=>open&&cur===t,frame:f=>{t.jobs.add(f);if(open&&cur===t)run(t)}});t.el.offsetWidth};
const show=id=>{const t=tools.find(t=>t.id===id)||tools[0];if(!t)return;const i=tools.indexOf(t);
 mount(t,i);
 cur=t;tools.forEach((o,j)=>{o.el?.classList.toggle('on',o===t);o.el?.classList.toggle('before',j<i);if(o.el)o.el.inert=o!==t;o.tab.setAttribute('aria-current',o===t)});
 title(t.name);
 aim();
 if(tabs.scrollWidth>tabs.clientWidth)t.tab.scrollIntoView({behavior:calm.matches?'auto':'smooth',inline:'center',block:'nearest'});
 if(open){layout();run(t)}set('tab',t.id)};
const run=t=>t.jobs.forEach(f=>frame(f.w??=(n,d)=>open&&cur===t&&t.jobs.has(f)?(d=f(n,d),d===false&&t.jobs.delete(f),d||undefined):false));
const openTo=id=>{open=true;clearTimeout(hudT);hudT=0;show(id||cur?.id);layout();set('open',true);Native.call('window.open',{open}).catch(()=>{})};
const close=()=>{if(!open)return;if(panel.contains(document.activeElement))hit.focus({preventScroll:true});open=false;layout();set('open',false);Native.call('window.open',{open}).catch(()=>{})};

const tool=t=>{tools.push(Object.assign(t,{jobs:new Set}));const b=t.tab=document.createElement('button');
 b.innerHTML=svg(t.icon);b.title=t.name;b.setAttribute('aria-label',t.name);b.onclick=()=>show(t.id);tabs.append(b)};

/* shared slider: native range for keys and screen readers, transform-only fill. el.set(v) moves it silently. */
const slider=({label,min=0,max=100,step=1,value=0,thin,text=v=>Math.round(v)+'%',on:cb})=>{
 const e=document.createElement('label');e.className='slider'+(thin?' thin':'');
 e.innerHTML=(thin?'':'<span class="cap"><span></span><span class="num"></span></span>')+'<span class="rail"><span class="clip"><span class="fill"></span></span><span class="run"><span class="knob"></span></span></span><input type="range">';
 const i=e.querySelector('input'),f=e.querySelector('.fill'),n=e.querySelector('.num'),k=e.querySelector('.run');Object.assign(i,{min,max,step});i.setAttribute('aria-label',label);
 if(!thin)e.querySelector('.cap span').textContent=label;
 e.set=v=>{i.value=v;const p=(v-min)/(max-min)*100;f.style.transform=`translateX(${p-100}%)`;k.style.transform=`translateX(${p}%)`;const s=text(+v);i.setAttribute('aria-valuetext',s);if(n)n.textContent=s};
 i.oninput=()=>{e.set(+i.value);cb?.(+i.value)};e.set(value);return e};

// 75 is 1:15, 3675 is 1:01:15
const time=s=>{s=Math.max(0,s|0);const h=s/3600|0,m=(s/60|0)%60;return`${h?h+':'+String(m).padStart(2,'0'):m}:${String(s%60).padStart(2,'0')}`};
const start=()=>{const sp=document.createElement('i');sp.id='spot';tabs.prepend(sp);
 const clock=()=>$('#status').textContent=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});let tick;on('open',o=>{clearInterval(tick);if(o){clock();tick=setInterval(clock,5000)}});
 // only a click opens it. Under the pointer the closed notch just swells a little and glows
 hit.onclick=()=>open?close():openTo();
 const over=v=>{if(near!==v){near=v;layout()}};Native.on('hover',h=>over(h.over));
 if(window.__mock){shell.addEventListener('pointerenter',e=>over(e.pointerType==='mouse'));shell.addEventListener('pointerleave',()=>over(false))}// a plain browser has no Mac to say so
 addEventListener('pointerdown',e=>{if(open&&!root.contains(e.target))close()});
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229)close()});
 // macOS tells when a file is dragged onto the notch (Sources/ShelfFeature.swift), when someone clicks elsewhere, and what the notch measures
 let lent=false;// opened by a drag that may only be passing by
 Native.on('drag',d=>{if(d.over){if(!open)lent=true;if(!open||cur.id!=='shelf')openTo('shelf')}else{if(lent&&!d.dropped)close();lent=false}});
 Native.on('outside',()=>close());Native.on('open',o=>openTo(o.tool));
 Native.on('screen',c=>{const isle=c.shape==='island',v=(k,n)=>root.style.setProperty(k,n);
  nw=Math.ceil(c.width);nh=isle?Math.max(24,Math.floor(c.height)):Math.ceil(c.height);// a menu bar that hides itself measures 0
  v('--nh',(isle?nh-6:nh)+'px');v('--ht',(isle?nh-1:nh)+'px');v('--ls',isle?Math.min(1,(nh-6)/26):1);
  if(data.shape!==c.shape)set('shape',c.shape);else layout();
  if(!open)for(const a of Object.values(s))a[0]=a[2],a[1]=0;draw();root.classList.add('placed')});
 addEventListener('contextmenu',e=>{if(!e.target.closest('textarea,input:not([type=range],[type=radio],[type=checkbox])'))e.preventDefault()});// elsewhere it offers Reload
 for(const n of['dragstart','dragover'])addEventListener(n,e=>e.preventDefault());addEventListener('drop',e=>e.preventDefault());
 addEventListener('resize',()=>{vw=innerWidth;if(cur)show(cur.id);layout()});
 on('shape',layout);draw();
 if(tools[0]){show(tools[0].id);
  // the heavy tabs are built one by one before the notch first opens, so opening them later does not hitch
  const next=()=>{const t=tools.find(t=>t.warm&&!t.el);if(t){mount(t);setTimeout(next,30)}else set('built',true)};setTimeout(next,150)}
 Native.call('ready').catch(()=>{})};
// the closed notch as it is drawn at rest
const size=()=>{const isle=data.shape==='island';return{w:nw,h:isle?nh-6:nh,top:isle?3:0,isle}};
return{svg,ten,time,size,get,set,on,patch,pos,frame,tool,slider,activity,hud,hide,open:openTo,close,title,start,isOpen:()=>open,tools}
})();
