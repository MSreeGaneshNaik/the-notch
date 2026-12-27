{
// Invented late-December values. hours is the sky for each hour of the day, days are [low, high, kind] from today.
const all={
 here:{name:'Mumbai',tz:'Asia/Kolkata',hours:'ssppssssssssssspssssssss',sunrise:7.2,sunset:18.1,days:[[19,31,'s'],[20,32,'s'],[19,31,'p'],[18,30,'s'],[19,30,'s']]},
 2:{name:'London',tz:'Europe/London',hours:'rrcrrrccrrrrrcprrrrrrcrr',sunrise:8.1,sunset:15.9,days:[[5,9,'r'],[4,8,'r'],[-2,1,'n'],[1,5,'f'],[3,8,'t']]},
 3:{name:'San Francisco',tz:'America/Los_Angeles',hours:'pppccccccppppppssppppppp',sunrise:7.4,sunset:16.9,days:[[8,14,'p'],[9,14,'c'],[8,13,'p'],[7,13,'s'],[8,15,'s']]},
 4:{name:'Tromsø',tz:'Europe/Oslo',hours:'n'.repeat(24),sunrise:12,sunset:12,days:[[-9,-4,'n'],[-9,-5,'n'],[-8,-5,'c'],[-8,-3,'n'],[-7,-2,'n']]},
 5:{name:'Thiruvananthapuram',tz:'Asia/Kolkata',hours:'t'.repeat(24),sunrise:6.6,sunset:18.2,days:[[24,30,'t'],[24,31,'r'],[24,31,'t'],[24,31,'p'],[24,31,'s']]},
 6:{name:'Kathmandu',tz:'Asia/Kathmandu',hours:'f'.repeat(24),sunrise:6.8,sunset:17.2,days:[[3,17,'f'],[3,18,'s'],[4,18,'s'],[3,17,'s'],[3,18,'s']]}};
let ids=['here','2','3'],status='ok',at=null,refuse=false;
const place=id=>{const {hours,days,...c}=all[id],part=o=>+new Intl.DateTimeFormat('en-US',{...o,hourCycle:'h23',timeZone:c.tz}).format(),h=part({hour:'numeric'}),first=Math.floor(Date.now()/6e4)*6e4-part({minute:'numeric'})*6e4,[low,high]=days[0];
 const list=[...Array(24)].map((_,i)=>({t:first+i*36e5,temp:low+(high-low)*(.5+.5*Math.cos((h+i-15)/12*Math.PI)),kind:hours[(h+i)%24]}));
 return{id,...c,here:id==='here',now:{temp:list[0].temp,kind:list[0].kind},hours:list,low,high,days:days.map(([low,high,kind])=>({low,high,kind}))}};
const blank=id=>({id,name:all[id].name,here:id==='here',now:null,hours:[]});
const emit=(make=place)=>Native.receive('weather',{status,at:at??Date.now(),fahrenheit:false,places:ids.map(make)});
const put=id=>{if(ids.length>4)throw new Error('Five places is the most. Remove one first.');if(!ids.includes(id))ids=id==='here'?[id,...ids]:[...ids,id];emit();return id};
Mock.start(()=>emit());
Mock.handle('weather.here',()=>{if(refuse)throw new Error('Location is off for The Notch.');return put('here')});
Mock.handle('weather.search',({q})=>Object.entries(all).filter(([id,c])=>id!=='here'&&c.name.toLowerCase().startsWith(q.toLowerCase())).map(([id,c])=>({id,name:c.name,detail:c.tz.replace('/',', ')})));
Mock.handle('weather.add',({id})=>put(id));
Mock.handle('weather.remove',({id})=>{ids=ids.filter(i=>i!==id);emit();return null});
Mock.handle('weather.refresh',()=>{status='ok';at=null;emit();return null});
Mock.variant('weather-empty',()=>{ids=[];emit()});
Mock.variant('weather-denied',()=>{ids=[];refuse=true;emit();Native.receive('app',{...Native.last('app'),permissions:{location:'denied'}})});
Mock.variant('weather-loading',()=>{status='loading';emit(blank)});
Mock.variant('weather-offline',()=>{status='offline';at=Date.now()-3*36e5;emit()});
Mock.variant('weather-offline-new',()=>{status='offline';at=0;emit(blank)});
Mock.variant('weather-five',()=>{ids=['here','4','5','6','3'];emit()});
}
