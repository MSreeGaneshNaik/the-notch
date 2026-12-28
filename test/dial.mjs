// node test/dial.mjs : the dial's five characters hold every time, and nothing pushes the sun off its arch
import {base,b,mocks,end} from './setup.mjs';let bad=0;
const say=(ok,s)=>{console.log(ok?'ok  ':'FAIL',s);if(!ok)bad=1},p=await b.newPage({viewport:{width:780,height:470}});p.on('pageerror',e=>say(false,e.message));
await p.addInitScript({content:mocks});
// without WebGL the dial draws its text and sun with plain calls, which a test can read
await p.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,o){return k==='webgl2'?null:get.call(this,k,o)};
 const c=CanvasRenderingContext2D.prototype,{fillText,arc}=c;c.fillText=function(s,...a){if(this.canvas===window.mine)window.said=s;return fillText.call(this,s,...a)};c.arc=function(x,y,...a){if(this.canvas===window.mine)window.sun=[x,y];return arc.call(this,x,y,...a)}});
await p.goto(base);await p.evaluate(()=>{window.mine=document.body.appendChild(document.createElement('canvas'));window.dial=createTimeDial(mine,{mode:'timer',value:25})});
const shows=async(mode,v,want)=>{await p.evaluate(([m,v])=>dial.mode(m,v),[mode,v]);await p.waitForTimeout(500);const got=await p.evaluate(()=>[said,...sun]);say(got[0]===want&&got.slice(1).every(n=>n>=0&&n<=420),`${mode} ${v} shows ${want}, got ${got}`)};
await shows('timer',63,'63:00');await shows('timer',118,'01:58');await shows('timer',40,'40:00');await shows('stopwatch',5999,'99:59');await shows('stopwatch',6104,'01:41');await shows('stopwatch',378000,'99:59');await shows('alarm',1435,'23:55');
const add=(min,running)=>p.evaluate(([min,running])=>{Notch.patch('timer',{running,mode:'Timer',dur:min*60,left:min*60,end:running?Date.now()+min*6e4:0});Notch.clock.add(5);return Math.round(Notch.clock.remain()/60)},[min,running]);
for(const on of [true,false])say(await add(58,on)===60&&await add(20,on)===25,`+5 min stops at 60, ${on?'running':'paused'}`);
await end(bad);
