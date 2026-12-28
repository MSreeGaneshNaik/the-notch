// node test/looks.mjs : Switches, Volume, Weather and Battery with awkward names, places and moments
import {base,b,mocks,end} from './setup.mjs';let bad=0,p;
const say=(ok,s,got)=>{console.log(ok?'ok  ':'FAIL',s+(ok?'':': '+JSON.stringify(got)));if(!ok)bad=1},is=(got,want,s)=>say(JSON.stringify(got)===JSON.stringify(want),s,got);
const w=ms=>p.waitForTimeout(ms),ev=(f,a)=>p.evaluate(f,a),tab=async id=>{await ev(id=>Notch.open(id),id);await w(700)};
const fresh=async()=>{await p?.close();p=await b.newPage({viewport:{width:780,height:470}});p.on('pageerror',e=>say(false,e.message));
 await p.addInitScript({content:`{const o=HTMLCanvasElement.prototype.getContext;window.gls=new Set;HTMLCanvasElement.prototype.getContext=function(t,...a){const c=o.call(this,t,...a);if(c&&t==='webgl2')gls.add(c);return c}}\n${mocks}\nwindow.__saved={hidden:'[]',welcomed:'true'}`});await p.goto(base);await w(500)};

await fresh();
/* Switches */
await tab('switches');
await ev(()=>Native.receive('wifi',{...Native.last('wifi'),current:'x',networks:[{id:'x',name:'A very long network name of 32 ch',note:'5 GHz',bars:3,mbps:866,known:true,used:true,secure:true}]}));await w(500);
is(await ev(()=>[...document.querySelectorAll('.t-switches .sub span')].filter(s=>{const a=s.getBoundingClientRect(),t=s.closest('button').getBoundingClientRect();return a.width&&(a.left<t.left+8||a.right>t.right-8)}).length),0,'a long Wi-Fi name stays inside its tile');
await ev(()=>Notch.oops(new Error('macOS did not let The Notch keep this Mac awake.')));await w(300);
say(await ev(()=>{const o=document.querySelector('.t-switches .oops'),r=o.getBoundingClientRect();return r.width>o.parentNode.clientWidth/2&&getComputedStyle(o).backgroundColor!==getComputedStyle(document.querySelector('.t-switches [aria-checked=true]')).backgroundColor}),'a refusal is one wide line in a colour of its own');
for(const gap of[150,350,450]){const modes=p.locator('.mode');await modes.nth(0).click();await w(gap);await modes.nth(1).click();await w(1600);
 say(await ev(()=>new Set([...document.querySelectorAll('.mode')].map(m=>m.getAttribute('aria-checked')).concat(String(Notch.get('dark')))).size===1),`both dark mode buttons agree after presses ${gap} ms apart`)}

/* Volume */
await tab('volume');
const outs=()=>ev(()=>{const o=document.querySelector('.outs');return[o.classList.contains('more'),o.style.getPropertyValue('--l'),o.style.getPropertyValue('--r')]});
await ev(()=>{const a=window.keep=Native.last('audio');Native.receive('audio',{...a,outputs:a.outputs.slice(0,2)})});await w(300);is((await outs())[0],false,'two outputs do not fade');
await ev(()=>{const a=keep;Native.receive('audio',{...a,outputs:[...a.outputs,...[1,2,3,4,5].map(i=>({...a.outputs[1],id:'o'+i,name:'Output number '+i}))]})});await w(300);
is(await outs(),[true,'0px','44px'],'more outputs than fit fade out on the right');
await ev(()=>document.querySelector('.outs').scrollLeft=9999);await w(200);is(await outs(),[true,'44px','0px'],'and on the left at the end');
await ev(()=>gls.forEach(g=>g.getExtension('WEBGL_lose_context')?.loseContext()));await w(300);
is(await ev(()=>{const o=document.querySelector('.t-volume .jelly-n');return[+getComputedStyle(o).opacity,o.textContent]}),[1,'48%'],'a slider without graphics keeps its number at 48%');

/* Weather */
await fresh();await tab('weather');
await ev(()=>{const h=new Date().getUTCHours(),tz=h>12?'Etc/GMT-'+(24-h):'Etc/GMT+'+h,x=Native.last('weather'),[a,c]=x.places;/* where it is just past midnight */Native.receive('weather',{...x,places:[{...a,hours:c.hours,tz,sunrise:0,sunset:0},{...c,tz,sunrise:0,sunset:24}]})});await w(300);
const sky=()=>ev(()=>[...document.querySelectorAll('.t-weather .city')].filter(c=>c.querySelector('.sunny')).map(c=>['.sunny','.moony'].map(s=>+c.querySelector(s).style.opacity>0)));
const [night,day]=await sky();is(night[0],false,'no sun in the polar night');is(day[1],false,'no moon in the polar day');
await fresh();await ev(()=>{const m=window.__mock;window.__mock=async(n,a)=>{if(n==='weather.here')await new Promise(r=>window.found=r);return m(n,a)}});
await tab('weather');await ev(()=>{const x=Native.last('weather');window.keep=x.places[0];Native.receive('weather',{...x,places:x.places.slice(1)})});
await p.getByRole('button',{name:'Add or remove a city'}).click();await p.getByRole('button',{name:'Use my location'}).click();
await ev(()=>Notch.close());await w(500);await ev(()=>found());await w(200);await ev(()=>Notch.open('weather'));await w(700);
is(await ev(()=>document.querySelector('.t-weather .tabs [aria-selected=true],.t-weather .tabs [aria-checked=true],.t-weather .tabs [aria-pressed=true]')?.textContent),'Mumbai','the place found while the notch was closed is shown');

/* Battery */
await tab('battery');
await ev(()=>{window.seen=false;new MutationObserver(()=>{if(/Waiting/.test(document.querySelector('.t-battery').textContent))seen=true}).observe(document.querySelector('.t-battery'),{subtree:true,childList:true,characterData:true})});
await p.locator('.t-battery .modes input').focus();await p.keyboard.press('ArrowRight');await w(1900);
is(await ev(()=>[Notch.get('power'),seen]),['high',false],'a mode that changes at once does not speak of a password');
await end(bad);
