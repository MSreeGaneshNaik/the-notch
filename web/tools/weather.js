{
// Places come from the Mac (Sources/WeatherFeature.swift) as `weather` events, temperatures in °C. Kinds of sky:
// s clear, p partly cloudy, c cloudy, f fog, r rain, n snow, t thunder.
const calm=matchMedia('(prefers-reduced-motion:reduce)'),clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const f=c=>c*1.8+32,both=c=>`<span>${Math.round(c)}°</span><span>${Math.round(f(c))}°</span>`;
// Both units are always in the page; CSS rolls between them.
const deg=c=>`<span class="roll num">${both(c)}</span>`;
// Temperature p hours from now: a smooth curve through the hourly readings.
const temp=(c,p)=>{const i=Math.floor(p),k=p-i,[a,b,d,e]=[-1,0,1,2].map(j=>c.hours[clamp(i+j,0,c.hours.length-1)].temp);return b+k*(d-a+k*(2*a-5*b+4*d-e+k*(3*(b-d)+e-a)))/2};
const time=(d,tz,o)=>d.toLocaleTimeString([],{...o,timeZone:tz});
// Hour of the day at p hours from now. "Now" is this very minute, not the start of its hour.
const hour=(c,p)=>(c.hour+Math.max(p,clamp((Date.now()-c.hours[0].t)/36e5)))%24;
const isNight=(c,p)=>{const d=hour(c,p);return d<c.sunrise||d>=c.sunset},kind=(c,i)=>c.hours[i].kind;
const says=(k,night)=>({s:night?'Clear':'Sunny',p:'Partly cloudy',c:'Cloudy',f:'Fog',r:'Rain',n:'Snow',t:'Thunder'})[k];
/* small condition icons */
const CL='M7 19.500a4.600 4.600 0 0 1-.4-9.200A6 6 0 0 1 18 11.400a4.100 4.100 0 0 1-.5 8.100Z',MO='M14.500 3.500a8.500 8.500 0 1 0 6 11.500A7.500 7.500 0 0 1 14.500 3.500Z';
const SU='<circle cx="12" cy="12" r="4.600"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/>';
const UNDER={r:'<path class="wet" d="M8 17.500l-1.200 3.500M12.500 17.500l-1.200 3.500M17 17.500l-1.200 3.500"/>',n:'<path class="flake" d="M7 18.500v0M12 21.500v0M17 18.500v0"/>',f:'<path class="mist" d="M5 18h14M8 21.500h9"/>',t:'<path class="zap" d="M12.500 13.500 9 18.500h3l-1 4.500 4.500-6h-3l1.500-3.500Z"/>'};
const icon=(k,night)=>{const star=night?`<path class="mo" d="${MO}"/>`:`<g class="su">${SU}</g>`;
 return `<svg class="cond" viewBox="0 0 24 24" aria-hidden="true">${k==='s'?star:k==='p'?`<g transform="translate(9 0) scale(.62)">${star}</g><path class="cl" d="${CL}"/>`:k==='c'?`<path class="cl far" d="${CL}" transform="translate(7.500 -1.500) scale(.7)"/><path class="cl" d="${CL}"/>`:`<path class="cl" d="${CL}" transform="translate(0 -5)"/>${UNDER[k]}`}</svg>`};
/* the sky */
const cloud=n=>`<svg class="puff p${n}" viewBox="0 0 200 86"><path d="M34 84C14 84 4 72 6 59 8 47 19 40 31 42 33 24 50 14 66 19 76 3 104-2 120 14c8 8 11 16 11 22 15-8 33 0 35 16 18-2 30 8 28 19-2 9-10 13-20 13Z"/><path class="shade" d="M34 84C14 84 4 72 6 59 20 76 44 64 62 71c20 8 42-6 62 0 24 8 48-5 70 0-2 9-10 13-20 13Z"/></svg>`;
const edge=(x,s)=>[[0,-6,46],[-34,26,40],[8,52,50],[-46,84,46],[-8,112,44],[-30,150,50]].map(([a,y,r])=>`<circle cx="${x+a*s}" cy="${y}" r="${r}"/>`).join('');
const bank=`<svg viewBox="0 0 1000 160" preserveAspectRatio="none"><path d="M110 0H890V160H110Z"/>${edge(110,1)}${edge(890,-1)}</svg>`;
// Fixed scatter, so the sky is the same every visit.
const stars=[0,1].map(g=>`<svg class="stars" viewBox="0 0 632 160" preserveAspectRatio="xMidYMid slice">${[...Array(26)].map((_,i)=>{const n=i*2+g;return`<circle cx="${n*197.3%632|0}" cy="${n*61.7%112|0}" r="${[.7,1,1.5][n%3]}"/>`}).join('')}</svg>`).join('');
const sky=`<i class="sky day"></i><i class="sky dusk"></i><i class="sky gloom"></i><i class="sky dark"></i><div class="night">${stars}<i class="shoot"></i></div>
<div class="arc"><div class="body sunny"><b><i class="halo"></i><i class="disc"></i></b></div><div class="body moony"><b><i class="halo"></i><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18"/><path d="M20 2a18 18 0 0 1 0 36 23 23 0 0 0 0-36Z"/><g><circle cx="29" cy="14" r="2.500"/><circle cx="32" cy="22" r="1.800"/><circle cx="28" cy="29" r="2.200"/></g></svg></b></div></div>
<div class="deck">${cloud(5)}${cloud(6)}${cloud(7)}</div><div class="puffs">${[1,2,3,4].map(cloud).join('')}</div><div class="fog"><i></i><i></i></div><div class="rain"><i></i><i></i></div><div class="snow"><i></i><i></i></div><div class="bolt"><i></i></div>`;

const TOP=78,DROP=18; // px in the hero: the ridge of the hill is the temperature curve
const draw=c=>{
 const t=[...Array(8)].map((_,i)=>temp(c,i)),fine=[...Array(71)].map((_,i)=>temp(c,i/10)),hi=Math.max(...fine),span=Math.max(4,hi-Math.min(...fine)); // a steady day stays a gentle hill
 c.y=p=>TOP+(hi-temp(c,p))/span*DROP;
 // columns are 1 wide; left of "Now" the hill just rolls off to the edge of the sky
 const y0=c.y(0),pts=[...[-4,-3.5,-3,-2.5,-2,-1.5,-1,-.5,0].map(x=>[x,y0+(1-Math.cos(x*1.5))*(98-y0+6)/2]),...fine.map((v,i)=>[i/10+.5,c.y(i/10)]),[8.5,c.y(7)]];
 const line='M'+pts.map(([x,y])=>`${x.toFixed(2)} ${y.toFixed(1)}`).join('L'),hill=line+'V160H-4Z',crest='M'+pts.slice(9,-1).map(([x,y])=>`${x.toFixed(2)} ${y.toFixed(1)}`).join('L');
 const min=Math.min(...c.days.map(d=>d.low)),wide=Math.max(...c.days.map(d=>d.high))-min||1;
 c.at=i=>time(new Date(c.hours[i].t),c.tz,{hour:'numeric'}).replace(/\s/g,' ');
 c.el.innerHTML=`<div class="hero"><div class="scene" aria-hidden="true">${sky}</div>
<svg class="far" viewBox="0 0 632 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 104C60 74 120 80 190 96S330 72 410 84 540 62 632 84V160H0Z"/></svg>
<div class="read"><div class="big">${deg(t[0])}</div><div class="what"><b></b><span class="clock num"></span></div></div>
<div class="hours" role="group" aria-label="Next 8 hours"><svg class="hill" viewBox="0 0 8 160" preserveAspectRatio="none" aria-hidden="true"><path class="land" d="${hill}"/><path class="land dark" d="${hill}"/><path class="crest" d="${crest}"/></svg>
<div class="mark" aria-hidden="true"><i class="col"></i><div class="ride"><i class="knob"></i></div></div>${t.map((v,i)=>
 `<div class="hr" style="--i:${i}">${deg(v)}${icon(kind(c,i),isNight(c,i))}<span>${i?c.at(i).replace(' ',''):'Now'}</span></div>`).join('')}<input type="range" min="0" max="7" step="1" value="${Math.round(c.p)}" aria-label="Look ahead, by hour"></div></div>
<div class="days up" role="group" aria-label="Next days">${c.days.map(({low:a,high:b,kind:k},i)=>
 `<div style="--i:${i}"><span class="day">${i?new Date(c.hours[0].t+(12-c.hour+i*24)*36e5).toLocaleDateString([],{weekday:'short',timeZone:c.tz}):'Today'}</span>${icon(k)}<span class="lo dim">${deg(a)}</span><span class="range"><i style="left:${(a-min)/wide*100}%;right:${100-(b-min)/wide*100}%"></i></span><span class="hi">${deg(b)}</span></div>`).join('')}</div>`;
 const $=s=>c.el.querySelector(s);
 c.ui={big:$('.big .roll'),what:$('.what b'),clock:$('.clock'),input:$('input'),mark:$('.mark'),ride:$('.ride'),sun:$('.sunny'),moon:$('.moony'),dusk:$('.dusk'),gloom:$('.gloom'),dark:$('.sky.dark'),night:$('.night'),land:$('.land.dark'),deck:$('.deck'),puffs:$('.puffs'),rain:$('.rain'),fog:$('.fog'),snow:$('.snow'),bolt:$('.bolt')};
 c.ui.input.oninput=e=>c.go(+e.target.value);
 // drag anywhere on the hill: the marker follows the finger, then settles on the nearest hour
 const hours=$('.hours');let box=null;const at=e=>clamp((e.clientX-box.left)/box.width*8-.5,0,7);
 hours.onpointerdown=e=>{if(e.button)return;box=hours.getBoundingClientRect();hours.setPointerCapture(e.pointerId);hours.classList.add('drag','ptr');c.ui.input.focus({preventScroll:true});c.go(at(e));e.preventDefault()};
 hours.onkeydown=()=>hours.classList.remove('ptr'); // the focus ring is for keys only
 hours.onpointermove=e=>{if(box)c.go(at(e))};
 hours.onpointerup=hours.onpointercancel=()=>{if(box){box=null;hours.classList.remove('drag');c.go(Math.round(c.to));if(c.late){c.late=false;draw(c)}}};
 c.shown=c.n=null;scene(c);say(c,Math.round(c.to))};

/* Everything the marker moves: sun, moon, light, clouds, rain, and the reading. Transform and opacity only. */
const CLOUD={s:.28,p:.9,c:1,f:.5,r:1,n:1,t:1},GLOOM={s:0,p:.15,c:.65,f:.6,r:.95,n:.55,t:1},DECK={s:0,p:0,c:.85,f:.5,r:1,n:.9,t:1},WET={r:1,t:1},FOG={f:1},SNOW={n:1},BOLT={t:1};
const scene=c=>{const u=c.ui,p=c.p,d=hour(c,p),rise=c.sunrise,set=c.sunset,i=Math.floor(p),a=kind(c,i),b=kind(c,Math.min(7,i+1)),mix=m=>(m[a]||0)+((m[b]||0)-(m[a]||0))*(p-i);
 const light=clamp((d-rise+.7)/1.6)*clamp((set+.7-d)/1.6),low=Math.max(0,1-Math.min(Math.abs(d-rise),Math.abs(d-set))/1.8),gloom=mix(GLOOM);
 // each body crosses the whole sky between its rise and its set. In polar night no sun rises, in polar day no moon shows
 const sun=(d-rise)/(set-rise||1),moon=((d-set+24)%24)/(24-set+rise||1);
 for(const[e,q,up]of[[u.sun,sun,set>rise],[u.moon,moon,set-rise<24]]){const v=clamp(q,-.1,1.1);e.style.transform=`translate(${v*100}%,${116-Math.sin(v*Math.PI)*62}px)`;e.style.opacity=(!up||q<-.09||q>1.09?0:1)*(1-gloom*.75)}
 u.dusk.style.opacity=low*(1-gloom*.7);u.gloom.style.opacity=gloom;u.dark.style.opacity=(1-light)*(1-low*.45)*(1-gloom*.12);u.night.style.opacity=(1-light)*(1-gloom*.85);u.land.style.opacity=1-light;
 u.puffs.style.opacity=mix(CLOUD)*(.3+.7*light);u.deck.style.opacity=mix(DECK)*(.25+.75*light);u.rain.style.opacity=mix(WET);u.fog.style.opacity=mix(FOG);u.snow.style.opacity=mix(SNOW);u.bolt.style.opacity=mix(BOLT);
 u.mark.style.transform=`translateX(${p*100}%)`;u.ride.style.transform=`translateY(${c.y(p)}px)`;
 const t=temp(c,p),v=Math.round(t)+'°'+Math.round(f(t))+'°';if(v!==c.shown){c.shown=v;const[x,y]=u.big.children;x.textContent=Math.round(t)+'°';y.textContent=Math.round(f(t))+'°'}
 const n=Math.round(p);if(n!==c.n||!u.what.textContent){const was=u.what.textContent,s=says(kind(c,n),isNight(c,n));c.n=n;
  if(was!==s){u.what.textContent=s;if(was&&!calm.matches)u.what.animate({opacity:[0,1],transform:['translateY(8px)','none']},{duration:260,easing:'cubic-bezier(.22,1,.36,1)'})}
  }
 clock(c)};
const clock=c=>{const s=c.n?'at '+c.at(c.n):time(new Date,c.tz,{hour:'numeric',minute:'2-digit'})+' there';if(c.ui.clock.textContent!==s)c.ui.clock.textContent=s};
const say=(c,n)=>c.ui.input.setAttribute('aria-valuetext',`${n?c.at(n):'Now'}, ${Math.round(c.el.parentNode.classList.contains('f')?f(temp(c,n)):temp(c,n))}°, ${says(kind(c,n),isNight(c,n))}`);

// No forecast to draw: a plain sky that says why, with the one button that helps.
const note=(e,title,text,label,run)=>{e.innerHTML=`<div class="hero note"><div class="scene" aria-hidden="true"><i class="sky day"></i><div class="puffs">${[1,2,3,4].map(cloud).join('')}</div></div><b></b><p></p></div>`;
 const h=e.firstChild;h.children[1].textContent=title;h.children[2].textContent=text;if(label){const b=document.createElement('button');b.className='pill';b.textContent=label;b.onclick=run;h.append(b)}};

Notch.tool({id:'weather',name:'Weather',
 icon:'M8 5V3M3.8 6.8 2.4 5.4M2 11H1M12.2 6.8l1.4-1.4M4.6 12.6A4 4 0 1 1 11.6 9M9.5 20a4 4 0 0 1-.3-8 5.2 5.2 0 0 1 9.9 1.2A3.5 3.5 0 0 1 18.5 20Z',
 mount(el,ctx){
  el.innerHTML=`<svg class="defs" width="0" height="0" aria-hidden="true"><linearGradient id="wx-puff" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#cfdae6"/></linearGradient><linearGradient id="wx-deck" x2="0" y2="1"><stop stop-color="#8496a6"/><stop offset="1" stop-color="#b4c0ca"/></linearGradient></svg>
<div class="bar"><div class="tabs" role="group" aria-label="City"></div><div class="find">${Notch.svg('M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM15.500 15.500 20 20')}<input type="text" placeholder="Search for a city" aria-label="Search for a city" autocomplete="off" spellcheck="false" maxlength="60"></div><button class="add" aria-label="Add or remove a city" aria-expanded="false">${Notch.svg('M12 5v14M5 12h14')}</button><button class="unit" aria-label="Show Fahrenheit"><i></i><span>°C</span><span>°F</span></button></div>
<div class="pop" role="group" aria-label="Cities" hidden></div><div class="city empty"></div>
<div class="foot"><button>Weather data by Open-Meteo.com</button><button>CC BY 4.0</button><span role="status"></span></div><div class="front" aria-hidden="true">${bank.repeat(3)}</div>`;
  const $=q=>el.querySelector(q),tabs=$('.tabs'),find=$('.find input'),pop=$('.pop'),plus=$('.add'),unit=$('.unit'),empty=$('.empty'),front=$('.front');
  let cities=[],cur=null,want=null,edit=false,snap=null,roll=[],dir=1;
  // a new city arrives as weather: a bank of cloud crosses the sky and the city changes behind it. Changing your mind sends it back.
  const sweep=d=>{if(calm.matches)return;const busy=roll[0]?.playState==='running';
   if(busy){if(d!==dir)roll.forEach(a=>a.reverse())}
   else roll=[...front.children].map((e,i)=>{const k=[`translateX(${66+i*12}%)`,`translateX(${-126+i*12}%)`];return e.animate({transform:d>0?k:k.reverse()},{duration:700,easing:'cubic-bezier(.4,.1,.6,.9)'})});
   dir=d};
  const pick=c=>{if(c===cur)return;if(cur&&c){front.classList.toggle('dark',!!c.now&&isNight(c,0));sweep(cities.indexOf(c)>cities.indexOf(cur)?1:-1)}cur=c;
   cities.forEach(o=>{o.el.classList.toggle('on',o===c);o.el.inert=o!==c;o.tab.setAttribute('aria-pressed',o===c)})};
  const add=id=>{const c={id,p:0,to:0,v:0,el:document.createElement('div'),tab:document.createElement('button')};c.el.className='city';c.el.inert=true;el.insertBefore(c.el,front);
   const move=(t,dt)=>{const n=Math.ceil(dt/.004);for(let j=0;j<n;j++){c.v+=((c.to-c.p)*520-c.v*38)*dt/n;c.p+=c.v*dt/n}
    const done=calm.matches||Math.abs(c.to-c.p)<.002&&Math.abs(c.v)<.02;if(done){c.p=c.to;c.v=0}c.p=clamp(c.p,0,7);if(c.now)scene(c);return !done};
   c.go=v=>{c.to=v;const n=Math.round(v);c.ui.input.value=n;say(c,n);ctx.frame(move)};
   c.tab.onclick=()=>pick(c);return c};
  const sync=w=>{snap=w;
   const old=cities;cities=w.places.map(p=>{const c=old.find(o=>o.id===p.id)||add(p.id),k=JSON.stringify([p,!p.now&&w.status]);
    if(c.key!==k){c.key=k;Object.assign(c,p);c.tab.textContent=p.name;c.tab.title=[p.name,p.detail].filter(Boolean).join(', ');
     if(p.now){c.hour=+new Intl.DateTimeFormat('en-US',{hour:'numeric',hourCycle:'h23',timeZone:c.tz}).format(p.hours[0].t);
      if(c.el.querySelector('.drag'))c.late=true;else{const held=c.el.contains(document.activeElement);draw(c);if(held)c.ui.input.focus({preventScroll:true})}}
     else if(w.status==='offline')note(c.el,'No forecast yet','The weather service did not answer. Check your connection.','Try again',()=>Native.send('weather.refresh'));
     else note(c.el,'Getting the forecast','One moment.')}
    return c});
   for(const c of old)if(!cities.includes(c)){c.el.remove();c.tab.remove()}
   cities.forEach((c,i)=>{if(tabs.children[i]!==c.tab)tabs.insertBefore(c.tab,tabs.children[i]||null)});
   el.classList.toggle('none',!cities.length);empty.classList.toggle('on',!cities.length);empty.inert=!!cities.length;
   const next=cities.find(c=>c.id===want)||(cities.includes(cur)?cur:cities[0])||null;if(next?.id===want)want=null;pick(next);
   units(Native.load('weather.f')??w.fahrenheit);
   $('.foot span').textContent=w.status==='offline'&&w.at?`Offline. Updated ${new Date(w.at).toLocaleString([],{...Date.now()-w.at>72e6&&{weekday:'short'},hour:'numeric',minute:'2-digit'})}`:'';
   if(edit&&!find.value)list()};

  /* adding and removing, in the same bar */
  let turn=0,wait=0,finding=0;
  const row=(name,detail,label,run,icon)=>{const b=document.createElement('button'),n=document.createElement('b'),d=document.createElement('span');n.textContent=name;d.textContent=detail;b.append(n,d);if(icon)b.insertAdjacentHTML('beforeend',Notch.svg(icon));b.setAttribute('aria-label',label);b.onclick=run;return b};
  const tell=(text,fix)=>{const p=document.createElement('p');p.textContent=text;pop.replaceChildren(p,...fix?[row('Open System Settings','','Open System Settings',()=>Native.send('app.settings',{pane:'location'}))]:[]);pop.hidden=false};
  const list=()=>{const full=cities.length>4;find.disabled=full;find.placeholder=full?'Remove a city to add another':'Search for a city';
   pop.replaceChildren(...cities.some(c=>c.id==='here')||full?[]:[row('Use my location','','Use my location',here)],
    ...cities.map(c=>row(c.name,c.here?'My location':c.detail||'','Remove '+c.name,()=>Native.call('weather.remove',{id:c.id}).then(()=>edit&&(find.disabled?plus:find).focus(),e=>tell(e.message)),'M7 7l10 10M17 7 7 17')));pop.hidden=!cities.length};
  const editing=v=>{edit=v;turn++;clearTimeout(wait);find.value='';el.classList.toggle('edit',v);plus.setAttribute('aria-expanded',v);plus.setAttribute('aria-label',v?'Done':'Add or remove a city');if(v){list();find.focus({preventScroll:true})}else pop.hidden=true};
  const done=id=>{want=id;editing(false);if(snap)sync(snap)};
  const here=()=>{const me=finding=++turn;tell('Finding where you are');Native.call('weather.here').then(id=>{if(me!==turn)return;finding=0;id?done(id):editing(false)},e=>{if(me!==turn)return;finding=0;tell(e.message,Native.last('app')?.permissions?.location==='denied')})};
  const search=async()=>{const q=find.value.trim(),me=++turn;if(q.length<2)return cities.length?list():pop.hidden=true;
   try{const got=await Native.call('weather.search',{q})||[];if(me!==turn)return;
    if(!got.length)return tell('No city by that name');
    pop.replaceChildren(...got.map(g=>{const b=row(g.name,g.detail,`Add ${g.name}, ${g.detail}`,()=>Native.call('weather.add',{id:g.id}).then(done,e=>tell(e.message)));b.dataset.q=q;return b}));pop.hidden=false}
   catch(e){if(me===turn)tell(e.message)}};
  find.oninput=()=>{turn++;clearTimeout(wait);wait=setTimeout(search,250)};
  find.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&pop.firstChild?.dataset.q===find.value.trim())pop.firstChild.click()}; // only a result of this very text
  el.addEventListener('keydown',e=>{if(e.key==='Escape'&&(edit||!pop.hidden)){e.stopPropagation();editing(false);if(cities.length)plus.focus()}});
  plus.onclick=()=>editing(!edit);
  note(empty,'What is it like outside?','Search for a city above, or start with where you are.','Use my location',here);

  const units=v=>{el.classList.toggle('f',v);unit.setAttribute('aria-pressed',v);cities.forEach(c=>c.now&&say(c,Math.round(c.to)))};
  unit.onclick=()=>{const v=!el.classList.contains('f');Native.save('weather.f',v);units(v)};
  ['https://open-meteo.com/','https://open-meteo.com/en/licence'].forEach((url,i)=>$('.foot').children[i].onclick=()=>Native.send('app.url',{url}));
  Native.on('weather',sync);
  // the clock and the sun keep up with the minute
  setInterval(()=>{if(ctx.visible()&&cur?.now)scene(cur)},5000);
  Notch.on('open',v=>{el.classList.toggle('open',!!v);if(v){if(cur?.now)scene(cur)}else{if(finding!==turn&&(edit||!pop.hidden))editing(false); // macOS's own question closes the notch: its answer still counts
   for(const c of cities)if(c.now){c.p=c.v=0;c.go(0);scene(c)}}}); // .on stays set while the notch is closed
 }});
}
