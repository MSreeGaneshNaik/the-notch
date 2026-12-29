// node test/bugs.mjs : what the second bug hunt found in 1.3.8 stays fixed
import {base,b,mocks,end} from './setup.mjs';let bad=0;
const is=(got,want,s)=>{const ok=JSON.stringify(got)===JSON.stringify(want);console.log(ok?'ok  ':'FAIL',s,ok?'':JSON.stringify(got));if(!ok)bad=1};
const p=await(await b.newContext({viewport:{width:780,height:470},locale:'en-US',timezoneId:'America/New_York'})).newPage();p.on('pageerror',e=>is(e.message,'','no errors'));
const ev=(f,a)=>p.evaluate(f,a),w=ms=>p.waitForTimeout(ms);
const page=async(tool,extra='')=>{await p.addInitScript({content:mocks+`\n;window.calls=[];{const m=__mock;window.__mock=(n,a)=>{calls.push([n,a]);return m(n,a)}}\n${extra}`});await p.goto(base);await w(300);if(tool)await open(tool)},open=async t=>{await ev(t=>Notch.open(t),t);await w(800)};
const sent=n=>ev(n=>calls.filter(c=>c[0]===n).map(c=>c[1]),n),state=()=>ev(()=>document.querySelector('#notch').dataset.state);

/* an alarm that was due while the app was off, told in the page's first moments */
await page('', "addEventListener('load',()=>Native.receive('clock.fired',{kind:'alarm',name:'Wake up',at:Date.now()-18e5}))");is(await ev(()=>Notch.get('ringing')),'alarm','a missed alarm rings with its pop-up');

await page('calc');
const type=async s=>{await p.fill('.t-calc .q',s);await w(500)};
for(const s of['10/3','2000/3','123456789012*7000','-1/3']){await type(s);is(await ev(()=>{const r=document.querySelector('.t-calc b.on').getBoundingClientRect(),c=document.querySelector('.t-calc .copy').getBoundingClientRect();return r.left>=c.right}),true,`${s} shows whole, clear of the copy button`)}
await type('2+3');await p.keyboard.press('Enter');is(await ev(()=>{const d=new DataTransfer;document.querySelector('.t-calc .q').dispatchEvent(new ClipboardEvent('copy',{clipboardData:d,bubbles:true,cancelable:true}));return d.getData('text/plain')}),'5','after = a copy takes the answer');

/* the browser's own menu, with Reload in it, only where there is text */
const menu=s=>ev(s=>document.querySelector(s).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})),s);
is([await menu('.t-calc .q'),await menu('.t-volume .jelly input'),await menu('.t-volume .outs input')],[true,false,false],'a right click offers Reload nowhere');

/* the headphones drop while the slider is held */
await open('volume');{const set=(o,l)=>ev(([o,l])=>{const a=Native.last('audio');Native.receive('audio',{...a,output:o,volume:l,outputs:a.outputs.filter(d=>o!=='mac'||d.kind!=='headphones').map(d=>d.id===o?{...d,level:l}:d)})},[o,l]);
 await set('A4-C6-F0-11-22-01:output',60);await w(500);const r=await p.locator('.t-volume .jelly input').boundingBox(),at=x=>p.mouse.move(r.x+r.width*x,r.y+r.height/2);
 await at(.5);await p.mouse.down();await at(.6);await w(50);await set('mac',20);await ev(()=>calls.length=0);await at(.8);await w(50);await at(.9);await w(50);await p.mouse.up();await w(600);
 is([(await sent('audio.deviceVolume')).filter(a=>a.id==='mac').length,await ev(()=>Notch.get('volume'))],[0,20],'the speakers keep their level when the headphones drop mid-drag')}

/* another video begins during a seek */
await open('youtube');{const r=await p.locator('.t-youtube .seek input').boundingBox(),at=x=>p.mouse.move(r.x+r.width*x,r.y+r.height/2);
 await at(.3);await p.mouse.down();await at(.7);await ev(()=>Native.receive('media',{...Native.last('media'),videoId:'zzz',title:'Next one',pos:0}));await w(50);await p.mouse.up();await w(50);is(await sent('media.seek'),[],'a seek dies with its video');
 is(await ev(()=>{const t=[...document.querySelectorAll('.t-youtube .tile')],l=Native.last('tabs').tabs;Native.receive('tabs',{status:'ok',tabs:[l[2],l[0],{...l[1],title:'New name'}]});const n=[...document.querySelectorAll('.t-youtube .tile')];return[n.length,n[0]===t[2],n[1]===t[0],n[2].title]}),[3,true,true,'New name'],'a tile that stays is the same element')}

/* weather starts at now again, and rests while closed */
await open('weather');await ev(()=>{const i=document.querySelector('.t-weather .city.on input');i.value=5;i.dispatchEvent(new Event('input',{bubbles:true}))});await w(500);await ev(()=>Notch.close());await w(300);
is(await ev(()=>document.getAnimations().filter(a=>a.playState==='running'&&/^wx-/.test(a.animationName)).length),0,'the sky rests while the notch is closed');
await open('weather');is([await ev(()=>document.querySelector('.t-weather .city.on input').value),/there$/.test(await ev(()=>document.querySelector('.t-weather .city.on .clock').textContent))],['0',true],'weather opens on now');

/* a file carried past */
const drag=async o=>{await ev(o=>Native.receive('drag',o),o);await w(100);return(await state())==='open'};
await ev(()=>Notch.close());is([await drag({over:true}),await drag({over:false}),await drag({over:true}),await drag({over:false,dropped:true})],[true,false,true,true],'a drag that leaves closes what it opened, a drop does not');
await open('home');is([await drag({over:true}),await drag({over:false})],[true,true],'nor does one over a notch that was open');

/* calendar */
await open('calendar');{const call=(id,from,to)=>({id,title:id,date:'',allDay:false,from,to,url:'https://x.zoom.us/j/'+id,color:'#f00',calendar:'Work',editable:true});
 await ev(l=>{const now=new Date,hm=m=>{const d=new Date(+now+m*6e4);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};const date=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');const late=now.getHours()*60+now.getMinutes()>1435;
  Native.receive('calendar',{status:'ok',events:late?[{...l[1],date,from:'23:58',to:'23:59'}]:[{...l[0],date,from:'00:00',to:'23:59'},{...l[1],date,from:hm(2),to:'23:59'}]})},[call('room'),call('interview')]);
 is(await ev(()=>document.querySelector('.t-calendar .call').getAttribute('aria-label').split(',')[0]),'Join interview','the interview comes before the open room');
 const v=(n,x)=>ev(([n,x])=>{const i=document.querySelector(`.t-calendar [name=${n}]`);if(x){i.value=x;i.dispatchEvent(new Event('input',{bubbles:true}))}return i.value},[n,x]);
 await p.click('.t-calendar .add');await w(500);await v('from','22:00');await v('to','23:59');await v('from','20:00');is(await v('to'),'22:00','an event that ended at midnight keeps its length');
 await ev(()=>document.querySelector('.t-calendar [name=title]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,bubbles:true})));is(await ev(()=>document.querySelector('.t-calendar').classList.contains('editing')),true,'Escape while composing leaves the sheet open')}

/* clock */
await page('timer');await ev(()=>{const d=new Date;Notch.set('alarms',[{at:d.getHours()*60+d.getMinutes(),name:'Tea',on:true}]);Native.receive('clock.fired',{kind:'alarm',name:'Tea',at:Date.now()})});await w(200);
is(await ev(()=>{const was=Notch.get('ringing');document.querySelector('.t-timer .alarms [role=switch]').click();return[was,Notch.get('ringing')]}),['alarm',''],'switching a ringing alarm off silences it');
is(await ev(()=>[Notch.time(75),Notch.time(36103)]),['1:15','10:01:43'],'long podcasts show hours');
/* a scan can make a call stutter: only the Wi-Fi list asks for one, and only while it shows */
await page('', "{const t=setTimeout;window.setTimeout=(f,ms,...a)=>t(f,ms===20000?300:ms,...a)}");for(const t of['home','volume','switches'])await open(t);const scans=async()=>(await sent('wifi.scan')).length;
is(await scans(),0,'opening the notch does not scan for Wi-Fi');await p.click('.opener[aria-label="Wi-Fi networks"]');await w(1000);is(await scans()>=3,true,'the Wi-Fi list keeps looking');
await ev(()=>Notch.open('home'));let n=await scans();await w(700);is(await scans(),n,'not on another tab');await open('switches');await ev(()=>Notch.close());await w(100);n=await scans();await w(700);is(await scans(),n,'and not when closed');

/* the clock text wakes nobody while the notch is closed */
await page('', "{let t=setInterval,c=clearInterval;window.ticking=new Set;window.setInterval=(f,ms,...a)=>{const i=t(f,ms,...a);if(String(f).includes('#status'))ticking.add(i);return i};window.clearInterval=i=>{ticking.delete(i);c(i)}}");
const idle=await ev(()=>ticking.size);await open('home');const busy=await ev(()=>ticking.size);await ev(()=>Notch.close());is([busy-idle,await ev(()=>ticking.size)-idle],[1,0],'the clock ticks only while open');

/* headphones that are connected, but that macOS does not play to yet */
await page('volume');await ev(()=>{const m=__mock;window.__mock=(n,a)=>{calls.push(['picked '+n,a]);if(n==='audio.output'&&a.id==='pods')return Promise.reject(new Error('AirPods Pro is connected but not ready to play. Put it on or wake it, and the sound moves there.'));return m(n,a)};
 const a=Native.last('audio');window.pods=waiting=>({...a,output:waiting?'mac':'pods',volume:waiting?a.volume:30,outputs:[a.outputs.find(o=>o.id==='mac'),{id:'pods',name:'AirPods Pro',kind:'earbuds',level:waiting?0:30,muted:false,canSetLevel:!waiting,canMute:!waiting,...waiting&&{waiting}}]});Native.receive('audio',pods(true))});await w(300);
const pick=()=>ev(()=>[[...document.querySelectorAll('.t-volume .outs label')].map(l=>l.textContent+(l.className&&' '+l.className)),document.querySelector('.t-volume .outs :checked').value,Notch.get('volume')]);
const vol=(await pick())[2];is((await pick())[0].includes('AirPods Pro waiting'),true,'connected headphones show before macOS plays to them');
await p.click('.t-volume .outs label.waiting');await w(300);is([(await pick()).slice(1),await ev(()=>document.querySelector('.t-volume .note').textContent.includes('not ready'))],[['mac',vol],true],'picking them says why the sound stays');
await ev(()=>Native.receive('audio',pods(false)));await w(900);is(await pick(),[['MacBook Pro Speakers','AirPods Pro'],'pods',30],'once ready, the sound is there');

/* a full screen video, or Spotify itself, takes what is playing off the closed notch; another app in full screen does not */
{const p=await b.newPage({viewport:{width:780,height:470}}),ev=(f,a)=>p.evaluate(f,a),state=()=>ev(()=>document.querySelector('#notch').dataset.state);p.on('pageerror',e=>is(e.message,'','no errors'));await p.addInitScript({content:mocks});await p.goto(base);
 const full=async a=>{await ev(a=>Native.receive('full',a),a);await w(400);return state()},song=(id,playing)=>ev(o=>Native.receive('spotify',{...Native.last('spotify'),status:'ok',title:'T'+o.id,artist:'A',...o}),{id,playing});
 await w(3000);await song('s1',false);await w(2300);
 is([await full([]),await full(['com.google.Chrome']),await full(['com.apple.dt.Xcode']),await full(['com.google.Chrome']),await full([])],['live','closed','live','closed','live'],'a full screen video hides the playing notch until it ends');
 await full(['com.google.Chrome']);await song('s1',true);await w(2300);await song('s2',true);await w(300);is(await state(),'closed','no song pops up over it either');
 await ev(()=>Native.receive('media',{status:'none',playing:false}));await w(2300);is([await full(['com.google.Chrome']),await full(['com.spotify.client'])],['live','closed'],'music from another app stays, Spotify in full screen does not')}

await end(bad);
