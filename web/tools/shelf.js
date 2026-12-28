{
const {get,set,svg}=Notch,calm=matchMedia('(prefers-reduced-motion:reduce)');
// Standing documents, drawn flat with a cast shadow: portrait pages are 76 x 92, wide things 104 x 78.
const sheet=(body,fold,art)=>`<path d="M12 5h45l20 20v68H12z" fill="#000" opacity=".12"/><path d="M6 0h46l24 24v62a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z" fill="${body}"/><path d="M52 24h24v7z" opacity=".12"/><path d="M52 0l24 24H57a5 5 0 0 1-5-5z" fill="${fold}"/>${art}`;
const slab=(body,art)=>`<rect x="6" y="6" width="104" height="72" rx="6" opacity=".12"/><rect width="104" height="78" rx="6" fill="${body}"/>${art}`;
const line=(d,c,w=3)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,cream='#fbfaf7',grey='#cfccc5',teal='#17404a',coral='#e2573f',gold='#f3c04b';
// kind (from Sources/ShelfFeature.swift): [drawing, wide]
const KINDS={
 folder:[`<path d="M10 14h100v64H10z" opacity=".12"/><path d="M0 10a6 6 0 0 1 6-6h28l9 9h55a6 6 0 0 1 6 6v53a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6z" fill="#d99a35"/><path d="M9 18h86v30H9z" fill="${cream}"/><path d="M0 31a6 6 0 0 1 6-6h92a6 6 0 0 1 6 6v41a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6z" fill="${gold}"/>${line('M12 66h26','#b97d22')}`,1],
 image:[slab(cream,`<path d="M6 6h92v66H6z" fill="#f6b56a"/><path d="M6 6h92v17H6z" fill="#f08a5b"/><circle cx="66" cy="42" r="14" fill="#fff1cf"/><path d="M6 42l20-14 16 14z" fill="#b8503f"/><path d="M6 42h92v30H6z" fill="${teal}"/>${line('M57 49h18M60 56h12M63 63h7','#f6b56a')}<path d="M27 53h25l-5 8H32z" fill="${cream}"/><path d="M38 30v20H27zM41 35v15h9z" fill="${coral}"/>`),1],
 video:[slab('#34373e',`<path d="M16 6h72v66H16z" fill="#d9674e"/><path d="M16 72V54L64 6h24v8L30 72z" fill="${gold}"/><path d="M8 8v64M96 8v64" stroke="${cream}" stroke-width="6" stroke-dasharray="6 5.200"/><circle cx="52" cy="39" r="16" fill="${cream}"/><path d="M47 31l13 8-13 8z" fill="#34373e"/>`),1],
 audio:[sheet(teal,'#3b7480',`<circle cx="22" cy="20" r="9" fill="${gold}"/><circle cx="22" cy="20" r="3" fill="${teal}"/>${line('M12 57v6M20 48v24M28 53v14M36 40v40M44 50v20M52 44v32M60 54v12','#f87171',4)}`)],
 pdf:[sheet(cream,'#fca5a5',`<path d="M0 62h76v24a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6z" fill="${coral}"/><text x="38" y="83" text-anchor="middle" fill="#fff" font-size="17" font-weight="800" letter-spacing="1">PDF</text>${line('M11 15h26','#3c3b3e',4)}${line('M11 28h38M11 37h54M11 46h44',grey)}`)],
 sheet:[sheet(cream,'#bfe0c4',`<path d="M10 32h56v12H10z" fill="#2f9a4e"/><path d="M10 32h56v50H10zM10 44h56M10 57h56M10 69h56M29 32v50M47 32v50" fill="none" stroke="${grey}" stroke-width="1.500"/><path d="M47 57h19v12H47z" fill="#bfe0c4"/>${line('M11 15h24','#3c3b3e',4)}`)],
 slides:[slab(cream,`<path d="M6 6h92v66H6z" fill="#2f7fc4"/><path d="M60 72a30 30 0 0 1 38-29v29z" fill="#5da2dc"/>${line('M16 18h32','#fff',5)}${line('M16 28h20','#b9d3ea')}<path d="M18 62V50h9v12zm14 0V42h9v20zm14 0V36h9v26z" fill="${gold}"/>${line('M64 44l9-9 6 5 10-13','#fff')}`),1],
 archive:[sheet('#d9b283','#b98a55',`<path d="M31 0h14v58H31z" fill="#b98a55"/><path d="M38 2v46" stroke="${cream}" stroke-width="8" stroke-dasharray="4 4"/><rect x="30" y="48" width="16" height="24" rx="5" fill="#5c5f66"/><rect x="35" y="59" width="6" height="8" rx="3" fill="${cream}"/>`)],
 code:[sheet('#34373e','#5c5f66',`${line('M20 15l-8 7 8 7M32 15l8 7-8 7','#f87171',4)}${line('M12 44h18M22 64h16M12 74h10',gold)}${line('M38 44h22M22 54h34','#8fc3cc')}${line('M46 64h12',cream)}`)],
 text:[sheet(cream,grey,`${line('M11 15h26','#3c3b3e',4)}${line('M11 30h34M11 40h54M11 50h48M11 60h54M11 70h30',grey)}`)]};
const fmt=b=>{let i=0,v=b;while(i<4&&Math.round(v)>=1000){v/=1000;i++}return(i&&v<9.95?v.toFixed(1):Math.round(v))+' '+[b===1?'byte':'bytes','KB','MB','GB','TB'][i]};

let undo=null,undoT,note='',own=false,ui=()=>{},say=()=>{};
const mac=(verb,args)=>Native.call('shelf.'+verb,args).catch(e=>say(e.message));
const remove=(ids,label)=>{if(!ids.length)return;clearTimeout(undoT);note='';undo={ids,label};undoT=setTimeout(()=>{undo=null;ui()},8000);
 set('shelf',get('shelf').filter(f=>!ids.includes(f.id)));mac('remove',{ids})};
Native.on('shelf',s=>set('shelf',s.files));

// the end of a long name stays in sight; one with right-to-left letters cannot be cut in two
const fill=(li,f)=>{const k=JSON.stringify(f);if(li.key===k)return;li.key=k;
 const kind=KINDS[f.kind]||KINDS.text,chars=[...new Intl.Segmenter().segment(f.name)].map(s=>s.segment),cut=/[\u0590-\u08ff\ufb1d-\ufefc]/.test(f.name)?chars.length:Math.max(0,chars.length-7),[a,b]=li.querySelectorAll('.name span'),page=document.createElement('span'),wide=(v,w=v?104:76,h=v?78:92)=>{li.classList.toggle('wide',!!v);for(const b of li.querySelectorAll('button'))b.style.cssText=`--w:${w}px;--h:${h}px`};// its buttons sit on its upper corners
 li.title=f.name;a.textContent=chars.slice(0,cut).join('');b.textContent=chars.slice(cut).join('');
 li.querySelector('.dim').textContent=f.size!==null?fmt(f.size):f.kind==='folder'?'Folder':/\.app$/i.test(f.name)?'App':'Document';
 li.querySelector('.x').setAttribute('aria-label','Remove '+f.name);li.querySelector('.find').setAttribute('aria-label',`Show ${f.name} in Finder`);
 page.className='page';page.innerHTML=`<svg viewBox="0 0 ${kind[1]?'104 78':'76 92'}" aria-hidden="true">${kind[0]}</svg>`;
 const art=li.querySelector('.art');if(!art.firstChild||!f.thumb){art.replaceChildren(page);wide(kind[1])}
 if(/^(notch:|data:image\/)/.test(f.thumb||'')){const img=new Image;img.alt='';img.draggable=false; // the drawing stays until the thumbnail is ready
  img.onload=()=>{if(li.key!==k)return;art.replaceChildren(img);const w=img.naturalWidth,h=img.naturalHeight,s=Math.min(1,94/w,82/h);wide(w>h,w*s+10,h*s+10)};img.src=f.thumb}};
const card=f=>{const li=document.createElement('li'),id=f.id;li.tabIndex=0;
 li.innerHTML=`<i class="shade"></i><div class="card"><div class="art"></div></div><div class="tag"><div class="name"><span dir="auto"></span><span></span></div><div class="dim num"></div></div><button class="find" title="Show in Finder">${svg('M11 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM15 15l4 4')}</button><button class="x">${svg('M8 8l8 8M16 8l-8 8')}</button>`;
 li.querySelector('.x').onclick=()=>remove([id],'Undo remove');
 li.querySelector('.find').onclick=()=>mac('reveal',{id});
 li.ondblclick=e=>{if(!e.target.closest('button'))mac('open',{id})};
 li.onkeydown=e=>{if(e.key==='Enter'&&e.target===li)mac('open',{id})};
 // press and move hands the file to macOS, which runs the drag from there; the call returns when it is over
 li.onpointerdown=e=>{if(e.button||own||e.target.closest('button'))return;const stop=new AbortController,o={signal:stop.signal};
  addEventListener('pointerup',()=>stop.abort(),o);addEventListener('pointercancel',()=>stop.abort(),o);
  addEventListener('pointermove',m=>{if(Math.hypot(m.clientX-e.clientX,m.clientY-e.clientY)<5)return;stop.abort();own=true;li.classList.add('lift');
   mac('drag',{id}).finally(()=>{own=false;li.classList.remove('lift')})},o)};
 fill(li,f);return li};

Notch.tool({id:'shelf',name:'File shelf',icon:'M3 13h5l1.5 3h5L16 13h5M3 13l3-8h12l3 8v6H3z',mount(el){
 el.innerHTML=`<div class="niche in"><i class="glow"></i><svg class="ghosts" viewBox="-300 0 600 118" aria-hidden="true"><path d="M-37 34a7 7 0 0 1 7-7h45l22 22v68h-74zM-160 34a7 7 0 0 1 7-7h45l22 22v68h-74zM86 40h74v77H86zM-272 48h86v69h-86zM186 34a7 7 0 0 1 7-7h45l22 22v68h-74z"/></svg></div><div class="plank up"></div><div class="row"><ul aria-label="Files on the shelf"></ul></div><p class="hint" aria-hidden="true"><b>Drop files here</b><b>Let go to add</b></p>
 <footer><div class="left"><span class="count dim num" role="status"></span><button class="btn undo"></button></div><button class="btn clear">Clear all</button><button class="btn air">AirDrop</button><button class="btn main add">Add files</button></footer>`;
 const q=s=>el.querySelector(s),row=q('ul'),undoB=q('.undo'),addB=q('.add'),els=new Map;
 let noteT;
 addB.onclick=()=>mac('add');
 q('.air').onclick=()=>Native.call('shelf.airdrop',{ids:get('shelf').map(f=>f.id)}).then(Notch.close,e=>say(e.message)); // out of the way of Apple's window
 q('.clear').onclick=()=>remove(get('shelf').map(f=>f.id),'Undo clear');
 undoB.onclick=()=>{if(!undo)return;const{ids}=undo;clearTimeout(undoT);undo=null;ui();mac('restore',{ids})};
 say=m=>{note=m;clearTimeout(noteT);noteT=setTimeout(()=>{note='';ui()},4000);ui()};
 ui=()=>{const l=get('shelf'),a=document.activeElement,c=a?.closest('li');
  if(undo)undoB.textContent=undo.label;
  const size=l.reduce((s,f)=>s+f.size,0);q('.count').textContent=note||(l.length?`${l.length} ${l.length===1?'file':'files'}${size?', '+fmt(size):''}`:'Shelf is empty');
  el.classList.toggle('empty',!l.length);el.classList.toggle('can-undo',!!undo&&!note);
  // what had the focus is going away
  if(a===undoB||!l.length&&(a===q('.clear')||a===q('.air'))||row.contains(c)&&!l.some(f=>els.get(f.id)===c))(undo&&!note?undoB:addB).focus({preventScroll:true})};
 let first=true;
 // whether something is held over the notch; our own file on its way out does not count
 Native.on('drag',d=>{const v=d.over&&!own;if(el.classList.contains('over')===v)return;el.classList.toggle('over',v);
  if(v)q('.row').scrollTo({left:1e5,behavior:calm.matches?'auto':'smooth'})}); // new files land at the end
 Notch.on('shelf',list=>{
  for(const f of list)if(els.has(f.id))fill(els.get(f.id),f);
  if(!first&&list.map(f=>f.id).join()===[...els.keys()].join())return ui();
  const ids=new Set(list.map(f=>f.id)),left=c=>c.getBoundingClientRect().left,box=left(row),was=new Map([...els.values()].map(c=>[c,left(c)])),gone=[],fresh=[];
  ui(); // before cards leave the page, while the focused button still exists
  for(const[id,c]of els)if(!ids.has(id)){els.delete(id);gone.push(c);c.inert=true;
   c.style.cssText=`position:absolute;transition:none;left:${was.get(c)-box}px`;row.prepend(c)}
  for(const c of els.values())c.style.cssText='transition:none';
  let next=null;for(const f of[...list].reverse()){let c=els.get(f.id);
   if(!c){els.set(f.id,c=card(f));if(!first)c.classList.add('off');fresh.push(c)}
   if(c.parentNode!==row||c.nextSibling!==next)row.insertBefore(c,next);next=c}
  for(const f of list){const c=els.get(f.id);els.delete(f.id);els.set(f.id,c)}
  const kept=[...els.values()].filter(c=>was.has(c)),d=kept.map(c=>was.get(c)-left(c));
  kept.forEach((c,i)=>c.style.transform=`translateX(${d[i]}px)`);row.offsetWidth;
  kept.forEach(c=>c.style.cssText='');fresh.forEach((c,i)=>{c.style.setProperty('--d',Math.min(i,6)*70+'ms');c.classList.remove('off')});gone.forEach((c,i)=>{c.style.setProperty('--d',Math.min(i,6)*40+'ms');c.classList.add('out')});
  if(gone.length)setTimeout(()=>gone.forEach(c=>c.remove()),720);
  if(fresh.length&&!first)fresh[0].scrollIntoView({behavior:calm.matches?'auto':'smooth',inline:'nearest',block:'nearest'});
  first=false});
}});
}
