// node test/page.mjs <tool id|all> [variant] : opens the page with the mocked Mac, reports errors and overflow, saves stills to /tmp/shots-<id>/
import {createRequire} from 'module';import {execSync} from 'child_process';import fs from 'fs';import path from 'path';import http from 'http';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(import.meta.url)(execSync('npm root -g').toString().trim()+'/playwright')}
const root=path.resolve(import.meta.dirname,'..'),[id='all',variant='']=process.argv.slice(2),types={html:'text/html',js:'text/javascript',css:'text/css'};
const srv=http.createServer((q,r)=>{const f=path.join(root,'web',decodeURIComponent(new URL(q.url,'http://x').pathname));if(!f.startsWith(root+'/web/')||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[f.split('.').pop()]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(0);
const base=`http://127.0.0.1:${srv.address().port}/index.html`,b=await pw.chromium.launch(),out=`/tmp/shots-${id}`;fs.mkdirSync(out,{recursive:true});let bad=0;
const mocks=[path.join(root,'test/mock.js'),...fs.readdirSync(path.join(root,'test/mock')).filter(f=>f.endsWith('.js')).map(f=>path.join(root,'test/mock',f))].map(f=>fs.readFileSync(f,'utf8')).join('\n')+`\nMock.want(${JSON.stringify(variant)})`;
await Promise.all(['light','dark'].map(async mode=>{
 const p=await b.newPage({viewport:{width:780,height:470},deviceScaleFactor:1.5,colorScheme:mode}),errs=new Set;p.on('pageerror',e=>errs.add(e.stack.split('\n').slice(0,2).join(' ')));p.on('console',m=>m.type()==='error'&&errs.add(m.text()));
 await p.addInitScript({content:mocks});await p.goto(base);await p.addStyleTag({content:'html{background:#9aa3ad!important}'});await p.waitForTimeout(1200);
 await p.screenshot({path:`${out}/closed-${mode}.png`});
 const ids=id==='all'?await p.evaluate(()=>Notch.tools.map(t=>t.id)):[id];
 let first=1;for(const i of ids){if(!await p.evaluate(i=>Notch.tools.some(t=>t.id===i),i)){if(id!=='all')console.log(`${i} is not a tab: see closed-${mode}.png`);continue}
  await p.evaluate(i=>Notch.open(i),i);await p.waitForTimeout(first?2600:1000);first=0;
  const o=await p.evaluate(i=>{const e=document.querySelector('.t-'+i);return{x:e.scrollWidth-e.clientWidth,y:e.scrollHeight-e.clientHeight,small:[...e.querySelectorAll('button,input,a')].filter(x=>{const q=x.getBoundingClientRect();return q.width&&(q.height<27||q.width<27)}).length}},i);
  console.log(`${mode} ${i}: overflow ${o.x},${o.y}; controls under 28px: ${o.small}`);await p.screenshot({path:`${out}/${i}-${mode}.png`})}
 const missing=await p.evaluate(()=>[...window.__unmocked||[]]);if(missing.length)console.log('not mocked:',missing.join(' '));
 if(errs.size){bad=1;console.log('ERRORS',mode,'\n'+[...errs].join('\n'))}await p.close()}));
await b.close();srv.close();console.log(bad?'failed':'no errors',`\nstills: ${out}/`);process.exit(bad);
