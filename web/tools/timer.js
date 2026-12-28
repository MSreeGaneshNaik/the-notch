// Alarm, timer and stopwatch on one particle dial (tools/dial.js). Sources/ClockFeature.swift decides when something rings, so it works
// while this page is asleep; here is the state (saved, so it survives a restart) and what ringing looks like.
{
const {get,on,patch}=Notch,pad=n=>String(n).padStart(2,'0'),hm=m=>pad(m/60|0)+':'+pad(m%60),ms=s=>pad(s/60|0)+':'+pad((s|0)%60);
const remain=(t,now)=>t.running?Math.max(0,(t.end-now)/1000):t.left;
console.assert(hm(450)==='07:30'&&ms(75.9)==='01:15'&&remain({running:true,end:9500},2000)===7.5,'clock maths');

/* the Mac keeps the deadlines: it hears of every change that matters to them */
let told;
const sync=()=>{const {running,end,mode}=get('timer'),msg={timer:{running,end,mode},alarms:get('alarms').map(({at,name,on})=>({at,name,on}))},k=JSON.stringify(msg);
 if(k!==told){told=k;Native.send('clock.sync',msg)}};
const allow=()=>Native.call('clock.allow').catch(()=>{});// macOS asks once, the first time something is set to ring

/* ringing: null or {kind,name}. The Mac plays the sound; opening or closing the notch, or Stop, ends it */
let ringing=null,bell,again,ended={};Notch.set('ringing','');// '' | 'timer' | 'alarm', for Home's button
const quiet=()=>{clearTimeout(bell);clearInterval(again);if(!ringing)return;ringing=null;Notch.set('ringing','');draw?.()};
const hush=()=>{if(ringing)Native.call('clock.sound',{times:0}).catch(()=>{});quiet()};
// Stop turns into another button at once: the rest of a double click must not press that one
const over=f=>{ended={kind:ringing?.kind,at:Date.now()};f()},just=kind=>ended.kind===kind&&Date.now()-ended.at<600;
const row=(at,name)=>{const n=document.createElement('div');n.className='hd-row';const b=document.createElement('b');b.textContent=`${hm(at)} ${name}`;n.append(b);return n};
Native.on('clock.fired',({kind,name,at})=>{
 if(kind==='timer'){const t=get('timer');if(!t.running||t.end>at+500)return;// an old message, repeated after a reload
  patch('timer',{running:false,left:0,end:0});if(ringing?.kind==='alarm')return}// the alarm goes on
 quiet();ringing={kind,name};Notch.set('ringing',kind);bell=setTimeout(over,kind==='alarm'?6e4:15e3,quiet);
 if(kind==='alarm'){const d=new Date(at),m=d.getHours()*60+d.getMinutes();pickAt=ringing.at=m;
  if(!Notch.isOpen()){const show=()=>Notch.hud(row(m,name));show();again=setInterval(show,5000)}}
 if(Notch.isOpen()&&!(kind==='timer'&&get('tab')==='home')){view=kind==='alarm'?'Alarm':'Timer';Notch.open('timer')}
 draw?.()});
on('open',hush);

Notch.set('alarms',Native.load('alarms',[]));// before the first sync, which tells the Mac about both

/* timer */
const old=Native.load('timer',{});
patch('timer',!old.running&&!old.left?{...old,left:old.dur||1500}:old);
on('timer',t=>{Native.save('timer',t);sync();if(ringing?.kind==='timer'&&(t.running||t.left))hush()});
const load=(min,mode='Timer')=>patch('timer',{running:false,mode,dur:min*60,left:min*60,end:0});
const toggle=()=>{const t=get('timer');if(t.running)return patch('timer',{running:false,left:remain(t,Date.now()),end:0});
 if(!t.left)load(t.mode==='Timer'?5:25,t.mode==='Timer'?'Break':'Timer');
 const {left}=get('timer');patch('timer',{running:true,end:Date.now()+left*1000});allow()};

Notch.clock={toggle:()=>ringing?.kind==='timer'?over(hush):just('timer')||toggle(),remain:()=>remain(get('timer'),Date.now()),add(m){const t=get('timer'),s=Math.max(0,Math.min(m*60,3600-remain(t,Date.now())));t.running?patch('timer',{dur:t.dur+s,end:t.end+s*1e3}):load((t.left+s)/60,t.mode)}};

/* alarms: {at: minutes past midnight, name, on}, every day */
on('alarms',l=>{Native.save('alarms',l);sync()});

/* stopwatch */
const sw=Native.load('stopwatch',{run:false,from:0,acc:0,laps:[]}),spent=()=>sw.acc+(sw.run?Math.max(0,Date.now()-sw.from):0);// the Mac's clock can be set back

let pickAt=450;
let view='Timer',draw;
const VIEWS=['Alarm','Timer','Stopwatch'],QUICK=[5,15,25,50];
Notch.tool({id:'timer',warm:true,name:'Clock',icon:'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4l2.5 2M5.2 3.500 2.8 6M18.8 3.500 21.2 6',mount(el,ctx){
 const rays=Array.from({length:18},(_,i)=>`<path transform="rotate(${i*20})" d="M0-${i%2?120:114}V-${i%2?132:142}"/>`).join('');
 el.innerHTML=`<div class="face up"><div class="sky"><svg class="rise" viewBox="0 0 420 236" aria-hidden="true"><defs><linearGradient id="tm-sun" x2="0" y2="1"><stop stop-color="var(--hot-soft)"/><stop offset=".55" stop-color="var(--hot)"/></linearGradient><clipPath id="tm-sky"><path d="M0 0h420v196H0z"/></clipPath></defs>
 <g clip-path="url(#tm-sky)"><g transform="translate(210 196)"><circle class="halo h2" r="172"/><circle class="halo" r="138"/><g class="ball"><g class="rays">${rays}</g><circle r="102" fill="url(#tm-sun)"/></g></g></g></svg>
 <canvas></canvas></div><input type="range" aria-label="Set the time"><p><i class="led"></i><span class="hint dim"></span></p></div>
 <div class="col"><div class="seg" role="group" aria-label="Clock"><i></i>${VIEWS.map(v=>`<button>${v}</button>`).join('')}</div>
 <div class="body"><div class="alarms in"></div><div class="quick">${QUICK.map(m=>`<button class="btn" aria-label="${m} minutes" style="--m:${m}"><svg viewBox="0 0 40 40" aria-hidden="true"><circle class="ring" cx="20" cy="20" r="14"/><circle class="part" cx="20" cy="20" r="14" pathLength="60"/><circle class="part lit" cx="20" cy="20" r="14" pathLength="60"/><g><circle cx="20" cy="6" r="4.500"/></g></svg><span><b class="num">${m}</b> min</span></button>`).join('')}</div><div class="laps in"></div></div>
 <div class="acts"><button class="btn main go"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path class="tri" d="M8 5v14l11-7z"/><path class="b1" d="M9 6v12"/><path class="b2" d="M15 6v12"/><path class="add" d="M12 5v14M5 12h14"/></svg><span></span></button>
 <button class="btn alt"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path class="back" d="M5 5v5h5M5.500 10A7.500 7.500 0 1 1 4.500 14"/><path class="flag" d="M6 21V4M6 5c4-2.500 7 2.500 12 0v9c-5 2.500-8-2.500-12 0"/></svg><span></span></button></div></div>`;
 const $=s=>el.querySelector(s),go=$('.go'),alt=$('.alt'),hint=$('.hint'),range=$('input'),tabs=[...el.querySelectorAll('.seg button')],pages=[...$('.body').children],put=(e,s)=>{if(e.textContent!==s)e.textContent=s};
 const calm=matchMedia('(prefers-reduced-motion:reduce)'),move=(e,from,ms=350)=>calm.matches||e.animate([from,{}],{duration:ms,easing:'cubic-bezier(.22,1,.36,1)'});
 // a new word rolls in; a new number inside the same word just updates, so dragging stays calm
 const word=(e,s)=>{const [a,b]=[e.textContent,s].map(x=>x.split(' ')[0]);put(e,s);if(a&&a!==b)move(e,{opacity:0,transform:'translateY(10px)'},260)};
 const dial=createTimeDial($('canvas'),{mode:'timer',value:25,dark:get('dark'),busy:()=>view==='Timer'&&get('timer').running,onChange:v=>set(v)});
 on('dark',dial.theme);
 const set=v=>{if(view==='Alarm')pickAt=v;else if(view==='Timer')load(Math.max(1,v));draw()};
 range.oninput=()=>set(+range.value);
 // the dial eases by itself; this only feeds it while something is counting
 const read=()=>{const s='Stopwatch '+ms(spent()/1000),c=$('canvas');if(c.ariaLabel!==s)c.ariaLabel=s};// for VoiceOver
 const feed=()=>{if(view==='Stopwatch'){read();dial.set(spent()/1000);return sw.run}
  if(view==='Timer'){const t=get('timer');dial.set(remain(t,Date.now())/60);return t.running}
  dial.set(pickAt);return false};
 const lap=n=>ms((sw.laps[n]-(sw.laps[n-1]||0))/1000);
 const isLoud=()=>ringing?.kind===view.toLowerCase();// the ringing thing is the one on show
 let shown;
 draw=()=>{const t=get('timer'),i=VIEWS.indexOf(view),al=get('alarms');
  if(shown!==view){shown=view;dial.mode(view.toLowerCase(),view==='Alarm'?pickAt:view==='Timer'?remain(t,Date.now())/60:spent()/1000);
   Object.assign(range,view==='Alarm'?{min:0,max:1435,step:5}:{min:1,max:60,step:1});range.hidden=view==='Stopwatch';
   if(range.hidden)$('canvas').setAttribute('role','img');else['role','aria-label'].forEach(a=>$('canvas').removeAttribute(a));
   $('.seg i').style.transform=`translateX(${i*100}%)`;tabs.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   pages.forEach((p,j)=>{p.classList.toggle('on',i===j);p.classList.toggle('left',j<i);p.inert=i!==j})}
  if(view!=='Stopwatch'){range.value=view==='Alarm'?pickAt:Math.round(t.dur/60);range.setAttribute('aria-valuetext',view==='Alarm'?hm(pickAt):range.value+' minutes')}
  const loud=isLoud();
  put(hint,view==='Alarm'?loud?ringing.name:'Drag the sun to set an alarm':view==='Stopwatch'?'One lap of the sky is one minute':t.running?'Ends '+new Date(t.end).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):!t.left?'Time’s up':'Drag the sun to set your minutes');
  const run=view==='Stopwatch'?sw.run:view==='Timer'&&t.running,has=al.some(a=>a.at===pickAt);
  go.dataset.icon=loud?'cross':view==='Alarm'?has?'cross':'plus':run?'pause':'play';alt.dataset.icon=view==='Stopwatch'&&(sw.run||!sw.acc)?'flag':'back';
  el.classList.toggle('running',run);el.classList.toggle('done',loud||view==='Timer'&&!t.running&&!t.left);
  word(go.lastChild,loud?'Stop':view==='Alarm'?(has?'Remove ':'Set ')+hm(pickAt):view==='Stopwatch'?sw.run?'Stop':sw.acc?'Resume':'Start':t.running?'Pause':!t.left?t.mode==='Timer'?'Start 5 min break':'Start 25 min':t.left<t.dur?'Resume':'Start');
  word(alt.lastElementChild,alt.dataset.icon==='flag'?'Lap':'Reset');alt.hidden=view==='Alarm';alt.disabled=view==='Stopwatch'&&!sw.acc&&!sw.run;
  rows.forEach((r,a)=>r.classList.toggle('pick',a.at===pickAt));
  $('.quick').childNodes.forEach((b,j)=>b.setAttribute('aria-pressed',t.dur===QUICK[j]*60));
  ctx.frame(feed)};
 /* alarms: one row per alarm object, so a row keeps its element (and its motion) while the list changes around it */
 const ROW=38,line=a=>{const r=document.createElement('div'),sun=Math.abs(a.at/1440-.5)<.255;
  r.innerHTML=`<button class="num"></button><input class="dim" maxlength="24" spellcheck="false"><button role="switch"><i class="${sun?'day':'night'}"><svg viewBox="0 0 52 28" aria-hidden="true"><g class="far">${sun?'<path d="M7 9h9M11 13h9"/>':'<path d="M9 8v.01M17 13v.01M23 6v.01"/>'}</g><g class="go-x"><g class="go-y">${sun?'<path class="beam" d="M0-11.500V-10M8.130-8.130l-1 1M11.500 0H10M8.130 8.130l-1-1M0 11.500V10M-8.130 8.130l1-1M-11.500 0H-10M-8.130-8.130l1 1"/>':''}<circle class="disc" r="8"/>${sun?'':'<circle class="bite" cx="4" cy="-3" r="6.500"/>'}</g></g><path class="hill" d="M-1 23q13-6 27-1.500T53 20v9H-1z"/></svg></i></button>`;
  const [time,name,flip]=r.children,store=()=>Notch.set('alarms',[...get('alarms')]);
  time.textContent=hm(a.at);time.setAttribute('aria-label','Choose '+hm(a.at));flip.setAttribute('aria-label','Alarm at '+hm(a.at));name.setAttribute('aria-label','Name of the '+hm(a.at)+' alarm');name.value=a.name;
  time.onclick=()=>set(a.at);flip.onclick=()=>{a.on=!a.on;store();if(a.on)allow();else if(ringing?.kind==='alarm'&&ringing.at===a.at)over(hush)};
  name.onchange=()=>{a.name=name.value=name.value.trim()||'Alarm';store()};name.onkeydown=e=>{if(e.key==='Enter')name.blur()};return r};
 let rows=new Map;
 const alarms=l=>{const old=[...rows.keys()],next=new Map(l.map(a=>[a,rows.get(a)||line(a)])),changed=old.length!==l.length||old.some((a,i)=>a!==l[i]);rows=next;
  next.forEach((r,a)=>r.lastChild.setAttribute('aria-checked',a.on));if(!changed)return;$('.alarms').replaceChildren(...next.values());
  if(old.length)l.forEach((a,i)=>{const was=old.indexOf(a);if(was<0){next.get(a).scrollIntoView({block:'nearest'});move(next.get(a),{opacity:0,transform:'translateX(40px)'},450)}else if(was!==i)move(next.get(a),{transform:`translateY(${(was-i)*ROW}px)`})})};
 /* laps: newest on top, bars compare them, fastest and slowest are named */
 const laps=(upTo=sw.laps.length)=>{const box=$('.laps'),d=sw.laps.map((v,n)=>v-(sw.laps[n-1]||0)).slice(0,upTo),slow=Math.max(...d),fast=Math.min(...d);
  if(!d.length)return box.replaceChildren();
  [...box.children].forEach(r=>move(r,{transform:'translateY(-34px)'}));
  const r=document.createElement('p');r.innerHTML=`<span>Lap ${d.length}</span><i><i></i></i><em></em><b class="num" data-t=".${d.at(-1)/100%10|0}">${lap(d.length-1)}</b>`;box.prepend(r);move(r,{opacity:0,transform:'translateY(-20px)'});box.scrollTop=0;
  [...box.children].reverse().forEach((r,n)=>{const c=d.length<2||slow===fast?'':d[n]===fast?'Fastest':d[n]===slow?'Slowest':'';r.className=c.toLowerCase();word(r.children[2],c);r.children[1].firstChild.style.transform=`scaleX(${d[n]/slow})`})};
 for(let n=1;n<=sw.laps.length;n++)laps(n);// the ones from before a restart
 const keep=()=>Native.save('stopwatch',sw);
 tabs.forEach((b,i)=>b.onclick=()=>{view=VIEWS[i];draw()});
 $('.quick').childNodes.forEach((b,j)=>b.onclick=()=>load(QUICK[j]));
 go.onclick=()=>{if(isLoud())return over(hush);if(just(view.toLowerCase()))return;if(view==='Timer')toggle();
  else if(view==='Alarm'){const l=get('alarms'),a={at:pickAt,name:'Alarm',on:true};
   if(l.some(a=>a.at===pickAt))Notch.set('alarms',l.filter(a=>a.at!==pickAt));
   else{Notch.set('alarms',[...l,a].sort((a,b)=>a.at-b.at));allow();const n=rows.get(a).children[1];n.focus({preventScroll:true});n.select()}}
  else{if(sw.run)sw.acc=spent();else sw.from=Date.now();sw.run=!sw.run;keep()}
  draw()};
 alt.onclick=()=>{if(alt.dataset.icon==='back')move(alt.firstChild,{transform:'rotate(360deg)'},600);if(view==='Timer'){const t=get('timer');load(t.dur/60,t.mode)}else if(sw.run){sw.laps.push(spent());laps()}else{sw.acc=0;sw.laps=[];laps()}keep();draw()};
 on('alarms',l=>{alarms(l);draw()});on('timer',()=>draw());
}});
}
