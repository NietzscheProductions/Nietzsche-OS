// Runs the actual inline app code in a VM. No network, credentials or packages.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {launch,Store}=require('./sandbox.cjs');
const path=require('node:path').join(__dirname,'..','index.html');
const app=(storage,extra)=>launch(path,storage,extra);
const config={endpoint:'https://test.example/v1',projectId:'p',databaseId:'db',tableId:'t',aiFunctionId:'fn'};
const user={$id:'a',email:'a@example.org',name:'A'};
const second={$id:'b',email:'b@example.org',name:'B'};
const okState=(name='R')=>({projects:[{id:'p1',name,progress:5}],tasks:[],notes:[{id:'n1',title:'Title',body:'Body'}]});
const err=(code,type)=>Object.assign(Error(type),{code,type});
function fake(){
  const api={store:new Store(),user,rows:new Map(),seq:0,writes:[],creating:0,signups:0,logins:0};
  api.put=(body,id='a')=>{
    const row={$id:id,ownerId:id,state:JSON.stringify(body),$updatedAt:'v'+(++api.seq),updatedAt:new Date().toISOString()};
    api.rows.set(id,row);return row;
  };
  api.put(okState());
  const write=async(action,p)=>{
    if(action==='create')api.creating++;
    api.writes.push({action,p});
    if(api.waitWrite)await api.waitWrite;
    if(api.failWrite)throw api.failWrite;
    const row={$id:p.rowId,...p.data,$updatedAt:'v'+(++api.seq)};api.rows.set(p.rowId,row);
    if(api.loseResponse)throw Error('Timeout after commit');
    return row;
  };
  api.sdk={
    Client:class{setEndpoint(){return this}setProject(){return this}},
    Account:class{
      async get(){if(!api.user)throw err(401,'guest');return api.user}
      async create(){api.signups++}
      async createEmailPasswordSession({email}){api.logins++;api.user=email===user.email?user:second}
      async deleteSession(){api.user=null}
    },
    TablesDB:class{
      async getRow({rowId}){
        if(api.readError)throw api.readError;
        if(!api.rows.has(rowId))throw err(404,'row_not_found');
        return api.rows.get(rowId);
      }
      async createRow(p){return write('create',p)}
      async updateRow(p){return write('update',p)}
    },
    Functions:class{async createExecution(){return api.response}},
    ID:{unique:()=> 'unique'},Role:{user:x=>'user:'+x},
    Permission:{read:x=>'read:'+x,update:x=>'update:'+x,delete:x=>'delete:'+x}
  };
  api.start=async()=>{const a=app(api.store,{Appwrite:api.sdk});await a.ready;return a};
  api.store.setItem('nietzscheFirebaseConfig',JSON.stringify(config));
  return api;
}
function submit(a,fields){
  const node=id=>a.document.getElementById(id);
  for(const [id,value] of Object.entries(fields))node(id).value=value;
  node('editorForm').onsubmit({preventDefault(){}});
  assert.equal(node('formError').textContent,'');
}
test('starts on dashboard, renders all 13 sections and compiles event handlers',async()=>{
  const a=app();await a.ready;assert.match(a.run('content.innerHTML'),/Good /);
  const routes=a.run('nav.map(n=>n[0]).concat(["Settings","Admin"])');
  assert.equal(routes.length,13);
  for(const route of routes){
    a.show(route);
    const html=a.run('content.innerHTML');
    assert.ok(html.includes('<h2>'));
    for(const [,code] of html.matchAll(/on\w+="([^"]*)"/g))new Function('event',code);
  }
  assert.match(a.run('content.innerHTML'),/Administrator access required/);
});
test('legacy local work migrates without writing over the legacy key',()=>{
  const storage=new Store();const old=JSON.stringify(okState('Old'));
  storage.setItem('nietzscheOS',old);const a=app(storage);
  assert.equal(a.run('state.projects[0].name'),'Old');
  a.run("state.projects[0].name='New';save()");
  const b=app(storage);assert.equal(b.run('state.projects[0].name'),'New');
  assert.equal(storage.getItem('nietzscheOS'),old);
});
test('note edits are persisted immediately and survive reload',()=>{
  const a=app();a.show('Notes');a.run("$('noteTitle').value='New';$('noteBody').value='Body 2';updateNote()");
  const b=app(a.localStorage);assert.equal(b.run('state.notes[0].body'),'Body 2');
  assert.equal(b.run('state.notes[0].title'),'New');
});
test('invalid saved data is preserved and storage quota failures can be retried',async()=>{
  const a=app();const store=a.localStorage;store.full=true;
  assert.equal(a.save(),false);assert.equal(a.statusOf(),'Browser save failed');
  store.full=false;await a.retry();assert.equal(a.statusOf(),'Saved in browser');
  store.setItem('nietzscheOS.v22.local','{bad');
  const b=app(store);assert.equal(b.save(),false);assert.equal(store.getItem('nietzscheOS.v22.local'),'{bad');
});
test('two tabs cannot silently replace an already changed local copy',()=>{
  const store=new Store(),a=app(store),b=app(store);
  a.run("state.projects[0].name='From A';save()");
  assert.equal(b.run("state.projects[0].name='From B';save()"),false);
  assert.match(b.run('session.block'),/tab/);
  assert.equal(app(store).run('state.projects[0].name'),'From A');
});
test('invalid imports are rejected and a valid import keeps a restorable backup',()=>{
  const a=app();const prev=a.run('JSON.stringify(state)');
  assert.throws(()=>a.replaceWorkspace({projects:[],tasks:{}}));
  assert.throws(()=>a.replaceWorkspace({projects:[{id:"x'",name:'invalid'}],tasks:[]}));
  assert.throws(()=>a.replaceWorkspace({projects:[],tasks:[],notes:[null]}));
  assert.equal(a.run('JSON.stringify(state)'),prev);
  a.replaceWorkspace(okState('Restored'));assert.equal(a.run('state.projects[0].name'),'Restored');
  a.restoreBackup();assert.equal(a.run('JSON.stringify(state)'),prev);
});
test('sign up and sign in load identity, isolate accounts and return to local work',async()=>{
  const api=fake();api.user=null;const a=await api.start();
  a.run("state.projects[0].name='Local';save()");
  await a.authFlow('LOGIN',user.email,'example');
  assert.equal(a.run('state.projects[0].name'),'R');
  assert.equal(a.run('cloud.user.$id'),'a');await a.signOut();
  assert.equal(a.run('state.projects[0].name'),'Local');
  await a.authFlow('SIGNUP',second.email,'example');
  assert.equal(api.signups,1);assert.equal(api.logins,2);
  assert.equal(a.run('state.projects.length'),0);
  assert.equal(api.writes.length,0);
  a.run("state.projects.push({id:'p',name:'B',progress:0});save()");await a.flush();
  assert.equal(api.creating,1);assert.equal(api.writes[0].p.rowId,'b');
  assert.ok(api.writes[0].p.permissions.every(p=>p.endsWith('user:b')));
  assert.equal(JSON.parse(api.rows.get('a').state).projects[0].name,'R');
});
test('rapid edits coalesce to one pending timer and one write',async()=>{
  const api=fake(),a=await api.start();
  for(let i=0;i<20;i++)a.run("state.notes[0].body='"+i+"';save()");
  const timers=[...a.timers.values()].filter(x=>x.t===550);assert.equal(timers.length,1);
  await timers[0].f();assert.equal(api.writes.length,1);assert.equal(a.statusOf(),'Cloud synced');
  assert.equal(JSON.parse(api.rows.get('a').state).notes[0].body,'19');
});
test('changes during an in-flight write are serialized and persisted',async()=>{
  const api=fake(),a=await api.start();
  let finish;api.waitWrite=new Promise(resolve=>finish=resolve);
  a.run("state.notes[0].body='A';save()");const first=a.flush();await new Promise(setImmediate);
  assert.equal(api.writes.length,1);
  a.run("state.notes[0].body='B';save()");assert.equal(first,a.flush());
  finish();await first;assert.equal(a.run('session.dirty'),true);await a.flush();
  assert.equal(api.writes.length,2);assert.equal(JSON.parse(api.rows.get('a').state).notes[0].body,'B');
});
test('a failed update never creates a row and the draft survives a reload',async()=>{
  const api=fake(),a=await api.start();api.failWrite=err(403,'forbidden');
  a.run("state.notes[0].body='offline';save()");await a.flush();
  assert.equal(api.creating,0);assert.equal(a.statusOf(),'Sync paused');
  const b=await api.start();assert.equal(b.run('state.notes[0].body'),'offline');
  api.failWrite=null;await b.retry();assert.equal(b.statusOf(),'Cloud synced');
  assert.equal(JSON.parse(api.rows.get('a').state).notes[0].body,'offline');
});
test('a committed request with lost acknowledgement is reconciled without a duplicate',async()=>{
  const api=fake(),a=await api.start();api.loseResponse=true;
  a.run("state.notes[0].body='Saved once';save()");await a.flush();
  const b=await api.start();await b.flush();assert.equal(api.writes.length,1);assert.equal(b.statusOf(),'Cloud synced');
});
test('a different remote version pauses sync, even on reload, until resolved',async()=>{
  const api=fake(),a=await api.start();a.run("state.projects[0].name='Draft';save()");
  api.put(okState('Changed elsewhere'));await a.flush();assert.equal(a.statusOf(),'Sync conflict');
  const b=await api.start();assert.equal(b.statusOf(),'Sync conflict');assert.equal(api.writes.length,0);
  await b.resolveConflict('cloud');assert.equal(b.run('state.projects[0].name'),'Changed elsewhere');
  assert.equal(b.run('JSON.parse(localStorage.getItem(backupKey(session))).projects[0].name'),'Draft');
});
test('keeping the browser draft backs up the conflicting remote state',async()=>{
  const api=fake(),a=await api.start();a.run("state.projects[0].name='Draft';save()");
  api.put(okState('Other'));await a.flush();await a.resolveConflict('mine');
  assert.equal(JSON.parse(api.rows.get('a').state).projects[0].name,'Draft');
  assert.equal(a.run('JSON.parse(localStorage.getItem(backupKey(session))).projects[0].name'),'Other');
});
test('table errors, bad JSON and owner mismatch never initialize an empty remote row',async()=>{
  for(const bad of ['table','data','owner']){
    const api=fake();
    if(bad==='table')api.readError=err(404,'table_not_found');
    if(bad==='data')api.rows.get('a').state='bad';
    if(bad==='owner')api.rows.get('a').ownerId='someone-else';
    const a=await api.start();assert.equal(a.run('!!session.remote'),false);
    assert.ok(a.run('connectionIssue'));a.save();await a.flush();assert.equal(api.writes.length,0);
  }
});
test('reconnecting to a clean cached account refreshes the remote workspace',async()=>{
  const api=fake();await api.start();api.readError=err(500,'network');
  const b=await api.start();assert.equal(b.statusOf(),'Sync paused');
  api.readError=null;api.put(okState('Remote refresh'));await b.retry();
  assert.equal(b.run('state.projects[0].name'),'Remote refresh');assert.equal(b.statusOf(),'Cloud synced');
});
test('task status stays consistent after completion, reopening, drop and reload',()=>{
  const a=app();a.show('Tasks');a.toggleTask('t1');
  assert.equal(a.run("state.tasks[0].status"),'Done');a.toggleTask('t1');
  assert.equal(a.run("state.tasks[0].done"),false);a.dropTask({preventDefault(){},dataTransfer:{getData:()=> 't1'}},'Done');
  const b=app(a.localStorage);assert.equal(b.run("state.tasks[0].status"),'Done');assert.equal(b.run("state.tasks[0].done"),true);
});
test('calendar month rollover, new event placement and project selection',()=>{
  const a=app();a.run("year=2026;month=11;show('Calendar');changeMonth(1)");
  assert.match(a.run('content.innerHTML'),/January 2027/);
  a.newEvent();submit(a,{eventTitle:"O'Neill",eventDate:'2027-02-14',eventTime:'14:30',linkProject:'Nietzsche OS'});
  assert.match(a.run('content.innerHTML'),/February 2027/);assert.match(a.run('content.innerHTML'),/O&#39;Neill/);
  a.run("window.calendarProject='Other';calendar()");assert.doesNotMatch(a.run('content.innerHTML'),/O&#39;Neill/);
});
test('quoted project names, note deep links and nested folder navigation',()=>{
  const a=app();a.run('state.projects[0].name="O\\u0027Brien <design>";openProject("p1")');
  assert.match(a.run('content.innerHTML'),/O&#39;Brien &lt;design&gt;/);
  a.run("window.noteProject='none';openNote('n2')");assert.equal(a.run('activeNoteId'),'n2');
  a.run("state.folders.push({id:'q',name:'Sub',parent:'Documents'});openFolder('q');goParentFolder()");
  assert.equal(a.run('currentFolder'),'Documents');
});
test('finance records, text documents and reminder rules persist',()=>{
  const a=app();a.show('Finance');a.transaction();
  submit(a,{entryName:'Fuel',entryType:'Expense',amount:'32.05',entryDate:'2026-12-24'});
  a.show('Files');a.newFile();submit(a,{fileName:'todo',fileText:'first line',fileFolder:'Workspace',linkProject:''});
  a.show('Automations');a.editRule();submit(a,{ruleTitle:'Plan',ruleType:'Tasks due today'});
  const b=app(a.localStorage);assert.equal(b.run('state.transactions[0].cents'),-3205);
  assert.equal(b.run('state.files[0].text'),'first line');assert.equal(b.run('reminders()[0].title'),'Plan');
});
test('AI response errors surface as failures, and text is parsed on success',async()=>{
  const api=fake(),a=await api.start();
  api.response={responseStatusCode:500,responseBody:'{"error":"function failure"}'};
  await assert.rejects(a.generate('test',''),/function failure/);
  api.response={responseStatusCode:200,responseBody:'{"text":"ok"}'};
  assert.equal(await a.generate('test',''),'ok');
});
test('unreadable local data is recoverable without erasing the damaged bytes',()=>{
  const store=new Store();store.setItem('nietzscheOS.v22.local','old damaged data');const a=app(store);
  a.replaceWorkspace(okState('Recovered'));
  assert.equal(a.statusOf(),'Saved in browser');
  assert.ok([...store.data.entries()].some(([k,v])=>k.includes('.recovery.')&&v==='old damaged data'));
  assert.equal(app(store).run('state.projects[0].name'),'Recovered');
});
test('cloud read timeout allows a local start and a later retry',async()=>{
  const api=fake();let blocked=true;
  const get=api.sdk.Account.prototype.get;
  api.sdk.Account.prototype.get=function(){return blocked?new Promise(()=>{}):get.call(this)};
  const a=app(api.store,{Appwrite:api.sdk});await new Promise(setImmediate);
  [...a.timers.values()].find(x=>x.t===18000).f();await a.ready;
  assert.match(a.run('connectionIssue'),/timed out/);assert.equal(a.run('busy'),false);
  blocked=false;await a.retry();assert.equal(a.statusOf(),'Cloud synced');
});
test('a slow write warns the user without sending an overlapping write',async()=>{
  const api=fake(),a=await api.start();let finish;
  api.waitWrite=new Promise(resolve=>finish=resolve);a.save();const first=a.flush();
  await new Promise(setImmediate);[...a.timers.values()].find(x=>x.t===18000).f();
  assert.match(a.run('session.problem'),/not confirmed/);
  assert.equal(a.flush(),first);assert.equal(api.writes.length,1);finish();await first;assert.equal(a.statusOf(),'Cloud synced');
});
test('no write starts while the browser draft cannot be saved',async()=>{
  const api=fake(),a=await api.start();api.store.full=true;
  a.run("state.notes[0].body='memory';save()");await a.flush();
  assert.equal(api.writes.length,0);assert.equal(a.statusOf(),'Browser save failed');
  api.store.full=false;await a.retry();
  assert.equal(JSON.parse(api.rows.get('a').state).notes[0].body,'memory');
});
test('when offline, account drafts remain separate from the legacy key',async()=>{
  const api=fake();api.store.setItem('nietzscheOS',JSON.stringify(okState('Legacy')));
  const a=await api.start();api.failWrite=err(503,'unavailable');
  a.run("state.notes[0].body='pending';save()");await a.flush();
  const b=app(api.store);await new Promise(setImmediate);
  [...b.timers.values()].find(x=>x.t===12000).f();await b.ready;
  assert.equal(b.run('!!session.remote'),false);assert.notEqual(b.run('state.projects[0].name'),'Legacy');
  b.save();assert.equal(JSON.parse(api.store.getItem('nietzscheOS')).projects[0].name,'Legacy');
  api.failWrite=null;const c=await api.start();assert.equal(c.run('state.notes[0].body'),'pending');
  await c.flush();assert.equal(c.statusOf(),'Cloud synced');
});
test('a failed or cancelled import keeps all existing workspace data',()=>{
  const a=app();a.save();const before=a.run('JSON.stringify(state)');
  a.confirm=()=>false;a.replaceWorkspace(okState());assert.equal(a.run('JSON.stringify(state)'),before);
  a.confirm=()=>true;a.localStorage.full=true;assert.throws(()=>a.replaceWorkspace(okState()),/quota/);
  assert.equal(a.run('JSON.stringify(state)'),before);
});
test('an externally removed row is not automatically recreated',async()=>{
  const api=fake(),a=await api.start();api.readError=err(404,'row_not_found');
  a.run("state.notes[0].body='draft';save()");await a.flush();
  assert.equal(api.writes.length,0);assert.equal(a.statusOf(),'Sync conflict');
});
test('access to browser storage can fail at startup without losing the export controls',async()=>{
  const store=new Store();store.getItem=()=>{throw Error('Access denied')};
  const a=app(store);await a.ready;a.show('Settings');
  assert.match(a.run('content.innerHTML'),/Export JSON/);assert.equal(a.statusOf(),'Not saved');
});
