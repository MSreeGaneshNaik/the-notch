// Calendar: a week of real-looking events. Variants: calendar-ask, calendar-denied.
{const two=n=>String(n).padStart(2,'0'),at=ms=>{const d=new Date(ms);return{date:`${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`,hm:two(d.getHours())+':'+two(d.getMinutes())}},DAY=864e5,now=Date.now();
 let n=0,status='ok',removed={};
 const ev=(day,title,from,to,color,calendar,more)=>({id:'m'+n++,title,date:at(now+day*DAY).date,allDay:!from,from:from||'00:00',to:to||'23:59',color,calendar,url:null,editable:true,...more});
 const soon=at(now+12*6e4),end=at(now+42*6e4).hm;
 let events=[ev(0,'Design review with a rather long name',soon.hm,end>soon.hm?end:'23:59','#1BADF8','Work',{date:soon.date,url:'https://meet.google.com/abc-defg-hij'}),
  ev(0,'Ana’s birthday','','','#FFCC00','Birthdays',{editable:false}),ev(1,'Dentist','09:00','09:30','#63DA38','Home'),
  ev(3,'Conference','','','#CC73E1','Work',{id:'conf'}),ev(4,'Conference','','','#CC73E1','Work',{id:'conf'}),ev(4,'Lunch','12:00','13:00','#1BADF8','Work')];
 const tell=()=>Native.receive('calendar',{status,events:status==='ok'?events.map(e=>({...e})):[]}),wait=()=>new Promise(r=>setTimeout(r,80));
 Mock.start(tell);
 Mock.variant('calendar-ask',()=>{status='ask';tell()});Mock.variant('calendar-denied',()=>{status='denied';tell()});
 Mock.handle('calendar.allow',async()=>{await wait();if(status==='ask')status='ok';tell()});
 Mock.handle('calendar.save',async a=>{await wait();if(a.title==='fail')throw new Error('That calendar can only be read');
  if(removed[a.id]){events.push(...removed[a.id].map(e=>({...e,id:'m'+n})));delete removed[a.id];n++;tell();return'm'+(n-1)}
  const same=events.filter(e=>e.id===a.id);
  if(same.length>1)same.forEach(e=>e.title=a.title);else if(same.length)Object.assign(same[0],a);else events.push({...ev(0,a.title,a.from,a.to,'#1BADF8','Work'),...a,id:'m'+(n-1)});
  tell();return a.id||'m'+(n-1)});
 Mock.handle('calendar.remove',async a=>{await wait();removed[a.id]=events.filter(e=>e.id===a.id);events=events.filter(e=>e.id!==a.id);tell()});
}
