/* what is playing, for Home, the closed notch, the pop-ups and the space bar. Spotify wins while it plays; when nothing does, the last one that did stays. */
{
const {get,on,svg}=Notch,has=k=>!!get(k)?.title;let from='track';
Notch.now=()=>{const v=get('video');
 from=get('playing')&&has('track')?'track':v?.playing&&has('video')?'video':has(from)?from:has('track')?'track':'video';
 if(!has(from))return null;
 const t=get(from),song=from==='track';
 return{from,title:t.title,by:(song?t.artist:t.channel)||'',art:t.art||'',len:t.len||0,playing:!!(song?get('playing'):t.playing),key:[from,t.id||t.title,t.art].join('|'),ctl:(song?Notch.music:Notch.video)||{}}};
Notch.onNow=f=>{for(const k of['track','playing','video'])on(k,()=>f(Notch.now()))};
// What plays is on the screen itself, in full screen: nothing about it belongs in the closed notch.
Notch.watching=()=>{const apps=Native.last('full')||[],is=b=>!!b&&apps.some(a=>b.startsWith(a)||a.startsWith(b));// a web app's id begins with its browser's
 return(get('playing')||Native.last('spotify')?.playing)&&is('com.spotify.client')||get('video').playing&&is(Native.last('media')?.bundle)};
// A picture over a plain glyph, which stays when there is no picture or it does not load.
Notch.artwork=(url,from='track')=>{const e=document.createElement('i');e.className='np-art';
 e.innerHTML=svg(from==='video'?'<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>':'M9 18V6l11-2.500V15.500M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 15.500a3 3 0 1 1-6 0 3 3 0 0 1 6 0z');
 if(/^(https:|notch:|data:image\/)/i.test(url||'')){const i=new Image;i.alt='';i.draggable=false;i.onerror=()=>i.remove();i.src=url;e.append(i)}
 return e};
}
{
const el=(cls,html='')=>{const e=document.createElement('span');e.className='lv-item '+cls;e.innerHTML=html;return e};
const word=t=>el('lv-text num',t),text=(e,s)=>{if(e.textContent!==s)e.textContent=s};

// One pair of nodes per activity, built once. Leaving fades out first, and can be reversed mid-fade.
const live=(id,priority,left,right)=>{let on=false,out=0;return want=>{if(want===on)return;on=want;clearTimeout(out);
 for(const n of[left,right])n.classList.toggle('lv-out',!on);
 if(on)Notch.activity(id,{left,right,priority});else out=setTimeout(()=>Notch.activity(id,null),180)}};

/* music: the real cover, and bars that breathe on two rhythms at once so they never seem to repeat */
const art=el('lv-art'),music=live('music',20,art,el('lv-bars','<i><i></i></i>'.repeat(5)));let shown;
const play=n=>{if(n?.playing&&n.key!==shown){shown=n.key;art.append(Notch.artwork(n.art,n.from));if(art.children.length>2)art.firstChild.remove()}
 music(!!n?.playing&&!Notch.watching())};
Notch.onNow(play);Native.on('full',()=>play(Notch.now()));

/* timer: ticks land on the countdown's own second boundaries */
const ring=el('lv-ring',`<svg viewBox="0 0 22 22"><circle cx="11" cy="11" r="9"/><circle cx="11" cy="11" r="9" pathLength="1"/></svg><i></i>`),[sweep,head]=[ring.querySelector('circle+circle'),ring.lastChild],time=word(''),timer=live('timer',30,ring,time);let tick;
const update=()=>{clearTimeout(tick);const t=Notch.get('timer'),ms=(t?.end||0)-Date.now(),go=!!t?.running&&ms>0;
 if(go){const s=Math.ceil(ms/1000),a=Math.min(1,ms/1000/t.dur);
  text(time,`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`);
  sweep.style.strokeDashoffset=1-a;head.style.transform=`rotate(${a*360}deg)`;
  for(const n of[ring,time])n.classList.toggle('lv-last',s<=10);
  tick=setTimeout(update,ms%1000||1000)}
 timer(go)};
Notch.on('timer',update);

/* charging: 4s from the moment it is plugged in */
const cell=el('lv-cell',Notch.svg('<path d="M22 11v2M6 6.500h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3z"/><rect x="5" y="8.500" width="12" height="7" rx="1.400"/><path class="bolt" d="M12.300 4.500 7.500 12.800h3.300l-1.100 6.700 4.800-8.300h-3.300z"/>')),level=word(''),charge=live('charging',40,cell,level);let was,unplug;
Notch.on('battery',b=>{if(!b||!('has' in b))return;// the page's own placeholder
 text(level,Math.round(b.level)+'%');cell.style.setProperty('--at',b.level/100);
 const first=was===undefined||!Native.settled(),now=!!b.charging;if(now===was)return;was=now;
 clearTimeout(unplug);charge(now&&!first);if(now&&!first)unplug=setTimeout(charge,4000,false)});

/* quiet states */
const muted=live('mic',11,el('lv-mic lv-hot',Notch.svg('<path d="M8.500 6.500a3.500 3.500 0 0 1 7 0v4.500a3.500 3.500 0 0 1-7 0zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/><g transform="rotate(45 12 12)"><path class="cut" d="M1 10.200h22"/><path class="slash" d="M1 12h22"/></g>')),word('Muted'));
Notch.on('mic',m=>muted(m===false));
const focus=live('focus',10,el('lv-iris',Notch.svg(`<circle cx="12" cy="12" r="9.600"/><g>${[0,1,2,3,4,5].map(i=>`<path transform="rotate(${i*60} 12 12)" d="M12 8.500h7.600"/>`).join('')}</g><circle class="core" cx="12" cy="12" r="2.600"/>`)),word('Focus'));Notch.on('focus',f=>focus(!!f));
}
