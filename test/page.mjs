// node test/page.mjs <tool id|all> [variant] : opens the page with the mocked Mac, reports errors and overflow, saves stills to /tmp/shots-<id>/
import {base,b,mocks,end} from './setup.mjs';import fs from 'fs';
const [id='all',variant='']=process.argv.slice(2),out=`/tmp/shots-${id}`;fs.mkdirSync(out,{recursive:true});let bad=0;
await Promise.all(['light','dark'].map(async mode=>{
 const p=await b.newPage({viewport:{width:780,height:470},deviceScaleFactor:1.5,colorScheme:mode}),errs=new Set;p.on('pageerror',e=>errs.add(e.stack.split('\n').slice(0,2).join(' ')));p.on('console',m=>m.type()==='error'&&errs.add(m.text()));
 await p.addInitScript({content:mocks+`\nMock.want(${JSON.stringify(variant)})`});await p.goto(base);await p.addStyleTag({content:'html{background:#9aa3ad!important}'});await p.waitForTimeout(1200);
 await p.screenshot({path:`${out}/closed-${mode}.png`});
 const ids=id==='all'?await p.evaluate(()=>Notch.tools.map(t=>t.id)):[id];
 let first=1;for(const i of ids){if(!await p.evaluate(i=>Notch.tools.some(t=>t.id===i),i)){if(id!=='all')console.log(`${i} is not a tab: see closed-${mode}.png`);continue}
  await p.evaluate(i=>Notch.open(i),i);await p.waitForTimeout(first?2600:1000);first=0;
  const o=await p.evaluate(i=>{const e=document.querySelector('.t-'+i);return{x:e.scrollWidth-e.clientWidth,y:e.scrollHeight-e.clientHeight,small:[...e.querySelectorAll('button,input,a')].filter(x=>{const q=x.getBoundingClientRect();return q.width&&(q.height<27||q.width<27)}).length}},i);
  console.log(`${mode} ${i}: overflow ${o.x},${o.y}; controls under 28px: ${o.small}`);await p.screenshot({path:`${out}/${i}-${mode}.png`})}
 const missing=await p.evaluate(()=>[...window.__unmocked||[]]);if(missing.length)console.log('not mocked:',missing.join(' '));
 if(errs.size){bad=1;console.log('ERRORS',mode,'\n'+[...errs].join('\n'))}await p.close()}));
console.log(bad?'failed':'no errors',`\nstills: ${out}/`);await end(bad);
