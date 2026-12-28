// Calendar: a tear-off page for today, a month grid, the chosen day's events and a sheet to add or edit them.
// 'events' holds the Mac's (mac:true, colour a hex, one entry per day under one id) and those kept in the app (colour 0 to 3) from before Calendar was connected.
{
const MIN=6e4,mk=(tag,cls,text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});

/* dates are local 'YYYY-MM-DD' and times 'HH:MM', exactly what the native inputs speak; both sort as text */
const two=n=>String(n).padStart(2,'0'),key=d=>`${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`;
const day=k=>{const[y,m,d]=k.split('-');return new Date(y,m-1,d)},shift=(k,n)=>{const d=day(k);d.setDate(d.getDate()+n);return key(d)};
const stamp=(e,t)=>{const d=day(e.date),[h,m]=e[t].split(':');return+d.setHours(h,m)};
const mins=t=>t.slice(0,2)*60+ +t.slice(3),end=t=>t==='23:59'?1440:mins(t),time=m=>{m=Math.min(m,1439);return two(Math.floor(m/60))+':'+two(m%60)};
const isDate=k=>/^\d{4}-\d\d-\d\d$/.test(k)&&key(day(k))===k,isTime=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const clean=e=>e&&typeof e.id==='string'&&typeof e.title==='string'&&e.title.trim()&&isDate(e.date)&&(e.allDay===true||isTime(e.from)&&isTime(e.to)&&e.to>e.from)
 ?{id:e.id,title:e.title.trim().slice(0,200),date:e.date,allDay:e.allDay===true,from:isTime(e.from)?e.from:'09:00',to:isTime(e.to)?e.to:'10:00',color:[0,1,2,3].includes(e.color)?e.color:1}:null;
const order=(a,b)=>b.allDay-a.allDay||(a.from<b.from?-1:a.from>b.from?1:0);

const kept=Native.load('calendar',[]),local=()=>Notch.get('events').filter(e=>!e.mac);
let status='',weekStart,reweek=()=>{};
Notch.set('events',(Array.isArray(kept)?kept:[]).map(clean).filter(Boolean));
const settle=c=>{if(Number.isInteger(c.weekStart)&&c.weekStart!==weekStart){weekStart=c.weekStart;reweek()}status=c.status;Notch.set('events',[...local(),...c.events.map(e=>({...e,mac:true}))])};
Native.on('calendar',settle);
Notch.on('events',()=>Native.save('calendar',local()));

// the grid counts Gregorian days, so the month names must too; these calendars only count the years differently
const own=/^(buddhist|roc|japanese)$/.test(new Intl.DateTimeFormat().resolvedOptions().calendar),fmt=o=>new Intl.DateTimeFormat([],own?o:{calendar:'gregory',...o}),clock=fmt({hour:'numeric',minute:'2-digit'}),full=fmt({weekday:'long',year:'numeric',month:'long',day:'numeric'}),long=fmt({weekday:'long'}),month=fmt({month:'long'}),short=fmt({weekday:'short'}),letter=fmt({weekday:'narrow'}),named=fmt({month:'long',year:'numeric'}),md=fmt({month:'long',day:'numeric'});
weekStart??=(()=>{try{const l=new Intl.Locale(clock.resolvedOptions().locale);return(l.getWeekInfo?.()??l.weekInfo).firstDay%7}catch{return 1}})();
const until=ms=>{const m=Math.ceil(ms/MIN),h=Math.floor(m/60),d=Math.round(h/24);return m<=0?'now':m<60?`in ${m} min`:h<24?`in ${h}:${two(m%60)} hr`:`in ${d} day${d>1?'s':''}`};
const COLORS=['Ink','Red','Coral','Blush'],SMOOTH='cubic-bezier(.22,1,.36,1)',phone='M20.500 16.300v2.500a1.800 1.800 0 0 1-2 1.800C10.500 20 4 13.500 3.400 5.500a1.800 1.800 0 0 1 1.800-2h2.500a1.800 1.800 0 0 1 1.800 1.500l.5 2.600a1.800 1.800 0 0 1-.5 1.600L8.200 10.500a14 14 0 0 0 5.300 5.300l1.300-1.300a1.800 1.800 0 0 1 1.600-.5l2.600.5a1.800 1.800 0 0 1 1.500 1.800z';

Notch.tool({id:'calendar',name:'Calendar',icon:'M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01',
mount(el,ctx){
 const {svg,get,set}=Notch;
 el.innerHTML=`<section class="desk"><button class="pad"><span class="under"></span><span class="under two"></span><span class="page"></span><span class="fringe"></span><span class="slot"></span><span class="binder"><svg viewBox="0 0 132 30" preserveAspectRatio="none" aria-hidden="true"><rect y="6" width="132" height="18" rx="6"/></svg><i></i><i></i></span></button>
  <button class="call"><span class="flood"><i></i></span><span class="disc">${svg('<circle class="groove" cx="12" cy="12" r="11"/><circle class="ring" cx="12" cy="12" r="11" pathLength="1"/>')}${svg(phone)}${svg('M7 6h10a2.500 2.500 0 0 1 2.500 2.500v8A2.500 2.500 0 0 1 17 19H7a2.500 2.500 0 0 1-2.500-2.500v-8A2.500 2.500 0 0 1 7 6zM4.500 10.500h15M8.500 4v3M15.500 4v3')}</span><span class="say"><b></b><span class="num"></span></span></button><button class="btn flip"></button></section>
 <section class="month in" aria-label="Month"><div class="top"><b aria-live="polite"></b><button class="now">Today</button><button class="arrow" aria-label="Previous month">${svg('M14.500 6l-6 6 6 6')}</button><button class="arrow" aria-label="Next month">${svg('M9.500 6l6 6-6 6')}</button></div>
  <div class="grid" role="grid"><div class="names" role="row"></div><div class="panes" role="rowgroup"></div></div></section>
 <section class="day" aria-label="Events"><div class="top"><div><b></b><span class="dim"></span></div><button class="round main add" aria-label="Add event">${svg('M12 5v14M5 12h14')}</button></div><div class="scroll"><ul></ul><button class="free">${svg('M5 8.500A2.500 2.500 0 0 1 7.500 6h9A2.500 2.500 0 0 1 19 8.500v8a2.500 2.500 0 0 1-2.500 2.500h-9A2.500 2.500 0 0 1 5 16.500zM9 4v3M15 4v3M12 10v5M9.500 12.500h5')}<b>Nothing planned</b><span class="dim">Add an event</span></button></div>
  <div class="undo" role="status" inert><span></span><button>Undo</button></div></section>
 <form class="sheet" role="dialog" novalidate inert><input class="field title" name="title" maxlength="200" placeholder="Event name" aria-label="Title" autocomplete="off">
  <label class="field date"><input type="date" name="date" aria-label="Date" min="1900-01-01" max="9999-12-31"></label><label class="all">All day<input type="checkbox" role="switch" name="allDay"></label>
  <label class="field from">From<input type="time" name="from" aria-label="Start time"></label><label class="field to">To<input type="time" name="to" aria-label="End time"></label>
  <div class="marks" role="radiogroup" aria-label="Colour">${COLORS.map((n,i)=>`<input type="radio" name="color" value="${i}" aria-label="${n}" class="c${i}">`).join('')}</div>
  <p class="err" id="cal-err" role="alert"></p><div class="acts"><button type="button" class="btn cancel">Cancel</button><button class="btn main">Save</button></div></form>`;
 const $=s=>el.querySelector(s),pad=$('.pad'),call=$('.call'),flip=$('.flip'),panes=$('.panes'),ul=$('ul'),free=$('.free'),add=$('.add'),undo=$('.undo'),sheet=$('.sheet'),f=sheet.elements,calm=matchMedia('(prefers-reduced-motion:reduce)'),narrow=matchMedia('(max-width:600px)');
 const put=(e,t)=>{if(e.textContent!==t)e.textContent=t},move=(e,k,o)=>calm.matches?null:e.animate(k,{easing:SMOOTH,...o});
 const spring=getComputedStyle(document.documentElement).getPropertyValue('--spring').trim();
 let today=key(new Date()),sel=today,view=today.slice(0,7),cells=[],spot,ev=null,timer,open=false,dayView=false,editing=null,many=false,opener,dropped,span=60,shown=[],looks='';
 const tint=(e,c)=>{if(typeof c==='number')e.classList.add('c'+c);else e.style.setProperty('--c',c);return e};

 /* the tear-off page */
 const print=k=>{const d=day(k),p=mk('span','print');p.append(mk('span','',long.format(d)),mk('b','num',d.getDate()),mk('span','',month.format(d)));return p};
 const teeth=Array.from({length:45},(_,i)=>`${(i/44*100).toFixed(1)}% ${i%2?4.5+i*7%3:i*5%3}px`).join();
 pad.style.setProperty('--loose',`polygon(${teeth},100% 100%,0 100%)`);pad.style.setProperty('--fringe',`polygon(0 0,100% 0,${teeth.split(',').reverse().join()})`);
 const turn=()=>{$('.page').replaceChildren(print(today));pad.setAttribute('aria-label',full.format(day(today))+'. Tear the page again')};
 const tear=(delay=0)=>{
  const slot=$('.slot'),old=shift(today,-1),fall=mk('span','fall'),torn=mk('span','torn'),D=1350;slot.replaceChildren(fall);fall.append(torn);
  const run=(e,k,o)=>e.animate(k,{duration:D,delay,fill:'both',...o});
  if(calm.matches){const p=mk('span','page');p.append(print(old));torn.append(p);return run(fall,{opacity:[1,0]},{duration:400}).onfinish=()=>fall.remove()}
  // five hinged slices of one sheet, each nested in the one above, so equal small bends add up to a round curl
  for(let i=0,at=torn;i<5;i++){const s=mk('span','slice'),front=mk('span','front'),shade=mk('span','shade');s.style.setProperty('--i',i);front.append(print(old),shade);s.append(front,mk('span','back'));at.append(s);at=s;
   const bend=[0,3+i*2.5,8+i*5,-3-i*2,10+i*3];if(i)run(s,bend.map((a,j)=>({transform:`rotateX(${a}deg)`,offset:[0,.2,.46,.7,1][j],easing:'ease-in-out'})));
   run(shade,{opacity:[0,.5,1,.25,.6],offset:[0,.2,.46,.7,1]})}
  const cast=mk('span','cast');fall.before(cast);run(cast,{opacity:[0,.5,1,.7,0],offset:[0,.2,.46,.72,.95]}).onfinish=()=>cast.remove();
  // the rip runs left to right in short catches, the last corner lets go, then the sheet swings and drops
  run(torn,[[0,0,0,0,0,0],[.07,0,0,-1,0,0],[.12,0,0,-1.4,0,0],[.2,0,1,-4,0,0],[.24,0,1,-4.4,2,0],[.33,0,2,-8,3,0],[.37,0,2,-8.6,4,0],[.46,-2,5,-15,8,4],[.7,6,52,3,24,14],[1,74,138,34,38,-34]]
   .map(([offset,x,y,z,rx,ry])=>({offset,transform:`translate3d(${x}px,${y}px,0) rotateZ(${z}deg) rotateX(${rx}deg) rotateY(${ry}deg)`,easing:offset<.46?'ease-out':offset<1?'cubic-bezier(.45,.05,.6,.95)':'linear'})));
  run($('.page .print'),{opacity:[.35,.8,1],transform:['scale(.96)','scale(.985)','none'],offset:[0,.45,.8]});
  for(let i=0;i<11;i++){const b=mk('i','bit'),x=(i+.5)/11,side=i%2?1:-1,far=14+i*17%30;b.style.left=x*100+'%';fall.after(b);
   run(b,[{transform:'none',opacity:0},{transform:`translate(${side*far*.5}px,${-9-i*5%9}px) rotate(${side*120}deg)`,opacity:1,offset:.25},{opacity:1,offset:.7},{transform:`translate(${side*far}px,${50+i*23%50}px) rotate(${side*(300+i*40)}deg) scale(.7)`,opacity:0}],{delay:delay+x*.44*D,duration:760,easing:'cubic-bezier(.3,.3,.7,1)'}).onfinish=()=>b.remove()}
  run(fall,{opacity:[1,1,0],offset:[0,.76,1]}).onfinish=()=>fall.remove()};
 pad.onclick=()=>tear();
 // runs whenever the tab shows, the minute changes or the page wakes: new date, new page, and one tear a day
 const check=delay=>{const k=key(new Date());
  if(k!==today){const was=today;today=k;turn();if(sel===was&&!open)pick(k);paneFor(0);looks='';list(0)}
  if(ctx.visible()&&!document.hidden&&Native.load('calendar-day')!==k){Native.save('calendar-day',k);tear(delay)}};
 new MutationObserver(()=>check(380)).observe(el,{attributes:true,attributeFilter:['class']});Notch.on('open',()=>check(480));document.addEventListener('visibilitychange',()=>{check(0);tick()});

 /* the month */
 const on=k=>get('events').filter(e=>e.date===k).sort(order);
 const names=(f=short)=>{const row=$('.names'),r=new Range;row.replaceChildren();for(let i=0;i<7;i++){const d=new Date(2026,1,1+weekStart+i),n=mk('span','',f.format(d));n.setAttribute('role','columnheader');n.setAttribute('aria-label',long.format(d));row.append(n)}
  if(f===short&&[...row.children].some(n=>{r.selectNodeContents(n);return r.getBoundingClientRect().width>n.offsetWidth-4}))names(letter)};// Persian and Thai have no short ones
 const dots=pop=>cells.forEach(c=>{const l=on(c.k),s=l.slice(0,3).map(e=>e.color).join();c.b.setAttribute('aria-label',full.format(day(c.k))+(l.length?`, ${l.length} event${l.length>1?'s':''}`:''));
  if(s===c.s)return;c.s=s;c.dots.replaceChildren(...l.slice(0,3).map(e=>tint(mk('i',''),e.color)));if(pop)move(c.dots,{transform:['scale(0) translateY(-8px)','none']},{duration:600,easing:spring})});
 const mark=()=>{const i=cells.findIndex(c=>c.k===sel),stop=i<0?cells.findIndex(c=>c.k===view+'-01'):i;spot.classList.toggle('off',i<0);if(i>=0)spot.style.transform=`translate(${i%7*100}%,${Math.floor(i/7)*100}%)`;
  cells.forEach((c,j)=>{c.b.setAttribute('aria-selected',i===j);c.b.tabIndex=j===stop?0:-1})};
 const paneFor=dir=>{const head=day(view+'-01'),start=shift(view+'-01',-((head.getDay()-weekStart+7)%7)),p=mk('div','pane'),had=panes.contains(document.activeElement);
  put($('.month .top b'),named.format(head));$('.grid').setAttribute('aria-label',named.format(head));spot=mk('div','spot');spot.append(mk('i',''));p.append(spot);cells=[];
  for(let r=0;r<6;r++){const row=mk('div','row');row.setAttribute('role','row');for(let c=0;c<7;c++){const k=shift(start,r*7+c),b=mk('button',k.startsWith(view)?'':'other'),d=mk('span','dots');b.setAttribute('role','gridcell');b.dataset.date=k;b.append(mk('span','num',+k.slice(8)),d);
    if(k===today)b.setAttribute('aria-current','date');cells.push({k,b,dots:d,s:''});row.append(b)}p.append(row)}
  dots();mark();[...panes.children].slice(0,-1).forEach(e=>e.remove());const old=panes.lastElementChild;panes.append(p);
  const a=dir&&old&&move(old,{transform:['none',`translateX(${-dir*60}%)`],opacity:[1,0]},{duration:320,fill:'forwards'});
  if(a){old.inert=true;old.setAttribute('aria-hidden','true');a.onfinish=()=>old.remove();move(p,{transform:[`translateX(${dir*100}%)`,'none'],opacity:[0,1]},{duration:460})}else old?.remove();
  if(had)focusDay()};
 const focusDay=()=>cells.find(c=>c.b.tabIndex===0).b.focus({preventScroll:true});
 const show=v=>{if(v===view)return;const dir=v>view?1:-1;view=v;paneFor(dir)};
 const pick=k=>{if(!isDate(k)||k<'1900')return;const dir=Math.sign((k>sel)-(k<sel));sel=k;if(k.startsWith(view))mark();else show(k.slice(0,7));if(dir)list(dir)};
 const step=n=>{const d=day(view+'-01');d.setMonth(d.getMonth()+n);return key(d).slice(0,7)};
 const [prev,next]=el.querySelectorAll('.arrow');prev.onclick=()=>show(step(-1));next.onclick=()=>show(step(1));
 $('.now').onclick=()=>{pick(today);show(today.slice(0,7));if(!calm.matches)spot.firstChild.animate({transform:['none','scale(1.3)','scale(.9)','none']},{duration:450})};
 // the grid may slide away under a double click: its first click chose the day
 panes.onclick=e=>{const b=e.target.closest('[data-date]');if(!b||e.detail>1)return;pick(b.dataset.date);if(narrow.matches){dayView=true;sync()}else focusDay()};
 panes.ondblclick=()=>{if(!open)edit(null,panes)};
 panes.onkeydown=e=>{const k=e.target.dataset.date;if(!k||e.metaKey||e.ctrlKey||e.altKey)return;const w=(day(k).getDay()-weekStart+7)%7;let to={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-w,End:6-w}[e.key];
  if(e.key==='Enter'){e.preventDefault();pick(k);return edit(null,e.target)}
  if(e.key==='PageUp'||e.key==='PageDown'){const m=day(k),d=m.getDate();m.setDate(1);m.setMonth(m.getMonth()+(e.key==='PageUp'?-1:1));const end=new Date(m.getFullYear(),m.getMonth()+1,0).getDate();m.setDate(Math.min(d,end));to=Math.round((m-day(k))/864e5)}
  if(to===undefined)return;e.preventDefault();pick(shift(k,to));focusDay()};

 /* the chosen day */
 const list=dir=>{const events=shown=on(sel),was=looks;looks=sel+JSON.stringify(events.map(e=>[e.title,e.allDay,e.from,e.to,e.editable]));
  // the Mac's own word for what already shows: keep the rows, their focus and their animation
  if(!dir&&!dropped&&looks===was){[...ul.children].forEach((li,i)=>{li.dataset.id=events[i].id;tint(li,events[i].color)});return tick()}
  const before=dir?null:new Map([...ul.children].map(li=>[li.dataset.id,li.offsetTop])),d=day(sel);
  put($('.day .top b'),sel===today?'Today':long.format(d));put($('.day .top span'),md.format(d));
  ul.replaceChildren(...events.map((e,i)=>{const fixed=e.editable===false,li=tint(mk('li',''),e.color),b=mk('button','ev'),x=mk('button','del');li.dataset.id=e.id;
   b.append(mk('span','name',e.title),mk('span','when num',e.allDay?'All day':clock.formatRange(stamp(e,'from'),stamp(e,'to'))));b.setAttribute('aria-label',`${fixed?'':'Edit '}${e.title}, ${b.lastChild.textContent}`);b.title=e.calendar?`${e.title} (${e.calendar})`:e.title;li.append(b);if(fixed){b.disabled=true;return li}
   b.onclick=()=>edit(shown[i],li);
   x.innerHTML=svg('M7 7l10 10M17 7L7 17');x.setAttribute('aria-label','Delete '+e.title);x.onclick=()=>remove(shown[i],li);li.append(x);return li}));
  free.hidden=events.length>0;if(free.hidden===false&&!calm.matches)free.animate({transform:['scale(.94)','none'],opacity:[0,1]},{duration:350,easing:SMOOTH});
  tick();
  const tops=[...ul.children].map(li=>li.offsetTop);
  [...ul.children].forEach((li,i)=>{const was=before?.get(li.dataset.id);
   if(li.dataset.id===dropped){li.style.zIndex=1;li.scrollIntoView({block:'nearest'});move(li,[{transform:'translateY(-120px) rotate(-9deg)',opacity:0},{transform:'translateY(0) rotate(2deg) scale(1.03,.9)',opacity:1,offset:.45,easing:'ease-out'},{transform:'translateY(-9px) rotate(-1deg)',offset:.68,easing:'ease-in'},{transform:'scale(1.015,.96)',offset:.86},{transform:'none'}],{duration:680,delay:160,fill:'backwards',easing:'cubic-bezier(.5,0,.9,.6)'})}
   else if(dir)move(li,{transform:[`translateX(${dir*44}px)`,'none'],opacity:[0,1]},{duration:420,delay:i*45,fill:'backwards'});
   else if(was!==undefined&&was!==tops[i])move(li,{transform:[`translateY(${was-tops[i]}px)`,'none']},{duration:420})});
  dropped=null};
 // ask the Mac; if it refuses, show its last word again and say why. Resolves to that reason, or ''
 const ask=(name,args)=>Native.call(name,args).then(()=>'',e=>{settle(Native.last('calendar')||{status,events:[]});say(e.message);return e.message});
 const remove=(e,li)=>{const all=get('events').filter(o=>o.id===e.id),ghost=li.cloneNode(true),top=li.offsetTop;delete ghost.dataset.id;ghost.className+=' ghost';ghost.inert=true;ghost.style.top=top+'px';
  set('events',get('events').filter(o=>o.id!==e.id));
  if(!calm.matches){ul.after(ghost);ghost.animate([{transform:'none',opacity:1},{transform:'rotate(4deg) scale(.96)',opacity:1,offset:.25},{transform:'translate(30px,60px) rotate(16deg) scale(.7)',opacity:0}],{duration:420,easing:'ease-in'}).onfinish=()=>ghost.remove()}
  if(e.mac)ask('calendar.remove',{id:e.id});
  say('Event deleted',()=>{hush();const at=e.date;if(at!==sel)pick(at);dropped=e.id;set('events',[...get('events'),...all]);if(e.mac)ask('calendar.save',wire(e));add.focus({preventScroll:true})});undo.lastChild.focus({preventScroll:true})};
 const wire=({id,title,date,allDay,from,to})=>({id,title,date,allDay,from,to});
 const say=(text,back)=>{undo.firstChild.textContent=text;undo.lastChild.hidden=!back;undo.lastChild.onclick=back;undo.classList.add('on');undo.inert=false;clearTimeout(undo.t);undo.t=setTimeout(hush,6000)};
 const hush=()=>{clearTimeout(undo.t);if(undo.contains(document.activeElement))add.focus({preventScroll:true});undo.classList.remove('on');undo.inert=true};

 /* the sheet grows out of whatever opened it */
 const sync=()=>{const small=narrow.matches;el.classList.toggle('dayview',dayView);el.classList.toggle('editing',open);$('.month').inert=open||small&&dayView;$('.day').inert=open||small&&!dayView;$('.desk').inert=open&&small;sheet.inert=!open;put(flip,dayView?'Month':'Day')};
 const times=()=>{f.date.disabled=f.allDay.disabled=many;f.from.disabled=f.to.disabled=many||f.allDay.checked;sheet.classList.toggle('whole',f.allDay.checked)};
 const fault=(msg='',...bad)=>{put($('.err'),msg);for(const n of['title','date','from','to']){const b=bad.includes(n);f[n].toggleAttribute('aria-invalid',b);if(b){f[n].setAttribute('aria-invalid','true');f[n].setAttribute('aria-describedby','cal-err')}else f[n].removeAttribute('aria-describedby')}
  if(!bad.length)return;f[bad[0]].focus();bad.forEach(n=>move(f[n].closest('.field'),{transform:['none','translateX(-7px)','translateX(6px)','translateX(-3px)','none']},{duration:320}))};
 const edit=(e,from,draft)=>{hush();editing=e;opener=from;const hour=sel===today?Math.min(new Date().getHours()+1,23):9,v=e||{title:'',date:sel,allDay:false,from:time(hour*60),to:time(hour*60+60),color:1,...draft};many=!!e&&get('events').filter(o=>o.id===e.id).length>1;sheet.classList.toggle('mac',e?!!e.mac:status==='ok');
  f.title.value=v.title;f.date.value=v.date;f.from.value=v.allDay?'09:00':v.from;f.to.value=v.allDay?'10:00':v.to;f.allDay.checked=v.allDay;f.color.value=v.color;span=end(f.to.value)-mins(f.from.value);times();fault(many?'Change the dates in Calendar':'');sheet.setAttribute('aria-label',e?'Edit event':'New event');
  const r=(from===panes?add:from).getBoundingClientRect(),o=el.getBoundingClientRect();sheet.style.transformOrigin=`${r.left+r.width/2-o.left-sheet.offsetLeft}px ${r.top+r.height/2-o.top-sheet.offsetTop}px`;
  open=true;sync();f.title.focus({preventScroll:true})};
 const shut=()=>{open=false;sync();if(opener===panes||panes.contains(opener))return $('.month').inert?add.focus({preventScroll:true}):focusDay();const back=opener?.dataset?.id&&[...ul.children].find(l=>l.dataset.id===opener.dataset.id)?.firstChild;(back||add).focus({preventScroll:true})};
 sheet.onsubmit=e=>{e.preventDefault();const title=f.title.value.trim(),date=f.date.value,allDay=f.allDay.checked,from=f.from.value,to=f.to.value;
  if(!title)return fault('Give it a name','title');if(!isDate(date)||date<'1900')return fault('Pick a date','date');
  if(!allDay&&!(from&&to))return fault('Pick both times',from?'to':'from');if(!allDay&&to<=from&&!(editing&&!editing.allDay&&from===editing.from&&to===editing.to))return fault('End must be after start','to');
  const mac=editing?editing.mac:status==='ok',base=editing||{id:Date.now().toString(36)+Math.random().toString(36).slice(2,8)};
  const made=mac?{color:1,...base,mac,title,date,allDay,from,to}:clean({...base,title,date,allDay,from,to,color:+f.color.value});
  if(narrow.matches)dayView=true;if(!editing||date!==editing.date||from!==editing.from||allDay!==editing.allDay)dropped=made.id;const keep=dropped;dropped=null;pick(date);dropped=keep;
  set('events',many?get('events').map(o=>o.id===made.id?{...o,title}:o):[...get('events').filter(o=>o.id!==made.id),made]);shut();
  if(!mac)return;const was=editing,far=date<shift(today,-60)||date>shift(today,365);
  ask('calendar.save',{...wire(made),id:was?.id}).then(no=>{
   if(no){if(!was&&!open){edit(null,add,{title,date,allDay,from,to});fault(no)}}// give back what was typed
   else if(far)set('events',get('events').filter(o=>o.id!==made.id))});// the Mac does not send it, so nothing would ever replace this row
  if(far)say('Saved. Only the next year shows here')};
 sheet.oninput=e=>{const n=e.target.name;if(n==='from'&&f.from.value)f.to.value=time(mins(f.from.value)+span);if(n==='to'&&f.to.value>f.from.value)span=end(f.to.value)-mins(f.from.value);times();if($('.err').textContent&&!many)fault()};
 $('.cancel').onclick=shut;add.onclick=()=>edit(null,add);free.onclick=()=>status==='ask'||status==='denied'?call.click():edit(null,free);flip.onclick=()=>{dayView=!dayView;sync()};narrow.addEventListener('change',sync);
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229&&open&&ctx.visible()){e.stopImmediatePropagation();e.preventDefault();shut()}},true); // before the shell's Escape, which closes the notch

 /* the next video call; until Calendar is connected, the button that connects it */
 const tick=()=>{clearTimeout(timer);const now=Date.now(),off=status==='ask'||status==='denied';
  // of the calls under way or about to begin, the latest to start; an open room all day long must not hide the interview
  const calls=get('events').filter(e=>e.url&&!e.allDay&&stamp(e,'to')>now).sort((a,b)=>stamp(a,'from')-stamp(b,'from'));ev=calls.findLast(e=>stamp(e,'from')-now<15*MIN)||calls[0]||null;
  call.hidden=!ev&&!off;el.classList.toggle('off',off);
  put($('.free b'),off?'No calendar access':'Nothing planned');put($('.free span'),!off?'Add an event':status==='ask'?'Connect to see your events':'Turn on to see your events');
  const ms=ev?stamp(ev,'from')-now:0;el.classList.toggle('soon',!!ev&&ms<15*MIN);
  if(ev||off){const[top,sub,label]=!off?['Join',until(ms),`Join ${ev.title}, ${until(ms)}`]:status==='ask'?['Connect','Calendar','Connect Calendar']:['Turn on','Calendar','Calendar access is off. Open Settings to turn it on'];
   put($('.say b'),top);put($('.say span'),sub);if(call.getAttribute('aria-label')!==label){call.setAttribute('aria-label',label);call.title=label}
   $('.ring').style.strokeDashoffset=1.05*(off?1:Math.min(1,Math.max(0,ms/(60*MIN))))}
  [...ul.children].forEach((li,i)=>{const e=shown[i];li.classList.toggle('past',e.allDay?e.date<today:stamp(e,'to')<=now);li.classList.toggle('next',!!ev&&e.id===ev.id)});
  timer=setTimeout(()=>{check(0);tick()},MIN-now%MIN+20)};
 call.onclick=()=>{if(status!=='ok')return ask('calendar.allow');ask('app.url',{url:ev.url});el.classList.add('calling');setTimeout(()=>el.classList.remove('calling'),1600)};

 reweek=()=>{names();paneFor(0)};turn();reweek();sync();Notch.on('events',()=>{dots(true);list(0)});
}});
}
