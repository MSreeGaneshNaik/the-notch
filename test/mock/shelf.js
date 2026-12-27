{
const pic=(w,h)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path fill="#7fb7c9" d="M0 0h${w}v${h}H0z"/><path fill="#2f6b4f" d="M0 ${h}L${w/2} ${h/3}L${w} ${h}z"/></svg>`);
let files=[{id:'a',name:'Harbour trip at sunrise.jpg',kind:'image',size:3400000,thumb:pic(208,138)},{id:'b',name:'Studio lease draft.pdf',kind:'pdf',size:248000,thumb:null},{id:'c',name:'Tax 2026',kind:'folder',size:null,thumb:null}],off=new Set;
const emit=()=>Native.receive('shelf',{files:files.filter(f=>!off.has(f.id))});
let n=0;
Mock.start(emit);
Mock.handle('shelf.add',()=>{files=[...files,{id:'n'+n++,name:'Notes.txt',kind:'text',size:900,thumb:null}];emit();return null});
Mock.handle('shelf.remove',a=>{a.ids.forEach(i=>off.add(i));emit();return null});
Mock.handle('shelf.restore',a=>{a.ids.forEach(i=>off.delete(i));emit();return null});
Mock.handle('shelf.drag',()=>new Promise(r=>setTimeout(r,1500,null)));
Mock.handle('shelf.open',()=>{throw new Error('That file is not there any more.')});
Mock.handle('shelf.reveal',()=>null);
Mock.handle('shelf.airdrop',()=>null);
Mock.variant('shelf-empty',()=>{files=[];emit()});
Mock.variant('shelf-over',()=>Native.receive('drag',{over:true}));
Mock.variant('shelf-many',()=>{files=['image','video','audio','pdf','sheet','slides','archive','code','text','folder'].map((kind,i)=>({id:'k'+i,name:`A ${kind} with a long name.${kind}`,kind,size:kind==='folder'?null:10**i,thumb:kind==='pdf'?pic(142,184):null}));emit()});
}
