// Runs the actual inline app code in a VM. No network, credentials or packages.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {launch,Store}=require('./sandbox.cjs');
const path=require('node:path').join(__dirname,'..','index.html');
const app=(storage,extra)=>launch(path,storage,extra);
const user={$id:'a',email:'a@example.org',name:'A',emailVerification:true};
const second={$id:'b',email:'b@example.org',name:'B',emailVerification:true};
const okState=(name='R')=>({projects:[{id:'p1',name,progress:5}],tasks:[],notes:[{id:'n1',title:'Title',body:'Body'}]});
const err=(code,type)=>Object.assign(Error(type),{code,type});
function fake(){
  const api={store:new Store(),user:{...user},rows:new Map(),seq:0,writes:[],creating:0,requests:0,logins:0};
  api.put=(body,id='a')=>{
    const row={$id:id,ownerId:id,$permissions:["read:user:"+id,"update:user:"+id],state:JSON.stringify(body),$updatedAt:'v'+(++api.seq),updatedAt:new Date().toISOString()};
    api.rows.set(id,row);return row;
  };
  api.put(okState());
  const write=async(action,p)=>{
    if(action==='create')api.creating++;
    api.writes.push({action,p});
    if(api.waitWrite)await api.waitWrite;
    if(api.failWrite)throw api.failWrite;
    const row={$id:p.rowId,$permissions:p.permissions||api.rows.get(p.rowId).$permissions,...p.data,$updatedAt:'v'+(++api.seq)};api.rows.set(p.rowId,row);
    if(api.loseResponse)throw Error('Timeout after commit');
    return row;
  };
  api.sdk={
    Client:class{setEndpoint(){return this}setProject(){return this}},
    Account:class{
      async get(){if(!api.user)throw err(401,'guest');return api.user}
      async updatePrefs({prefs}){api.user.prefs=prefs;return api.user}
      async createEmailToken({email}){api.requests++;return {userId:email===user.email?'a':'b'}}
      async createSession({userId,secret}){
        if(secret!=='123456')throw err(401,'invalid');
        api.logins++;api.user=userId==='a'?{...user}:{...second};
      }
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
    ID:{unique:()=> 'unique'},Role:{user:x=>'user:'+x},
    Permission:{read:x=>'read:'+x,update:x=>'update:'+x,delete:x=>'delete:'+x}
  };
  api.start=async()=>{const a=app(api.store,{Appwrite:api.sdk});await a.ready;return a};
  
  return api;
}
function submit(a,fields){
  const node=id=>a.document.getElementById(id);
  for(const [id,value] of Object.entries(fields))node(id).value=value;
  node('editorForm').onsubmit({preventDefault(){}});
  assert.equal(node('formError').textContent,'');
}

async function verify(a,email,code){
  a.document.getElementById('loginEmail').value=email;await a.submitAccess();
  a.document.getElementById('loginCode').value=code;await a.submitAccess();
}
async function waitWrite(api){
  for(let i=0;i<100 && !api.writes.length;i++)await new Promise(resolve=>setTimeout(resolve,2));
  assert.ok(api.writes.length);
}
async function backup(a){
  return a.run('unseal(session,backupKey(session),localStorage.getItem(backupKey(session)))');
}
test('guest cannot see browser data, open search, save, or access a workspace',async()=>{
  const api=fake();api.user=null;
  const legacy='{"private":"existing browser data"}';api.store.setItem('nietzscheOS.v22.local',legacy);
  const a=await api.start();a.show('Notes');a.openSearch();
  assert.equal(a.run('session'),null);assert.equal(a.run('searchOpen'),false);
  assert.equal(a.run('content.innerHTML'),'');assert.equal(await a.save(),false);
  assert.equal(a.document.getElementById('shell').hidden,true);
  assert.equal(api.store.getItem('nietzscheOS.v22.local'),legacy);
});
test('incorrect email code keeps workspace locked',async()=>{
  const api=fake();api.user=null;const a=await api.start();
  await verify(a,user.email,'121212');
  assert.equal(a.run('session'),null);assert.match(a.run("$('gateError').textContent"),/invalid/);
});
test('an unverified account stays locked',async()=>{
  const api=fake();api.user.emailVerification=false;const a=await api.start();assert.equal(a.run('session'),null);
});
test('sign-out clears the workspace, then a new account only gets its own records',async()=>{
  const api=fake();api.user=null;const a=await api.start();
  await verify(a,user.email,'123456');assert.equal(a.run('state.projects[0].name'),'R');
  await a.signOut();assert.equal(a.run('state.projects.length'),0);
  assert.equal(a.run('content.innerHTML'),'');assert.equal(a.run('cloud'),null);
  await verify(a,second.email,'123456');assert.equal(a.run('state.projects.length'),0);
  await a.run("state.projects.push({id:'p1',name:'Other'});save()");await a.flush();
  assert.equal(api.writes[0].p.rowId,'b');
  assert.equal(api.writes[0].p.permissions.join(','),'read:user:b,update:user:b');
  assert.equal(JSON.parse(api.rows.get('a').state).projects[0].name,'R');
});
test('a revoked login clears rendered and in-memory data',async()=>{
  const api=fake(),a=await api.start();api.user=null;
  await a.run('verifySession(session)');
  assert.equal(a.run("content.innerHTML"),'');assert.equal(a.run('state.notes.length'),0);
});
test('a 401 on sync locks the workspace',async()=>{
  const api=fake(),a=await api.start();api.failWrite=err(401,'expired');
  await a.save();await a.flush();assert.equal(a.run('session'),null);
});
test('foreign or public permissions are rejected before displaying any row',async()=>{
  const api=fake();api.rows.get('a').$permissions.push('read:any');
  const a=await api.start();assert.equal(a.run("content.innerHTML"),'');
  assert.match(a.run("$('gateError').textContent"),/permissions/);
});
test('new drafts and backup text are encrypted in browser storage',async()=>{
  const api=fake(),a=await api.start();await a.run("state.notes[0].body='private phrase';save()");
  await a.run("snapshot(session,state)");
  assert.ok(!JSON.stringify([...api.store.data]).includes('private phrase'));
  assert.ok(!JSON.stringify([...api.store.data]).includes(api.user.prefs.nietzscheDraftKeyV1));
  const b=await api.start();assert.equal(b.run('state.notes[0].body'),'private phrase');
  assert.equal((await backup(a)).notes[0].body,'private phrase');
});
test('even an encrypted draft stays closed when Appwrite cannot confirm the account',async()=>{
  const api=fake();await api.start();api.sdk.Account.prototype.get=async()=>{throw Error('offline')};
  const a=await api.start();assert.equal(a.run('session'),null);assert.equal(a.run('content.innerHTML'),'');
});
test('a damaged draft leaves both copies intact and blocks writes',async()=>{
  const api=fake(),a=await api.start();const key=a.run('session.key');api.store.setItem(key,'damaged');
  const b=await api.start();assert.equal(b.run('session'),null);assert.equal(api.store.getItem(key),'damaged');assert.equal(api.writes.length,0);
});
test('a second tab with stale state cannot replace newer browser data',async()=>{
  const api=fake(),a=await api.start(),b=await api.start();
  await b.run("state.projects[0].name='Revised';save()");
  assert.equal(await a.save(),false);assert.match(a.run('session.block'),/another tab/);
});
test('JSON import validates IDs and lets the owner restore the previous snapshot',async()=>{
  const api=fake(),a=await api.start();
  await assert.rejects(a.replaceWorkspace({projects:[{id:"abc'",name:'bad'}],tasks:[]}));
  await a.replaceWorkspace(okState('Imported'));assert.equal(a.run('state.projects[0].name'),'Imported');
  await a.restoreBackup();assert.equal(a.run('state.projects[0].name'),'R');
});
test('starts on dashboard, renders all 15 sections and compiles event handlers',async()=>{
  const a=await fake().start();assert.match(a.run('content.innerHTML'),/Good /);
  const routes=a.run('nav.map(n=>n[0]).concat(["Settings","Admin"])');
  assert.equal(routes.length,15);
  for(const route of routes){
    a.show(route);
    const html=a.run('content.innerHTML');
    if(route==='Studio')assert.match(html,/ML Studio/);else if(route==='Training Monitor')assert.match(html,/id="monitorViewport"/);else assert.ok(html.includes('<h2>'));
    for(const [,code] of html.matchAll(/on\w+="([^"]*)"/g))new Function('event',code);
  }
  assert.match(a.run('content.innerHTML'),/Administrator access required/);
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
  a.run("state.notes[0].body='A';save()");const first=a.flush();await waitWrite(api);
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
  assert.equal((await backup(b)).projects[0].name,'Draft');
});
test('keeping the browser draft backs up the conflicting remote state',async()=>{
  const api=fake(),a=await api.start();a.run("state.projects[0].name='Draft';save()");
  api.put(okState('Other'));await a.flush();await a.resolveConflict('mine');
  assert.equal(JSON.parse(api.rows.get('a').state).projects[0].name,'Draft');
  assert.equal((await backup(a)).projects[0].name,'Other');
});
test('table errors, bad JSON and owner mismatch never initialize an empty remote row',async()=>{
  for(const bad of ['table','data','owner']){
    const api=fake();
    if(bad==='table')api.readError=err(404,'table_not_found');
    if(bad==='data')api.rows.get('a').state='bad';
    if(bad==='owner')api.rows.get('a').ownerId='someone-else';
    const a=await api.start();assert.equal(a.run('!!session'),false);
    assert.ok(a.run('$("gateError").textContent'));a.save();await a.flush();assert.equal(api.writes.length,0);
  }
});
test('a slow write warns the user without sending an overlapping write',async()=>{
  const api=fake(),a=await api.start();let finish;
  api.waitWrite=new Promise(resolve=>finish=resolve);a.save();const first=a.flush();
  await waitWrite(api);[...a.timers.values()].find(x=>x.t===18000).f();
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
test('an externally removed row is not automatically recreated',async()=>{
  const api=fake(),a=await api.start();api.readError=err(404,'row_not_found');
  a.run("state.notes[0].body='draft';save()");await a.flush();
  assert.equal(api.writes.length,0);assert.equal(a.statusOf(),'Sync conflict');
});

test('task edits and a linked calendar entry survive sync and reload',async()=>{
  const api=fake(),a=await api.start();a.show('Tasks');a.newTask();
  submit(a,{taskName:'Work',linkProject:'R',taskPriority:'High',taskStatus:'Todo',taskDue:'2027-01-04'});
  a.toggleTask(a.run('state.tasks[0].id'));
  a.show('Calendar');a.newEvent();
  submit(a,{eventTitle:"O'Neill",eventDate:'2027-02-14',eventTime:'14:30',linkProject:'R'});
  assert.match(a.run('content.innerHTML'),/February 2027/);await a.flush();
  const b=await api.start();assert.equal(b.run('state.tasks[0].done'),true);assert.equal(b.run('state.events[0].project'),'R');
});
test('signed in notes, ledger, file contents, and reminders persist',async()=>{
  const api=fake(),a=await api.start();a.show('Notes');
  a.run("$('noteTitle').value='New';$('noteBody').value='Updated';updateNote()");
  a.show('Finance');a.transaction();submit(a,{entryName:'Fuel',entryType:'Expense',amount:'32.05',entryDate:'2026-12-24'});
  a.show('Files');a.newFile();submit(a,{fileName:'todo',fileText:'first line',fileFolder:'Workspace',linkProject:''});
  a.show('Automations');a.editRule();submit(a,{ruleTitle:'Plan',ruleType:'Tasks due today'});
  await a.flush();const b=await api.start();
  assert.equal(b.run('state.notes[0].body'),'Updated');assert.equal(b.run('state.transactions[0].cents'),-3205);
  assert.equal(b.run('state.files[0].text'),'first line');assert.equal(b.run('state.rules[0].title'),'Plan');
});

test('Nietzsche AI opens a static Coming soon page without workspace changes',async()=>{
  const api=fake(),a=await api.start();
  const before=a.run('JSON.stringify(state)');
  a.show('AI');
  assert.equal(a.run('crumb.textContent'),'Nietzsche AI');
  const html=a.run('content.innerHTML');
  assert.match(html,/<h2[^>]*>Coming soon<\/h2>/);
  assert.doesNotMatch(html,/<(?:a|button|input|textarea|select|form|iframe|script)\b|\bon\w+=/i);
  assert.equal(a.run('JSON.stringify(state)'),before);
  assert.equal(api.writes.length,0);
  a.show('Notes');assert.doesNotMatch(a.run('content.innerHTML'),/Coming soon/);
  a.show('AI');assert.equal(a.run('content.innerHTML'),html);
  await a.signOut();a.show('AI');
  assert.equal(a.run('content.innerHTML'),'');
});

test('Research uses the AI placeholder on demand without launching a browser or saving', async()=>{
  const api=fake(),a=await api.start();
  const before=a.run('JSON.stringify(state)');
  a.show('AI');
  const expected=a.run('content.innerHTML').replace('Nietzsche AI','Research');
  const get=a.document.getElementById;
  get('labArea').clientWidth=1200;
  // The sandbox normally creates missing nodes on lookup. Model a closed window.
  let mounted=false;
  const append=get('labArea').append.bind(get('labArea'));
  get('labArea').append=el=>{if(el.id==='lab-web')mounted=true;append(el)};
  a.document.getElementById=id=>id==='lab-web'&&!mounted?null:get(id);
  a.show('Studio');
  assert.match(a.run('content.innerHTML'),/id="dock-web"[^>]*>.*Research/);
  assert.equal(mounted,false);
  a.Studio.open('web');
  assert.ok(mounted);
  const html=get('body-web').innerHTML;
  assert.equal(html,expected);
  assert.match(html,/>Research<.*\s+<h2>Coming soon<\/h2>/);
  assert.doesNotMatch(html,/<(?:a|button|input|form|iframe|script)\b/i);
  assert.equal(a.run('JSON.stringify(state)'),before);
  assert.equal(api.writes.length,0);
});

test('Studio imports epoch metrics without copying raw training examples', async()=>{
  const a=await fake().start();
  const result=a.Studio.parse({version:'0.10',training:{lr:0.0004},rows:[{epoch:5,loss:2,accuracy:0.523,perplexity:7.4,privateText:'example question'}]})[0];
  assert.equal(result.epoch,5);assert.equal(result.accuracy,52.3);assert.equal(result.rate,0.0004);
  assert.equal(result.privateText,undefined);
  assert.throws(()=>a.Studio.parse({rows:[{loss:-23}]}));
  assert.throws(()=>a.Studio.parse({rows:[{epoch:12}]}));
});
test('Studio shows changes only for different runs with matching benchmark and tokenizer IDs',async()=>{
  const a=await fake().start();
  const base={id:'1',benchmark:'holdout-v2',tokenizer:'BPE-1'};
  assert.ok(a.Studio.compatible(base,{...base,id:'2'}));
  for(const changes of [{id:'1'},{tokenizer:'BPE-2'},{benchmark:'holdout-v1'},{benchmark:''}])assert.ok(!a.Studio.compatible(base,{...base,id:'2',...changes}));
});
test('Studio data round-trips safely in signed-in account backups',async()=>{
  const a=await fake().start(),valid={...okState(),mlRuns:[{id:'r',projectId:'p1',name:'Baseline',loss:4}],mlData:[{id:'d',name:'Dataset',projectId:'p1'}]};
  assert.equal(a.normalize(valid).mlRuns[0].loss,4);
  assert.throws(()=>a.normalize({...valid,mlNotes:{}}));
  valid.mlRuns[0].accuracy=230;
  assert.throws(()=>a.normalize(valid));
});

test('private monitor is a standard signed-in OS page and never routes to Studio',async()=>{
 const api=fake();api.user=null;const guest=await api.start();guest.show('Training Monitor');assert.equal(guest.run('content.innerHTML'),'');
 const owner=await fake().start();let mounted=0,studioOpened=0;
 owner.MonitorPage={mount:(area)=>{assert.ok(area);mounted++}};
 owner.Studio.open=()=>{studioOpened++};owner.show('Training Monitor');assert.equal(mounted,1);assert.equal(studioOpened,0);
 assert.equal(owner.run('currentPage'),'Training Monitor');assert.equal(owner.document.getElementById('crumb').textContent,'Training Monitor');
 assert.match(owner.run('content.innerHTML'),/id="monitorViewport"/);assert.doesNotMatch(owner.run('content.innerHTML'),/monitor-page-card|class="heading"|id="monitorSignIn"/);assert.doesNotMatch(owner.run('content.innerHTML'),/labArea|monitorBrowser/);
 owner.show('Tasks');assert.equal(owner.run('currentPage'),'Tasks');assert.doesNotMatch(owner.run('content.innerHTML'),/monitorViewport/);
 await owner.signOut();assert.equal(owner.run('content.innerHTML'),'');
});

test('current Studio opens the monitor page once, without starting another Studio window',async()=>{
  const api=fake(),a=await api.start();
  let mounted=0;
  a.MonitorPage={mount(){mounted++}};
  a.show('Studio');
  a.Studio.open('monitor');
  assert.equal(a.run('currentPage'),'Training Monitor');
  assert.equal(mounted,1);
  assert.equal(api.writes.length,0);
});

test('cached 2.12 monitor route and new Studio cannot recursively reopen one another',async()=>{
  const api=fake(),a=await api.start();
  // Recreate the old shell that delegated the monitor to Studio instead of rendering it.
  a.trainingMonitorPage=undefined;
  a.Sites={monitorURL:'https://example.org/'};
  let visits=0,frame;
  const original=a.show;
  const get=a.document.getElementById;
  a.document.getElementById=id=>id==='lab-monitor'&&!frame?null:get(id);
  get('body-monitor').replaceChildren=el=>{frame=el};
  a.show=page=>{
    if(page!=='Training Monitor')return original(page);
    if(++visits>1)throw Error('Monitor route loop');
    if(a.run('currentPage')!=='Studio')original('Studio');
    a.Studio.open('monitor');
  };
  a.location.hash='#monitor';
  await a.boot();
  assert.equal(visits,1);
  assert.equal(get('gate').hidden,true);
  assert.equal(a.run('currentPage'),'Studio');
  assert.match(frame.src,/tool=monitor/);
  assert.equal(a.run('state.projects[0].name'),'R');
  assert.equal(api.writes.length,0);
});

test('monitor initialization failure leaves a verified workspace usable and allows retry',async()=>{
  const api=fake(),a=await api.start();
  a.MonitorPage={mount(){throw Error('Frame unavailable')}};
  a.location.hash='#monitor';
  await a.boot();
  assert.equal(a.document.getElementById('gate').hidden,true);
  assert.match(a.document.getElementById('monitorStatus').textContent,/Refresh/);
  let retries=0;
  a.MonitorPage.mount=()=>retries++;
  a.document.getElementById('monitorReload').onclick();
  assert.equal(retries,1);
  a.show('Projects');
  assert.equal(a.run('currentPage'),'Projects');
  assert.equal(a.run('state.projects[0].name'),'R');
  assert.equal(api.writes.length,0);
});
