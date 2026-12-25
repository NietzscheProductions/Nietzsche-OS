const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','studio-training.js'),'utf8'),{window});
const {project,preferred,liveText}=window.StudioTraining;
const row=(epoch,loss=1)=>({epoch,loss,accuracy:0.326,perplexity:2.7,train_loss:0.4});
const model=(version,e)=>({version,rows:[row(e)],weights:2,latestWeight:e});
const time=()=>new Date().toISOString();

test('Studio separates weight inventory, trainer progress and evaluated metrics',()=>{
  const [m]=project([{...model('0.11',15),latestWeight:17,inventoryPartial:true,
    url:'https://drive.google.com/drive/folders/example',reportUrl:'https://drive.google.com.invalid/file/d/abc/view',
    rows:[row(15),{...row(15,0.99),prompt:'private',checkpoint:'unconfirmed',tokenizer:'unverified'},row(-1),
      {...row(12),version:'0.10'},{epoch:14,accuracy:2},{epoch:18,train_loss:0.1}]}]);
  assert.equal(m.weight,17);assert.ok(m.partial);assert.equal(m.rows.size,1);
  const result=m.rows.get(15);
  assert.equal(result.accuracy,32.6);assert.equal(result.loss,.99);assert.equal(result.checkpoint,'');
  assert.equal(result.prompt,undefined);assert.equal(result.tokenizer,undefined);
  assert.ok(m.folder);assert.equal(m.report,'');
  assert.match(liveText({status:'training',updated_at:time(),version:'0.11',epoch:19,last_saved_epoch:18}),/Epoch 19.*saved E18/);
});

test('fresh trainer wins auto selection, while stale or stopped heartbeats never imply live progress',()=>{
  const models=project([model('0.9',4),model('0.11',3),model('0.10',6)]);
  const fresh={status:'training',version:'0.10',epoch:7,updated_at:time()};
  assert.equal(preferred(models,fresh).version,'0.10');
  const stale={...fresh,updated_at:new Date(Date.now()-60000).toISOString()};
  assert.equal(preferred(models,stale).version,'0.11');
  assert.doesNotMatch(liveText(stale),/Epoch 7/);
  assert.match(liveText({...stale,status:'stopped'}),/stopped/);
  assert.equal(preferred(models,null,'0.9').version,'0.9');
  assert.equal(preferred([],null),undefined);
});

test('rolling results are keyed by model and epoch and corrections supersede old metrics',()=>{
  const first=project([model('0.11',1),model('0.9',1)]);
  const later=project([model('0.11',2)],first);
  const updated=project([{...model('0.11',2),rows:[row(2,0.7)]}],later);
  assert.equal(updated.length,1);assert.equal(updated[0].rows.size,2);
  assert.equal(updated[0].rows.get(2).loss,0.7);
  assert.equal(updated[0].rows.get(1).checkpoint,'Nietzsche 0.11 · E1');
  const restart=project([model('0.11',1)],updated);
  assert.equal(restart[0].rows.size,1);
  assert.equal(project([],updated).length,0);
});
