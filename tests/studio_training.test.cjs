const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {launch}=require('./sandbox.cjs');

test('Studio opens saved runs without activating a cached monitor connection',()=>{
  const index=path.join(__dirname,'..','index.html');
  assert.doesNotMatch(readFileSync(index,'utf8'),/src=["']studio-training\.js/);
  const a=launch(index);
  let connections=0;
  a.StudioTraining={connect(){connections++}};
  a.MonitorPage={connectStudio(){connections++},mount(){connections++}};
  a.run(`session={};cloud={user:{}};state.mlRuns=[
    {id:'saved',projectId:'',name:'Saved checkpoint',epoch:8,loss:2,updated:'2026-01-01'},
    {id:'other',projectId:'another',name:'Other project',epoch:9,loss:1,updated:'2026-01-01'}
  ]`);
  a.show('Studio');
  const body=a.document.getElementById('body-runs').innerHTML;
  assert.match(body,/Saved checkpoint/);
  assert.match(body,/Import evaluation JSON/);
  assert.doesNotMatch(body,/Other project|studioLive|Training Monitor/);
  assert.equal(connections,0);
  assert.equal(a.run('state.mlRuns.length'),2);
});
