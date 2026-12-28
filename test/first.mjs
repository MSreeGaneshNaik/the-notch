// node test/first.mjs : a first start shows seven tabs and the guide, once; everyone else keeps their tabs
import {createRequire} from 'module';import {execSync} from 'child_process';import fs from 'fs';import path from 'path';import http from 'http';
const pw=createRequire(import.meta.url)(execSync('npm root -g').toString().trim()+'/playwright'),root=path.resolve(import.meta.dirname,'..'),types={html:'text/html',js:'text/javascript',css:'text/css'};
const srv=http.createServer((q,r)=>{const f=path.join(root,'web',new URL(q.url,'http://x').pathname);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[f.split('.').pop()]});r.end(fs.readFileSync(f))}).listen(0);
const mocks=['mock.js',...fs.readdirSync(root+'/test/mock').filter(f=>f.endsWith('.js')).map(f=>'mock/'+f)].map(f=>fs.readFileSync(`${root}/test/${f}`,'utf8')).join('\n'),b=await pw.chromium.launch();let bad=0;
const say=(ok,s)=>{console.log(ok?'ok  ':'FAIL',s);if(!ok)bad=1},seven='home volume brightness timer battery switches stats',out='/tmp/shots-first/';fs.mkdirSync(out,{recursive:true});
const page=async(saved,o={})=>{const p=await b.newPage({viewport:{width:780,height:470},deviceScaleFactor:2,...o});p.on('pageerror',e=>say(false,e.message));
 await p.addInitScript({content:mocks+`\nwindow.__saved=${JSON.stringify(saved)}`});await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`);await p.addStyleTag({content:'html{background:#9aa3ad!important}'});await p.waitForTimeout(500);return p};
const tabs=p=>p.evaluate(()=>Notch.tools.filter(t=>!t.tab.hidden).map(t=>t.id).join(' ')),sees=(p,s)=>p.locator(s).isVisible(),open=async p=>{await p.evaluate(()=>Notch.open());await p.waitForTimeout(1300)};
await Promise.all([
...['light','dark'].map(async colorScheme=>{const p=await page({},{colorScheme}),shot=n=>p.screenshot({path:`${out}${n}-${colorScheme}.png`});
 say(await tabs(p)===seven,'a first start shows the seven tabs');
 await p.waitForFunction(()=>document.querySelector('#hud').textContent.includes('Click the notch'),null,{timeout:8000});await p.waitForTimeout(900);await shot('1-closed');
 await open(p);say(await sees(p,'.tip'),'the guide points at the gear');await shot('2-gear');
 await p.click('.gear');await p.waitForTimeout(1100);say(await sees(p,'.teach')&&!await sees(p,'.tip'),'and explains the switches');await shot('3-switches');
 await p.click('.pick .rows [aria-checked=false]');say((await tabs(p)).split(' ').length===8,'a tool can be added right there');
 await p.click('.teach .btn');await p.waitForTimeout(500);say(!await sees(p,'.teach'),'its button ends it');await shot('4-after');
 await p.evaluate(()=>Notch.close());await open(p);say(!await sees(p,'.tip'),'and it does not come back');await p.close()}),
(async()=>{const p=await page({});await open(p);await p.evaluate(()=>Notch.open('volume'));await p.waitForTimeout(300);say(!await sees(p,'.tip'),'only Home shows it');await p.evaluate(()=>Notch.open('home'));await p.waitForTimeout(600);await p.click('.tip .skip');say(!await sees(p,'.tip')&&await p.evaluate(()=>Native.load('guide'))===false,'Not now ends it');await p.close()})(),
(async()=>{const p=await page({timer:'{}',todo:'[1]',welcomed:'true'});await p.evaluate(()=>{window.saves={};const m=window.__mock;window.__mock=async(n,a)=>{if(n==='save'){await new Promise(r=>setTimeout(r,50));saves[a.key]=a.value}if(n==='window.restart')window.restarted={...saves};return m(n,a)}});
 await open(p);await p.click('.gear');await p.click('.turn button:last-child');await p.waitForTimeout(600);await p.screenshot({path:out+'5-replay.png'});await p.click('.replay');await p.waitForFunction(()=>window.restarted);
 const s=await p.evaluate(()=>restarted);say(s.guide==='true'&&JSON.parse(s.hidden).length===8&&!('todo'in s),'Replay start saves the seven tabs and the guide before it restarts, and nothing else');await p.close()})(),
(async()=>{const p=await page({timer:'{}'});say((await tabs(p)).split(' ').length===await p.evaluate(()=>Notch.tools.length),'someone who updates keeps every tab');await open(p);say(!await sees(p,'.tip'),'and gets no guide');await p.close()})()]);
await b.close();srv.close();process.exit(bad);
