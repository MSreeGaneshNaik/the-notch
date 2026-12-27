{
// h 0-360, s and v 0-1, rgb 0-255
const rgb=([h,s,v])=>[5,3,1].map(n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1))))});
const hex=c=>'#'+c.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
const hue=(r,g,b,m,d)=>d?60*(m===r?((g-b)/d+6)%6:m===g?(b-r)/d+2:(r-g)/d+4):0;
const hsv=x=>{const[r,g,b]=[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)),m=Math.max(r,g,b),d=m-Math.min(r,g,b);return[hue(r,g,b,m,d),m&&d/m,m/255]};
const hsl=([r,g,b])=>{const m=Math.max(r,g,b),n=Math.min(r,g,b),d=m-n,l=(m+n)/510;
 return[Math.round(hue(r,g,b,m,d))%360,Math.round(d?100*d/255/(1-Math.abs(2*l-1)):0),Math.round(l*100)]};

const icon='m2 22 1-1h3l9-9M3 21v-3l9-9m3-3 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z';
Notch.tool({id:'color',name:'Colour picker',icon,mount(el,ctx){
 el.innerHTML=`<div class="field" tabindex="0" role="slider" aria-label="Saturation and brightness" aria-valuemin="0" aria-valuemax="100"><div class="plane"><div class="at"><i></i></div></div></div>
<div class="swatch"><div class="puddle" aria-hidden="true"><i class="bead"></i><i class="bead"></i><i class="bead"></i><div class="body"><i class="disc"></i><i class="disc"></i><i class="disc"></i><i class="ring"></i></div><svg class="gloss" viewBox="0 0 64 34"><path d="M4 30C8 14 24 4 48 4c5 0 5 5 0 6C30 11 18 17 11 30c-2 4-8 4-7 0z"/><circle cx="58" cy="8" r="2.500"/></svg></div>${['HEX','RGB','HSL'].map(n=>`<button aria-label="Copy ${n}"><span class="v"><small>${n}</small><b class="num"></b></span><span class="msg"><svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M4 13l5.500 5.500L20 6.500"/></svg><span role="status"></span></span></button>`).join('')}</div>
<div class="row"><button class="round" aria-label="Pick a colour from the screen">${Notch.svg(icon)}</button></div><div class="recent" role="group" aria-label="Recent colours"><div class="wells" aria-hidden="true">${"<i></i>".repeat(8)}</div></div><div class="fly" aria-hidden="true"><i></i></div>`;
 const $=s=>el.querySelector(s),field=$('.field'),plane=$('.plane'),at=$('.at'),puddle=$('.puddle'),body=$('.body'),ring=$('.ring'),fly=$('.fly'),swatch=$('.swatch'),drop=$('.round'),recent=$('.recent'),vals=[...swatch.querySelectorAll('b')];
 const calm=matchMedia('(prefers-reduced-motion:reduce)'),clamp=n=>Math.max(0,Math.min(1,n));
 let to=hsv('#2F9E8F'),c=[...to],code,rect,later,keyed; // `to` is the chosen colour, `c` is what is drawn while gliding to it
 const slider=Notch.slider({label:'Hue',max:360,text:v=>Math.round(v)+'°',on:h=>pick([h,to[1],to[2]],true)});$('.row').append(slider);
 const draw=()=>{at.style.transform=`translate(${c[1]*100}%,${(1-c[2])*100}%)`;slider.set(c[0]);const now=`rgb(${rgb(c)})`;
  plane.style.backgroundColor=slider.style.color=`hsl(${c[0]} 100% 50%)`;at.style.color=puddle.style.color=now;if(!flood)body.style.backgroundColor=now};
 // the paint is a damped spring: [squash, velocity]
 const w=[0,0],sway=(t,dt)=>{w[1]-=(340*w[0]+9*w[1])*dt;w[0]+=w[1]*dt;const busy=Math.abs(w[0])>.0008||Math.abs(w[1])>.01;if(!busy)w[0]=w[1]=0;
  puddle.style.transform=`scale(${1+w[0]},${1-w[0]*1.3})`;return busy};
 const kick=n=>{if(calm.matches)return;w[1]=Math.max(-1,Math.min(1,w[1]+n));ctx.frame(sway)};
 const ripple=()=>{if(!calm.matches)ring.animate({transform:['scale(.1)','scale(1.3)'],opacity:[.7,0]},{duration:700,easing:'cubic-bezier(.22,1,.36,1)'})};
 // a chosen swatch spreads through the paint from the middle; the last disc to start decides when the paint underneath catches up
 let flood=null;const discs=[...el.querySelectorAll('.disc')];
 const still=()=>{flood=null;discs.forEach(d=>d.getAnimations().forEach(a=>a.cancel()))};
 const spread=x=>{if(calm.matches)return;const d=discs.shift();discs.push(d);d.getAnimations().forEach(a=>a.cancel());body.insertBefore(d,ring);d.style.backgroundColor=x;
  const a=flood=d.animate({transform:['scale(0)','scale(1)']},{duration:600,easing:'cubic-bezier(.3,.7,.3,1)',fill:'forwards'});a.onfinish=()=>{if(flood===a){flood=null;draw();still()}};kick(.9);ripple()};
 const glide=(t,dt)=>{const k=1-Math.exp(-dt*16);let busy=false;
  c=c.map((n,i)=>Math.abs(to[i]-n)<(i?.002:.3)?to[i]:(busy=true,n+(to[i]-n)*k));draw();return busy};
 const pick=(n,direct,spreading)=>{if(!spreading){still();kick((n[1]-to[1]+to[2]-n[2])*2+(n[0]-to[0])/90)}to=n;const r=rgb(to),l=hsl(r);code=hex(r);
  [code,r.join(', '),`${l[0]}, ${l[1]}%, ${l[2]}%`].forEach((s,i)=>vals[i].textContent=s);
  const[R,G,B]=r.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  swatch.classList.toggle('light',R*.2126+G*.7152+B*.0722>.179); // WCAG luminance: whichever of black and white reads better, never under 4.5:1
  field.setAttribute('aria-valuenow',Math.round(to[1]*100));field.setAttribute('aria-valuetext',`Saturation ${Math.round(to[1]*100)}%, brightness ${Math.round(to[2]*100)}%`);
  if(direct||calm.matches){c=[...to];draw()}else ctx.frame(glide)};
 const use=x=>{const n=hsv(x);if(!n[1])n[0]=to[0];spread(x);pick(n,false,true)}; // greys keep the current hue

 let list=[];
 const add=x=>{const old=list.find(b=>b.dataset.hex===x),b=old||document.createElement('button');
  if(!old){b.dataset.hex=x;b.setAttribute('aria-label','Use '+x);b.append(document.createElement('i'));b.firstChild.style.background=x;b.onclick=()=>{clearTimeout(later);use(x)};recent.prepend(b)}
  list=[b,...list.filter(o=>o!==b)];
  // percent offsets are the FLIP: slots glide without measuring anything
  list.forEach((o,i)=>o.style.transform=`translateX(calc(${i}*(100% + var(--gap))))`);
  if(list.length>8){const o=list.pop();o.inert=true;o.style.opacity=0;setTimeout(()=>o.remove(),400)}
  return!old&&b.firstChild};
 // a new colour drips off the paint, arcs over and lands in the first well
 const drip=paint=>{kick(-.7);ripple();if(calm.matches)return;const x=swatch.offsetLeft+swatch.offsetWidth/2,y=swatch.offsetTop+swatch.offsetHeight*.7,X=recent.offsetLeft+paint.offsetWidth/2,Y=recent.offsetTop+20,T=480;
  fly.style.color=paint.style.backgroundColor;
  fly.animate({transform:[`translateX(${x}px)`,`translateX(${X}px)`],opacity:[1,1]},T);
  fly.firstChild.animate([{transform:`translateY(${y}px) scale(.4)`,easing:'cubic-bezier(.2,.6,.5,1)'},{transform:`translateY(${y-46}px) scale(1.1)`,offset:.4,easing:'cubic-bezier(.5,0,.9,.6)'},{transform:`translateY(${Y}px) scale(.8,1.2)`}],T);
  paint.animate({transform:['scale(.15)','scale(1)'],opacity:[0,1,1]},{duration:600,delay:T-30,fill:'backwards',easing:getComputedStyle(el).getPropertyValue('--spring')})};
 const save=()=>{clearTimeout(later);const paint=add(code);Native.save('colors',list.map(b=>b.dataset.hex));if(paint)drip(paint)},settle=()=>{clearTimeout(later);later=setTimeout(save,600)}; // keys save once they rest

 const move=e=>pick([to[0],clamp((e.clientX-rect.left)/rect.width),1-clamp((e.clientY-rect.top)/rect.height)],true);
 field.onpointerdown=e=>{if(e.button)return;clearTimeout(later);rect=plane.getBoundingClientRect();field.setPointerCapture(e.pointerId);move(e)};
 field.onpointermove=e=>{if(rect)move(e)};
 field.onlostpointercapture=()=>{if(rect){rect=null;save()}};
 field.onkeydown=e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(!d)return;e.preventDefault();
  const n=e.shiftKey?.1:.02;pick([to[0],clamp(to[1]+d[0]*n),clamp(to[2]+d[1]*n)]);settle()};
 slider.onpointerdown=()=>{keyed=false;clearTimeout(later)};slider.onkeydown=()=>{keyed=true};slider.onchange=()=>keyed?settle():save();

 swatch.querySelectorAll('button').forEach((b,i)=>{let t;const msg=b.querySelector('[role=status]');b.onclick=async()=>{
  let s='Copied';try{await Native.call('app.copy',{text:i?`${i>1?'hsl':'rgb'}(${vals[i].textContent})`:code})}catch{s='Not copied'}
  msg.textContent=s;b.classList.toggle('no',s!=='Copied');b.classList.add('said');kick(.5);ripple();clearTimeout(t);t=setTimeout(()=>{b.classList.remove('said');t=setTimeout(()=>msg.textContent='',250)},1100)}});
 // the notch steps aside while picking; the Mac opens it here again. Escape gives null
 drop.onclick=async()=>{Notch.close();const x=await Native.call('color.pick').catch(()=>null);if(x){use(x);save()}};
 Native.load('colors',[]).reverse().forEach(x=>add(x));if(list[0])to=hsv(list[0].dataset.hex);pick(to,true)}});
}
