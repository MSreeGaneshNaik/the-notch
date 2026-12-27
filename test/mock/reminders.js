// Apple Reminders. Default: never asked. Variants: reminders, reminders-denied. Mock.reminders is the pretend app, for tests.
{let status='ask',n=3;
const all=[{id:'r1',text:'Send Priya the floor plan',done:false},{id:'r2',text:'Book the bike service',done:false},{id:'r3',text:'Reply to the landlord',done:true}].map(r=>({...r,list:'Reminders'}));
const emit=()=>Native.receive('reminders',{status,items:status==='ok'?all.map(r=>({...r})).sort((a,b)=>a.done-b.done):[]});
const find=id=>{const r=all.find(r=>r.id===id);if(!r)throw new Error('That reminder is no longer there.');return r};
Mock.reminders={all,emit};
Mock.start(emit);
Mock.handle('reminders.allow',()=>{status='ok';emit();return status});
Mock.handle('reminders.add',({text})=>{const id='r'+ ++n;all.unshift({id,text,done:false,list:'Reminders'});emit();return id});
Mock.handle('reminders.done',({id,on})=>{find(id).done=on;emit()});
Mock.handle('reminders.remove',({id})=>{const i=all.findIndex(r=>r.id===id);if(i>=0)all.splice(i,1);emit()});
const as=s=>()=>{Native.save('todo.source','reminders');status=s;emit()};
Mock.variant('reminders',as('ok'));Mock.variant('reminders-denied',as('denied'))}
