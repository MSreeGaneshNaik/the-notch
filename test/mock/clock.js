// The Mac's half of the clock: fires `clock.fired` when the synced timer or an alarm is due. Variants: ring, late.
{let waits=[];const fire=(kind,name,at)=>Native.receive('clock.fired',{kind,name,at});
Mock.handle('clock.sync',({timer,alarms})=>{waits.forEach(clearTimeout);const now=Date.now();
 waits=alarms.filter(a=>a.on).map(a=>{const d=new Date;d.setHours(0,a.at,0,0);if(d<=now)d.setDate(d.getDate()+1);return setTimeout(fire,d-now,'alarm',a.name,+d)});
 if(timer.running)waits.push(setTimeout(fire,Math.max(0,timer.end-now),'timer',timer.mode,timer.end));return null});
Mock.handle('clock.sound',()=>null);Mock.handle('clock.allow',()=>null);
const three=()=>Notch.set('alarms',[{at:450,name:'Wake up',on:true},{at:780,name:'Lunch',on:false},{at:1320,name:'Wind down',on:true}]);
Mock.variant('ring',()=>{three();setTimeout(()=>fire('alarm','Wake up',Date.now()),1700)});
Mock.variant('late',()=>Notch.patch('timer',{running:true,end:Date.now()-5000}))}
