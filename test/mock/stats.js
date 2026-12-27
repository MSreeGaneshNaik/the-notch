// A busy 16 GB Mac. Variants: stats-measuring (no sample yet), stats-nogpu (512 GB, no GPU reading), stats-late (samples late or missing).
{let timer,silent=false,late=false,gpu=true,total=16,n=0;
const wave=(lo,hi,s,o=0)=>lo+(hi-lo)*(.5+.3*Math.sin(n/s+o)+.2*Math.sin(n/s*2.7+o));
const names=['Pixel Bench','Tide Browser','File indexer','Mail sync','A tool with a very long name'];
const emit=()=>{n++;if(silent||late&&n%5===3)return;
 const k=total/16,apps=wave(5,8.5,9)*k,system=wave(2.4,3.6,14)*k;
 Native.receive('stats',{cpu:wave(8,86,3),gpu:gpu?wave(4,72,4,2):null,ram:(apps+system)/total*100,mem:{apps,system,total},down:wave(.05,24,5),up:wave(.01,3,4,1),
  procs:names.map((name,i)=>({name,cpu:wave(.3,22,4,i),gpu:null,ram:wave(.4,20,9,i*2)}))})};
const beat=()=>timer=setTimeout(()=>{beat();emit()},late?700+Math.random()*700:1000);
Mock.handle('stats.watch',({on})=>{clearTimeout(timer);if(on)timer=setTimeout(()=>{emit();beat()},600);return null});
Mock.variant('stats-measuring',()=>silent=true);
Mock.variant('stats-nogpu',()=>{gpu=false;total=512});
Mock.variant('stats-late',()=>late=true)}
