// node test/tools.mjs : clock, calendar, to-dos, weather and shelf keep what a person set, also after a stray click, a refusal or midnight
import {base,b,mocks,end} from './setup.mjs';let bad=0;
const say=(ok,s,got)=>{console.log(ok?'ok  ':'FAIL',s,ok?'':JSON.stringify(got));if(!ok)bad=1},same=(got,want,s)=>say(JSON.stringify(got)===JSON.stringify(want),s,got);
// one page per check; `sent` holds every command, `extra` runs before the page does
const page=async(tool,{time='2026-05-15T10:00:00-04:00',extra='',...o}={})=>{const c=await b.newContext({viewport:{width:780,height:470},timezoneId:'America/New_York',locale:'en-US',...o}),p=await c.newPage();
 p.on('pageerror',e=>say(false,`${tool}: ${e.message}`));await p.clock.install({time:new Date(time)});
 await p.addInitScript({content:mocks+`\n;window.sent=[];{const m=__mock;window.__mock=(n,a)=>{sent.push([n,JSON.parse(JSON.stringify(a))]);return m(n,a)}}\n${extra}`});
 await p.goto(base);await p.waitForTimeout(400);if(tool){await p.evaluate(t=>Notch.open(t),tool);await p.waitForTimeout(900)}return p};
const done=p=>p.context().close(),wait=(p,ms)=>p.waitForTimeout(ms),texts=(p,s)=>p.locator(s).allTextContents();
const run=(ms=15e5)=>`Notch.patch('timer',{running:true,mode:'Timer',dur:${ms/1e3},left:${ms/1e3},end:Date.now()+${ms}})`,fire=k=>`Native.receive('clock.fired',{kind:'${k}',name:'Wake up',at:Date.now()})`;
const wake={at:600,name:'Wake up',on:true};

{const p=await page('timer'),box=await p.locator('.t-timer canvas').boundingBox(),at=(x,y)=>[box.x+box.width*x/420,box.y+box.height*y/236],timer=()=>p.evaluate(()=>Notch.get('timer'));
 await p.evaluate(run(18e5));await wait(p,900);// 30 minutes: the sun is at the top
 await p.mouse.click(...at(210,120));await p.mouse.click(...at(20,220));say((await timer()).running,'a click beside the sun leaves a running timer alone',await timer());
 await p.mouse.move(...at(210,30));await p.mouse.down();await p.mouse.move(...at(212,30));await p.mouse.up();say((await timer()).running,'a shaky click on the sun does too',await timer());
 await p.mouse.move(...at(210,30));await p.mouse.down();await p.mouse.move(...at(350,60),{steps:5});await p.mouse.up();const t=await timer();say(!t.running&&t.dur>1800,'dragging the sun still sets it',t);
 await p.evaluate(run()+';0');await p.evaluate(()=>Notch.close());await wait(p,300);
 same(await p.evaluate(()=>document.getAnimations().filter(a=>a.animationName==='tm-led').length),0,'the running dot rests while the notch is closed');await done(p)}

{const p=await page('timer',{extra:`__saved.alarms='${JSON.stringify([wake])}';`}),alarms=()=>p.evaluate(()=>Notch.get('alarms').length);
 same(await p.evaluate(()=>sent.find(c=>c[0]==='clock.sync')[1].alarms.length),1,'the first sync already holds the alarms');
 await p.evaluate(fire('alarm'));await wait(p,100);await p.locator('.t-timer .go').dblclick();same(await alarms(),1,'a double click on Stop keeps the alarm');
 await wait(p,700);await p.locator('.t-timer .go').click();same(await alarms(),0,'a later click removes it');
 await p.locator('.t-timer .seg button').nth(2).click();await p.locator('.t-timer .go').click();await wait(p,1300);
 same(await p.locator('.t-timer canvas').getAttribute('aria-label'),'Stopwatch 00:01','the stopwatch can be read aloud');await done(p)}

{const p=await page('home'),state=()=>p.evaluate(()=>[Notch.get('ringing'),Notch.get('timer').running]);
 same((await state())[0],'','nothing rings at first');await p.evaluate(run(6e4)+`;Notch.patch('timer',{end:Date.now()})`);await wait(p,150);
 same(await state(),['timer',false],'Home hears that the timer rings');await p.evaluate(()=>{Notch.clock.toggle();Notch.clock.toggle()});same(await state(),['',false],'Stop on Home starts no break');
 await wait(p,700);await p.evaluate(()=>Notch.clock.toggle());same(await state(),['',true],'the next press does');
 await p.evaluate(()=>Notch.close());await p.evaluate(fire('alarm')+`;${fire('timer').replace('Date.now()',"Notch.get('timer').end")}`);same(await state(),['alarm',false],'a timer that ends leaves a ringing alarm alone');await done(p)}

const cal='.t-calendar ',head=p=>p.evaluate(()=>[document.querySelector('.t-calendar .day .top b').textContent,document.querySelector('.t-calendar .day .top span').textContent]);
const write=async(p,title,date)=>{await p.click(cal+'.add');await p.fill(cal+'[name=title]',title);if(date)await p.fill(cal+'[name=date]',date);await p.click(cal+'.sheet .btn.main')};
{const p=await page('calendar',{extra:`{const h=__mock;window.__mock=async(n,a)=>n==='calendar.save'&&a.date>'2027-06'?(sent.push([n,a]),'far'):h(n,a)}`});
 await write(p,'Passport expires','2027-09-01');await wait(p,300);same(await texts(p,cal+'ul li .name'),[],'an event past the shown year leaves no phantom');
 await p.click(cal+'.now');await write(p,'fail','2026-05-20');await wait(p,300);
 same([await p.locator('.t-calendar.editing').count(),await p.inputValue(cal+'[name=title]'),await p.inputValue(cal+'[name=date]'),await p.textContent(cal+'.err')],[1,'fail','2026-05-20','That calendar can only be read'],'a refused event comes back to the sheet');
 await p.evaluate(()=>document.querySelector('.t-calendar .cancel').click());await p.click(cal+'.now');await wait(p,500);
 const first=()=>texts(p,cal+'.names span').then(l=>l[0]),was=await first();await p.evaluate(()=>Native.receive('calendar',{...Native.last('calendar'),weekStart:1}));
 same([was,await first(),await p.locator(cal+'.pane:last-child [data-date]').first().getAttribute('data-date')],['Sun','Mon','2026-04-27'],'the week starts where the Mac says');await done(p)}
{const p=await page('calendar'),r=await p.locator(cal+'[data-date="2026-04-30"]').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
 await p.mouse.click(x,y);await wait(p,200);await p.mouse.down({clickCount:2});await p.mouse.up({clickCount:2});await wait(p,100);
 same([await p.locator('.t-calendar.editing').count(),await p.inputValue(cal+'[name=date]')],[1,'2026-04-30'],'a double click on a grey day adds to that day');await done(p)}
{const late='2026-05-15T23:58:00-04:00',p=await page('calendar',{time:late});await p.click(cal+'.add');await p.clock.fastForward(18e4);await wait(p,300);await p.click(cal+'.cancel');
 same(await head(p),['Friday','May 15'],'after midnight yesterday is not headed Today');await done(p)}
{const p=await page('calendar',{locale:'fa-IR'}),want=new Intl.DateTimeFormat('fa-IR',{calendar:'gregory',month:'long'}).format(new Date(2026,4,15));
 say((await p.textContent(cal+'.page .print')).endsWith(want),'the torn page names the month its day belongs to',await p.textContent(cal+'.page .print'));await done(p)}

{const p=await page('todo',{extra:`Mock.want('reminders');`});await wait(p,800);await p.locator('.t-todo li .del').first().click();await p.evaluate(()=>Notch.open('home'));await wait(p,100);
 same(await p.evaluate(()=>sent.filter(c=>c[0]==='reminders.remove').length),1,'leaving To-dos settles a deletion');await done(p)}

{const p=await page('weather',{time:'2026-10-29T07:30:00Z'}),cmds=()=>p.evaluate(()=>sent.filter(c=>/^weather\.(add|remove|here)/.test(c[0])));
 await p.locator('.t-weather .tabs button').nth(2).click();same(await texts(p,'.t-weather .city.on .day:not(i)'),['Today','Fri','Sat','Sun','Mon'],'day names step over a clock change');
 await p.click('.t-weather .add');await p.fill('.t-weather .find input','Kathmandu');await p.keyboard.press('Enter');same(await cmds(),[],'Enter before the results does nothing');
 await wait(p,500);await p.keyboard.press('Enter');await wait(p,100);same(await cmds(),[['weather.add',{id:'6'}]],'Enter on a result adds it');await done(p)}

{const p=await page('shelf');await p.evaluate(()=>Native.receive('shelf',{files:['דוח שנתי 2026.pdf','Cafe\u0301.pages','Tax return 2026.pdf'].map((name,i)=>({id:'s'+i,name,kind:'pdf',size:9,thumb:null}))}));
 same(await p.evaluate(()=>[...document.querySelectorAll('.t-shelf li:not([inert]) .name')].map(n=>[...n.children].map(s=>s.textContent))),[['דוח שנתי 2026.pdf',''],['Caf','e\u0301.pages'],['Tax return 2','026.pdf']],'file names are not cut inside a letter or a right-to-left word');await done(p)}
{const p=await page('shelf'),focus=()=>p.evaluate(()=>document.activeElement.title||document.activeElement.className);await p.locator('.t-shelf li .x').first().focus();await p.keyboard.press('Enter');await wait(p,900);same(await focus(),'btn undo','removing a file by keyboard goes to Undo');
 await p.locator('.t-shelf li').last().focus();await p.keyboard.press('Enter');await wait(p,150);same(await focus(),'Tax 2026','an error leaves the focus on its card');await done(p)}
// A part's plain class name must not restyle something inside a tool: the guide's .tip once blew up the point on the System graph.
{const p=await page('stats');same(await p.evaluate(()=>{const n=document.querySelector('.t-stats .tip'),dot=getComputedStyle(n,'::after');return [n.offsetWidth,n.offsetHeight,dot.width]}),[0,0,'8px'],'the point on the graph keeps its size');await done(p)}
{const p=await page('stats',{extra:`Mock.handle('stats.watch',({on})=>on?Array.from({length:34},(_,i)=>({cpu:i*2,gpu:null,ram:70,mem:{apps:9,system:3,total:24}})):null);`});
 same(await p.evaluate(()=>{const c=document.querySelector('.t-stats canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,has=x=>{for(let y=0;y<c.height;y++)if(d[(y*c.width+x)*4+3])return true;return false};
  return [has(Math.round(c.width*.1)),has(Math.round(c.width*.9)),document.querySelector('.t-stats .mem .dim').textContent,document.querySelector('.t-stats .net b').textContent]}),[true,true,'12.0 of 24 GB','–'],'the graph is full as soon as the tab opens');await done(p)}
for(const status of ['ask','denied']){const p=await page('calendar',{extra:`Mock.want('calendar-${status}');`}),free=()=>texts(p,cal+'.free b').then(l=>l[0]);
 same(await free(),'No calendar access',`a calendar it may not read (${status}) is not called empty`);
 await p.click(cal+'.free');same(await p.evaluate(()=>sent.filter(c=>c[0]==='calendar.allow').length),1,'and a press there asks for access');await wait(p,900);
 await p.evaluate(()=>Native.receive('calendar',{status:'ok',events:[],weekStart:0}));await wait(p,100);same(await free(),'Nothing planned','with access an empty day is');await done(p)}
{const p=await page('');same(await p.evaluate(async()=>{const run=async r=>{let n=0;const stop=Notch.frame(()=>(n++,r));await new Promise(d=>setTimeout(d,1000));stop();return n>20};let ends=0;
  const a=await run('slow'),b=await run(true);Notch.frame(()=>(ends++,false));await new Promise(d=>setTimeout(d,200));return[a,b,ends]}),[true,true,1],'slow jobs keep running, and a finished one stops');await done(p)}
{const p=await page('stats',{extra:`Mock.handle('stats.watch',()=>null);`});same(await p.evaluate(async()=>{let lo=0,hi=0,on=true;const hand=document.querySelector('.t-stats .hand'),look=()=>{const d=+(hand.style.transform.match(/rotate\((.*)deg/)?.[1]??-135);lo=Math.min(lo,d);hi=Math.max(hi,d);if(on)requestAnimationFrame(look)};look();
  for(const cpu of[100,0,100,0]){Native.receive('stats',{cpu,gpu:null,ram:50,mem:{apps:4,system:4,total:16},down:0,up:0,procs:[]});await new Promise(d=>setTimeout(d,1000))}on=false;return[lo>=-135,hi<=135,hi>130]}),[true,true,true],'the needle stays on its scale when the load jumps');await done(p)}
await end(bad);
