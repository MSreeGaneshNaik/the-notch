{
// Every glyph is built from parts that move on their own. The slash is drawn flat, then rotated, so it can grow by scaleX.
const slash='<g transform="rotate(45 12 12)"><path class="cut" d="M1 10.4h22"/><path class="slash" d="M1 12h22"/></g>';
const blade=[0,1,2,3,4,5].map(i=>`<g transform="rotate(${i*60} 12 12)"><path class="blade" d="M12 7.200L19.600 7.200"/></g>`).join('');
const items=[
 ['wifi','Wi-Fi','<circle class="dot" cx="12" cy="19" r="1.700"/><path class="arc a1" d="M8.700 15.700a4.700 4.700 0 0 1 6.600 0"/><path class="arc a2" d="M5.500 12.300a9.300 9.300 0 0 1 13 0"/><path class="arc a3" d="M2.300 8.900a14 14 0 0 1 19.400 0"/>'+slash,'Not connected'],
 ['bluetooth','Bluetooth','<path class="rune" pathLength="1" d="M7 7.500l10 9L12 21.500v-19l5 5L7 16.500"/><circle class="orb o1" cx="3.500" cy="12" r="1.300"/><circle class="orb o2" cx="20.500" cy="12" r="1.300"/>'+slash,'No devices'],
 ['focus','Focus','<circle cx="12" cy="12" r="9.600"/><g class="iris">'+blade+'</g><circle class="core" cx="12" cy="12" r="2.600"/>','On'],
 ['dark','Dark mode'],
 ['awake','Keep awake','<clipPath id="sw-cup"><path d="M4 10h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/></clipPath><g clip-path="url(#sw-cup)"><path class="fill" d="M-9 13q3.250-2 6.500 0t6.500 0 6.500 0 6.500 0 6.500 0V22H-9z"/></g><path d="M4 10h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 11.500h1.500a2.500 2.500 0 0 1 0 5H17"/><path class="steam s1" d="M7 7.500c-1.200-1.700 1.200-2.800 0-4.500"/><path class="steam s2" d="M10.500 7.500c-1.200-1.700 1.200-2.800 0-4.500"/><path class="steam s3" d="M14 7.500c-1.200-1.700 1.200-2.800 0-4.500"/>','On'],
 ['mic','Mic','<g class="head"><path d="M8.500 6.500a3.500 3.500 0 0 1 7 0v4.500a3.500 3.500 0 0 1-7 0z"/><path class="lv l1" d="M10.400 7.200v4"/><path class="lv l2" d="M12 6v6.500"/><path class="lv l3" d="M13.600 7.200v4"/></g><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M9 21h6"/>'+slash,'On']];
const sparks=Array.from({length:10},(_,i)=>`<g transform="rotate(${i*36})"><path d="M0-27v-7"/></g>`).join('');

const {get,set,on,svg}=Notch,wait=ms=>new Promise(r=>setTimeout(r,ms)),status=area=>Native.last(area)?.status||'ok';
let oops,oopsT;// one line for whatever macOS refused, over the tiles and the views
const fail=e=>{if(!oops)return;oops.textContent=e.message;oops.classList.add('on');clearTimeout(oopsT);oopsT=setTimeout(()=>oops.classList.remove('on'),4500)};Notch.oops=fail;
/* A switch the Mac owns. A press shows at once and the command follows, always the newest press, one at a time. Snapshots that arrive
   meanwhile may still be the old state, so the Mac's word is taken only once it has had time to change. */
const drive=(area,key,cmd)=>{let told,busy=false,wake;
 const settle=()=>{told=!!Native.last(area)?.[area===key?'on':key];set(key,told)};
 Native.on(area,()=>busy||settle());
 on(key,async v=>{v=!!v;if(told===undefined||v===told)return;told=v;wake?.();if(busy)return;busy=true;
  try{let sent;do{sent=told;await Native.call(cmd,{on:sent});await Promise.race([wait(1200),new Promise(r=>wake=r)])}while(sent!==told)}catch(e){fail(e)}
  busy=false;settle()})};
drive('wifi','wifi','wifi.power');drive('bluetooth','bluetooth','bluetooth.power');for(const k of['dark','awake','focus'])drive('system',k,'system.'+k);
Native.on('wifi',w=>set('networks',w.networks||[]));Native.on('bluetooth',b=>set('devices',b.devices||[]));
Notch.network=()=>get('networks').find(n=>n.used);
Notch.connectedCount=()=>get('devices').filter(d=>d.connected).length;

// sound devices have their icons in volume.js
const kinds={mouse:'M12 3a5.500 5.500 0 0 1 5.500 5.500v7a5.500 5.500 0 0 1-11 0v-7A5.500 5.500 0 0 1 12 3zM12 7v3',keyboard:'M3 7h18v10H3zM6.500 10.500h.01M10 10.500h.01M14 10.500h.01M17.500 10.500h.01M8 14h8',trackpad:'M4 5h16v14H4zM4 14.500h16M12 14.500V19',
 phone:'M7.500 3h9v18h-9zM11 18h2',gamepad:'M7.500 8h9a5 5 0 0 1 4.800 6.200c-.6 2.600-3.400 3.300-5 1.300L15.300 14H8.700l-1 1.500c-1.600 2-4.400 1.300-5-1.300A5 5 0 0 1 7.500 8zM8 10v2.500M6.750 11.250h2.500M16 11.250h.01',other:'M7 7.500l10 9L12 21.500v-19l5 5L7 16.500'};
const calm=matchMedia('(prefers-reduced-motion:reduce)'),smooth='cubic-bezier(.22,1,.36,1)',pop='cubic-bezier(.3,1.5,.5,1)';
const move=(e,frames,duration,o)=>e.animate(frames,{easing:smooth,fill:'backwards',...o,duration:calm.matches?1:duration,delay:calm.matches?0:o?.delay||0});
const put=(e,s)=>{if(e.textContent!==s)e.textContent=s};
const node=(cls,html)=>{const e=document.createElement('div');e.className=cls;e.innerHTML=html;return e};
// Puts nodes into a box in order without touching the ones already in place; neighbours glide, new ones enter.
const place=(box,want,enter)=>{const old=[...box.children];if(old.length===want.length&&want.every((n,i)=>n===old[i]))return;
 const was=new Map(old.map(n=>[n,n.offsetTop])),had=document.activeElement;old.forEach(n=>want.includes(n)||n.remove());want.forEach((n,i)=>n===box.children[i]||box.insertBefore(n,box.children[i]||null));
 if(had!==document.activeElement&&box.contains(had))had.focus({preventScroll:true});// moving a node drops its focus
 for(const n of want){const y=was.has(n)?was.get(n)-n.offsetTop:0;if(!was.has(n))move(n,enter,520,{easing:pop});else if(y)move(n,{transform:[`translateY(${y}px)`,'none']},420)}};

// what is in use (the sound, the network) jumps out of the old icon as a drop, stretches on the way, lands with a splash and rings the new one
const fly=(c,at)=>{c.src.querySelectorAll('i').forEach(i=>i.getAnimations().forEach(a=>a.cancel()));
 const y=at-c.drop.getBoundingClientRect().top;
 move(c.drop,[{transform:`translateY(${y}px)`},{transform:`translateY(${y*.45}px) scale(.55,1.45)`,offset:.38},{transform:`translateY(${-Math.sign(y)*3}px) scale(1.2,.82)`,offset:.68},{transform:'scale(.95,1.06)',offset:.85},{transform:'none'}],560,{easing:'ease-in-out'});
 c.src.querySelectorAll('.wave').forEach((w,i)=>move(w,{opacity:[.8,0],transform:['none','scale(1.75)']},620,{delay:360+i*130,fill:'none'}));
 move(c.src.lastElementChild,{transform:['none','scale(.6) rotate(-14deg)','scale(1.2) rotate(8deg)','none']},420,{delay:340})};
// A view that grows out of its tile: the tile's arrow opens it, Back and Escape return to the tiles.
const views={};
const view=(el,tiles,opener,root,title,{render,list,busy,enter,step})=>{let shown=false;const back=root.querySelector('.back');
 const reveal=()=>{if(shown)return;Object.values(views).forEach(v=>v.hide());shown=true;render();el.classList.add('view');root.classList.add('open');Notch.title(title);root.inert=false;tiles.inert=true;list.scrollTop=root.scrollTop=0;back.focus({preventScroll:true});enter?.();
  [...list.children].forEach((c,i)=>busy()||move(c,{opacity:[0,1],transform:['translateY(26px) scale(.94)','none']},480,{delay:70+i*60}))};
 const hide=home=>{if(!shown||home&&step?.())return;shown=false;el.classList.remove('view');root.classList.remove('open');if(el.classList.contains('on'))Notch.title('Switches');root.inert=true;tiles.inert=false;if(home)opener.focus({preventScroll:true})};
 opener.onclick=reveal;back.onclick=()=>hide(true);on('open',v=>v||(step?.(),hide()));
 // capture, so Escape steps back to the tiles before the shell would close the notch
 addEventListener('keydown',e=>{if(e.key==='Escape'&&shown&&Notch.isOpen()&&el.classList.contains('on')){e.stopPropagation();hide(true)}},true);
 return views[title]={reveal,hide,shown:()=>shown}};
const seekArt='<circle cx="12" cy="12" r="2.200"/><path class="r1" d="M8.500 8.500a5 5 0 0 0 0 7M15.500 8.500a5 5 0 0 1 0 7"/><path class="r2" d="M5.300 5.300a9.500 9.500 0 0 0 0 13.400M18.700 5.300a9.500 9.500 0 0 1 0 13.400"/><path class="tick" pathLength="1" d="M5.500 12.500l4.500 4.500 8.500-10"/>';
const joinButton=word=>`<button class="btn join"><span>${word}</span>${svg(seekArt)}</button>`;
const frame=(cls,title,label,extra='')=>node(cls,`<div class="well in"><div class="head"><button class="round back" aria-label="Back to switches">${svg('M14.500 5.500L8 12l6.500 6.500')}</button><b>${title}</b><button class="power" role="switch" aria-label="${title}"><i></i></button></div>
 <div class="near"><p class="dim"></p><div class="rows"></div></div>${extra}</div><div class="list" role="group" aria-label="${label}"></div><div class="note"><p></p><button class="btn main"></button></div><span class="say" role="status"></span>`);
// what stands where the cards would be: one sentence and, when something can be done about it, one button
const note=(root,text,label,act)=>{const e=root.querySelector('.note'),b=e.lastElementChild;e.classList.toggle('on',!!text);put(e.firstElementChild,text||'');b.hidden=!label;if(label)put(b,label);b.onclick=()=>act().catch(fail)};
const scrollTo=(root,list,c)=>{const box=getComputedStyle(list).overflowY==='auto'?list:root;box.scrollTo({top:Math.max(0,c.offsetTop+(box===list?0:list.offsetTop)-150),behavior:calm.matches?'auto':'smooth'})};

/* Bluetooth: the paired devices. A connected one that macOS can play to has an entry in `outputs` with the same address; that is its volume.
   The one the sound goes to follows `volume` and `muted`, which volume.js sends on. */
const address=s=>(s||'').toLowerCase().replaceAll('-',':');
const mountBluetooth=(el,tiles,opener,sub)=>{
 const bt=frame('bt','Bluetooth','Connected devices',`<div class="bar"><button class="btn hush">${svg('<path d="M4 9.500v5h3.500l4.500 4v-13l-4.500 4z"/><path class="w" d="M15 10a3 3 0 0 1 0 4"/><path class="w w2" d="M17.400 7.600a6.200 6.200 0 0 1 0 8.800"/><path class="x" d="M16 9.500l5 5M21 9.500l-5 5"/>')}<span></span></button></div>`);
 const $=s=>bt.querySelector(s),list=$('.list'),near=$('.near'),rows=$('.rows'),power=$('.power'),hush=$('.hush'),say=$('.say'),cards=new Map,joins=new Map,leaving=new Set,seek=new Map,parting=new Set;let last,panel;
 el.append(bt);bt.inert=true;

 const sink=d=>get('outputs').find(o=>o.address&&address(o.address)===address(d.id)),current=o=>o.id===get('output');
 // our own changes stand until macOS has caught up, so an echo never fights the finger
 const held=new Map,hold=(o,v)=>{const h=held.get(o.id);clearTimeout(h?.t);
  const drop=()=>{if(Notch.held())return void(held.get(o.id).t=setTimeout(drop,50));held.delete(o.id);render()};held.set(o.id,{...h,...v,t:setTimeout(drop,400)})};
 const sound=o=>current(o)?{level:get('volume'),muted:get('muted')}:{level:o.level,muted:o.muted,...held.get(o.id)},heard=o=>{const s=sound(o);return s.muted?0:s.level};
 const louder=(o,value)=>{if(current(o)){set('volume',value);set('muted',false);return}
  if(sound(o).muted)mute(o,false);hold(o,{level:value});Native.send('audio.deviceVolume',{id:o.id,value},'level '+o.id)};
 const mute=(o,muted)=>{if(current(o)){set('muted',muted);return}hold(o,{muted});Native.send('audio.deviceMute',{id:o.id,on:muted},'mute '+o.id)};
 const charge=({battery:b={}})=>{const all=[b.main??null,b.left??null,b.right??null].filter(x=>x!==null);return all.length?Math.round(Math.min(...all)):null};

 const card=d=>{let c=cards.get(d.id);if(c)return c;
  c=node('card up',`<button class="src"><i class="wave"></i><i class="wave"></i><i class="drop"></i>${svg('<g></g>')}</button><div class="name"><b></b><span class="dim"><span></span><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span></span></div><span class="juice" role="img"><i><i></i></i></span><span class="num"></span><button class="cut-off">${svg('M6 6l12 12M18 6L6 18')}</button>`);
  const q=s=>c.querySelector(s);c.setAttribute('role','group');
  c.src=q('.src');c.drop=q('.drop');c.state=q('.dim span');c.num=q('.num');c.juice=q('.juice');c.off=q('.cut-off');
  c.src.onclick=()=>{const o=sink(d);if(o)set('output',o.id)};
  c.off.onclick=async()=>{c.had=c.contains(document.activeElement);parting.add(d.id);render();try{await Native.call('bluetooth.disconnect',{id:d.id});await wait(4000)}catch(e){fail(e)}c.had=false;parting.delete(d.id);render()};
  cards.set(d.id,c);return c};

 const join=d=>{let r=joins.get(d.id);if(r)return r;
  r=node('row','<span></span>'+joinButton('Connect'));r.name=d.name;r.btn=r.lastElementChild;put(r.firstElementChild,d.name);joins.set(d.id,r);
  r.btn.onclick=async()=>{if(seek.has(d.id))return;const turn=r.turn=(r.turn||0)+1;seek.set(d.id,'busy');put(say,'Connecting '+d.name);render();
   try{await Native.call('bluetooth.connect',{id:d.id});await wait(8000);if(r.turn===turn&&seek.get(d.id)==='busy')throw new Error(d.name+' did not connect.')}catch(e){if(seek.get(d.id)==='busy'){seek.delete(d.id);fail(e);render()}}};
  return r};
 // connected: the tick draws itself, then the row becomes a card
 const arrive=d=>{seek.set(d.id,'done');put(say,d.name+' connected');setTimeout(()=>{const r=joins.get(d.id),focus=r.contains(document.activeElement);seek.delete(d.id);render();const c=cards.get(d.id);if(!c?.isConnected)return;
  if(focus)c.off.focus({preventScroll:true});scrollTo(bt,list,c)},600)};

 const render=()=>{const all=get('devices'),live=get('bluetooth'),st=status('bluetooth'),playing=get('playing')||get('video').playing,count=Notch.connectedCount();
  for(const d of all)if(d.connected){if(seek.get(d.id)==='busy')arrive(d)}else parting.delete(d.id);
  const here=d=>d.connected&&!seek.has(d.id),now=live?all.find(d=>here(d)&&sink(d)&&current(sink(d))):null;
  put(sub.firstElementChild,count?count+(count===1?' device':' devices'):'No devices');put(sub.lastElementChild,st==='ok'?'Off':'Set up');
  bt.classList.toggle('off',!live);list.inert=!live;rows.inert=!live;power.disabled=st!=='ok';power.setAttribute('aria-checked',!!live);
  let lost=null;
  for(const d of all){
   if(!here(d)){const c=cards.get(d.id);
    if(c?.isConnected&&!c.exit){leaving.add(d.id);if(c.contains(document.activeElement)||c.had&&document.activeElement===document.body)lost=d.id;c.had=false;c.inert=true;
     c.exit=move(c,{opacity:[1,0],transform:['none','translateX(46px) scale(.82)']},260,{easing:'cubic-bezier(.5,0,.8,.4)',fill:'both'});c.exit.onfinish=()=>{leaving.delete(d.id);render();c.exit?.cancel();c.exit=null}}
    const r=join(d),s=seek.get(d.id);put(r.firstElementChild,d.name);r.classList.toggle('busy',!!s);r.classList.toggle('done',s==='done');r.btn.setAttribute('aria-label',(s?'Connecting ':'Connect ')+d.name)}
   else{const c=card(d),o=sink(d),vol=!!o?.canSetLevel,b=charge(d),muted=o&&sound(o).muted;if(leaving.delete(d.id)){c.exit.cancel();c.exit=null}c.inert=parting.has(d.id);
    if(c.told!==d.kind+d.name){c.told=d.kind+d.name;put(c.querySelector('b'),d.name);c.setAttribute('aria-label',d.name);c.src.setAttribute('aria-label','Play on '+d.name);c.off.setAttribute('aria-label','Disconnect '+d.name);
     c.jelly?.querySelector('input').setAttribute('aria-label',d.name+' volume');c.src.lastElementChild.outerHTML=svg(kinds[d.kind]||Notch.outputIcon(d.kind))}
    if(vol&&!c.jelly){c.jelly=Notch.jelly({label:d.name+' volume',value:heard(o),out:c.num,on:v=>{const o=sink(d);if(o)louder(o,v)}});c.num.before(c.jelly)}
    if(vol&&!c.classList.contains('vol'))put(c.num,Math.round(heard(o))+'%');// it may show the battery still
    c.classList.toggle('vol',vol);c.classList.toggle('power-only',!vol&&b!==null);
    if(vol){if(panel?.shown())c.jelly.set(heard(o))}/* hidden rubber costs frames; reveal catches up */
    else{put(c.num,b===null?'':b+'%');if(b!==null){c.juice.firstElementChild.firstElementChild.style.transform=`translateX(${b-100}%)`;c.juice.setAttribute('aria-label',`Battery ${b}%`)}}
    c.src.disabled=!o;c.src.setAttribute('aria-pressed',d===now);c.classList.toggle('live',d===now&&playing&&!muted);
    put(c.state,parting.has(d.id)?'Disconnecting':muted?'Muted':d===now?playing?'Playing now':'Paused':vol&&b!==null?b+'% battery':'Connected')}}
  // where the drop is on screen right now, before anything moves, so a second press can catch it mid-flight
  const from=now?.id!==last&&cards.get(last),at=from&&from.isConnected?from.drop.getBoundingClientRect().top:null;
  place(list,all.filter(d=>here(d)||leaving.has(d.id)).map(card),{opacity:[0,1],transform:['translateX(90px) scale(.7)','none']});
  place(rows,all.filter(d=>!here(d)).map(join),{opacity:[0,1],transform:['scale(.7)','none']});
  if(now?.id!==last){last=now?.id;for(const[id,c]of cards)c.classList.toggle('now',id===last);if(now&&at!==null&&panel?.shown())fly(cards.get(last),at)}
  const allow=()=>Native.call('bluetooth.allow');
  if(st==='ask')note(bt,'To show your headphones and speakers here, The Notch needs to use Bluetooth.','Allow Bluetooth',allow);
  else if(st==='denied')note(bt,'Bluetooth is not allowed for The Notch. You can change that in System Settings.','Open Settings',allow);
  else if(!live)note(bt,list.children.length?'':'Bluetooth is off.');
  else if(!list.children.length)all.length?note(bt,'Nothing is connected.'):note(bt,'No devices yet. Pair one in System Settings and it shows up here.','Open Settings',()=>Native.call('app.settings',{pane:'bluetooth'}));
  else note(bt);
  put(near.firstElementChild,st!=='ok'?'':!live?'Bluetooth is off':rows.children.length?'Not connected':'No other devices');
  const sinks=all.filter(here).map(sink).filter(Boolean),muted=sinks.length>0&&sinks.every(o=>sound(o).muted);hush.disabled=!live||!sinks.length;hush.classList.toggle('on',muted);const t=muted?'Unmute all':'Mute all';put(hush.lastElementChild,t);hush.setAttribute('aria-label',t);
  hush.onclick=()=>{sinks.forEach(o=>mute(o,!muted));render()};
  if(lost)joins.get(lost).btn.focus({preventScroll:true})};
 panel=view(el,tiles,opener,bt,'Bluetooth',{render,list,busy:()=>leaving.size});
 for(const k of['devices','bluetooth','outputs','output','volume','muted','playing','video'])on(k,render);Native.on('bluetooth',render);
 power.onclick=()=>set('bluetooth',!get('bluetooth'));
};

/* Wi-Fi: the known networks sit on the left, one press moves the Mac over. A new one that is locked asks for its password in the well. */
const fan=bars=>'<circle class="on" cx="12" cy="19" r="1.500"/>'+['M8.700 15.700a4.700 4.700 0 0 1 6.600 0','M5.500 12.300a9.300 9.300 0 0 1 13 0','M2.300 8.900a13.800 13.800 0 0 1 19.400 0'].map((d,i)=>`<path${i<bars?' class="on"':''} d="${d}"/>`).join('');
const mountWifi=(el,tiles,opener,sub)=>{
 const wf=frame('bt net','Wi-Fi','Your networks',`<form class="pass" hidden><p class="dim"></p><div class="field in"><input type="password" aria-label="Password" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="eye" aria-label="Show password" aria-pressed="false">${svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>'+slash)}</button></div><p class="err" role="alert"></p><div class="do"><button type="button" class="btn">Cancel</button>${joinButton('Join')}</div></form>`);
 const $=s=>wf.querySelector(s),list=$('.list'),rows=$('.rows'),near=$('.near'),power=$('.power'),say=$('.say'),form=$('.pass'),field=$('.field input'),eye=$('.eye'),cards=new Map,joins=new Map;
 let last,panel,seek=null,done=false,asking=null,turns=0,sure=null,sureT;el.append(wf);wf.inert=true;

 // opens the password step for a network, or closes it without one
 const ask=(n,err='')=>{const was=form.contains(document.activeElement);if(asking?.id!==n?.id){field.value='';show(false)}asking=n||null;form.hidden=!n;near.hidden=!!n;put(form.querySelector('.err'),err);
  if(n){put(form.firstElementChild,'Password for '+n.name);field.focus({preventScroll:true});if(err)field.select()}else if(was)$('.back').focus({preventScroll:true})};
 const show=v=>{field.type=v?'text':'password';eye.setAttribute('aria-pressed',v);eye.setAttribute('aria-label',v?'Hide password':'Show password')};
 eye.onclick=()=>{show(field.type==='password');field.focus({preventScroll:true})};
 const go=async(n,password)=>{if(seek)return;const turn=++turns;seek=n.id;put(say,'Joining '+n.name);render();
  try{await Native.call('wifi.join',password===undefined?{id:n.id}:{id:n.id,password});if(asking?.id===n.id)ask();
   await wait(8000);if(turn===turns&&seek===n.id&&!done){seek=null;fail(new Error(`${n.name} did not connect.`));render()}}
  catch(e){if(seek===n.id&&!done)seek=null;const locked=e.message==='password';if(locked||asking?.id===n.id)ask(n,!locked?e.message:password===undefined?'':'That password did not work.');else fail(e);render()}};
 form.onsubmit=e=>{e.preventDefault();if(field.value)go(asking,field.value);else field.focus()};form.querySelector('.do .btn').onclick=()=>ask();
 const forget=n=>{clearTimeout(sureT);if(sure!==n.id){sure=n.id;sureT=setTimeout(()=>{sure=null;render()},3000);render();return}// its password goes with it, so it takes a second press
  sure=null;Native.call('wifi.forget',{id:n.id}).catch(fail);render()};

 const card=n=>{let c=cards.get(n.id);if(c)return c;
  c=node('card up',`<button class="src"><i class="wave"></i><i class="wave"></i><i class="drop"></i>${svg('<g></g>')}</button><div class="name"><b></b><span class="dim"></span></div><span class="num"></span><button class="cut-off">${svg('M6 6l12 12M18 6L6 18')}</button>`);
  const q=s=>c.querySelector(s);c.setAttribute('role','group');c.setAttribute('aria-label',n.name);put(q('b'),n.name);c.src=q('.src');c.drop=q('.drop');c.state=q('.dim');c.num=q('.num');c.off=q('.cut-off');
  c.src.setAttribute('aria-label','Use '+n.name);
  c.onclick=e=>{const net=get('networks').find(x=>x.id===n.id);if(!net)return;if(e.target.closest('.cut-off'))forget(net);else if(!net.used)go(net)};cards.set(n.id,c);return c};
 const join=n=>{let r=joins.get(n.id);if(r)return r;
  r=node('row','<span></span>'+joinButton('Join'));r.btn=r.lastElementChild;put(r.firstElementChild,n.name);joins.set(n.id,r);
  r.btn.onclick=()=>{const net=get('networks').find(x=>x.id===n.id);if(!net||seek)return;if(net.secure){ask(net);render()}else go(net)};return r};

 const render=()=>{const all=get('networks'),live=get('wifi'),st=status('wifi'),used=Notch.network();
  if(seek&&used?.id===seek&&!done){put(say,used.name+' connected');const r=joins.get(seek);
   if(r?.isConnected){done=true;setTimeout(()=>{const focus=r.contains(document.activeElement);done=false;seek=null;render();const c=cards.get(used.id);if(!c?.isConnected)return;if(focus)c.src.focus({preventScroll:true});scrollTo(wf,list,c)},450)}else seek=null}
  const ticking=done?seek:null,mine=n=>(n.known||n.used)&&n.id!==ticking,now=live&&used&&mine(used)?used:null;
  put(sub.firstElementChild,used?used.name:st==='ok'?'Not connected':'On');
  wf.classList.toggle('off',!live);list.inert=rows.inert=!live;power.setAttribute('aria-checked',!!live);if(!live&&asking)ask();
  form.classList.toggle('busy',!!seek);
  const lost=all.find(n=>!mine(n)&&cards.get(n.id)?.contains(document.activeElement));
  const from=now?.id!==last&&cards.get(last),at=from&&from.isConnected?from.drop.getBoundingClientRect().top:null;
  for(const n of all)if(mine(n)){const c=card(n);if(c.bars!==n.bars){c.bars=n.bars;c.src.lastElementChild.innerHTML=fan(n.bars)}
   c.src.setAttribute('aria-pressed',n===now);c.classList.toggle('sure',sure===n.id);c.off.hidden=!n.known;c.off.setAttribute('aria-label',(sure===n.id?'Press again to forget ':'Forget ')+n.name);
   put(c.state,sure===n.id?'Press again to forget':!live?'Off':seek===n.id?'Joining':n===now?['Connected',n.note].filter(Boolean).join(', '):n.note||'');put(c.num,n===now&&n.mbps?Math.round(n.mbps)+' Mbps':'')}
   else{const r=join(n),s=seek===n.id;r.classList.toggle('busy',s);r.classList.toggle('done',s&&done);r.btn.setAttribute('aria-label',(s?'Joining ':'Join ')+n.name)}
  place(list,all.filter(mine).map(card),{opacity:[0,1],transform:['translateX(90px) scale(.7)','none']});
  place(rows,all.filter(n=>!mine(n)).map(join),{opacity:[0,1],transform:['scale(.7)','none']});
  if(now?.id!==last){last=now?.id;for(const[id,c]of cards)c.classList.toggle('now',id===last);if(now&&at!==null&&panel?.shown())fly(cards.get(last),at)}
  if(list.children.length)note(wf);
  else if(!live)note(wf,'Wi-Fi is off.');
  else if(st==='ask')note(wf,'macOS counts network names as your location. Allow it to see and join networks here.','Allow Location',()=>Native.call('wifi.allow'));
  else if(st==='denied')note(wf,'Network names need Location, which is off for The Notch. You can change that in System Settings.','Open Settings',()=>Native.call('app.settings',{pane:'location'}));
  else note(wf,'None of your networks are in range.');
  put(near.firstElementChild,!live?'Wi-Fi is off':st!=='ok'?'':rows.children.length?'Other networks':'No other networks nearby');
  if(lost)joins.get(lost.id)?.btn.focus({preventScroll:true})};
 panel=view(el,tiles,opener,wf,'Wi-Fi',{render,list,busy:()=>false,enter:()=>scan(),step:()=>asking&&(ask(),true)});
 // a scan can make a call stutter, so the Mac only looks around while this list is on screen
 let again;const scan=()=>{clearTimeout(again);if(!panel.shown()||!Notch.isOpen()||get('tab')!=='switches')return;
  if(get('wifi')&&status('wifi')==='ok')Native.call('wifi.scan').catch(()=>{});again=setTimeout(scan,20000)};on('tab',scan);
 on('networks',render);on('wifi',render);Native.on('wifi',render);power.onclick=()=>set('wifi',!get('wifi'))};

// Focus works through two shortcuts the person makes once; until both exist its tile explains how, in its own place.
const mountFocus=(cell,tile)=>{const e=node('how up',`<p>Make two Set Focus shortcuts: <b>Notch Focus On</b> and <b>Notch Focus Off</b>.</p><button class="btn main">Open Shortcuts</button><button class="cut-off" aria-label="Close">${svg('M6 6l12 12M18 6L6 18')}</button>`),off=tile.querySelector('.sub').lastElementChild;
 const show=v=>{const was=e.contains(document.activeElement);cell.classList.toggle('open',v);e.inert=!v;tile.inert=v;if(v)e.children[1].focus({preventScroll:true});else if(was)tile.focus({preventScroll:true})};cell.append(e);show(false);
 e.children[1].onclick=()=>Native.call('system.focusSetup').catch(fail);e.lastElementChild.onclick=()=>show(false);
 Native.on('system',s=>{put(off,s.focusStatus==='setup'?'Set up':'Off');if(s.focusStatus==='ok')show(false)});return show};

Notch.tool({id:'switches',warm:true,name:'Switches',
 icon:'M7 4h10a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 1 0-7zM7 13.5h10a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 1 0-7zM7 7.5v.01M17 17v.01',
 mount(el){const tiles=node('tiles',''),mounts={wifi:mountWifi,bluetooth:mountBluetooth},later=[];el.append(tiles);
 for(const[key,name,glyph,sub]of items){
  if(key==='dark'){const l=document.createElement('div');l.className='look';l.append(Notch.modeButton(),name);tiles.append(l);continue}
  const b=document.createElement('button');b.className='tile '+(sub?'wide ':'')+key;b.setAttribute('aria-label',name);
  b.innerHTML=`<span class="flood"><i></i></span><span class="disc">${Notch.svg(glyph)}<svg class="burst" viewBox="-40 -40 80 80" aria-hidden="true"><circle r="24"/>${sparks}</svg></span><span class="txt">${name}${sub?`<span class="sub"><span>${sub}</span><span>Off</span></span>`:''}</span>`;
  const cell=mounts[key]||key==='focus'?node('cell',''):null;let explain;
  b.onclick=()=>{if(key==='focus'&&Native.last('system')?.focusStatus==='setup')return explain(true);if(key==='bluetooth'&&status(key)!=='ok')return views.Bluetooth.reveal();
   b.classList.add('live');Notch.set(key,!Notch.get(key))};// the burst only plays for a real press
  const lit=()=>b.setAttribute('aria-pressed',!!get(key)&&!b.disabled);Notch.on(key,lit);if(cell){cell.append(b);tiles.append(cell)}else tiles.append(b);
  if(key==='focus')explain=mountFocus(cell,b);
  if(key==='awake'){const on=b.querySelector('.sub').firstElementChild;Native.on('system',s=>put(on,s.hasLid===false?'On':s.lid?'Lid closed too':'Lid open only'))}
  if(key==='mic'){const off=b.querySelector('.sub').lastElementChild;Native.on('audio',a=>{b.disabled=a.hasMic===false;put(off,b.disabled?'No microphone':'Off');lit()})}
  if(mounts[key]){const o=document.createElement('button');o.className='opener';o.setAttribute('aria-label',key==='wifi'?'Wi-Fi networks':'Bluetooth devices');o.innerHTML=svg('M9.500 5.500L16 12l-6.500 6.500');cell.append(o);later.push(()=>mounts[key](el,tiles,o,b.querySelector('.sub')))}}
 later.forEach(f=>f());oops=node('oops','');oops.setAttribute('role','alert');el.append(oops)}});
}
