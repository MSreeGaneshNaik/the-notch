// Paired Bluetooth devices. Audio addresses here are the ones to reuse as `address` in the audio mock.
{let s={on:true,status:'ok',devices:[
 {id:'a4:c6:f0:11:22:01',name:'AirPods Pro',kind:'earbuds',connected:true,battery:{left:82,right:79,case:16}},
 {id:'2c:41:a1:33:44:02',name:'Bose QuietComfort',kind:'headphones',connected:false,battery:{}},
 {id:'f0:99:b6:55:66:03',name:'JBL Flip 6',kind:'speaker',connected:false,battery:{}},
 {id:'d0:c0:50:77:88:04',name:'Magic Keyboard',kind:'keyboard',connected:true,battery:{main:91}},
 {id:'d0:c0:50:99:aa:05',name:'Magic Mouse',kind:'mouse',connected:true,battery:{main:64}}]};
const levels=Object.fromEntries(s.devices.map(d=>[d.id,d.battery]));levels['2c:41:a1:33:44:02']={main:58}; // the speaker never says
const wait=ms=>new Promise(r=>setTimeout(r,ms)),put=v=>{s={...s,...v};Native.receive('bluetooth',structuredClone(s))};
const link=(id,connected)=>put({devices:s.devices.map(d=>d.id===id?{...d,connected,battery:connected?levels[id]:{}}:d)});
Mock.start(()=>put({}));
Mock.handle('bluetooth.allow',async()=>{await wait(300);put({on:true,status:'ok'});return null});
Mock.handle('bluetooth.power',async({on})=>{await wait(300);put({on,devices:on?s.devices:s.devices.map(d=>({...d,connected:false,battery:{}}))});return null});
Mock.handle('bluetooth.connect',async({id})=>{await wait(900);if(!s.on)throw new Error('Turn on Bluetooth first.');link(id,true);return null});
Mock.handle('bluetooth.disconnect',async({id})=>{await wait(300);link(id,false);return null});
Mock.variant('bt-ask',()=>put({on:false,status:'ask',devices:[]}));
Mock.variant('bt-denied',()=>put({on:false,status:'denied',devices:[]}));
Mock.variant('bt-off',()=>put({on:false,devices:s.devices.map(d=>({...d,connected:false,battery:{}}))}));
Mock.variant('bt-empty',()=>put({devices:[]}));}
