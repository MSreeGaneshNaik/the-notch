// Home: what is playing, volume and brightness, the timer and the shelf at a glance. It owns no state; every part reads and writes the shared store.
{
const {get,set,on,svg}=Notch,speaker='M4 9.5v5h3.5l4.500 4v-13l-4.500 4zM15 10a3 3 0 0 1 0 4M17.400 7.600a6.200 6.200 0 0 1 0 8.800',sun='M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400';
Notch.tool({id:'home',name:'Home',icon:'M4 11l8-7 8 7v8.500a1 1 0 0 1-1 1h-4.500V15h-5v5.500H5a1 1 0 0 1-1-1z',mount(el,ctx){
 el.innerHTML=`<section class="card play up" aria-label="Now playing"><button class="cover"></button><div class="what"><b></b><span class="dim"></span></div><button class="btn wake" hidden></button><div class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
 <div class="keys"><button class="round" aria-label="Previous">${svg('M18 6v12l-9-6zM6 6v12')}</button><button class="round main pp">${svg('M8 5v14l11-7z')}${svg('M9 6v12M15 6v12')}</button><button class="round" aria-label="Next">${svg('M6 6v12l9-6zM18 6v12')}</button></div></section>
 <section class="card levels up" aria-label="Levels">${[['Volume',speaker],['Brightness',sun]].map(([n,d])=>`<div><p>${svg(d)}${n}<span class="num"></span></p><span class="none dim"></span></div>`).join('')}</section>
 <section class="card clock in" aria-label="Timer"><canvas aria-hidden="true"></canvas><div><button class="btn main go"></button><button class="btn add">+5 min</button></div></section>
 <section class="card files up" aria-label="File shelf"><button class="open"><b>File shelf</b><span class="dim"></span></button><button class="round plus" aria-label="Add files">${svg('M12 5v14M5 12h14')}</button></section>`;
 const $=s=>el.querySelector(s),put=(e,s)=>{if(e.textContent!==s)e.textContent=s};
 /* now playing */
 const card=$('.play'),cover=$('.cover'),wake=$('.wake'),keys=$('.play .keys'),[prev,pp,next]=keys.children;let id,from,act;
 const jump=d=>svg(`<g${d>0?' transform="matrix(-1 0 0 1 24 0)"':''}><path d="M4 3.500v5h5M4.500 8.500a8.600 8.600 0 1 1-1 5"/></g>`),glyph={track:[prev.innerHTML,next.innerHTML],video:[jump(-1),jump(1)]};
 // a video usually has no neighbours, so its side buttons jump ten seconds, unless it is live
 const side=(b,name,d)=>b.onclick=()=>{const n=Notch.now();if(!n)return;n.ctl[name]?n.ctl[name]():n.len&&n.ctl.seek?.(Math.max(0,Math.min(n.len,Notch.pos(n.from)+d)))};side(prev,'prev',-10);side(next,'next',10);
 pp.onclick=()=>Notch.now()?.ctl.toggle?.();
 // nothing playing: one button, for whatever is missing
 const idle=()=>{const st=Native.last('spotify')?.status;
  return st==='missing'?['Play a video and it shows up here','Open YouTube',()=>Notch.open('youtube')]:st==='ask'||st==='denied'?['Spotify is not connected yet','Connect Spotify',()=>Notch.open('spotify')]
   :['Play something and it shows up here','Open Spotify',()=>Native.call('spotify.open').catch(e=>put($('.what span'),e.message))]};
 const now=()=>{const n=Notch.now(),k=n?n.key:'';let none;
  el.classList.toggle('playing',!!n?.playing);pp.setAttribute('aria-label',n?.playing?'Pause':'Play');
  if(!n)none=idle();act=n?()=>Notch.open(n.from==='track'?'spotify':'youtube'):none[2];
  const app=n?.from==='video'&&Native.last('media')?.app;
  put($('.what b'),n?n.title:'Nothing playing');put($('.what span'),n?[n.by,n.from==='track'?'on Spotify':app&&'in '+app].filter(Boolean).join(', '):none[0]);$('.what b').title=n?n.title:'';
  card.classList.toggle('idle',!n);wake.hidden=!!n;keys.hidden=!n;put(wake,none?.[1]||'');cover.setAttribute('aria-label',n?'Show what is playing':none[1]);
  if(n){const own=n.ctl.next&&n.ctl.prev,g=own?'track':'video';if(g!==from){from=g;prev.innerHTML=glyph[g][0];next.innerHTML=glyph[g][1];prev.setAttribute('aria-label',own?'Previous':'Back 10 seconds');next.setAttribute('aria-label',own?'Next':'Forward 10 seconds')}
   prev.disabled=next.disabled=!own&&!n.len}
  if(k===id)return;const first=id===undefined,a=Notch.artwork(n?.art,n?.from);id=k;cover.append(a);
  const clear=()=>{while(cover.firstChild!==a&&a.parentNode)cover.firstChild.remove()};
  if(first)clear();else a.animate({opacity:[0,1],transform:['scale(1.12)','none']},{duration:350,easing:'cubic-bezier(.22,1,.36,1)'}).onfinish=clear};
 Notch.onNow(now);Native.on('spotify',()=>queueMicrotask(now));on('open',o=>{if(o)now()});cover.onclick=wake.onclick=()=>act();
 /* the same rubber sliders as the full tabs; a level this Mac cannot set says so in its place */
 const [vol,bri]=$('.levels').children;
 const v=Notch.jelly({label:'Volume',value:get('volume')??0,on:x=>{set('volume',x);set('muted',false)}}),b=Notch.jelly({label:'Brightness',min:5,value:get('brightness')??5,on:x=>set('brightness',x)});vol.append(v);bri.append(b);
 const level=(e,s,x,why)=>{e.classList.toggle('off',!!why);put(e.querySelector('.none'),why||'');put(e.querySelector('.num'),why?'':Math.round(x)+'%');if(!why)s.set(x)};
 const sound=()=>{const l=get('outputs')||[],o=l.find(o=>o.id===get('output'));level(vol,v,get('muted')?0:get('volume'),!l.length?'No sound output found':get('volume')==null||o?.canSetLevel===false?`${o?.name||'This output'} ${get('muted')?'is muted':'sets its own volume'}`:'')};
 for(const k of['volume','muted','output','outputs'])on(k,sound);
 on('brightness',x=>level(bri,b,x,x==null?'No screen here can be dimmed from the Mac':''));
 /* the same dial as Clock */
 const go=$('.go'),left=()=>get('timer')?Notch.clock.remain()/60:0,dial=createTimeDial($('.clock canvas'),{busy:()=>get('timer').running,density:.35,mode:'timer',value:left(),dark:get('dark'),onChange:m=>{Notch.patch('timer',{running:false,mode:'Timer',dur:Math.max(1,m)*60,left:Math.max(1,m)*60,end:0})}});
 on('dark',dial.theme);const feed=()=>{if(el.classList.contains('on'))dial.set(left());return!!get('timer')?.running};
 const word=()=>{const t=get('timer');put(go,get('ringing')==='timer'?'Stop':t.running?'Pause':!t.left?t.mode==='Timer'?'Start break':'Start 25 min':t.left<t.dur?'Resume':'Start')};
 on('timer',()=>{word();ctx.frame(feed)});on('ringing',word);
 go.onclick=()=>Notch.clock.toggle();$('.add').onclick=()=>Notch.clock.add(5);
 /* shelf */
 const count=$('.files .dim');on('shelf',l=>put(count,l?.length?l.length+(l.length===1?' file':' files')+' on the shelf':'Drop files on the notch'));
 $('.open').onclick=()=>Notch.open('shelf');$('.plus').onclick=()=>Native.call('shelf.add').catch(e=>put(count,e.message));
}});
}
