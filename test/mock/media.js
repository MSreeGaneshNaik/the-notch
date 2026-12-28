{
const pic=(a,b,c)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><linearGradient id="g" x2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><path fill="url(#g)" d="M0 0h320v180H0z"/><circle cx="215" cy="70" r="38" fill="${c}"/><path fill="#0006" d="M0 130 90 70l70 60 60-40 100 60v30H0z"/></svg>`);
const tab=(id,title,...c)=>({id:'com.google.Chrome|'+id,title,channel:'',url:'https://www.youtube.com/watch?v='+id,videoId:id,thumb:pic(...c),app:'Chrome'});
const list=[tab('aaaaaaaaaaa','How the notch got its groove','#f0a63f','#f87171','#ffe3a0'),tab('bbbbbbbbbbb','Last tram to the harbour','#e8604c','#2f8c96','#ffeec0'),tab('ccccccccccc','A paper boat in high water','#f3a77f','#2f8287','#fff0c2'),tab('ddddddddddd','Night train','#24606d','#0d2a3d','#ffd98a')];
let m={status:'ok',app:'Chrome',bundle:'com.google.Chrome',isBrowser:true,playing:true,title:list[0].title,channel:'Deep Cuts',len:762,pos:248,at:Date.now(),rate:1,art:list[0].thumb,url:list[0].url,videoId:'aaaaaaaaaaa'};
const media=o=>Native.receive('media',m={...m,...o}),tabs=(status,tabs=[])=>Native.receive('tabs',{status,tabs});
const here=()=>m.playing?m.pos+(Date.now()-m.at)/1000*m.rate:m.pos,play=on=>media({pos:here(),at:Date.now(),playing:on});
Mock.start(()=>{media({at:Date.now()});tabs('ok',list)});
Mock.handle('media.play',()=>play(true));Mock.handle('media.pause',()=>play(false));
Mock.handle('media.seek',a=>media({pos:a.pos,at:Date.now()}));
const go=t=>media({title:t.title,art:t.thumb,url:t.url,videoId:t.videoId,pos:0,at:Date.now()});
const step=d=>go(list[(list.findIndex(t=>t.url===m.url)+d+list.length)%list.length]);
Mock.handle('media.next',()=>step(1));Mock.handle('media.prev',()=>step(-1));
Mock.handle('media.show',()=>null);Mock.handle('media.tabs',()=>tabs('ok',list));
Mock.handle('media.tab',a=>{go(list.find(t=>t.id===a.id))});
const quiet=status=>{m={status,playing:false};Native.receive('media',m)};
Mock.variant('media-none',()=>{quiet('none');tabs('ask')});
Mock.variant('media-unavailable',()=>{quiet('unavailable');tabs('denied')});
Mock.variant('media-notabs',()=>{quiet('none');tabs('ok')});
Mock.variant('media-music',()=>{media({app:'Music',bundle:'com.apple.Music',isBrowser:false,title:'A very long song title that cannot possibly fit on one line',channel:'Coast Radio',len:4214,url:null,videoId:null,playing:false});tabs('none')});
Mock.variant('media-live',()=>{media({title:'Harbour camera, live',len:0,pos:0,art:null,videoId:null});tabs('ok',list.slice(0,1))});
}
