{
const presets=[['Day',100,0],['Evening',60,40],['Night',30,70]],keys=['brightness','keylight'],glides={},LOW=5; // the screen never goes darker than LOW from here
const has=k=>Notch.get(k)!=null;
const calm=matchMedia('(prefers-reduced-motion:reduce)');
/* The Mac and the store. known: the last level either side told the other, so only real changes are sent.
   The Mac's own readings wait while a finger is down or a preset glides, and 400 ms after our last change, then the newest one settles it. */
const known={},quiet={},later={};let held=false;
addEventListener('pointerdown',()=>held=true,true);for(const e of['pointerup','pointercancel','blur'])addEventListener(e,()=>held=false,true);
const settle=k=>{clearTimeout(later[k]);const wait=held||glides[k]?400:(quiet[k]||0)-performance.now();if(wait>0){later[k]=setTimeout(settle,wait,k);return}
 const v=Native.last('display')[k];known[k]=v;Notch.set(k,v)};
Native.on('display',()=>keys.forEach(settle));
keys.forEach(k=>Notch.on(k,v=>{if(known[k]==null||v==null)return;const n=Math.round(v);if(n===known[k])return;
 known[k]=n;quiet[k]=performance.now()+400;Native.send('display.'+k,{value:n});settle(k)}));
Notch.tool({id:'brightness',warm:true,name:'Brightness',
 icon:'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
 mount(el){
  const ray=(c,a,d)=>`<g transform="rotate(${a})"><path class="${c}" d="${d}"/></g>`;
  const sun=`<svg class="art sun" viewBox="-29 -29 58 58" aria-hidden="true">${Array.from({length:12},(_,i)=>ray(i%2?'ray soft':'ray',i*30,'M0-26.500v-8')).join('')}<circle r="12"/></svg>`;
  // the Mac's own sign for keyboard light: a lamp dome sending rays upward
  const lamp=`<svg class="art lamp" viewBox="-25 -33 50 50" aria-hidden="true"><path class="dome" d="M-14 8a14 14 0 0 1 28 0a2.500 2.500 0 0 1-2.500 2.500h-23a2.500 2.500 0 0 1-2.500-2.500z"/><g transform="translate(0 8)">${[-90,-60,-30,0,30,60,90].map((a,i)=>ray(i%2?'ray soft':'ray',a,'M0-22v-8')).join('')}</g></svg>`;
  el.innerHTML=`<div class="line"><i class="glow"></i><p>${sun}<span>Display</span><span class="jelly-n num"></span></p><span class="cannot dim">The brightness of this screen can’t be changed from here.</span></div>
<div class="line"><p>${lamp}<span class="kb">Keyboard</span><span class="jelly-n num"></span></p><span class="cannot dim">This Mac has no keyboard light.</span></div>
<div class="sets" role="group" aria-label="Presets"><i></i>${presets.map(([n])=>`<button>${n}</button>`).join('')}</div>`;
  const $=s=>el.querySelector(s),lines=el.querySelectorAll('.line'),btns=[...el.querySelectorAll('button')],pill=$('.sets i');
  let cur;
  // while gliding, the preset being headed for already counts as chosen
  const mark=()=>{const at=keys.map(k=>glides[k]?.g??Notch.get(k)),i=keys.some(has)?presets.findIndex(p=>at.every((v,j)=>v==null||p[j+1]===v)):-1;
   if(i===cur)return;cur=i;btns.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   pill.style.opacity=i<0?0:1;if(i>=0)pill.style.transform=`translateX(${i*100}%)`};
  const stop=k=>{delete glides[k];mark()};
  // critically damped spring solved exactly, so it is the same at any refresh rate and keeps velocity when retargeted
  const glide=(k,g)=>{if(calm.matches){stop(k);return Notch.set(k,g)}
   if(glides[k])return glides[k].g=g;
   const s=glides[k]={g,x:Notch.get(k),v:0},w=14;
   Notch.frame((_,dt)=>{if(glides[k]!==s)return false;
    if(Notch.get(k)!==s.x){stop(k);return false} // someone else moved it
    const d=s.x-s.g,t=(s.v+w*d)*dt,e=Math.exp(-w*dt);s.x=s.g+(d+t)*e;s.v=(s.v-w*t)*e;
    const done=Math.abs(s.x-s.g)<.1&&Math.abs(s.v)<2;if(done)s.x=s.g;
    Notch.set(k,s.x);if(done){stop(k);return false}})};
  [['Display',LOW,v=>lines[0].style.setProperty('--l',Math.max(0,(v-LOW)/(100-LOW)))],['Keyboard',0,v=>lines[1].style.setProperty('--l',v/100)]].forEach(([label,min,paint],i)=>{
   const k=keys[i],s=Notch.jelly({label:label+' brightness',min,out:lines[i].querySelector('.jelly-n'),value:Notch.get(k)??min,on:v=>{stop(k);Notch.set(k,v)}});
   s.addEventListener('pointerdown',()=>stop(k));lines[i].append(s);
   Notch.on(k,v=>{const no=v==null;lines[i].classList.toggle('off',no);if(no)delete glides[k];else s.set(v);paint(v??min);
    btns.forEach((b,j)=>{b.disabled=!keys.some(has);const parts=keys.flatMap((q,n)=>has(q)?`${n?'keyboard':'display'} ${presets[j][n+1]}%`:[]);b.setAttribute('aria-label',[presets[j][0],...parts].join(', '))});mark()})});
  btns.forEach((b,i)=>b.onclick=()=>{keys.forEach((k,j)=>has(k)&&glide(k,presets[i][j+1]));mark()});
 }});
}
