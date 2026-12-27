{
const net=(name,note,bars,mbps,known,used)=>({id:name,name,note,bars,mbps,known,used,secure:note!=='Open network'});
const nets=[net('Harbour 5G','5 GHz',3,866,true,true),net('Harbour 2.4G','2.4 GHz',3,0,true,false),net('Maya’s iPhone','Personal hotspot',2,0,true,false),net('Corner Cafe','Open network',2,0,false,false),net('Studio Guest','5 GHz',1,0,false,false),net('Library Staff','6 GHz',1,0,false,false)];
let s={on:true,status:'ok',networks:nets},before='Harbour 5G';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Like the Mac: a snapshot after every change, no names without permission, the one in use first.
const emit=()=>{const l=s.status==='ok'?[...s.networks].sort((a,b)=>b.used-a.used||b.known-a.known||b.bars-a.bars):[];
 Native.receive('wifi',{on:s.on,status:s.status,current:l.find(n=>n.used)?.id??null,networks:l})};
const use=id=>s.networks=s.networks.map(n=>({...n,used:n.id===id,known:n.known||n.id===id,mbps:n.id===id?433:0}));
Mock.start(emit);
Mock.handle('wifi.power',async({on})=>{await wait(200);if(!on)before=s.networks.find(n=>n.used)?.id;s.on=on;use(on?before:null);emit()});
Mock.handle('wifi.allow',async()=>{await wait(300);s.status='ok';emit()});
Mock.handle('wifi.scan',async()=>{await wait(800);emit()});
// any password works except "wrong"; Library Staff is a company network
Mock.handle('wifi.join',async({id,password})=>{const n=s.networks.find(n=>n.id===id);
 if(!n)throw new Error(`${id} is out of range.`);
 if(id==='Library Staff')throw new Error('Library Staff is a company network. Join it in System Settings.');
 if(n.secure&&!password&&(!n.known||n.ask))throw new Error('password');
 await wait(1200);if(password==='wrong')throw new Error(`That password did not work for ${id}.`);
 n.ask=false;use(id);emit()});
Mock.handle('wifi.forget',async({id})=>{await wait(200);s.networks=s.networks.map(n=>n.id===id?{...n,known:false,used:false,mbps:0}:n);emit()});
Mock.variant('wifi-ask',()=>{s.status='ask';emit()});
Mock.variant('wifi-off',()=>{s.on=false;use(null);emit()});
// not connected, and even the known networks want their password again
Mock.variant('wifi-password',()=>{use(null);s.networks=s.networks.map(n=>({...n,ask:true}));emit()});
}
