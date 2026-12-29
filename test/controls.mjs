// node test/controls.mjs : sliders, switches, pop-ups, Home, players and Settings do what they show
import {base,b,mocks,end} from './setup.mjs';let bad=0,p;
const say=(ok,s,got)=>{console.log(ok?'ok  ':'FAIL',s+(ok?'':': '+JSON.stringify(got)));if(!ok)bad=1},is=(got,want,s)=>say(JSON.stringify(got)===JSON.stringify(want),s,got);
const w=ms=>p.waitForTimeout(ms),ev=(f,a)=>p.evaluate(f,a),text=s=>ev(s=>document.querySelector(s).textContent,s),tab=async id=>{await ev(id=>Notch.open(id),id);await w(700)};
const focus=()=>ev(()=>document.activeElement.getAttribute('aria-label')||document.activeElement.tagName),drag=async(s,...at)=>{const r=await p.locator(s).boundingBox();await p.mouse.move(r.x+r.width*at[0],r.y+r.height/2);await p.mouse.down();for(const x of at.slice(1))await p.mouse.move(r.x+r.width*x,r.y+r.height/2,{steps:4})};
// every page counts its commands; `refuse` fails one. quick: waits of 4 s and more pass ten times faster
const quick=()=>ev(()=>{const t=setTimeout;window.setTimeout=(f,ms,...a)=>t(f,ms>=4000?ms/10:ms,...a)});
const fresh=async()=>{await p?.close();p=await b.newPage({viewport:{width:780,height:470}});p.on('pageerror',e=>say(false,e.message));
 await p.addInitScript({content:`{const o=HTMLCanvasElement.prototype.getContext;window.gls=new Set;HTMLCanvasElement.prototype.getContext=function(t,...a){const c=o.call(this,t,...a);if(c&&t==='webgl2')gls.add(c);return c}}\n${mocks}
window.__saved={hidden:'["youtube"]',welcomed:'true'};window.calls=[];window.refuse={};
{const m=window.__mock;window.__mock=async(n,a)=>{calls.push([n,a]);if(refuse[n])throw new Error(refuse[n]);return m(n,a)}}`});await p.goto(base);await w(500)};
const sent=n=>ev(n=>calls.filter(c=>c[0]===n).map(c=>c[1]),n),audio=o=>ev(o=>Native.receive('audio',{...Native.last('audio'),...o}),o),tv=o=>({id:'dock',name:'Dock',kind:'display',level:0,muted:false,canSetLevel:false,...o});

await fresh();
/* Home */
await tab('home');const bri='.levels>div:last-child input';await drag(bri,.6,.05,.01,0);await p.mouse.up();await w(100);is(await ev(s=>[+document.querySelector(s).value,Notch.get('brightness')],bri),[5,5],'Home brightness rests where the screen stops');
await p.focus(bri);await p.keyboard.press('ArrowRight');is(await ev(()=>Notch.get('brightness')),6,'and the next key brightens it');
await ev(()=>{Notch.patch('timer',{running:false,left:0,end:0});Notch.set('ringing','timer')});is(await text('.go'),'Stop','Home says Stop while its timer rings');
await ev(()=>Notch.set('ringing',''));is(await text('.go'),'Start break','then that a break starts');
await ev(()=>{Notch.patch('timer',{running:true,mode:'Timer',dur:1500,left:1500,end:Date.now()+15e5})});await p.mouse.click(...await ev(()=>{const r=document.querySelector('.t-home .clock canvas').getBoundingClientRect();return[r.x+r.width*.5,r.y+r.height*.45]}));is(await ev(()=>Notch.get('timer').running),true,'a click on Home’s dial leaves a running timer alone');
/* Escape inside an input method, the arrow keys */
await ev(()=>dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,keyCode:229})));is(await ev(()=>Notch.isOpen()),true,'Escape that ends a conversion leaves the notch open');
await tab('youtube');await ev(()=>document.activeElement.blur());await p.keyboard.press('ArrowLeft');is(await ev(()=>Notch.get('tab')),await ev(()=>Notch.tools.filter(t=>!t.tab.hidden).at(-1).id),'left of a hidden tab is the last one');
/* players */
const rtl='שלום לכולם וברוכים הבאים לסרטון החדש והארוך שלנו על הבית הירוק ועל הים הכחול ועל ההרים הגבוהים מאוד שבצפון הארץ',first=s=>ev(s=>{const e=document.querySelector(s),r=document.createRange();r.setStart(e.firstChild,0);r.setEnd(e.firstChild,1);const a=r.getBoundingClientRect(),c=e.getBoundingClientRect();return a.left>=c.left-1&&a.right<=c.right+1},s);
await ev(t=>{Native.receive('spotify',{...Native.last('spotify'),playing:false});Native.receive('media',{...Native.last('media'),title:t});Native.receive('tabs',{status:'ok',tabs:[{id:'a',title:t,url:'u',app:'Chrome'}]})},rtl);await tab('youtube');
is([await first('.t-youtube .meta b'),await first('.t-youtube .queue b')],[true,true],'a right-to-left title shows its beginning');await tab('home');is(await first('.t-home .what b'),true,'on Home too');
await ev(()=>Native.receive('tabs',{status:'none',tabs:[]}));is(await text('.t-youtube .queue .dim'),'No browser is open whose tabs can be shown.','no claim that no browser is open');
for(const at of['home','youtube']){await tab(at);await ev(()=>calls.length=0);for(const l of['Previous','Back 10 seconds','Forward 10 seconds','Next'])await p.click(`.t-${at} [aria-label="${l}"]`);is((await ev(()=>calls.map(c=>c[0]))).filter(c=>/^media.(prev|next|seek)/.test(c)),['media.prev','media.seek','media.seek','media.next'],`a video's four buttons in ${at}`)}
await ev(()=>Native.receive('spotify',{...Native.last('spotify'),playing:true}));
await tab('spotify');await ev(()=>Native.receive('spotify',{...Native.last('spotify'),playing:false,len:200,pos:15,at:Date.now()}));await w(500);for(const l of['Back 10 seconds','Back 10 seconds','Forward 10 seconds'])await p.click(`.t-spotify [aria-label="${l}"]`);await w(200);is((await sent('spotify.seek')).map(a=>Math.round(a.pos)),[5,0,10],'ten second skips in a song add up and stop at its start');
await ev(()=>{calls.length=0;Native.receive('spotify',{...Native.last('spotify'),playing:true})});await w(500);await drag('.t-spotify .seek input',.5,.9);await ev(()=>Native.receive('spotify',{...Native.last('spotify'),id:'spotify:track:other',title:'Other',len:60,pos:0,at:Date.now()}));await p.mouse.up();await w(200);
is([await sent('spotify.seek'),await ev(()=>Notch.get('track').id)],[[],'spotify:track:other'],'letting go after the song changed seeks nothing');
/* Settings */
await tab('home');await p.click('.gear');await p.click('.turn button:last-child');await w(400);await p.click('.ver .btn');await w(500);await ev(()=>Notch.close());await ev(()=>Native.receive('app',{...Native.last('app'),update:{version:'9.0.0'}}));await tab('home');await p.click('.gear');is(await text('.ver small'),'Update ready','an old "Up to date" is gone');
await ev(()=>Native.receive('open',{tool:'home'}));await w(100);is(await ev(()=>[document.querySelector('#title').textContent,document.querySelector('.t-home').classList.contains('set')]),['Home',false],'Open leaves Settings');
/* Battery: a choice is dropped on leaving, a reason waits to be read */
await tab('battery');await p.focus('.modes input');await p.keyboard.press('ArrowRight');await p.keyboard.press('Escape');await w(1100);is(await sent('battery.mode'),[],'Escape cancels a power mode');
await quick();await ev(()=>{refuse['battery.mode']='No.'});await tab('battery');await p.focus('.modes input');await p.keyboard.press('ArrowRight');await ev(()=>{const m=window.__mock;window.__mock=async(n,a)=>{if(n==='battery.mode'){Notch.close();await new Promise(r=>setTimeout(r,200))}return m(n,a)}});await w(1700);await ev(()=>Notch.open('battery'));await w(200);{const was=await text('.t-battery .est');await w(500);is([was,await text('.t-battery .est')!=='No.'],['No.',true],'why the mode failed stays until it was read')}

await fresh();
/* Volume */
await tab('volume');await audio({output:'dock',outputs:[tv({canMute:true,muted:true})],muted:true,volume:0});await w(500);const off=()=>ev(()=>document.querySelector('.mute').disabled),only=await off();
say((await text('.t-volume .note')).includes('Muted'),'an output with only a mute says it is muted',await text('.t-volume .note'));await ev(()=>document.querySelector('.mute').click());is(await sent('audio.deviceMute'),[{id:'dock',on:false}],'and can be unmuted');
await audio({outputs:[tv()],muted:false});await w(500);is([only,await off()],[false,true],'one without a mute cannot');
/* Brightness below the slider's floor */
await tab('brightness');await ev(()=>Native.receive('display',{brightness:2,keylight:0}));const rest=n=>p.waitForFunction(n=>document.querySelector('.t-brightness .jelly-n').textContent===n&&[...document.querySelectorAll('.t-brightness .line')].every(l=>+l.style.getPropertyValue('--l')===(n==='100%'?1:0)),n,{timeout:15000}).catch(()=>{});await rest('2%');is(await text('.t-brightness .jelly-n'),'2%','the screen’s real level under 5%');
const lit=()=>ev(()=>['.day','.keylight .on'].map(s=>+getComputedStyle(document.querySelector('.t-brightness '+s)).opacity));is(await lit(),[0,0],'night in the picture, and dark keys');
await ev(()=>Native.receive('display',{brightness:100,keylight:100}));await rest('100%');is(await lit(),[1,1],'day at full brightness, and lit keys');
/* Switches */
await tab('switches');await ev(()=>{refuse['audio.mic']='This microphone cannot be muted.'});await p.click('.tile.mic');await w(200);is(await ev(()=>{const e=document.querySelector('.oops');return e.classList.contains('on')&&e.textContent}),'This microphone cannot be muted.','a refused Mic says why');
await audio({hasMic:false,mic:false});await w(500);is(await ev(()=>{const e=document.querySelector('.tile.mic');return[e.disabled,e.getAttribute('aria-pressed'),e.querySelector('.sub').lastChild.textContent]}),[true,'false','No microphone'],'no microphone, no switch');
await ev(()=>Native.receive('system',{...Native.last('system'),awake:true,lid:false,hasLid:false}));is(await text('.awake .sub span'),'On','no word of a lid on a Mac without one');

await fresh();
/* Bluetooth */
await tab('switches');await p.click('.opener[aria-label="Bluetooth devices"]');await w(900);const pods='.bt .jelly input[aria-label="AirPods Pro volume"]';
await drag(pods,.4,.8);const at=+await p.locator(pods).inputValue();await w(700);const still=+await p.locator(pods).inputValue();await p.mouse.up();await w(700);is([still,+await p.locator(pods).inputValue()],[at,at],'a slider held still stays under the finger, and after it');
const dev=o=>ev(o=>Native.receive('bluetooth',{...Native.last('bluetooth'),devices:Native.last('bluetooth').devices.map(d=>d.name==='AirPods Pro'||d.name==='Sam Pods'?{...d,...o}:d)}),o);
await dev({name:'Sam Pods',kind:'speaker'});is(await ev(()=>{const c=[...document.querySelectorAll('.bt .card')].find(c=>c.textContent.includes('Sam Pods'));return c&&[c.getAttribute('aria-label'),c.querySelector('.cut-off').getAttribute('aria-label'),c.querySelector('input').getAttribute('aria-label'),c.querySelector('.src path').getAttribute('d')===Notch.outputIcon('speaker')]}),['Sam Pods','Disconnect Sam Pods','Sam Pods volume',true],'a renamed device gets its new name and icon');
await p.focus('.cut-off[aria-label="Disconnect Magic Mouse"]');await p.keyboard.press('Enter');await w(1200);is(await focus(),'Connect Magic Mouse','focus follows a disconnected device');
/* Bluetooth and Wi-Fi: an old wait does not judge a new attempt. */
const oops=()=>ev(()=>new Promise(r=>{const e=document.querySelector('.oops'),t0=Date.now(),t=setInterval(()=>{if(e.classList.contains('on')||Date.now()-t0>1100){clearInterval(t);r(e.classList.contains('on')?e.textContent:'')}},10)}));
const early=()=>ev(()=>document.querySelector('.oops').classList.contains('on'));await quick();await ev(()=>document.querySelector('.oops').classList.remove('on'));
const bose=on=>ev(on=>Native.receive('bluetooth',{...Native.last('bluetooth'),devices:Native.last('bluetooth').devices.map(d=>d.name.startsWith('Bose')?{...d,connected:on}:d)}),on);
await ev(()=>{const m=window.__mock;window.__mock=async(n,a)=>/connect|join|scan/.test(n)?null:m(n,a)});const press=s=>ev(s=>document.querySelector(s).click(),s);
await press('.join[aria-label="Connect Bose QuietComfort"]');await bose(true);await w(650);await bose(false);await w(20);await press('.join[aria-label="Connect Bose QuietComfort"]');await w(400);is([await early(),await oops()],[false,'Bose QuietComfort did not connect.'],'a second connect gets its own time, and says when it fails');
/* Wi-Fi */
await p.keyboard.press('Escape');await w(300);await p.click('.opener[aria-label="Wi-Fi networks"]');await w(700);
const net=(l,used='Home')=>ev(([l,used])=>Native.receive('wifi',{on:true,status:'ok',networks:[used,...l.filter(n=>n!==used)].map(n=>({id:n,name:n,note:'',bars:2,mbps:0,known:n.length>1,used:n===used,secure:true}))}),[l,used]);
await net(['A','B','C']);await p.focus('.join[aria-label="Join C"]');await net(['C','A','B']);is(await focus(),'Join C','focus stays when networks change order');
await net(['Home','Work']);await w(100);await ev(()=>document.querySelector('.oops').classList.remove('on'));const use=n=>press(`.net .card[aria-label="${n}"] .src`);
await use('Work');await net(['Home','Work'],'Work');await w(300);await use('Home');await net(['Home','Work'],'Home');await w(200);await use('Work');await w(500);is([await early(),await oops()],[false,'Work did not connect.'],'a second join gets its own time, and says when it fails');

await fresh();
/* pop-ups, and sliders after the screen or the graphics changed */
await w(3000);const state=()=>ev(()=>document.querySelector('#notch').dataset.state),level=async trusted=>{await ev(t=>{Native.receive('keys',{on:true,trusted:t});Notch.set('volume',Notch.get('volume')+3)},trusted);await w(100);return state()};
is([await level(false)==='hud',await level(true)],[false,'hud'],'a volume pop-up only when the keys are ours');await w(1800);
const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setDeviceMetricsOverride',{width:780,height:470,deviceScaleFactor:2,mobile:false});await tab('volume');say(await ev(()=>{const c=document.querySelector('.t-volume .jelly canvas');return Math.abs(c.width-c.clientWidth*2)<2}),'sliders are redrawn for a sharper screen');await ev(()=>Notch.close());
await ev(()=>gls.forEach(g=>g.getExtension('WEBGL_lose_context').loseContext()));await w(200);const bar=kind=>ev(async kind=>{Native.receive('keypress',{kind});await new Promise(r=>setTimeout(r,100));return getComputedStyle(document.querySelector('#hud .hd-rail')).display},kind);
is([await bar('volume'),await bar('brightness')],['block','block'],'pop-ups keep a bar without graphics');
// only the slider you see takes a press: the ends of its tall thumb once lay over Home's pause button and the tab row
for(const id of['home','volume','brightness']){await fresh();await tab(id);is(await ev(id=>[...document.querySelectorAll(`.t-${id} .jelly`)].map(j=>{const i=j.querySelector('input'),b=i.getBoundingClientRect(),x=b.x+b.width/2,at=y=>document.elementFromPoint(x,y)===i;return[at(b.bottom-b.height/2),at(b.top-4),at(b.bottom+4)]}),id),Array(id==='volume'?1:2).fill([true,false,false]),`on ${id} only the slider itself takes a press`)}
await fresh();await tab('home');{const r=await p.locator('.t-home .pp').boundingBox(),was=await ev(()=>[Notch.get('volume'),Notch.get('playing')]);await p.mouse.click(r.x+r.width/2,r.y+r.height-4);await w(300);is(await ev(()=>[Notch.get('volume'),Notch.get('playing')]),[was[0],!was[1]],'the lower edge of pause pauses and leaves the volume alone')}
{await drag('.t-home .jelly input[aria-label=Volume]',.3,.8);const r=await p.locator('.t-home .jelly input[aria-label=Volume]').boundingBox();const v=await ev(()=>Notch.get('volume'));await p.mouse.move(r.x+r.width*.3,r.y-60);await w(100);const u=await ev(()=>Notch.get('volume'));await p.mouse.up();say(u<v-20,'a drag that began on the slider goes on outside it',[v,u])}
// the strip: whole at every value, one colour of its own, and calm after the wildest pull
await fresh();await tab('volume');{const look=v=>ev(async v=>{Notch.set('volume',v);await new Promise(r=>setTimeout(r,2600));const c=document.querySelector('.t-volume .jelly canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,box=c.getBoundingClientRect(),k=c.width/box.width;let top=0;for(let i=3;i<d.length;i+=4)if(d[i]>200){top=(i-3)/4/c.width|0;break}
 const u=c.width/(JELLY.W+2*JELLY.PAD),x=Math.round((JELLY.PAD+(jellyTip(v)-153)/JELLY.K+3)*u),y=Math.round((JELLY.UP+JELLY.T/2)*u),q=(y*c.width+x)*4;return{room:box.y+top/k-c.closest('.tool').getBoundingClientRect().y,grip:[...d.slice(q,q+4)],text:document.querySelector('.t-volume .jelly [data-n]').textContent}},v);
 const at=[];for(const v of[0,50,100])at.push(await look(v));say(at.every(a=>a.room>=0),'the fold of the slider is never cut off by its page',at.map(a=>a.room));is(at.map(a=>a.text),['0%','50%','100%'],'the number in the slot follows');
 say(at.every(a=>a.grip[3]===255&&a.grip.every((c,i)=>Math.abs(c-at[1].grip[i])<=12)),'the grip keeps one colour at every value',at.map(a=>a.grip))}
is(await ev(()=>{const r=makeRubber(JELLY.LOW),far=()=>Math.max(...r.y);let top=0,ok=true,tip=JELLY.LOW;const go=to=>r.step(tip+=(to-tip)*(1-Math.exp(-1/2400/.016)));/* as under a finger */for(let s=0;s<12;s++)for(let i=0;i<600;i++){go(s%2?JELLY.LOW:JELLY.HIGH);if(i%30===0){ok&&=isFinite(far());top=Math.max(top,far())}}for(let i=0;i<7200;i++)go(JELLY.LOW);const q=makeRubber(JELLY.LOW);q.rest(JELLY.LOW);return[ok,top<230,Math.abs(far()-Math.max(...q.y))<1]}),[true,true,true],'wild pulls stay in bounds and settle back');
await tab('home');say(await ev(()=>[...document.querySelectorAll('.t-home .jelly svg')].every(s=>[...s.querySelectorAll('rect')].filter(r=>!r.closest('clipPath,defs')).every(r=>r.checkVisibility()))),'the slot shows where the number is hidden');
await end(bad);
