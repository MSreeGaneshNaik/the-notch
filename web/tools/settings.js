// Settings: which sections show in the notch, and the app itself. A view over Home, opened by the gear that sits in Home's header only. Loads last, so every section is known.
{
const {svg,tools}=Notch,home=tools[0],fixed=['home','timer','battery','switches'],optional=tools.filter(t=>!fixed.includes(t.id));
// A first start shows only the fixed tabs and these three. Nothing saved means a first start: every start before this one has saved something.
const first=['volume','brightness','stats'];
const begin=()=>Promise.all([Native.save('hidden',optional.map(t=>t.id).filter(id=>!first.includes(id))),Native.save('guide',true)]);
if(!window.__dry&&!Object.keys(window.__saved||{}).length)begin();
const stored=Native.load('hidden',[]);let off=Array.isArray(stored)?stored.filter(id=>optional.some(t=>t.id===id)):[],shown=false,view,draw=()=>{};
const gear=document.createElement('button');gear.className='gear';gear.setAttribute('aria-label','Settings');gear.setAttribute('aria-haspopup','true');
gear.innerHTML=svg('M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM10.300 3.500h3.400l.6 2.500 1.700 1 2.500-.7 1.700 3-1.900 1.800v1.900l1.900 1.800-1.700 3-2.500-.7-1.700 1-.6 2.400h-3.400l-.6-2.400-1.700-1-2.500.7-1.700-3 1.900-1.800v-1.900L3.800 9.300l1.700-3 2.500.7 1.700-1z');
document.querySelector('#panel header .mode').before(gear);
const sw='<i class="sw"><i></i><i></i></i>';
// [permission, name, command that asks for it, settings page once answered]
const perms=[['automation','Spotify','spotify.allow'],['location','Location','wifi.allow'],['calendar','Calendar','calendar.allow'],
 ['reminders','Reminders','reminders.allow'],['bluetooth','Bluetooth','bluetooth.allow','bluetoothPrivacy'],['notifications','Notifications','clock.allow'],['admin','Closed lid','system.allow']];// the last also covers the power modes; Accessibility has its own switch
// What macOS has not asked yet. It can only ask about Spotify while Spotify is open.
const unasked=()=>{const now=Native.last('app')?.permissions||{};return perms.filter(([id,,ask])=>ask&&now[id]==='ask'&&(id!=='automation'||Native.last('spotify')?.status==='ask'))};
let page=()=>{};
const build=()=>{view=document.createElement('div');view.className='st';view.setAttribute('role','group');view.setAttribute('aria-label','Settings');
 view.innerHTML=`<div class="in"><p><button class="round back" aria-label="Back to Home">${svg('M14.500 5.500L8 12l6.500 6.500')}</button><span class="turn" role="group" aria-label="Settings page"><i></i><button>Sections</button><button>App</button></span></p>
  <div class="pg keep" role="group" aria-label="Always on"><small class="dim">Always on</small></div>
  <div class="pg app"><button role="switch" class="login"><span>Open at login</span>${sw}</button><button role="switch" class="hwkeys"><span>Volume and brightness keys show in the notch<small class="dim"></small></span>${sw}</button>
   <div class="ver"><span><b></b><small class="dim" role="status"></small></span><button class="btn"></button></div><p class="end"><button class="btn replay" title="Back to the seven starter tabs, with the opening and the guide">Replay start</button><button class="btn quit" aria-label="Quit The Notch">Quit</button></p></div></div>
  <div class="up"><div class="pg pick"><p><b>Show in the notch</b><span class="dim num" role="status"></span></p><div class="rows"></div></div>
  <div class="pg perm"><p><b>Permissions</b><span class="dim" role="status"></span></p><div class="rows"></div></div></div>`;
 const $=s=>view.querySelector(s),rows=$('.pick .rows'),count=$('.pick .num'),say=()=>count.textContent=`${optional.length-off.length} of ${optional.length} on`;
 /* sections */
 for(const id of fixed){const t=tools.find(t=>t.id===id),r=document.createElement('div');r.innerHTML=svg(t.icon)+`<span>${t.name}</span>`+svg('M6.500 11h11v9h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3');r.lastChild.classList.add('lock');$('.keep').append(r)}
 for(const t of optional){const b=document.createElement('button');b.setAttribute('role','switch');b.innerHTML=svg(t.icon)+`<span>${t.name}</span>`+sw;b.setAttribute('aria-checked',!off.includes(t.id));
  b.onclick=()=>{off=off.includes(t.id)?off.filter(x=>x!==t.id):[...off,t.id];b.setAttribute('aria-checked',!off.includes(t.id));Notch.hide(off);say();Native.save('hidden',off)};rows.append(b)}
 say();
 /* the app */
 const login=$('.login'),keys=$('.hwkeys'),news=$('.ver small'),up=$('.ver .btn'),trouble=$('.perm p span');let msg='',busy=false;
 const lines=perms.map(([id,name,ask,pane=id])=>{const r=document.createElement('div'),b=document.createElement('button');r.innerHTML=`<span><b>${name}</b><small class="dim"></small></span>`;b.className='btn';r.append(b);$('.perm .rows').append(r);
  b.onclick=()=>{trouble.textContent='';const now=Native.last('app')?.permissions[id];(now==='ask'&&ask?Native.call(ask):id==='admin'?Native.call('system.disallow'):Native.call('app.settings',{pane})).catch(e=>trouble.textContent=e.message)};
  return now=>{r.querySelector('small').textContent=now==='ok'?'Allowed':now==='denied'?'Turned off':id==='admin'?'Password, once':id==='automation'?'Open Spotify first':'Not allowed yet';b.textContent=now==='ok'?id==='admin'?'Remove':'Change':'Allow';b.setAttribute('aria-label',`${b.textContent} ${name}`);b.classList.toggle('main',now==='denied')}});
 // Apple shows one question per permission and lets no app answer for you, so one press asks them all in a row. The notch closes first: it would cover them.
 const every=document.createElement('button');every.className='btn main every';every.textContent='Allow all';$('.perm .rows').append(every);
 every.onclick=async()=>{const todo=unasked();Notch.close();for(const[,,ask]of todo)await Native.call(ask).catch(e=>trouble.textContent=e.message)};
 draw=()=>{const n=unasked().length;every.disabled=!n;every.setAttribute('aria-label',n?'Allow all':'Everything has been asked');
  const a=Native.last('app'),k=Native.last('keys');login.disabled=!a;login.setAttribute('aria-checked',!!a?.login);keys.disabled=!k;keys.setAttribute('aria-checked',!!k?.on);
  keys.querySelector('small').textContent=k?.trusted?'Accessibility is allowed':k?.on?'Waiting for Accessibility':'Needs Accessibility';
  $('.ver b').textContent=a?`Version ${a.version}`:'The Notch';up.disabled=busy||!a;up.textContent=a?.update?'Update':'Check';up.setAttribute('aria-label',a?.update?'Update The Notch':'Check for updates');up.classList.toggle('main',!!a?.update);
  news.textContent=msg||(a?.update?'Update ready':a?a.commit.slice(0,7):'');lines.forEach((f,i)=>f(a?.permissions[perms[i][0]]))};
 const flip=(b,name)=>b.onclick=()=>{const on=b.getAttribute('aria-checked')!=='true';b.setAttribute('aria-checked',on);msg='';Native.call(name,{on}).catch(e=>{msg=e.message;draw()})};
 flip(login,'app.login');flip(keys,'keys.set');
 up.onclick=async()=>{const update=Native.last('app')?.update;busy=true;msg=update?'Opening Terminal':'Checking';draw();
  try{await Native.call(update?'app.update':'app.checkUpdate');msg=update||Native.last('app')?.update?'':'Up to date'}catch(e){msg=e.message}busy=false;draw()};
 $('.replay').onclick=async()=>{Notch.close();await begin();await new Promise(r=>setTimeout(r,500));Native.call('window.restart').catch(()=>{})};
 $('.quit').onclick=()=>Native.call('app.quit').catch(()=>{});
 draw();
 const turns=view.querySelectorAll('.turn button'),turn=n=>{view.classList.toggle('two',n===1);turns.forEach((b,i)=>b.setAttribute('aria-pressed',i===n));view.querySelectorAll('.pg').forEach((p,i)=>p.inert=i%2!==n)};
 turns.forEach((b,i)=>b.onclick=()=>turn(i));turn(0);page=turn;
 $('.back').onclick=()=>hide(true);home.el.append(view);view.offsetWidth};
// A new version shows beside the title on every tab until it is installed.
const fresh=document.createElement('button');fresh.className='btn main fresh';fresh.hidden=true;document.querySelector('#title').after(fresh);
fresh.onclick=async()=>{fresh.disabled=true;fresh.textContent='Opening';await Native.call('app.update').catch(e=>console.warn(e.message));setTimeout(()=>{fresh.disabled=false;offer()},4000)};
const offer=()=>{const v=Native.last('app')?.update?.version;fresh.hidden=!v;if(!fresh.disabled)fresh.textContent='Update';fresh.title=`Version ${v} is out`};
Native.on('app',()=>{draw();offer()});Native.on('keys',()=>draw());
/* The card dims Home through a class: with :has() the dimming stayed on a Mac after the card had gone.
   The guide after a first start: a card under the gear leads into Settings, then one beside the switches says what they are for */
const tip=document.createElement('div');tip.className='tip';tip.hidden=true;tip.setAttribute('role','status');
tip.innerHTML='<i></i><b>There is more in the box</b><span>Every other tool is in Settings. Open it with this gear and pick yours.</span><p><button class="btn skip">Not now</button><button class="btn main">Open Settings</button></p>';
document.querySelector('#panel').append(tip);
const guide=()=>{const on=!!Native.load('guide')&&Notch.isOpen()&&!shown&&Notch.get('tab')==='home';tip.hidden=!on;gear.classList.toggle('call',on);tip.parentNode.classList.toggle('guided',on);if(on)tip.style.setProperty('--x',tip.offsetLeft+tip.offsetWidth-gear.offsetLeft-gear.offsetWidth/2+'px')};
tip.querySelector('.skip').onclick=()=>{Native.save('guide',false);guide();gear.focus({preventScroll:true})};
tip.querySelector('.main').onclick=()=>show();
const teach=()=>{Native.save('guide',false);const more=unasked().length>1,e=document.createElement('div');e.className='teach';e.setAttribute('role','status');
 e.innerHTML=`<b>Add what you like</b><span>These are all your tools. Switch one on and its tab joins the row below. Change them here any time.</span><button class="btn main">${more?'Next':'Got it'}</button>`;
 view.querySelector('.in').append(e);view.classList.add('wave');view.querySelectorAll('.pick [aria-checked=false] .sw').forEach((s,i)=>s.style.setProperty('--i',i));page(0);
 const b=e.querySelector('button');b.onclick=()=>{untaught();if(more){Native.save('welcomed',true);page(1)}else view.querySelector('.back').focus({preventScroll:true})};b.focus({preventScroll:true})};
const untaught=()=>{view.querySelector('.teach')?.remove();view.classList.remove('wave')};
const show=()=>{const learn=Native.load('guide');if(!view)build();shown=true;home.el.classList.add('set');for(const c of home.el.children)c.inert=c!==view;Notch.title('Settings');gear.classList.add('gone');gear.inert=true;view.querySelector('.back').focus({preventScroll:true});if(learn)teach();guide()};
const hide=back=>{if(!shown)return;shown=false;untaught();home.el.classList.remove('set');for(const c of home.el.children)c.inert=c===view;const here=Notch.get('tab')==='home';if(here)Notch.title(home.name);gear.classList.toggle('gone',!here);gear.inert=!here;if(back)gear.focus({preventScroll:true})};
gear.onclick=show;home.tab.addEventListener('click',()=>hide(true));
Notch.on('tab',id=>{if(id!=='home')hide();gear.classList.toggle('gone',id!=='home'||shown);gear.inert=id!=='home'||shown;guide()});
Notch.on('open',o=>{guide();if(!o)return hide();if(Native.load('guide'))return;// it leads to the permissions itself
 // The very first time, the one button for every permission comes before anything can ask on its own.
 if(Native.load('welcomed')||!Native.last('app'))return;Native.save('welcomed',true);if(unasked().length>1)setTimeout(()=>{if(!Notch.isOpen()||Notch.get('tab')!=='home')return;show();page(1)},350)});
// the menu bar's Settings: core opens Home for a tool it does not know, then the view covers it
Native.on('open',o=>{if(o.tool==='settings')setTimeout(()=>Notch.isOpen()&&show())});
addEventListener('keydown',e=>{if(e.key==='Escape'&&shown){e.stopImmediatePropagation();hide(true)}},true);
Notch.hide(off);
}
