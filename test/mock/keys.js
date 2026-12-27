{
 const keys={on:false,trusted:false},tell=()=>Native.receive('keys',{...keys});
 // the real one waits for Accessibility; here it is granted a moment later
 Mock.handle('keys.set',({on})=>{keys.on=on;tell();if(on&&!keys.trusted)setTimeout(()=>{keys.trusted=true;tell()},800)});Mock.start(tell);
 Mock.variant('keys-waiting',()=>{keys.on=true;tell()});
 Mock.variant('keypress',()=>Native.receive('keypress',{kind:'brightness'}));
}
