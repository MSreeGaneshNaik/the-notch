{ // Real readings: Sources/StatsFeature.swift sends one sample a second while this tab is on screen, and the past half minute when it opens.
const N=30,LEN=N+4,calm=matchMedia('(prefers-reduced-motion:reduce)'); // seconds on screen, plus one spare each side for slopes, one sliding in
const read=[['CPU','cpu'],['GPU','gpu'],['RAM','ram']].map(([name,key])=>({name,key,S:Array(LEN).fill(null)})); // null: not measured
let cur=0,S=[...read[0].S],now=null,came=0; // S is what is drawn: it flows from one reading to the next. now: the newest sample
// Monotone slope at sample i (zero at a peak or next to nothing), so the curve never overshoots the data.
const slope=i=>{if(S[i-1]==null||S[i+1]==null)return 0;const a=S[i]-S[i-1],b=S[i+1]-S[i];return a*b>0?2*a*b/(a+b):0};
const ctl=i=>[S[i],S[i]+slope(i)/3,S[i+1]-slope(i+1)/3,S[i+1]];

Notch.tool({id:'stats',name:'System',icon:'M2.5 12h4l3-8 5 16 3-8h4',mount(el,ctx){
 const T=40,CELLS=32,wind='<path d="M4 -5l5 5 5-5M4 5l5 5 5-5M4 15l5 5 5-5M4 25l5 5 5-5M4 35l5 5 5-5"/>'; // gauge ticks, memory cells, a stream of chevrons 10 px apart
 const tick1=i=>`<path d="M100 18v9" transform="rotate(${i*270/T-135} 100 100)"/>`,ticks=Array.from({length:T+1},(_,i)=>tick1(i)).join('');
 el.innerHTML=`<div class="gauge up"><div class="face in"></div><svg class="ticks" viewBox="0 0 200 200" aria-hidden="true"><g>${ticks}</g><g class="lit">${ticks}</g></svg>
  <p class="hub up"><b class="num big"></b><span class="dim">CPU</span></p><div class="hand"><i></i><svg viewBox="0 0 200 200" aria-hidden="true"><path d="M100 20l4 24h-8z"/></svg></div></div>
 <div class="pick" role="radiogroup" aria-label="Reading on the dial"><i></i>${read.map((r,i)=>`<label><input type="radio" name="stats-dial" value="${i}"${i?'':' checked'}><span>${r.name}</span></label>`).join('')}</div>
 <div class="plot in"><div class="win"><canvas role="img"></canvas></div><span class="dim"></span><i class="tip"><i></i></i></div>
 <div class="mem num"><p><b>Memory</b><span class="dim"></span></p><div class="tube in"><div>${'<i></i>'.repeat(CELLS)}</div></div>
  <p class="key dim"><span></span><span class="sys"></span><span class="free"></span></p></div>
 <ul class="num" aria-label="Busiest apps">${'<li><span></span><div class="bar"><i></i></div><b></b></li>'.repeat(3)}<li class="why dim" hidden>By CPU use (no GPU figures per app)</li></ul>
 <div class="net num">${['Down','Up'].map(n=>`<p class="${n}"><i class="port"><svg viewBox="0 0 18 28" aria-hidden="true"><g${n==='Up'?' transform="matrix(1 0 0 -1 0 28)"':''}>${wind}</g></svg></i><span class="dim">${n}</span><b></b></p>`).join('')}</div>`;
 const q=s=>el.querySelector(s),big=q('.big'),cv=q('canvas'),g=cv.getContext('2d'),hand=q('.hand'),trail=q('.hand i'),tip=q('.tip'),glow=q('.tip i'),lit=[...q('.lit').children];
 const nets=[...el.querySelectorAll('.net p')].map((p,i)=>({key:['down','up'][i],b:p.querySelector('b'),art:p.querySelector('svg'),dir:i?-1:1,at:0,v:0}));
 const used=q('.mem p .dim'),cells=[...q('.tube div').children],key=el.querySelectorAll('.key span'),rows=[...el.querySelectorAll('li:not(.why)')].map(li=>({name:li.children[0],bar:li.querySelector('i'),pct:li.lastChild}));
 let from,mix=1,ink='',W=0,H=0,dpr=1,p=0,rate=1,seen=0,shown,turn=0,vel=0,watch=false;
 const newest=()=>read[cur].S[LEN-1],first=()=>S.findIndex(v=>v!=null),gb=v=>v.toFixed(v<100?1:0);
 const y=v=>5+(H-10)*(1-v/100);
 // The chart is drawn once a second, one step wider than its window; frames only slide it.
 const trace=()=>{if(!W)return;const d=W/N,line=new Path2D,f0=first(),k=Math.max(1,f0);
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W+d,H);if(f0<0||k>N+1)return;
  line.moveTo((k-1)*d,y(S[k]));for(let i=k;i<N+2;i++){const[,b,c,e]=ctl(i);line.bezierCurveTo((i-2/3)*d,y(b),(i-1/3)*d,y(c),i*d,y(e))}
  const area=new Path2D(line);area.lineTo((N+1)*d,H);area.lineTo((k-1)*d,H);
  const f=g.createLinearGradient(0,0,0,H);f.addColorStop(0,ink+'a0');f.addColorStop(1,ink+'00');
  g.fillStyle=f;g.fill(area);g.strokeStyle=ink;g.lineJoin='round';
  g.globalAlpha=.2;g.lineWidth=7;g.stroke(line);g.globalAlpha=1;g.lineWidth=2.500;g.stroke(line)};
 const paint=dt=>{const goal=newest()??0,back=p<0?1:0,i=N+1-back,t=p+back; // the tip rides the curve, waiting at the first sample until the line starts
  let v=S[Math.max(0,first())]??0;if(S[i]!=null){const[a,b,c,e]=ctl(i),o=1-t;v=o*o*o*a+3*o*o*t*b+3*o*t*t*c+t*t*t*e}
  if(calm.matches)turn=goal;else{vel+=(120*(goal-turn)-18*vel)*dt;turn+=vel*dt;if(turn<0||turn>100){turn=turn<0?0:100;vel=0}if(Math.abs(vel)<.05&&Math.abs(goal-turn)<.01){turn=goal;vel=0}} // the needle has weight, and stops at the ends of its scale
  const s=newest()==null?'–':Math.round(turn)+'%';if(s!==shown)big.textContent=shown=s;
  hand.style.transform=`rotate(${turn*2.7-135}deg)`;trail.style.opacity=Math.max(0,Math.min(1,turn/40));
  lit.forEach((t,i)=>{const on=turn>=i*100/T,h=calm.matches?+on:on?Math.min(1,(t.heat||0)+dt*10):Math.max(0,(t.heat||0)-dt*2);if(h!==t.heat)t.style.opacity=t.heat=h}); // they cool slowly behind the needle
  if(W){cv.style.transform=`translateX(${-p*W/N}px)`;tip.style.transform=`translateY(${y(v)}px)`}};
 const blow=dt=>{for(const n of nets){n.v+=((now?.[n.key]==null?0:8+14*Math.log2(1+now[n.key]))-n.v)*Math.min(1,dt*3);n.at=(n.at+n.v*dt)%10;n.art.style.transform=`translateY(${n.dir*n.at}px)`}};
 const blend=()=>{const e=1-(1-mix)**3;S=read[cur].S.map((v,i)=>mix===1||v==null||from[i]==null?v:from[i]+(v-from[i])*e)};
 const fill=r=>{r.bar.style.opacity=+!!r.p;r.bar.style.transform=`translateX(${(Math.min(1,r.load/40)-1)*100}%)`;r.pct.textContent=!r.p?'':r.load<.5?'<1%':Math.round(r.load)+'%'};
 const render=()=>{const m=now?.mem,none=newest()==null,n=read[cur].name,by=cur===2?'ram':'cpu';
  el.classList.toggle('wait',none);q('.plot .dim').textContent=!now?'Measuring':none?`This Mac does not report its ${n} use`:`${n}, last ${N} s`;
  nets.forEach(n=>{const v=now?.[n.key];n.b.textContent=v==null?'–':v<.9995?Math.round(v*1000)+' KB/s':gb(v)+' MB/s'});
  used.textContent=m?`${gb(m.apps+m.system)} of ${+m.total.toFixed(1)} GB`:'–';
  const at=m?Math.round(m.apps/m.total*CELLS):0,end=m?Math.round((m.apps+m.system)/m.total*CELLS):0;cells.forEach((c,i)=>{const k=i<at?'a':i<end?'s':'';if(c.className!==k)c.className=k});
  [['Apps',m?.apps],['System',m?.system],['Free',m&&Math.max(0,m.total-m.apps-m.system)]].forEach(([t,v],i)=>key[i].textContent=`${t} ${m?gb(v):'–'}`);
  q('.why').hidden=!now||cur!==1;const rank=[...now?.procs||[]].sort((a,b)=>b[by]-a[by]);
  // Rows never move: when a place changes hands only its name folds shut, swaps while closed and springs open, so nothing overlaps or leaves a gap.
  rows.forEach((r,i)=>{const p=rank[i],name=p?.name||'',same=!r.p||r.p===name||calm.matches;r.p=name;r.load=p?.[by]||0;fill(r);
   if(r.shut)return;if(same){r.name.textContent=name;return}
   r.shut=r.name.animate({transform:['none','scaleY(0)'],opacity:[1,0]},{duration:110,delay:i*50,easing:'ease-in',fill:'forwards'});
   r.shut.onfinish=()=>{r.name.textContent=r.p;r.shut.cancel();r.shut=0;r.name.animate({transform:['scaleY(0)','scaleY(1.12)','none'],opacity:[0,1,1]},{duration:380,easing:'cubic-bezier(.22,1,.36,1)'})}})};
 const radios=[...el.querySelectorAll('.pick input')],pick=i=>{from=[...S];mix=calm.matches?1:0;cur=i;blend();name();render();trace();paint(0)};
 const name=()=>{const n=read[cur].name;radios[cur].checked=true;q('.pick i').style.transform=`translateX(${cur*100}%)`;q('.hub .dim').textContent=n;cv.setAttribute('aria-label',`${n} use over the last ${N} seconds, 0 to 100%`)};
 radios.forEach((r,i)=>r.onchange=()=>pick(i));q('.gauge').onclick=()=>pick((cur+1)%3);name();
 Notch.on('mode',()=>{ink=getComputedStyle(el).getPropertyValue('--hot').trim();trace()});ink=getComputedStyle(el).getPropertyValue('--hot').trim();
 render();
 new ResizeObserver(([e])=>{const r=e.contentRect;if(!r.width)return;dpr=devicePixelRatio||1;W=r.width;H=r.height;
  const w=W+W/N;cv.width=Math.round(w*dpr);cv.height=Math.round(H*dpr);cv.style.width=w+'px';trace();paint(0)}).observe(cv.parentNode);
 // A new sample moves everything one step left. The graph then takes about a second to flow on to it: a little ahead of time it slows, too late it waits.
 Native.on('stats',v=>{if(!ctx.visible())return;now=v;came=performance.now();
  for(const r of read){r.S.push(v[r.key]??r.S.at(-1));r.S.shift()}if(mix<1){from.push(from.at(-1));from.shift()}
  p=calm.matches?1:Math.max(-1,p-1);rate=Math.max(.2,.9-p);blend();trace();render();paint(0)});
 // The Mac goes on measuring while this tab is off screen and hands over what was missed, so the graph is full from the first frame.
 const look=async()=>{const on=ctx.visible();if(on===watch)return;watch=on;const past=await Native.call('stats.watch',{on}).catch(()=>null)||[];
  if(!on||!watch||!past.length&&performance.now()-came<5000)return;
  now=past.at(-1)||null;p=now?1:0;mix=1;for(const r of read)r.S=[...Array(LEN).fill(null),...past.map(s=>s[r.key]??null)].slice(-LEN);blend();trace();render();paint(0)};
 Notch.on('tab',look);Notch.on('open',look);
 ctx.frame((t,dt)=>{if(t-seen>800)turn=vel=0;seen=t; // coming back to the tab sweeps the needle up from zero
  if(calm.matches)return'slow';
  const q=t/2000%1,u=q<.35?q/.35:(1-q)/.65;glow.style.transform=`scale(${.8+.35*u*u*(3-2*u)})`; // the point's slow beat
  if(now)p=Math.min(1,p+dt*rate);
  if(mix<1){mix=Math.min(1,mix+dt/.45);blend();trace()}
  paint(dt);blow(dt);return mix===1&&Math.abs(vel)<40?'slow':true}); // every frame only while the needle swings or the curve changes over
}})}
