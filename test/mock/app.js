{let app={version:'1.0.0',commit:'3f2a91c',login:false,update:null,permissions:{accessibility:'ask',automation:'ask',location:'ok',calendar:'ok',reminders:'denied',bluetooth:'ok',notifications:'ask',admin:'ask'}};
const put=o=>Native.receive('app',app={...app,...o});
Mock.start(()=>put({}));Mock.admin=v=>put({permissions:{...app.permissions,admin:v}});
Mock.handle('app.login',a=>put({login:a.on}));
Mock.handle('app.checkUpdate',()=>new Promise(r=>setTimeout(()=>r(null),300)));
for(const n of['app.update','app.quit','app.settings','app.url','app.haptic','app.copy'])Mock.handle(n,()=>null);
Mock.variant('update',()=>put({login:true,update:{version:'b81c0de'}}));
// a new install: nothing asked yet, so the first opening shows the one button
Mock.variant('fresh',()=>put({permissions:{accessibility:'ask',automation:'ask',location:'ask',calendar:'ask',reminders:'ask',bluetooth:'ask',notifications:'ask',admin:'ask'}}));
Mock.variant('login-refused',()=>Mock.handle('app.login',()=>{throw new Error('Turn on The Notch in the Login Items list.')}));
}
