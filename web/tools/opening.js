// Stardust plays once when the app starts (Sources/NotchWindow.swift sets __intro), over the closed notch, once the heavy tabs are built.
if(window.__intro)Notch.on('built',b=>b&&Native.on('screen',()=>{
 if(!window.__intro||matchMedia('(prefers-reduced-motion:reduce)').matches)return void(window.__intro=false);
 if(document.querySelector('#opening'))return;
 const e=document.createElement('canvas');e.id='opening';e.setAttribute('aria-hidden','true');e.style.cssText='position:fixed;inset:0;z-index:20;width:100%;height:100%;pointer-events:none';document.body.append(e);
 const s=createStardust(e),state=document.querySelector('#notch').dataset;let t=0;
 const end=ms=>{window.__intro=false;e.animate({opacity:[1,0]},ms).finished.finally(()=>{e.remove();s?.free()});return false};
 if(!s)return void end(0);
 Notch.frame((_,dt)=>{
  if(state.state==='open'||state.state==='hud')return end(120);// the person comes first
  t+=Math.min(dt,.034);s.draw(t,{...Notch.size(),dark:Notch.get('dark')});// a busy moment slows it instead of making it jump
  if(t>=s.secs)return end(0)})}));
