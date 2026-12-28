// The page's side of the bridge to macOS (Sources/Bridge.swift). Loads first.
//   await Native.call('audio.output',{id})          runs a Mac command; rejects with a readable Error if it failed
//   Native.on('audio',a=>...)                      whole snapshots from the Mac; fires at once if one has already arrived
//   Native.load(key,fallback) / Native.save(key,v) small JSON values that survive a restart
//   Native.send('media.seek',{pos})                like call, for streams of values (sliders): sends at most one at a time, always the newest
//   Native.settled()                               false while the first snapshots arrive or the opening plays, so nothing pops up at launch
const Native=(()=>{
const port=window.webkit?.messageHandlers?.native,seen={},subs={},errors=[],used=new Set,saved={...window.__saved};
const born=performance.now();
addEventListener('error',e=>errors.push(`${e.message} (${(e.filename||'').split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection',e=>errors.push('unhandled: '+(e.reason?.message||e.reason)));
const call=async(name,args={})=>{used.add(name);
 if(port)return port.postMessage({name,args});
 if(window.__mock)return window.__mock(name,args);
 throw new Error('Not running inside The Notch')};
const receive=(event,v)=>{seen[event]=v;for(const f of subs[event]||[])f(v)};
const on=(event,f)=>{(subs[event]??=[]).push(f);if(event in seen)f(seen[event])};
const lanes={},send=(name,args={},lane=name)=>{const l=lanes[lane]??={};
 if(l.busy){l.next=[name,args];return}
 l.busy=true;call(name,args).catch(e=>console.warn(name,e.message)).finally(()=>{l.busy=false;if(l.next){const n=l.next;l.next=null;send(...n,lane)}})};
const load=(k,d=null)=>{try{return k in saved?JSON.parse(saved[k]):d}catch{return d}};
const save=(k,v)=>{const s=JSON.stringify(v);if(saved[k]===s)return;saved[k]=s;return call('save',{key:k,value:s}).catch(()=>{})};
return{call,send,on,receive,load,save,errors,get used(){return[...used]},last:e=>seen[e],settled:()=>!window.__intro&&performance.now()-born>3000};
})();
