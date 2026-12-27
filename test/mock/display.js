{
 const level={brightness:62,keylight:35},tell=()=>Native.receive('display',{...level});
 const set=k=>({value})=>{if(level[k]==null)throw new Error('This Mac cannot change that.');level[k]=value;(Mock.displaySent??=[]).push([k,value]);tell()};
 Mock.handle('display.brightness',set('brightness'));Mock.handle('display.keylight',set('keylight'));Mock.start(tell);
 Mock.variant('no-keylight',()=>{level.keylight=null;tell()});
 Mock.variant('no-screen',()=>{level.brightness=null;tell()});
 Mock.variant('no-levels',()=>{level.brightness=level.keylight=null;tell()});
}
