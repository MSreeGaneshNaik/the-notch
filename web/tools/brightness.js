{
const calm=matchMedia('(prefers-reduced-motion:reduce)'),keys=['brightness','keylight'],LOW=5; // the screen never goes darker than LOW from here
/* The Mac and the store. known: the last level either side told the other, so only real changes are sent.
   The Mac's own readings wait while a finger is down, and 400 ms after our last change, then the newest one settles it. */
const known={},quiet={},later={};let held=false;
addEventListener('pointerdown',()=>held=true,true);for(const e of['pointerup','pointercancel','blur'])addEventListener(e,()=>held=false,true);
const settle=k=>{clearTimeout(later[k]);const wait=held?400:(quiet[k]||0)-performance.now();if(wait>0){later[k]=setTimeout(settle,wait,k);return}
 const v=Native.last('display')[k];known[k]=v;Notch.set(k,v)};
Native.on('display',()=>keys.forEach(settle));
keys.forEach(k=>Notch.on(k,v=>{if(known[k]==null||v==null)return;const n=Math.round(v);if(n===known[k])return;
 known[k]=n;quiet[k]=performance.now()+400;Native.send('display.'+k,{value:n});settle(k)}));

/* The two pictures, 299 x 104. --l (0 to 1) on the line drives them, by transform and opacity alone. */
const stars=[[22,20],[47,44],[70,13],[92,35],[112,58],[196,41],[207,16],[231,52],[222,13],[268,45],[281,17],[34,64],[180,62]];
// a shape at night, and the same shape lit, faded in over it
const land=(d,dark,lit)=>`<path d="${d}" fill="${dark}"/><path class="lit" d="${d}" fill="${lit}"/>`;
// pine trees as [x, foot, height]
const MID=[[22,73,8],[28,72,11],[35,71,9],[58,71.500,9],[64,72.500,12],[70,74,8],[228,71,8],[234,71,11],[241,71,9],[270,72,9],[276,73,11]];
const NEAR=[[7,86,27],[18,85,20],[29,85,24],[42,86,15],[54,87,18],[66,90,12],[224,92,12],[233,89,17],[262,84,20],[273,84,27],[284,84,18],[294,85,24]];
const pines=a=>a.map(([x,y,h])=>[[1,.62,.3],[.72,.36,.24],[.42,0,.17]].map(([foot,top,w])=>`M${x} ${(y-h+h*top*.75).toFixed(1)}L${(x+h*w).toFixed(1)} ${(y-h+h*foot*.92).toFixed(1)}H${(x-h*w).toFixed(1)}z`).join('')+`M${x-h*.04} ${y-h*.12}h${(h*.08).toFixed(1)}V${y+2}h${(-h*.08).toFixed(1)}z`).join('');
const screen=`<svg viewBox="0 0 299 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
<linearGradient id="bNight" x2="0" y2="1"><stop stop-color="#16080c"/><stop offset="1" stop-color="#5a1518"/></linearGradient>
<linearGradient id="bDawn" x2="0" y2="1"><stop stop-color="#7f1d1d"/><stop offset=".45" stop-color="#dc2626"/><stop offset=".85" stop-color="#ff9a4d"/></linearGradient>
<linearGradient id="bDay" x2="0" y2="1"><stop stop-color="#f87171"/><stop offset=".4" stop-color="#fca5a5"/><stop offset=".85" stop-color="#ffe9d6"/></linearGradient>
<radialGradient id="bHalo"><stop stop-color="#fff1d6"/><stop offset=".3" stop-color="#ffc27a" stop-opacity=".75"/><stop offset="1" stop-color="#ff9a4d" stop-opacity="0"/></radialGradient>
<linearGradient id="bTail"><stop stop-color="#fee2e2" stop-opacity="0"/><stop offset="1" stop-color="#fee2e2"/></linearGradient><linearGradient id="bLake" x2="0" y2="1"><stop stop-color="#ffb27a"/><stop offset="1" stop-color="#ef5a50"/></linearGradient>
<linearGradient id="bFar" x2="0" y2="1"><stop stop-color="#f87171"/><stop offset="1" stop-color="#fca5a5"/></linearGradient>
<linearGradient id="bMid" x2="0" y2="1"><stop stop-color="#dc2626"/><stop offset="1" stop-color="#ef5a50"/></linearGradient></defs>
<rect width="299" height="104" fill="url(#bNight)"/><rect class="dawn" width="299" height="104" fill="url(#bDawn)"/><rect class="day" width="299" height="104" fill="url(#bDay)"/>
<g class="stars" fill="#fee2e2">${stars.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${[.7,1.1,.8][i%3]}"/>`).join('')}</g><path class="moon" fill="#fee2e2" d="M245 17a11 11 0 1 0 11 14a9 9 0 0 1-11-14z"/>
<g class="sun"><circle cx="150" cy="36" r="62" fill="url(#bHalo)"/><circle cx="150" cy="36" r="15" fill="#fff8ec"/></g>
<g class="clouds" fill="#fff5f5"><path d="M48 38a7 7 0 0 1 7-7a10 10 0 0 1 19-2a8 8 0 0 1 9 9z"/><path d="M214 27a5 5 0 0 1 5-5a8 8 0 0 1 15-1a6 6 0 0 1 7 6z"/></g>
<path class="stars" d="M62 12l20 9" stroke="url(#bTail)" stroke-width="1.200" stroke-linecap="round"/>
${land('M0 70L30 55L55 66L92 42L124 65L150 57L182 70L218 45L252 66L276 54L299 64V104H0z','#3f1014','url(#bFar)')}
<path fill="#7f1d1d" opacity=".16" d="M30 55L55 66L40 69L34 61zM92 42L124 65L132 80H104L98 62L95 52zM150 57L182 70L166 74L155 64zM218 45L252 66L254 78H232L224 60L221 53zM276 54L299 64V72L284 66z"/>
<path class="snow" fill="#fff5f5" d="M92 42L81 49.200L86 48.600L89 52L93 48.400L97 51.500L99 48.800L103 50zM218 45L207 52L212 51.400L216 55L219 51L223 54L225 51L229 52z"/>
${land('M0 80C38 63 66 69 98 78S166 86 200 74S266 66 299 78V104H0z'+pines(MID),'#2a0b0f','url(#bMid)')}
${land('M40 87Q150 82 250 87V104H40z','#200a0e','url(#bLake)')}
<g class="shine" fill="#fff1d6">${[[86.5,34],[89,24],[91.500,28],[94,17],[96.500,21],[99,11]].map(([y,w],i)=>`<rect x="${150-w/2+(i%2?3:-2)}" y="${y}" width="${w}" height="1.100" rx=".550"/>`).join('')}</g>
${land('M186 91.500h13q-2 3-4 3h-6q-2 0-3-3zM192 90.500V78l6.500 12.500zM190.800 90.500V81l-4.300 9.500z','#12060a','#5c1414')}
${land('M0 85C34 79 74 84 104 104H0zM299 81C258 77 222 86 200 104H299z'+pines(NEAR),'#12060a','#7f1d1d')}
${land('M239 84V76.500L246 71l7 5.500V84zM249 72.500V69.500h2.200v4.800z','#0c0406','#5c1414')}
<path class="lamp" fill="#ffc27a" d="M243.500 77.500h2v2.200h-2zM246.500 77.500h2v2.200h-2z"/>
<g class="birds" fill="none" stroke="#7f1d1d" stroke-width="1.200" stroke-linecap="round" stroke-linejoin="round">${[[116,30,1],[107,25.500,.8],[105,35,.85],[97,21.500,.65],[93,39,.7],[196,40,.6],[203,37,.5]].map(([x,y,z])=>`<g transform="translate(${x} ${y}) scale(${z})"><path class="bird" d="M-6-1.500Q-3-4.500 0 0Q3-4.500 6-1.500"/></g>`).join('')}</g>
</svg><i class="lens"></i>`;
// the main five rows of a Mac's own keyboard, 14.5 keys wide: [sign, width] or a run of plain keys
const rows=['`1234567890-=',['⌫',1.5],0,['⇥',1.5],'QWERTYUIOP[]\\',0,['⇪',1.75],"ASDFGHJKL;'",['⏎',1.75],0,['⇧',2.25],'ZXCVBNM,./',['⇧',2.25],0,['fn',1],['⌃',1],['⌥',1],['⌘',1.25],['',5],['⌘',1.25],['⌥',1],['◀',1],['▲▼',1],['▶',1]];
/* Seen from the typist's chair: at(x, row) puts a point of the flat keyboard, in keys, on the picture; far rows are smaller and closer together */
const at=(x,v)=>{const s=1/(1+.075*(5-v));return[146.5+(x-7.25)*19.7*s,-113+203*s]},pt=p=>p.map(n=>n.toFixed(1)).join(' ');
const quad=(x,v,w,h,r=.16)=>{const q=(a,b)=>pt(at(a,b)),X=x+w,V=v+h;return`M${q(x+r,v)}L${q(X-r,v)}Q${q(X,v)} ${q(X,v+r)}L${q(X,V-r)}Q${q(X,V)} ${q(X-r,V)}L${q(x+r,V)}Q${q(x,V)} ${q(x,V-r)}L${q(x,v+r)}Q${q(x,v)} ${q(x+r,v)}z`};
const caps=[];{let x=0,v=0;for(const r of rows){if(!r){x=0;v++;continue}for(const[c,w]of typeof r==='string'?[...r].map(c=>[c,1]):[r]){caps.push([x,v,w,c]);x+=w}}}
const tops=caps.map(([x,v,w])=>quad(x+.07,v+.06,w-.14,.8)).join(''),sides=caps.map(([x,v,w])=>quad(x+.07,v+.14,w-.14,.84)).join('');
const signs=caps.map(([x,v,w,c])=>{if(!c)return'';const[a,b]=at(x+w/2,v+.66),k=1/(1+.075*(5-v)),lean=(a-146.5)/(b+113);
 return`<text transform="matrix(${k.toFixed(3)} 0 ${(c==='/'?0:lean*.8).toFixed(3)} ${(k*.8).toFixed(3)} ${a.toFixed(1)} ${b.toFixed(1)})"${/[A-Z0-9]/.test(c)?'':' class="s"'}>${c==='▲▼'?'↕':c}</text>`}).join('');
const hue=['#22d3ee','#3b82f6','#8b5cf6','#ec4899','#fb923c'];
const board=`<svg viewBox="0 0 293 95" aria-hidden="true"><defs>
<linearGradient id="bHue" gradientUnits="userSpaceOnUse" x1="10" x2="283">${hue.map((c,i)=>`<stop offset="${i/4}" stop-color="${c}"/>`).join('')}</linearGradient>
<linearGradient id="bRise" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="bFade" maskUnits="userSpaceOnUse" x="0" y="0" width="293" height="56"><rect width="293" height="56" fill="url(#bRise)"/></mask>
<linearGradient id="bRoom" x2="0" y2="1"><stop stop-color="#07070d"/><stop offset="1" stop-color="#12121c"/></linearGradient>
<linearGradient id="bTop" gradientUnits="userSpaceOnUse" y1="32" x2="0" y2="92"><stop stop-color="#15161f"/><stop offset="1" stop-color="#2a2c39"/></linearGradient></defs>
<rect width="293" height="95" fill="url(#bRoom)"/>
<g class="aurora" fill="url(#bHue)"><g mask="url(#bFade)"><path opacity=".75" d="M0 56V20Q24 2 48 16T98 12T150 14T200 8T250 16T293 6V56z"/><path opacity=".7" d="M0 56V34Q34 10 66 26T118 20T170 27T222 18T293 22V56z"/></g></g>
<g class="motes" fill="url(#bHue)">${[[34,24],[61,12],[88,27],[117,9],[139,21],[168,13],[191,25],[217,10],[243,22],[266,14]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${[.9,1.3,.7][i%3]}"/>`).join('')}</g>
<path fill="#0b0b12" d="${quad(-.25,-.2,15,5.5,.3)}"/><g class="under" fill="url(#bHue)"><path d="${quad(-.1,-.08,14.7,5.16,.25)}"/></g>
<path fill="#08080d" d="${sides}"/><path fill="url(#bTop)" d="${tops}"/><path class="rim" fill="none" stroke="url(#bHue)" stroke-width=".7" d="${tops}"/>
<g class="off">${signs}</g><g class="on">${signs}</g></svg>`;

Notch.tool({id:'brightness',warm:true,name:'Brightness',
 icon:'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
 mount(el){
  [['Display',LOW,screen,'The brightness of this screen can’t be changed from here.'],['Keyboard',0,board,'This Mac has no keyboard light.']].forEach(([label,min,art,cannot],i)=>{
   const k=keys[i],line=document.createElement('div');line.className='line';
   line.innerHTML=`<p><span>${label}</span><span class="jelly-n num"></span></p><div class="view ${k}">${art}</div><span class="cannot dim">${cannot}</span>`;
   const s=Notch.jelly({label:label+' brightness',min,out:line.querySelector('.jelly-n'),value:Notch.get(k)??min,on:v=>Notch.set(k,v)});
   line.append(s);el.append(line);
   // the picture eases after the level here: CSS transitions on this many shapes made WebKit miss frames as a drag began
   let l,to,busy=false;const paint=()=>line.style.setProperty('--l',l.toFixed(4));
   Notch.on(k,v=>{line.classList.toggle('off',v==null);if(v!=null)s.set(v);to=Math.max(0,((v??min)-min)/(100-min));
    if(l==null||calm.matches){l=to;return paint()}
    if(!busy&&l!==to){busy=true;Notch.frame((_,dt)=>{l+=(to-l)*(1-Math.exp(-14*dt));if(Math.abs(to-l)<.001)l=to;paint();return busy=l!==to})}})});
 }});
}
