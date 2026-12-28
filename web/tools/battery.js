{
const {get,set,on}=Notch;
// the Mac's three energy modes. chop: how rough the liquid is at rest, drag: how fast it calms down
const MODES={low:{name:'Low',full:'Low Power',chop:.1,drag:[15,9],art:'<g><path d="M6 18C3.500 10 10 5 20 4c.500 10-4.500 17-14 14zM3.500 21C6 16 9.500 12.500 14 10"/></g>'},
 auto:{name:'Auto',full:'Automatic',chop:.4,drag:[8,3.5],art:'<path d="M4.500 17.500a9 9 0 1 1 15 0"/><g><path d="M12 13.500V8"/></g>'},
 high:{name:'High',full:'High Power',chop:.95,drag:[6,2.6],art:'<g><path d="M12.800 3 5.500 13.500h5.700L10.500 21l8-10.800h-5.900z"/></g>'}};
const now=()=>MODES[get('power')];
Native.on('battery',b=>{set('power',b.mode);set('battery',b)});
const span=m=>{const h=Math.floor(m/60),r=Math.round(m%60);return(h?h+' hr ':'')+(r||!h?r+' min':'')};
const estimate=b=>b.has===undefined?'':!b.has?'This Mac has no battery':b.full?'Fully charged':b.plugged&&!b.charging?'Plugged in, not charging':!(b.minutes>0)?'Working out the time':span(b.minutes)+(b.charging?' until full':' left');
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const POD='<path d="M10.500 3.500a5 5 0 0 0-4.500 5c0 2.800 2 4.800 4.500 4.800V19a1.900 1.900 0 0 0 3.800 0V8.500c0-3-1.500-5-3.800-5z"/><path class="ink" d="M8.700 7v2.600"/>';
const PIC={left:POD,right:`<g transform="matrix(-1 0 0 1 24 0)">${POD}</g>`,
 case:'<rect x="3.500" y="5.500" width="17" height="13.500" rx="5.500"/><path class="ink" d="M3.800 10.500h16.400M12 13.500v.01"/>',
 mouse:'<rect x="6.500" y="3" width="11" height="18" rx="5.500"/><path class="ink" d="M12 6.500v3"/>',
 phone:'<rect x="6.500" y="2.500" width="11" height="19" rx="2.800"/><path class="ink" d="M10.500 5h3M10.800 19h2.400"/>',
 keyboard:'<rect x="2.500" y="6" width="19" height="12" rx="2.800"/><path class="ink" d="M6.500 10v.01M10.200 10v.01M13.800 10v.01M17.500 10v.01M8.500 14h7"/>',
 trackpad:'<rect x="3" y="4.500" width="18" height="15" rx="3"/><path class="ink" d="M3.500 15h17"/>',
 gamepad:'<path d="M7.500 7h9a5 5 0 0 1 4.900 4l.7 4a2.600 2.600 0 0 1-4.600 2l-1.700-2H8.200l-1.700 2a2.600 2.600 0 0 1-4.600-2l.7-4a5 5 0 0 1 4.900-4z"/><path class="ink" d="M8 9.500v3M6.500 11h3M16 11v.01"/>',
 headphones:'<path style="fill:none" d="M4.500 15v-2.500a7.500 7.500 0 0 1 15 0V15"/><rect x="3" y="13.500" width="4.500" height="7" rx="2"/><rect x="16.500" y="13.500" width="4.500" height="7" rx="2"/>',
 speaker:'<rect x="6.500" y="3" width="11" height="18" rx="3"/><path class="ink" d="M12 7v.01"/><circle class="ink" cx="12" cy="14.500" r="2.800"/>',
 other:'<rect x="4" y="4" width="16" height="16" rx="4.500"/><path class="ink" d="M12.700 7.500 9.500 12.500h5l-3.200 4"/>'};
PIC.earbuds=POD;PIC.soundbar=PIC.speaker;
const dev=(pic,name,full,v,i)=>{const d=document.createElement('div');d.className='dev'+(v<=20?' low':'');d.style.setProperty('--i',i);d.setAttribute('role','img');d.setAttribute('aria-label',`${full}, ${v}%`);
 d.innerHTML=`<span class="ring"><svg viewBox="0 0 44 44"><circle class="arc" cx="22" cy="22" r="19" pathLength="100" stroke-dasharray="${+v} 100"/></svg><svg class="pic" viewBox="0 0 24 24">${PIC[pic]||PIC.other}</svg></span><span></span><span class="num">${+v}%</span>`;d.children[1].textContent=name;return d};
const wave='<svg viewBox="0 0 400 20" preserveAspectRatio="none"><path d="M0 10Q25 0 50 10T100 10T150 10T200 10T250 10T300 10T350 10T400 10V20H0z"/></svg>';

Notch.tool({id:'battery',name:'Battery',
 icon:'M5 7h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM21.5 11v2M7 10.5v3M10.5 10.5v3',
 mount(el,ctx){
  el.innerHTML=`<div class="cell" aria-hidden="true"><i class="glow"></i><i class="cap"></i><div class="case"><div class="glass">
    <div class="liq"><div class="crest">${wave+wave}</div><div class="body"></div><div class="bubs">${'<i></i>'.repeat(6)}</div></div>
    <i class="flash"></i><i class="shine"></i></div></div><svg class="bolt" viewBox="0 0 24 24"><path d="M13.5 2 5 13.5h6L10 22l9-12h-6.2z"/></svg></div>
   <div class="read"><div class="pct num"></div><div class="est dim"></div></div>
   <div class="acts"><div class="wear in"><span>Health <b class="num"></b></span><span><b class="num"></b> <i></i></span></div>
    <div class="modes"><div class="groove"><i></i></div><div class="run"><span class="grip">${Object.entries(MODES).map(([k,m])=>`<span class="${k}">${Notch.svg(m.art)}</span>`).join('')}</span></div>
     <p aria-hidden="true">${Object.entries(MODES).map(([k,m])=>`<span class="${k}">${m.name}</span>`).join('')}</p><input type="range" min="0" step=".01" aria-label="Power mode"></div></div>
  <div class="devs up" role="group" aria-label="Connected devices"><div class="rack"></div><div class="off"><span role="status"></span><button class="btn"></button></div></div>`;
  el.querySelector('.glass').insertAdjacentHTML('beforeend',Notch.svg('<path d="M9 3v5M15 3v5M6 8h12v3.500a6 6 0 0 1-12 0zM12 17.500V21"/>'));
  const q=s=>el.querySelector(s),cell=q('.cell'),liq=q('.liq'),crest=q('.crest'),pct=q('.pct'),est=q('.est'),dial=q('.modes'),range=q('.modes input');let mode,keys=['auto'],note='',gone=false,asking=false,wait=0,was=false;
  /* liquid: level and tilt are springs, chop is how rough the surface is. The loop sleeps once it is flat. */
  let y=100,vy=0,tilt=0,vt=0,chop=.4;
  // a little air is left at 100% and a little liquid at 1%
  const goal=()=>95-get('battery').level*.88,rest=()=>now().chop;
  const paint=()=>{liq.style.transform=`translateY(${y}%) rotate(${tilt}deg)`;crest.style.transform=`scaleY(${chop})`};
  const flow=(t,dt)=>{const g=goal(),r=rest(),[thick,sway]=now().drag,n=Math.ceil(dt/.008),d=dt/n;
   for(let i=0;i<n;i++){vy+=((g-y)*70-vy*thick)*d;y+=vy*d;vt+=(-tilt*110-vt*sway)*d;tilt+=vt*d}
   chop+=(r+Math.min(1.3,Math.abs(vt)/45+Math.abs(vy)/90)-chop)*(1-Math.exp(-dt*5));
   const busy=Math.abs(g-y)+Math.abs(vy)*.1+Math.abs(tilt)+Math.abs(vt)*.1+Math.abs(chop-r)>.06;
   if(!busy){y=g;chop=r;vy=tilt=vt=0}
   paint();return busy};
  const slosh=(push=0,lift=0)=>{if(calm.matches){y=goal();chop=rest();tilt=0;return paint()}
   vt=Math.max(-150,Math.min(150,vt+push));vy+=lift;ctx.frame(flow)};
  const draw=()=>{const b=get('battery'),p=get('power'),m=b.charging+'|'+b.plugged+'|'+p+note,s=note||estimate(b),has=b.has!==false;
   pct.textContent=!has?'Mains power':b.has?b.level+'%':'';
   el.classList.toggle('mains',!has);el.classList.toggle('charging',b.charging);el.classList.toggle('low',has&&b.level<=20&&!b.plugged);el.classList.toggle('saving',p==='low');el.classList.toggle('boost',p==='high');
   const [health,cycles]=q('.wear').children;health.hidden=b.health==null;cycles.hidden=b.cycles==null;q('.wear').hidden=health.hidden&&cycles.hidden;
   health.lastElementChild.textContent=b.health+'%';cycles.firstElementChild.textContent=b.cycles;cycles.lastElementChild.textContent=b.cycles===1?'cycle':'cycles';
   keys=Object.keys(MODES).filter(k=>(b.modes||[]).includes(k));dial.hidden=keys.length<2;range.max=Math.max(1,keys.length-1);for(const k in MODES)q('p .'+k).hidden=!keys.includes(k);
   if(!wait&&!dial.classList.contains('hold'))park();
   if(est.textContent!==s)est.textContent=s;
   if(mode&&mode!==m&&!calm.matches)est.animate({opacity:[0,1],transform:['translateY(6px)','none']},{duration:350,easing:'cubic-bezier(.22,1,.36,1)'});mode=m;
   if(b.charging!==was){was=b.charging;slosh(was?110:-60,was?120:0)}else slosh()};
  // the knob follows the finger and shows where it would land. Only letting go sends it, because macOS may ask for a password.
  // Until the Mac says the mode has changed the knob goes back to the true one.
  const slide=v=>{range.value=v;dial.style.setProperty('--p',v/range.max);const k=keys[Math.round(v)]||'auto';dial.dataset.at=k;range.setAttribute('aria-valuetext',MODES[k].full)},park=()=>slide(Math.max(0,keys.indexOf(get('power'))));
  const say=(s,g=false)=>{note=s;gone=g;draw();fade()};
  // a reason goes away 4 s after it can be seen: the password dialog closes the notch
  const fade=()=>{if(!gone||!ctx.visible())return;gone=false;const s=note;setTimeout(()=>{if(note===s){note='';draw()}},4000)};on('open',fade);on('tab',fade);
  const choose=async k=>{clearTimeout(wait);wait=0;dial.classList.remove('hold','drag');park();if(asking||k===get('power'))return;
   asking=true;const slow=setTimeout(say,1000,'Waiting for your password');// it is asked once, then the change takes a moment
   try{await Native.call('battery.mode',{mode:k});clearTimeout(slow);say('')}catch(e){clearTimeout(slow);say(e.message,true)}asking=false};
  // from the keyboard or a screen reader: walk to a stop first, it is sent after a short rest there
  const walk=d=>{slide(Math.max(0,Math.min(keys.length-1,keys.indexOf(dial.dataset.at)+d)));clearTimeout(wait);wait=setTimeout(()=>choose(dial.dataset.at),900)};
  on('open',o=>{if(!o&&wait){clearTimeout(wait);wait=0;park()}});// leaving drops a choice that was not sent
  range.oninput=()=>{if(dial.classList.contains('hold'))slide(+range.value)};
  range.onchange=()=>{const d=Math.sign(range.value-keys.indexOf(dial.dataset.at));if(d&&!dial.classList.contains('hold'))walk(d)};
  range.onpointerdown=()=>{clearTimeout(wait);wait=0;dial.classList.add('hold')};range.onpointermove=e=>{if(e.buttons)dial.classList.add('drag')};
  addEventListener('pointerup',()=>{if(dial.classList.contains('hold'))choose(dial.dataset.at)});
  addEventListener('pointercancel',()=>{dial.classList.remove('hold','drag');if(!wait)park()});
  range.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,Home:-2,End:2}[e.key];if(!d)return;e.preventDefault();e.stopPropagation();walk(d)};
  on('power',p=>{draw();if(p==='high')slosh(120,90)});

  /* every connected device that reports a charge. Earbuds that report each side get a row of three rings, the rest one line each */
  const rack=q('.rack'),off=q('.off'),fix=q('.off button');let shape='',command;
  fix.onclick=()=>Native.call(...command).catch(e=>{off.firstElementChild.textContent=e.message});
  Native.on('bluetooth',b=>{const linked=b.devices.filter(d=>d.connected),told=linked.filter(d=>Object.values(d.battery||{}).some(v=>v!=null)),ok=b.status==='ok'&&b.on;let i=0;
   const rows=!ok?[]:told.map(d=>{const v=d.battery,parts=[['left','Left'],['case','Case'],['right','Right']].filter(([k])=>v[k]!=null);
    if(!parts.length)return dev(d.kind,d.name,d.name,v.main,i++);
    const g=document.createElement('div');g.className='rows';g.innerHTML='<b class="hd" aria-hidden="true"></b>';g.firstChild.textContent=d.name;g.append(...parts.map(([k,n])=>dev(k,n,d.name+' '+n.toLowerCase(),v[k],i++)));return g});
   rows.sort((a,b)=>b.classList.contains('rows')-a.classList.contains('rows'));
   const s=rows.length+'|'+i;rack.classList.toggle('fresh',s!==shape);shape=s;const at=rack.scrollTop;rack.replaceChildren(...rows);rack.scrollTop=at;
   const [text,label,...go]=b.status==='ask'?['See the charge of your mouse, keyboard and AirPods here','Allow Bluetooth','bluetooth.allow']:b.status!=='ok'?['The Notch may not use Bluetooth','Allow Bluetooth','bluetooth.allow']
    :!b.on?['Bluetooth is off','Turn on','bluetooth.power',{on:true}]:[linked.length?'Your connected devices do not report a battery':'No devices connected',''];
   off.hidden=!!rows.length;off.firstElementChild.textContent=text;fix.hidden=!label;fix.textContent=label;command=go});
  // it is a liquid: it reacts to the pointer, and to the tab sliding in
  cell.onpointermove=e=>slosh(Math.max(-30,Math.min(30,e.movementX*4)));
  cell.onpointerdown=()=>slosh(90,60);
  el.addEventListener('transitionrun',e=>{if(e.target===el&&e.propertyName==='transform'&&el.classList.contains('on'))slosh(70)});
  on('battery',draw);
 }});
}
