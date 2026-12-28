{
/* units: factor to the base unit of each kind; temperature is [scale, offset] to kelvin */
const U={};
Object.entries({
 length:{'mm millimeter':.001,'cm centimeter':.01,'m meter':1,'km kilometer':1000,'in inch inches':.0254,'ft foot feet':.3048,'yd yard':.9144,'mi mile':1609.344},
 weight:{'mg milligram':1e-6,'g gram':.001,'kg kilo kilogram':1,'t tonne':1000,'oz ounce':.028349523125,'lb pound':.45359237,'st stone':6.35029318},
 temp:{'c °c celsius':[1,273.15],'f °f fahrenheit':[5/9,459.67*5/9],'k kelvin':[1,0]},
 data:{'bit':.125,'b byte':1,'kb kilobyte':1e3,'mb megabyte':1e6,'gb gigabyte':1e9,'tb terabyte':1e12,'kib':1024,'mib':1024**2,'gib':1024**3,'tib':1024**4},
 time:{'ms millisecond':.001,'s sec second':1,'min minute':60,'h hr hour':3600,'d day':86400,'wk week':604800,'yr year':31557600}
}).forEach(([kind,o])=>Object.entries(o).forEach(([names,f])=>names.split(' ').forEach(n=>U[n]={kind,f:[f].flat()})));
const unit=w=>{w=w.replace('metre','meter');return Object.hasOwn(U,w)?U[w]:Object.hasOwn(U,w=w.replace(/s$/,''))?U[w]:null};
const MORE='Not quite finished',UNIT='Try a unit pair, like 5 km in miles';

// Drops the digits a float cannot hold at the size of the largest number added: 0.3-0.1*3 is 0, not -5.5e-17
const trim=(v,top)=>{const d=14-Math.floor(Math.log10(top));return d<=100?+v.toFixed(Math.max(0,d)):v},add=(a,b)=>trim(a+b,Math.max(Math.abs(a),Math.abs(b)));
const tidy=v=>Number.isSafeInteger(v)?v:+v.toPrecision(15);

/* recursive descent: sum > product > unary > power > percent > number. Throws a friendly string. */
const evaluate=src=>{
 const re=/\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|of\b|[-+*/^%()×x÷−–])/y,t=[];src=src.trim();
 for(let i=0,m;i<src.length;i=re.lastIndex){re.lastIndex=i;if(!(m=re.exec(src)))throw /^\s*[a-z°]/.test(src.slice(i))?UNIT:MORE;t.push({'×':'*',x:'*',of:'*','÷':'/','−':'-','–':'-'}[m[1]]||m[1])}
 let p=0,pct=false;const eat=c=>t[p]===c&&++p;
 const sum=()=>{let v=product(),top=Math.abs(v),plus,more;while((plus=eat('+'))||eat('-')){const r=product(),d=pct?v*r:r;v+=plus?d:-d;top=Math.max(top,Math.abs(d),Math.abs(v));more=true}return more?trim(v,top):v}; // once, at the end: rounding every step adds up
 const product=()=>{let v=unary();for(;;){
  if(eat('*'))v*=unary();
  else if(eat('/')){const d=unary();if(!d)throw 'Can’t divide by zero';v/=d}
  else if(t[p]==='(')v*=unary();
  else return v;
  pct=false}};
 const unary=()=>eat('-')?-unary():eat('+')?unary():power();
 const power=()=>{let v=atom();pct=false;while(eat('%')){v/=100;pct=true}
  if(eat('^')){const e=unary();if(!v&&e<0)throw 'Can’t divide by zero';v**=e;pct=false}return v};
 const atom=()=>{if(eat('(')){const v=sum();if(!eat(')')&&p<t.length)throw MORE;return v}
  if(!/^[\d.]/.test(t[p]||''))throw MORE;return +t[p++]};
 const v=sum();if(p<t.length)throw MORE;
 if(Number.isNaN(v))throw 'No real answer';if(!Number.isFinite(v))throw 'Too big to show';return v};
const calc=q=>{
 q=q.toLowerCase().replace(/[$€£¥₹]|=\s*$/g,'').replace(/(?<![\d.,])[1-9]\d{0,2}(?:,\d{2,3})*,\d{3}(?![\d,])/g,m=>m.replace(/,/g,'')); // 1,234,567 and 12,34,567, not 0,125
 const m=q.match(/^(.*?)\s*([a-z°]+)\s+(?:in|to)\s+([a-z°]+)\s*$/);if(!m)return{v:evaluate(q),u:''};
 const a=unit(m[2]),b=unit(m[3]);if(!a||!b)throw UNIT;if(a.kind!==b.kind)throw 'Those units don’t match';
 return{v:add(evaluate(m[1])*a.f[0],(a.f[1]||0)-(b.f[1]||0))/b.f[0],u:b.kind==='temp'?'°'+m[3].replace('°','')[0].toUpperCase():m[3]}};
const show=({v,u})=>{v=tidy(v)||0;const a=Math.abs(v);
 const n=a&&(a<1e-6||a>=1e15&&!Number.isSafeInteger(v))?(+v.toPrecision(8)).toExponential().replace('e+','e'):v.toLocaleString('en-US',a<1?{maximumSignificantDigits:u?6:10}:{maximumFractionDigits:u?4:9});
 return n+(u?(u[0]==='°'?'':' ')+(u==='°K'?' K':u):'')};

Notch.tool({id:'calc',name:'Calculator',
icon:'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8.5 7h7v3.5h-7ZM8.8 14.2h.01M12 14.2h.01M15.2 14.2h.01M8.8 17.5h.01M12 17.5h.01M15.2 17.5h.01',
mount(el,ctx){
 el.innerHTML=`<div class="screen"><div class="hist" role="group" aria-label="History"></div><p class="dim" role="status"></p>
<input class="q num" aria-label="Sum or conversion" placeholder="Try 5 km in miles" maxlength="500" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">
<div class="out"><output class="num"><b class="on"></b><b aria-hidden="true"></b></output><button class="copy" aria-label="Copy result">${Notch.svg('M9 9h10v11H9ZM5 15V4h10')}${Notch.svg('m5 12.5 4.5 4.5L19 7.5')}</button></div></div>
<div class="keys"></div>`;
 const $=s=>el.querySelector(s),q=$('.q'),out=$('output'),hint=$('p'),copy=$('.copy'),hist=$('.hist');
 let faces=[...out.children],ans='',num=0,rows=[],copied,equal=false;
 const paint=s=>{if(faces[0].textContent===s)return;faces.reverse();faces[0].textContent=s;faces[0].style.setProperty('--s',Math.min(1,(out.clientWidth-30)/faces[0].offsetWidth||1)); // 30: the copy button
 
  faces.forEach((f,i)=>{f.classList.toggle('on',!i);f.ariaHidden=!!i})};
 const say=s=>{if(s)hint.textContent=s;hint.classList.toggle('on',!!s)};
 const update=()=>{ans='';equal=false;let msg='';
  if(!q.value.trim())paint('0');else try{const r=calc(q.value);num=r.v;paint(ans=show(r))}catch(e){if(typeof e!=='string')throw e;msg=e}
  say(msg);out.classList.toggle('stale',!ans);copy.disabled=!ans};
 const place=()=>rows.forEach((r,i)=>{r.style.transform=`translateY(${i*-26}px)`;r.style.opacity=i>2?0:1-i*.25;r.inert=i>2});
 const log=(text,ans)=>{
   const r=document.createElement('button'),a=document.createElement('span'),b=document.createElement('span');
   a.textContent=text;b.textContent=ans;r.append(a,b);r.onclick=()=>{q.value=text;update()};
   hist.prepend(r);rows.unshift(r);r.offsetWidth;
   if(rows.length>3){const old=rows.pop();old.inert=true;old.style.opacity=0;setTimeout(()=>old.remove(),350)}
   place()};
 const save=()=>{if(!ans)return;const text=q.value.trim();
  if(rows[0]?.firstChild.textContent!==text){log(text,ans);Native.save('calc',rows.map(r=>[...r.children].map(c=>c.textContent)))}
  q.select();equal=true};
 q.oninput=update;
 const carries=k=>ans&&/^[÷×−+%^]$/.test(k)&&!q.selectionStart&&q.selectionEnd===q.value.length; // an operator after a result goes on from it
 const K={},press=k=>{const f=K[k];if(!f)return;f.classList.add('hit');setTimeout(()=>f.classList.remove('hit'),110)};
 const NAMES={'÷':'Divide','×':'Multiply','−':'Minus','+':'Plus','%':'Percent','.':'Point','⌫':'Delete',AC:'Clear','( )':'Bracket','=':'Equals'};
 const type=k=>{let s=q.selectionStart,e=q.selectionEnd;
  if(k==='=')return save();
  if(k==='AC'){q.value='';return update()}
  if(k==='⌫')q.setRangeText('',s===e?Math.max(0,s-1):s,e,'end');
  else{if(k==='( )'){const t=q.value.slice(0,s),open=t.split('(').length>t.split(')').length;k=open&&/[\d)%.]\s*$/.test(t)?')':'('}
   if(carries(k)){const n=String(tidy(num)||0);q.value=k==='^'&&n[0]==='-'?`(${n})`:n;s=e=q.value.length}
   else if(s===e&&/^[÷×−+]$/.test(k)){const t=q.value.slice(0,s),was=t.match(k==='−'?/[−+-]\s*$/:/[÷×−+*/-]+\s*$/);if(was)s-=was[0].length} // a second operator replaces the first; × − stays
   q.setRangeText(k,s,e,'end')}
  q.scrollLeft=q.scrollWidth;update()};
 for(const k of['7','8','9','÷','AC','4','5','6','×','⌫','1','2','3','−','%','0','.','( )','+','=']){
  const b=K[k]=document.createElement('button');b.setAttribute('aria-label',NAMES[k]||k);b.className=k==='='?'eq':/\d|^\.$/.test(k)?'':'op';
  if(k==='⌫')b.innerHTML=Notch.svg('M9 5h11v14H9l-6-7ZM12 9.5l5 5M17 9.5l-5 5');else b.textContent=k;
  b.onmousedown=e=>e.preventDefault(); // keeps the caret where it was
  b.onclick=()=>type(k);$('.keys').append(b)}
 const bare=()=>ans.replace(/,/g,'');
 // after =, the marked sum stands for its answer
 q.oncopy=e=>{if(equal&&!q.selectionStart&&q.selectionEnd===q.value.length){e.preventDefault();e.clipboardData.setData('text/plain',bare())}};
 copy.onclick=async()=>{
  try{await Native.call('app.copy',{text:bare()})}catch{return say('That could not be copied')}
  copy.classList.add('done');copy.setAttribute('aria-label','Copied');clearTimeout(copied);copied=setTimeout(()=>{copy.classList.remove('done');copy.setAttribute('aria-label','Copy result')},1300)};
 // Keys work anywhere in the tool. The field types for itself, except where the pad knows better.
 const MAC={'/':'÷','*':'×','-':'−',Enter:'=',Backspace:'⌫',Clear:'AC'};
 addEventListener('keydown',e=>{if(!ctx.visible()||e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return;
  const comma=e.code==='NumpadDecimal',k=comma?'.':MAC[e.key]||e.key,inside=e.target===q; // that key types a comma on many keyboards
  if(!/^([\d.()^%+÷×−=⌫]|AC)$/.test(k)||e.key==='Enter'&&e.target.closest?.('button'))return;
  press(/[()]/.test(k)?'( )':k);
  if(inside&&!comma&&!/=|AC/.test(k)&&!carries(k))return;
  e.preventDefault();q.focus();type(k)});
 addEventListener('paste',e=>{if(!ctx.visible()||e.target===q)return;
  e.preventDefault();q.focus();q.setRangeText(e.clipboardData.getData('text/plain').replace(/\s+/g,' ').slice(0,500),q.selectionStart,q.selectionEnd,'end');update()});
 Native.load('calc',[]).reverse().forEach(r=>log(...r));update()}
});
}
