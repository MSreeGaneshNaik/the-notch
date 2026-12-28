// Stands in for the Mac when the page runs in a plain browser. Areas register in test/mock/*.js.
const Mock=(()=>{const h={},starts=[],variants={};let wanted='';
 window.__saved={hidden:'[]'};window.__dry=false;// something saved: not a first start
 window.__mock=async(name,args)=>{if(name==='ready'){Native.receive('screen',{shape:'notch',width:200,height:34,fps:120,menuBar:38});starts.forEach(f=>f());variants[wanted]?.();return null}
  if(name==='save'||name.startsWith('window.'))return null;
  if(!(name in h)){(window.__unmocked??=new Set).add(name);return null}return h[name](args)};
 return{handle:(n,f)=>h[n]=f,start:f=>starts.push(f),variant:(n,f)=>variants[n]=f,want:v=>wanted=v}})();
