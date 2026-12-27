{let b={has:true,level:78,charging:false,plugged:false,full:false,minutes:312,mode:'auto',modes:['low','auto','high'],health:91,cycles:214};
const put=o=>Native.receive('battery',b={...b,...o});
Mock.start(()=>put({}));
// the password dialog takes a moment
Mock.handle('battery.mode',async({mode})=>{await new Promise(r=>setTimeout(r,600));if(window.__cancel)return null;put({mode});return null});
Mock.variant('charging',()=>put({charging:true,plugged:true,level:43,minutes:null}));
Mock.variant('low',()=>put({level:14,minutes:38,mode:'low',modes:['low','auto']}));
Mock.variant('held',()=>put({plugged:true,level:80,minutes:null}));
Mock.variant('mains',()=>{b={has:false,level:100,charging:false,plugged:true,full:false,mode:'auto',modes:['low','auto']};put({})});
const devs=(on,status,devices)=>Native.receive('bluetooth',{on,status,devices}),d=(id,name,kind,battery)=>({id,name,kind,connected:true,battery});
const mixed=[d('1','Magic Mouse','mouse',{main:64}),d('2','AirPods Pro','earbuds',{left:82,right:79,case:16}),d('3','Magic Keyboard with Touch ID','keyboard',{main:91}),d('4','Kitchen speaker','speaker',{}),d('5','Controller','gamepad',{main:33})];
Mock.variant('devices',()=>devs(true,'ok',mixed));
Mock.variant('btoff',()=>devs(false,'ok',[]));
Mock.variant('btask',()=>devs(false,'ask',[]));
Mock.variant('btnone',()=>devs(true,'ok',[mixed[3]]))}
