// node test/opening.mjs : Stardust plays once over the closed notch, meets it exactly at both ends, and gives way to a click
import {base,b,mocks,end} from './setup.mjs';let bad=0;
const say=(ok,s)=>{console.log(ok?'ok  ':'FAIL',s);if(!ok)bad=1};
const page=async(intro,shape,o={})=>{const p=await b.newPage({viewport:{width:780,height:470},...o});p.on('pageerror',e=>say(false,e.message));
 await p.addInitScript({content:mocks+`\nwindow.__intro=${intro}`});await p.goto(base);
 await p.addStyleTag({content:'html{background:#9aa3ad!important}#live{display:none}'});if(shape)await p.evaluate(s=>Native.receive('screen',{...Native.last('screen'),shape:s,width:200,height:34}),shape);return p};
const there=p=>p.evaluate(()=>!!document.querySelector('#opening'));
await Promise.all([...['notch','island'].map(async shape=>{const p=await page(true,shape);await p.waitForSelector('#opening',{state:'attached'});say(!await p.evaluate(()=>Native.settled()),shape+': nothing pops up while it plays');
 await p.waitForSelector('#opening',{state:'detached',timeout:60000});say(true,shape+': it ends and is removed');
 // the resting picture against the real shape, each on its own
 const still=async on=>{await p.evaluate(on=>{document.querySelector('#still')?.remove();document.querySelector('#notch').style.visibility=on?'hidden':'';if(!on)return;const c=document.createElement('canvas');c.id='still';c.style.cssText='position:fixed;inset:0;width:100%;height:100%';document.body.append(c);createStardust(c).draw(0,{...Notch.size(),dark:false})},on);
  const src='data:image/png;base64,'+(await p.screenshot()).toString('base64');return src};
 await p.evaluate(()=>{Notch.set('playing',false);Notch.patch('video',{playing:false})});await p.waitForTimeout(900);const real=await still(false),drawn=await still(true);
 const far=await p.evaluate(async l=>{const[a,b]=await Promise.all(l.map(async s=>{const i=new Image;i.src=s;await i.decode();const c=new OffscreenCanvas(780,470).getContext('2d');c.drawImage(i,0,0);return c.getImageData(0,0,780,470).data}));let n=0,m=0;for(let i=0;i<a.length;i+=4){const d=Math.abs(a[i]-b[i]);m=Math.max(m,d);if(d>60)n++}return{n,m}},[real,drawn]);
 say(far.n<=2,`${shape}: rests exactly on the real shape (${far.n} pixels differ, by ${far.m} at most)`);await p.close()}),
(async()=>{const p=await page(true);await p.waitForSelector('#opening',{state:'attached'});await p.click('#hit',{position:{x:170,y:10}});await p.waitForTimeout(600);say(!await there(p)&&await p.evaluate(()=>Notch.isOpen()),'a click opens the notch and ends it');await p.close()})(),
...[['a page that came back after a crash',false],['Reduce Motion',true,{reducedMotion:'reduce'}]].map(async([why,intro,o])=>{const p=await page(intro,null,o);await p.waitForTimeout(1500);say(!await there(p)&&!await p.evaluate(()=>window.__intro),'not shown for '+why);await p.close()})]);
await end(bad);
