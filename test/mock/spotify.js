{
const art=(a,b)=>`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="${a}" d="M0 0h100v100H0z"/><circle cx="50" cy="46" r="28" fill="${b}"/><path fill="${b}" d="M0 82h100v6H0z"/></svg>`)}`;
const songs=[['Last Tram Home','Juno Marsh',226,'#a52121','#fdc8c8'],['Static Bloom','Soft Arcade',201,'#fdbbbb','#5d1516'],['Glasshouse Weather','Nine Acres',243,'#931f1f','#ea4b4b'],['Slow Ferry','Marlow Tides',187,'#fedbdb','#e74242'],['Paper Lanterns','Coast Radio',214,'#721a1a','#f26060']]
 .map(([title,artist,len,a,b],i)=>({id:'spotify:track:mock'+i,title,artist,album:title,len,art:art(a,b)}));
const none={id:'',title:'',artist:'',album:'',len:0,art:null,pos:0,playing:false};
let s={status:'ok',...none,at:0,shuffle:false,repeat:true,volume:70};
const say=o=>{s={...s,at:Date.now(),...o};Native.receive('spotify',s)};
const now=()=>s.pos+(s.playing?(Date.now()-s.at)/1000:0),go=d=>say({...songs[(songs.findIndex(x=>x.id===s.id)+d+songs.length)%songs.length],pos:0,playing:true});
const h=(n,f)=>Mock.handle('spotify.'+n,async a=>{await new Promise(r=>setTimeout(r,40));f(a)});
h('allow',()=>{say({status:'ok'});go(1)});h('open',()=>say({status:'ask'}));
h('toggle',()=>say({pos:now(),playing:!s.playing}));h('pause',()=>say({pos:now(),playing:false}));
h('play',a=>a.id?say({...songs.find(x=>x.id===a.id),pos:0,playing:true}):s.id?say({pos:now(),playing:true}):go(1));
h('next',()=>go(1));h('prev',()=>go(-1));h('seek',a=>say({pos:a.pos}));
h('shuffle',a=>say({pos:now(),shuffle:a.on}));h('repeat',a=>say({pos:now(),repeat:a.on}));
Mock.start(()=>{songs.forEach(x=>say({...x,pos:0,playing:true}));say({pos:76})});
for(const k of['missing','closed','denied','ask'])Mock.variant('spotify-'+k,()=>say({...none,status:k}));
Mock.variant('spotify-ask-playing',()=>say({status:'ask',art:null}));
Mock.variant('spotify-none',()=>say(none));
Mock.variant('spotify-noart',()=>say({...none,id:'spotify:local:x',title:'A very long recording name that cannot fit in one line',artist:'Somebody with an equally long artist name here',len:4000,pos:3000}));
}
