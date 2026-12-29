// Pop-ups for state changes while the notch is closed, plus global keyboard shortcuts.
{
const box=document.querySelector('#hud'),root=document.querySelector('#notch'),calm=matchMedia('(prefers-reduced-motion:reduce)');
const {get,on,svg,frame,isOpen}=Notch,show=Notch.hud,clamp=v=>Math.max(0,Math.min(1,v)),out=t=>1-(1-clamp(t))**3;
const put=(e,s)=>{if(e.textContent!==s)e.textContent=s};
const pose=(e,t,o)=>{e.style.transform=t;if(o!==undefined)e.style.opacity=clamp(o)};
const make=(cls,html)=>{const e=document.createElement('div');e.className='hd-row '+cls;e.innerHTML=html;return e};
const up=()=>root.dataset.state==='hud';
// The panel fades itself in; only a swap inside a visible pop-up needs its own entrance.
const pop=(node,changed)=>{
 if(isOpen())return;
 const swap=up()&&(changed||box.firstChild!==node);
 show(node);
 if(swap&&!calm.matches)node.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.22,1,.36,1)'})};

/* Glyphs. Moving parts carry class p, in order. draw(parts,p,t): p springs between 0 (off) and 1 (on), t = seconds since the change.
   Showing a node re-inserts it, which cancels CSS motion, so every part is posed by the clock and can turn round mid-flight. */
const slash='<g transform="rotate(45 12 12)"><path class="p hd-cut" d="M1 10.400h22"/><path class="p hd-slash" d="M1 12h22"/></g>';
const cut=(q,i,p)=>{for(const e of[q[i],q[i+1]])pose(e,`scaleX(${clamp(1-p)})`,p<.97?1:0)};
const late=(p,a)=>Math.max(0,(p-a)/(1-a)),shake=(t,f,d)=>Math.sin(t*f)*Math.exp(-t*d);
const bell=(q,p,t)=>{const a=t<4.5?Math.sin(t*24)*Math.exp(-(t%1.3)*2.6):0;pose(q[0],`rotate(${a*20}deg)`);pose(q[1],`translateX(${-a*3}px)`);
 for(const i of[2,3])pose(q[i],`scale(${.8+.2*Math.abs(a)})`,.25+Math.abs(a)*1.5)};
const kinds={
 wifi:['<circle class="p hd-fill" cx="12" cy="19" r="1.700"/><path class="p" d="M8.700 15.700a4.700 4.700 0 0 1 6.600 0"/><path class="p" d="M5.500 12.300a9.300 9.300 0 0 1 13 0"/><path class="p" d="M2.300 8.900a14 14 0 0 1 19.400 0"/>'+slash,
  (q,p,t)=>{pose(q[0],`scale(${.8+.2*p})`);for(const i of[1,2,3]){const k=late(p,i*.2-.2);pose(q[i],`scale(${.7+.3*k})`,.4+.6*k-.7*Math.max(0,Math.sin((t-.55-i*.13)*6))*(p>.9&&t>.55+i*.13&&t<1.075+i*.13))}cut(q,4,p)},'12px 19px'],
 bluetooth:['<path class="p" pathLength="1" stroke-dasharray="1 1" d="M7 7.500l10 9L12 21.500v-19l5 5L7 16.500"/><circle class="p hd-fill" cx="3.500" cy="12" r="1.300"/><circle class="p hd-fill" cx="20.500" cy="12" r="1.300"/>'+slash,
  (q,p,t)=>{pose(q[0],`scale(${.88+.12*p})`,.6+.4*p);q[0].style.strokeDashoffset=p>.02?1-out(Math.max(t/.7,1-p)):0;
   const k=late(p,.35),b=t>.6?1+.5*Math.max(0,Math.sin((t-.6)*7))*(t<1.95):1;pose(q[1],`translateX(${-9*(1-k)}px) scale(${k*b})`);pose(q[2],`translateX(${9*(1-k)}px) scale(${k*b})`);q[1].style.transformOrigin='3.5px 12px';q[2].style.transformOrigin='20.5px 12px';cut(q,3,p)}],
 focus:['<circle cx="12" cy="12" r="9.600"/><g class="p">'+[0,1,2,3,4,5].map(i=>`<g transform="rotate(${i*60} 12 12)"><path class="p" d="M12 7.200h7.600"/></g>`).join('')+'</g><circle class="p hd-fill" cx="12" cy="12" r="2.600"/>',
  (q,p)=>{pose(q[0],`rotate(${-90*(1-p)}deg)`);for(let i=1;i<7;i++)pose(q[i],`translateY(${-2.6+3.9*p}px) scaleX(${.72+.28*p})`);pose(q[7],`scale(${late(p,.5)})`)}],
 dark:['<mask id="hd-moon"><path fill="#fff" stroke="none" d="M0 0h24v24H0z"/><circle class="p" cx="16.500" cy="8" r="7" fill="#000" stroke="none"/></mask><g class="p"><circle class="hd-fill" cx="12" cy="12" r="8.500" mask="url(#hd-moon)"/></g><path class="p" d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/>',
  (q,p)=>{pose(q[0],`translate(${11*(1-p)}px,${-11*(1-p)}px)`);pose(q[1],`rotate(${-50*(1-p)}deg) scale(${.55+.45*p})`);pose(q[2],`rotate(${80*p}deg) scale(${1-.55*p})`,1-p*1.6)}],
 awake:['<clipPath id="hd-cup"><path d="M4 10h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/></clipPath><g clip-path="url(#hd-cup)"><path class="p hd-fill hd-half" d="M-9 13q3.250-2 6.500 0t6.500 0 6.500 0 6.500 0 6.500 0V22H-9z"/></g><path d="M4 10h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 11.500h1.500a2.500 2.500 0 0 1 0 5H17"/>'+[7,10.5,14].map(x=>`<path class="p" d="M${x} 7.500c-1.200-1.700 1.200-2.800 0-4.500"/>`).join(''),
  (q,p,t)=>{pose(q[0],`translate(${t*6%13}px,${9*(1-p)}px)`);for(const i of[1,2,3])pose(q[i],`translateY(${2.5*(1-p)+Math.sin(t*4+i)*.8}px)`,late(p,.4)*(.75+.25*Math.sin(t*5-i)))}],
 mic:['<g class="p"><path d="M8.500 6.500a3.500 3.500 0 0 1 7 0v4.500a3.500 3.500 0 0 1-7 0z"/><path class="p hd-thin" d="M10.400 7.200v4"/><path class="p hd-thin" d="M12 6v6.500"/><path class="p hd-thin" d="M13.600 7.200v4"/></g><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M9 21h6"/>'+slash,
  (q,p,t)=>{pose(q[0],`translateY(${1-p}px) scale(${.92+.08*p})`);for(const i of[1,2,3])pose(q[i],`scaleY(${clamp(p)*(.65+.35*Math.sin(t*(9+i*2.3)+i*2))})`,p);cut(q,4,p)},'12px 9.2px'],
 charging:['<path d="M22 11v2M6 6.500h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3z"/><rect class="p hd-fill hd-half" x="5" y="8.500" width="12" height="7" rx="1.400"/><path class="p hd-fill" d="M12.300 4.500 7.500 12.800h3.300l-1.100 6.700 4.800-8.300h-3.300z"/>',
  (q,p,t,v)=>{pose(q[0],`scaleX(${clamp(p)*v/100})`);pose(q[1],`translateY(${-8*(1-p)}px) scale(${.6+.4*p+.12*Math.max(0,shake(t,9,1.5))})`,p*2)},'5px 12px'],
 low:['<path d="M22 11v2M6 6.500h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3z"/><rect class="p hd-hot" x="5" y="8.500" width="12" height="7" rx="1.400"/>',
  (q,p,t,v)=>pose(q[0],`scaleX(${1-clamp(p)*(1-Math.max(.24,v/100))})`,t<1.9?.65+.35*Math.cos(t*8):1),'5px 12px'],
 shelf:['<path class="p" d="M8.500 2.500h4.500l3 3v7h-7.500z"/><path class="p" d="M3.500 13.500h4.500l1.500 2.500h5l1.500-2.500h4.500V18a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 18z"/>',
  (q,p,t)=>{pose(q[0],`translateY(${-13*(1-p)}px) rotate(${-14*(1-p)}deg)`,p*3);pose(q[1],`translateY(${t>.12?1.8*shake(t-.12,16,6):0}px)`)}],
 output:['<g class="p"></g>',(q,p)=>pose(q[0],`rotate(${-24*(1-p)}deg) scale(${.4+.6*p})`,p*2)],
 timer:['<g class="p"><circle cx="12" cy="13.500" r="7.500"/><path class="p" d="M12 13.500v-4.500"/><path class="p" d="M9.500 3h5M12 3v3"/></g>',
  (q,p,t)=>{pose(q[0],`rotate(${t<4.5?Math.sin(t*38)*Math.exp(-(t%1.3)*3)*13:0}deg)`);q[1].style.transformOrigin='12px 13.5px';pose(q[1],`rotate(${360*out(t/.9)}deg)`);pose(q[2],`translateY(${t<.4?1.6*Math.sin(t*7.8):0}px)`)},'12px 13.5px'],
 alarm:['<g class="p"><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM12 3v2"/><path class="p" d="M10.300 20.800a2 2 0 0 0 3.400 0"/></g><path class="p" d="M3.800 4.500A9.500 9.500 0 0 0 1.800 9"/><path class="p" d="M20.200 4.500a9.500 9.500 0 0 1 2 4.500"/>',bell,'12px 4px'],
 update:['<path class="p" d="M12 3.500v11M7.500 10.500l4.500 4.500 4.500-4.500"/><path d="M4.500 16v2a2.500 2.500 0 0 0 2.500 2.500h10a2.500 2.500 0 0 0 2.500-2.500v-2"/>',
  (q,p,t)=>pose(q[0],`translateY(${-9*(1-p)+(t<4.5?1.8*Math.sin(t*5):0)}px)`,p*2)],
 guide:['<path class="p" d="M7 4l11 7.500-5 1.200-2.500 4.800z"/>',(q,p,t)=>pose(q[0],`translate(${4*(1-p)}px,${6*(1-p)}px) scale(${t<4.5?1-.14*Math.max(0,Math.sin(t*5)):1})`,p*2)],
 track:['',(q,p,t,v,art)=>pose(art,`rotate(${-16*(1-p)}deg) scale(${.55+.45*p})`)]};
const sparks=Array.from({length:10},(_,i)=>`<path transform="rotate(${i*36})" d="M0-29v-6"/>`).join('');

const notes={};
const note=(kind,to,title,sub,end='',{v=0,hold=1.9,html,art}={})=>{
 let n=notes[kind];const plain=kind==='track',lit=kind!=='low'&&!plain,first=!n;
 if(!n){const[g,draw,origin='12px 12px']=kinds[kind],e=make('hd-note hd-'+kind,`<span class="hd-i"><i class="hd-halo"></i><svg class="hd-burst" viewBox="-40 -40 80 80" aria-hidden="true">${sparks}</svg><span class="hd-disc"><i></i></span>${plain?'<span class="hd-art"></span>':svg(g||'<g/>')}</span><span class="hd-t"><b></b><span class="dim"></span></span><span class="hd-end num"></span>`);
  const $=s=>e.querySelector(s),q=[...e.querySelectorAll('.p')];q.forEach(x=>x.style.transformOrigin=origin);
  n=notes[kind]={e,x:0,s:0,to:0,t:9,b:$('b'),sub:$('.dim'),end:$('.hd-end'),g:q[0],art:$('.hd-art'),live:false};
  const disc=$('.hd-disc i'),halo=$('.hd-halo'),burst=$('.hd-burst'),icon=$('.hd-i');
  n.paint=()=>{const p=n.x,t=Math.max(0,n.t);draw(q,p,t,n.v,n.art);if(!lit)return;
   pose(disc,`scale(${Math.max(0,p)})`);halo.style.opacity=clamp(p)*(.75+.25*Math.cos(Math.min(t,1.9)*6.6));icon.classList.toggle('lit',p>.45);
   pose(burst,`rotate(${20*out(t/.7)}deg) scale(${.55+.5*out(t/.7)})`,n.to&&t>0?1-t/.7:0)};
  n.tick=(_,dt)=>{n.t+=dt;if(n.t>0)for(let i=0;i<4;i++){n.s+=(280*(n.to-n.x)-19*n.s)*dt/4;n.x+=n.s*dt/4}
   if(n.t>=n.hold)n.x=n.to,n.s=0;
   if(n.t>n.again){n.again+=1.3;if(up()&&box.firstChild===e)show(e)}// a ringing one stays up for longer
   n.paint();return n.live=n.t<n.hold}}
 const here=up()&&box.firstChild===n.e,event=!(kind in names),turn=n.end.textContent!==end;
 if(event)n.x=n.s=0;else if(first||!here)n.x=1-to,n.s=0;
 Object.assign(n,{to,v,hold,t:here?0:-.12,again:hold>2?1.3:Infinity});// let the notch swell before the glyph moves
 if(html)n.g.innerHTML=html;if(art)n.art.replaceChildren(art);
 put(n.b,title);put(n.sub,sub);put(n.end,end);
 if(isOpen()||calm.matches){n.x=to;n.t=9;n.paint()}else{n.paint();if(!n.live)frame(n.tick);n.live=true}
 pop(n.e,event);
 if(here&&turn&&!event&&!calm.matches)n.end.animate([{opacity:0,transform:`translateY(${to?10:-10}px)`},{opacity:1,transform:'none'}],{duration:300,easing:'cubic-bezier(.22,1,.36,1)'})};

/* levels: the same lit rubber as the Volume tab, its icon driven by the rubber's own trailing value */
const level=(name,glyph,draw,now)=>{let e,s,n,q,at=now();
 const build=()=>{e=make('hd-bar',`${svg(glyph)}<span class="hd-sr">${name}</span><span class="jelly"><span>${jellyTrack('hd-'+name[0],true)}</span><canvas></canvas><span class="hd-rail"><i></i></span></span><span class="hd-n num"><b></b><small>%</small></span>`);
  n=e.querySelector('b');q=[...e.querySelectorAll('.p')];const fill=e.querySelector('.hd-rail i');
  const say=x=>{draw(q,x);put(n,''+Math.round(x));fill.style.transform=`translateX(${x-100}%)`};
  s=bindJelly(e.querySelector('canvas'),{value:at,dark:true,onValue:say});
  if(!s){e.querySelector('.jelly').classList.add('plain');s={set:say};say(at)}};
 on('open',o=>{if(!o&&now()!=null&&at!==now()){at=now();s?.set(at)}});// moved from inside the panel meanwhile
 const pop1=()=>{if(isOpen()||now()==null)return;at=now();if(!e)build();s.set(at);pop(e)};pop1.up=()=>!!e&&up()&&box.firstChild===e;return pop1};

// Real changes only. The page starts with neutral values, so a key counts once the Mac's first snapshot for it has gone by,
// and nothing shows while the app is starting.
const from={volume:'audio',muted:'audio',output:'audio',mic:'audio',brightness:'display',keylight:'display',wifi:'wifi',bluetooth:'bluetooth',dark:'system',awake:'system',focus:'system',battery:'battery',track:'spotify',shelf:'shelf'},known={};
for(const e of new Set(Object.values(from)))Native.on(e,v=>queueMicrotask(()=>known[e]=!!v&&(e!=='bluetooth'||v.status==='ok')));
const watch=(k,f)=>{let old;on(k,v=>{const o=old;old=v;if(Native.settled()&&(!from[k]||known[from[k]])&&o!=null&&o!==''&&v!=null&&v!=='')f(v,o)})};
// Apple shows its own pop-up unless the keys are ours (on, and Accessibility given), so a level shows for a key press, or for any change while they are.
let switched=0;const levels={},ours=()=>{const k=Native.last('keys');return k?.on&&k.trusted},gauge=(kind,keys,show)=>{levels[kind]=show;for(const k of keys)watch(k,()=>{if(show.up()||ours()&&Date.now()-switched>1500)show()})};
const speaker=()=>(get('outputs')||[]).find(o=>o.id===get('output'));

gauge('volume',['volume','muted'],level('Volume','<path class="p" d="M4 9.500v5h3.500l4.500 4v-13l-4.500 4z"/><path class="p" d="M15 9.800a3.200 3.200 0 0 1 0 4.400"/><path class="p" d="M17.400 7.500a6.400 6.400 0 0 1 0 9"/><path class="p" d="M19.800 5.200a9.600 9.600 0 0 1 0 13.600"/><path class="p" d="M16 9.500l5 5M21 9.500l-5 5"/>',
 (q,x)=>{pose(q[0],`scale(${.92+.1*x/100})`);[4,34,67].forEach((a,i)=>{const k=clamp((x-a)/14);pose(q[i+1],`translateX(${-4*(1-k)}px) scale(${.6+.4*k})`,k)});const m=clamp(1-x/7);q[4].style.transformOrigin='18.5px 12px';pose(q[4],`rotate(${-90*(1-m)}deg) scale(${m})`,m)},()=>get('volume')==null?null:get('muted')?0:get('volume')));
const ray=[0,1,2,3,4,5,6,7].map(i=>`<g transform="rotate(${i*45} 12 12)"><path class="p" d="M12 2.500v2.600"/></g>`).join('');
gauge('brightness',['brightness'],level('Brightness',`<g class="p"><circle class="p hd-fill" cx="12" cy="12" r="5"/>${ray}</g>`,
 (q,x)=>{pose(q[0],`rotate(${x*1.35}deg)`);pose(q[1],`scale(${.42+.58*x/100})`);const k=x/100;for(let i=2;i<10;i++)pose(q[i],`translateY(${1.6*(1-k)}px) scaleY(${.4+.6*k})`,.45+.55*k)},()=>get('brightness')));
gauge('keylight',['keylight'],level('Keyboard light','<path class="hd-fill" d="M6 18a6 6 0 0 1 12 0a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/>'+[-90,-45,0,45,90].map(a=>`<g transform="rotate(${a} 12 18)"><path class="p" d="M12 8.500v-4"/></g>`).join(''),
 (q,x)=>q.forEach((e,i)=>{const k=clamp((x-i*12)/60);e.style.transformOrigin='12px 13px';pose(e,`translateY(${3*(1-k)}px) scale(${.45+.55*k})`,k)}),()=>get('keylight')));

Native.on('keypress',({kind})=>{const sound=kind==='mute'||kind==='volume',o=speaker();
 if(!sound||kind==='mute'||o?.canSetLevel!==false)return levels[sound?'volume':kind]?.();
 const n=notes.output;if(n&&up()&&box.firstChild===n.e)show(n.e);else output(o,'Sets its own volume')});

const power=v=>v.charging?['Charging','Plugged in']:['Plugged in',v.full?'Fully charged':'Not charging'];
watch('battery',(v,o)=>{if(v.has===false)return;const level=Math.round(v.level);
 if(v.plugged&&!o.plugged)note('charging',1,...power(v),level+'%',{v:level});
 else if(v.plugged&&notes.charging){const[a,b]=power(v);put(notes.charging.b,a);put(notes.charging.sub,b)}// charging starts a moment after the plug goes in
 else if(!v.plugged&&(o.plugged?level<=20:[20,10,5].some(x=>level<=x&&o.level>x)))note('low',1,'Low battery','Plug in soon',level+'%',{v:level})});
const output=(o,sub)=>note('output',1,o.name,sub,'',{html:`<path d="${Notch.outputIcon(o.kind)}"/>`});
// last, so that the new output's own level does not cover its name
watch('output',()=>{switched=Date.now();queueMicrotask(()=>{const o=speaker();if(o)output(o,'Sound output')})});
const near=()=>{const n=Notch.network?.();return n?n.name||'Connected':'Looking for networks'};
const linked=()=>{const n=Notch.connectedCount?.()??(get('devices')||[]).filter(d=>d.connected).length;return n?n+(n===1?' device':' devices'):'No devices connected'};
const names={wifi:['Wi-Fi',near,'Not connected'],bluetooth:['Bluetooth',linked,'Not connected'],focus:['Focus','Notifications paused','Notifications are back'],
 dark:['Dark mode','Dark colours','Light colours'],awake:['Keep awake','The screen stays on','Sleeps as usual'],mic:['Mic','Apps can hear you','Muted everywhere']};
for(const k in names)watch(k,v=>note(k,+!!v,names[k][0],(n=>n.call?n():n)(names[k][v?1:2]),v?'On':'Off'));
// the network and the devices join a moment after the switch
for(const[k,list]of[['wifi','networks'],['bluetooth','devices']])on(list,()=>{if(notes[k]&&get(k))put(notes[k].sub,names[k][1]())});
watch('track',(v,o)=>{if(!v.id||!o.id)return;
 if(v.id!==o.id){if(!Notch.watching())note('track',1,v.title,v.artist,'',{art:Notch.artwork(v.art)})}
 else if(v.art!==o.art&&notes.track)notes.track.art.replaceChildren(Notch.artwork(v.art))});
watch('shelf',(v,o)=>{const had=new Set(o.map(f=>f.id)),l=v.filter(f=>!had.has(f.id));if(l.length)note('shelf',1,'Added to shelf',l[0].name+(l.length>1?` and ${l.length-1} more`:''))});

// A new version is announced once, when nobody has the notch open. After that the button in the panel says it.
const tell=()=>{const v=Native.last('app')?.update?.version;if(!v||isOpen()||Native.load('told')===v)return;
 if(!Native.settled())return void setTimeout(tell,3100);
 Native.save('told',v);note('update',1,`Version ${v} is out`,'Open the notch to update','',{hold:6})};
Native.on('app',tell);on('open',o=>o||tell());
// After a first start the closed notch says how to begin; the guide itself is in settings.js.
const invite=()=>{if(!Native.load('guide')||isOpen())return;if(!Native.settled())return void setTimeout(invite,500);note('guide',1,'Click the notch','A short guide to your tools','',{hold:6})};on('built',b=>b&&invite());
watch('timer',(v,o)=>{if(o.running&&!v.running&&v.left<=0)note('timer',1,`${o.mode} finished`,'Time’s up','0:00',{hold:4.5})});
// Clock sends its alarm as a plain row reading "07:30 Wake up"; show it as a ringing bell instead.
Notch.hud=n=>{const m=n.textContent.match(/^(\d\d:\d\d) (.*)$/);m?note('alarm',1,m[2]||'Alarm','Alarm',m[1],{hold:4.5}):pop(n)};

// Only while the panel is open: closed, the keyboard belongs to whatever app is in front.
addEventListener('keydown',e=>{
 const at=document.activeElement;
 if(!isOpen()||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||at?.matches('input,textarea,select,[contenteditable],[role=slider]'))return;
 const step={ArrowUp:5,ArrowDown:-5}[e.key],side={ArrowLeft:-1,ArrowRight:1}[e.key],move=(k,low=0)=>Notch.set(k,Math.max(low,Math.min(100,get(k)+step)));
 if(step&&e.shiftKey){if(get('brightness')!=null)move('brightness',5)}
 else if(step){if(get('volume')!=null&&speaker()?.canSetLevel!==false){move('volume');Notch.set('muted',false)}}
 else if(side){const t=Notch.tools.filter(t=>!t.tab.hidden),i=t.findIndex(t=>t.tab.getAttribute('aria-current')==='true');if(!t.length)return;Notch.open(t.at(i<0&&side<0?-1:(i+side)%t.length).id)}
 else if(e.key===' '&&(at?.id==='hit'||!at?.closest('button,a'))){if(!e.repeat)Notch.now()?.ctl.toggle?.()}
 else if(e.key.toLowerCase()==='m'){if(!e.repeat)Notch.set('muted',!get('muted'))}
 else return;
 e.preventDefault()});
}
