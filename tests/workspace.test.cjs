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
    Functions:class{async createExecution(){return api.response}},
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
test('starts on dashboard, renders all 13 sections and compiles event handlers',async()=>{
  const a=await fake().start();assert.match(a.run('content.innerHTML'),/Good /);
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

function execution(data,code=200){
  return {status:'completed',responseStatusCode:code,responseBody:JSON.stringify(data)};
}
async function chatApp(ready=true,reply=body=>execution({provider:body.provider,requestedModel:body.model,model:body.model+'-rev',text:'Next step'})){
  const api=fake(), requests=[];
  api.put({...okState('Studio'),tasks:[
    {id:'t1',title:'Open item',done:false},{id:'t2',title:'Past item',done:true}
  ]});
  api.sdk.Functions.prototype.createExecution=async args=>{
    assert.equal(args.functionId,'nietzsche-openai');
    const body=JSON.parse(args.body);requests.push(body);
    return body.action==='status'?execution({configured:ready?['openai','anthropic','openrouter']:[]}):reply(body);
  };
  const a=await api.start();a.show('AI');await new Promise(setImmediate);
  return {a,requests,api};
}
test('copying a prompt uses the selected fields only and requires no API key',async()=>{
  const {a,requests}=await chatApp(false);
  assert.equal(a.run("$('aiSend').hidden"),true);
  assert.match(a.run('content.innerHTML'),/href="https:\/\/chatgpt.com\/" target="_blank" rel="noopener noreferrer"/);
  let copied='';
  a.navigator.clipboard={writeText:async text=>{copied=text}};
  a.run("chat.draft='Plan my day'");
  const event={preventDefault:()=>assert.fail('link should open')};
  await a.copyForAI(event);
  assert.equal(copied,'Plan my day');
  a.run('chat.tasks=true');await a.copyForAI(event);
  assert.match(copied,/Open item/);assert.doesNotMatch(copied,/Past item|Studio|Body/);
  await a.sendAI();
  assert.deepEqual(requests,[{action:'status'}]);
});
test('without clipboard access the user can select the preview manually',async()=>{
  const {a}=await chatApp(false);
  a.run("chat.draft='Try this'");
  let stopped=false;await a.copyForAI({preventDefault(){stopped=true}});
  assert.ok(stopped);assert.equal(a.run("$('aiPreview').open"),true);
  assert.equal(a.run("$('copyPreview').value"),'Try this');
});
test('in-app replies share only chosen context and at most three previous exchanges',async()=>{
  const {a,requests}=await chatApp();
  a.run("chat.draft='Hello'");await a.sendAI();
  assert.deepEqual(requests[1],{provider:'openai',model:'gpt-5.4-mini',prompt:'Hello',history:[],context:''});
  a.run("chat.projects=true;chat.draft='Progress'");await a.sendAI();
  assert.match(requests[2].context,/Studio/);assert.doesNotMatch(requests[2].context,/Open item|Body/);
  for(const draft of ['A','B','C']){
    a.run('chat.projects=false;chat.draft='+JSON.stringify(draft));await a.sendAI();
  }
  assert.equal(requests[5].history.length,6);
  assert.equal(requests[5].history[0].content,'Progress');
  assert.doesNotMatch(JSON.stringify(requests[5]),/Studio|Hello|Body/);
  a.newAIChat();assert.equal(a.run('chat.history.length'),0);
});
test('failed in-app requests preserve the unsent draft',async()=>{
  const {a}=await chatApp(true,()=>execution({error:'Try later'},429));
  a.run("chat.draft='Important question'");await a.sendAI();
  assert.equal(a.run('chat.draft'),'Important question');assert.equal(a.run('chat.feedback'),'Try later');
  assert.equal(a.run('chat.waiting'),false);assert.equal(a.run('chat.history.length'),0);
});
test('late replies after sign-out cannot enter another account',async()=>{
  let resolve;
  const {a}=await chatApp(true,()=>new Promise(r=>resolve=r));
  a.run("chat.draft='Private question'");const sending=a.sendAI();
  await a.signOut();assert.equal(a.run('chat'),null);
  await verify(a,second.email,'123456');a.show('AI');
  resolve(execution({text:'Private reply'}));await sending;
  assert.equal(a.run('chat.history.length'),0);assert.equal(a.run('chat.draft'),'');
  assert.doesNotMatch(a.run("$('aiMessages').innerHTML"),/Private/);
});

test('the provider catalog matches the function package and all web links use HTTPS',async()=>{
  const {a}=await chatApp();
  const catalog=require('../functions/ai/providers.json');
  assert.deepEqual(JSON.parse(a.run('JSON.stringify(aiProviders)')),catalog);
  assert.equal(new Set(catalog.map(p=>p.id)).size,catalog.length);
  for(const p of catalog){
    assert.equal(new URL(p.url).protocol,'https:');
    if(p.key)assert.equal(new URL(p.console).protocol,'https:');
  }
});
test('switching models isolates chat history and remembers only the selection',async()=>{
  const {a,requests,api}=await chatApp();
  a.run("chat.draft='First question';chat.projects=true");await a.sendAI();
  assert.match(a.run("$('aiMessages').innerHTML"),/Nietzsche AI.*gpt-5.4-mini-rev/);
  a.run("chat.draft='Next question'");a.chooseProvider('anthropic');a.chooseModel('claude-sonnet-5-6');
  assert.match(a.run('content.innerHTML'),/Nietzsche AI<.*Claude Sonnet 5.6/);
  assert.equal(a.run('chat.projects'),false);
  assert.equal(a.run('chat.draft'),'Next question');
  await a.sendAI();
  assert.deepEqual(requests[2],{prompt:'Next question',context:'',provider:'anthropic',model:'claude-sonnet-5-6',history:[]});
  a.chooseModel('claude-haiku-5-5');assert.equal(a.run('chat.history.length'),0);
  a.chooseProvider('openai');assert.equal(a.run('chat.history[0].content'),'First question');
  a.chooseModel('gpt-5.5');await a.flush();
  const saved=api.rows.get('a').state;
  assert.doesNotMatch(saved,/First question|Next question|Next step/);
  const fresh=await api.start();fresh.show('AI');
  assert.equal(fresh.run('chat.model'),'gpt-5.5');assert.equal(fresh.run('chat.history.length'),0);
});
test('a missing key or website-only provider never falls back to an unrelated API',async()=>{
  const {a,requests}=await chatApp();
  for(const name of ['mistral','google','copilot','meta']){
    a.chooseProvider(name);a.run("chat.draft='Keep private'");await a.sendAI();
    assert.equal(a.run("$('aiSend').hidden"),true);
  }
  assert.deepEqual(requests,[{action:'status'}]);
});
test('a custom OpenRouter model must be explicitly applied and cannot set an endpoint',async()=>{
  const {a,requests}=await chatApp();
  a.chooseProvider('openrouter');a.chooseModel('other');a.run("chat.draft='Try it'");
  a.run("$('routerInput').value='https://example.org'");a.applyRouterModel();await a.sendAI();
  assert.equal(requests.length,1);
  a.run("$('routerInput').value='publisher/chat-model:free'");a.applyRouterModel();await a.sendAI();
  assert.equal(requests[1].model,'publisher/chat-model:free');assert.equal(requests[1].provider,'openrouter');
});
test('changing models during a reply cannot relabel it',async()=>{
  let finish;
  const {a}=await chatApp(true,()=>new Promise(r=>finish=r));
  a.run("chat.draft='Hello'");const pending=a.sendAI();a.chooseProvider('anthropic');
  assert.equal(a.run('chat.provider.id'),'openai');
  finish(execution({provider:'openai',requestedModel:'gpt-5.4-mini',text:'Hi',model:'rev1'}));
  await pending;assert.equal(a.run('chat.history[1].model'),'rev1');
});
test('model preferences in imported backups cannot inject markup or unknown routes',async()=>{
  const api=fake();api.put({...okState(),aiChoice:{provider:'openrouter',model:'<script>'}});
  const a=await api.start();a.show('AI');
  assert.equal(a.run('chat.model'),'meta-llama/llama-3.3-70b-instruct');
});

async function connectionApp({confirmSave=true,permitted=true}={}){
  const api=fake(),seen=[],connections={};
  let serial=0;
  const pair=require('node:crypto').generateKeyPairSync('rsa',{modulusLength:2048});
  const publicKey=pair.publicKey.export({type:'spki',format:'der'}).toString('base64');
  api.sdk.Functions.prototype.createExecution=async args=>{
    const body=JSON.parse(args.body);seen.push(body);
    if(body.action==='status'){
      const configured=Object.keys(connections).filter(id=>connections[id].keys.length);
      return execution({configured,saved:configured,connections,canManage:permitted,publicKey});
    }
    if(body.action){
      const {provider,keyId,name}=body;
      const keys=connections[provider]?.keys||[];
      if(body.action==='saveKey'&&confirmSave){
        if(body.mode==='replace')keys.shift();
        keys.unshift({id:provider+'.'+(++serial),name:name||'Key 1'});
      }
      if(body.action==='useKey')keys.unshift(...keys.splice(keys.findIndex(k=>k.id===keyId),1));
      if(body.action==='renameKey')keys[0].name=name;
      if(body.action==='disconnect')keys.shift();
      connections[provider]={revision:'r'+seen.length,keys};
      return execution({provider,saved:!!keys.length,connection:connections[provider]});
    }
    return execution({text:'Hi',provider:body.provider,requestedModel:body.model});
  };
  const a=await api.start();a.show('AI');await new Promise(setImmediate);
  return {a,seen,pair,api};
}
test('key setup sends ciphertext and keeps the workspace, chat and storage free of key text',async()=>{
  const {a,seen,pair,api}=await connectionApp();
  const input=a.document.getElementById('providerKey'),value='example-user-secret-1234';
  a.run("chat.draft='My question'");input.value=value;
  await a.updateConnection('saveKey');
  assert.equal(input.value,'');assert.equal(seen.length,2);
  assert.deepEqual(Object.keys(seen[1]).sort(),['action','mode','provider','revision','sealed']);
  assert.equal(seen[1].provider,'openai');
  const actual=require('node:crypto').privateDecrypt({key:pair.privateKey,oaepHash:'sha256',
    oaepLabel:Buffer.from('Nietzsche AI|a|openai')},Buffer.from(seen[1].sealed,'base64'));
  assert.equal(actual.toString(),value);
  assert.equal(a.run('chat.draft'),'My question');
  assert.equal(a.run("$('aiSend').hidden"),false);
  await a.sendAI();
  assert.equal(a.run('chat.history.length'),2);
  assert.ok(!JSON.stringify(seen).includes(value));
  assert.ok(!a.run('JSON.stringify([state,chat])').includes(value));
  assert.ok(!JSON.stringify([...api.store.data]).includes(value));
  assert.ok(!api.rows.get('a').state.includes(value));
});
test('wrong provider, malformed input and non-owner sessions cannot submit keys',async()=>{
  const {a,seen}=await connectionApp();
  for(const key of ['tiny','a key with spaces','https://example.org/','sk-or-sample-value']){
    a.document.getElementById('providerKey').value=key;
    await a.updateConnection('saveKey');
    assert.equal(a.run('chat.keyError'),true);
  }
  assert.equal(seen.length,1);
  const other=await connectionApp({permitted:false});
  assert.equal(other.a.run("$('aiSetup').hidden"),true);
  other.a.document.getElementById('providerKey').value='never-sent-value';
  await other.a.updateConnection('saveKey');assert.equal(other.seen.length,1);
});
test('unconfirmed changes never enable Send',async()=>{
  const {a}=await connectionApp({confirmSave:false});
  a.document.getElementById('providerKey').value='sample-value-only';
  await a.updateConnection('saveKey');
  assert.equal(a.run('chat.keyError'),true);
  assert.equal(a.run("$('aiSend').hidden"),true);
  assert.equal(a.run("$('providerKey').value"),'');
});
test('disconnect and replacement require confirmation and affect only the selected provider',async()=>{
  const {a,seen}=await connectionApp();
  a.document.getElementById('providerKey').value='sample-value-only';await a.updateConnection('saveKey');
  a.confirm=()=>false;
  a.editConnection('replace');a.document.getElementById('providerKey').value='second-sample-value';
  await a.updateConnection('saveKey');a.editConnection(false);await a.updateConnection('disconnect');
  assert.equal(seen.length,2);assert.equal(a.run("$('aiSend').hidden"),false);
  a.confirm=()=>true;await a.updateConnection('disconnect');
  assert.deepEqual(seen[2],{provider:'openai',action:'disconnect',confirm:true,revision:'r2',keyId:'openai.1'});
  assert.equal(a.run("$('aiSend').hidden"),true);
});
test('late encryption after sign-out sends no connection request',async()=>{
  const {a,seen}=await connectionApp();
  let finish;
  a.sealConnection=()=>new Promise(resolve=>finish=resolve);
  a.document.getElementById('providerKey').value='private-sample-value';
  const pending=a.updateConnection('saveKey');
  await a.signOut();finish('discard');await pending;
  assert.equal(seen.length,1);assert.equal(a.run("chat"),null);
});

test('providers choose the matching key automatically and keep independent chat histories per key',async()=>{
  const {a,seen,api}=await connectionApp();
  async function add(name){
    a.editConnection('add');
    a.document.getElementById('keyName').value=name;
    a.document.getElementById('providerKey').value='dummy-provider-value-'+name;
    await a.updateConnection('saveKey');
  }
  await add('Home');a.run("chat.draft='Private';chat.tasks=true");await a.sendAI();
  assert.equal(seen.at(-1).keyId,'openai.1');
  await add('Office');assert.equal(a.run('chat.history.length'),0);assert.equal(a.run('chat.tasks'),false);
  a.run("chat.draft='Next'");await a.sendAI();
  assert.equal(seen.at(-1).keyId,'openai.2');assert.deepEqual(seen.at(-1).history,[]);
  a.chooseProvider('google');assert.equal(a.run('aiReady(chat)'),false);
  await add('Personal');a.run("chat.draft='Hi'");await a.sendAI();
  assert.equal(seen.at(-1).keyId,'google.3');
  a.chooseProvider('openai');assert.equal(a.run('activeKey(chat).name'),'Office');
  await a.updateConnection('useKey','openai.1');
  assert.equal(a.run('chat.history[0].content'),'Private');
  a.chooseProvider('google');assert.equal(a.run('activeKey(chat).name'),'Personal');
  a.chooseProvider('openai');assert.equal(a.run('activeKey(chat).name'),'Home');
  await a.flush();
  const next=await api.start();next.show('AI');await new Promise(setImmediate);
  assert.equal(next.run('activeKey(chat).id'),'openai.1');
  assert.doesNotMatch(api.rows.get('a').state,/dummy-provider-value|Office|Home|Personal/);
});
test('key labels and key selections cannot be mixed across providers',async()=>{
  const {a,seen}=await connectionApp();
  const input=id=>a.document.getElementById(id);
  input('keyName').value='Work';input('providerKey').value='example-key-123';
  await a.updateConnection('saveKey');
  await a.updateConnection('useKey','google.2');assert.equal(seen.length,2);
  a.editConnection('add');input('keyName').value='work';input('providerKey').value='other-key-12345';
  await a.updateConnection('saveKey');assert.equal(seen.length,2);
  a.editConnection('rename');input('keyName').value='Renamed';await a.updateConnection('saveKey');
  assert.equal(seen[2].action,'renameKey');assert.equal(seen[2].sealed,undefined);
  assert.equal(a.run('activeKey(chat).name'),'Renamed');
  a.chooseProvider('google');assert.equal(input('providerKey').value,'');
  assert.equal(input('keyName').value,'');assert.equal(a.run('activeKey(chat)'),undefined);
});
