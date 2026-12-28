{
const {get,set,patch,on,pos,svg}=Notch;
const time=s=>`${s/60|0}:${String(Math.floor(s%60)).padStart(2,'0')}`;
let status='',dir=1,held=false,quiet=0,later=0,heard=false,recent=[],last=get('track'),modes=()=>{};

/* Spotify is the truth. A press shows at once; for a moment after it, or during a drag, what the Mac says waits. */
const take=()=>{const s=Native.last('spotify');if(!s)return;clearTimeout(later);
 status=s.status;const wait=quiet-Date.now();
 if(held||wait>0){modes();later=setTimeout(take,Math.max(wait,100));return}
 const t=get('track'),art=s.art||'',p=s.pos+(s.playing?(Date.now()-s.at)/1000:0);heard=s.playing;
 if(['id','title','artist','len'].some(k=>t[k]!==s[k])||t.art!==art||s.playing!==get('playing')||Math.abs(pos('track')-Math.min(s.len,p))>.35)
  set('track',{id:s.id,title:s.title,artist:s.artist,art,len:s.len,pos:s.pos,at:s.at});
 set('playing',s.playing);dir=1;modes(s)};
const cmd=(name,args,ms=400)=>{quiet=Date.now()+ms;return Native.call('spotify.'+name,args).catch(e=>{console.warn(e.message);quiet=0;take()})};
// Without permission or a song every press leads to the tab, which says what to do.
const can=()=>status==='ok'&&!!get('track').id||(Notch.open('spotify'),false);
const seek=p=>{if(!can())return;p=Math.max(0,Math.min(get('track').len,p));patch('track',{pos:p,at:Date.now()});quiet=Date.now()+400;Native.send('spotify.seek',{pos:p})};
const toggle=()=>{if(can()){patch('track',{pos:pos('track'),at:Date.now()});set('playing',!get('playing'))}};
const next=()=>{if(can()){dir=1;cmd('next',{},0)}};
const prev=()=>{if(!can())return;if(pos('track')>3)return seek(0);dir=-1;cmd('prev',{},0)};
const again=t=>{dir=-1;set('track',{...t,pos:0,at:Date.now()});heard=true;set('playing',true);cmd('play',{id:t.id},900)};
Notch.music={toggle,next,prev,seek};
// Any tab may pause the music through the store.
on('playing',p=>{if(p===heard)return;if(status!=='ok')return queueMicrotask(()=>set('playing',heard));heard=p;cmd(p?'play':'pause')});
// Spotify does not tell what comes next, only what is on: remember what was.
on('track',t=>{if(t.id!==last.id){recent=recent.filter(r=>r.id!==t.id&&r.id!==last.id);if(/^spotify:(track|episode):/.test(last.id))recent=[last,...recent].slice(0,4)}last=t});
Native.on('spotify',take);

// A cover: a plain note until the real art has loaded.
const cover=(box,t)=>{if(box.art===t.art)return;box.art=t.art;box.innerHTML='<svg class="blank" viewBox="0 0 100 100" aria-hidden="true"><path d="M40 66V36l26-6v30M40 66a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM66 60a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"/></svg>';
 if(!/^(https:|notch:|data:image\/)/.test(t.art))return;
 const i=new Image;i.alt='';i.draggable=false;i.onload=()=>i.classList.add('in-view');i.onerror=()=>i.remove();i.src=t.art;box.append(i)};
const layer=(...parts)=>{const d=document.createElement('div');for(const[tag,text,c='']of parts){const e=document.createElement(tag);e.textContent=text;e.className=c;d.append(e)}return d};
const NOTES={
 missing:['Spotify is not on this Mac','Install it to play your music from here.','Get Spotify',()=>Native.call('app.url',{url:'https://www.spotify.com/download/mac/'})],
 closed:['Spotify is closed','Open it and your music shows up here.','Open Spotify',()=>Native.call('spotify.open')],
 ask:['Control Spotify from here','macOS asks once if The Notch may control Spotify.','Allow',()=>Native.call('spotify.allow')],
 denied:['The Notch cannot control Spotify','In the Automation settings, turn on Spotify under The Notch.','Open settings',()=>Native.call('app.settings',{pane:'automation'})],
 none:['Nothing is playing','Pick a song in Spotify, or carry on where you stopped.','Play',()=>Native.call('spotify.play')]};

// Decorative waveform: 48 bars that never change for the same track id, which becomes a number from 0 to 5.
const number=id=>[...id].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261)%5000/1000;
const wavy=id=>Array.from({length:48},(_,i)=>{const h=1.5+9*Math.abs(Math.sin(i*.37+id*2)*Math.sin(i*1.9+id))+3*Math.abs(Math.sin(i*4.7+id));return`M${i*4+2} ${(14-h).toFixed(1)}V${(14+h).toFixed(1)}`}).join('');
const calm=matchMedia('(prefers-reduced-motion:reduce)');

Notch.tool({id:'spotify',name:'Spotify',icon:'M9 18V6l11-2.5V15.5M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 15.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',mount(el,ctx){
 const btn=(c,label,glyph)=>`<button class="round ${c}" aria-label="${label}">${svg(glyph)}</button>`;
 el.innerHTML=`<div class="deck in" aria-hidden="true"><div class="rig"><i class="glow"></i><i class="plate"></i><canvas width="400" height="400"></canvas>
  <div class="record"><div class="disc"><div class="label"></div></div><i class="sheen"></i></div>
  <div class="art"></div>
  <svg class="arm" viewBox="-20 -20 40 130"><path class="shade" d="M3 4V70l-4 16"/><path class="tube" d="M0-13V66l-5 17"/><path class="weight" d="M-5-17h10v9H-5z"/><path class="head" d="M-7.500 74l7 2-4 15-7-2z"/><circle r="10"/><circle class="cap" r="4"/></svg></div></div>
 <div class="name"></div>
 <div class="modes">${btn('shuf','Shuffle','<g><path d="M3 7h3.500c5 0 6 10 11 10H21M18.500 14.500 21 17l-2.500 2.500"/></g><g><path d="M3 17h3.500c5 0 6-10 11-10H21M18.500 4.500 21 7l-2.500 2.500"/></g>')}${btn('rep','Repeat','<g><path d="M17 2.500 20 5.500l-3 3M4 11V9.500a4 4 0 0 1 4-4h12M7 21.500l-3-3 3-3M20 13v1.500a4 4 0 0 1-4 4H4"/></g>')}</div>
 <div class="seek num dim"><span></span><span></span></div>
 <div class="keys">${btn('solid prev','Previous','M19 5.500v13L9 12zM6 5.500v13')}${btn('rew','Back 10 seconds',Notch.ten())}${btn('main play','Pause','<path class="tri" d="M8 6l10 6-10 6z"/><path d="M8 6v12"/><path class="up2" d="M16 6v6"/><path class="dn2" d="M16 12v6"/>')}${btn('fwd','Forward 10 seconds',Notch.ten(1))}${btn('solid next','Next','M5 5.500v13L15 12zM18 5.500v13')}</div>
 <div class="queue"><span class="dim">Played before</span><div class="soon"></div><div class="thumbs"></div></div>
 <div class="note"><b></b><span class="dim"></span><button class="btn main"></button></div>`;
 const $=s=>el.querySelector(s),playB=$('.play'),[gone,left]=$('.seek').children,thumbs=new Map,note=$('.note'),[noteT,noteS,noteB]=note.children;
 const len=()=>get('track').len;
 const bar=Notch.slider({label:'Seek',max:1,step:.001,thin:true,text:v=>`${time(v*len())} of ${time(len())}`,on:v=>held?times(v*len()):seek(v*len())});
 const put=(n,s)=>{if(n.textContent!==s)n.textContent=s};
 const times=p=>{put(gone,time(p));put(left,'-'+time(len()-Math.floor(p)))};
 const hold=v=>{held=v;bar.classList.toggle('held',v)};
 bar.onpointerdown=()=>hold(true);
 const drop=()=>{if(!held)return;hold(false);if(Native.last('spotify')?.id===get('track').id)seek(bar.querySelector('input').value*len());else take()};// the song may have ended meanwhile
 addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
 bar.onkeydown=e=>{const d={ArrowLeft:-5,ArrowDown:-5,ArrowRight:5,ArrowUp:5}[e.key];if(d){e.preventDefault();seek(pos('track')+d)}};
 gone.after(bar);
 // Waveform twice: once unplayed, once in coral inside the fill, which slides back by as much as the fill slides on.
 const line=c=>`<svg class="wave ${c}" viewBox="0 0 192 28" preserveAspectRatio="none" aria-hidden="true"><path/></svg>`;
 bar.querySelector('.clip').insertAdjacentHTML('afterbegin',line(''));bar.querySelector('.fill').innerHTML=`<div class="back">${line('hot')}</div>`;
 const back=$('.back'),arm=$('.arm'),disc=$('.disc'),setBar=bar.set;
 let shown=-1,id=null,seed=0,loaded=null,down=false,cue=0,angle=0,speed=0;
 // 5deg is the outer groove, 31deg the last one, -9deg the rest beside the platter
 const aim=()=>arm.style.transform=`rotate(${down?5+26*bar.querySelector('input').value:-9}deg)`;
 bar.set=v=>{if(held)angle+=(v-shown)*1440;shown=v;setBar(v);back.style.transform=`translateX(${(1-v)*100}%)`;aim()};
 // One place decides what the deck does, so any press can interrupt any other: tuck in, change record, slide out, drop the needle.
 const deck=()=>{clearTimeout(cue);const p=get('playing')&&!!id,swap=loaded!==id;
  if(swap||!p)down=false;aim();el.classList.toggle('swap',swap);el.classList.toggle('out',p&&!swap);
  if(swap)cue=setTimeout(dress,300);else if(p&&!down)cue=setTimeout(()=>{down=true;aim()},340)};
 const dress=()=>{loaded=id;cover($('.label'),get('track'));el.querySelectorAll('.wave path').forEach(w=>w.setAttribute('d',wavy(seed)));deck()};
 // Level ring: 37 rays round the open side of the platter, low notes in the middle.
 const g=$('canvas').getContext('2d'),rays=Array.from({length:37},(_,i)=>{const a=(i-18)*Math.PI/31;return{k:Math.abs(i-18)/18,x:Math.cos(a),y:Math.sin(a),v:0}});
 g.scale(2,2);g.translate(100,100);g.lineWidth=2.6;g.lineCap='round';g.strokeStyle=getComputedStyle(el).getPropertyValue('--hot');
 const ring=dt=>{const on=down&&!calm.matches,t=pos('track'),beat=Math.exp(-5*(t*(1.5+seed*.12)%1)),ease=1-Math.exp(-dt*16);
  g.clearRect(-100,-100,200,200);g.beginPath();let sum=0;
  rays.forEach((r,i)=>{const to=on?.7*beat*(1-r.k)**1.5+.75*Math.abs(Math.sin(t*(2.1+r.k*4)+i*1.7+seed)*Math.sin(t*3.3+i*.9)):0;
   sum+=r.v+=(Math.min(1,to)-r.v)*ease;const e=82.500+r.v*10;g.moveTo(r.x*82,r.y*82);g.lineTo(r.x*e,r.y*e)});
  g.stroke();return on||sum>.02};
 let lively=true,was;
 const turn=(t,dt)=>{const to=el.classList.contains('out')&&!held&&!calm.matches?200:0;speed+=(to-speed)*(1-Math.exp(-dt*5));angle=(angle+speed*dt)%360;
  if(angle!==was)disc.style.transform=`rotate(${was=angle}deg)`;if(lively||down)lively=ring(dt)};
 const tick=()=>{if(held)return;const p=pos('track'),v=len()?p/len():0;times(p);if(Math.abs(v-shown)>.0004)bar.set(v)};

 // The new layer comes in from the side we travel from, the old one leaves by the other.
 const slide=(box,n)=>{const old=box.querySelector(':scope>.on');n.style.setProperty('--x',dir);box.append(n);n.offsetWidth;n.classList.add('on');
  if(old){old.style.setProperty('--x',-dir);old.classList.remove('on');setTimeout(()=>old.remove(),600)}};
 const played=()=>{$('.thumbs').style.setProperty('--n',recent.length);$('.queue').classList.toggle('none',!recent.length);
  for(const[k,b]of thumbs)if(!recent.some(r=>r.id===k)){if(b===document.activeElement)playB.focus();b.inert=true;thumbs.delete(k);setTimeout(()=>b.remove(),600)}
  recent.forEach((t,i)=>{let b=thumbs.get(t.id);if(!b){b=document.createElement('button');b.setAttribute('aria-label',`Play ${t.title} by ${t.artist}`);b.title=t.title;b.inert=true;b.onclick=()=>again(t);
    cover(b,t);b.style.setProperty('--slot',i);b.classList.toggle('first',!i);$('.thumbs').append(b);thumbs.set(t.id,b);b.offsetWidth;b.inert=false}
   b.style.setProperty('--slot',i);b.classList.toggle('first',!i)});
  const text=recent[0]?.title??'The songs you play line up here';if($('.soon>.on')?.textContent!==text)slide($('.soon'),layer(['span',text]))};
 on('track',t=>{if(t.id!==id){const first=id===null;id=t.id;seed=number(id);if(held)hold(false);
   const a=layer();cover(a,t);slide($('.art'),a);slide($('.name'),layer(['b',t.title],['span',t.artist,'dim']));first?dress():deck();played()}
  else{cover($('.art>.on'),t);if(loaded===id)cover($('.label'),t)}
  tick();modes()});
 on('playing',p=>{el.classList.toggle('paused',!p);playB.setAttribute('aria-label',p?'Pause':'Play');deck()});
 ctx.frame(tick);ctx.frame(turn);

 playB.onclick=toggle;$('.next').onclick=next;$('.prev').onclick=prev;$('.rew').onclick=()=>seek(pos('track')-10);$('.fwd').onclick=()=>seek(pos('track')+10);
 const press=(s,v)=>$(s).setAttribute('aria-pressed',v);press('.shuf',false);press('.rep',false);
 for(const[s,name]of[['.shuf','shuffle'],['.rep','repeat']])$(s).onclick=()=>{const v=$(s).getAttribute('aria-pressed')!=='true';press(s,v);cmd(name,{on:v})};
 // What the right side shows: the player, or one sentence and the button that helps.
 let said=null;
 modes=s=>{if(s){press('.shuf',s.shuffle);press('.rep',s.repeat)}
  const k=status==='ok'?(get('track').id?'':'none'):status;if(k===said)return;said=k;const n=NOTES[k];
  el.classList.toggle('off',!!n||!status);note.inert=!n;for(const c of['.name','.modes','.seek','.keys','.queue'])$(c).inert=!!n;
  if(n){noteT.textContent=n[0];noteS.textContent=n[1];noteB.textContent=n[2];noteB.disabled=false;
   noteB.onclick=async()=>{noteB.disabled=true;try{await n[3]()}catch(e){if(said===k)noteS.textContent=e.message}noteB.disabled=false}}};
 modes();take();
}});
}
