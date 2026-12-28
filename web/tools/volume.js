{
const {get,set,on}=Notch;
const icons={mac:'M5 6h14v10H5zM2.500 19h19',display:'M3 4.500h18v12H3zM12 16.500V20M8 20h8',
 headphones:'M4 15v-2a8 8 0 0 1 16 0v2M4 14h3v6H4zM17 14h3v6h-3z',speaker:'M7 3h10v18H7zM12 17a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M12 7.500h.01',
 car:'M5 11l1.700-5h10.600L19 11M3.500 11h17v6h-17zM6 17v2.500M18 17v2.500M7 14h.01M17 14h.01',soundbar:'M2.500 9h19v6.500h-19zM6.500 12.250h.01M10 12.250h7.500',
 earbuds:'M6.500 5a3.500 3.500 0 1 0 0 7H8v6.500a1.500 1.500 0 0 0 3 0V9a4 4 0 0 0-4.500-4zM17.500 5a3.500 3.500 0 1 1 0 7H16v6.500a1.500 1.500 0 0 1-3 0V9a4 4 0 0 1 4.500-4z'};
Notch.outputIcon=kind=>icons[kind]||icons.speaker;

/* the Mac's sound <-> the store. `real` is what the Mac has or was last told, so only a person's change is sent.
   While any slider is held, and 400 ms after, snapshots wait: an echo never pulls against the finger. */
const real={};let last=null,fresh=false,down=false,lost=false,until=0,timer,said='',sayT;
const now=()=>last?.outputs.find(o=>o.id===real.output),mutes=o=>o?.canMute??o?.canSetLevel;// some outputs have a mute but no level
const apply=()=>{fresh=false;const {volume,muted,output,outputs,mic,hasMic}=last;
 // with no microphone nothing is muted, so no warning shows
 Object.assign(real,{volume,muted,output,mic:mic||!hasMic});set('outputs',outputs);for(const k in real)set(k,real[k])};
const settle=()=>{clearTimeout(timer);if(!fresh||down)return;const wait=until-performance.now();if(wait>0)timer=setTimeout(settle,wait);else apply()};
const hold=()=>{until=performance.now()+400;settle()};
const notes=[],say=s=>{clearTimeout(sayT);said=s;notes.forEach(f=>f());if(s)sayT=setTimeout(say,5000,'')};
Notch.held=()=>down||performance.now()<until;
const refuse=e=>{until=0;apply();say(e.message);Notch.oops?.(e)};// the press may have come from Switches
Native.on('audio',a=>{last=a;fresh=true;settle()});
const range=f=>e=>{if(!e.button&&e.target.matches?.('input[type=range]'))f()};
addEventListener('pointerdown',range(()=>{down=true}),true);addEventListener('input',range(hold),true);
const release=()=>{lost=false;if(down){down=false;hold()}};
for(const n of['pointerup','pointercancel'])addEventListener(n,release,true);
addEventListener('blur',release);
// Levels name their output, so a late one can never land on the output picked after it.
on('volume',value=>{if(!last||value===real.volume)return;
 // The output under the finger is gone: the rest of this drag must not reach the one that took over.
 if(lost||!now()?.canSetLevel){lost=down;return queueMicrotask(apply)}
 real.volume=value;hold();Native.send('audio.deviceVolume',{id:real.output,value},'volume '+real.output)});
on('muted',m=>{if(!last||m===real.muted)return;if(lost||!mutes(now()))return queueMicrotask(apply);
 real.muted=m;hold();Native.call('audio.deviceMute',{id:real.output,on:m}).catch(refuse)});
on('output',id=>{if(!last||id===real.output)return;const o=last.outputs.find(o=>o.id===id);if(!o)return queueMicrotask(apply);
 // connected, but macOS cannot play to it yet: the pick moves only when the sound does
 if(o.waiting){queueMicrotask(apply);return void Native.call('audio.output',{id}).catch(refuse)}
 Native.call('audio.output',{id}).catch(refuse);Object.assign(real,{output:id,volume:o.level,muted:o.muted});hold();set('volume',o.level);set('muted',o.muted)});
on('mic',m=>{if(!last||m===real.mic)return;real.mic=m;hold();Native.call('audio.mic',{on:m}).catch(refuse)});

const cone='M4 9.5v5h3.5l4.5 4v-13l-4.5 4z',waves=['M15 10a3 3 0 0 1 0 4','M17.4 7.6a6.2 6.2 0 0 1 0 8.8'];
Notch.tool({id:'volume',warm:true,name:'Volume',icon:cone+waves[0]+waves[1],mount(el){
 el.innerHTML=`<div class="hero"><i class="glow"></i><span class="jelly-n num"></span><p class="note" role="status"><b></b><span></span></p></div><button class="btn mute" aria-label="Mute"><i></i>${Notch.svg(`<path class="cone" d="${cone}"/><path class="w1" d="${waves[0]}"/><path class="w2" d="${waves[1]}"/><path class="x" d="M16 9.5l5 5M21 9.5l-5 5"/>`)}</button>
 <div class="outs" role="radiogroup" aria-label="Sound output"><i></i></div>`;
 const mute=el.querySelector('.mute'),spot=el.querySelector('.outs i'),[head,more]=el.querySelector('.note').children;
 const s=Notch.jelly({label:'Volume',value:get('muted')?0:get('volume'),out:el.querySelector('.jelly-n'),on:v=>{set('volume',v);set('muted',false)}});el.firstChild.append(s);
 const render=()=>{const m=get('muted');const v=m?0:get('volume');s.set(v);el.style.setProperty('--v',v/100);mute.setAttribute('aria-pressed',m)};
 on('volume',render);on('muted',render);
 mute.onclick=()=>set('muted',!get('muted'));
 /* an output that sets its own level, or no output at all, says so where the slider would be */
 const note=()=>{const o=get('outputs').find(o=>o.id===get('output')),fixed=!!last&&!o?.canSetLevel;el.classList.toggle('fixed',fixed);s.inert=fixed;mute.disabled=!!last&&!mutes(o);
  head.textContent=!fixed?'':o?`${o.name} has no volume control`:'No sound output';
  more.textContent=said||(!fixed?'':o?(get('muted')?'Muted. ':'')+'Use the buttons or remote on the device itself.':'Connect speakers or headphones to hear this Mac.')};
 notes.push(note);on('muted',note);
 /* where the sound goes: rebuilt only when a device joins or leaves. It switches on press, not on release, so nothing waits. */
 const box=el.querySelector('.outs');let list='',radios=[];
 // more outputs than fit: the side that has more fades out
 const fades=()=>{const max=box.scrollWidth-box.clientWidth;box.classList.toggle('more',max>1);box.style.setProperty('--l',box.scrollLeft>1?'44px':'0px');box.style.setProperty('--r',box.scrollLeft<max-1?'44px':'0px')};box.onscroll=fades;
 const aim=()=>{fades();const r=radios.find(r=>r.checked),l=r?.parentNode;spot.style.opacity=+!!l;if(!l)return;spot.style.width=l.offsetWidth+'px';spot.style.transform=`translateX(${l.offsetLeft}px)`;
  const x=l.offsetLeft+l.offsetWidth/2-box.clientWidth/2;if(box.scrollWidth>box.clientWidth)box.scrollTo({left:x,behavior:'smooth'})};
 const mark=()=>{radios.forEach(r=>r.checked=r.value===get('output'));aim();note()};
 on('outputs',all=>{const key=JSON.stringify(all.map(o=>[o.id,o.name,o.kind,o.waiting]));if(key===list)return note();list=key;
  radios=all.map(({id,name,kind,waiting})=>{const l=document.createElement('label'),r=document.createElement('input'),s=document.createElement('span');r.type='radio';r.name='volume-output';r.value=id;s.innerHTML=Notch.svg(Notch.outputIcon(kind));s.append(name);if(waiting){l.className='waiting';r.setAttribute('aria-label',name+', connected, not ready')}l.append(r,s);
   r.onchange=()=>set('output',id);l.onpointerdown=e=>{if(e.pointerType!=='touch'&&!e.button)set('output',id)};return r});// a touch may be a scroll, so it switches on tap
  box.replaceChildren(spot,...radios.map(r=>r.parentNode));mark()});
 on('output',mark);new ResizeObserver(aim).observe(box);
}});
}
