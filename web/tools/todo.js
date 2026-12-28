{
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const rays=(n,f)=>Array.from({length:n},(_,i)=>`<g transform="rotate(${i*360/n})">${f(i)}</g>`).join('');
const spark=`<svg class="spark" viewBox="-20 -20 40 40" aria-hidden="true">${rays(8,()=>'<path d="M0-14v-3.500"/>')}</svg>`;
const bits=['<path d="M0-93v-10"/>','<circle cy="-98" r="3.200"/>','<path d="M-4-94l4-8 4 8z"/>'];

Notch.tool({id:'todo',name:'To-dos',icon:'M3.5 6.5l1.5 1.5 3-3.2M3.5 16.5l1.5 1.5 3-3.2M12 6.5h8.5M12 17h8.5',mount(el,ctx){
 el.dataset.tab='list';
 el.innerHTML=`<div class="sw" role="group" aria-label="Show"><i></i><button data-to="list" aria-pressed="true">To-dos</button><button data-to="note" aria-pressed="false">Note</button></div>
 <div class="prog"><div class="ring" aria-hidden="true"><i class="glow"><i></i></i><i class="dish"></i><i class="half"><i></i></i><i class="half two"><i></i></i><i class="cap"></i><i class="arm"><i></i></i>
 <div class="hub"><span class="n num"></span><span class="unit dim">left</span>${Notch.svg('<path class="draw" pathLength="1" d="M4.500 12.800l5 5L19.500 7"/>')}</div><svg class="pop" viewBox="-82 -82 164 164">${rays(18,i=>bits[i%3])}</svg></div><p class="left num" role="status"></p><button class="from"></button></div>
 <section class="todos" aria-label="To-dos"><form><button aria-label="Add to-do">${Notch.svg('M12 5v14M5 12h14')}</button><input placeholder="Add a to-do" aria-label="New to-do" maxlength="140" autocomplete="off" enterkeyhint="done">
 <span class="end"><button type="button" class="undo" aria-label="Undo delete">Undo</button></span></form>
 <div class="wrap"><ul tabindex="-1" aria-label="To-do list"></ul><div class="none dim"><p></p><button class="btn">Allow access</button></div></div></section>
 <section class="note" aria-label="Quick note"><div class="hd"><label for="todo-note">Quick note</label><span class="dim" role="status"></span></div><textarea id="todo-note" placeholder="Jot something down"></textarea><i class="fold"></i></section>`;
 const $=s=>el.querySelector(s),list=$('ul'),form=$('form'),add=$('form input'),left=$('.left'),undo=$('.undo'),note=$('textarea'),saved=$('.note .hd span'),from=$('.from'),none=$('.none p'),allow=$('.none .btn');
 const ease={duration:420,easing:'cubic-bezier(.22,1,.36,1)'};let undoT;
 // Progress ring: a spring turns two half rings behind fixed windows, so only transforms change.
 const ring=$('.ring'),[a,b]=ring.querySelectorAll('.half>i'),cap=$('.cap'),arm=$('.arm'),glow=$('.glow'),count=$('.n');let p=0,v=0,goal=0,shown=null;
 const turn=(t,dt)=>{for(let i=0,n=Math.ceil(dt/.004);i<n;i++){v+=(110*(goal-p)-14*v)*dt/n;p+=v*dt/n}
  const rest=calm.matches||Math.abs(goal-p)<.0005&&Math.abs(v)<.002;if(rest){p=goal;v=0}
  const q=Math.min(1,Math.max(0,p)),deg=q*360;
  a.style.transform=`rotate(${Math.min(0,deg-180)}deg)`;b.style.transform=`rotate(${deg-360}deg)`;arm.style.transform=`rotate(${deg}deg)`;
  a.style.opacity=cap.style.opacity=q>.002?1:0;b.style.opacity=q>.5?1:0;glow.style.opacity=q;return!rest};
 const roll=n=>{if(n===shown)return;const down=n<shown,old=count.lastChild,s=document.createElement('span');s.textContent=n;
  while(count.firstChild!==old)count.firstChild.remove();count.append(s);
  if(!old||calm.matches)old?.remove();else{const y=down?26:-26;s.animate({opacity:[0,1],transform:[`translateY(${y}px) scale(.7)`,'none']},ease);
   old.animate({opacity:[1,0],transform:['none',`translateY(${-y}px) scale(.7)`]},{...ease,fill:'forwards'}).onfinish=()=>old.remove()}
  shown=n};

 // The private list lives in Native.save; Apple Reminders are only shown, never copied into it.
 let mac=Native.load('todo.source')==='reminders',busy=0,calmT,sayT=0;
 const status=()=>Native.last('reminders')?.status,mine=()=>{const l=Native.load('todo',[]);return Array.isArray(l)?l.filter(x=>typeof x?.text==='string'):[]};
 const say=t=>{clearTimeout(sayT);left.textContent=t;sayT=setTimeout(()=>{sayT=0;sync()},6000)};

 // The list element is the state: order, text and ticks are read back from it.
 const sync=save=>{const all=[...list.querySelectorAll('li:not(.gone)')].map(r=>({text:r.querySelector('.tx').textContent,done:r.querySelector('input').checked}));
  const n=all.filter(x=>!x.done).length;if(!sayT)left.textContent=n?`${all.length-n} of ${all.length} done`:all.length?'All done':'';
  roll(n);goal=all.length?1-n/all.length:0;ctx.frame(turn);
  if(save)ring.classList.add('live');ring.classList.toggle('full',!n&&all.length>0);// it only celebrates a real change
  el.classList.toggle('empty',!all.length);if(save){if(mac)settle();else Native.save('todo',all)}};
 // FLIP: read where rows are now (even mid-glide), change the list, then glide from there.
 const flip=change=>{const tops=[...list.children].map(r=>[r,r.getBoundingClientRect().top]);change();
  tops.forEach(([r])=>r.glide?.cancel());
  const moves=tops.map(([r,y])=>[r,y-r.getBoundingClientRect().top]);
  if(!calm.matches)for(const[r,d]of moves)if(Math.abs(d)>.5)r.glide=r.animate({transform:[`translateY(${d}px)`,'none']},ease)};
 const name=(r,text)=>{r.querySelector('.tx').textContent=r.querySelector('.cut span').textContent=text;r.querySelector('.del').setAttribute('aria-label','Delete '+text)};
 const row=({id,text,done})=>{const r=document.createElement('li');if(id)r.dataset.id=id;
  r.innerHTML=`<label><input type="checkbox"><span class="tick">${Notch.svg('<path class="draw" pathLength="1" d="M5.500 12.800l4.300 4.200L18.500 7.800"/>')}${spark}</span><span class="say"><span class="tx"></span><span class="cut" aria-hidden="true"><span></span></span></span></label><button class="del">${Notch.svg('M7 7l10 10M17 7L7 17')}</button>`;
  const box=r.querySelector('input'),del=r.querySelector('.del');name(r,text);box.checked=!!done;
  // Moving a node drops its transitions, so the tick is applied after the move has been laid out.
  box.onchange=()=>{const v=box.checked;box.checked=!v;
   flip(()=>list.insertBefore(r,[...list.children].find(o=>o!==r&&o.querySelector('input').checked)||null));
   r.classList.add('live');box.checked=v;box.focus({preventScroll:true});sync(true);tell(r,'reminders.done',{on:v})};
  del.onclick=()=>{flip(()=>r.classList.add('gone'));r.inert=true;el.classList.add('can-undo');undo.focus({preventScroll:true});
   clearTimeout(undoT);undoT=setTimeout(endUndo,6000);sync(true)};
  return r};
 // Commands of one row run in order, and wait for a new reminder to get its id.
 const tell=(r,cmd,args)=>{if(!mac)return;busy++;
  r.job=(r.job||Promise.resolve()).then(async()=>{
   if(cmd==='reminders.add')r.dataset.id=await Native.call(cmd,args);
   else if(r.dataset.id)await Native.call(cmd,{id:r.dataset.id,...args})})
  .catch(e=>{say(e.message);if(cmd==='reminders.add'&&!add.value)add.value=args.text})
  .finally(()=>{busy--;settle()})};
 // What the Mac says is drawn once your own changes are saved and their animations are over.
 const settle=()=>{clearTimeout(calmT);calmT=setTimeout(()=>{if(!busy)draw()},700)};
 const draw=()=>{const st=status(),ok=st==='ok';
  from.textContent=mac?'Use my private list':st==='denied'?'Allow Apple Reminders':'Use Apple Reminders';
  add.placeholder=mac?'Add to Reminders':'Add a to-do';form.inert=mac&&!ok;allow.hidden=!mac||ok||!st;
  none.textContent=!mac||ok?'Nothing to do. Add one above.':st?'The Notch can’t see your reminders.':'Loading your reminders';
  if(!mac)return;
  const items=ok?Native.last('reminders').items:[],have=new Map([...list.children].map(r=>[r.dataset.id,r])),had=document.activeElement,fresh=[];
  flip(()=>{const want=items.map(i=>{let r=have.get(i.id);if(!r)fresh.push(r=row(i));else if(r.querySelector('.tx').textContent!==i.text)name(r,i.text);return r});
   for(const r of[...list.children])if(!want.includes(r))r.remove();
   let at=list.firstElementChild;for(const r of want)if(r===at)at=at.nextElementSibling;else list.insertBefore(r,at)});
  items.forEach(i=>{const r=have.get(i.id);if(r)r.querySelector('input').checked=i.done});
  if(have.size&&!calm.matches)fresh.forEach(r=>r.animate({opacity:[0,1]},300));
  if(list.contains(had))had.focus({preventScroll:true});else if(had!==document.activeElement)list.focus({preventScroll:true});
  sync()};
 const use=on=>{clearTimeout(undoT);endUndo();mac=on;Native.save('todo.source',on?'reminders':'private');
  list.replaceChildren(...on?[]:mine().map(row));draw();sync()};
 const connect=async()=>{try{
   if(status()==='denied'){say('Turn on The Notch in the Reminders list');return await Native.call('app.settings',{pane:'reminders'})}
   if(status()!=='ok'&&await Native.call('reminders.allow')!=='ok')return say('Reminders was not allowed');
   use(true)}catch(e){say(e.message)}};
 from.onclick=()=>mac?use(false):connect();allow.onclick=connect;
 // Deleted rows stay hidden in place until the undo offer ends, so undo puts them back exactly where they were.
 const endUndo=()=>{if(document.activeElement===undo)list.focus({preventScroll:true});
  el.classList.remove('can-undo');list.querySelectorAll('.gone').forEach(r=>{r.remove();tell(r,'reminders.remove')})};
 // once the tab is left Undo is out of reach, and quitting must not lose the deletion
 const leave=()=>{clearTimeout(undoT);endUndo()};Notch.on('open',o=>o||leave());Notch.on('tab',t=>t==='todo'||leave());
 undo.onclick=()=>{clearTimeout(undoT);const back=[...list.querySelectorAll('.gone')];
  flip(()=>back.forEach(r=>{r.classList.remove('gone');r.inert=false}));
  back[0]?.querySelector('.del').focus();endUndo();sync(true)};
 form.onsubmit=e=>{e.preventDefault();const text=add.value.trim();add.focus();if(!text)return;add.value='';
  const r=row({text});flip(()=>list.prepend(r));list.scrollTop=0;
  if(!calm.matches){r.animate({opacity:[0,1,1],transform:['translateY(-34px) scale(.92)','none']},{duration:480,easing:'cubic-bezier(.34,1.45,.64,1)'});
   $('form .ic').animate({transform:['none','rotate(180deg)']},ease)}sync(true);tell(r,'reminders.add',{text})};
 use(mac);Native.on('reminders',()=>mac&&(busy||list.children.length)?settle():draw());

 let noteT=0;const keep=()=>{if(!noteT)return;clearTimeout(noteT);noteT=0;Native.save('note',note.value);saved.textContent='Saved';saved.classList.add('on')};
 note.value=Native.load('note','');
 note.oninput=()=>{clearTimeout(noteT);noteT=setTimeout(keep,300);saved.classList.remove('on')};
 Notch.on('open',o=>o||keep());addEventListener('pagehide',keep);
 el.querySelectorAll('.sw button').forEach((b,i,all)=>b.onclick=()=>{el.dataset.tab=b.dataset.to;all.forEach(o=>o.setAttribute('aria-pressed',o===b))});
}});
}
