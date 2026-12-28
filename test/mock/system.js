// Dark mode, keep awake and Focus.
{let s={dark:matchMedia('(prefers-color-scheme:dark)').matches,awake:false,focus:false,focusStatus:'ok'};
const put=v=>{s={...s,...v};Native.receive('system',{...s})},wait=ms=>new Promise(r=>setTimeout(r,ms));
Mock.start(()=>put({}));
for(const[k,ms]of[['dark',60],['awake',10],['focus',700]])Mock.handle('system.'+k,async({on})=>{await wait(ms);put({[k]:on,...k==='awake'&&{lid:on}});return null});
Mock.handle('system.allow',async()=>{await wait(300);Mock.admin?.('ok');return null});Mock.handle('system.disallow',()=>{Mock.admin?.('ask');return null});
Mock.variant('lid-open',()=>put({awake:true,lid:false}));Mock.variant('lid-closed',()=>put({awake:true,lid:true}));
Mock.handle('system.focusSetup',async()=>{setTimeout(()=>put({focusStatus:'ok'}),1500);return null});
Mock.variant('focus-setup',()=>put({focusStatus:'setup'}));
Mock.variant('focus-fails',()=>Mock.handle('system.focus',async()=>{await wait(300);throw new Error('The shortcut “Notch Focus On” did not run.')}));}
