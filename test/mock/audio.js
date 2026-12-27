{const s={volume:48,muted:false,output:'mac',mic:true,hasMic:true,outputs:[
 {id:'mac',name:'MacBook Pro Speakers',kind:'mac',address:null,level:48,muted:false,canSetLevel:true},
 {id:'A4-C6-F0-11-22-01:output',name:'Headphones',kind:'headphones',address:'a4:c6:f0:11:22:01',level:62,muted:false,canSetLevel:true},
 {id:'2C-41-A1-33-44-02:output',name:'Home speaker',kind:'speaker',address:'2c:41:a1:33:44:02',level:45,muted:false,canSetLevel:true},
 {id:'tv',name:'Studio TV',kind:'display',address:null,level:100,muted:false,canSetLevel:false}]};
const emit=()=>{const o=s.outputs.find(o=>o.id===s.output);s.volume=o?.level??0;s.muted=o?.muted??false;Native.receive('audio',structuredClone(s))};
const change=(id,o)=>{const d=s.outputs.find(d=>d.id===id);if(!d)throw new Error('That sound output is gone.');if(!d.canSetLevel)throw new Error(d.name+' has no volume control.');Object.assign(d,o);setTimeout(emit,20)};
Mock.handle('audio.volume',a=>change(s.output,{level:a.value}));Mock.handle('audio.mute',a=>change(s.output,{muted:a.on}));
Mock.handle('audio.deviceVolume',a=>change(a.id,{level:a.value}));Mock.handle('audio.deviceMute',a=>change(a.id,{muted:a.on}));
Mock.handle('audio.output',a=>{if(window.__stuck)throw new Error('The Mac could not switch to that output.');s.output=a.id;setTimeout(emit,60)});
Mock.handle('audio.mic',a=>{s.mic=a.on;setTimeout(emit,20)});
Mock.start(emit);
Mock.variant('fixed',()=>{s.output='tv';emit()});
Mock.variant('silent',()=>{s.outputs=[];s.output='';s.hasMic=s.mic=false;emit()});
Mock.variant('refused',()=>{window.__stuck=true;setTimeout(()=>Notch.set('output','tv'),1300)})}
