// node test/film.mjs [wide|phone] [out dir] : films the real page with the mocked Mac for the README, one exact frame at a time.
// The page's clock is replaced, so every frame is 1/60 s apart however long it takes to draw. FROM and TO (seconds) film a part, STILLS=1 one frame in 30.
// Then: ffmpeg -framerate 60 -i /tmp/film-wide/%05d.jpg -c:v libx264 -crf 19 -pix_fmt yuv420p -movflags +faststart assets/demo.mp4, and test/film-webp.py for the README's own copy
import {createRequire} from 'module';import {execSync} from 'child_process';import fs from 'fs';import path from 'path';import http from 'http';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(import.meta.url)(execSync('npm root -g').toString().trim()+'/playwright')}
const root=path.resolve(import.meta.dirname,'..'),[shape='wide',out='/tmp/film-'+shape]=process.argv.slice(2),phone=shape==='phone';
const from=+(process.env.FROM||0)*60,to=+(process.env.TO||1e4)*60,every=process.env.STILLS?30:1;fs.mkdirSync(out,{recursive:true});
const [W,H]=phone?[720,720]:[1024,576],scale=phone?1.5:1.875,EDGE=10;

/* the page's own time: nothing in it moves until __step */
const clock=()=>{const start=Date.UTC(2026,11,28,4,49,0),R=Date,sleep=setTimeout;let t=0,n=0;const timers=new Map,raf=new Map,seen=new WeakMap;
 const later=(f,ms,every,a)=>(timers.set(++n,{f,at:t+Math.max(1,+ms||0),every:every&&Math.max(4,+ms||0),a}),n);
 window.setTimeout=(f,ms,...a)=>later(f,ms,0,a);window.setInterval=(f,ms,...a)=>later(f,ms,1,a);window.clearTimeout=window.clearInterval=i=>timers.delete(i);
 window.requestAnimationFrame=f=>(raf.set(++n,f),n);window.cancelAnimationFrame=i=>raf.delete(i);performance.now=()=>t;
 window.Date=class extends R{constructor(...a){a.length?super(...a):super(start+t)}static now(){return start+t}};
 let seed=7;Math.random=()=>((seed=Math.imul(seed^seed>>>15,2246822519)+0x6D2B79F5|0)>>>0)/4294967296;
 const calm=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(o){calm.call(this,{...o,behavior:'auto'})};
 window.__step=async dt=>{const end=t+dt;
  for(;;){const [i,o]=[...timers].filter(([,o])=>o.at<=end).sort((a,b)=>a[1].at-b[1].at)[0]||[];if(!o)break;t=Math.max(t,o.at);if(o.every)o.at+=o.every;else timers.delete(i);o.f(...o.a);for(let k=0;k<6;k++)await null}
  t=end;const now=[...raf.values()];raf.clear();for(const f of now)f(t);for(let k=0;k<6;k++)await null;
  for(const a of document.getAnimations()){if(a.playState!=='running')continue;const was=seen.get(a),at=was===undefined?0:was+dt,over=a.effect.getComputedTiming().endTime;
   if(was===undefined)a.playbackRate=0;seen.set(a,at);if(at>=over){a.playbackRate=1;a.finish()}else a.currentTime=at}
  await new Promise(r=>sleep(r,0))}};

/* the desktop inside the screen */
const hills=(c,o='')=>`<svg class="${o}" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMax slice"><path fill="${c[0]}" d="M0 0h1000v560H0z"/><path fill="${c[1]}" d="M0 250C140 330 230 330 360 235S590 100 720 200s190 130 280 60v300H0z"/><path fill="${c[2]}" d="M0 380c130 60 230 20 350-50s220-60 330 30 220 60 320-20v220H0z"/><path fill="${c[3]}" d="M0 470c150 10 260-60 400-60s260 70 380 60 160-40 220-50v140H0z"/></svg>`;
const desk=`<div id="desk">${hills(['#f87171','#ef4444','#dc2626','#991b1b'])}${hills(['#5f1a1d','#4f1518','#3f1114','#2b0b0d'],'night')}<p><b>Finder</b><span>File</span><span>Edit</span><span>View</span><i>Mon 28 Dec&ensp;10:19</i></p></div>`;
const deskCSS=`#desk,#desk svg{position:absolute;inset:0;width:100%;height:100%}#desk{z-index:-1}.night{opacity:0;transition:opacity .5s}:root[data-mode=dark] .night{opacity:1}
#desk p{position:absolute;inset:0 0 auto;margin:0;height:34px;display:flex;align-items:center;gap:18px;padding:0 18px;color:#fff;font-size:13px}#desk p i{margin-left:auto;font-style:normal}${phone?'#desk span{display:none}':''}`;
const arrow=`<svg width="26" height="34" viewBox="0 0 26 34"><path d="M3 2v24l6-5.500 4 9.500 4.500-2-4-9.200H22z" fill="#000" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`;
const poster='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="208" height="138"><path fill="#fca5a5" d="M0 0h208v138H0z"/><circle cx="140" cy="52" r="24" fill="#fff5f5"/><path fill="#dc2626" d="M0 138V96l58-42 52 44 40-26 58 40v26z"/></svg>');
const icon='data:image/png;base64,'+fs.readFileSync(path.join(root,'assets/icon.png')).toString('base64');
const film=`<!DOCTYPE html><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:#000;font-family:"Inter Display",Inter,sans-serif;-webkit-font-smoothing:antialiased}
#screen{position:absolute;inset:${EDGE}px ${EDGE}px 0;border-radius:18px 18px 0 0;overflow:hidden;background:#dc2626}
iframe{border:0;width:100%;height:100%;display:block;transform-origin:50% 0}
#say{position:absolute;left:0;right:0;bottom:${phone?76:44}px;text-align:center;color:#fff;font-weight:650;font-size:${phone?46:40}px;line-height:1.15;letter-spacing:-.022em;padding:0 ${phone?50:60}px;text-wrap:balance}
#say,#mouse,#file,#end,#first{pointer-events:none}#mouse,#file,#end,#first{position:absolute;left:0;top:0}#mouse svg{display:block;transform-origin:3px 2px;filter:drop-shadow(0 2px 3px #0006)}#mouse{margin:-2px 0 0 -3px}
#file{width:104px;margin:-46px 0 0 -52px;opacity:0;text-align:center;color:#fff;font:600 13px Inter}#file img{width:104px;border-radius:7px;border:3px solid #fff;box-shadow:0 8px 20px #0005;display:block;margin-bottom:5px}
#end{inset:0;background:#7f1d1d;color:#fff5f5;display:grid;place-content:center;justify-items:center;text-align:center;opacity:0}#end img{width:150px}#end b{font-size:62px;letter-spacing:-.03em;font-weight:700;margin-top:14px;line-height:1.1}#end span{font-size:28px;color:#fca5a5;font-weight:500;margin-top:10px}
#first{width:100%;height:100%;opacity:0}</style>
<div id="screen"><iframe src="index.html"></iframe></div><div id="say"></div><div id="file"><img src="${poster}">Poster.jpg</div><div id="mouse">${arrow}</div><div id="end"><img src="${icon}"><b>The Notch</b><span>One line to install. Free for everyone.</span></div><img id="first">`;

const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;if(u==='/film.html'){r.writeHead(200,{'content-type':'text/html'});return r.end(film)}
 const f=path.join(root,'web',decodeURIComponent(u));if(!f.startsWith(root+'/web/')||!fs.existsSync(f)){r.writeHead(404);return r.end()}
 r.writeHead(200,{'content-type':{html:'text/html',js:'text/javascript',css:'text/css'}[f.split('.').pop()]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(0);
const mocks=['mock.js',...fs.readdirSync(path.join(root,'test/mock')).filter(f=>f.endsWith('.js')).map(f=>'mock/'+f)].map(f=>fs.readFileSync(path.join(root,'test',f),'utf8')).join('\n')+`\nMock.want('shelf-empty')`;
const b=await pw.chromium.launch(),c=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:scale,colorScheme:'light',timezoneId:'Asia/Kolkata',locale:'en-US'}),p=await c.newPage();
p.on('pageerror',e=>console.log('ERROR',e.message));
await p.addInitScript({content:`if(self!==top){(${clock})();${mocks};__saved.welcomed='true'}`});
await p.goto(`http://127.0.0.1:${srv.address().port}/film.html`);
const inner=p.frames()[1];await inner.addStyleTag({content:deskCSS});await inner.evaluate(h=>document.body.insertAdjacentHTML('afterbegin',h),desk);
await p.evaluate(()=>document.fonts.ready);

/* the camera, the pointer and the words. Everything eases towards what the script last asked for */
const ease=x=>x<.5?4*x**3:1-(-2*x+2)**3/2,mix=(a,b,k)=>a+(b-a)*k;
let n=0,mouse=[W*.82,H*.78],zoom=1,cam=null,press=0,held=0,words={now:'',next:'',a:0},end=0,file=0,loop=0;
const tick=async()=>{await inner.evaluate(()=>__step(1000/60));
 if(cam){const k=Math.min(1,(n-cam.at)/cam.len);zoom=mix(cam.a,cam.b,ease(k));if(k===1)cam=null}
 press+=(held-press)*.35;if(words.now!==words.next){words.a-=1/9;if(words.a<=0){words.now=words.next;words.a=0}}else words.a=Math.min(1,words.a+1/14);
 await p.evaluate(({mouse,zoom,press,words,end,file,first})=>{const $=s=>document.querySelector(s);$('iframe').style.transform=`scale(${zoom})`;$('#mouse').style.transform=`translate(${mouse[0]}px,${mouse[1]}px)`;$('#mouse svg').style.transform=`scale(${1-press*.16})`;
  const s=$('#say');if(s.textContent!==words.now)s.textContent=words.now;s.style.opacity=words.a;s.style.transform=`translateY(${(1-words.a)**2*12}px)`;$('#end').style.opacity=end;$('#mouse').style.opacity=1-end;
  $('#file').style.transform=`translate(${mouse[0]}px,${mouse[1]}px) scale(${.4+.6*file})`;$('#file').style.opacity=file;$('#first').style.opacity=first},{mouse,zoom,press,words,end,file,first:loop});
 if(n>=from&&n<to&&n%every===0)await p.screenshot({path:`${out}/${String(n/every).padStart(5,'0')}.jpg`,type:'jpeg',quality:96,caret:'initial',animations:'allow'});n++};
const wait=async s=>{for(let i=Math.round(s*60);i>0;i--)await tick()};
const say=s=>words.next=s,look=(z,s=.9)=>cam={a:zoom,b:z,at:n,len:s*60};
// where something in the page is on the film right now; [fx, fy] is a point inside it
const spot=(sel,fx=.5,fy=.5)=>typeof sel!=='string'?sel:p.evaluate(({sel,fx,fy})=>{const f=document.querySelector('iframe'),o=f.getBoundingClientRect(),k=o.width/f.clientWidth,e=f.contentDocument.querySelector(sel);if(!e)throw new Error('nothing at '+sel);const r=e.getBoundingClientRect();return[o.left+(r.left+r.width*fx)*k,o.top+(r.top+r.height*fy)*k]},{sel,fx,fy});
const move=async(sel,s=.7,fx,fy,way=ease)=>{const a=[...mouse],len=Math.round(s*60);for(let i=1;i<=len;i++){const b=await spot(sel,fx,fy),k=way(i/len);mouse=[mix(a[0],b[0],k),mix(a[1],b[1],k)+Math.sin(k*Math.PI)*-10*Math.min(1,Math.hypot(b[0]-a[0],b[1]-a[1])/300)];await p.mouse.move(...mouse);await tick()}};
const down=async()=>{held=1;await p.mouse.down()},up=async()=>{held=0;await p.mouse.up()};
const click=async(sel,s,fx,fy)=>{await move(sel,s,fx,fy);await wait(.06);await down();await wait(.08);await up()};
const tab=(id,s=.55)=>click(`#tabs button[aria-label="${id}"]`,s),desktop=()=>phone?[W*.86,H*.8]:[W*.9,H*.72];

/* the film */
for(let i=0;i<240;i++)await inner.evaluate(()=>__step(1000/60));
await p.waitForTimeout(600);zoom=phone?1.5:1.7;words={now:'Your notch can do more. Click it.',next:'Your notch can do more. Click it.',a:1};
const T=process.env.LOG?s=>console.log((n/60).toFixed(2),s):()=>{};
await tick();await p.evaluate(u=>document.querySelector('#first').src=u,'data:image/jpeg;base64,'+(await p.screenshot({type:'jpeg',quality:96})).toString('base64'));
await wait(.9);
await move('#hit',.9,.62,.17);await wait(.25);
T('open');say('');await down();look(1,.7);await wait(.08);await up();await wait(.4);say('Everything you reach for, in one place');await wait(1.7);
T('volume');say('Volume you can feel');await tab('Volume',.8);look(phone?1:1.06);await wait(.75);
await move('.t-volume .jelly input, .t-volume input[type=range]',.5,.5,.5);await down();
await move('.t-volume input[type=range]',.65,.8,.5);await move('.t-volume input[type=range]',.6,.22,.5);await move('.t-volume input[type=range]',.6,.62,.5);await up();await wait(.35);
say('Pick an output and the sound moves');await click('.t-volume .outs label:nth-of-type(2)',.55);await wait(1.1);
T('switches');say('Dark mode in one flick');look(1);await tab('Switches',.7);await wait(.5);
await click('.t-switches .mode',.6);await wait(1.2);
say('Stays awake, even with the lid closed');await click('.t-switches [aria-label^="Keep awake"], .t-switches .awake',.6);await wait(1.4);
T('clock');say('Drag the sun to set a timer');await tab('Clock',.7);await wait(.6);
// the sun runs on the arch of web/tools/dial.js
const arch=v=>{const a=Math.PI*(1-v/60),c=Math.cos(a);return[(210+Math.sign(c)*Math.abs(c)**.62*176)/420,(190-Math.sin(a)**.62*160)/236]},sun=(a,b,s)=>glide(s,k=>arch(mix(a,b,k)));
const glide=async(s,at)=>{const len=Math.round(s*60);for(let i=1;i<=len;i++){mouse=await spot('.t-timer canvas',...at(ease(i/len)));await p.mouse.move(...mouse);await tick()}};
await move('.t-timer canvas',.6,...arch(25));await down();await sun(25,46,1.1);await sun(46,15,1.2);await up();await wait(.25);
await click('.t-timer .go',.55);await wait(1);
T('close');say('The countdown stays in view');await click(desktop(),.6);look(1.7,1.1);await wait(2.1);
T('shelf');say('Drag files onto it and pick them up later');look(1,1);
for(let i=0;i<16;i++){file=(i+1)/16;await tick()}held=1;
await move('#hit',.8,.5,.2);await inner.evaluate(()=>Native.receive('drag',{over:true}));await wait(.35);
await move('.t-shelf',.7,.3,.42);await wait(.15);held=0;
await inner.evaluate(t=>{Native.receive('drag',{over:false,dropped:true});Native.receive('shelf',{files:[{id:'p',name:'Poster.jpg',kind:'image',size:1900000,thumb:t}]})},poster);
for(let i=0;i<8;i++){file=1-(i+1)/8;await tick()}await wait(1.2);
T('run');say('Fifteen tools, one click away');
for(const[id,s]of[['Spotify',1],['Calendar',1.25],['Battery',.9],['Weather',1],['System',1.5]]){await tab(id,.4);await wait(s)}
T('end');say('');for(let i=0;i<22;i++){end=ease((i+1)/22);await tick()}await wait(2.1);
// back to the first picture, so the loop has no jump
for(let i=0;i<20;i++){loop=ease((i+1)/20);await tick()}
T('END');
await b.close();srv.close();console.log((n/60).toFixed(1),'seconds');
