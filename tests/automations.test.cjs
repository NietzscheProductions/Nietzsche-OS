const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {launch}=require('./sandbox.cjs');
const root=path.join(__dirname,'..');
const at=(day,hour=9,minute=0)=>new Date(2026,11,day,hour,minute);
const rule=(extra={})=>({id:'r1',title:'Planning',kind:'Schedule',interval:'Daily',weekday:'Monday',start:'09:00',
  action:'Create task',delay:0,priority:'Medium',pattern:'Plan {date}',enabled:true,...extra});
async function setup(){
  const app=launch(path.join(root,'index.html'),undefined,{Appwrite:{
    Client:class{setEndpoint(){return this}setProject(){return this}},
    Account:class{async get(){throw Object.assign(Error('guest'),{code:401})}},
    TablesDB:class{}
  }});
  await app.ready;
  for(const file of ['crm.js','automations.js'])app.run(fs.readFileSync(path.join(root,file),'utf8'));
  app.run('session={};cloud={user:{$id:"test"}};Workflows.reset()');
  return {a:app,s:app.run('state'),w:app.Workflows};
}

test('legacy reminders remain read-only and escape record and rule names',async()=>{
  const {s,w}=await setup();
  s.tasks.push({id:'a',title:'<img src=x>',due:'2026-01-01',done:false});
  s.rules.push({id:'old',title:'<b>Due</b>',kind:'Overdue tasks',enabled:true});
  const before=JSON.stringify(s);
  assert.equal(w.check(at(21)),0);assert.equal(w.reminders(at(21))[0].items.length,1);
  assert.doesNotMatch(w.summary(),/<img|<b>Due/);
  assert.equal(JSON.stringify(s),before);
});
test('daily schedules wait for local time, run once, survive JSON and never generate missed days',async()=>{
  const {a,s,w}=await setup();
  s.rules.push(rule());
  assert.equal(w.check(at(21,8,59)),0);
  assert.equal(w.check(at(21)),1);
  assert.equal(s.tasks[0].title,'Plan 2026-12-21');
  s.rules[0].title='Renamed';
  a.run('state=normalize(JSON.parse(JSON.stringify(state)))');
  assert.equal(w.check(at(21,20)),0);
  assert.equal(w.check(at(24)),1);
  assert.equal(a.run('state.automationRuns.length'),2);
  assert.equal(a.run('state.tasks.length'),2);
});
test('weekly and weekday schedules respect day boundaries and event time',async()=>{
  const {s,w}=await setup();
  s.rules.push(rule({interval:'Weekly',action:'Create event',time:'10:30',delay:2}),rule({interval:'Weekdays',id:'r2'}));
  assert.equal(w.check(at(20)),0);
  assert.equal(w.check(at(21)),2);
  assert.equal(s.events[0].date,'2026-12-23');
  assert.equal(s.events[0].time,'10:30');
  assert.equal(w.check(at(22)),1);
  assert.equal(w.check(at(26)),0);
});
test('no effects for signed-out, hidden, paused, blocked, conflicting or unverified workspaces',async()=>{
  const {a,s,w}=await setup();
  s.rules.push(rule({enabled:false}));
  assert.equal(w.check(at(21)),0);
  s.rules[0].enabled=true;
  for(const code of ['session.block=true','session.checking=true','session.conflict=true','session.unsaved=true','session.problem=true','document.hidden=true','busy=true','session=null']){
    a.run('session={};document.hidden=false;busy=false;'+code);
    assert.equal(w.check(at(21)),0);
  }
  assert.equal(s.tasks.length,0);
});
test('automated tasks and events cannot start a chain of writes',async()=>{
  const {s,w}=await setup();
  s.rules.push(rule(),rule({id:'r2',kind:'Tasks due today',action:'Create event',time:'09:30'}),
    rule({id:'r3',kind:'Events today'}),rule({id:'r4',kind:'Tasks due today',action:'Show reminder'}));
  assert.equal(w.check(at(21)),1);
  assert.equal(w.reminders(at(21))[0].items.length,1);
  assert.equal(w.check(at(21)),0);
  s.tasks.push({id:'user',title:'Personal',due:'2026-12-21'});
  assert.equal(w.check(at(21)),1);
  assert.equal(w.check(at(21)),0);
  assert.equal(s.events.length,1);assert.equal(s.tasks.length,2);
});
test('project filters follow IDs and priority changes apply only to matching open tasks',async()=>{
  const {s,w}=await setup();
  s.projects.push({name:'Lab',id:'p'});
  for(const [i,project,title,done] of [[1,'Lab','Audit',false],[2,'Lab','Budget',false],[3,'Other','Audit',false],[4,'Lab','Audit',true]]){
    s.tasks.push({id:'t'+i,project,title,priority:'Low',done,due:'2026-12-20'});
  }
  s.rules.push(rule({kind:'Overdue tasks',projectId:'p',contains:'aUDiT',action:'Set high priority'}));
  assert.equal(w.check(at(21)),1);
  assert.equal(s.tasks.map(t=>t.priority).join(','),'High,Low,Low,Low');
  s.tasks[0].priority='Low';
  assert.equal(w.check(at(22)),0);
  assert.ok(w.plan({...s.rules[0],projectId:'missing'}).error);
});
test('deal follow-ups have a valid CRM reference, task history and duplicate protection',async()=>{
  const {a,s,w}=await setup();
  s.contacts.push({id:'c',name:'Contact'});
  s.crmDeals.push({id:'d',crmRef:'contact:c',stage:'Proposal',name:'Upgrade',cents:2000,probability:60});
  s.rules.push(rule({kind:'Deals at stage',stage:'Proposal',pattern:'Call about {name}',delay:3}));
  const before=JSON.stringify(s);
  assert.equal(w.plan(s.rules[0],at(21)).pending.length,1);
  assert.equal(JSON.stringify(s),before);
  assert.equal(w.check(at(21)),1);
  assert.equal(s.tasks[0].title,'Call about Upgrade');
  assert.equal(s.tasks[0].crmRef,'deal:d');
  assert.equal(s.tasks[0].due,'2026-12-24');
  assert.equal(s.crmLog[0].crmRef,'deal:d');
  assert.equal(w.plan(rule({kind:'Deals without a follow-up'}),at(21)).rows.length,0);
  assert.equal(a.normalize(s).automationRuns.length,1);
  assert.equal(w.check(at(25)),0);
});
test('evaluations run once per saved epoch and never use monitor telemetry',async()=>{
  const {s,w}=await setup();
  s.rules.push(rule({kind:'Evaluated training runs',pattern:'{name} / {epoch}'}));
  s.mlRuns=[{id:'m',name:'Test',epoch:265,status:'Running'}];
  assert.equal(w.check(at(21)),0);
  s.mlRuns[0].status='Evaluated';
  assert.equal(w.check(at(21)),1);
  assert.equal(s.tasks[0].title,'Test / 265');
  assert.equal(w.check(at(22)),0);
  s.mlRuns[0].epoch=266;
  assert.equal(w.check(at(22)),1);
});
test('large batches wait for review and invalid actions cannot run',async()=>{
  const {a,s,w}=await setup();
  s.rules.push(rule({kind:'Contacts by status',status:'Lead'}),rule({id:'bad',action:'Other'}));
  for(let i=0;i<26;i++)s.contacts.push({id:'c'+i,name:'Customer '+i,status:'Lead'});
  assert.equal(w.plan(s.rules[0],at(21)).pending.length,26);
  assert.equal(w.check(at(21)),0);assert.equal(s.tasks.length,0);
  assert.ok(w.plan(s.rules[1]).error);
  assert.throws(()=>a.normalize({...s,automationRuns:[{id:'x',title:'invalid'}]}));
});

