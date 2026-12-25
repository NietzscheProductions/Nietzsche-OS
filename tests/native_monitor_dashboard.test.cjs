const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','monitor-native-dashboard.js'),'utf8');
function fixture(){
 const nodes=new Map(),classes=new Set(),timers=new Map(),events=new Map(),calls=[];let seq=0;
 const node=id=>{if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',className:'',style:{},hidden:false,disabled:false,querySelectorAll:()=>[],replaceChildren(){this.innerHTML=''},setAttribute(){},append(){},classList:{toggle(){}}});return nodes.get(id)};
 const root={innerHTML:'',getElementById:node,replaceChildren(){this.innerHTML='';nodes.clear()}};
 const host={isConnected:true,attachShadow:()=>root,classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)},remove(k){classes.delete(k)}}};
 const doc={hidden:false,createElement:()=>node('created'),addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k)};
 const ctx=vm.createContext({document:doc,Date,Map,Set,URL,console,setTimeout:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},clearTimeout:id=>timers.delete(id),setInterval:(fn,ms)=>{timers.set(++seq,{fn,ms});return seq},clearInterval:id=>timers.delete(id)});
 ctx.window=ctx;vm.runInContext(src,ctx);
 const m={version:'0.11',rows:[{epoch:1,loss:3.4,accuracy:.33,perplexity:30.0,train_loss:2.7},{epoch:2,loss:3.2,accuracy:.37,perplexity:25.0,train_loss:2.5}],tests:{2:{counts:{both_correct:7},good_written:5,items:[{question:'Fixture question',key:'fixture',generated:'fixture',good_written:true}]}},report:{end:2},historyReports:[],weights:2,latestWeight:2};
 let live={schema:1,version:'0.11',status:'training',epoch:3,epoch_start:3,epoch_end:4,step:2,steps:10,cpu_percent:15,ram_percent:24,updated_at:new Date().toISOString()};
 const request=async p=>{calls.push(p);return {ok:true,json:async()=>p==='/api/live'?{status:'success',heartbeat:live}:p==='/api/snapshot'?{status:'success',models:[m],checkedAt:new Date().toISOString(),errors:[],revision:'a'.repeat(64)}:{status:'success',version:'0.11',batches:[]}}};
 const api=ctx.NietzscheMonitorDashboard.mount(host,request,()=>{},'https://private.invalid/');
 return {root,host,node,timers,events,calls,api,setLive:l=>live=l,classes};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('native DOM renders the actual chart, metrics, heartbeat, details and independent comparison from projected data',async()=>{
 const f=fixture();await tick();await tick();
 assert.match(f.root.innerHTML,/id="lossChart"/);assert.match(f.root.innerHTML,/id="modelComparison"/);assert.doesNotMatch(f.root.innerHTML,/<iframe/);
 assert.match(f.node('metrics').innerHTML,/37.00%/);assert.match(f.node('lossChart').innerHTML,/Epoch 2/);assert.match(f.node('accuracyChart').innerHTML,/Epoch 2/);
 assert.match(f.node('liveStats').innerHTML,/CPU usage/);assert.match(f.node('liveStats').innerHTML,/15.0%/);
 assert.match(f.node('comparisonMetrics').innerHTML,/Validation loss/);assert.match(f.node('tests').innerHTML,/Fixture question/);
 assert.ok(f.calls.includes('/api/live')&&f.calls.includes('/api/snapshot'));
 f.setLive({status:'stopped',severity:'critical',error_message:'Fixture critical',updated_at:new Date().toISOString()});f.api.refresh();await tick();assert.equal(f.classes.has('criticalMode'),true);assert.match(f.node('criticalBanner').textContent,/Fixture critical/);assert.equal(f.node('liveStats').hidden,true);
 f.api.dispose();assert.equal(f.root.innerHTML,'');assert.equal(f.events.size,0);assert.equal(f.timers.size,0);assert.equal(f.classes.size,0);
});
