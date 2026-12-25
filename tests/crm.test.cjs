// Offline regression coverage for the app's real parser, model and save queue.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {launch,Store}=require('./sandbox.cjs');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'crm.js'),'utf8');
const legacy=()=>({projects:[],tasks:[],contacts:[
  {id:'a',name:'A <script>',company:'Alpine Co',email:'a@example.test',status:'Referral'},
  {id:'b',name:'Ari',company:' ALPINE  CO ',email:'b@example.test',status:'Lead'},
  {id:'c',name:'No company'}
]});
function backend(){
  const data={uid:'a',store:new Store(),rows:new Map(),writes:0,prefs:{}};
  function write({rowId,data:fields}){
    const row={$id:rowId,$permissions:['read:user:'+rowId,'update:user:'+rowId],...fields,$updatedAt:'v'+(++data.writes)};
    data.rows.set(rowId,row);return row;
  }
  const sdk={
    Client:class{setEndpoint(){return this}setProject(){return this}},
    Account:class{
      async get(){
        if(!data.uid)throw Object.assign(Error('guest'),{code:401});
        return {$id:data.uid,email:data.uid+'@example.test',emailVerification:true,prefs:data.prefs[data.uid]};
      }
      async updatePrefs({prefs}){data.prefs[data.uid]=prefs;return this.get()}
      async deleteSession(){data.uid=null}
    },
    TablesDB:class{
      async getRow({rowId}){
        if(data.rows.has(rowId))return data.rows.get(rowId);
        throw Object.assign(Error('missing'),{code:404,type:'row_not_found'});
      }
      async createRow(params){return write(params)}
      async updateRow(params){return write(params)}
    },
    Role:{user:id=>'user:'+id},Permission:{read:x=>'read:'+x,update:x=>'update:'+x,delete:x=>'delete:'+x}
  };
  data.start=async()=>{
    const app=launch(path.join(root,'index.html'),data.store,{Appwrite:sdk,location:{protocol:'https:',hash:'#crm'}});
    app.run(src);
    await app.ready;return app;
  };
  data.put=body=>write({rowId:data.uid,data:{ownerId:data.uid,state:JSON.stringify(body)}});
  return data;
}
const deals=()=>[
  {id:'d1',name:'One',crmRef:'contact:a',stage:'Qualified',cents:12345,probability:30},
  {id:'d2',name:'Two',crmRef:'contact:a',stage:'Won',cents:500,probability:100},
  {id:'d3',name:'Three',crmRef:'contact:b',stage:'Lost',cents:900,probability:0}
];
test('CRM deep link requires a verified account and safely upgrades the previous contact schema',async()=>{
  const api=backend();api.uid=null;
  const guest=await api.start();guest.show('CRM');
  assert.equal(guest.run('content.innerHTML'),'');
  api.uid='a';api.put(legacy());
  const a=await api.start();
  assert.equal(a.run('currentPage'),'CRM');
  assert.equal(a.run('state.crmCompanies.length'),1);
  assert.equal(a.run('state.contacts[0].companyId'),a.run('state.contacts[1].companyId'));
  assert.equal(a.run('state.contacts[0].status'),'Referral');
  assert.equal(a.run('state.contacts[2].companyId'),undefined);
  assert.match(a.run('content.innerHTML'),/A &lt;script&gt;/);
  assert.doesNotMatch(a.run('content.innerHTML'),/<script>/);
  assert.equal(api.writes,1);
  assert.deepEqual(JSON.parse(api.rows.get('a').state),legacy());
  assert.equal(JSON.stringify(a.normalize(a.normalize(legacy()))),JSON.stringify(a.normalize(legacy())));
});
test('CRM reports separate won and open amounts and round only the final weighted total',async()=>{
  const {CRM}=await backend().start();
  assert.deepEqual({...CRM.summary(deals())},{pipeline:12345,count:1,weighted:3704,won:500,wins:1,rate:50});
  assert.equal(CRM.summary([]).rate,null);
  assert.equal(CRM.parseAmount('99.90'),9990);
  for(const s of ['-3','1.999','Infinity','2e4','', '99999999999999999'])assert.throws(()=>CRM.parseAmount(s));
});
test('backup import rejects broken links, invalid values and unsafe records',async()=>{
  const a=await backend().start();
  const state={...legacy(),crmDeals:deals()};
  assert.equal(a.normalize(state).crmDeals.length,3);
  for(const delta of [{id:'a bad id'},{stage:'Unknown'},{cents:-1},{probability:120},{closeDate:'2026-02-30'},
      {crmRef:'deal:d1'},{crmRef:'company:missing'},{notes:{nested:true}}]){
    assert.throws(()=>a.normalize({...state,crmDeals:[{...deals()[0],...delta}]}));
  }
  assert.throws(()=>a.normalize({...state,tasks:[{id:'t',title:'Bad',crmRef:'deal:unknown'}]}));
  assert.throws(()=>a.normalize({...state,crmLog:[{name:'Note',id:'l',crmRef:'contact:a'}]}));
});
test('CSV preview is additive, handles quoted newlines and skips duplicate and malformed rows',async()=>{
  const api=backend();api.put(legacy());const a=await api.start();
  const before=a.run('JSON.stringify(state)');
  const {accepted,issues}=a.CRM.preview('\ufeffName,Email,Company,Notes\r\n"Ari",,Alpine Co,\r\nA,A@example.test,,\r\n"B, Troy",new@example.test,Club,"said ""hello""\r\ntoday"\r\nB,NEW@example.test,Club,\r\nC,no-email,,\r\nD,wrong');
  assert.equal(accepted.length,1);assert.equal(issues.length,5);
  assert.equal(accepted[0].notes,'said "hello"\ntoday');
  assert.equal(accepted[0].name,'B, Troy');
  assert.equal(a.run('JSON.stringify(state)'),before);
  assert.throws(()=>a.CRM.preview('Company,Email\nx,y'));
  assert.throws(()=>a.CRM.preview('Name,Email\n"broken,y'));
  assert.equal(a.CRM.safeCell('=1+1'),'"\'=1+1"');
  assert.equal(a.CRM.safeCell('a"b'),'"a""b"');
});
test('follow-up history survives reload, completion is shared, and sign-out resets CRM state',async()=>{
  const api=backend();api.put({...legacy(),crmDeals:deals(),tasks:[{title:'Call buyer',id:'t1',status:'Todo',crmRef:'deal:d1',due:'2026-02-10'}]});
  const a=await api.start();a.CRM.fromSearch('contact:a');
  assert.match(a.run('content.innerHTML'),/Call buyer/);
  a.toggleTask('t1');await a.flush();
  assert.equal(a.run('currentPage'),'CRM');
  assert.equal(a.run('state.tasks[0].done'),true);
  assert.match(a.run('state.crmLog[0].details'),/Completed/);
  const b=await api.start();
  assert.equal(b.run('state.crmLog[0].crmRef'),'deal:d1');
  assert.equal(b.run('state.tasks[0].done'),true);
  assert.ok(!JSON.stringify([...api.store.data]).includes('Call buyer'));
  b.CRM.fromSearch('deal:d1');
  await b.signOut();assert.equal(b.run('content.innerHTML'),'');
  assert.equal(b.run('state.crmLog.length'),0);
  api.uid='b';const c=await api.start();
  assert.equal(c.run('state.contacts.length'),0);
  assert.doesNotMatch(c.run('content.innerHTML'),/Call buyer|Alpine Co/);
});

